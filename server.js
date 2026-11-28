import { createServer as createHttpServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const PUBLIC_DIR = join(ROOT, 'public');
const MENU_PATH = join(ROOT, 'data', 'menu.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

let menuCache = null;

async function loadMenu() {
  if (!menuCache) {
    const raw = await readFile(MENU_PATH, 'utf8');
    menuCache = JSON.parse(raw);
  }
  return menuCache;
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store'
  });
  res.end(body);
}

function matches(item, query) {
  const haystack = [item.name, item.description, ...(item.tags || [])].join(' ').toLowerCase();
  return haystack.includes(query);
}

function shapeMenu(menu, { category, q, tag }) {
  const query = (q || '').trim().toLowerCase();
  const categories = menu.categories
    .filter((entry) => !category || entry.id === category)
    .map((entry) => ({
      id: entry.id,
      name: entry.name,
      description: entry.description,
      items: entry.items.filter((item) => {
        const matchesQuery = !query || matches(item, query);
        const matchesTag = !tag || (item.tags || []).includes(tag);
        return matchesQuery && matchesTag;
      })
    }));

  const itemCount = categories.reduce((total, entry) => total + entry.items.length, 0);
  return { restaurant: menu.restaurant, updatedAt: menu.updatedAt, categories, itemCount };
}

async function serveStatic(res, pathname) {
  const relative = pathname === '/' ? '/index.html' : pathname;
  const filePath = join(PUBLIC_DIR, normalize(relative));

  if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + sep)) {
    return sendJson(res, 403, { error: 'forbidden' });
  }

  const data = await readFile(filePath);
  res.writeHead(200, {
    'content-type': MIME_TYPES[extname(filePath)] || 'application/octet-stream',
    'content-length': data.length,
    'cache-control': extname(filePath) === '.html' ? 'no-cache' : 'public, max-age=3600'
  });
  res.end(data);
}

export function createServer() {
  return createHttpServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const { pathname } = url;

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return sendJson(res, 405, { error: 'method_not_allowed' });
    }

    try {
      if (pathname === '/api/health') {
        return sendJson(res, 200, {
          status: 'ok',
          service: 'menupro',
          uptimeSeconds: Math.round(process.uptime())
        });
      }

      if (pathname === '/api/menu') {
        const menu = await loadMenu();
        const filtered = shapeMenu(menu, {
          category: url.searchParams.get('category'),
          q: url.searchParams.get('q'),
          tag: url.searchParams.get('tag')
        });
        return sendJson(res, 200, filtered);
      }

      const itemMatch = pathname.match(/^\/api\/menu\/([A-Za-z0-9-]+)$/);
      if (itemMatch) {
        const menu = await loadMenu();
        const item = menu.categories
          .flatMap((entry) => entry.items.map((dish) => ({ ...dish, category: entry.name })))
          .find((dish) => dish.id === itemMatch[1]);
        if (!item) return sendJson(res, 404, { error: 'item_not_found' });
        return sendJson(res, 200, item);
      }

      if (pathname.startsWith('/api/')) {
        return sendJson(res, 404, { error: 'not_found' });
      }

      return await serveStatic(res, pathname);
    } catch (error) {
      if (error && error.code === 'ENOENT') {
        if (pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'not_found' });
        const fallback = await readFile(join(PUBLIC_DIR, '404.html')).catch(() => null);
        if (fallback) {
          res.writeHead(404, { 'content-type': MIME_TYPES['.html'], 'content-length': fallback.length });
          return res.end(fallback);
        }
        return sendJson(res, 404, { error: 'not_found' });
      }
      console.error('Request failed:', error);
      return sendJson(res, 500, { error: 'internal_error' });
    }
  });
}

const invokedDirectly = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  const port = Number(process.env.PORT) || 3000;
  createServer().listen(port, '0.0.0.0', () => {
    console.log(`MenuPro listening on http://0.0.0.0:${port}`);
  });
}
