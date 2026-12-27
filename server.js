const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const vm = require('vm');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 4173;
const DATA_DIR = process.env.SHAGAR_DATA_DIR ? path.resolve(process.env.SHAGAR_DATA_DIR) : path.join(ROOT, 'data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');
const ADMIN_FILE = path.join(DATA_DIR, 'admin.json');
const CUSTOMERS_FILE = path.join(DATA_DIR, 'customers.json');
const IMAGES_DIR = path.join(ROOT, 'assets', 'images');
const UPLOAD_DIR = path.join(IMAGES_DIR, 'uploads');

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const CUSTOMER_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const COOKIE_NAME = 'shagar_admin';
const CUSTOMER_COOKIE = 'shagar_customer';
const MAX_JSON = 256 * 1024;
const MAX_IMAGE_BODY = 7 * 1024 * 1024;

const EG_GOVERNORATES = [
  'Alexandria', 'Aswan', 'Asyut', 'Beheira', 'Beni Suef', 'Cairo', 'Dakahlia', 'Damietta', 'Faiyum',
  'Gharbia', 'Giza', 'Ismailia', 'Kafr El Sheikh', 'Luxor', 'Matrouh', 'Minya', 'Monufia', 'New Valley',
  'North Sinai', 'Port Said', 'Qalyubia', 'Qena', 'Red Sea', 'Sharqia', 'Sohag', 'South Sinai', 'Suez',
];

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

// Only public site files are served; server.js, package.json, data/, tests/ and node_modules/ stay private.
const PUBLIC_DIRS = ['css', 'js', 'assets'];
const PUBLIC_PAGES = ['index.html', 'admin.html'];

const SECURITY_HEADERS = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self'",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
};

const TONES = ['terracotta', 'rose', 'plum', 'sage', 'sun', 'forest', 'lime'];
const LIGHTS = ['Full sun', 'Part shade', 'Shade', 'Indoor'];
const SIZES = ['small', 'medium', 'large'];
const DEERS = ['Rarely browsed', 'Occasionally browsed', 'Not applicable indoors'];
const CARES = ['Easy care', 'Moderate care'];
const PURPOSES = ['Privacy', 'Shade', 'Color & blooms', 'Edible fruit', 'Pollinator favorite', 'Low water', 'Small spaces', 'Indoor'];

/* --------------------------------------------------------------------------
   Helpers
   -------------------------------------------------------------------------- */
function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}
const bad = (message) => httpError(400, message);

const str = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
const money = (n) => Math.round(n * 100) / 100;
const slug = (v) => String(v || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'tree';

function numInRange(v, min, max, label, integer) {
  const n = typeof v === 'number' ? v : Number(String(v == null ? '' : v).trim());
  if (!Number.isFinite(n)) throw bad(`${label} must be a number.`);
  if (n < min || n > max) throw bad(`${label} must be between ${min} and ${max}.`);
  if (integer && !Number.isInteger(n)) throw bad(`${label} must be a whole number.`);
  return n;
}

function fail(res, status, text, extra) {
  res.writeHead(status, Object.assign({ 'Content-Type': 'text/plain; charset=utf-8' }, SECURITY_HEADERS, extra || {}));
  res.end(text);
}

function json(res, status, obj, extra) {
  const body = JSON.stringify(obj);
  res.writeHead(status, Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  }, SECURITY_HEADERS, extra || {}));
  res.end(body);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let done = false;
    req.on('data', (chunk) => {
      if (done) return;
      size += chunk.length;
      if (size > limit) {
        done = true;
        reject(httpError(413, 'Request body is too large.'));
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => { if (!done) { done = true; resolve(Buffer.concat(chunks)); } });
    req.on('error', (err) => { if (!done) { done = true; reject(err); } });
  });
}

async function readJson(req, limit) {
  const ct = String(req.headers['content-type'] || '');
  if (!/^application\/json\b/i.test(ct)) throw httpError(415, 'Expected application/json.');
  const buf = await readBody(req, limit || MAX_JSON);
  try {
    return JSON.parse(buf.toString('utf8') || '{}');
  } catch (err) {
    throw bad('Invalid JSON.');
  }
}

const clientIp = (req) => req.socket.remoteAddress || 'unknown';
const buckets = new Map();
function rateLimited(key, max, windowMs) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.reset < now) {
    b = { count: 0, reset: now + windowMs };
    buckets.set(key, b);
  }
  b.count += 1;
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
  }
  return b.count > max;
}

/* --------------------------------------------------------------------------
   Platform seed (categories + default catalog live in js/data.js)
   -------------------------------------------------------------------------- */
function loadPlatform() {
  const code = fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(code, sandbox, { timeout: 2000 });
  const d = sandbox.window.SHAGAR_DATA;
  if (!d || !Array.isArray(d.products)) throw new Error('js/data.js did not provide SHAGAR_DATA');
  return {
    categories: d.categories.map((c) => ({ id: c.id, name: c.name })),
    products: JSON.parse(JSON.stringify(d.products)),
    bundle: JSON.parse(JSON.stringify(d.bundle)),
  };
}
const PLATFORM = loadPlatform();
const CATEGORY_IDS = PLATFORM.categories.map((c) => c.id);

function defaultSettings() {
  const b = PLATFORM.bundle;
  return {
    promoCode: 'ROOT15',
    promoPercent: 15,
    promoMinPlants: 3,
    freeShip: 5000,
    shipFee: 250,
    priorityFee: 500,
    bundlePlants: 12,
    bundle: { name: b.name, detail: b.detail, price: b.price, compareAt: b.compareAt },
  };
}

/* --------------------------------------------------------------------------
   Store (data/store.json)
   -------------------------------------------------------------------------- */
function loadStore() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(STORE_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8'));
      if (parsed && Array.isArray(parsed.products)) {
        const def = defaultSettings();
        parsed.version = 1;
        parsed.updatedAt = parsed.updatedAt || new Date().toISOString();
        parsed.settings = Object.assign({}, def, parsed.settings || {});
        parsed.settings.bundle = Object.assign({}, def.bundle, (parsed.settings && parsed.settings.bundle) || {});
        parsed.orders = Array.isArray(parsed.orders) ? parsed.orders : [];
        parsed.subscribers = Array.isArray(parsed.subscribers) ? parsed.subscribers : [];
        return parsed;
      }
    } catch (err) {
      try { fs.renameSync(STORE_FILE, STORE_FILE + '.corrupt-' + Date.now()); } catch (e) { /* ignore */ }
    }
  }
  const fresh = {
    version: 1,
    updatedAt: new Date().toISOString(),
    products: PLATFORM.products.map((p) => Object.assign({}, p, { published: true })),
    settings: defaultSettings(),
    orders: [],
    subscribers: [],
  };
  fs.writeFileSync(STORE_FILE, JSON.stringify(fresh, null, 2));
  return fresh;
}

let store = loadStore();

function saveStore() {
  store.updatedAt = new Date().toISOString();
  const tmp = STORE_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2));
  fs.renameSync(tmp, STORE_FILE);
}

/* --------------------------------------------------------------------------
   Auth: admin (data/admin.json) + customers (data/customers.json)
   Passwords are hashed with scrypt and a per-password random salt.
   -------------------------------------------------------------------------- */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normalizeEmail = (v) => String(v == null ? '' : v).trim().toLowerCase().slice(0, 120);

function readAdmin() {
  try {
    return JSON.parse(fs.readFileSync(ADMIN_FILE, 'utf8'));
  } catch (err) {
    return null;
  }
}
function hashPassword(password, salt) {
  return crypto.scryptSync(String(password == null ? '' : password), salt, 64).toString('hex');
}
function passwordMatches(password, rec) {
  // Always run scrypt, even when no record exists, so response timing does not reveal valid emails.
  const salt = rec && rec.salt ? rec.salt : '0'.repeat(32);
  const a = Buffer.from(hashPassword(password, salt), 'hex');
  const b = rec && rec.hash ? Buffer.from(rec.hash, 'hex') : Buffer.alloc(64);
  return Boolean(rec) && a.length === b.length && crypto.timingSafeEqual(a, b);
}
function createAdmin(email, password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const rec = { email: normalizeEmail(email), salt, hash: hashPassword(password, salt), createdAt: new Date().toISOString() };
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(ADMIN_FILE, JSON.stringify(rec, null, 2), { mode: 0o600 });
}
function verifyAdmin(email, password) {
  const rec = readAdmin();
  const ok = passwordMatches(password, rec && rec.salt ? rec : null);
  return ok && typeof rec.email === 'string' && normalizeEmail(rec.email) === normalizeEmail(email);
}

const sessions = new Map();
function createSession() {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, Date.now() + SESSION_TTL_MS);
  if (sessions.size > 100) {
    const now = Date.now();
    for (const [k, exp] of sessions) if (exp < now) sessions.delete(k);
    while (sessions.size > 100) sessions.delete(sessions.keys().next().value);
  }
  return token;
}
function parseCookies(header) {
  const out = {};
  String(header || '').split(';').forEach((part) => {
    const i = part.indexOf('=');
    if (i < 0) return;
    const k = part.slice(0, i).trim();
    if (!k) return;
    try { out[k] = decodeURIComponent(part.slice(i + 1).trim()); } catch (err) { /* ignore */ }
  });
  return out;
}
function readSid(req, name, map, ttlMs) {
  const token = parseCookies(req.headers.cookie)[name];
  if (!token) return null;
  const exp = map.get(token);
  if (!exp) return null;
  if (exp < Date.now()) { map.delete(token); return null; }
  map.set(token, Date.now() + ttlMs);
  return token;
}
function getSession(req) {
  return readSid(req, COOKIE_NAME, sessions, SESSION_TTL_MS);
}

/* One-time admin password reset: the single-use token is printed in the server terminal. */
const resetTokens = new Map();
const RESET_TTL_MS = 15 * 60 * 1000;
function issueResetToken() {
  const token = crypto.randomBytes(32).toString('hex');
  resetTokens.clear();
  resetTokens.set(crypto.createHash('sha256').update(token).digest('hex'), Date.now() + RESET_TTL_MS);
  return token;
}
function consumeResetToken(token) {
  const key = crypto.createHash('sha256').update(String(token == null ? '' : token)).digest('hex');
  const exp = resetTokens.get(key);
  if (!exp || exp < Date.now()) return false;
  resetTokens.delete(key);
  return true;
}

/* Customer accounts live in data/customers.json; sessions are in memory (cookie "shagar_customer", 30d sliding). */
const customers = (() => {
  try {
    const arr = JSON.parse(fs.readFileSync(CUSTOMERS_FILE, 'utf8'));
    return Array.isArray(arr) ? arr.filter((c) => c && typeof c.id === 'string' && typeof c.email === 'string') : [];
  } catch (err) {
    return [];
  }
})();
function saveCustomers() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = CUSTOMERS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(customers, null, 2));
  fs.renameSync(tmp, CUSTOMERS_FILE);
}
const customerSessions = new Map();
function createCustomerSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  customerSessions.set(token, { userId, exp: Date.now() + CUSTOMER_TTL_MS });
  if (customerSessions.size > 5000) {
    const now = Date.now();
    for (const [k, rec] of customerSessions) if (rec.exp < now) customerSessions.delete(k);
    while (customerSessions.size > 5000) customerSessions.delete(customerSessions.keys().next().value);
  }
  return token;
}
function getCustomer(req) {
  const token = parseCookies(req.headers.cookie)[CUSTOMER_COOKIE];
  if (!token) return null;
  const rec = customerSessions.get(token);
  if (!rec) return null;
  if (rec.exp < Date.now()) { customerSessions.delete(token); return null; }
  rec.exp = Date.now() + CUSTOMER_TTL_MS;
  return customers.find((c) => c.id === rec.userId) || null;
}
const publicUser = (c) => ({ id: c.id, firstName: c.firstName, lastName: c.lastName, email: c.email, createdAt: c.createdAt });

function isHttps(req) {
  return Boolean(req.socket.encrypted)
    || String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase() === 'https';
}
function cookieHeader(req, name, value, maxAgeSec) {
  return `${name}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAgeSec}${isHttps(req) ? '; Secure' : ''}`;
}
function sessionCookie(req, token, maxAgeSec) {
  return cookieHeader(req, COOKIE_NAME, token, maxAgeSec);
}

/* --------------------------------------------------------------------------
   Validation / normalization
   -------------------------------------------------------------------------- */
function uniqueId(name, ids) {
  const base = slug(name);
  let id = base;
  let n = 2;
  while (ids.has(id)) { id = `${base}-${n}`; n += 1; }
  return id;
}

function safeImage(input, category) {
  const fallback = `assets/images/category-${category}.webp`;
  const image = str(input, 160);
  if (!/^assets\/images\/[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(image) || image.includes('..')) return fallback;
  if (!fs.existsSync(path.join(ROOT, image))) return fallback;
  return image;
}

function deriveLightLabel(lights) {
  if (lights.includes('Indoor')) return 'Bright, indirect light';
  if (lights.length === 1) return lights[0];
  return `${lights[0]} to ${lights[lights.length - 1].toLowerCase()}`;
}

function normalizeProduct(input, opts) {
  const o = opts || {};
  if (!input || typeof input !== 'object') throw bad('Product data is required.');
  const name = str(input.name, 80);
  if (!name) throw bad('Tree name is required.');
  const category = CATEGORY_IDS.includes(input.category) ? input.category : null;
  if (!category) throw bad('Choose a valid category.');
  const short = str(input.short, 200);
  if (!short) throw bad('Add a short one-line description.');

  const sizesIn = Array.isArray(input.sizes) ? input.sizes.slice(0, 8) : [];
  if (!sizesIn.length) throw bad('Add at least one size with a price.');
  const sizes = sizesIn.map((s, i) => ({
    label: str(s && s.label, 30) || `Size ${i + 1}`,
    detail: str(s && s.detail, 60),
    price: money(numInRange(s && s.price, 0.01, 100000, `Size ${i + 1} price`)),
  }));

  const lights = Array.from(new Set((Array.isArray(input.light) ? input.light : []).filter((l) => LIGHTS.includes(l))));
  if (!lights.length) throw bad('Pick at least one light level.');
  const indoor = lights.includes('Indoor');

  const zoneMin = numInRange(input.zoneMin, 1, 13, 'Coldest zone', true);
  const zoneMax = numInRange(input.zoneMax, 1, 13, 'Warmest zone', true);
  if (zoneMin > zoneMax) throw bad('Coldest zone must be less than or equal to warmest zone.');
  const zoneRange = zoneMin === zoneMax ? `Zone ${zoneMin}` : `Zones ${zoneMin}–${zoneMax}`;

  const purposes = Array.from(new Set((Array.isArray(input.purposes) ? input.purposes : []).filter((p) => PURPOSES.includes(p))));
  const space = Array.from(new Set((Array.isArray(input.space) ? input.space : []).filter((s) => SIZES.includes(s))));
  const highlights = (Array.isArray(input.highlights) ? input.highlights : [])
    .map((h) => str(h, 140)).filter(Boolean).slice(0, 6);

  const id = o.id;
  const orderIn = input.order;
  const order = orderIn !== undefined && orderIn !== '' && orderIn !== null && Number.isFinite(Number(orderIn))
    ? Math.max(0, Math.min(100000, Math.round(Number(orderIn))))
    : (o.nextOrder || 1);

  return {
    id,
    name,
    botanical: str(input.botanical, 120),
    category,
    image: safeImage(input.image, category),
    alt: str(input.alt, 160) || name,
    price: Math.min.apply(null, sizes.map((s) => s.price)),
    rating: Math.round(numInRange(input.rating === undefined || input.rating === '' ? 4.8 : input.rating, 0, 5, 'Rating') * 10) / 10,
    reviews: numInRange(input.reviews === undefined || input.reviews === '' ? 0 : input.reviews, 0, 1000000, 'Review count', true),
    badge: str(input.badge, 30),
    tone: TONES.includes(input.tone) ? input.tone : 'sage',
    light: lights,
    lightLabel: str(input.lightLabel, 50) || deriveLightLabel(lights),
    zoneMin,
    zoneMax,
    zonesShort: str(input.zonesShort, 60) || (indoor ? 'Grows indoors' : zoneRange),
    zonesLabel: str(input.zonesLabel, 80) || (indoor ? `Grows indoors · ${zoneRange} outdoors` : zoneRange),
    matureHeight: str(input.matureHeight, 60) || 'Varies',
    matureWidth: str(input.matureWidth, 60) || 'Varies',
    growthRate: str(input.growthRate, 40),
    water: str(input.water, 40) || 'Medium',
    deer: DEERS.includes(input.deer) ? input.deer : (indoor ? 'Not applicable indoors' : 'Rarely browsed'),
    care: CARES.includes(input.care) ? input.care : 'Easy care',
    purposes,
    space: space.length ? space : ['medium'],
    short,
    description: str(input.description, 1600),
    highlights,
    sizes,
    order,
    published: input.published !== false,
  };
}

function cleanSettings(input, base) {
  if (!input || typeof input !== 'object') throw bad('Settings are required.');
  const s = JSON.parse(JSON.stringify(base));
  if (input.promoCode !== undefined) {
    const code = str(input.promoCode, 20).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 2) throw bad('Promo code needs at least 2 letters or numbers.');
    s.promoCode = code;
  }
  if (input.promoPercent !== undefined) s.promoPercent = numInRange(input.promoPercent, 1, 90, 'Promo discount %', true);
  if (input.promoMinPlants !== undefined) s.promoMinPlants = numInRange(input.promoMinPlants, 1, 99, 'Minimum plants for the promo', true);
  if (input.freeShip !== undefined) s.freeShip = money(numInRange(input.freeShip, 0.01, 100000, 'Free-shipping threshold'));
  if (input.shipFee !== undefined) s.shipFee = money(numInRange(input.shipFee, 0, 10000, 'Standard shipping fee'));
  if (input.priorityFee !== undefined) s.priorityFee = money(numInRange(input.priorityFee, 0, 10000, 'Priority delivery fee'));
  if (input.bundlePlants !== undefined) s.bundlePlants = numInRange(input.bundlePlants, 1, 99, 'Bundle plant count', true);
  if (input.bundle && typeof input.bundle === 'object') {
    const b = input.bundle;
    if (b.name !== undefined) {
      const bundleName = str(b.name, 80);
      if (!bundleName) throw bad('Bundle name is required.');
      s.bundle.name = bundleName;
    }
    if (b.detail !== undefined) s.bundle.detail = str(b.detail, 120);
    if (b.price !== undefined) s.bundle.price = money(numInRange(b.price, 0.01, 100000, 'Bundle price'));
    if (b.compareAt !== undefined) s.bundle.compareAt = money(numInRange(b.compareAt, 0, 100000, 'Bundle compare-at price'));
  }
  return s;
}

function cleanImportedOrder(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = str(raw.id, 24);
  if (!id) return null;
  const amount = (v) => { const n = Number(v); return Number.isFinite(n) ? money(Math.max(0, Math.min(1000000, n))) : 0; };
  const whole = (v, min, max) => Math.max(min, Math.min(max, Math.round(Number(v) || 0)));
  const c = raw.customer && typeof raw.customer === 'object' ? raw.customer : {};
  const items = (Array.isArray(raw.items) ? raw.items : []).slice(0, 40)
    .filter((it) => it && typeof it === 'object')
    .map((it) => ({
      kind: it.kind === 'bundle' ? 'bundle' : 'product',
      id: str(it.id, 49),
      sizeIndex: whole(it.sizeIndex, 0, 20),
      name: str(it.name, 80),
      detail: str(it.detail, 120),
      price: amount(it.price),
      qty: whole(it.qty, 1, 99),
    }));
  return {
    id,
    ts: /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(String(raw.ts || '')) ? String(raw.ts) : new Date().toISOString(),
    delivery: raw.delivery === 'priority' ? 'priority' : 'standard',
    customer: {
      firstName: str(c.firstName, 60), lastName: str(c.lastName, 60), email: str(c.email, 120),
      street: str(c.street, 120), city: str(c.city, 60), state: str(c.state, 40), phone: str(c.phone, 25),
    },
    items,
    plantCount: whole(raw.plantCount, 0, 100000),
    promo: str(raw.promo, 20).toUpperCase(),
    subtotal: amount(raw.subtotal), discount: amount(raw.discount), shipping: amount(raw.shipping),
    priorityFee: amount(raw.priorityFee), total: amount(raw.total),
    customerId: /^c_[a-f0-9]{16}$/.test(String(raw.customerId || '')) ? String(raw.customerId) : undefined,
  };
}

function listImages() {
  const out = [];
  const ext = /\.(webp|jpe?g|png)$/i;
  try {
    fs.readdirSync(IMAGES_DIR).filter((f) => ext.test(f)).sort().forEach((f) => out.push('assets/images/' + f));
  } catch (err) { /* ignore */ }
  try {
    fs.readdirSync(UPLOAD_DIR).filter((f) => ext.test(f)).sort().reverse().forEach((f) => out.push('assets/images/uploads/' + f));
  } catch (err) { /* ignore */ }
  return out;
}

function stripPublic(p) {
  const out = Object.assign({}, p);
  delete out.published;
  return out;
}

/* --------------------------------------------------------------------------
   Public API handlers
   -------------------------------------------------------------------------- */
function createOrder(req, res, body) {
  if (rateLimited('order:' + clientIp(req), 30, 5 * 60 * 1000)) throw httpError(429, 'Too many requests. Please try again shortly.');
  const st = store.settings;
  const rawItems = Array.isArray(body.items) ? body.items.slice(0, 40) : [];
  const items = [];
  rawItems.forEach((raw) => {
    if (!raw || typeof raw !== 'object') return;
    const qty = Math.max(1, Math.min(99, Math.round(Number(raw.qty) || 1)));
    if (raw.kind === 'bundle') {
      items.push({ kind: 'bundle', id: 'bundle', name: str(st.bundle.name, 80), detail: str(st.bundle.detail, 120), price: money(Number(st.bundle.price)), qty });
      return;
    }
    const p = store.products.find((x) => x.id === raw.id && x.published !== false);
    if (!p || !p.sizes.length) return;
    const si = Math.max(0, Math.min(p.sizes.length - 1, Math.round(Number(raw.sizeIndex) || 0)));
    const s = p.sizes[si];
    items.push({ kind: 'product', id: p.id, sizeIndex: si, name: p.name, detail: `${s.label} · ${s.detail}`, price: s.price, qty });
  });
  if (!items.length) throw bad('Order has no valid items.');

  const subtotal = money(items.reduce((n, it) => n + it.price * it.qty, 0));
  const plantCount = items.reduce((n, it) => n + it.qty * (it.kind === 'bundle' ? st.bundlePlants : 1), 0);
  const promo = str(body.promo, 20).toUpperCase();
  const promoApplied = Boolean(promo) && promo === st.promoCode && plantCount >= st.promoMinPlants;
  const discount = promoApplied ? money(subtotal * st.promoPercent / 100) : 0;
  const afterDiscount = money(subtotal - discount);
  const shipping = afterDiscount >= st.freeShip ? 0 : st.shipFee;
  const priority = body.delivery === 'priority';
  const priorityFee = priority ? st.priorityFee : 0;
  const total = money(afterDiscount + shipping + priorityFee);

  const c = body.customer && typeof body.customer === 'object' ? body.customer : {};
  const email = str(c.email, 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('A valid email address is required.');
  const firstName = str(c.firstName, 60);
  const lastName = str(c.lastName, 60);
  if (!firstName || !lastName) throw bad('Customer name is required.');
  const rawGov = str(c.state, 40).toLowerCase();
  const governorate = EG_GOVERNORATES.find((g) => g.toLowerCase() === rawGov);
  if (!governorate) throw bad('Please choose a valid governorate.');

  let orderId = str(body.orderId, 24).toUpperCase();
  if (!/^SHG-[A-Z0-9]{5}-\d{3}$/.test(orderId)) {
    orderId = 'SHG-' + crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 5) + '-' + Math.floor(100 + Math.random() * 900);
  }

  const order = {
    id: orderId,
    ts: new Date().toISOString(),
    delivery: priority ? 'priority' : 'standard',
    customer: {
      firstName, lastName, email,
      street: str(c.street, 120), city: str(c.city, 60), state: governorate,
      phone: str(c.phone, 25),
    },
    items,
    plantCount,
    promo: promoApplied ? promo : '',
    subtotal, discount, shipping, priorityFee, total,
  };
  const account = getCustomer(req);
  if (account) {
    order.customerId = account.id;
    order.customer.email = account.email;
  }
  store.orders.unshift(order);
  if (store.orders.length > 500) store.orders.length = 500;
  saveStore();
  json(res, 201, { ok: true, orderId, total });
}

function addSubscriber(req, res, body) {
  if (rateLimited('news:' + clientIp(req), 20, 5 * 60 * 1000)) throw httpError(429, 'Too many requests. Please try again shortly.');
  const email = str(body.email, 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('A valid email address is required.');
  if (!store.subscribers.some((s) => s.email === email)) {
    store.subscribers.unshift({ email, ts: new Date().toISOString() });
    if (store.subscribers.length > 2000) store.subscribers.length = 2000;
    saveStore();
  }
  json(res, 200, { ok: true });
}

/* --------------------------------------------------------------------------
   Customer accounts (public API: /api/auth/*, /api/account/*)
   -------------------------------------------------------------------------- */
function customerSignup(req, res, body) {
  if (rateLimited('signup:' + clientIp(req), 10, 15 * 60 * 1000)) throw httpError(429, 'Too many attempts. Please try again shortly.');
  const firstName = str(body.firstName, 60);
  const lastName = str(body.lastName, 60);
  const email = normalizeEmail(body.email);
  const password = String(body.password == null ? '' : body.password);
  if (!firstName) throw bad('Enter your first name.');
  if (!lastName) throw bad('Enter your last name.');
  if (!EMAIL_RE.test(email)) throw bad('Enter a valid email address.');
  if (password.length < 8) throw bad('Password must be at least 8 characters.');
  if (password.length > 200) throw bad('Password is too long.');
  if (customers.some((c) => c.email === email)) throw httpError(409, 'An account with this email already exists. Try signing in.');
  const salt = crypto.randomBytes(16).toString('hex');
  const rec = {
    id: 'c_' + crypto.randomBytes(8).toString('hex'),
    firstName, lastName, email, salt,
    hash: hashPassword(password, salt),
    createdAt: new Date().toISOString(),
  };
  customers.push(rec);
  saveCustomers();
  const token = createCustomerSession(rec.id);
  json(res, 201, { ok: true, user: publicUser(rec) }, { 'Set-Cookie': cookieHeader(req, CUSTOMER_COOKIE, token, CUSTOMER_TTL_MS / 1000) });
}

function customerLogin(req, res, body) {
  if (rateLimited('clogin:' + clientIp(req), 10, 15 * 60 * 1000)) throw httpError(429, 'Too many attempts. Please wait a few minutes and try again.');
  const email = normalizeEmail(body.email);
  const password = String(body.password == null ? '' : body.password);
  const rec = email ? customers.find((c) => c.email === email) : null;
  if (!passwordMatches(password, rec || null)) throw httpError(401, 'That email or password is not correct.');
  const token = createCustomerSession(rec.id);
  json(res, 200, { ok: true, user: publicUser(rec) }, { 'Set-Cookie': cookieHeader(req, CUSTOMER_COOKIE, token, CUSTOMER_TTL_MS / 1000) });
}

function saveUploadedImage(body) {
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(String(body.data || ''));
  if (!m) throw bad('Upload a PNG, JPG, or WebP image.');
  const buf = Buffer.from(m[2].replace(/\s+/g, ''), 'base64');
  if (!buf.length) throw bad('The image file is empty.');
  if (buf.length > 5 * 1024 * 1024) throw httpError(413, 'Images must be 5 MB or smaller.');
  const kind = m[1];
  const magicOk = (kind === 'png' && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)
    || (kind === 'jpeg' && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)
    || (kind === 'webp' && buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP');
  if (!magicOk) throw bad('That file is not a valid PNG, JPG, or WebP image.');
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const base = slug(String(body.filename || 'tree').replace(/\.[a-z0-9]+$/i, '')).slice(0, 30) || 'tree';
  const ext = kind === 'jpeg' ? 'jpg' : kind;
  const file = `${base}-${Date.now().toString(36)}.${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, file), buf);
  return `assets/images/uploads/${file}`;
}

/* --------------------------------------------------------------------------
   API router
   -------------------------------------------------------------------------- */
async function handleApi(req, res, pathname) {
  const method = req.method;
  try {
    /* ---- public endpoints ---- */
    if (pathname === '/api/catalog' && method === 'GET') {
      json(res, 200, {
        products: store.products.filter((p) => p.published !== false).map(stripPublic),
        settings: store.settings,
      });
      return;
    }
    if (pathname === '/api/orders' && method === 'POST') {
      createOrder(req, res, await readJson(req));
      return;
    }
    if (pathname === '/api/newsletter' && method === 'POST') {
      addSubscriber(req, res, await readJson(req));
      return;
    }

    /* ---- customer accounts ---- */
    if (pathname.startsWith('/api/auth/') || pathname.startsWith('/api/account/')) {
      if (method !== 'GET' && method !== 'HEAD' && req.headers['x-requested-with'] !== 'shagar-account') {
        throw httpError(403, 'Missing request header.');
      }
      if (pathname === '/api/auth/signup' && method === 'POST') {
        customerSignup(req, res, await readJson(req));
        return;
      }
      if (pathname === '/api/auth/login' && method === 'POST') {
        customerLogin(req, res, await readJson(req));
        return;
      }
      if (pathname === '/api/auth/logout' && method === 'POST') {
        const token = parseCookies(req.headers.cookie)[CUSTOMER_COOKIE];
        if (token) customerSessions.delete(token);
        json(res, 200, { ok: true }, { 'Set-Cookie': cookieHeader(req, CUSTOMER_COOKIE, '', 0) });
        return;
      }
      if (pathname === '/api/auth/me' && method === 'GET') {
        const u = getCustomer(req);
        json(res, 200, { user: u ? publicUser(u) : null });
        return;
      }
      if (pathname === '/api/account/orders' && method === 'GET') {
        const u = getCustomer(req);
        if (!u) throw httpError(401, 'Sign in required.');
        json(res, 200, { orders: store.orders.filter((o) => o.customerId === u.id).slice(0, 50) });
        return;
      }
      throw httpError(404, 'Not found.');
    }

    /* ---- admin endpoints ---- */
    if (pathname === '/api/admin/session' && method === 'GET') {
      const authed = Boolean(getSession(req));
      const rec = readAdmin();
      json(res, 200, { configured: Boolean(rec), authenticated: authed, email: authed && rec ? rec.email || null : null });
      return;
    }
    if (pathname.startsWith('/api/admin/')) {
      if (method !== 'GET' && method !== 'HEAD' && req.headers['x-requested-with'] !== 'shagar-admin') {
        throw httpError(403, 'Missing request header.');
      }
      if (pathname === '/api/admin/setup' && method === 'POST') {
        if (readAdmin()) throw httpError(409, 'An admin account already exists. Sign in instead.');
        if (rateLimited('setup:' + clientIp(req), 10, 15 * 60 * 1000)) throw httpError(429, 'Too many attempts. Please wait a few minutes.');
        const body = await readJson(req);
        const email = normalizeEmail(body.email);
        const password = String(body.password || '');
        if (!EMAIL_RE.test(email)) throw bad('Enter a valid email address.');
        if (password.length < 8) throw bad('Password must be at least 8 characters.');
        if (password.length > 200) throw bad('Password is too long.');
        createAdmin(email, password);
        const token = createSession();
        json(res, 201, { ok: true }, { 'Set-Cookie': sessionCookie(req, token, SESSION_TTL_MS / 1000) });
        return;
      }
      if (pathname === '/api/admin/login' && method === 'POST') {
        if (rateLimited('login:' + clientIp(req), 5, 15 * 60 * 1000)) throw httpError(429, 'Too many attempts. Please wait a few minutes and try again.');
        if (!readAdmin()) throw httpError(409, 'No admin account exists yet. Create one first.');
        const body = await readJson(req);
        if (!verifyAdmin(body.email, String(body.password || ''))) throw httpError(401, 'That email or password is not correct.');
        const token = createSession();
        json(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(req, token, SESSION_TTL_MS / 1000) });
        return;
      }
      if (pathname === '/api/admin/forgot' && method === 'POST') {
        if (rateLimited('forgot:' + clientIp(req), 5, 15 * 60 * 1000)) throw httpError(429, 'Too many attempts. Please wait a few minutes and try again.');
        if (!readAdmin()) throw httpError(409, 'No admin account exists yet. Create one first.');
        const token = issueResetToken();
        const host = /^[a-z0-9.\-:[\]]+$/i.test(String(req.headers.host || '')) ? req.headers.host : 'localhost:' + PORT;
        console.log(`\n[shagar] Password reset link (single use, expires in 15 minutes):\n  http://${host}/admin?reset=${token}\n`);
        json(res, 200, { ok: true, message: 'A one-time reset link was printed in the server terminal. It expires in 15 minutes.' });
        return;
      }
      if (pathname === '/api/admin/reset' && method === 'POST') {
        if (rateLimited('reset:' + clientIp(req), 10, 15 * 60 * 1000)) throw httpError(429, 'Too many attempts. Please wait a few minutes and try again.');
        const body = await readJson(req);
        const password = String(body.password || '');
        if (password.length < 8) throw bad('Password must be at least 8 characters.');
        if (password.length > 200) throw bad('Password is too long.');
        const rec = readAdmin();
        if (!rec) throw httpError(409, 'No admin account exists yet. Create one first.');
        if (!consumeResetToken(body.token)) throw bad('This reset link is invalid or has expired. Request a new one from the sign-in page.');
        createAdmin(rec.email || '', password);
        sessions.clear();
        resetTokens.clear();
        json(res, 200, { ok: true });
        return;
      }
      if (pathname === '/api/admin/logout' && method === 'POST') {
        const token = getSession(req);
        if (token) sessions.delete(token);
        json(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(req, '', 0) });
        return;
      }

      /* ---- everything below requires a valid session ---- */
      if (!getSession(req)) throw httpError(401, 'Sign in required.');

      if (pathname === '/api/admin/store' && method === 'GET') {
        json(res, 200, {
          products: store.products,
          settings: store.settings,
          orders: store.orders,
          subscribers: store.subscribers,
          customers: customers.map(publicUser),
          updatedAt: store.updatedAt,
          meta: {
            categories: PLATFORM.categories,
            images: listImages(),
            tones: TONES,
            lights: LIGHTS,
            purposes: PURPOSES,
            spaces: SIZES,
            deers: DEERS,
            cares: CARES,
          },
        });
        return;
      }

      if (pathname === '/api/admin/products' && method === 'POST') {
        const body = await readJson(req);
        const ids = new Set(store.products.map((p) => p.id));
        const nextOrder = store.products.reduce((m, p) => Math.max(m, Number(p.order) || 0), 0) + 1;
        const product = normalizeProduct(body.product || body, { id: uniqueId((body.product || body).name, ids), nextOrder });
        store.products.push(product);
        saveStore();
        json(res, 201, { product });
        return;
      }

      const productMatch = /^\/api\/admin\/products\/([a-z0-9][a-z0-9-]{0,48})$/.exec(pathname);
      if (productMatch) {
        const id = productMatch[1];
        const index = store.products.findIndex((p) => p.id === id);
        if (index < 0) throw httpError(404, 'That tree no longer exists.');
        if (method === 'PUT') {
          const body = await readJson(req);
          const product = normalizeProduct(body.product || body, { id, nextOrder: store.products[index].order });
          store.products[index] = product;
          saveStore();
          json(res, 200, { product });
          return;
        }
        if (method === 'DELETE') {
          store.products.splice(index, 1);
          saveStore();
          json(res, 200, { ok: true });
          return;
        }
      }

      if (pathname === '/api/admin/settings' && method === 'PUT') {
        const body = await readJson(req);
        store.settings = cleanSettings(body.settings || body, store.settings);
        saveStore();
        json(res, 200, { settings: store.settings });
        return;
      }

      if (pathname === '/api/admin/image' && method === 'POST') {
        const body = await readJson(req, MAX_IMAGE_BODY);
        json(res, 201, { path: saveUploadedImage(body) });
        return;
      }

      if (pathname === '/api/admin/orders' && method === 'DELETE') {
        store.orders = [];
        saveStore();
        json(res, 200, { ok: true });
        return;
      }

      if (pathname === '/api/admin/subscribers' && method === 'DELETE') {
        store.subscribers = [];
        saveStore();
        json(res, 200, { ok: true });
        return;
      }

      if (pathname === '/api/admin/export' && method === 'GET') {
        const body = JSON.stringify({
          exportedAt: new Date().toISOString(),
          version: 1,
          products: store.products,
          settings: store.settings,
          orders: store.orders,
          subscribers: store.subscribers,
          customers: customers.map(publicUser),
        }, null, 2);
        res.writeHead(200, Object.assign({
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Length': Buffer.byteLength(body),
          'Content-Disposition': `attachment; filename="shagar-backup-${new Date().toISOString().slice(0, 10)}.json"`,
          'Cache-Control': 'no-store',
        }, SECURITY_HEADERS));
        res.end(body);
        return;
      }

      if (pathname === '/api/admin/import' && method === 'POST') {
        const body = await readJson(req, 4 * 1024 * 1024);
        const input = body.store || body;
        if (!input || typeof input !== 'object' || !Array.isArray(input.products)) throw bad('Backup file is missing its product list.');
        if (input.products.length > 500) throw bad('Backup has too many products (max 500).');
        const ids = new Set();
        const products = input.products.map((raw, i) => {
          const wanted = raw && typeof raw.id === 'string' && /^[a-z0-9][a-z0-9-]{0,48}$/.test(raw.id) && !ids.has(raw.id)
            ? raw.id
            : uniqueId(raw && raw.name, ids);
          const p = normalizeProduct(raw, { id: wanted, nextOrder: i + 1 });
          ids.add(p.id);
          return p;
        });
        const settings = cleanSettings(input.settings || {}, defaultSettings());
        const orders = Array.isArray(input.orders)
          ? input.orders.map(cleanImportedOrder).filter(Boolean).slice(0, 500)
          : [];
        const subscribers = Array.isArray(input.subscribers)
          ? input.subscribers
            .map((s) => ({ email: str(s && s.email, 120).toLowerCase(), ts: str(s && s.ts, 30) }))
            .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email))
            .slice(0, 2000)
          : [];
        store = { version: 1, updatedAt: new Date().toISOString(), products, settings, orders, subscribers };
        saveStore();
        json(res, 200, { ok: true, products: products.length });
        return;
      }
    }

    throw httpError(404, 'Not found.');
  } catch (err) {
    const status = err && err.status ? err.status : 500;
    if (status >= 500) console.error('[api]', err);
    json(res, status, { error: status >= 500 ? 'Something went wrong on the server.' : err.message });
  }
}

/* --------------------------------------------------------------------------
   Server
   -------------------------------------------------------------------------- */
const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch (err) {
    fail(res, 400, 'Bad request');
    return;
  }

  if (pathname === '/api' || pathname.startsWith('/api/')) {
    handleApi(req, res, pathname);
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    fail(res, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
    return;
  }
  if (pathname === '/') pathname = '/index.html';
  if (pathname === '/admin' || pathname === '/admin/') pathname = '/admin.html';

  const filePath = path.normalize(path.join(ROOT, pathname));
  if (!filePath.startsWith(ROOT + path.sep)) {
    fail(res, 403, 'Forbidden');
    return;
  }
  const rel = path.relative(ROOT, filePath);
  if (!PUBLIC_PAGES.includes(rel) && !PUBLIC_DIRS.includes(rel.split(path.sep)[0])) {
    fail(res, 404, 'Not found');
    return;
  }
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      fail(res, 404, 'Not found');
      return;
    }
    const headers = Object.assign({
      'Content-Type': TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': 'no-cache',
    }, SECURITY_HEADERS);
    if (rel === 'admin.html') headers['X-Robots-Tag'] = 'noindex, nofollow';
    res.writeHead(200, headers);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(filePath).on('error', () => res.destroy()).pipe(res);
  });
});

server.listen(PORT, () => {
  console.log(`Shagar Tree Co. running at http://localhost:${PORT}`);
  console.log(`Admin dashboard: http://localhost:${PORT}/admin`);
  console.log(`Data folder: ${DATA_DIR}`);
});
