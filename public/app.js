const menuEl = document.getElementById('menu');
const navEl = document.getElementById('category-nav');
const searchEl = document.getElementById('search');
const countEl = document.getElementById('result-count');

const state = {
  menu: null,
  category: 'all',
  query: ''
};

function formatPrice(value, currency) {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value);
  } catch {
    return `${value}`;
  }
}

function itemCard(item, currency) {
  const card = document.createElement('article');
  card.className = 'item' + (item.available === false ? ' item--unavailable' : '');
  card.dataset.itemId = item.id;

  const head = document.createElement('div');
  head.className = 'item__head';

  const name = document.createElement('h3');
  name.className = 'item__name';
  name.textContent = item.name;

  const price = document.createElement('span');
  price.className = 'item__price';
  price.textContent = formatPrice(item.price, currency);

  head.append(name, price);

  const description = document.createElement('p');
  description.className = 'item__description';
  description.textContent = item.description;

  const tags = document.createElement('ul');
  tags.className = 'tags';
  for (const tag of item.tags || []) {
    const li = document.createElement('li');
    li.className = 'tag';
    li.textContent = tag.replace(/-/g, ' ');
    tags.append(li);
  }
  if (item.available === false) {
    const li = document.createElement('li');
    li.className = 'tag tag--sold-out';
    li.textContent = 'sold out';
    tags.append(li);
  }

  card.append(head, description, tags);
  return card;
}

function render(menu) {
  menuEl.replaceChildren();

  const visible = menu.categories.filter((category) => category.items.length > 0);

  if (visible.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = 'No dishes match that search yet.';
    menuEl.append(empty);
  }

  for (const category of visible) {
    const section = document.createElement('section');
    section.className = 'category';
    section.dataset.categoryId = category.id;

    const heading = document.createElement('h2');
    heading.textContent = category.name;

    const description = document.createElement('p');
    description.className = 'category__description';
    description.textContent = category.description;

    const items = document.createElement('div');
    items.className = 'items';
    for (const item of category.items) {
      items.append(itemCard(item, menu.restaurant.currency));
    }

    section.append(heading, description, items);
    menuEl.append(section);
  }

  countEl.textContent = `${menu.itemCount} dish${menu.itemCount === 1 ? '' : 'es'} shown`;
}

function renderNav(menu) {
  const entries = [{ id: 'all', name: 'Everything' }, ...menu.categories.map(({ id, name }) => ({ id, name }))];
  navEl.replaceChildren();
  for (const entry of entries) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chip';
    button.textContent = entry.name;
    button.dataset.category = entry.id;
    button.setAttribute('aria-pressed', String(state.category === entry.id));
    button.addEventListener('click', () => {
      state.category = entry.id;
      for (const chip of navEl.querySelectorAll('.chip')) {
        chip.setAttribute('aria-pressed', String(chip.dataset.category === entry.id));
      }
      load();
    });
    navEl.append(button);
  }
}

async function load() {
  const params = new URLSearchParams();
  if (state.category !== 'all') params.set('category', state.category);
  if (state.query) params.set('q', state.query);

  const response = await fetch(`/api/menu?${params.toString()}`);
  if (!response.ok) throw new Error(`Menu request failed (${response.status})`);
  const menu = await response.json();

  state.menu = menu;
  if (!navEl.children.length) renderNav(menu);
  render(menu);
}

function debounce(fn, delay = 220) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

searchEl.addEventListener(
  'input',
  debounce(() => {
    state.query = searchEl.value.trim();
    load().catch(showError);
  })
);

function showError(error) {
  console.error(error);
  menuEl.replaceChildren();
  const message = document.createElement('p');
  message.className = 'empty';
  message.textContent = 'The menu could not be loaded. Please refresh to try again.';
  menuEl.append(message);
}

async function init() {
  try {
    const meta = await fetch('/api/menu').then((response) => response.json());
    document.getElementById('restaurant-name').textContent = meta.restaurant.name;
    document.getElementById('restaurant-tagline').textContent = meta.restaurant.tagline;
    document.getElementById('restaurant-meta').textContent = `${meta.restaurant.hours} · ${meta.restaurant.address}`;
    document.getElementById('updated-at').textContent = `updated ${new Date(meta.updatedAt).toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    })}`;
    renderNav(meta);
    render(meta);
  } catch (error) {
    showError(error);
  }
}

init();
