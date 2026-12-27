/* Shagar Tree Co. — end-to-end QA suite (Playwright + local Chrome) */
const { chromium } = require('@playwright/test');
const fs = require('fs');

const URL = process.env.SITE_URL || 'http://localhost:4173/';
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
    throw new Error(`${msg} — expected to include ${JSON.stringify(needle)}, got ${JSON.stringify(String(hay).slice(0, 240))}`);
  }
}

/* ------------------------------- helpers -------------------------------- */
const txt = async (page, sel) => (await page.locator(sel).first().innerText()).replace(/\s+/g, ' ').trim();
const tcontent = async (page, sel) => (await page.locator(sel).first().textContent()).replace(/\s+/g, ' ').trim();
const cnt = (page, sel) => page.locator(sel).count();
const attr = (page, sel, name) => page.locator(sel).first().getAttribute(name);
const isOpen = (page, sel) => page.evaluate((s) => {
  const el = document.querySelector(s);
  return !!el && el.classList.contains('is-open');
}, sel);
const cardNames = (page) => page.$$eval('#product-grid .product-card .product-title-btn', (els) => els.map((e) => e.textContent.trim()));
const summaryRows = (page, scope) => page.$$eval(`${scope} .summary-row`, (els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()));

async function waitFn(page, fn, arg, msg, timeout = 6000) {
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
async function escapeAll(page) {
  for (let i = 0; i < 4; i += 1) {
    const open = await page.evaluate(() => !!document.querySelector('.overlay.is-open, .modal.is-open'));
    if (!open) break;
    await page.keyboard.press('Escape');
    await page.waitForTimeout(80);
  }
}
async function resetShop(page) {
  const reset = page.locator('#reset-filters');
  if (await reset.isVisible()) {
    await reset.click();
    await waitFn(page, () => document.querySelector('#reset-filters').hidden, null, 'filters to reset');
  }
}
async function fillCheckout(page, overrides = {}) {
  const data = Object.assign({
    email: 'maya@example.com', first: 'Maya', last: 'Rivera', street: '12 Nile St, Maadi',
    city: 'Cairo', state: 'Cairo',
  }, overrides);
  await page.fill('#co-email', data.email);
  await page.fill('#co-first', data.first);
  await page.fill('#co-last', data.last);
  await page.fill('#co-street', data.street);
  await page.fill('#co-city', data.city);
  await page.selectOption('#co-state', data.state);
}

async function newPage(opts = {}) {
  const context = await browser.newContext({
    viewport: opts.viewport || { width: 1440, height: 900 },
    reducedMotion: opts.reducedMotion || 'reduce',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()));
  page.on('response', (r) => { if (r.status() >= 400) errors.push('http ' + r.status() + ': ' + r.url()); });
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#product-grid .product-card');
  await page.evaluate(() => document.fonts.ready.then(() => true));
  return { context, page, errors };
}

async function test(name, fn, opts = {}) {
  const t0 = Date.now();
  let ctx;
  try {
    const opened = await newPage(opts);
    ctx = opened.context;
    await fn(opened.page, opts);
    if (opened.errors.length) throw new Error('runtime errors: ' + opened.errors.join(' | '));
    passed.push(name);
    console.log(`  PASS  ${name} (${Date.now() - t0}ms)`);
  } catch (err) {
    failed.push({ name, error: err.message });
    console.log(`  FAIL  ${name} (${Date.now() - t0}ms)\n        ${err.message}`);
  } finally {
    if (ctx) await ctx.close().catch(() => {});
  }
}

/* --------------------------------- tests -------------------------------- */
async function run() {
  console.log('\nShagar Tree Co. — end-to-end QA\n');

  /* ---------------------------- catalog & content --------------------------- */
  await test('boot: catalog, categories, guides, FAQs and ratings render', async (page) => {
    includes(await page.title(), 'Shagar', 'page title');
    eq(await cnt(page, '#category-grid .category-card'), 8, 'category cards');
    eq(await cnt(page, '#footer-shop li'), 8, 'footer category links');
    eq(await cnt(page, '#product-grid .product-card'), 9, 'initial product cards');
    eq(await txt(page, '#results-count'), 'Showing 9 of 22 trees', 'results count');
    eq(await txt(page, '#load-more'), 'Show more trees (13)', 'load more label');
    eq(await cnt(page, '#guide-grid .article-card'), 8, 'field notes');
    eq(await cnt(page, '#faq-list .faq-item'), 8, 'FAQs');
    eq(await cnt(page, '#testimonials-grid .testimonial'), 3, 'testimonials');
    eq(await cnt(page, '#season-tabs .season-tab'), 4, 'season tabs');
    eq(await cnt(page, '#quiz-panel .quiz-option'), 4, 'first quiz options');
    eq(await txt(page, '[data-avg-rating]'), '4.8', 'average rating');
    eq(await txt(page, '[data-review-count]'), '6,600+', 'review count label');
    eq(await cnt(page, '#category-chips [data-chip]'), 9, 'category chips (All + 8)');
  });

  /* --------------------------------- shop ---------------------------------- */
  await test('shop: search, clear, empty state and clear-all', async (page) => {
    await page.fill('#shop-search', 'lemon');
    await waitFn(page, () => document.querySelectorAll('#product-grid .product-card').length === 2, null, 'lemon search matches Meyer Lemon + lemon-scented Magnolia');
    eq((await cardNames(page))[0], 'Meyer Lemon Tree', 'name match ranked first');
    eq((await cardNames(page))[1], 'Little Gem Southern Magnolia', 'description match (lemon-scented) second');
    assert(await page.locator('#shop-search-clear').isVisible(), 'clear button visible while searching');

    await page.fill('#shop-search', 'meyer');
    await waitFn(page, () => document.querySelectorAll('#product-grid .product-card').length === 1, null, 'meyer search returns 1 tree');
    eq((await cardNames(page))[0], 'Meyer Lemon Tree', 'meyer search result');
    eq(await txt(page, '#results-count'), 'Showing 1 of 1 tree', 'singular result count');

    await page.click('#shop-search-clear');
    await waitFn(page, () => document.querySelectorAll('#product-grid .product-card').length === 9, null, 'clear search restores 9 cards');
    eq(await page.inputValue('#shop-search'), '', 'search input cleared');

    await page.fill('#shop-search', 'zzzz');
    await waitFn(page, () => !document.querySelector('#shop-empty').hidden, null, 'empty state to show');
    eq(await txt(page, '#results-count'), 'No trees match', 'empty results count');
    assert(await page.locator('#product-grid').isHidden(), 'grid hidden when empty');
    includes(await txt(page, '#shop-empty'), 'No trees match that combination', 'empty state copy');

    await page.click('#shop-empty [data-clear-all]');
    await waitFn(page, () => document.querySelectorAll('#product-grid .product-card').length === 9, null, 'clear-all restores 9 cards');
    assert(await page.locator('#shop-empty').isHidden(), 'empty state hidden after clear-all');
    eq(await page.inputValue('#shop-search'), '', 'search cleared by clear-all');
  });

  await test('shop: category chips, active filter chips and category card jump', async (page) => {
    await page.click('#category-chips [data-chip="house"]');
    await waitFn(page, () => document.querySelectorAll('#product-grid .product-card').length === 2, null, 'house category = 2 cards');
    eq((await cardNames(page)).sort().join(' | '), 'Monstera Deliciosa | Red Ti Plant', 'house plants');
    eq(await txt(page, '#results-count'), 'Showing 2 of 2 trees', 'house count');
    eq(await attr(page, '#category-chips [data-chip="house"]', 'aria-pressed'), 'true', 'house chip pressed');
    eq(await txt(page, '#active-filters [data-clear-filter="category"]'), 'Houseplants', 'active category chip');

    await page.click('#active-filters [data-clear-filter="category"]');
    await waitFn(page, () => document.querySelectorAll('#product-grid .product-card').length === 9, null, 'clearing category restores 9 cards');
    assert(await page.locator('#active-filters').isHidden(), 'active filters hidden after clearing');

    await page.click('#category-grid [data-category-jump="palm"]');
    await waitFn(page, () => document.querySelectorAll('#product-grid .product-card').length === 2, null, 'palm category = 2 cards');
    eq((await cardNames(page)).sort().join(' | '), 'Areca Palm | Mediterranean Fan Palm', 'palms');
    eq(await attr(page, '#category-chips [data-chip="palm"]', 'aria-pressed'), 'true', 'palm chip pressed after card jump');
    eq(await txt(page, '#active-filters [data-clear-filter="category"]'), 'Palms & Tropicals', 'active palm chip');
    await resetShop(page);
    eq(await cnt(page, '#product-grid .product-card'), 9, 'reset restores 9 cards');
  });

  await test('shop: light, zone, purpose and deer filters combine correctly', async (page) => {
    await page.selectOption('#filter-light', 'Full sun');
    await page.selectOption('#filter-purpose', 'Pollinator favorite');
    await waitFn(page, () => document.querySelectorAll('#product-grid .product-card').length === 2, null, 'sun + pollinator = 2 cards');
    eq((await cardNames(page)).sort().join(' | '), 'May Night Salvia | Phenomenal Lavender', 'pollinator plants');
    eq(await cnt(page, '#active-filters .active-chip'), 2, 'two active chips');
    await resetShop(page);

    await page.selectOption('#filter-zone', '3');
    await waitFn(page, () => document.querySelectorAll('#product-grid .product-card').length === 2, null, 'zone 3 = 2 cards');
    eq((await cardNames(page)).sort().join(' | '), 'American Pillar Arborvitae | Emerald Green Arborvitae', 'zone 3 trees');
    await resetShop(page);

    await page.click('#deer-toggle');
    await waitFn(page, () => document.querySelector('#results-count').textContent.includes('of 17 trees'), null, 'deer filter = 17 trees');
    eq(await attr(page, '#deer-toggle', 'aria-pressed'), 'true', 'deer toggle pressed');
    eq(await txt(page, '#active-filters [data-clear-filter="deer"]'), 'Deer resistant', 'deer active chip');
    await resetShop(page);
    eq(await attr(page, '#deer-toggle', 'aria-pressed'), 'false', 'deer toggle cleared');

    await page.selectOption('#filter-zone', 'indoor');
    await waitFn(page, () => document.querySelectorAll('#product-grid .product-card').length === 3, null, 'indoor zone = 3 cards');
    eq((await cardNames(page)).sort().join(' | '), 'Areca Palm | Monstera Deliciosa | Red Ti Plant', 'indoor plants');
    await resetShop(page);

    await page.selectOption('#filter-purpose', 'Privacy');
    await waitFn(page, () => document.querySelectorAll('#product-grid .product-card').length === 7, null, 'privacy purpose = 7 cards');
    eq(await txt(page, '#results-count'), 'Showing 7 of 7 trees', 'privacy count');
    await resetShop(page);
  });

  await test('shop: sorting by price, name and rating', async (page) => {
    await page.selectOption('#sort-select', 'price-asc');
    await waitFn(page, () => document.querySelector('#product-grid .product-card .product-title-btn').textContent.trim() === 'Variegated Liriope', null, 'price-asc first card');
    eq((await page.$$eval('#product-grid .product-card .price strong', (els) => els.map((e) => e.textContent.trim())))[0], 'E£1,000.00', 'cheapest price');

    await page.selectOption('#sort-select', 'price-desc');
    await waitFn(page, () => document.querySelector('#product-grid .product-card .price strong').textContent.trim() === 'E£4,500.00', null, 'price-desc first price');
    eq((await cardNames(page))[0], 'Bloodgood Japanese Maple', 'most expensive first (tie broken by featured order)');

    await page.selectOption('#sort-select', 'name');
    await waitFn(page, () => document.querySelector('#product-grid .product-card .product-title-btn').textContent.trim() === 'American Pillar Arborvitae', null, 'name sort first card');
    eq((await cardNames(page))[0], 'American Pillar Arborvitae', 'A–Z first');

    await page.selectOption('#sort-select', 'rating');
    await waitFn(page, () => {
      const r = Array.from(document.querySelectorAll('#product-grid .product-rating')).map((e) => parseFloat(e.textContent));
      return r.every((v, i) => i === 0 || r[i - 1] >= v);
    }, null, 'ratings non-increasing');
    eq((await page.$$eval('#product-grid .product-rating', (els) => els.map((e) => parseFloat(e.textContent))))[0], 4.9, 'top rating first');

    await page.selectOption('#sort-select', 'featured');
    await waitFn(page, () => document.querySelector('#product-grid .product-title-btn').textContent.trim() === 'Thuja Green Giant Arborvitae', null, 'featured order restored');
  });

  await test('shop: load more reveals the full catalog and then hides', async (page) => {
    await page.click('#load-more');
    await waitFn(page, () => document.querySelectorAll('#product-grid .product-card').length === 15, null, '15 cards after first load more');
    eq(await txt(page, '#load-more'), 'Show more trees (7)', 'load more label after first click');
    await page.click('#load-more');
    await waitFn(page, () => document.querySelectorAll('#product-grid .product-card').length === 21, null, '21 cards after second load more');
    eq(await txt(page, '#load-more'), 'Show more trees (1)', 'load more label after second click');
    await page.click('#load-more');
    await waitFn(page, () => document.querySelectorAll('#product-grid .product-card').length === 22, null, 'all 22 cards shown');
    assert(await page.locator('#load-more').isHidden(), 'load more hidden when everything is shown');
    eq(await txt(page, '#results-count'), 'Showing 22 of 22 trees', 'final results count');
  });

  await test('hero zone finder filters the nursery by growing zone', async (page) => {
    await page.selectOption('#hero-zone', 'indoor');
    await page.click('#hero-zone-form button[type="submit"]');
    await waitFn(page, () => document.querySelectorAll('#product-grid .product-card').length === 3, null, 'indoor zone finder = 3 cards');
    eq(await page.inputValue('#filter-zone'), 'indoor', 'zone select synced');
    eq(await txt(page, '#active-filters [data-clear-filter="zone"]'), 'Grown indoors', 'zone active chip');
    eq((await cardNames(page)).sort().join(' | '), 'Areca Palm | Monstera Deliciosa | Red Ti Plant', 'indoor hero results');
    await resetShop(page);

    await page.selectOption('#hero-zone', '3');
    await page.click('#hero-zone-form button[type="submit"]');
    await waitFn(page, () => document.querySelectorAll('#product-grid .product-card').length === 2, null, 'zone 3 finder = 2 cards');
    eq((await cardNames(page)).sort().join(' | '), 'American Pillar Arborvitae | Emerald Green Arborvitae', 'zone 3 hero results');
    await resetShop(page);
  });

  /* ----------------------------- quick view -------------------------------- */
  await test('quick view: sizes, quantity stepper and add to cart', async (page) => {
    await page.click('#product-grid .product-card .product-title-btn');
    await waitOpen(page, '#quick-view');
    eq(await txt(page, '#qv-title'), 'Thuja Green Giant Arborvitae', 'quick view title');
    eq(await cnt(page, '#quick-view .size-opt'), 4, 'size options');
    eq(await txt(page, '#qv-price'), 'E£3,000.00', 'default size price');
    eq(await attr(page, '#quick-view [data-qv-size="0"]', 'aria-pressed'), 'true', 'default size selected');

    await page.click('#quick-view [data-qv-size="2"]');
    eq(await txt(page, '#qv-price'), 'E£6,500.00', 'price updates with size');
    eq(await attr(page, '#quick-view [data-qv-size="2"]', 'aria-pressed'), 'true', 'selected size pressed');

    await page.click('#quick-view [data-qv-plus]');
    await page.click('#quick-view [data-qv-plus]');
    await page.click('#quick-view [data-qv-minus]');
    eq(await txt(page, '#qv-qty'), '2', 'qty stepper 1 → 2 → 3 → 2');
    await page.click('#quick-view [data-qv-plus]');
    eq(await txt(page, '#qv-qty'), '3', 'qty back to 3');

    await page.click('#quick-view [data-qv-add]');
    await waitClosed(page, '#quick-view');
    await waitOpen(page, '#cart-drawer', 'cart drawer to open after quick-view add');
    eq(await txt(page, '#cart-count'), '3', 'cart count after adding qty 3');
    eq(await cnt(page, '#cart-body .cart-item'), 1, 'one cart line');
    eq(await txt(page, '#cart-body .cart-item__price'), 'E£19,500.00', 'line price 3 × E£6,500.00');
    includes(await txt(page, '#cart-body .cart-item__meta'), '7 Gal.', 'line shows selected size');

    const rows = await summaryRows(page, '#cart-foot');
    assert(rows.includes('Subtotal E£19,500.00'), 'subtotal E£19,500.00 — got ' + rows.join(' / '));
    assert(rows.includes('Shipping Free'), 'free shipping over E£5,000 — got ' + rows.join(' / '));
    assert(rows.includes('Total E£19,500.00'), 'total E£19,500.00 — got ' + rows.join(' / '));
    assert(await page.locator('#cart-body .ship-meter.is-free').count() === 1, 'free-shipping meter shown');
    assert(await page.evaluate(() => document.body.classList.contains('no-scroll')), 'body scroll locked while drawer open');

    await page.keyboard.press('Escape');
    await waitClosed(page, '#cart-drawer');
    assert(!(await page.evaluate(() => document.body.classList.contains('no-scroll'))), 'body scroll restored after Esc');
    eq(await txt(page, '#cart-count'), '3', 'cart count survives closing drawer');
  });

  /* --------------------------------- cart ---------------------------------- */
  await test('cart: shipping threshold, qty controls and ROOT15 promo logic', async (page) => {
    await page.click('#product-grid .product-card .quick-add');
    await waitOpen(page, '#cart-drawer', 'cart drawer after quick add');
    eq(await txt(page, '#cart-count'), '1', 'cart count 1');
    let rows = await summaryRows(page, '#cart-foot');
    assert(rows.includes('Subtotal E£3,000.00'), 'subtotal E£3,000.00 — got ' + rows.join(' / '));
    assert(rows.includes('Shipping E£250.00'), 'shipping E£250.00 under threshold — got ' + rows.join(' / '));
    assert(rows.includes('Total E£3,250.00'), 'total E£3,250.00 — got ' + rows.join(' / '));
    includes(await txt(page, '#cart-body .ship-meter'), 'E£2,000.00 away from free shipping', 'free-shipping progress copy');

    // invalid code
    await page.fill('#promo-input', 'BADCODE');
    await page.click('#promo-form button[type="submit"]');
    await waitFn(page, () => {
      const n = document.querySelector('#promo-note');
      return n && n.classList.contains('is-error');
    }, null, 'invalid promo error note');
    includes(await txt(page, '#cart-body .promo-note'), 'valid code', 'invalid promo message');
    eq(await cnt(page, '#cart-body .promo-applied'), 0, 'no promo applied after invalid code');

    // valid code entered lowercase, below plant minimum
    await page.fill('#promo-input', 'root15');
    await page.click('#promo-form button[type="submit"]');
    await waitFn(page, () => !!document.querySelector('#cart-body .promo-applied'), null, 'promo applied state');
    includes(await txt(page, '#cart-body .promo-applied'), 'ROOT15', 'promo applied code');
    includes(await txt(page, '#cart-body .promo-note'), 'Add 2 more plants', 'promo minimum note');
    eq(await cnt(page, '#cart-foot .summary-row--discount'), 0, 'no discount below 3 plants');
    assert((await summaryRows(page, '#cart-foot')).includes('Total E£3,250.00'), 'total unchanged below minimum');

    // reach 3 plants → 15% off + free shipping
    await page.click('#cart-body [data-cart-inc]');
    await page.click('#cart-body [data-cart-inc]');
    await waitFn(page, () => {
      const d = document.querySelector('#cart-foot .summary-row--discount');
      return !!d;
    }, null, 'discount row after 3 plants');
    eq(await txt(page, '#cart-body .cart-item .qty__val'), '3', 'qty is 3');
    includes(await txt(page, '#cart-body .promo-note'), '15% off applied', 'promo unlocked note');
    rows = await summaryRows(page, '#cart-foot');
    assert(rows.includes('Subtotal E£9,000.00'), 'subtotal E£9,000.00 — got ' + rows.join(' / '));
    assert(rows.includes('ROOT15 · 15% off −E£1,350.00'), 'discount −E£1,350.00 — got ' + rows.join(' / '));
    assert(rows.includes('Shipping Free'), 'shipping free after discount — got ' + rows.join(' / '));
    assert(rows.includes('Total E£7,650.00'), 'total E£7,650.00 — got ' + rows.join(' / '));

    // drop back below minimum → discount removed automatically
    await page.click('#cart-body [data-cart-dec]');
    await page.click('#cart-body [data-cart-dec]');
    await waitFn(page, () => !document.querySelector('#cart-foot .summary-row--discount'), null, 'discount removed below 3 plants');
    includes(await txt(page, '#cart-body .promo-note'), 'Add 2 more plants', 'promo locked again');
    assert((await summaryRows(page, '#cart-foot')).includes('Total E£3,250.00'), 'total back to E£3,250.00');

    // remove promo, then remove the last item by decreasing quantity
    await page.click('#cart-body [data-promo-remove]');
    await waitFn(page, () => !!document.querySelector('#promo-form'), null, 'promo form restored');
    includes(await txt(page, '#cart-body .promo-note'), 'Try ROOT15', 'promo hint restored');
    await page.click('#cart-body [data-cart-dec]');
    await waitFn(page, () => !!document.querySelector('#cart-body .cart-empty'), null, 'empty cart state');
    includes(await txt(page, '#cart-body .cart-empty'), 'Your cart is feeling light', 'empty cart copy');
    eq(await cnt(page, '#cart-foot .cart-summary'), 0, 'summary hidden when empty');
    eq(await txt(page, '#cart-count'), '0', 'cart count back to 0');
    await page.click('#cart-body [data-cart-shop]');
    await waitClosed(page, '#cart-drawer', 'cart closes from empty-state browse button');
  });

  await test('cart: free shipping threshold and 12-plant Living Fence bundle', async (page) => {
    await page.click('#product-grid .product-card .quick-add');
    await waitOpen(page, '#cart-drawer');
    let rows = await summaryRows(page, '#cart-foot');
    assert(rows.includes('Subtotal E£3,000.00'), 'subtotal E£3,000.00 — got ' + rows.join(' / '));
    assert(rows.includes('Shipping E£250.00'), 'still E£250.00 shipping under E£5,000 — got ' + rows.join(' / '));
    assert(rows.includes('Total E£3,250.00'), 'total E£3,250.00 — got ' + rows.join(' / '));

    await page.click('#cart-body [data-cart-inc]');
    rows = await summaryRows(page, '#cart-foot');
    assert(rows.includes('Subtotal E£6,000.00'), 'subtotal E£6,000.00 — got ' + rows.join(' / '));
    assert(rows.includes('Shipping Free'), 'free shipping at E£5,000+ — got ' + rows.join(' / '));
    assert(rows.includes('Total E£6,000.00'), 'total E£6,000.00 — got ' + rows.join(' / '));
    assert(await page.locator('#cart-body .ship-meter.is-free').count() === 1, 'free-shipping meter unlocked');

    await page.click('#cart-body [data-cart-remove]');
    await waitFn(page, () => !!document.querySelector('#cart-body .cart-empty'), null, 'cart empty after remove');
    await page.keyboard.press('Escape');
    await waitClosed(page, '#cart-drawer');

    await page.click('#privacy [data-add-bundle]');
    await waitOpen(page, '#cart-drawer', 'cart opens after adding bundle');
    eq(await txt(page, '#cart-body .cart-item__name'), 'The Living Fence Bundle', 'bundle line name');
    includes(await txt(page, '#cart-body .cart-item__meta'), '12 ×', 'bundle line detail');
    eq(await txt(page, '#cart-body .cart-item__price'), 'E£29,950.00', 'bundle price');
    rows = await summaryRows(page, '#cart-foot');
    assert(rows.includes('Subtotal E£29,950.00'), 'bundle subtotal — got ' + rows.join(' / '));
    assert(rows.includes('Shipping Free'), 'bundle ships free — got ' + rows.join(' / '));
    assert(rows.includes('Total E£29,950.00'), 'bundle total — got ' + rows.join(' / '));
    assert(await page.locator('#cart-body .ship-meter.is-free').count() === 1, 'bundle unlocks free shipping');

    await page.fill('#promo-input', 'ROOT15');
    await page.click('#promo-form button[type="submit"]');
    await waitFn(page, () => !!document.querySelector('#cart-foot .summary-row--discount'), null, 'bundle discount row');
    includes(await txt(page, '#cart-body .promo-note'), '15% off applied to 12 plants', 'bundle counts as 12 plants');
    rows = await summaryRows(page, '#cart-foot');
    assert(rows.includes('ROOT15 · 15% off −E£4,492.50'), 'bundle discount −E£4,492.50 — got ' + rows.join(' / '));
    assert(rows.includes('Total E£25,457.50'), 'bundle discounted total E£25,457.50 — got ' + rows.join(' / '));

    await page.click('#cart-body [data-cart-dec]');
    await waitFn(page, () => !!document.querySelector('#cart-body .cart-empty'), null, 'bundle removed when qty decremented to 0');
    eq(await txt(page, '#cart-count'), '0', 'cart count 0 after bundle removal');
  });

  /* ------------------------------- wishlist -------------------------------- */
  await test('wishlist: save from card, modal add-to-cart, remove, quick-view save', async (page) => {
    await page.click('#product-grid .wish-btn');
    await waitFn(page, () => {
      const c = document.querySelector('#wishlist-count');
      return c && !c.hidden && c.textContent.trim() === '1';
    }, null, 'wishlist bubble shows 1');
    eq(await attr(page, '#product-grid .wish-btn', 'aria-pressed'), 'true', 'card heart pressed');

    await page.click('[data-open-wishlist]');
    await waitOpen(page, '#wishlist-modal');
    eq(await cnt(page, '#wishlist-content .wish-item'), 1, 'one saved item');
    eq(await txt(page, '#wishlist-content .wish-item strong'), 'Thuja Green Giant Arborvitae', 'saved item name');

    await page.click('#wishlist-content [data-wish-add="green-giant"]');
    await waitClosed(page, '#wishlist-modal', 'wishlist closes after add to cart');
    await waitOpen(page, '#cart-drawer', 'cart opens from wishlist add');
    eq(await txt(page, '#cart-count'), '1', 'wishlist item added to cart');
    eq(await txt(page, '#cart-body .cart-item__name'), 'Thuja Green Giant Arborvitae', 'cart line from wishlist');
    await page.keyboard.press('Escape');
    await waitClosed(page, '#cart-drawer');

    await page.click('[data-open-wishlist]');
    await waitOpen(page, '#wishlist-modal');
    await page.click('#wishlist-content .wish-item [data-wish-toggle="green-giant"]');
    await waitFn(page, () => !!document.querySelector('#wishlist-content .wish-empty'), null, 'wishlist empty state');
    includes(await txt(page, '#wishlist-content .wish-empty'), 'Nothing saved yet', 'empty wishlist copy');
    assert(await page.locator('#wishlist-count').isHidden(), 'wishlist bubble hidden when empty');
    await page.keyboard.press('Escape');
    await waitClosed(page, '#wishlist-modal');

    // save from quick view
    await page.click('#product-grid .product-card .product-title-btn');
    await waitOpen(page, '#quick-view');
    await page.click('#quick-view [data-qv-wish]');
    eq(await txt(page, '#quick-view [data-qv-wish]'), 'Saved', 'quick view save button label');
    eq(await attr(page, '#quick-view [data-qv-wish]', 'aria-pressed'), 'true', 'quick view save pressed');
    await page.keyboard.press('Escape');
    await waitClosed(page, '#quick-view');
    eq(await attr(page, '#product-grid .product-card .wish-btn', 'aria-pressed'), 'true', 'card heart synced after quick view save');
    eq(await txt(page, '#wishlist-count'), '1', 'wishlist bubble back to 1');

    await page.click('[data-open-wishlist]');
    await waitOpen(page, '#wishlist-modal');
    eq(await cnt(page, '#wishlist-content .wish-item'), 1, 'quick-view save listed in wishlist modal');
    await page.click('#wishlist-modal .modal__close');
    await waitClosed(page, '#wishlist-modal');
  });

  /* -------------------------------- search --------------------------------- */
  await test('search overlay: open, live results, clear, empty, Esc and "/" shortcut', async (page) => {
    await page.click('.header__search-btn');
    await waitOpen(page, '#search-overlay');
    await waitFn(page, () => document.activeElement && document.activeElement.id === 'site-search', null, 'search input focused on open');
    assert(await page.locator('#search-body .search-tag').count() > 0, 'popular tags shown when empty');

    await page.fill('#site-search', 'hydrangea');
    await waitFn(page, () => document.querySelectorAll('#search-body [data-search-product]').length === 1, null, 'hydrangea result');
    eq(await cnt(page, '#search-body [data-search-product="endless-summer"]'), 1, 'Endless Summer Hydrangea found');
    assert(await page.locator('#search-clear').isVisible(), 'search clear button visible');

    await page.click('#search-clear');
    await waitFn(page, () => document.querySelector('#site-search').value === '' && document.querySelectorAll('#search-body .search-tag').length > 0, null, 'clear restores tags');

    await page.fill('#site-search', 'zzzz');
    await waitFn(page, () => !!document.querySelector('#search-body .search-empty'), null, 'search empty state');
    includes(await txt(page, '#search-body .search-empty'), 'No matches', 'search empty copy');

    await page.keyboard.press('Escape');
    await waitClosed(page, '#search-overlay', 'Esc closes search');

    await page.keyboard.press('/');
    await waitOpen(page, '#search-overlay', '"/" opens search');
    await page.waitForTimeout(140);
    await page.click('#search-body .search-tag');
    const tagVal = await page.inputValue('#site-search');
    assert(tagVal.length > 0, 'clicking a tag fills the search input');
    await waitFn(page, () => document.querySelectorAll('#search-body .search-result').length > 0, null, 'tag produces results');

    await page.click('#search-body [data-search-product]');
    await waitClosed(page, '#search-overlay', 'search closes when a result opens');
    await waitOpen(page, '#quick-view', 'product result opens quick view');
    assert((await txt(page, '#qv-title')).length > 0, 'quick view has a title');
    await page.keyboard.press('Escape');
    await waitClosed(page, '#quick-view');

    await page.keyboard.press('/');
    await waitOpen(page, '#search-overlay', '"/" reopens search');
    await page.click('#search-body [data-search-purpose="Privacy"]');
    await waitClosed(page, '#search-overlay', 'purpose shortcut closes search');
    await waitFn(page, () => document.querySelectorAll('#product-grid .product-card').length === 7, null, 'purpose shortcut filters shop to 7 privacy trees');
    eq(await page.inputValue('#filter-purpose'), 'Privacy', 'purpose select synced');
    eq(await txt(page, '#results-count'), 'Showing 7 of 7 trees', 'privacy results count');
    await resetShop(page);
  });

  await test('search overlay: guide results open the article reader', async (page) => {
    await page.click('.header__search-btn');
    await waitOpen(page, '#search-overlay');
    await page.fill('#site-search', 'watering');
    await waitFn(page, () => document.querySelectorAll('#search-body [data-search-article]').length >= 1, null, 'watering guide result');
    await page.click('#search-body [data-search-article="watering-young-trees"]');
    await waitClosed(page, '#search-overlay');
    await waitOpen(page, '#article-modal', 'article modal opens from search');
    includes(await txt(page, '#article-title'), 'Watering young trees', 'article title');
    assert(await cnt(page, '#article-content .article-section') >= 3, 'article sections rendered');
    eq(await cnt(page, '#article-content .article-takeaway'), 1, 'takeaway callout rendered');
    await page.keyboard.press('Escape');
    await waitClosed(page, '#article-modal');
  });

  /* ------------------------------ field notes ------------------------------ */
  await test('field notes: category tabs and article modal with related products', async (page) => {
    eq(await cnt(page, '#guide-tabs .tab'), 5, 'guide tabs');
    await page.click('#guide-tabs [data-guide-tab="Design"]');
    await waitFn(page, () => document.querySelectorAll('#guide-grid .article-card').length === 3, null, 'Design tab shows 3 guides');
    eq(await attr(page, '#guide-grid', 'data-count'), '3', 'guide count dataset');
    eq(await attr(page, '#guide-tabs [data-guide-tab="Design"]', 'aria-pressed'), 'true', 'Design tab pressed');

    await page.click('#guide-tabs [data-guide-tab="All"]');
    await waitFn(page, () => document.querySelectorAll('#guide-grid .article-card').length === 8, null, 'All tab restores 8 guides');

    await page.click('#guide-grid [data-article="choose-right-tree"]');
    await waitOpen(page, '#article-modal');
    eq(await txt(page, '#article-title'), 'How to choose the right tree for your yard', 'article title');
    eq(await cnt(page, '#article-content .article-related .related-card'), 3, 'three related products');
    assert(await page.locator('#article-content .article-takeaway').isVisible(), 'takeaway visible');

    await page.click('#article-content [data-related-product]');
    await waitClosed(page, '#article-modal', 'article closes when related tree opens');
    await waitOpen(page, '#quick-view', 'related product opens quick view');
    eq(await txt(page, '#qv-title'), 'Thuja Green Giant Arborvitae', 'related product title');
    await page.keyboard.press('Escape');
    await waitClosed(page, '#quick-view');
  });

  /* ------------------------------- matchmaker ------------------------------ */
  await test('matchmaker: back navigation, outdoor results, match view and restart', async (page) => {
    eq(await tcontent(page, '#quiz-panel .quiz-count'), 'Question 1 of 4', 'quiz starts at question 1');
    assert(await page.locator('#quiz-panel [data-quiz-back]').isDisabled(), 'back disabled on first question');

    await page.click('#quiz-panel [data-quiz-option="full"]');
    await waitFn(page, () => document.querySelector('#quiz-panel .quiz-count').textContent.includes('Question 2 of 4'), null, 'advance to question 2');
    await page.click('#quiz-panel [data-quiz-back]');
    await waitFn(page, () => document.querySelector('#quiz-panel .quiz-count').textContent.includes('Question 1 of 4'), null, 'back to question 1');
    eq(await attr(page, '#quiz-panel [data-quiz-option="full"]', 'aria-pressed'), 'true', 'previous answer remembered');

    await page.click('#quiz-panel [data-quiz-option="full"]');
    await waitFn(page, () => document.querySelector('#quiz-panel .quiz-count').textContent.includes('Question 2 of 4'), null, 'q2');
    await page.click('#quiz-panel [data-quiz-option="medium"]');
    await waitFn(page, () => document.querySelector('#quiz-panel .quiz-count').textContent.includes('Question 3 of 4'), null, 'q3');
    await page.click('#quiz-panel [data-quiz-option="privacy"]');
    await waitFn(page, () => document.querySelector('#quiz-panel .quiz-count').textContent.includes('Question 4 of 4'), null, 'q4');
    await page.click('#quiz-panel [data-quiz-option="zone-mid"]');
    await waitFn(page, () => document.querySelectorAll('#quiz-panel .match-card').length === 3, null, 'three quiz matches');

    const names = await page.$$eval('#quiz-panel .match-card__body strong', (els) => els.map((e) => e.textContent.trim()));
    eq(names.length, 3, 'three match names');
    const plausible = ['Emerald Green Arborvitae', 'American Pillar Arborvitae', 'Nellie Stevens Holly', 'Thuja Junior Giant'];
    assert(names.every((n) => plausible.includes(n)), 'privacy matches should be evergreen privacy trees — got ' + names.join(', '));
    eq(await cnt(page, '#quiz-panel .match-card--top'), 1, 'one top match highlighted');

    await page.click('#quiz-panel .match-card');
    await waitOpen(page, '#quick-view', 'match opens quick view');
    eq(await txt(page, '#qv-title'), names[0], 'top match opens in quick view');
    await page.keyboard.press('Escape');
    await waitClosed(page, '#quick-view');

    await page.click('#quiz-panel [data-quiz-restart]');
    await waitFn(page, () => document.querySelector('#quiz-panel .quiz-count') && document.querySelector('#quiz-panel .quiz-count').textContent.includes('Question 1 of 4'), null, 'restart returns to question 1');
  });

  await test('matchmaker: indoor answers only recommend houseplants', async (page) => {
    await page.click('#quiz-panel [data-quiz-option="indoor"]');
    await waitFn(page, () => document.querySelector('#quiz-panel .quiz-count').textContent.includes('Question 2 of 4'), null, 'q2');
    await page.click('#quiz-panel [data-quiz-option="small"]');
    await waitFn(page, () => document.querySelector('#quiz-panel .quiz-count').textContent.includes('Question 3 of 4'), null, 'q3');
    await page.click('#quiz-panel [data-quiz-option="easy"]');
    await waitFn(page, () => document.querySelector('#quiz-panel .quiz-count').textContent.includes('Question 4 of 4'), null, 'q4');
    await page.click('#quiz-panel [data-quiz-option="zone-indoor"]');
    await waitFn(page, () => document.querySelectorAll('#quiz-panel .match-card').length === 3, null, 'indoor matches');
    const names = await page.$$eval('#quiz-panel .match-card__body strong', (els) => els.map((e) => e.textContent.trim()));
    eq(names.slice().sort().join(' | '), 'Areca Palm | Monstera Deliciosa | Red Ti Plant', 'indoor results are the three houseplants');
    const reasons = await txt(page, '#quiz-panel .match-card .match-card__reason');
    includes(reasons.toLowerCase(), 'indoor', 'indoor match reason mentions indoor light');
  });

  /* --------------------------------- care ---------------------------------- */
  await test('seasonal care: tabs, checklist progress and per-season memory', async (page) => {
    eq(await cnt(page, '#season-tabs .season-tab'), 4, 'four season tabs');
    eq(await cnt(page, '#season-panel .season-task'), 5, 'five spring tasks');
    includes(await txt(page, '#season-panel .season-progress'), '0 of 5 tasks done', 'initial progress');
    includes(await txt(page, '#season-panel .season-progress'), '5 to go', 'initial remaining');

    await page.click('#season-panel [data-season-task="0"]');
    await page.click('#season-panel [data-season-task="1"]');
    await waitFn(page, () => document.querySelectorAll('#season-panel .season-task.is-done').length === 2, null, 'two tasks done');
    includes(await txt(page, '#season-panel .season-progress'), '2 of 5 tasks done', 'progress after two tasks');
    includes(await txt(page, '#season-panel .season-progress'), '3 to go', 'remaining after two tasks');
    eq(await attr(page, '#season-panel [data-season-task="0"]', 'aria-pressed'), 'true', 'task aria-pressed');

    await page.click('#season-panel [data-season-task="0"]');
    await waitFn(page, () => document.querySelectorAll('#season-panel .season-task.is-done').length === 1, null, 'untick first task');
    includes(await txt(page, '#season-panel .season-progress'), '1 of 5 tasks done', 'progress after untick');

    await page.click('#season-tabs [data-season="winter"]');
    await waitFn(page, () => document.querySelector('#season-panel .season-card__title').textContent.trim() === 'Prune, protect, and plan', null, 'winter panel');
    eq(await cnt(page, '#season-panel .season-task.is-done'), 0, 'winter starts fresh');
    eq(await attr(page, '#season-tabs [data-season="winter"]', 'aria-pressed'), 'true', 'winter tab pressed');

    await page.click('#season-tabs [data-season="spring"]');
    await waitFn(page, () => document.querySelectorAll('#season-panel .season-task.is-done').length === 1, null, 'spring progress remembered');
    includes(await txt(page, '#season-panel .season-progress'), '1 of 5 tasks done', 'spring progress restored');
  });

  /* --------------------------------- FAQ ----------------------------------- */
  await test('FAQ: accordion toggles one item at a time and footer deep-links open it', async (page) => {
    eq(await cnt(page, '#faq-list .faq-item'), 8, 'eight FAQs');
    assert(await isOpen(page, '#faq-list .faq-item'), 'first FAQ open by default');
    eq(await attr(page, '#faq-list [data-faq-toggle="shipping"]', 'aria-expanded'), 'true', 'shipping expanded by default');

    await page.click('#faq-list [data-faq-toggle="guarantee"]');
    await waitFn(page, () => document.querySelector('#faq-list .faq-item[data-faq="guarantee"]').classList.contains('is-open'), null, 'guarantee opens');
    assert(!(await page.evaluate(() => document.querySelector('#faq-list .faq-item[data-faq="shipping"]').classList.contains('is-open'))), 'shipping closes when guarantee opens');
    eq(await attr(page, '#faq-list [data-faq-toggle="guarantee"]', 'aria-expanded'), 'true', 'guarantee aria-expanded');

    await page.click('#faq-list [data-faq-toggle="guarantee"]');
    await waitFn(page, () => document.querySelectorAll('#faq-list .faq-item.is-open').length === 0, null, 'clicking again closes the FAQ');

    await page.click('footer [data-open-faq="help-choose"]');
    await waitFn(page, () => document.querySelector('#faq-list .faq-item[data-faq="help-choose"]').classList.contains('is-open'), null, 'footer link opens matching FAQ');
    eq(await cnt(page, '#faq-list .faq-item.is-open'), 1, 'only one FAQ open');
  });

  /* ------------------------------ newsletter ------------------------------- */
  await test('newsletter: invalid email is rejected, valid email shows success state', async (page) => {
    await page.fill('#newsletter-email', 'not-an-email');
    await page.click('#newsletter-form button[type="submit"]');
    await page.waitForTimeout(200);
    eq(await cnt(page, '#newsletter-action .newsletter-success'), 0, 'success not shown for invalid email');
    eq(await cnt(page, '#newsletter-form'), 1, 'form still present after invalid submit');

    await page.fill('#newsletter-email', 'maya@example.com');
    await page.click('#newsletter-form button[type="submit"]');
    await waitFn(page, () => !!document.querySelector('#newsletter-action .newsletter-success'), null, 'newsletter success card');
    includes(await txt(page, '#newsletter-action .newsletter-success'), 'maya@example.com', 'success echoes email');
    includes(await txt(page, '#toast-stack .toast'), 'subscribed', 'newsletter toast');
  });

  /* -------------------------------- checkout ------------------------------- */
  await test('checkout: validation, priority delivery fee, receipt and cart cleared', async (page) => {
    await page.click('#product-grid .product-card .quick-add');
    await waitOpen(page, '#cart-drawer');
    await page.click('#cart-foot [data-checkout]');
    await waitClosed(page, '#cart-drawer', 'cart closes into checkout');
    await waitOpen(page, '#checkout-modal', 'checkout modal opens');
    await page.waitForTimeout(140);
    eq(await txt(page, '#checkout-title'), 'Almost rooted.', 'checkout title');

    let rows = await summaryRows(page, '#checkout-summary');
    assert(rows.includes('Subtotal E£3,000.00'), 'checkout subtotal — got ' + rows.join(' / '));
    assert(rows.includes('Shipping E£250.00'), 'checkout shipping — got ' + rows.join(' / '));
    assert(rows.includes('Total E£3,250.00'), 'checkout total — got ' + rows.join(' / '));
    eq(await txt(page, '#co-submit-total'), 'E£3,250.00', 'submit button total');

    // empty submit is blocked and focuses the first invalid field
    await page.click('#checkout-form button[type="submit"]');
    await page.waitForTimeout(180);
    eq(await cnt(page, '#checkout-content .checkout-success'), 0, 'empty submit does not place an order');
    assert(await page.locator('#checkout-form').count() === 1, 'form still visible after blocked submit');
    eq(await page.evaluate(() => document.activeElement && document.activeElement.id), 'co-email', 'first invalid field focused');

    // the form asks for an Egyptian governorate — no US states, no ZIP code
    eq(await cnt(page, '#co-zip'), 0, 'checkout has no ZIP code field');
    eq(await txt(page, 'label[for="co-state"]'), 'Governorate', 'governorate label');
    const govOptions = await page.$$eval('#co-state option', (els) => els.map((o) => o.value));
    eq(govOptions.length, 28, '27 governorates plus the placeholder option');
    eq(govOptions[0], '', 'placeholder option first');
    for (const g of ['Cairo', 'Aswan', 'Alexandria', 'Luxor', 'Giza', 'Red Sea', 'Kafr El Sheikh']) {
      assert(govOptions.includes(g), 'governorate option ' + g);
    }
    await fillCheckout(page, { state: '' });
    await page.click('#checkout-form button[type="submit"]');
    await page.waitForTimeout(180);
    eq(await cnt(page, '#checkout-content .checkout-success'), 0, 'missing governorate rejected');
    eq(await page.evaluate(() => document.activeElement && document.activeElement.id), 'co-state', 'governorate field focused when invalid');
    await page.selectOption('#co-state', 'Cairo');

    // priority delivery adds E£500 and updates both summary and button total
    await page.locator('.delivery-opt', { hasText: 'Priority delivery' }).click();
    await waitFn(page, () => document.querySelector('#co-submit-total').textContent.trim() === 'E£3,750.00', null, 'priority fee adds E£500 to button total');
    rows = await summaryRows(page, '#checkout-summary');
    assert(rows.includes('Priority delivery E£500.00'), 'priority row E£500.00 — got ' + rows.join(' / '));
    assert(rows.includes('Total E£3,750.00'), 'priority total E£3,750.00 — got ' + rows.join(' / '));

    await page.locator('.delivery-opt', { hasText: 'Standard delivery' }).click();
    await waitFn(page, () => document.querySelector('#co-submit-total').textContent.trim() === 'E£3,250.00', null, 'standard delivery removes fee');
    assert(!(await summaryRows(page, '#checkout-summary')).some((r) => r.includes('Priority delivery')), 'priority row removed for standard');

    await page.locator('.delivery-opt', { hasText: 'Priority delivery' }).click();
    await waitFn(page, () => document.querySelector('#co-submit-total').textContent.trim() === 'E£3,750.00', null, 'priority re-selected');

    await page.click('#checkout-form button[type="submit"]');
    await waitFn(page, () => !!document.querySelector('#checkout-content .checkout-success'), null, 'order confirmation');
    const receipt = await page.$$eval('#checkout-content .order-receipt__row', (els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
    assert(/^Order number SHG-[A-Z0-9]{5}-\d{3}$/.test(receipt[0]), 'order number format — got ' + receipt[0]);
    eq(receipt[1], 'Delivery Priority · 1–2 business days', 'receipt delivery row');
    eq(receipt[2], 'Items 1 item · 1 plant', 'receipt items row');
    eq(receipt[3], 'Total (demo) E£3,750.00', 'receipt total row');
    includes(await txt(page, '#checkout-content .checkout-success'), 'maya@example.com', 'receipt echoes email');
    includes(await txt(page, '#checkout-content .checkout-success'), 'Maya', 'receipt greets by first name');
    eq(await txt(page, '#cart-count'), '0', 'cart cleared after order');

    await page.click('#checkout-content [data-checkout-done]');
    await waitClosed(page, '#checkout-modal', 'keep exploring closes checkout');
    await page.click('.cart-btn');
    await waitOpen(page, '#cart-drawer');
    includes(await txt(page, '#cart-body .cart-empty'), 'Your cart is feeling light', 'cart is empty after checkout');
    await page.keyboard.press('Escape');
  });

  await test('checkout: promo discount carries into the summary and closing keeps the cart', async (page) => {
    await page.click('#privacy [data-add-bundle]');
    await waitOpen(page, '#cart-drawer');
    await page.fill('#promo-input', 'ROOT15');
    await page.click('#promo-form button[type="submit"]');
    await waitFn(page, () => !!document.querySelector('#cart-foot .summary-row--discount'), null, 'promo applied before checkout');
    await page.click('#cart-foot [data-checkout]');
    await waitOpen(page, '#checkout-modal');

    const rows = await summaryRows(page, '#checkout-summary');
    assert(rows.includes('ROOT15 · 15% off −E£4,492.50'), 'checkout shows ROOT15 discount — got ' + rows.join(' / '));
    assert(rows.includes('Total E£25,457.50'), 'checkout discounted total — got ' + rows.join(' / '));
    includes(await txt(page, '#checkout-summary .checkout-demo-note'), '12 plants in this order', 'checkout plant count');
    eq(await txt(page, '#co-submit-total'), 'E£25,457.50', 'submit total reflects promo');

    await page.keyboard.press('Escape');
    await waitClosed(page, '#checkout-modal', 'Esc closes checkout');
    eq(await txt(page, '#cart-count'), '1', 'cart preserved when checkout is abandoned');
    await page.click('.cart-btn');
    await waitOpen(page, '#cart-drawer');
    eq(await cnt(page, '#cart-body .promo-applied'), 1, 'promo still applied after abandoning checkout');
    assert((await summaryRows(page, '#cart-foot')).includes('Total E£25,457.50'), 'cart total still discounted');
    await page.keyboard.press('Escape');
  });

  /* ------------------------------ mobile nav ------------------------------- */
  await test('mobile: hamburger menu, Esc close, and anchor navigation', async (page) => {
    assert(await page.locator('.header__menu-btn').isVisible(), 'menu button visible on mobile');
    assert(!(await page.locator('.primary-nav').isVisible()), 'desktop nav hidden on mobile');

    await page.click('.header__menu-btn');
    await waitOpen(page, '#mobile-nav', 'mobile nav opens');
    assert(await page.evaluate(() => document.body.classList.contains('no-scroll')), 'scroll locked while menu open');

    await page.keyboard.press('Escape');
    await waitClosed(page, '#mobile-nav', 'Esc closes mobile nav');
    assert(!(await page.evaluate(() => document.body.classList.contains('no-scroll'))), 'scroll unlocked after menu closes');

    await page.click('.header__menu-btn');
    await waitOpen(page, '#mobile-nav');
    await page.click('#mobile-nav a[href="#guide"]');
    await waitClosed(page, '#mobile-nav', 'menu closes when a link is chosen');
    await waitFn(page, () => window.scrollY > 1500, null, 'page scrolls to field notes');
    await page.waitForTimeout(350);
    const top = await page.evaluate(() => document.getElementById('guide').getBoundingClientRect().top);
    assert(top > -60 && top < 320, `#guide should land near the top of the viewport, got top=${Math.round(top)}`);
  }, { viewport: { width: 390, height: 844 } });

  /* ------------------------------ persistence ------------------------------ */
  await test('persistence: cart, promo and wishlist survive a page reload', async (page) => {
    await page.click('#privacy [data-add-bundle]');
    await waitOpen(page, '#cart-drawer');
    await page.fill('#promo-input', 'ROOT15');
    await page.click('#promo-form button[type="submit"]');
    await waitFn(page, () => !!document.querySelector('#cart-foot .summary-row--discount'), null, 'promo applied');
    await page.keyboard.press('Escape');
    await waitClosed(page, '#cart-drawer');
    await page.click('#product-grid .wish-btn');
    await waitFn(page, () => document.querySelector('#wishlist-count').textContent.trim() === '1', null, 'wishlist saved');

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#product-grid .product-card');
    await page.waitForTimeout(150);
    eq(await txt(page, '#cart-count'), '1', 'cart count restored after reload');
    eq(await txt(page, '#wishlist-count'), '1', 'wishlist count restored after reload');
    eq(await attr(page, '#product-grid .product-card .wish-btn', 'aria-pressed'), 'true', 'wishlist heart restored after reload');

    await page.click('.cart-btn');
    await waitOpen(page, '#cart-drawer');
    eq(await txt(page, '#cart-body .cart-item__name'), 'The Living Fence Bundle', 'cart item rebuilt from storage');
    eq(await cnt(page, '#cart-body .promo-applied'), 1, 'promo restored after reload');
    assert((await summaryRows(page, '#cart-foot')).includes('Total E£25,457.50'), 'discounted total restored after reload');
    await page.keyboard.press('Escape');
    await waitClosed(page, '#cart-drawer');
  });

  /* --------------------------- accessibility polish ------------------------ */
  await test('a11y: skip link reveal, focus trap in modal, focus return and toast copy', async (page) => {
    const hiddenBefore = await page.evaluate(() => document.querySelector('.skip-link').getBoundingClientRect().bottom <= 0);
    assert(hiddenBefore, 'skip link hidden off-screen by default');
    await page.keyboard.press('Tab');
    await page.waitForTimeout(380);
    const skip = await page.evaluate(() => {
      const a = document.activeElement;
      return { cls: a ? a.className : '', top: a ? Math.round(a.getBoundingClientRect().top) : -999 };
    });
    includes(skip.cls, 'skip-link', 'first Tab reaches the skip link');
    assert(skip.top >= 0, 'skip link visible when focused, top=' + skip.top);
    await page.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });

    // toast on copying the promo code
    await page.click('[data-copy-promo="ROOT15"]');
    await waitFn(page, () => {
      const t = document.querySelector('#toast-stack .toast');
      return !!t && t.textContent.includes('ROOT15');
    }, null, 'promo copy toast');
    includes(await txt(page, '#toast-stack .toast'), 'ROOT15', 'copy toast mentions ROOT15');

    // focus is trapped inside quick view
    await page.click('#product-grid .product-card .product-title-btn');
    await waitOpen(page, '#quick-view');
    await page.waitForTimeout(160);
    for (let i = 0; i < 25; i += 1) {
      await page.keyboard.press('Tab');
      const inside = await page.evaluate(() => document.getElementById('quick-view').contains(document.activeElement));
      assert(inside, `focus escaped quick view on Tab #${i + 1}`);
    }
    await page.keyboard.press('Escape');
    await waitClosed(page, '#quick-view');
    assert(!(await page.evaluate(() => document.body.classList.contains('no-scroll'))), 'scroll unlocked after closing quick view');
    const backOnTrigger = await page.evaluate(() => {
      const a = document.activeElement;
      return !!a && a.classList.contains('product-title-btn');
    });
    assert(backOnTrigger, 'focus returns to the product button after closing the modal');
  }, { reducedMotion: 'no-preference' });

  await browser.close();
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
    await browser.close().catch(() => {});
  }
  const total = passed.length + failed.length;
  console.log(`\n${passed.length}/${total} passed, ${failed.length} failed`);
  if (failed.length) {
    console.log('\nFailures:');
    failed.forEach((f) => console.log(` - ${f.name}: ${f.error}`));
    process.exit(1);
  }
})();
