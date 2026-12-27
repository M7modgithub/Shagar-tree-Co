/* Shagar Tree Co. — nursery admin dashboard */
(function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC_MAP[c]);
  const currency = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmt = (n) => 'E£' + currency.format(Number.isFinite(Number(n)) ? Number(n) : 0);
  const fmtDate = (iso) => {
    const d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  };

  const state = {
    view: 'overview',
    store: null,
    treeQuery: '',
    treeCategory: 'all',
    editing: null,
  };

  const VIEW_META = {
    overview: ['Overview', 'A quick look at your nursery right now.'],
    trees: ['Trees', 'Add new trees, update prices, and control what shoppers see.'],
    settings: ['Store settings', 'Promo code, shipping, and bundle pricing — applied across the storefront.'],
    orders: ['Orders', 'Demo orders placed through the storefront checkout.'],
    subs: ['Subscribers', 'Emails collected from the growing-notes signup.'],
    customers: ['Customers', 'People who created an account on the storefront.'],
    backup: ['Backup & data', 'Export a backup, restore from a file, and see where data lives.'],
  };

  /* ---------- API helper ---------- */

  async function api(path, opts) {
    const o = Object.assign({ method: 'GET', credentials: 'same-origin' }, opts || {});
    o.headers = Object.assign({}, o.headers || {});
    if (o.body !== undefined && typeof o.body !== 'string') {
      o.headers['Content-Type'] = 'application/json';
      o.body = JSON.stringify(o.body);
    }
    if (o.method !== 'GET' && o.method !== 'HEAD') o.headers['X-Requested-With'] = 'shagar-admin';
    let res;
    try {
      res = await fetch(path, o);
    } catch (err) {
      throw new Error('Could not reach the server. Is it still running?');
    }
    let data = null;
    try { data = await res.json(); } catch (err) { /* empty or non-JSON body */ }
    if (!res.ok) {
      const e = new Error((data && data.error) || 'Request failed (' + res.status + ').');
      e.status = res.status;
      throw e;
    }
    return data;
  }

  /* ---------- Toast ---------- */

  let toastTimer = null;
  function toast(msg, kind) {
    const el = $('#a-toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'a-toast is-on' + (kind === 'error' ? ' a-toast--error' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = 'a-toast'; }, 3200);
  }

  const show = (el, on) => { el.hidden = !on; };

  /* ---------- Boot & auth ---------- */

  async function boot() {
    const resetToken = new URLSearchParams(location.search).get('reset');
    if (resetToken) {
      history.replaceState(null, '', location.pathname);
      return renderReset(resetToken);
    }
    try {
      const s = await api('/api/admin/session');
      if (s.authenticated) return loadStoreAndShow();
      renderAuth(Boolean(s.configured));
    } catch (err) {
      renderAuth(false, err.message);
    }
  }

  function authShell(html) {
    show($('#a-boot'), false);
    show($('#a-app'), false);
    show($('#a-auth'), true);
    show($('#a-modal'), false);
    $('#a-auth-body').innerHTML = html;
  }

  const alertBox = (text, kind) => (text ? '<p class="a-alert a-alert--' + (kind || 'error') + '">' + esc(text) + '</p>' : '');
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function renderAuth(configured, banner, bannerKind) {
    const note = alertBox(banner, bannerKind);
    if (!configured) {
      authShell(
        '<h1 class="a-auth__title">Welcome, grower.</h1>' +
        '<p class="a-auth__text">This is where you add trees, change prices, and tune store settings. First, create the admin account. The email and password are stored on the server — the password only as a salted hash, never in the page.</p>' +
        note +
        '<form id="a-auth-form" class="a-form" novalidate>' +
          '<div class="a-field"><label for="a-email">Admin email</label><input id="a-email" name="email" type="email" autocomplete="username" placeholder="you@example.com" required></div>' +
          '<div class="a-field"><label for="a-pw">New admin password</label><input id="a-pw" name="password" type="password" autocomplete="new-password" placeholder="At least 8 characters" required></div>' +
          '<div class="a-field"><label for="a-pw2">Confirm password</label><input id="a-pw2" name="confirm" type="password" autocomplete="new-password" placeholder="Type it again" required></div>' +
          '<p class="a-field-error" id="a-auth-error" role="alert" hidden></p>' +
          '<button class="a-btn a-btn--lime a-btn--full" type="submit" data-mode="setup">Create account &amp; open dashboard</button>' +
        '</form>' +
        '<p class="a-auth__hint">You will sign in with this email and password from now on.</p>'
      );
    } else {
      authShell(
        '<h1 class="a-auth__title">Welcome back.</h1>' +
        '<p class="a-auth__text">Sign in to manage trees, prices, and store settings.</p>' +
        note +
        '<form id="a-auth-form" class="a-form" novalidate>' +
          '<div class="a-field"><label for="a-email">Admin email</label><input id="a-email" name="email" type="email" autocomplete="username" placeholder="you@example.com" required></div>' +
          '<div class="a-field"><label for="a-pw">Password</label><input id="a-pw" name="password" type="password" autocomplete="current-password" placeholder="Your password" required></div>' +
          '<p class="a-field-error" id="a-auth-error" role="alert" hidden></p>' +
          '<button class="a-btn a-btn--lime a-btn--full" type="submit" data-mode="login">Sign in</button>' +
        '</form>' +
        '<p class="a-auth__links"><button type="button" class="a-linkbtn" id="a-forgot-link">Forgot password?</button><span>Five wrong attempts pause sign-in for 15 minutes.</span></p>'
      );
    }
    const form = $('#a-auth-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = $('#a-auth-error');
      const fail = (msg) => { errEl.textContent = msg; errEl.hidden = false; };
      errEl.hidden = true;
      const btn = form.querySelector('button[type="submit"]');
      const mode = btn.dataset.mode;
      const email = $('#a-email').value.trim();
      const pw = $('#a-pw').value;
      if (!EMAIL_RE.test(email)) return fail('Enter a valid email address.');
      if (mode === 'setup') {
        if (pw.length < 8) return fail('Use at least 8 characters.');
        if (pw !== $('#a-pw2').value) return fail('The two passwords do not match.');
      } else if (!pw) {
        return fail('Enter your password.');
      }
      btn.disabled = true;
      try {
        await api(mode === 'setup' ? '/api/admin/setup' : '/api/admin/login', { method: 'POST', body: { email, password: pw } });
        await loadStoreAndShow();
      } catch (err) {
        btn.disabled = false;
        fail(err.message);
        $('#a-pw').focus();
      }
    });
    const forgot = $('#a-forgot-link');
    if (forgot) forgot.addEventListener('click', () => renderForgot());
    ($('#a-email') || $('#a-pw')).focus();
  }

  function renderForgot(banner) {
    authShell(
      '<h1 class="a-auth__title">Reset your password.</h1>' +
      '<p class="a-auth__text">This site does not send email, so the reset link is printed in the <strong>server terminal</strong> — the window where <code>npm start</code> is running. Open that link in this browser within 15 minutes to choose a new password.</p>' +
      alertBox(banner) +
      '<div id="a-forgot-msg"></div>' +
      '<button type="button" class="a-btn a-btn--lime a-btn--full" id="a-forgot-btn">Print reset link in the server terminal</button>' +
      '<p class="a-auth__hint">No access to the terminal? Stop the server, delete <code>data/admin.json</code>, and start it again to create the account from scratch.</p>' +
      '<p class="a-auth__back"><a href="/admin">← Back to sign in</a></p>'
    );
    $('#a-forgot-btn').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      const box = $('#a-forgot-msg');
      try {
        const res = await api('/api/admin/forgot', { method: 'POST', body: {} });
        box.innerHTML = '<p class="a-alert a-alert--ok">' + esc(res.message) + ' Copy the link from the terminal and open it here.</p>';
      } catch (err) {
        box.innerHTML = '<p class="a-alert a-alert--error">' + esc(err.message) + '</p>';
        btn.disabled = false;
      }
    });
  }

  function renderReset(token) {
    authShell(
      '<h1 class="a-auth__title">Choose a new password.</h1>' +
      '<p class="a-auth__text">Your admin email stays the same. After saving, sign in with it and the new password. Any other signed-in browser is signed out.</p>' +
      '<form id="a-reset-form" class="a-form" novalidate>' +
        '<div class="a-field"><label for="a-pw">New password</label><input id="a-pw" name="password" type="password" autocomplete="new-password" placeholder="At least 8 characters" required></div>' +
        '<div class="a-field"><label for="a-pw2">Confirm new password</label><input id="a-pw2" name="confirm" type="password" autocomplete="new-password" placeholder="Type it again" required></div>' +
        '<p class="a-field-error" id="a-auth-error" role="alert" hidden></p>' +
        '<button class="a-btn a-btn--lime a-btn--full" type="submit">Save new password</button>' +
      '</form>' +
      '<p class="a-auth__back"><a href="/admin">← Back to sign in</a></p>'
    );
    const form = $('#a-reset-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = $('#a-auth-error');
      const fail = (msg) => { errEl.textContent = msg; errEl.hidden = false; };
      errEl.hidden = true;
      const pw = $('#a-pw').value;
      if (pw.length < 8) return fail('Use at least 8 characters.');
      if (pw !== $('#a-pw2').value) return fail('The two passwords do not match.');
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        await api('/api/admin/reset', { method: 'POST', body: { token, password: pw } });
        renderAuth(true, 'Password updated. Sign in with your email and the new password.', 'ok');
      } catch (err) {
        btn.disabled = false;
        if (/reset link/i.test(err.message)) return renderForgot(err.message);
        fail(err.message);
      }
    });
    $('#a-pw').focus();
  }

  async function loadStoreAndShow() {
    try {
      state.store = await api('/api/admin/store');
    } catch (err) {
      if (err.status === 401) {
        const s = await api('/api/admin/session').catch(() => ({ configured: true }));
        return renderAuth(Boolean(s.configured));
      }
      return renderAuth(true, err.message);
    }
    show($('#a-boot'), false);
    show($('#a-auth'), false);
    show($('#a-app'), true);
    renderApp();
  }

  async function refreshStore() {
    try {
      state.store = await api('/api/admin/store');
    } catch (err) {
      if (err.status === 401) { renderAuth(true); throw err; }
      toast(err.message, 'error');
      throw err;
    }
    renderApp();
  }

  const findProduct = (id) => state.store.products.find((p) => p.id === id) || null;
  const catName = (id) => {
    const c = state.store.meta.categories.find((x) => x.id === id);
    return c ? c.name : id;
  };

  /* ---------- Shell ---------- */

  function renderApp() {
    const meta = VIEW_META[state.view] || VIEW_META.overview;
    $('#a-view-title').textContent = meta[0];
    $('#a-view-sub').textContent = meta[1];
    $$('.a-nav__item').forEach((b) => b.classList.toggle('is-active', b.dataset.nav === state.view));
    const counts = { orders: state.store.orders.length, subs: state.store.subscribers.length, customers: (state.store.customers || []).length };
    $$('[data-count]').forEach((el) => {
      const n = counts[el.dataset.count] || 0;
      el.textContent = n ? String(n) : '';
    });
    renderTopActions();
    renderView();
  }

  function renderTopActions() {
    const host = $('#a-top-actions');
    if (state.view === 'trees' || state.view === 'overview') {
      host.innerHTML =
        '<button type="button" class="a-btn a-btn--dark" data-action="new-tree">+ Add a tree</button>' +
        (state.view === 'overview' ? '<button type="button" class="a-btn a-btn--ghost" data-action="goto-settings">Store settings</button>' : '');
    } else {
      host.innerHTML = '';
    }
  }

  function renderView() {
    const host = $('#a-view');
    if (!state.store) { host.innerHTML = ''; return; }
    if (state.view === 'trees') host.innerHTML = treesHTML();
    else if (state.view === 'settings') host.innerHTML = settingsHTML();
    else if (state.view === 'orders') host.innerHTML = ordersHTML();
    else if (state.view === 'subs') host.innerHTML = subsHTML();
    else if (state.view === 'customers') host.innerHTML = customersHTML();
    else if (state.view === 'backup') host.innerHTML = backupHTML();
    else host.innerHTML = overviewHTML();
  }

  /* ---------- Overview ---------- */

  function statCard(label, value, sub, compact) {
    return '<div class="a-stat"><span class="a-stat__label">' + esc(label) + '</span>' +
      '<strong class="a-stat__value' + (compact ? ' a-stat__value--compact' : '') + '">' + esc(value) + '</strong>' +
      '<span class="a-stat__sub">' + esc(sub) + '</span></div>';
  }

  function overviewHTML() {
    const st = state.store;
    const live = st.products.filter((p) => p.published !== false);
    const hidden = st.products.length - live.length;
    const reviews = live.reduce((n, p) => n + (Number(p.reviews) || 0), 0);
    const avg = reviews ? (live.reduce((n, p) => n + p.rating * p.reviews, 0) / reviews).toFixed(1) : '—';
    const prices = live.map((p) => p.price);
    const low = prices.length ? Math.min.apply(null, prices) : 0;
    const high = prices.length ? Math.max.apply(null, prices) : 0;
    const s = st.settings;
    const recent = st.orders.slice(0, 5);
    return (
      '<div class="a-stats">' +
        statCard('Live trees', String(live.length), hidden + ' hidden draft' + (hidden === 1 ? '' : 's')) +
        statCard('Starting prices', prices.length ? fmt(low) + ' – ' + fmt(high) : '—', 'Cheapest to priciest “from” price', true) +
        statCard('Customer rating', avg + ' ★', reviews.toLocaleString('en-US') + ' reviews', true) +
        statCard('Demo orders', String(st.orders.length), 'Placed through the storefront checkout') +
        statCard('Subscribers', String(st.subscribers.length), 'Growing-notes signups') +
        statCard('Promo running', s.promoCode + ' · ' + s.promoPercent + '% off', s.promoMinPlants + '+ plants · free shipping over ' + fmt(s.freeShip), true) +
      '</div>' +
      '<div class="a-cols">' +
        '<section class="a-card">' +
          '<header class="a-card__head"><h2>Recent orders</h2>' + (st.orders.length ? '<button type="button" class="a-link" data-action="goto-orders">View all</button>' : '') + '</header>' +
          (recent.length
            ? '<ul class="a-list">' + recent.map((o) =>
                '<li class="a-list__row"><span class="a-list__main"><strong>' + esc(o.id) + '</strong><small>' +
                esc(o.customer.firstName) + ' ' + esc(o.customer.lastName) + ' · ' + esc(fmtDate(o.ts)) + '</small></span>' +
                '<span class="a-list__side"><strong>' + fmt(o.total) + '</strong><small>' +
                o.items.reduce((n, it) => n + it.qty, 0) + ' items</small></span></li>').join('') + '</ul>'
            : '<p class="a-empty">No demo orders yet. Place one through the storefront checkout and it will show up here.</p>') +
        '</section>' +
        '<section class="a-card">' +
          '<header class="a-card__head"><h2>Storefront snapshot</h2><a class="a-link" href="/" target="_blank" rel="noopener">Open store ↗</a></header>' +
          '<ul class="a-facts">' +
            '<li><span>Promo code</span><strong>' + esc(s.promoCode) + ' — ' + s.promoPercent + '% off ' + s.promoMinPlants + '+ plants</strong></li>' +
            '<li><span>Free shipping over</span><strong>' + fmt(s.freeShip) + '</strong></li>' +
            '<li><span>Standard shipping</span><strong>' + fmt(s.shipFee) + '</strong></li>' +
            '<li><span>Priority delivery</span><strong>+' + fmt(s.priorityFee) + '</strong></li>' +
            '<li><span>Bundle</span><strong>' + esc(s.bundle.name) + ' · ' + fmt(s.bundle.price) + '</strong></li>' +
            '<li><span>Last updated</span><strong>' + esc(fmtDate(st.updatedAt)) + '</strong></li>' +
          '</ul>' +
        '</section>' +
      '</div>' +
      '<section class="a-card a-tip">' +
        '<h2>Good to know</h2>' +
        '<p>Changes go live the moment you save them. The storefront reads this catalog every time a visitor loads the page, so new trees, prices, and settings update for everyone. Hidden trees stay here in the dashboard but disappear from the shop, search, and matchmaker.</p>' +
      '</section>'
    );
  }

  /* ---------- Trees ---------- */

  function treesHTML() {
    const st = state.store;
    return (
      '<div class="a-toolbar">' +
        '<input type="search" class="a-input" id="tree-q" placeholder="Search by name, botanical name, or ID…" value="' + esc(state.treeQuery) + '" aria-label="Search trees">' +
        '<select class="a-input a-select" id="tree-cat" aria-label="Filter by category">' +
          '<option value="all">All categories</option>' +
          st.meta.categories.map((c) => '<option value="' + esc(c.id) + '"' + (state.treeCategory === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') +
        '</select>' +
      '</div>' +
      '<div id="tree-list">' + treeListHTML() + '</div>'
    );
  }

  function treeListHTML() {
    const st = state.store;
    const q = state.treeQuery.trim().toLowerCase();
    const list = st.products
      .filter((p) => state.treeCategory === 'all' || p.category === state.treeCategory)
      .filter((p) => !q || (p.name + ' ' + p.botanical + ' ' + p.id).toLowerCase().includes(q))
      .slice()
      .sort((a, b) => (a.order - b.order) || a.name.localeCompare(b.name));
    const count = '<div class="a-toolbar__count" style="margin:0 0 10px">' + list.length + ' of ' + st.products.length + ' trees</div>';
    if (!list.length) {
      return count + '<div class="a-card a-empty"><h2>No trees match</h2><p>Try a different search or category, or add a brand-new tree instead.</p><button type="button" class="a-btn a-btn--dark" data-action="new-tree">+ Add a tree</button></div>';
    }
    const rows = list.map((p) => {
      const pub = p.published !== false;
      const n = p.sizes.length;
      return (
        '<tr class="a-row' + (pub ? '' : ' is-hidden') + '">' +
          '<td><div class="a-prod"><img src="/' + esc(p.image) + '" alt="" width="48" height="48" loading="lazy"><div><strong>' + esc(p.name) + '</strong><small>' + esc(p.botanical || '—') + ' · <code>' + esc(p.id) + '</code></small></div></div></td>' +
          '<td><span class="a-tag">' + esc(catName(p.category)) + '</span></td>' +
          '<td><strong>' + fmt(p.price) + '</strong><span class="a-cell-sub">' + n + ' size' + (n === 1 ? '' : 's') + '</span></td>' +
          '<td>' + Number(p.rating).toFixed(1) + ' ★<span class="a-cell-sub">(' + Number(p.reviews).toLocaleString('en-US') + ')</span></td>' +
          '<td><label class="a-switch" title="' + (pub ? 'Live on the storefront' : 'Hidden from the storefront') + '"><input type="checkbox" data-action="toggle-pub" data-id="' + esc(p.id) + '"' + (pub ? ' checked' : '') + ' aria-label="Show ' + esc(p.name) + ' on the storefront"><span></span></label></td>' +
          '<td class="a-row__actions">' +
            '<button type="button" class="a-btn a-btn--small a-btn--dark" data-action="edit-tree" data-id="' + esc(p.id) + '">Edit</button>' +
            '<button type="button" class="a-btn a-btn--small a-btn--ghost" data-action="dup-tree" data-id="' + esc(p.id) + '">Duplicate</button>' +
            '<button type="button" class="a-btn a-btn--small a-btn--danger" data-action="del-tree" data-id="' + esc(p.id) + '">Delete</button>' +
          '</td>' +
        '</tr>'
      );
    }).join('');
    return count +
      '<div class="a-table-wrap"><table class="a-table">' +
        '<thead><tr><th>Tree</th><th>Category</th><th>From price</th><th>Rating</th><th>On storefront</th><th style="text-align:right">Actions</th></tr></thead>' +
        '<tbody>' + rows + '</tbody>' +
      '</table></div>';
  }

  /* ---------- Store settings ---------- */

  function settingsHTML() {
    const s = state.store.settings;
    return (
      '<form class="a-form a-settings" id="settings-form" novalidate>' +
        '<section class="a-card">' +
          '<header class="a-card__head"><h2>Promo code</h2></header>' +
          '<p class="a-card__note">Shown in the announcement bar, cart, and checkout. Shoppers type it in the cart; matching ignores case.</p>' +
          '<div class="a-grid3">' +
            '<div class="a-field"><label for="s-code">Code</label><input id="s-code" name="promoCode" type="text" maxlength="20" value="' + esc(s.promoCode) + '" autocomplete="off" spellcheck="false" required></div>' +
            '<div class="a-field"><label for="s-pct">Discount (%)</label><input id="s-pct" name="promoPercent" type="number" min="1" max="90" step="1" value="' + s.promoPercent + '" required></div>' +
            '<div class="a-field"><label for="s-min">Minimum plants in cart</label><input id="s-min" name="promoMinPlants" type="number" min="1" max="99" step="1" value="' + s.promoMinPlants + '" required></div>' +
          '</div>' +
        '</section>' +
        '<section class="a-card">' +
          '<header class="a-card__head"><h2>Shipping &amp; delivery</h2></header>' +
          '<div class="a-grid3">' +
            '<div class="a-field"><label for="s-free">Free shipping over (E£)</label><input id="s-free" name="freeShip" type="number" min="0.01" step="0.01" value="' + s.freeShip + '" required></div>' +
            '<div class="a-field"><label for="s-ship">Standard shipping fee (E£)</label><input id="s-ship" name="shipFee" type="number" min="0" step="0.01" value="' + s.shipFee + '" required></div>' +
            '<div class="a-field"><label for="s-prio">Priority delivery fee (E£)</label><input id="s-prio" name="priorityFee" type="number" min="0" step="0.01" value="' + s.priorityFee + '" required></div>' +
          '</div>' +
        '</section>' +
        '<section class="a-card">' +
          '<header class="a-card__head"><h2>The bundle deal</h2></header>' +
          '<p class="a-card__note">The multi-tree deal shown beside the shop filters. It is added to carts as its own item at this price, and the plant count below counts toward the promo minimum.</p>' +
          '<div class="a-grid2">' +
            '<div class="a-field"><label for="s-bname">Bundle name</label><input id="s-bname" name="bundleName" type="text" maxlength="80" value="' + esc(s.bundle.name) + '" required></div>' +
            '<div class="a-field"><label for="s-bdetail">Contents line</label><input id="s-bdetail" name="bundleDetail" type="text" maxlength="120" value="' + esc(s.bundle.detail) + '"></div>' +
            '<div class="a-field"><label for="s-bplants">Plants in bundle</label><input id="s-bplants" name="bundlePlants" type="number" min="1" max="99" step="1" value="' + s.bundlePlants + '" required></div>' +
            '<div class="a-field"><label for="s-bprice">Bundle price (E£)</label><input id="s-bprice" name="bundlePrice" type="number" min="0.01" step="0.01" value="' + s.bundle.price + '" required></div>' +
            '<div class="a-field"><label for="s-bcompare">Compare-at price (E£) <span class="a-opt">what it would cost separately</span></label><input id="s-bcompare" name="bundleCompare" type="number" min="0" step="0.01" value="' + s.bundle.compareAt + '" required></div>' +
          '</div>' +
        '</section>' +
        '<div class="a-form__foot">' +
          '<button class="a-btn a-btn--dark" type="submit">Save settings</button>' +
          '<span class="a-form__hint">Saved to <code>data/store.json</code> — the storefront picks it up on the next page load.</span>' +
        '</div>' +
      '</form>'
    );
  }

  async function saveSettings(form) {
    const val = (name) => form.elements[name].value.trim();
    const settings = {
      promoCode: val('promoCode'),
      promoPercent: Number(val('promoPercent')),
      promoMinPlants: Number(val('promoMinPlants')),
      freeShip: Number(val('freeShip')),
      shipFee: Number(val('shipFee')),
      priorityFee: Number(val('priorityFee')),
      bundlePlants: Number(val('bundlePlants')),
      bundle: {
        name: val('bundleName'),
        detail: val('bundleDetail'),
        price: Number(val('bundlePrice')),
        compareAt: Number(val('bundleCompare') || 0),
      },
    };
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      await api('/api/admin/settings', { method: 'PUT', body: { settings } });
      toast('Store settings saved — live on the storefront');
      await refreshStore();
    } catch (err) {
      btn.disabled = false;
      toast(err.message, 'error');
    }
  }

  /* ---------- Orders ---------- */

  function ordersHTML() {
    const orders = state.store.orders;
    if (!orders.length) {
      return '<div class="a-card a-empty"><h2>No orders yet</h2><p>When a shopper completes the demo checkout on the storefront, the order lands here with its items, customer details, and totals.</p><a class="a-btn a-btn--ghost" href="/" target="_blank" rel="noopener">Open storefront ↗</a></div>';
    }
    const cards = orders.map((o) => {
      const c = o.customer || {};
      const items = (o.items || []).map((it) =>
        '<li><span>' + it.qty + ' × ' + esc(it.name) + (it.detail ? ' <small>' + esc(it.detail) + '</small>' : '') + '</span><span>' + fmt(it.price * it.qty) + '</span></li>').join('');
      const prio = o.delivery === 'priority';
      return (
        '<article class="a-card a-order">' +
          '<header class="a-order__head">' +
            '<div><strong class="a-order__id">' + esc(o.id) + '</strong><small>' + esc(fmtDate(o.ts)) + '</small></div>' +
            '<span class="a-tag' + (prio ? ' a-tag--lime' : '') + '">' + (prio ? 'Priority · 1–2 days' : 'Standard · 3–6 days') + '</span>' +
          '</header>' +
          '<div class="a-order__grid">' +
            '<div><h3>Customer</h3><p>' + esc(c.firstName || '') + ' ' + esc(c.lastName || '') + '<br>' + esc(c.email || '') +
              (c.phone ? '<br>' + esc(c.phone) : '') + '<br>' + esc(c.street || '') + '<br>' + esc(c.city || '') + (c.state ? ', ' + esc(c.state) : '') + '</p></div>' +
            '<div><h3>Items</h3><ul class="a-order__items">' + items + '</ul></div>' +
            '<div><h3>Totals</h3><ul class="a-order__totals">' +
              '<li><span>Subtotal</span><span>' + fmt(o.subtotal) + '</span></li>' +
              (o.discount > 0 ? '<li><span>Promo ' + esc(o.promo) + '</span><span>−' + fmt(o.discount) + '</span></li>' : '') +
              '<li><span>Shipping</span><span>' + (o.shipping === 0 ? 'Free' : fmt(o.shipping)) + '</span></li>' +
              (o.priorityFee > 0 ? '<li><span>Priority delivery</span><span>' + fmt(o.priorityFee) + '</span></li>' : '') +
              '<li class="is-total"><span>Total</span><span>' + fmt(o.total) + '</span></li>' +
            '</ul></div>' +
          '</div>' +
        '</article>'
      );
    }).join('');
    return (
      '<div class="a-toolbar">' +
        '<span class="a-toolbar__count" style="margin:0">' + orders.length + ' order' + (orders.length === 1 ? '' : 's') + ' — newest first</span>' +
        '<button type="button" class="a-btn a-btn--small a-btn--danger" data-action="clear-orders" style="margin-left:auto">Clear all orders</button>' +
      '</div>' +
      '<div class="a-orders">' + cards + '</div>'
    );
  }

  /* ---------- Subscribers ---------- */

  function subsHTML() {
    const subs = state.store.subscribers;
    if (!subs.length) {
      return '<div class="a-card a-empty"><h2>No subscribers yet</h2><p>Emails from the growing-notes signup on the storefront appear here, newest first.</p></div>';
    }
    return (
      '<div class="a-toolbar">' +
        '<span class="a-toolbar__count" style="margin:0">' + subs.length + ' subscriber' + (subs.length === 1 ? '' : 's') + ' — newest first</span>' +
        '<button type="button" class="a-btn a-btn--small a-btn--danger" data-action="clear-subs" style="margin-left:auto">Clear list</button>' +
      '</div>' +
      '<div class="a-card"><ul class="a-list">' + subs.map((s) =>
        '<li class="a-list__row"><span class="a-list__main"><strong>' + esc(s.email) + '</strong></span><span class="a-list__side"><small>' + esc(fmtDate(s.ts)) + '</small></span></li>').join('') +
      '</ul></div>'
    );
  }

  /* ---------- Customers ---------- */

  function customersHTML() {
    const list = (state.store.customers || []).slice().reverse();
    if (!list.length) {
      return '<div class="a-card a-empty"><h2>No customer accounts yet</h2><p>People who use the Sign in button in the storefront header — to create an account or sign in — appear here, newest first.</p></div>';
    }
    const orders = state.store.orders || [];
    return (
      '<div class="a-toolbar"><span class="a-toolbar__count" style="margin:0">' + list.length + ' customer' + (list.length === 1 ? '' : 's') + ' — newest first</span></div>' +
      '<div class="a-table-wrap"><table class="a-table">' +
        '<thead><tr><th>Customer</th><th>Email</th><th>Joined</th><th>Orders</th></tr></thead><tbody>' +
        list.map((c) => {
          const n = orders.filter((o) => o.customerId === c.id).length;
          return '<tr><td><strong>' + esc(c.firstName + ' ' + c.lastName) + '</strong></td><td>' + esc(c.email) + '</td><td>' + esc(fmtDate(c.createdAt)) + '</td><td>' + n + '</td></tr>';
        }).join('') +
      '</tbody></table></div>'
    );
  }

  /* ---------- Backup ---------- */

  function backupHTML() {
    return (
      '<div class="a-cols">' +
        '<section class="a-card">' +
          '<h2>Export a backup</h2>' +
          '<p class="a-card__note">Downloads one JSON file with every tree (including hidden ones), store settings, demo orders, subscribers, and customer account details (never passwords or password hashes).</p>' +
          '<p style="margin-top:14px"><a class="a-btn a-btn--dark" href="/api/admin/export" download>Download backup</a></p>' +
        '</section>' +
        '<section class="a-card">' +
          '<h2>Restore from a backup</h2>' +
          '<p class="a-card__note">Replaces the current catalog, settings, orders, and subscribers with the contents of a backup file. Export first if you are unsure.</p>' +
          '<p style="margin-top:14px"><label class="a-btn a-btn--ghost" for="a-import-file" tabindex="0">Choose backup file…</label>' +
          '<input id="a-import-file" type="file" accept="application/json,.json" hidden></p>' +
        '</section>' +
      '</div>' +
      '<section class="a-card">' +
        '<h2>Where your data lives</h2>' +
        '<ul class="a-facts" style="margin-top:12px">' +
          '<li><span>Catalog, settings, orders, subscribers</span><strong><code>data/store.json</code></strong></li>' +
          '<li><span>Admin email + password (salted scrypt hash)</span><strong><code>data/admin.json</code></strong></li>' +
          '<li><span>Customer accounts (salted scrypt hashes)</span><strong><code>data/customers.json</code></strong></li>' +
          '<li><span>Uploaded product photos</span><strong><code>assets/images/uploads/</code></strong></li>' +
        '</ul>' +
        '<p class="a-card__note">Copy the <code>data/</code> folder to back everything up by hand. Do not commit it to a public repository — orders and customer accounts hold personal data.</p>' +
      '</section>'
    );
  }

  async function handleImport(file) {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) return toast('That file is larger than 4 MB.', 'error');
    let parsed;
    try {
      parsed = JSON.parse(await file.text());
    } catch (err) {
      return toast('That file is not valid JSON.', 'error');
    }
    if (!parsed || !Array.isArray(parsed.products)) return toast('That does not look like a Shagar backup file.', 'error');
    if (!window.confirm('Replace the current store with this backup (' + parsed.products.length + ' trees)?')) return;
    try {
      const res = await api('/api/admin/import', { method: 'POST', body: parsed });
      toast('Backup restored — ' + res.products + ' trees loaded');
      await refreshStore();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  /* ---------- Tree editor ---------- */

  function blankProduct() {
    return {
      id: '', name: '', botanical: '', category: state.store.meta.categories[0].id, image: '', alt: '',
      badge: '', tone: 'sage', light: ['Full sun'], lightLabel: '', zoneMin: 5, zoneMax: 9, zonesShort: '', zonesLabel: '',
      matureHeight: '', matureWidth: '', growthRate: '', water: 'Medium', deer: 'Rarely browsed', care: 'Easy care',
      purposes: [], space: ['medium'], short: '', description: '', highlights: [],
      sizes: [{ label: '3 Gal.', detail: '', price: 1500 }], rating: 4.8, reviews: 0,
      order: state.store.products.reduce((m, x) => Math.max(m, Number(x.order) || 0), 0) + 1,
      published: true,
    };
  }

  function sizeRowHTML(s) {
    const v = s || { label: '', detail: '', price: '' };
    return (
      '<div class="size-row">' +
        '<input type="text" class="a-input" data-size="label" maxlength="30" placeholder="Label, e.g. 5 Gal." value="' + esc(v.label) + '" aria-label="Size label">' +
        '<input type="text" class="a-input" data-size="detail" maxlength="60" placeholder="Detail, e.g. 4–5 ft tall" value="' + esc(v.detail) + '" aria-label="Size detail">' +
        '<div class="size-row__price"><span>E£</span><input type="number" class="a-input" data-size="price" min="0.01" step="0.01" placeholder="0.00" value="' + esc(v.price) + '" aria-label="Size price"></div>' +
        '<button type="button" class="size-row__remove" data-editor="remove-size" aria-label="Remove this size">×</button>' +
      '</div>'
    );
  }

  function openTreeEditor(id) {
    const existing = id ? findProduct(id) : null;
    if (id && !existing) {
      toast('That tree no longer exists.', 'error');
      return refreshStore().catch(() => {});
    }
    state.editing = existing ? existing.id : null;
    const p = existing ? JSON.parse(JSON.stringify(existing)) : blankProduct();
    $('#a-modal-title').textContent = existing ? 'Edit ' + p.name : 'Add a tree';
    $('#a-modal-body').innerHTML = treeFormHTML(p);
    $('#a-modal-foot').innerHTML =
      '<button class="a-btn a-btn--dark" type="submit" form="tree-form" id="pf-save">' + (existing ? 'Save changes' : 'Add tree to store') + '</button>' +
      '<button class="a-btn a-btn--ghost" type="button" data-modal-close>Cancel</button>';
    show($('#a-modal-foot'), true);
    show($('#a-modal'), true);
    document.body.classList.add('no-scroll');
    $('#a-modal-body').scrollTop = 0;
    $('#pf-name').focus();
  }

  function closeModal() {
    show($('#a-modal'), false);
    $('#a-modal-body').innerHTML = '';
    $('#a-modal-foot').innerHTML = '';
    show($('#a-modal-foot'), false);
    state.editing = null;
    document.body.classList.remove('no-scroll');
  }

  function treeFormHTML(p) {
    const meta = state.store.meta;
    const check = (list, v) => ((list || []).includes(v) ? ' checked' : '');
    const sel = (a, b) => (a === b ? ' selected' : '');
    const images = meta.images.slice();
    if (p.image && !images.includes(p.image)) images.unshift(p.image);
    const preview = p.image ? '/' + p.image : '/assets/images/category-' + p.category + '.webp';
    return (
      '<form id="tree-form" class="a-form" novalidate>' +
        '<section class="a-form__section">' +
          '<h3>Basics</h3>' +
          '<div class="a-grid2">' +
            '<div class="a-field"><label for="pf-name">Name <span class="a-req">*</span></label><input id="pf-name" name="name" type="text" maxlength="80" value="' + esc(p.name) + '" placeholder="e.g. Autumn Blaze Maple" required></div>' +
            '<div class="a-field"><label for="pf-botanical">Botanical name</label><input id="pf-botanical" name="botanical" type="text" maxlength="120" value="' + esc(p.botanical) + '" placeholder="e.g. Acer × freemanii"></div>' +
            '<div class="a-field"><label for="pf-category">Category <span class="a-req">*</span></label><select id="pf-category" name="category" class="a-input">' + meta.categories.map((c) => '<option value="' + esc(c.id) + '"' + sel(p.category, c.id) + '>' + esc(c.name) + '</option>').join('') + '</select></div>' +
            '<div class="a-grid2 a-grid2--tight">' +
              '<div class="a-field"><label for="pf-badge">Badge <span class="a-opt">optional</span></label><input id="pf-badge" name="badge" type="text" maxlength="30" value="' + esc(p.badge) + '" placeholder="e.g. New arrival"></div>' +
              '<div class="a-field"><label for="pf-tone">Badge color</label><select id="pf-tone" name="tone" class="a-input">' + meta.tones.map((t) => '<option value="' + esc(t) + '"' + sel(p.tone, t) + '>' + esc(t) + '</option>').join('') + '</select></div>' +
            '</div>' +
          '</div>' +
          '<div class="a-field"><label for="pf-short">Short description <span class="a-req">*</span> <span class="a-opt">shown on the product card · max 200 characters</span></label><input id="pf-short" name="short" type="text" maxlength="200" value="' + esc(p.short) + '" placeholder="One punchy line about why gardeners love it" required></div>' +
          '<div class="a-field"><label for="pf-desc">Full description <span class="a-opt">shown in quick view</span></label><textarea id="pf-desc" name="description" rows="3" maxlength="1600">' + esc(p.description) + '</textarea></div>' +
          '<div class="a-field"><label for="pf-highlights">Highlights <span class="a-opt">one per line · up to 6</span></label><textarea id="pf-highlights" name="highlights" rows="3" placeholder="Grows 3–5 ft per year&#10;Dense year-round privacy">' + esc((p.highlights || []).join('\n')) + '</textarea></div>' +
        '</section>' +

        '<section class="a-form__section">' +
          '<h3>Sizes &amp; pricing</h3>' +
          '<p class="a-form__hint">Each size is a buying option in quick view. The “From” price on the product card is always the lowest size price.</p>' +
          '<div id="pf-sizes" class="a-sizes">' + (p.sizes || []).map(sizeRowHTML).join('') + '</div>' +
          '<div><button type="button" class="a-btn a-btn--small a-btn--ghost" data-editor="add-size">+ Add another size</button></div>' +
        '</section>' +

        '<section class="a-form__section">' +
          '<h3>Growing details</h3>' +
          '<div class="a-field"><span class="a-label">Light <span class="a-req">*</span></span>' +
            '<div class="a-checks">' + meta.lights.map((l) => '<label class="a-check"><input type="checkbox" name="light" value="' + esc(l) + '"' + check(p.light, l) + '><span>' + esc(l) + '</span></label>').join('') + '</div>' +
          '</div>' +
          '<div class="a-grid3">' +
            '<div class="a-field"><label for="pf-zmin">Coldest zone (1–13)</label><input id="pf-zmin" name="zoneMin" type="number" min="1" max="13" step="1" value="' + p.zoneMin + '" required></div>' +
            '<div class="a-field"><label for="pf-zmax">Warmest zone (1–13)</label><input id="pf-zmax" name="zoneMax" type="number" min="1" max="13" step="1" value="' + p.zoneMax + '" required></div>' +
            '<div class="a-field"><label for="pf-height">Mature height</label><input id="pf-height" name="matureHeight" type="text" maxlength="60" value="' + esc(p.matureHeight) + '" placeholder="e.g. 20–30 ft"></div>' +
            '<div class="a-field"><label for="pf-width">Mature width</label><input id="pf-width" name="matureWidth" type="text" maxlength="60" value="' + esc(p.matureWidth) + '" placeholder="e.g. 10–15 ft"></div>' +
            '<div class="a-field"><label for="pf-growth">Growth rate</label><input id="pf-growth" name="growthRate" type="text" maxlength="40" value="' + esc(p.growthRate) + '" placeholder="e.g. 2–3 ft per year"></div>' +
            '<div class="a-field"><label for="pf-water">Water</label><input id="pf-water" name="water" type="text" maxlength="40" value="' + esc(p.water) + '"></div>' +
          '</div>' +
          '<div class="a-grid3">' +
            '<div class="a-field"><label for="pf-lightlabel">Light label <span class="a-opt">auto if blank</span></label><input id="pf-lightlabel" name="lightLabel" type="text" maxlength="50" value="' + esc(p.lightLabel) + '" placeholder="e.g. Full sun to part shade"></div>' +
            '<div class="a-field"><label for="pf-zshort">Zones label (short) <span class="a-opt">auto if blank</span></label><input id="pf-zshort" name="zonesShort" type="text" maxlength="60" value="' + esc(p.zonesShort) + '" placeholder="e.g. Zones 4–8"></div>' +
            '<div class="a-field"><label for="pf-zlong">Zones label (long) <span class="a-opt">auto if blank</span></label><input id="pf-zlong" name="zonesLabel" type="text" maxlength="80" value="' + esc(p.zonesLabel) + '"></div>' +
            '<div class="a-field"><label for="pf-deer">Deer</label><select id="pf-deer" name="deer" class="a-input">' + meta.deers.map((d) => '<option value="' + esc(d) + '"' + sel(p.deer, d) + '>' + esc(d) + '</option>').join('') + '</select></div>' +
            '<div class="a-field"><label for="pf-care">Care</label><select id="pf-care" name="care" class="a-input">' + meta.cares.map((c) => '<option value="' + esc(c) + '"' + sel(p.care, c) + '>' + esc(c) + '</option>').join('') + '</select></div>' +
          '</div>' +
          '<div class="a-field"><span class="a-label">Purposes <span class="a-opt">used by shop filters and the matchmaker</span></span>' +
            '<div class="a-checks">' + meta.purposes.map((x) => '<label class="a-check"><input type="checkbox" name="purposes" value="' + esc(x) + '"' + check(p.purposes, x) + '><span>' + esc(x) + '</span></label>').join('') + '</div>' +
          '</div>' +
          '<div class="a-field"><span class="a-label">Space needed</span>' +
            '<div class="a-checks">' + meta.spaces.map((x) => '<label class="a-check"><input type="checkbox" name="space" value="' + esc(x) + '"' + check(p.space, x) + '><span>' + esc(x.charAt(0).toUpperCase() + x.slice(1)) + '</span></label>').join('') + '</div>' +
          '</div>' +
        '</section>' +

        '<section class="a-form__section">' +
          '<h3>Photo</h3>' +
          '<div class="a-media">' +
            '<img id="pf-preview" class="a-media__img" src="' + esc(preview) + '" alt="" width="120" height="120">' +
            '<div class="a-media__fields">' +
              '<div class="a-field"><label for="pf-image">Choose an existing photo</label><select id="pf-image" name="image" class="a-input">' + images.map((im) => '<option value="' + esc(im) + '"' + sel(p.image, im) + '>' + esc(im.replace('assets/images/', '')) + '</option>').join('') + '</select></div>' +
              '<div class="a-field"><label for="pf-upload">…or upload a new one <span class="a-opt">PNG, JPG, or WebP · up to 5 MB</span></label><input id="pf-upload" type="file" accept="image/png,image/jpeg,image/webp"></div>' +
              '<div class="a-field"><label for="pf-alt">Photo description (alt text)</label><input id="pf-alt" name="alt" type="text" maxlength="160" value="' + esc(p.alt) + '" placeholder="Describe the photo for screen readers"></div>' +
            '</div>' +
          '</div>' +
        '</section>' +

        '<section class="a-form__section" style="border-bottom:0;padding-bottom:0">' +
          '<h3>Merchandising</h3>' +
          '<div class="a-grid3">' +
            '<div class="a-field"><label for="pf-rating">Rating (0–5)</label><input id="pf-rating" name="rating" type="number" min="0" max="5" step="0.1" value="' + p.rating + '"></div>' +
            '<div class="a-field"><label for="pf-reviews">Review count</label><input id="pf-reviews" name="reviews" type="number" min="0" max="1000000" step="1" value="' + p.reviews + '"></div>' +
            '<div class="a-field"><label for="pf-order">Sort order <span class="a-opt">lower shows first</span></label><input id="pf-order" name="order" type="number" min="0" max="100000" step="1" value="' + p.order + '"></div>' +
          '</div>' +
          '<label class="a-check a-check--line"><input type="checkbox" id="pf-published" name="published"' + (p.published !== false ? ' checked' : '') + '><span>Visible on the storefront (uncheck to save as a hidden draft)</span></label>' +
        '</section>' +

        '<p class="a-field-error" id="pf-error" role="alert" hidden></p>' +
      '</form>'
    );
  }

  async function saveTree(form) {
    const errEl = $('#pf-error');
    const fail = (msg) => {
      errEl.textContent = msg;
      errEl.hidden = false;
      errEl.scrollIntoView({ block: 'nearest' });
    };
    errEl.hidden = true;
    const v = (name) => (form.elements[name] ? form.elements[name].value.trim() : '');
    const checked = (name) => $$('input[name="' + name + '"]:checked', form).map((i) => i.value);
    const sizes = $$('.size-row', form).map((row) => ({
      label: row.querySelector('[data-size="label"]').value.trim(),
      detail: row.querySelector('[data-size="detail"]').value.trim(),
      price: Number(row.querySelector('[data-size="price"]').value),
    }));
    const product = {
      name: v('name'),
      botanical: v('botanical'),
      category: v('category'),
      badge: v('badge'),
      tone: v('tone'),
      short: v('short'),
      description: v('description'),
      highlights: v('highlights').split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 6),
      sizes,
      light: checked('light'),
      zoneMin: Number(v('zoneMin')),
      zoneMax: Number(v('zoneMax')),
      matureHeight: v('matureHeight'),
      matureWidth: v('matureWidth'),
      growthRate: v('growthRate'),
      water: v('water'),
      lightLabel: v('lightLabel'),
      zonesShort: v('zonesShort'),
      zonesLabel: v('zonesLong'),
      deer: v('deer'),
      care: v('care'),
      purposes: checked('purposes'),
      space: checked('space'),
      image: v('image'),
      alt: v('alt'),
      rating: v('rating') === '' ? 4.8 : Number(v('rating')),
      reviews: v('reviews') === '' ? 0 : Number(v('reviews')),
      order: v('order') === '' ? undefined : Number(v('order')),
      published: $('#pf-published').checked,
    };

    if (!product.name) return fail('Give the tree a name.');
    if (!product.short) return fail('Add a short one-line description.');
    if (!sizes.length) return fail('Add at least one size.');
    if (sizes.some((s) => !s.label)) return fail('Every size needs a label.');
    if (sizes.some((s) => !Number.isFinite(s.price) || s.price <= 0)) return fail('Every size needs a price above E£0.');
    if (!product.light.length) return fail('Pick at least one light level.');
    if (!(product.zoneMin >= 1 && product.zoneMin <= 13 && product.zoneMax >= 1 && product.zoneMax <= 13) || product.zoneMin > product.zoneMax) {
      return fail('Zones must be between 1 and 13, and the coldest zone cannot be warmer than the warmest.');
    }
    if (!product.space.length) product.space = ['medium'];

    const wasEditing = Boolean(state.editing);
    const title = wasEditing ? 'Changes saved — live on the storefront' : product.name + ' added to the store';
    const btn = $('#pf-save');
    btn.disabled = true;
    try {
      if (wasEditing) await api('/api/admin/products/' + encodeURIComponent(state.editing), { method: 'PUT', body: { product } });
      else await api('/api/admin/products', { method: 'POST', body: { product } });
      closeModal();
      toast(title);
      await refreshStore();
    } catch (err) {
      btn.disabled = false;
      fail(err.message);
    }
  }

  async function handleUpload(file) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return toast('Images must be 5 MB or smaller.', 'error');
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = () => reject(new Error('Could not read that file.'));
        r.readAsDataURL(file);
      });
      const res = await api('/api/admin/image', { method: 'POST', body: { filename: file.name, data: dataUrl } });
      const select = $('#pf-image');
      if (select) {
        const opt = new Option(res.path.replace('assets/images/', ''), res.path, true, true);
        select.add(opt);
        select.value = res.path;
      }
      const prev = $('#pf-preview');
      if (prev) prev.src = '/' + res.path;
      const alt = $('#pf-alt');
      if (alt && !alt.value) alt.value = file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ');
      toast('Photo uploaded — save the tree to keep it');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function duplicateTree(id) {
    const p = findProduct(id);
    if (!p) return;
    const copy = Object.assign({}, p, {
      name: p.name + ' (copy)',
      published: false,
      order: state.store.products.reduce((m, x) => Math.max(m, Number(x.order) || 0), 0) + 1,
    });
    delete copy.id;
    try {
      const res = await api('/api/admin/products', { method: 'POST', body: { product: copy } });
      toast('“' + res.product.name + '” created as a hidden draft — edit it, then flip it live');
      await refreshStore();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function deleteTree(id) {
    const p = findProduct(id);
    if (!p) return;
    if (!window.confirm('Delete “' + p.name + '” from the store? This cannot be undone.')) return;
    try {
      await api('/api/admin/products/' + encodeURIComponent(id), { method: 'DELETE' });
      toast(p.name + ' deleted');
      await refreshStore();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  /* ---------- Event delegation ---------- */

  document.addEventListener('click', async (e) => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t) return;

    if (t.closest('[data-modal-close]')) { closeModal(); return; }

    const ed = t.closest('[data-editor]');
    if (ed) {
      const act = ed.dataset.editor;
      if (act === 'add-size') {
        const host = $('#pf-sizes');
        if (host) {
          host.insertAdjacentHTML('beforeend', sizeRowHTML(null));
          const rows = host.querySelectorAll('.size-row');
          const last = rows[rows.length - 1];
          const inp = last && last.querySelector('[data-size="label"]');
          if (inp) inp.focus();
        }
      } else if (act === 'remove-size') {
        const rows = $$('#pf-sizes .size-row');
        if (rows.length <= 1) { toast('Keep at least one size.', 'error'); return; }
        const row = ed.closest('.size-row');
        if (row) row.remove();
      }
      return;
    }

    const nav = t.closest('[data-nav]');
    if (nav) { state.view = nav.dataset.nav; renderApp(); window.scrollTo(0, 0); return; }

    if (t.closest('[data-logout]')) {
      try { await api('/api/admin/logout', { method: 'POST' }); } catch (err) { /* already signed out */ }
      state.store = null;
      state.view = 'overview';
      renderAuth(true);
      return;
    }

    const btn = t.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;

    if (action === 'new-tree') { openTreeEditor(null); return; }
    if (action === 'edit-tree') { openTreeEditor(id); return; }
    if (action === 'dup-tree') { await duplicateTree(id); return; }
    if (action === 'del-tree') { await deleteTree(id); return; }
    if (action === 'goto-trees') { state.view = 'trees'; renderApp(); return; }
    if (action === 'goto-orders') { state.view = 'orders'; renderApp(); return; }
    if (action === 'goto-settings') { state.view = 'settings'; renderApp(); return; }
    if (action === 'clear-orders') {
      if (!window.confirm('Delete all demo orders? This cannot be undone.')) return;
      try {
        await api('/api/admin/orders', { method: 'DELETE' });
        toast('Orders cleared');
        await refreshStore();
      } catch (err) { toast(err.message, 'error'); }
      return;
    }
    if (action === 'clear-subs') {
      if (!window.confirm('Delete the entire subscriber list? This cannot be undone.')) return;
      try {
        await api('/api/admin/subscribers', { method: 'DELETE' });
        toast('Subscriber list cleared');
        await refreshStore();
      } catch (err) { toast(err.message, 'error'); }
    }
  });

  document.addEventListener('change', async (e) => {
    const t = e.target;
    if (!(t instanceof Element)) return;

    if (t.matches('[data-action="toggle-pub"]')) {
      const id = t.dataset.id;
      const p = findProduct(id);
      if (!p) return;
      const next = Object.assign({}, p, { published: t.checked });
      try {
        await api('/api/admin/products/' + encodeURIComponent(id), { method: 'PUT', body: { product: next } });
        p.published = t.checked;
        toast(t.checked ? p.name + ' is live on the storefront' : p.name + ' hidden from the storefront');
        renderApp();
      } catch (err) {
        t.checked = !t.checked;
        toast(err.message, 'error');
      }
    } else if (t.id === 'tree-cat') {
      state.treeCategory = t.value;
      const host = $('#tree-list');
      if (host) host.innerHTML = treeListHTML();
    } else if (t.id === 'pf-image') {
      const prev = $('#pf-preview');
      if (prev && t.value) prev.src = '/' + t.value;
    } else if (t.id === 'pf-upload') {
      handleUpload(t.files && t.files[0]);
    } else if (t.id === 'a-import-file') {
      handleImport(t.files && t.files[0]);
      t.value = '';
    }
  });

  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t instanceof Element && t.id === 'tree-q') {
      state.treeQuery = t.value;
      const host = $('#tree-list');
      if (host) host.innerHTML = treeListHTML();
    }
  });

  document.addEventListener('submit', (e) => {
    const form = e.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (form.id === 'tree-form') { e.preventDefault(); saveTree(form); }
    else if (form.id === 'settings-form') { e.preventDefault(); saveSettings(form); }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('#a-modal').hidden) closeModal();
  });

  boot();
})();
