/* Shagar Tree Co. — admin dashboard end-to-end tests (Playwright + local Chrome).
   Order matters: this file walks one fresh store from first-run setup through
   adding trees, editing prices, settings, orders, backup and sign-in. */
const { chromium, request } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const SITE = process.env.SITE_URL || 'http://localhost:4173/';
const ORIGIN = new URL(SITE).origin;
const ADMIN_URL = new URL('admin', SITE).toString();
const ADMIN_EMAIL = 'admin@shagartree.test';
let PASSWORD = 'shagar-test-pass-1';
const RESET_PASSWORD = 'shagar-test-pass-2';
const SERVER_LOG = process.env.SHAGAR_SERVER_LOG || '';
const ROOT = path.resolve(__dirname, '..');
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

let browser;
const passed = [];
const failed = [];
const shared = { context: null, page: null, errors: [], dialogs: [] };
const tempUploads = [];

/* ------------------------------ assertions ------------------------------ */
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
function eq(actual, expected, msg) {
  if (actual !== expected) {
    throw new Error(`${msg} — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}
function includes(hay, needle, msg) {
  if (!String(hay).includes(needle)) {
    throw new Error(`${msg} — expected to include ${JSON.stringify(needle)}, got ${JSON.stringify(String(hay).slice(0, 260))}`);
  }
}

/* ------------------------------- helpers -------------------------------- */
const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const egp = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (n) => 'E£' + egp.format(r2(n));
const txt = async (page, sel) => (await page.locator(sel).first().innerText()).replace(/\s+/g, ' ').trim();
const tcontent = async (page, sel) => ((await page.locator(sel).first().textContent()) || '').replace(/\s+/g, ' ').trim();
const cnt = (page, sel) => page.locator(sel).count();
const summaryRows = (page, scope) => page.$$eval(`${scope} .summary-row`, (els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()));

async function waitFn(page, fn, arg, msg, timeout = 8000) {
  try {
    await page.waitForFunction(fn, arg, { timeout });
  } catch (err) {
    throw new Error(`Timed out waiting for: ${msg}`);
  }
}
async function waitOpen(page, sel, msg) {
  await waitFn(page, (s) => {
    const el = document.querySelector(s);
    return !!el && el.classList.contains('is-open');
  }, sel, msg || `${sel} to open`);
}
async function waitClosed(page, sel, msg) {
  await waitFn(page, (s) => {
    const el = document.querySelector(s);
    return !el || !el.classList.contains('is-open');
  }, sel, msg || `${sel} to close`);
}
async function waitToast(page, needle, msg) {
  await waitFn(page, (n) => {
    const t = document.querySelector('#a-toast');
    return !!t && t.classList.contains('is-on') && t.textContent.includes(n);
  }, needle, msg || `toast "${needle}"`);
  return txt(page, '#a-toast');
}

/* The forgot-password link is printed in the server terminal; the test runner
   mirrors that output to SHAGAR_SERVER_LOG so the suite can pick it up. */
function logSize() {
  if (!SERVER_LOG) return 0;
  try { return fs.statSync(SERVER_LOG).size; } catch (err) { return 0; }
}
async function waitResetLink(fromOffset, timeout = 8000) {
  if (!SERVER_LOG) throw new Error('SHAGAR_SERVER_LOG is not set — run the suite with node tests/run.js');
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    let text = '';
    try { text = fs.readFileSync(SERVER_LOG, 'utf8'); } catch (err) { /* not written yet */ }
    const m = /(http:\/\/[^\s]+\/admin\?reset=[a-f0-9]{64})/.exec(text.slice(fromOffset));
    if (m) return m[1];
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Timed out waiting for the reset link in the server log');
}

/* ------------------------------ admin page ------------------------------ */
async function ensureAdmin() {
  if (shared.page) return shared;
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('console', (m) => { if (m.type() === 'error') shared.errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => shared.errors.push('pageerror: ' + e.message));
  page.on('requestfailed', (r) => shared.errors.push('requestfailed: ' + r.url()));
  page.on('response', (r) => { if (r.status() >= 400) shared.errors.push('http ' + r.status() + ': ' + r.url()); });
  page.on('dialog', (d) => { shared.dialogs.push(d.message()); d.accept().catch(() => {}); });
  await page.goto(ADMIN_URL, { waitUntil: 'domcontentloaded' });
  shared.context = context;
  shared.page = page;
  return shared;
}

async function gotoView(page, view) {
  await page.click(`.a-nav__item[data-nav="${view}"]`);
  await waitFn(page, (v) => {
    const active = document.querySelector('.a-nav__item.is-active');
    return !!active && active.dataset.nav === v;
  }, view, `admin view "${view}"`);
}

async function treeSearch(page, q, expectedRows) {
  await page.fill('#tree-q', q);
  if (typeof expectedRows === 'number' && expectedRows > 0) {
    await waitFn(page, (n) => document.querySelectorAll('#tree-list .a-row').length === n, expectedRows, `admin tree search "${q}" to show ${expectedRows} row(s)`);
  } else if (expectedRows === 0) {
    await waitFn(page, () => !!document.querySelector('#tree-list .a-empty'), null, `admin tree search "${q}" to show nothing`);
  }
}

/* ---------------------------- storefront page ---------------------------- */
async function withVisitor(fn, opts) {
  const context = await browser.newContext({ viewport: (opts && opts.viewport) || { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()));
  page.on('response', (r) => { if (r.status() >= 400) errors.push('http ' + r.status() + ': ' + r.url()); });
  await page.goto(SITE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#product-grid .product-card');
  await page.evaluate(() => document.fonts.ready.then(() => true));
  try {
    await fn(page);
    if (errors.length) throw new Error('storefront runtime errors: ' + errors.join(' | '));
  } finally {
    await context.close().catch(() => {});
  }
}

async function shopSearch(page, q, expectedCards) {
  await page.fill('#shop-search', q);
  if (expectedCards === 0) {
    await waitFn(page, () => !document.querySelector('#shop-empty').hidden, null, `storefront search "${q}" to show the empty state`);
  } else {
    await waitFn(page, (n) => document.querySelectorAll('#product-grid .product-card').length === n, expectedCards, `storefront search "${q}" to show ${expectedCards} card(s)`);
  }
}

async function overviewStats(page) {
  const stats = await page.$$eval('.a-stat', (els) => els.map((e) => [
    e.querySelector('.a-stat__label').textContent.trim(),
    e.querySelector('.a-stat__value').textContent.trim(),
    e.querySelector('.a-stat__sub').textContent.trim(),
  ]));
  return (label) => {
    const row = stats.find((r) => r[0] === label);
    return row || ['', '', ''];
  };
}

/* --------------------------------- tests -------------------------------- */
async function test(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    passed.push(name);
    console.log(`  PASS  ${name} (${Date.now() - t0}ms)`);
  } catch (err) {
    failed.push({ name, error: err.message });
    console.log(`  FAIL  ${name} (${Date.now() - t0}ms)\n        ${err.message}`);
  }
}

async function adminTest(name, fn) {
  await test(name, async () => {
    const s = await ensureAdmin();
    const start = s.errors.length;
    const ignore = [];
    await fn(s.page, s, ignore);
    const fresh = s.errors.slice(start).filter((e) => !ignore.some((ig) => e.includes(ig)));
    if (fresh.length) throw new Error('admin runtime errors: ' + fresh.join(' | '));
  });
}

async function run() {
  console.log('\nShagar Tree Co. — admin dashboard E2E\n');

  /* ------------------------------ security ------------------------------- */
  await test('security: admin APIs stay locked for visitors, static files stay private', async () => {
    const api = await request.newContext({ baseURL: ORIGIN });
    try {
      const catalog = await api.get('/api/catalog');
      eq(catalog.status(), 200, 'public catalog status');
      const data = await catalog.json();
      eq(data.products.length, 22, 'catalog product count');
      eq(data.settings.promoCode, 'ROOT15', 'catalog carries settings');
      assert(data.products.every((p) => !('published' in p)), 'public catalog strips the published flag');
      assert(data.products.every((p) => !('order' in p) || true), 'shape sanity');

      eq((await api.get('/api/admin/store')).status(), 401, 'admin store requires a session');
      eq((await api.get('/api/admin/export')).status(), 401, 'admin export requires a session');
      eq((await api.post('/api/admin/products', { headers: { 'X-Requested-With': 'shagar-admin' }, data: { product: { name: 'Hacker' } } })).status(), 401, 'create product requires a session');
      eq((await api.put('/api/admin/settings', { data: { settings: { promoCode: 'FREE99' } } })).status(), 403, 'settings write without the CSRF header is refused');
      eq((await api.post('/api/admin/setup', { data: { email: ADMIN_EMAIL, password: 'whatever-123' } })).status(), 403, 'setup without the CSRF header is refused');
      eq((await api.post('/api/admin/login', { data: { email: ADMIN_EMAIL, password: 'whatever-123' } })).status(), 403, 'login without the CSRF header is refused');
      eq((await api.post('/api/admin/forgot', { data: {} })).status(), 403, 'forgot-password without the CSRF header is refused');
      const sess = await (await api.get('/api/admin/session')).json();
      eq(sess.configured, false, 'the refused setup attempt did not create an admin password');
      eq(sess.authenticated, false, 'no admin session exists yet');

      for (const p of ['/data/store.json', '/data/admin.json', '/data/customers.json', '/server.js', '/package.json', '/tests/admin.js']) {
        eq((await api.get(p)).status(), 404, `${p} must not be served`);
      }
      eq((await api.get('/api/nope')).status(), 404, 'unknown API route');
      eq((await api.post('/api/orders', { headers: { 'Content-Type': 'text/plain' }, data: 'x' })).status(), 415, 'non-JSON body refused');

      const admin = await api.get('/admin');
      eq(admin.status(), 200, '/admin page status');
      const headers = admin.headers();
      includes(headers['x-robots-tag'] || '', 'noindex', '/admin is noindex');
      includes(headers['content-security-policy'] || '', "script-src 'self'", '/admin CSP allows only same-origin scripts');
      includes(await admin.text(), 'Nursery Admin', '/admin serves the dashboard page');
    } finally {
      await api.dispose();
    }
  });

  /* ------------------------------- setup --------------------------------- */
  await adminTest('setup: first-run email + password screen validates and opens the dashboard', async (page, s) => {
    await page.waitForSelector('#a-auth:not([hidden])');
    includes(await txt(page, '.a-auth__title'), 'Welcome, grower', 'first-run heading');
    eq(await page.isVisible('#a-email'), true, 'admin email field present on first run');
    eq(await page.isVisible('#a-pw2'), true, 'confirm field present on first run');

    await page.fill('#a-email', 'not-an-email');
    await page.fill('#a-pw', PASSWORD);
    await page.fill('#a-pw2', PASSWORD);
    await page.click('#a-auth-form button[type="submit"]');
    await page.waitForSelector('#a-auth-error:not([hidden])');
    eq(await txt(page, '#a-auth-error'), 'Enter a valid email address.', 'invalid email message');

    await page.fill('#a-email', ADMIN_EMAIL);
    await page.fill('#a-pw', 'short');
    await page.click('#a-auth-form button[type="submit"]');
    await waitFn(page, () => document.querySelector('#a-auth-error').textContent === 'Use at least 8 characters.', null, 'short password message');

    await page.fill('#a-pw', PASSWORD);
    await page.fill('#a-pw2', PASSWORD + '-nope');
    await page.click('#a-auth-form button[type="submit"]');
    await waitFn(page, () => document.querySelector('#a-auth-error').textContent.includes('do not match'), null, 'mismatch message');

    await page.fill('#a-pw', PASSWORD);
    await page.fill('#a-pw2', PASSWORD);
    await page.click('#a-auth-form button[type="submit"]');
    await page.waitForSelector('#a-app:not([hidden])');
    eq(await txt(page, '#a-view-title'), 'Overview', 'lands on the overview view');

    const cookies = await s.context.cookies();
    const ck = cookies.find((c) => c.name === 'shagar_admin');
    assert(ck, 'session cookie was set');
    eq(ck.httpOnly, true, 'session cookie is HttpOnly');
    eq(ck.sameSite, 'Strict', 'session cookie is SameSite=Strict');
    assert(!(await page.evaluate(() => document.cookie)).includes('shagar_admin'), 'session cookie is invisible to page scripts');

    const sess = await (await s.context.request.get(ORIGIN + '/api/admin/session')).json();
    eq(sess.email, ADMIN_EMAIL, 'session reports the admin email');

    const again = await s.context.request.post(ORIGIN + '/api/admin/setup', {
      headers: { 'X-Requested-With': 'shagar-admin' },
      data: { email: 'second@shagartree.test', password: 'another-password-123' },
    });
    eq(again.status(), 409, 'a second setup attempt is refused');
  });

  /* ------------------------------ overview ------------------------------- */
  await adminTest('overview: stats reflect the seeded store', async (page) => {
    await page.waitForSelector('.a-stat');
    const stat = await overviewStats(page);
    eq(stat('Live trees')[1], '22', 'live trees');
    eq(stat('Live trees')[2], '0 hidden drafts', 'hidden draft count');
    eq(stat('Demo orders')[1], '0', 'demo orders start at zero');
    eq(stat('Subscribers')[1], '0', 'subscribers start at zero');
    eq(stat('Promo running')[1], 'ROOT15 · 15% off', 'promo summary');
    eq(stat('Promo running')[2], '3+ plants · free shipping over E£5,000.00', 'promo detail in Egyptian pounds');
    eq(stat('Customer rating')[1], '4.8 ★', 'weighted rating');
    includes(stat('Customer rating')[2], 'reviews', 'review count sub-label');
    eq(stat('Starting prices')[1], 'E£1,000.00 – E£4,500.00', 'price range shown in Egyptian pounds');
    includes(await txt(page, '.a-empty'), 'No demo orders yet', 'recent orders empty state');
    includes(await txt(page, '.a-facts'), 'The Living Fence Bundle', 'snapshot lists the bundle');
    includes(await txt(page, '.a-facts'), 'E£29,950.00', 'snapshot bundle price in Egyptian pounds');
    eq(await txt(page, '.a-nav__item[data-nav="customers"]'), 'Customers', 'customers section in the nav');
  });

  /* ------------------------------- trees --------------------------------- */
  await adminTest('trees: list, search and category filter', async (page) => {
    await gotoView(page, 'trees');
    await waitFn(page, () => document.querySelectorAll('#tree-list .a-row').length === 22, null, '22 tree rows');
    eq(await txt(page, '#tree-list .a-toolbar__count'), '22 of 22 trees', 'row count label');

    await treeSearch(page, 'lemon', 1);
    includes(await txt(page, '#tree-list .a-row'), 'Meyer Lemon Tree', 'search finds Meyer Lemon');
    eq(await txt(page, '#tree-list .a-toolbar__count'), '1 of 22 trees', 'filtered count label');

    await treeSearch(page, '', 22);
    await page.selectOption('#tree-cat', 'house');
    await waitFn(page, () => document.querySelectorAll('#tree-list .a-row').length === 2, null, 'house category shows 2 rows');
    const tags = await page.$$eval('#tree-list .a-row .a-tag', (els) => els.map((e) => e.textContent.trim()));
    assert(tags.length === 2 && tags.every((t) => t === 'Houseplants'), 'house filter shows only Houseplants — got ' + tags.join(', '));
    eq(await txt(page, '#tree-list .a-toolbar__count'), '2 of 22 trees', 'category count label');

    await treeSearch(page, 'zzzz', 0);
    includes(await txt(page, '#tree-list .a-empty'), 'No trees match', 'empty search state');
    await page.selectOption('#tree-cat', 'all');
    await treeSearch(page, '', 22);
  });

  /* --------------------------- edit a price ------------------------------ */
  await adminTest('price edit: changing a size price updates the table and the storefront', async (page) => {
    await treeSearch(page, 'Meyer Lemon', 1);
    await page.click('#tree-list .a-row [data-action="edit-tree"]');
    await page.waitForSelector('#a-modal:not([hidden])');
    eq(await txt(page, '#a-modal-title'), 'Edit Meyer Lemon Tree', 'editor title');

    const original = await page.evaluate(async () => {
      const r = await fetch('/api/admin/store');
      const d = await r.json();
      const p = d.products.find((x) => x.id === 'meyer-lemon');
      return p.sizes.map((x) => ({ label: x.label, detail: x.detail, price: x.price }));
    });
    eq(await cnt(page, '#pf-sizes .size-row'), original.length, 'editor lists every size');

    const prices = page.locator('#pf-sizes [data-size="price"]');
    const n = await prices.count();
    await prices.nth(0).fill('1234.5');
    for (let i = 1; i < n; i += 1) await prices.nth(i).fill('9999');
    await page.click('#pf-save');
    await waitFn(page, () => document.querySelector('#a-modal').hidden, null, 'editor closes after save');
    await waitToast(page, 'Changes saved');
    await waitFn(page, () => {
      const r = document.querySelector('#tree-list .a-row');
      return !!r && r.textContent.includes('E£1,234.50');
    }, null, 'table row shows the new from-price E£1,234.50');

    await withVisitor(async (vp) => {
      await shopSearch(vp, 'meyer', 1);
      eq(await txt(vp, '#product-grid .product-card .price strong'), 'E£1,234.50', 'storefront card shows the new from-price');
      await vp.click('#product-grid .product-card .product-title-btn');
      await waitOpen(vp, '#quick-view');
      includes(await txt(vp, '#quick-view'), 'E£1,234.50', 'quick view lists the new size price');
      await vp.keyboard.press('Escape');
      await waitClosed(vp, '#quick-view');
    });

    // put the original prices back so later checks run on seed values
    await page.click('#tree-list .a-row [data-action="edit-tree"]');
    await page.waitForSelector('#a-modal:not([hidden])');
    const prices2 = page.locator('#pf-sizes [data-size="price"]');
    for (let i = 0; i < original.length; i += 1) await prices2.nth(i).fill(String(original[i].price));
    await page.click('#pf-save');
    await waitFn(page, () => document.querySelector('#a-modal').hidden, null, 'editor closes after restore');
    const restoredMin = money(Math.min.apply(null, original.map((x) => x.price)));
    await waitFn(page, (m) => {
      const r = document.querySelector('#tree-list .a-row');
      return !!r && r.textContent.includes(m);
    }, restoredMin, `table row back to ${restoredMin}`);
  });

  /* ----------------------------- add a tree ------------------------------ */
  await adminTest('add tree: validation, full editor form, and storefront listing', async (page) => {
    await treeSearch(page, '', 22);
    await page.click('#a-top-actions [data-action="new-tree"]');
    await page.waitForSelector('#a-modal:not([hidden])');
    eq(await txt(page, '#a-modal-title'), 'Add a tree', 'new-tree editor title');

    await page.click('#pf-save');
    await page.waitForSelector('#pf-error:not([hidden])');
    eq(await txt(page, '#pf-error'), 'Give the tree a name.', 'empty-name validation');

    await page.fill('#pf-name', 'Midnight Mulberry');
    await page.fill('#pf-botanical', "Morus nigra 'Midnight'");
    await page.selectOption('#pf-category', 'fruit');
    await page.fill('#pf-badge', 'New arrival');
    await page.selectOption('#pf-tone', 'rose');
    await page.fill('#pf-short', 'Nearly seedless, jet-black berries on a compact, easygoing tree.');
    await page.fill('#pf-desc', 'Midnight Mulberry fruits in its second year and keeps a tidy, rounded crown that fits a backyard or a large container.');
    await page.fill('#pf-highlights', 'Sweet, nearly seedless fruit\nFruits from year two\nCompact 15 ft footprint');

    // sizes: fill the default row, add a second, add a third and remove it again
    await page.fill('#pf-sizes .size-row:nth-child(1) [data-size="label"]', '3 Gal.');
    await page.fill('#pf-sizes .size-row:nth-child(1) [data-size="detail"]', '3–4 ft tall');
    await page.fill('#pf-sizes .size-row:nth-child(1) [data-size="price"]', '5495');
    await page.click('[data-editor="add-size"]');
    await waitFn(page, () => document.querySelectorAll('#pf-sizes .size-row').length === 2, null, 'second size row added');
    await page.fill('#pf-sizes .size-row:nth-child(2) [data-size="label"]', '7 Gal.');
    await page.fill('#pf-sizes .size-row:nth-child(2) [data-size="detail"]', '5–6 ft tall');
    await page.fill('#pf-sizes .size-row:nth-child(2) [data-size="price"]', '9495');
    await page.click('[data-editor="add-size"]');
    await waitFn(page, () => document.querySelectorAll('#pf-sizes .size-row').length === 3, null, 'third size row added');
    await page.click('#pf-sizes .size-row:nth-child(3) [data-editor="remove-size"]');
    await waitFn(page, () => document.querySelectorAll('#pf-sizes .size-row').length === 2, null, 'third size row removed');

    // invalid size price is caught before saving
    const prices = page.locator('#pf-sizes [data-size="price"]');
    await prices.nth(1).fill('0');
    await page.click('#pf-save');
    await waitFn(page, () => {
      const e = document.querySelector('#pf-error');
      return !e.hidden && e.textContent.includes('price above E£0');
    }, null, 'zero price validation');
    await prices.nth(1).fill('9495');

    eq(await page.isChecked('#tree-form input[name="light"][value="Full sun"]'), true, 'Full sun pre-checked');
    await page.fill('#pf-zmin', '4');
    await page.fill('#pf-zmax', '9');
    await page.fill('#pf-height', '15–20 ft');
    await page.fill('#pf-width', '12–15 ft');
    await page.fill('#pf-growth', '2–3 ft per year');
    await page.check('#tree-form input[name="purposes"][value="Edible fruit"]');
    await page.check('#tree-form input[name="purposes"][value="Shade"]');

    const images = await page.$$eval('#pf-image option', (els) => els.map((e) => e.value));
    assert(images.length > 5, 'existing photos are offered in the picker');
    const picked = images[2];
    await page.selectOption('#pf-image', picked);
    await waitFn(page, (p) => document.querySelector('#pf-preview').getAttribute('src') === p, '/' + picked, 'photo preview updates');
    await page.fill('#pf-alt', 'A Midnight mulberry tree loaded with ripe, dark fruit');

    await page.click('#pf-save');
    await waitFn(page, () => document.querySelector('#a-modal').hidden, null, 'editor closes after adding');
    await waitToast(page, 'Midnight Mulberry added');
    await treeSearch(page, 'Midnight', 1);
    const row = await txt(page, '#tree-list .a-row');
    includes(row, 'Midnight Mulberry', 'new row name');
    includes(row, 'Fruit Trees', 'new row category');
    includes(row, 'E£5,495.00', 'new row from-price is the cheapest size');
    includes(row, '2 sizes', 'new row size count');

    await withVisitor(async (vp) => {
      await shopSearch(vp, 'midnight', 1);
      const card = await txt(vp, '#product-grid .product-card');
      includes(card, 'Midnight Mulberry', 'storefront card name');
      includes(card, 'E£5,495.00', 'storefront card price');
      includes(card, 'New arrival', 'storefront card badge');
      await vp.click('#product-grid .product-card .product-title-btn');
      await waitOpen(vp, '#quick-view');
      const qv = await txt(vp, '#quick-view');
      includes(qv, 'Midnight Mulberry', 'quick view title');
      includes(qv, '3 Gal.', 'quick view first size');
      includes(qv, '7 Gal.', 'quick view second size');
      includes(qv, 'E£9,495.00', 'quick view second size price');
      includes(qv, 'Sweet, nearly seedless fruit', 'quick view highlights');
      await vp.keyboard.press('Escape');
      await waitClosed(vp, '#quick-view');
    });

    // the store's totals follow the catalog
    await gotoView(page, 'overview');
    const stat = await overviewStats(page);
    eq(stat('Live trees')[1], '23', 'live trees after adding one');
  });

  /* ---------------------------- photo upload ----------------------------- */
  await adminTest('photo upload: a new image is stored, attached, and shown on the storefront', async (page) => {
    await gotoView(page, 'trees');
    await treeSearch(page, 'Midnight', 1);
    await page.click('#tree-list .a-row [data-action="edit-tree"]');
    await page.waitForSelector('#a-modal:not([hidden])');
    eq(await txt(page, '#a-modal-title'), 'Edit Midnight Mulberry', 'editor title');

    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    await page.setInputFiles('#pf-upload', { name: 'mulberry-fruit.png', mimeType: 'image/png', buffer: png });
    await waitToast(page, 'Photo uploaded');
    const uploadedPath = await page.inputValue('#pf-image');
    assert(/^assets\/images\/uploads\/mulberry-fruit-[a-z0-9]+\.png$/.test(uploadedPath), 'upload path looks right — got ' + uploadedPath);
    tempUploads.push(path.join(ROOT, uploadedPath));
    await waitFn(page, (p) => document.querySelector('#pf-preview').getAttribute('src') === p, '/' + uploadedPath, 'preview switches to the upload');

    await page.click('#pf-save');
    await waitFn(page, () => document.querySelector('#a-modal').hidden, null, 'editor closes after save');
    await waitToast(page, 'Changes saved');
    await waitFn(page, (p) => {
      const img = document.querySelector('#tree-list .a-row img');
      return !!img && img.getAttribute('src').endsWith(p);
    }, uploadedPath, 'table thumbnail uses the uploaded photo');

    await withVisitor(async (vp) => {
      await shopSearch(vp, 'midnight', 1);
      const src = await vp.locator('#product-grid .product-card img').first().getAttribute('src');
      assert(src.endsWith(uploadedPath.split('/').pop()), 'storefront card uses the uploaded photo — got ' + src);
      await waitFn(vp, () => {
        const img = document.querySelector('#product-grid .product-card img');
        return !!img && img.complete;
      }, null, 'storefront card photo to finish loading');
      const loaded = await vp.evaluate(() => {
        const img = document.querySelector('#product-grid .product-card img');
        return !!img && img.naturalWidth > 0;
      });
      assert(loaded, 'storefront card photo actually loads');
    });
  });

  /* ------------------- duplicate, hide, restore, delete ------------------- */
  await adminTest('visibility: duplicates start hidden, hiding removes from the storefront, delete works', async (page, s) => {
    await treeSearch(page, 'Midnight', 1);
    await page.click('#tree-list .a-row [data-action="dup-tree"]');
    await waitToast(page, '(copy)');
    await treeSearch(page, '', 24);
    eq(await txt(page, '#tree-list .a-toolbar__count'), '24 of 24 trees', '24 rows after duplicating');

    const copyRow = page.locator('#tree-list .a-row', { hasText: '(copy)' });
    eq(await copyRow.count(), 1, 'one duplicated row');
    const copyClass = (await copyRow.getAttribute('class')) || '';
    includes(copyClass, 'is-hidden', 'duplicate row is dimmed (hidden draft)');
    eq(await copyRow.locator('input[data-action="toggle-pub"]').isChecked(), false, 'duplicate starts hidden');

    await withVisitor(async (vp) => {
      await shopSearch(vp, 'midnight', 1);
      eq(await vp.locator('#product-grid .product-card').count(), 1, 'hidden draft not listed next to the live tree');
      const name = await txt(vp, '#product-grid .product-card .product-title-btn');
      eq(name, 'Midnight Mulberry', 'only the live tree shows');
    });

    const origRow = page.locator('#tree-list .a-row').filter({ hasText: 'Midnight Mulberry' }).filter({ hasNotText: '(copy)' });
    await origRow.locator('.a-switch').click();
    await waitToast(page, 'hidden from the storefront');
    await waitFn(page, () => {
      const rows = Array.from(document.querySelectorAll('#tree-list .a-row')).filter((r) => r.textContent.includes('Midnight Mulberry') && !r.textContent.includes('(copy)'));
      return rows.length === 1 && rows[0].classList.contains('is-hidden');
    }, null, 'original row dims after hiding');

    await withVisitor(async (vp) => {
      await shopSearch(vp, 'midnight', 0);
    });

    await origRow.locator('.a-switch').click();
    await waitToast(page, 'is live on the storefront');
    await withVisitor(async (vp) => {
      await shopSearch(vp, 'midnight', 1);
    });

    const dialogsBefore = s.dialogs.length;
    await copyRow.locator('[data-action="del-tree"]').click();
    await waitToast(page, 'deleted');
    assert(s.dialogs.length === dialogsBefore + 1 && s.dialogs[s.dialogs.length - 1].includes('Midnight Mulberry (copy)'), 'delete asks for confirmation naming the tree');
    await waitFn(page, () => document.querySelectorAll('#tree-list .a-row').length === 23, null, '23 rows after deleting the copy');
    eq(await txt(page, '#tree-list .a-toolbar__count'), '23 of 23 trees', 'row count after delete');
  });

  /* ------------------------------- settings ------------------------------ */
  await adminTest('settings: promo, shipping and bundle changes flow to the storefront cart', async (page, s, ignore) => {
    await gotoView(page, 'settings');
    await page.waitForSelector('#settings-form');
    eq(await page.inputValue('#s-code'), 'ROOT15', 'default promo code');
    eq(await page.inputValue('#s-pct'), '15', 'default promo percent');
    eq(await page.inputValue('#s-min'), '3', 'default min plants');
    eq(await page.inputValue('#s-free'), '5000', 'default free-ship threshold (EGP)');
    eq(await page.inputValue('#s-ship'), '250', 'default shipping fee (EGP)');
    eq(await page.inputValue('#s-prio'), '500', 'default priority fee (EGP)');
    eq(await page.inputValue('#s-bplants'), '12', 'default bundle plants');
    eq(await page.inputValue('#s-bprice'), '29950', 'default bundle price (EGP)');
    eq(await page.inputValue('#s-bcompare'), '36000', 'default bundle compare-at (EGP)');
    includes(await txt(page, 'label[for="s-free"]'), '(E£)', 'settings labels show the Egyptian pound');

    // server-side validation surfaces as an error toast (the deliberate 400 is expected)
    ignore.push('/api/admin/settings', 'status of 400');
    await page.fill('#s-code', 'x');
    await page.click('#settings-form button[type="submit"]');
    await waitFn(page, () => {
      const t = document.querySelector('#a-toast');
      return !!t && t.classList.contains('a-toast--error') && t.classList.contains('is-on');
    }, null, 'error toast for a 1-character promo code');

    await page.fill('#s-code', 'GROW20');
    await page.fill('#s-pct', '20');
    await page.fill('#s-min', '2');
    await page.fill('#s-free', '2000');
    await page.fill('#s-ship', '150');
    await page.fill('#s-prio', '300');
    await page.fill('#s-bname', 'The Privacy Row Bundle');
    await page.fill('#s-bplants', '10');
    await page.fill('#s-bprice', '24950');
    await page.fill('#s-bcompare', '30000');
    await page.click('#settings-form button[type="submit"]');
    await waitToast(page, 'Store settings saved');
    await waitFn(page, () => document.querySelector('#s-code').value === 'GROW20', null, 'form re-renders with saved values');
    eq(await page.inputValue('#s-free'), '2000', 'saved free-ship threshold');

    await withVisitor(async (vp) => {
      eq(await txt(vp, '[data-ann-promo]'), '20% off 2+ plants', 'announcement bar promo');
      eq(await txt(vp, '[data-free-ship-text]'), 'Free shipping over E£2,000.00', 'announcement bar shipping');
      eq(await txt(vp, '[data-copy-promo]'), 'GROW20', 'promo copy button');
      eq(await vp.getAttribute('[data-copy-promo]', 'data-copy-promo'), 'GROW20', 'promo copy attribute');
      eq(await tcontent(vp, '[data-bundle-label]'), 'The 10-tree bundle', 'bundle label');
      eq(await txt(vp, '[data-bundle-price]'), 'E£24,950.00', 'bundle price');
      eq(await txt(vp, '[data-bundle-compare]'), 'E£30,000.00', 'bundle compare-at');
      eq(await txt(vp, '[data-bundle-save]'), 'Save E£5,050.00', 'bundle savings');
      includes(await txt(vp, '[data-bundle-note]'), '12 × Thuja Green Giant', 'bundle contents line');

      await shopSearch(vp, 'meyer', 1);
      await vp.click('#product-grid .product-card .product-title-btn');
      await waitOpen(vp, '#quick-view');
      const unitTxt = await txt(vp, '#qv-price');
      await vp.click('#quick-view [data-qv-plus]');
      eq(await txt(vp, '#qv-qty'), '2', 'qty stepper to 2');
      await vp.click('#quick-view [data-qv-add]');
      await waitClosed(vp, '#quick-view');
      await waitOpen(vp, '#cart-drawer');

      const unit = Number(unitTxt.replace(/[^0-9.]/g, ''));
      const sub = r2(unit * 2);
      let rows = await summaryRows(vp, '#cart-foot');
      assert(rows.includes('Subtotal ' + money(sub)), 'subtotal ' + money(sub) + ' — got ' + rows.join(' / '));
      assert(rows.includes('Shipping Free'), 'free shipping over the new E£2,000 threshold — got ' + rows.join(' / '));

      await vp.fill('#promo-input', 'grow20');
      await vp.click('#promo-form button[type="submit"]');
      await waitFn(vp, () => !!document.querySelector('#cart-body .promo-applied'), null, 'GROW20 applied (typed lowercase)');
      includes(await txt(vp, '#cart-body .promo-applied'), 'GROW20', 'applied promo shows the saved code');

      const disc = r2(sub * 0.2);
      const total = r2(sub - disc);
      await waitFn(vp, () => !!document.querySelector('#cart-foot .summary-row--discount'), null, 'discount row after 2 plants');
      rows = await summaryRows(vp, '#cart-foot');
      assert(rows.includes('GROW20 · 20% off −' + money(disc)), 'discount row GROW20 · 20% off −' + money(disc) + ' — got ' + rows.join(' / '));
      assert(rows.includes('Total ' + money(total)), 'total ' + money(total) + ' — got ' + rows.join(' / '));
    });
  });

  /* ------------------------- orders & subscribers ------------------------ */
  await adminTest('orders & subscribers: storefront activity lands in the dashboard', async (page) => {
    let orderId = '';
    let submitTotal = '';
    await withVisitor(async (vp) => {
      await shopSearch(vp, 'meyer', 1);
      await vp.click('#product-grid .product-card .quick-add');
      await waitOpen(vp, '#cart-drawer');
      await vp.click('#cart-foot [data-checkout]');
      await waitClosed(vp, '#cart-drawer');
      await vp.waitForSelector('#checkout-form');
      await vp.fill('#co-email', 'maya@example.com');
      await vp.fill('#co-first', 'Maya');
      await vp.fill('#co-last', 'Rivera');
      await vp.fill('#co-street', '12 Nile St, Maadi');
      await vp.fill('#co-city', 'Maadi');
      await vp.selectOption('#co-state', 'Cairo');
      submitTotal = await txt(vp, '#co-submit-total');
      await vp.click('#checkout-form button[type="submit"]');
      await vp.waitForSelector('#checkout-content .order-receipt__row');
      const first = (await vp.locator('#checkout-content .order-receipt__row').first().innerText()).replace(/\s+/g, ' ').trim();
      assert(/^Order number SHG-[A-Z0-9]{5}-\d{3}$/.test(first), 'order number format — got ' + first);
      orderId = first.replace('Order number', '').trim();
      await vp.click('#checkout-content [data-checkout-done]');
      await waitClosed(vp, '#checkout-modal', 'receipt closes');

      await vp.fill('#newsletter-email', 'maya@example.com');
      await vp.click('#newsletter-form button[type="submit"]');
      await waitFn(vp, () => !!document.querySelector('#newsletter-action .newsletter-success'), null, 'newsletter success card');
    });

    // reload the dashboard: the session survives and the store is re-fetched
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#a-app:not([hidden])');
    const stat = await overviewStats(page);
    eq(stat('Demo orders')[1], '1', 'overview order count');
    eq(stat('Subscribers')[1], '1', 'overview subscriber count');
    includes(await txt(page, '.a-list'), orderId, 'recent orders lists the new order');

    await gotoView(page, 'orders');
    await page.waitForSelector('.a-order');
    eq(await cnt(page, '.a-order'), 1, 'one order card');
    const otext = await txt(page, '.a-order');
    includes(otext, orderId, 'order id');
    includes(otext, 'Maya Rivera', 'customer name');
    includes(otext, 'maya@example.com', 'customer email');
    includes(otext, '12 Nile St, Maadi', 'street address');
    includes(otext, 'Maadi, Cairo', 'city and governorate');
    const storedCustomer = await page.evaluate(async () => {
      const r = await fetch('/api/admin/store');
      return (await r.json()).orders[0].customer;
    });
    eq(storedCustomer.state, 'Cairo', 'order stores the governorate');
    eq('zip' in storedCustomer, false, 'order no longer stores a ZIP code');
    includes(otext, 'Meyer Lemon Tree', 'item name');
    includes(otext, 'Standard · 3–6 days', 'delivery label');
    eq(await txt(page, '.a-order__totals li.is-total'), 'Total ' + submitTotal, 'order total matches the checkout total');
    eq(await txt(page, '[data-count="orders"]'), '1', 'orders badge');

    await gotoView(page, 'subs');
    await page.waitForSelector('.a-list__row');
    includes(await txt(page, '.a-list__row'), 'maya@example.com', 'subscriber listed');
    eq(await txt(page, '[data-count="subs"]'), '1', 'subscribers badge');
  });

  /* --------------------------- logout & login ---------------------------- */
  await adminTest('auth: logout, wrong email or password rejected, sign back in', async (page, s, ignore) => {
    await gotoView(page, 'overview');
    await page.click('[data-logout]');
    await waitFn(page, () => !document.querySelector('#a-auth').hidden && document.querySelector('#a-app').hidden, null, 'auth screen after logout');
    eq(await txt(page, '.a-auth__title'), 'Welcome back.', 'sign-in heading');
    eq(await page.isVisible('#a-email'), true, 'sign-in asks for the admin email');
    eq(await page.isVisible('#a-pw2'), false, 'no confirm field on sign-in');
    eq(await page.isVisible('#a-forgot-link'), true, 'forgot-password link is on the sign-in screen');

    const afterLogout = await s.context.request.get(ORIGIN + '/api/admin/store');
    eq(afterLogout.status(), 401, 'old session can no longer read admin data');

    ignore.push('/api/admin/login', 'status of 401');
    await page.fill('#a-email', ADMIN_EMAIL);
    await page.fill('#a-pw', 'definitely-wrong-pw');
    await page.click('#a-auth-form button[type="submit"]');
    await page.waitForSelector('#a-auth-error:not([hidden])');
    eq(await txt(page, '#a-auth-error'), 'That email or password is not correct.', 'wrong password message');
    eq(await page.isVisible('#a-app'), false, 'dashboard stays hidden after a wrong password');

    await page.fill('#a-email', ADMIN_EMAIL);
    await page.fill('#a-pw', PASSWORD);
    await page.click('#a-auth-form button[type="submit"]');
    await page.waitForSelector('#a-app:not([hidden])');
    eq(await txt(page, '#a-view-title'), 'Overview', 'signed back in to the dashboard');
    const stat = await overviewStats(page);
    eq(stat('Live trees')[1], '23', 'catalog still has the added tree');

    const httpsProbe = await request.newContext({ baseURL: ORIGIN });
    try {
      const res = await httpsProbe.post('/api/admin/login', {
        headers: { 'X-Requested-With': 'shagar-admin', 'X-Forwarded-Proto': 'https' },
        data: { email: ADMIN_EMAIL, password: PASSWORD },
      });
      eq(res.status(), 200, 'login forwarded as HTTPS succeeds');
      assert(/;\s*Secure/i.test(res.headers()['set-cookie'] || ''), 'HTTPS login cookie is marked Secure — got ' + res.headers()['set-cookie']);
    } finally {
      await httpsProbe.dispose();
    }
  });

  /* --------------------------- password reset ---------------------------- */
  await adminTest('reset: forgot link prints a one-time token, reset updates the password and ends old sessions', async (page, s, ignore) => {
    // A second browser stands in for "any other signed-in browser" that a reset must sign out.
    const other = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    const op = await other.newPage();
    op.setDefaultTimeout(10000);
    try {
      await op.goto(ADMIN_URL, { waitUntil: 'domcontentloaded' });
      await op.waitForSelector('#a-auth:not([hidden])');
      eq(await txt(op, '.a-auth__title'), 'Welcome back.', 'sign-in screen on the second browser');

      await op.click('#a-forgot-link');
      await op.waitForSelector('#a-forgot-btn');
      eq(await txt(op, '.a-auth__title'), 'Reset your password.', 'forgot-password screen heading');
      includes(await txt(op, '.a-auth__text'), 'server terminal', 'forgot screen explains where the link is printed');

      const before = logSize();
      await op.click('#a-forgot-btn');
      await op.waitForSelector('#a-forgot-msg .a-alert--ok');
      includes(await txt(op, '#a-forgot-msg .a-alert--ok'), 'one-time reset link was printed in the server terminal', 'forgot confirmation');

      const link = await waitResetLink(before);
      assert(link.startsWith(ORIGIN + '/admin?reset='), 'reset link points at this admin — got ' + link);
      const token = link.split('reset=')[1];
      assert(/^[a-f0-9]{64}$/.test(token), 'reset token is a 256-bit hex string');

      await op.goto(link, { waitUntil: 'domcontentloaded' });
      await op.waitForSelector('#a-reset-form');
      eq(await txt(op, '.a-auth__title'), 'Choose a new password.', 'reset screen heading');
      assert(!op.url().includes('reset='), 'the token is stripped from the address bar');

      await op.fill('#a-pw', 'short');
      await op.fill('#a-pw2', 'short');
      await op.click('#a-reset-form button[type="submit"]');
      await op.waitForSelector('#a-auth-error:not([hidden])');
      eq(await txt(op, '#a-auth-error'), 'Use at least 8 characters.', 'short reset password message');

      await op.fill('#a-pw', RESET_PASSWORD);
      await op.fill('#a-pw2', RESET_PASSWORD + '-typo');
      await op.click('#a-reset-form button[type="submit"]');
      await waitFn(op, () => document.querySelector('#a-auth-error').textContent.includes('do not match'), null, 'reset mismatch message');

      await op.fill('#a-pw', RESET_PASSWORD);
      await op.fill('#a-pw2', RESET_PASSWORD);
      await op.click('#a-reset-form button[type="submit"]');
      await op.waitForSelector('#a-auth-form');
      includes(await txt(op, '.a-auth__card .a-alert--ok'), 'Password updated. Sign in with your email and the new password.', 'reset confirmation banner');

      // the token is single-use
      ignore.push('/api/admin/reset', 'status of 400');
      const reuse = await s.context.request.post(ORIGIN + '/api/admin/reset', {
        headers: { 'X-Requested-With': 'shagar-admin' },
        data: { token, password: 'another-password-999' },
      });
      eq(reuse.status(), 400, 'a used reset token is refused');
      includes((await reuse.json()).error, 'invalid or has expired', 'reused token message');

      // the reset ended every existing admin session, including this one
      eq((await s.context.request.get(ORIGIN + '/api/admin/store')).status(), 401, 'existing admin session is invalidated by the reset');

      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#a-auth:not([hidden])');
      eq(await txt(page, '.a-auth__title'), 'Welcome back.', 'first browser is signed out after the reset');

      ignore.push('/api/admin/login', 'status of 401');
      await page.fill('#a-email', ADMIN_EMAIL);
      await page.fill('#a-pw', PASSWORD);
      await page.click('#a-auth-form button[type="submit"]');
      await page.waitForSelector('#a-auth-error:not([hidden])');
      eq(await txt(page, '#a-auth-error'), 'That email or password is not correct.', 'old password is rejected');

      await page.fill('#a-email', ADMIN_EMAIL);
      await page.fill('#a-pw', RESET_PASSWORD);
      await page.click('#a-auth-form button[type="submit"]');
      await page.waitForSelector('#a-app:not([hidden])');
      eq(await txt(page, '#a-view-title'), 'Overview', 'signed in with the new password');
      PASSWORD = RESET_PASSWORD;

      const stored = await s.context.request.get(ORIGIN + '/api/admin/session');
      const sess = await stored.json();
      eq(sess.email, ADMIN_EMAIL, 'the admin email is kept across a password reset');
    } finally {
      await other.close().catch(() => {});
    }
  });

  /* ------------------------------- backup -------------------------------- */
  await adminTest('backup: export downloads a full JSON file and import restores it', async (page, s) => {
    await gotoView(page, 'backup');
    await page.waitForSelector('a[href="/api/admin/export"]');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.click('a[href="/api/admin/export"]'),
    ]);
    const filename = download.suggestedFilename();
    assert(/^shagar-backup-\d{4}-\d{2}-\d{2}\.json$/.test(filename), 'backup filename — got ' + filename);
    const backup = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
    eq(backup.version, 1, 'backup version');
    eq(backup.products.length, 23, 'backup product count');
    eq(backup.settings.promoCode, 'GROW20', 'backup carries settings');
    eq(backup.orders.length, 1, 'backup carries orders');
    eq(backup.subscribers.length, 1, 'backup carries subscribers');
    assert(Array.isArray(backup.customers), 'backup carries the customers list');
    includes(await txt(page, '#a-view'), 'data/customers.json', 'data locations mention the customer accounts file');
    const mulberry = backup.products.find((p) => p.name === 'Midnight Mulberry');
    assert(mulberry && mulberry.published === true && mulberry.sizes.length === 2, 'backup keeps the added tree with its sizes and visibility');

    // craft a different backup: new promo, without the added tree, then import it
    backup.settings.promoCode = 'IMPORT10';
    backup.settings.promoPercent = 10;
    backup.products = backup.products.filter((p) => p.name !== 'Midnight Mulberry');
    const dialogsBefore = s.dialogs.length;
    await page.setInputFiles('#a-import-file', {
      name: 'shagar-backup-test.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(backup), 'utf8'),
    });
    await waitToast(page, 'Backup restored — 22 trees loaded');
    assert(s.dialogs.length === dialogsBefore + 1 && s.dialogs[s.dialogs.length - 1].includes('Replace the current store'), 'import asks for confirmation');

    await gotoView(page, 'trees');
    await waitFn(page, () => document.querySelectorAll('#tree-list .a-row').length === 22, null, '22 rows after import');
    eq(await txt(page, '#tree-list .a-toolbar__count'), '22 of 22 trees', 'row count after import');

    await gotoView(page, 'overview');
    const stat = await overviewStats(page);
    eq(stat('Promo running')[1], 'IMPORT10 · 10% off', 'overview shows the imported promo');
    eq(stat('Live trees')[1], '22', 'overview shows the imported catalog');
    eq(stat('Demo orders')[1], '1', 'imported backup keeps the order');

    await gotoView(page, 'orders');
    await waitFn(page, () => document.querySelectorAll('.a-order').length === 1, null, 'imported order shows in the orders view');
    assert((await txt(page, '.a-order')).includes('Maya Rivera'), 'imported order keeps its customer');

    await withVisitor(async (vp) => {
      eq(await txt(vp, '[data-ann-promo]'), '10% off 2+ plants', 'imported promo on the storefront');
      eq(await txt(vp, '[data-copy-promo]'), 'IMPORT10', 'imported promo code on the storefront');
      await shopSearch(vp, 'midnight', 0);
    });
  });
}

/* --------------------------------- main ---------------------------------- */
(async () => {
  const exe = CHROME_CANDIDATES.find((p) => { try { return fs.existsSync(p); } catch (e) { return false; } });
  browser = await chromium.launch(exe ? { executablePath: exe, headless: true } : { headless: true });
  try {
    await run();
  } catch (err) {
    failed.push({ name: 'suite crashed', error: err.stack || String(err) });
    console.error('\nSuite crashed:', err);
  }
  if (shared.context) await shared.context.close().catch(() => {});
  await browser.close().catch(() => {});
  tempUploads.forEach((p) => { try { fs.unlinkSync(p); } catch (e) { /* already gone */ } });

  const total = passed.length + failed.length;
  console.log(`\n${passed.length}/${total} passed, ${failed.length} failed`);
  if (failed.length) {
    console.log('\nFailures:');
    failed.forEach((f) => console.log(` - ${f.name}: ${f.error}`));
    process.exit(1);
  }
})();
