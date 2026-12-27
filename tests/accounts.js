/* Shagar Tree Co. — customer accounts, admin customers view, and Arabic storefront tests.
   Runs against the throwaway server started by tests/run.js (fresh data folder per suite). */
const { chromium, request } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const SITE = process.env.SITE_URL || 'http://localhost:4173/';
const ORIGIN = new URL(SITE).origin;
const ADMIN_URL = new URL('admin', SITE).toString();
const ADMIN_EMAIL = 'owner@shagartree.test';
const ADMIN_PASSWORD = 'owner-strong-pass-1';
const MAYA = { firstName: 'Maya', lastName: 'Rivera', email: 'maya@example.com', password: 'maya-strong-pass-1' };
const NOUR = { firstName: 'Nour', lastName: 'Hassan', email: 'nour@example.com', password: 'nour-strong-pass-1' };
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
const shared = { api: null, maya: null, ui: null };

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
const cnt = (page, sel) => page.locator(sel).count();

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
const jsonHeaders = { 'X-Requested-With': 'shagar-account' };

function watch(page, errors, ignore) {
  const noise = ignore || [];
  const answered = new Set();
  const push = (msg) => { if (!noise.some((ig) => msg.includes(ig))) errors.push(msg); };
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const loc = m.location() && m.location().url ? ' ' + m.location().url : '';
    push('console: ' + m.text() + loc);
  });
  page.on('pageerror', (e) => push('pageerror: ' + e.message));
  page.on('response', (r) => {
    if (r.status() < 400) answered.add(r.url());
    else push('http ' + r.status() + ': ' + r.url());
  });
  page.on('requestfailed', (r) => {
    // Fire-and-forget POSTs keep an unread response body open; a later reload
    // reports them as ERR_ABORTED even though the server already answered.
    if (answered.has(r.url()) && r.failure() && r.failure().errorText === 'net::ERR_ABORTED') return;
    push('requestfailed: ' + r.url());
  });
}

async function openStorefront(context, errors, ignore) {
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  watch(page, errors, ignore);
  await page.goto(SITE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#product-grid .product-card');
  await page.evaluate(() => document.fonts.ready.then(() => true));
  return page;
}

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

/* --------------------------------- tests -------------------------------- */
async function run() {
  console.log('\nShagar Tree Co. — customer accounts & Arabic storefront E2E\n');
  const api = await request.newContext({ baseURL: ORIGIN });
  shared.api = api;

  /* ------------------------------ security ------------------------------- */
  await test('security: account APIs require the CSRF header and JSON, and stay separated from admin', async () => {
    const me = await api.get('/api/auth/me');
    eq(me.status(), 200, 'me status');
    eq((await me.json()).user, null, 'me returns null for a visitor');

    const orders = await api.get('/api/account/orders');
    eq(orders.status(), 401, 'account orders require a session');
    eq((await orders.json()).error, 'Sign in required.', 'account orders message');

    for (const [p, body] of [['/api/auth/signup', { firstName: 'A', lastName: 'B', email: 'a@b.co', password: 'longenough1' }], ['/api/auth/login', { email: 'a@b.co', password: 'longenough1' }], ['/api/auth/logout', {}]]) {
      const res = await api.post(p, { headers: { 'Content-Type': 'application/json' }, data: body });
      eq(res.status(), 403, `${p} without the X-Requested-With header is refused`);
      eq((await res.json()).error, 'Missing request header.', `${p} CSRF message`);
    }

    // A cross-site form post (text/plain) is refused even with the header forged.
    const plain = await api.post('/api/auth/login', { headers: Object.assign({ 'Content-Type': 'text/plain' }, jsonHeaders), data: '{"email":"a@b.co","password":"longenough1"}' });
    eq(plain.status(), 415, 'non-JSON login body is refused');
    eq((await plain.json()).error, 'Expected application/json.', 'content-type message');

    eq((await api.get('/api/admin/store')).status(), 401, 'admin store is not readable by visitors');
    eq((await api.get('/api/admin/export')).status(), 401, 'admin export is not readable by visitors');
    for (const p of ['/data/customers.json', '/data/admin.json', '/data/store.json']) {
      eq((await api.get(p)).status(), 404, `${p} must not be served`);
    }
  });

  /* ------------------------------- signup -------------------------------- */
  await test('signup: field validation, email normalization, password-free response, HttpOnly cookie', async () => {
    const post = (body) => api.post('/api/auth/signup', { headers: jsonHeaders, data: body });
    const errOf = async (res) => (await res.json()).error;
    const good = { firstName: MAYA.firstName, lastName: MAYA.lastName, email: MAYA.email, password: MAYA.password };

    let res = await post(Object.assign({}, good, { firstName: '' }));
    eq(res.status(), 400, 'missing first name status');
    eq(await errOf(res), 'Enter your first name.', 'missing first name message');

    res = await post(Object.assign({}, good, { lastName: '  ' }));
    eq(res.status(), 400, 'missing last name status');
    eq(await errOf(res), 'Enter your last name.', 'missing last name message');

    res = await post(Object.assign({}, good, { email: 'not-an-email' }));
    eq(res.status(), 400, 'bad email status');
    eq(await errOf(res), 'Enter a valid email address.', 'bad email message');

    res = await post(Object.assign({}, good, { password: 'short' }));
    eq(res.status(), 400, 'short password status');
    eq(await errOf(res), 'Password must be at least 8 characters.', 'short password message');

    res = await post(Object.assign({}, good, { password: 'x'.repeat(201) }));
    eq(res.status(), 400, 'overlong password status');
    eq(await errOf(res), 'Password is too long.', 'overlong password message');

    res = await post(Object.assign({}, good, { email: '  Maya@Example.COM ' }));
    eq(res.status(), 201, 'signup succeeds');
    const sc = res.headers()['set-cookie'] || '';
    assert(/^shagar_customer=[a-f0-9]{64};/.test(sc), 'customer cookie token — got ' + sc);
    includes(sc, 'HttpOnly', 'customer cookie is HttpOnly');
    includes(sc, 'SameSite=Strict', 'customer cookie is SameSite=Strict');
    includes(sc, 'Path=/', 'customer cookie is scoped to the site');
    includes(sc, 'Max-Age=2592000', 'customer cookie lasts 30 days');
    assert(!/;\s*Secure/i.test(sc), 'plain-HTTP signup cookie is not marked Secure');

    const body = await res.json();
    eq(body.ok, true, 'signup ok');
    assert(/^c_[a-f0-9]{16}$/.test(body.user.id), 'customer id shape — got ' + body.user.id);
    eq(body.user.firstName, MAYA.firstName, 'first name echoed');
    eq(body.user.lastName, MAYA.lastName, 'last name echoed');
    eq(body.user.email, 'maya@example.com', 'email is trimmed and lowercased');
    assert(!isNaN(new Date(body.user.createdAt).getTime()), 'createdAt is a timestamp');
    eq(Object.keys(body.user).sort().join(','), 'createdAt,email,firstName,id,lastName', 'response carries public fields only (no password, hash or salt)');
    shared.maya = body.user;

    const me = await (await api.get('/api/auth/me')).json();
    eq(me.user.id, body.user.id, 'signup signs the customer in');

    eq((await api.get('/api/admin/store')).status(), 401, 'a customer session cannot read admin data');
    eq((await api.get('/api/admin/export')).status(), 401, 'a customer session cannot export backups');

    // duplicate email (different case) is refused without revealing anything else
    res = await post(Object.assign({}, good, { email: 'MAYA@example.com' }));
    eq(res.status(), 409, 'duplicate email status');
    eq(await errOf(res), 'An account with this email already exists. Try signing in.', 'duplicate email message');

    // on-disk record: salted scrypt hash, never the password itself
    if (process.env.SHAGAR_DATA_DIR) {
      const raw = fs.readFileSync(path.join(process.env.SHAGAR_DATA_DIR, 'customers.json'), 'utf8');
      assert(!raw.includes(MAYA.password), 'customers.json does not store the plain password');
      const stored = JSON.parse(raw);
      eq(stored.length, 1, 'one customer stored so far');
      assert(/^[a-f0-9]{32}$/.test(stored[0].salt), 'stored salt is 16 random bytes of hex');
      assert(/^[a-f0-9]{128}$/.test(stored[0].hash), 'stored hash is a 64-byte scrypt output in hex');
    }
  });

  /* ------------------------- login / logout / cookie --------------------- */
  await test('login: wrong credentials rejected, tampered cookie ignored, logout ends the session', async () => {
    const api2 = await request.newContext({ baseURL: ORIGIN });
    try {
      const login = (body, extra) => api2.post('/api/auth/login', { headers: Object.assign({}, jsonHeaders, extra || {}), data: body });

      let res = await login({ email: MAYA.email, password: 'definitely-wrong-pw' });
      eq(res.status(), 401, 'wrong password status');
      eq((await res.json()).error, 'That email or password is not correct.', 'wrong password message');

      res = await login({ email: 'nobody@example.com', password: MAYA.password });
      eq(res.status(), 401, 'unknown email status');
      eq((await res.json()).error, 'That email or password is not correct.', 'unknown email gets the same message');

      res = await login({ email: '  MAYA@Example.com ', password: MAYA.password });
      eq(res.status(), 200, 'correct login succeeds');
      const sc = res.headers()['set-cookie'] || '';
      const token = (/shagar_customer=([a-f0-9]{64})/.exec(sc) || [])[1];
      assert(token, 'login sets a customer cookie — got ' + sc);
      eq((await res.json()).user.id, shared.maya.id, 'login returns the customer');
      eq((await (await api2.get('/api/auth/me')).json()).user.email, MAYA.email, 'me works with the login session');

      // HTTPS (behind a TLS-terminating proxy) marks the cookie Secure
      const httpsCtx = await request.newContext({ baseURL: ORIGIN });
      try {
        const httpsRes = await httpsCtx.post('/api/auth/login', {
          headers: Object.assign({}, jsonHeaders, { 'X-Forwarded-Proto': 'https' }),
          data: { email: MAYA.email, password: MAYA.password },
        });
        eq(httpsRes.status(), 200, 'HTTPS login succeeds');
        assert(/;\s*Secure/i.test(httpsRes.headers()['set-cookie'] || ''), 'HTTPS customer cookie is marked Secure — got ' + httpsRes.headers()['set-cookie']);
      } finally {
        await httpsCtx.dispose();
      }

      // logout clears the cookie server-side and client-side
      const out = await api2.post('/api/auth/logout', { headers: jsonHeaders, data: {} });
      eq(out.status(), 200, 'logout status');
      eq((await out.json()).ok, true, 'logout ok');
      includes(out.headers()['set-cookie'] || '', 'shagar_customer=;', 'logout clears the cookie');
      includes(out.headers()['set-cookie'] || '', 'Max-Age=0', 'logout cookie expires immediately');
      eq((await (await api2.get('/api/auth/me')).json()).user, null, 'me is null after logout');
      eq((await api2.get('/api/account/orders')).status(), 401, 'orders require signing in again after logout');

      // a forged or stale cookie is useless
      const forged = await api2.get('/api/auth/me', { headers: { Cookie: 'shagar_customer=' + 'ab'.repeat(32) } });
      eq((await forged.json()).user, null, 'a forged cookie does not authenticate');
      const replay = await api2.get('/api/auth/me', { headers: { Cookie: 'shagar_customer=' + token } });
      eq((await replay.json()).user, null, 'a logged-out session token cannot be replayed');
    } finally {
      await api2.dispose();
    }
  });

  /* ------------------ storefront UI: signup, checkout, account ----------- */
  await test('storefront: sign up, order while signed in, see it in My account, sign out and back in', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const errors = [];
    try {
      const page = await openStorefront(context, errors, ['/api/auth/login']);
      const label = () => txt(page, '#account-btn-label');
      eq(await label(), 'Sign in', 'signed-out header label');
      eq(await page.evaluate(() => document.querySelector('.account-btn').classList.contains('is-signed-in')), false, 'signed-out button style');

      await page.click('.account-btn');
      await waitOpen(page, '#auth-modal');
      eq(await txt(page, '#auth-title'), 'Welcome back', 'sign-in modal title');
      eq(await cnt(page, '#auth-first'), 0, 'sign-in asks for email + password only');

      await page.click('#auth-modal [data-auth-switch]');
      await page.waitForSelector('#auth-first');
      eq(await txt(page, '#auth-title'), 'Create your account', 'sign-up modal title');

      await page.click('#auth-submit');
      await page.waitForSelector('#auth-content .auth-alert');
      eq(await txt(page, '#auth-content .auth-alert'), 'Please enter your first and last name.', 'empty sign-up validation');

      await page.fill('#auth-first', NOUR.firstName);
      await page.fill('#auth-last', NOUR.lastName);
      await page.fill('#auth-email', NOUR.email);
      await page.fill('#auth-password', 'short');
      await page.click('#auth-submit');
      await waitFn(page, () => {
        const el = document.querySelector('#auth-content .auth-alert');
        return !!el && el.textContent.includes('Use at least 8 characters.');
      }, null, 'short password validation in the modal');

      await page.fill('#auth-password', NOUR.password);
      await page.click('#auth-submit');
      await waitClosed(page, '#auth-modal', 'auth modal closes after signup');
      await waitFn(page, () => {
        const el = document.querySelector('#account-btn-label');
        return !!el && el.textContent === 'My account' && document.querySelector('.account-btn').classList.contains('is-signed-in');
      }, null, 'header switches to My account');
      eq(await label(), 'My account', 'signed-in header label');

      // the 30-day cookie survives a reload
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#product-grid .product-card');
      await waitFn(page, () => {
        const el = document.querySelector('#account-btn-label');
        return !!el && el.textContent === 'My account';
      }, null, 'still signed in after a reload');

      const me = await page.evaluate(() => fetch('/api/auth/me').then((r) => r.json()));
      assert(me.user && /^c_[a-f0-9]{16}$/.test(me.user.id), 'page session belongs to the new account');
      eq(me.user.email, NOUR.email, 'page session email');
      eq(await page.evaluate(() => document.cookie.includes('shagar_customer')), false, 'customer cookie is invisible to page scripts');

      // check out while signed in
      await page.click('#product-grid .product-card .quick-add');
      await waitOpen(page, '#cart-drawer');
      await page.click('#cart-foot [data-checkout]');
      await waitClosed(page, '#cart-drawer', 'cart drawer closes for checkout');
      await page.waitForSelector('#checkout-form');
      eq(await page.inputValue('#co-email'), NOUR.email, 'checkout email prefilled from the account');
      eq(await page.inputValue('#co-first'), NOUR.firstName, 'checkout first name prefilled');
      eq(await page.inputValue('#co-last'), NOUR.lastName, 'checkout last name prefilled');
      await page.fill('#co-street', '12 Nile St, Maadi');
      await page.fill('#co-city', 'Maadi');
      await page.selectOption('#co-state', 'Cairo');
      const submitTotal = await txt(page, '#co-submit-total');
      assert(/^E£[\d,]+\.\d{2}$/.test(submitTotal), 'checkout total uses Egyptian pounds — got ' + submitTotal);
      await page.click('#checkout-form button[type="submit"]');
      await page.waitForSelector('#checkout-content .order-receipt__row');
      const first = await txt(page, '#checkout-content .order-receipt__row');
      assert(/^Order number SHG-[A-Z0-9]{5}-\d{3}$/.test(first), 'order number format — got ' + first);
      const orderId = first.replace('Order number', '').trim();
      await page.click('#checkout-content [data-checkout-done]');
      await waitClosed(page, '#checkout-modal', 'receipt closes');

      // the order is listed in My account
      await page.click('.account-btn');
      await waitOpen(page, '#account-modal');
      eq(await txt(page, '#account-title'), 'Hi, Nour', 'account greeting');
      const facts = await txt(page, '.account-facts');
      includes(facts, 'Nour Hassan', 'account facts show the full name');
      includes(facts, NOUR.email, 'account facts show the email');
      await page.waitForSelector('#account-orders .account-order');
      const orderCard = await txt(page, '.account-order');
      includes(orderCard, orderId, 'account lists the new order');
      includes(orderCard, 'Standard delivery', 'account order delivery line');
      includes(orderCard, '1 plant', 'account order plant count');
      eq(await txt(page, '.account-order__foot strong'), submitTotal, 'account order total matches the checkout total');
      eq(await page.evaluate(() => document.querySelectorAll('#account-orders .account-order').length), 1, 'exactly one order listed');

      const nourOrders = await page.evaluate(async () => {
        const r = await fetch('/api/account/orders');
        return { status: r.status, body: await r.json() };
      });
      eq(nourOrders.status, 200, 'orders API status while signed in');
      eq(nourOrders.body.orders.length, 1, 'orders API returns only the signed-in customer\'s order');
      const order = nourOrders.body.orders[0];
      eq(order.id, orderId, 'orders API id matches the receipt');
      eq(order.customer.email, NOUR.email, 'order email is the account email');
      eq(order.customer.state, 'Cairo', 'order stores the chosen governorate');
      eq(order.customer.city, 'Maadi', 'order stores the city');
      eq('zip' in order.customer, false, 'order no longer stores a ZIP code');
      eq(order.customerId, me.user.id, 'order is linked to the account');
      eq(order.shipping, order.subtotal >= 5000 ? 0 : 250, 'shipping follows the EGP free-shipping threshold');
      eq(order.total, r2(order.subtotal - order.discount + order.shipping + order.priorityFee), 'order total adds up');

      shared.ui = { orderId, total: submitTotal, userId: me.user.id, order };

      // sign out
      await page.click('[data-account-logout]');
      await waitClosed(page, '#account-modal', 'account modal closes after signing out');
      await waitFn(page, () => {
        const el = document.querySelector('#account-btn-label');
        return !!el && el.textContent === 'Sign in' && !document.querySelector('.account-btn').classList.contains('is-signed-in');
      }, null, 'header returns to Sign in');
      eq((await page.evaluate(() => fetch('/api/auth/me').then((r) => r.json()))).user, null, 'session is gone after signing out');

      // sign back in through the modal: wrong password first, then the right one
      await page.click('.account-btn');
      await waitOpen(page, '#auth-modal');
      eq(await txt(page, '#auth-title'), 'Welcome back', 'sign-in modal after signing out');
      await page.fill('#auth-email', NOUR.email);
      await page.fill('#auth-password', 'wrong-password-1');
      await page.click('#auth-submit');
      await page.waitForSelector('#auth-content .auth-alert');
      eq(await txt(page, '#auth-content .auth-alert'), 'That email or password is not correct.', 'wrong password message in the modal');
      eq(await page.evaluate(() => document.querySelector('#auth-modal').classList.contains('is-open')), true, 'modal stays open after a wrong password');

      await page.fill('#auth-password', NOUR.password);
      await page.click('#auth-submit');
      await waitClosed(page, '#auth-modal', 'auth modal closes after signing in');
      await waitFn(page, () => {
        const el = document.querySelector('#account-btn-label');
        return !!el && el.textContent === 'My account';
      }, null, 'header switches to My account after signing in');

      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#product-grid .product-card');
      await waitFn(page, () => {
        const el = document.querySelector('#account-btn-label');
        return !!el && el.textContent === 'My account';
      }, null, 'login survives a reload');

      const allowed = errors.slice();
      if (allowed.length) throw new Error('storefront runtime errors: ' + allowed.join(' | '));
    } finally {
      await context.close().catch(() => {});
    }
  });

  /* --------------------------- order isolation --------------------------- */
  await test('privacy: a signed-in order ignores a typed email, and customers cannot see each other\'s orders', async () => {
    assert(shared.maya && shared.ui, 'earlier signup and UI tests ran');
    const mayaId = shared.maya.id;

    const badGov = await shared.api.post('/api/orders', {
      data: {
        orderId: 'SHG-BAD01-101',
        items: [{ kind: 'product', id: 'meyer-lemon', sizeIndex: 0, qty: 1 }],
        customer: { email: 'maya@example.com', firstName: 'Maya', lastName: 'Rivera', street: '1 Nile St', city: 'Raleigh', state: 'NC' },
      },
    });
    eq(badGov.status(), 400, 'a US state code is refused');
    eq((await badGov.json()).error, 'Please choose a valid governorate.', 'invalid governorate message');

    const placed = await shared.api.post('/api/orders', {
      data: {
        orderId: 'SHG-MAYA1-101',
        delivery: 'standard',
        items: [{ kind: 'product', id: 'meyer-lemon', sizeIndex: 0, qty: 1 }],
        customer: { email: 'spoof@example.com', firstName: 'Maya', lastName: 'Rivera', street: '1 Nile St', city: 'Maadi', state: 'Cairo' },
      },
    });
    eq(placed.status(), 201, 'signed-in order accepted');
    const placedBody = await placed.json();
    eq(placedBody.orderId, 'SHG-MAYA1-101', 'order id echoed');
    eq(placedBody.total, 3500, 'server prices the order in EGP (E£3,250 + E£250 shipping)');

    const mine = await shared.api.get('/api/account/orders');
    eq(mine.status(), 200, 'orders status for Maya');
    const list = (await mine.json()).orders;
    eq(list.length, 1, 'Maya sees exactly her own order');
    eq(list[0].id, 'SHG-MAYA1-101', 'Maya\'s order id');
    eq(list[0].customerId, mayaId, 'order linked to Maya\'s account id');
    eq(list[0].customer.email, 'maya@example.com', 'typed checkout email is replaced by the account email');
    assert(!JSON.stringify(list).includes(shared.ui.orderId), 'Maya cannot see Nour\'s order');
    assert(list[0].subtotal === 3250 && list[0].shipping === 250, 'prices stored in EGP');

    eq(shared.ui.order.id, shared.ui.orderId, 'Nour\'s order from the storefront is in the store');
    assert(shared.ui.order.customerId !== mayaId, 'Nour\'s order belongs to a different account');
    eq(shared.ui.order.customerId, shared.ui.userId, 'Nour\'s order is linked to Nour');

    const guest = await request.newContext({ baseURL: ORIGIN });
    try {
      const res = await guest.get('/api/account/orders');
      eq(res.status(), 401, 'a guest cannot read any orders');
    } finally {
      await guest.dispose();
    }
  });

  /* ------------------------ admin customers & backup --------------------- */
  await test('admin: Customers view lists accounts, and exports never carry passwords', async () => {
    const adminApi = await request.newContext({ baseURL: ORIGIN });
    const before = await (await adminApi.get('/api/admin/session')).json();
    eq(before.configured, false, 'admin account does not exist yet on this fresh server');

    const setup = await adminApi.post('/api/admin/setup', {
      headers: { 'X-Requested-With': 'shagar-admin' },
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    });
    eq(setup.status(), 201, 'admin setup succeeds');
    const token = (/shagar_admin=([a-f0-9]{64})/.exec(setup.headers()['set-cookie'] || '') || [])[1];
    assert(token, 'admin session cookie issued');

    // the admin login is bound to the admin email, not just the password
    const wrongEmail = await adminApi.post('/api/admin/login', {
      headers: { 'X-Requested-With': 'shagar-admin' },
      data: { email: 'someone-else@shagartree.test', password: ADMIN_PASSWORD },
    });
    eq(wrongEmail.status(), 401, 'the admin password under a different email is refused');
    eq((await wrongEmail.json()).error, 'That email or password is not correct.', 'admin login failure message');

    const storeRes = await adminApi.get('/api/admin/store');
    eq(storeRes.status(), 200, 'admin store readable with the session');
    const store = await storeRes.json();
    eq(store.customers.length, 2, 'admin store lists both customer accounts');
    for (const c of store.customers) {
      eq(Object.keys(c).sort().join(','), 'createdAt,email,firstName,id,lastName', 'admin store carries public customer fields only');
    }
    assert(!JSON.stringify(store.customers).includes('hash') && !JSON.stringify(store.customers).includes('salt'), 'no password hashes or salts in the admin store payload');
    eq(store.orders.length, 2, 'two orders stored');
    assert(store.orders.every((o) => /^c_[a-f0-9]{16}$/.test(o.customerId || '')), 'both orders carry a customerId');
    eq(store.orders.find((o) => o.id === 'SHG-MAYA1-101').customer.email, 'maya@example.com', 'stored order keeps the account email');

    const exportRes = await adminApi.get('/api/admin/export');
    eq(exportRes.status(), 200, 'backup export status');
    const exportText = await exportRes.text();
    const backup = JSON.parse(exportText);
    eq(backup.customers.length, 2, 'backup includes customers');
    assert(backup.customers.every((c) => !('hash' in c) && !('salt' in c) && !('password' in c)), 'backup customers hold no passwords or hashes');
    assert(!exportText.includes(MAYA.password) && !exportText.includes(NOUR.password), 'backup text contains no customer passwords');
    assert(!exportText.includes(ADMIN_PASSWORD), 'backup text contains no admin password');

    if (process.env.SHAGAR_DATA_DIR) {
      const custRaw = fs.readFileSync(path.join(process.env.SHAGAR_DATA_DIR, 'customers.json'), 'utf8');
      assert(!custRaw.includes(MAYA.password) && !custRaw.includes(NOUR.password), 'customers.json stores no plain passwords');
      const adminRaw = fs.readFileSync(path.join(process.env.SHAGAR_DATA_DIR, 'admin.json'), 'utf8');
      const adminRec = JSON.parse(adminRaw);
      eq(adminRec.email, ADMIN_EMAIL, 'admin.json stores the admin email');
      assert(!adminRaw.includes(ADMIN_PASSWORD), 'admin.json stores no plain password');
      assert(/^[a-f0-9]{128}$/.test(adminRec.hash), 'admin.json keeps a salted scrypt hash');
    }

    // dashboard Customers view
    const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const errors = [];
    try {
      await adminCtx.addCookies([{ name: 'shagar_admin', value: token, url: ORIGIN }]);
      const ap = await adminCtx.newPage();
      ap.setDefaultTimeout(10000);
      watch(ap, errors);
      await ap.goto(ADMIN_URL, { waitUntil: 'domcontentloaded' });
      await ap.waitForSelector('#a-app:not([hidden])');
      waitFn(ap, () => document.querySelector('[data-count="customers"]').textContent === '2', null, 'customers badge to show 2');
      eq(await txt(ap, '[data-count="orders"]'), '2', 'orders badge');

      await ap.click('.a-nav__item[data-nav="customers"]');
      await waitFn(ap, () => {
        const a = document.querySelector('.a-nav__item.is-active');
        return !!a && a.dataset.nav === 'customers';
      }, null, 'customers view active');
      eq(await txt(ap, '#a-view-title'), 'Customers', 'customers view title');
      await ap.waitForSelector('#a-view .a-table tbody tr');
      eq(await cnt(ap, '#a-view .a-table tbody tr'), 2, 'two customer rows');
      const rows = await ap.$$eval('#a-view .a-table tbody tr', (els) => els.map((r) => Array.from(r.cells).map((c) => c.textContent.trim())));
      const mayaRow = rows.find((r) => r[1] === 'maya@example.com');
      const nourRow = rows.find((r) => r[1] === 'nour@example.com');
      assert(mayaRow, 'Maya listed in the admin Customers view');
      assert(nourRow, 'Nour listed in the admin Customers view');
      eq(mayaRow[0], 'Maya Rivera', 'Maya name');
      eq(nourRow[0], 'Nour Hassan', 'Nour name');
      eq(mayaRow[3], '1', 'Maya order count');
      eq(nourRow[3], '1', 'Nour order count');
      assert(mayaRow[2].length > 0, 'joined date shown');

      const tableText = await txt(ap, '#a-view .a-table');
      assert(!tableText.includes('hash') && !tableText.includes('salt'), 'no hash or salt text leaks into the view');
      if (errors.length) throw new Error('admin runtime errors: ' + errors.join(' | '));
    } finally {
      await adminCtx.close().catch(() => {});
    }
    await adminApi.dispose();
  });

  /* -------------------------------- arabic ------------------------------- */
  await test('arabic: the toggle switches direction, translations and EGP formatting, and remembers the choice', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const errors = [];
    try {
      const page = await openStorefront(context, errors);

      const doc = () => page.evaluate(() => ({
        lang: document.documentElement.lang,
        dir: document.documentElement.dir,
        stored: localStorage.getItem('shagar_lang'),
        cookie: document.cookie,
      }));

      let d = await doc();
      eq(d.lang, 'en', 'English is the default language');
      eq(d.dir, 'ltr', 'English reads left-to-right');
      eq(await txt(page, '#lang-toggle'), 'العربية', 'toggle offers Arabic while in English');
      const priceEn = await txt(page, '#product-grid .product-card .price strong');
      assert(/^E£[\d,]+\.\d{2}$/.test(priceEn), 'English prices use the E£ prefix — got ' + priceEn);

      await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), page.click('#lang-toggle')]);
      await page.waitForSelector('#product-grid .product-card');
      await waitFn(page, () => {
        const el = document.querySelector('#product-grid .product-card .price strong');
        return document.documentElement.lang === 'ar' && document.documentElement.dir === 'rtl' && !!el && el.textContent.includes('ج.م');
      }, null, 'Arabic page to render with EGP prices');

      d = await doc();
      eq(d.lang, 'ar', 'html lang=ar');
      eq(d.dir, 'rtl', 'html dir=rtl');
      eq(d.stored, 'ar', 'choice saved to localStorage');
      includes(d.cookie, 'shagar_lang=ar', 'choice mirrored to a cookie');
      eq(await txt(page, '#lang-toggle'), 'English', 'toggle offers English while in Arabic');
      eq(await txt(page, '.primary-nav a[href="#shop"]'), 'تسوّق الأشجار', 'primary nav translated');
      eq(await txt(page, '.primary-nav a[href="#faq"]'), 'مساعدة', 'help link translated');
      includes(await txt(page, '.hero h1'), 'الشجرة المناسبة', 'hero heading translated');
      const priceAr = await txt(page, '#product-grid .product-card .price strong');
      assert(/^[\d,]+\.\d{2} ج\.م$/.test(priceAr), 'Arabic prices end with ج.م — got ' + priceAr);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert(overflow <= 1, 'no horizontal overflow in Arabic at desktop width — got ' + overflow + 'px');

      // account modal in Arabic
      await page.click('.account-btn');
      await waitOpen(page, '#auth-modal');
      eq(await txt(page, '#auth-title'), 'أهلًا بعودتك', 'sign-in modal translated');
      includes(await txt(page, '#auth-submit'), 'تسجيل الدخول', 'sign-in button translated');
      eq(await page.getAttribute('#auth-email', 'placeholder'), 'you@example.com', 'email placeholder stays a literal example');
      await page.keyboard.press('Escape');
      await waitClosed(page, '#auth-modal', 'auth modal closes');

      // cart and totals in Arabic
      await page.click('#product-grid .product-card .quick-add');
      await waitOpen(page, '#cart-drawer');
      await page.waitForSelector('#cart-foot .summary-row');
      await waitFn(page, () => {
        const el = document.querySelector('#cart-foot');
        return !!el && el.textContent.includes('ج.م');
      }, null, 'cart totals in Arabic');
      const cartFoot = await txt(page, '#cart-foot');
      includes(cartFoot, 'المجموع الفرعي', 'subtotal label translated in the cart');
      includes(cartFoot, 'ج.م', 'cart totals formatted with ج.م');
      assert(!cartFoot.includes('E£'), 'cart totals do not fall back to E£ in Arabic — got ' + cartFoot);

      // checkout in Arabic: the governorate list is translated while the stored values stay canonical
      await page.click('#cart-foot [data-checkout]');
      await waitClosed(page, '#cart-drawer', 'cart drawer closes for checkout');
      await page.waitForSelector('#checkout-form');
      await waitFn(page, () => {
        const l = document.querySelector('label[for="co-state"]');
        return !!l && l.textContent.trim() === 'المحافظة';
      }, null, 'governorate label translated');
      eq(await cnt(page, '#co-zip'), 0, 'no ZIP code field in the Arabic checkout');
      const govAr = await page.$$eval('#co-state option', (els) => els.map((o) => ({ value: o.value, text: o.textContent.trim() })));
      eq(govAr.length, 28, '27 governorates plus the placeholder');
      eq(govAr[0].text, 'اختر المحافظة', 'governorate placeholder translated');
      const cairoOpt = govAr.find((o) => o.value === 'Cairo');
      assert(cairoOpt && cairoOpt.text === 'القاهرة', 'Cairo option shown in Arabic with its English value — got ' + JSON.stringify(cairoOpt));
      const aswanOpt = govAr.find((o) => o.value === 'Aswan');
      assert(aswanOpt && aswanOpt.text === 'أسوان', 'Aswan option shown in Arabic — got ' + JSON.stringify(aswanOpt));
      eq(await page.getAttribute('#co-city', 'placeholder'), 'القاهرة', 'city placeholder translated');
      eq(await page.getAttribute('#co-street', 'placeholder'), '12 Nile St, Maadi', 'street placeholder example');
      await page.keyboard.press('Escape');
      await waitClosed(page, '#checkout-modal', 'checkout closes');

      // mobile width keeps the RTL layout inside the viewport
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(150);
      eq(await page.evaluate(() => document.documentElement.dir), 'rtl', 'still RTL on mobile');
      eq(await page.isVisible('#lang-toggle'), true, 'language toggle stays visible on mobile');
      const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert(mobileOverflow <= 1, 'no horizontal overflow in Arabic at 390px — got ' + mobileOverflow + 'px');

      // the choice survives a reload
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#product-grid .product-card');
      d = await doc();
      eq(d.lang, 'ar', 'Arabic persists across a reload');
      eq(d.dir, 'rtl', 'RTL persists across a reload');
      await waitFn(page, () => {
        const el = document.querySelector('#product-grid .product-card .price strong');
        return !!el && el.textContent.includes('ج.م');
      }, null, 'prices stay in Arabic EGP after a reload');

      // and switching back restores English
      await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), page.click('#lang-toggle')]);
      await page.waitForSelector('#product-grid .product-card');
      await waitFn(page, () => document.documentElement.lang === 'en' && document.documentElement.dir === 'ltr', null, 'English to return');
      d = await doc();
      eq(d.stored, 'en', 'English choice saved');
      eq(await txt(page, '.primary-nav a[href="#shop"]'), 'Shop trees', 'nav back in English');
      eq(await txt(page, '#lang-toggle'), 'العربية', 'toggle offers Arabic again');
      const priceBack = await txt(page, '#product-grid .product-card .price strong');
      assert(/^E£[\d,]+\.\d{2}$/.test(priceBack), 'prices back to the E£ prefix — got ' + priceBack);

      if (errors.length) throw new Error('Arabic storefront runtime errors: ' + errors.join(' | '));
    } finally {
      await context.close().catch(() => {});
    }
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
  if (shared.api) await shared.api.dispose().catch(() => {});
  await browser.close().catch(() => {});

  const total = passed.length + failed.length;
  console.log(`\n${passed.length}/${total} passed, ${failed.length} failed`);
  if (failed.length) {
    console.log('\nFailures:');
    failed.forEach((f) => console.log(` - ${f.name}: ${f.error}`));
    process.exit(1);
  }
})();
