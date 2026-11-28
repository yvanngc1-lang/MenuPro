import { readFile, access } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

const requiredFiles = ['server.js', 'public/index.html', 'public/styles.css', 'public/app.js', 'data/menu.json'];

async function main() {
  for (const relative of requiredFiles) {
    await access(join(ROOT, relative));
  }

  const menu = JSON.parse(await readFile(join(ROOT, 'data/menu.json'), 'utf8'));
  if (!Array.isArray(menu.categories) || menu.categories.length === 0) {
    throw new Error('data/menu.json must define at least one category');
  }

  const ids = new Set();
  let items = 0;
  for (const category of menu.categories) {
    if (!category.id || !category.name) throw new Error('Each category needs an id and name');
    for (const item of category.items || []) {
      if (!item.id || !item.name) throw new Error(`Invalid item in category ${category.id}`);
      if (ids.has(item.id)) throw new Error(`Duplicate item id: ${item.id}`);
      if (typeof item.price !== 'number') throw new Error(`Item ${item.id} needs a numeric price`);
      ids.add(item.id);
      items += 1;
    }
  }

  console.log(`MenuPro build check passed: ${menu.categories.length} categories, ${items} dishes.`);
}

main().catch((error) => {
  console.error('Build check failed:', error.message);
  process.exit(1);
});
