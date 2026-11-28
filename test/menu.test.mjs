import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../server.js';

async function withServer(run) {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('GET /api/health reports the service as ok', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/health`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'menupro');
  });
});

test('GET /api/menu returns categories with priced items', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/menu`);
    assert.equal(response.status, 200);
    const body = await response.json();

    assert.ok(body.categories.length >= 3);
    assert.equal(body.itemCount, body.categories.reduce((total, category) => total + category.items.length, 0));

    const dish = body.categories.flatMap((category) => category.items)[0];
    assert.equal(typeof dish.name, 'string');
    assert.equal(typeof dish.price, 'number');
    assert.ok(dish.price > 0);
  });
});

test('GET /api/menu?category=mains only returns mains', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/menu?category=mains`);
    const body = await response.json();
    assert.deepEqual(body.categories.map((category) => category.id), ['mains']);
    assert.ok(body.categories[0].items.length > 0);
  });
});

test('GET /api/menu?q= filters by name, description and tags', async () => {
  await withServer(async (base) => {
    const risotto = await fetch(`${base}/api/menu?q=risotto`).then((response) => response.json());
    const names = risotto.categories.flatMap((category) => category.items.map((item) => item.name));
    assert.deepEqual(names, ['Wild Mushroom Risotto']);

    const vegan = await fetch(`${base}/api/menu?tag=vegan`).then((response) => response.json());
    const veganItems = vegan.categories.flatMap((category) => category.items);
    assert.ok(veganItems.length > 0);
    assert.ok(veganItems.every((item) => item.tags.includes('vegan')));
  });
});

test('GET /api/menu/:id returns a single dish and 404s for unknown ids', async () => {
  await withServer(async (base) => {
    const dish = await fetch(`${base}/api/menu/burnt-basque`).then((response) => response.json());
    assert.equal(dish.id, 'burnt-basque');
    assert.equal(dish.category, 'Desserts');

    const missing = await fetch(`${base}/api/menu/does-not-exist`);
    assert.equal(missing.status, 404);
    assert.deepEqual(await missing.json(), { error: 'item_not_found' });
  });
});

test('the menu page and its assets are served', async () => {
  await withServer(async (base) => {
    const page = await fetch(`${base}/`);
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-type'), /text\/html/);
    const html = await page.text();
    assert.match(html, /MenuPro Kitchen/);

    const script = await fetch(`${base}/app.js`);
    assert.equal(script.status, 200);
    assert.match(script.headers.get('content-type'), /javascript/);
  });
});
