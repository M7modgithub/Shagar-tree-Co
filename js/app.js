/* Shagar Tree Co. — storefront interactions */
(function () {
  'use strict';

  const DATA = window.SHAGAR_DATA;
  if (!DATA) return;

  /* ------------------------------------------------------------------------
     Helpers
     ------------------------------------------------------------------------ */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  /* Prices are in Egyptian pounds (EGP). English shows "E£1,250.00", Arabic shows "1,250.00 ج.م". */
  const LANG = (window.SHAGAR_I18N && window.SHAGAR_I18N.lang) || 'en';
  const numFmt = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmt = (n) => {
    const v = Number.isFinite(Number(n)) ? Number(n) : 0;
    return LANG === 'ar' ? `${numFmt.format(v)} ج.م` : `E£${numFmt.format(v)}`;
  };
  const r2 = (n) => Math.round(n * 100) / 100;
  const clampQty = (n) => Math.max(1, Math.min(99, Math.round(Number(n) || 1)));

  /* Arabic (js/i18n.js). Static markup is translated by i18n.js itself; these
     helpers cover strings the storefront builds at runtime. */
  const I18N = window.SHAGAR_I18N || null;
  const T = (en) => (I18N ? I18N.t(en) : en);
  const TE = (template, vars) => {
    if (I18N) return I18N.te(template, vars);
    return String(template).replace(/\{(\w+)\}/g, (m, k) => (vars && Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : m));
  };
  /* Cart line details are pre-joined strings ("3 Gal. · 3–4 ft tall"); translate the parts. */
  const detailText = (it) => {
    if (!it || !it.detail) return '';
    if (it.kind === 'bundle') return T(it.detail);
    return String(it.detail).split(' · ').map((part) => T(part)).join(' · ');
  };

  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (str) => String(str == null ? '' : str).replace(/[&<>"']/g, (c) => ESC_MAP[c]);

  const icon = (name, cls) =>
    `<svg class="icon${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;

  const catById = (id) => DATA.categories.find((c) => c.id === id);
  const productById = (id) => DATA.products.find((p) => p.id === id);
  const articleById = (id) => DATA.articles.find((a) => a.id === id);

  let TOTAL_REVIEWS, AVG_RATING, REVIEW_LABEL, reviewLabel, REVIEWS_TOTAL_LABEL;

  /* Editable from the admin dashboard (GET /api/catalog); the values below are the bundled defaults. */
  let FREE_SHIP = 5000;
  let SHIP_FEE = 250;
  let PRIORITY_FEE = 500;
  let PROMO_CODE = 'ROOT15';
  let PROMO_PERCENT = 15;
  let PROMO_MIN_PLANTS = 3;
  let BUNDLE_PLANTS = 12;

  function refreshDerived() {
    TOTAL_REVIEWS = DATA.products.reduce((sum, p) => sum + p.reviews, 0);
    AVG_RATING = TOTAL_REVIEWS ? (DATA.products.reduce((sum, p) => sum + p.rating * p.reviews, 0) / TOTAL_REVIEWS).toFixed(1) : '0.0';
    REVIEW_LABEL = Math.floor(TOTAL_REVIEWS / 100) * 100;
    reviewLabel = REVIEW_LABEL.toLocaleString('en-US') + (REVIEW_LABEL < TOTAL_REVIEWS ? '+' : '');
    REVIEWS_TOTAL_LABEL = TOTAL_REVIEWS.toLocaleString('en-US');
  }
  refreshDerived();

  const KEYS = { cart: 'shagar_cart_v1', wishlist: 'shagar_wishlist_v1', promo: 'shagar_promo_v1' };

  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch (err) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch (err) {
        /* storage unavailable — carry on in memory */
      }
    },
  };

  const EG_GOVERNORATES = [
    'Alexandria', 'Aswan', 'Asyut', 'Beheira', 'Beni Suef', 'Cairo', 'Dakahlia', 'Damietta', 'Faiyum',
    'Gharbia', 'Giza', 'Ismailia', 'Kafr El Sheikh', 'Luxor', 'Matrouh', 'Minya', 'Monufia', 'New Valley',
    'North Sinai', 'Port Said', 'Qalyubia', 'Qena', 'Red Sea', 'Sharqia', 'Sohag', 'South Sinai', 'Suez',
  ];

  const PURPOSE_OPTIONS = [
    'Privacy', 'Shade', 'Color & blooms', 'Edible fruit', 'Pollinator favorite', 'Low water', 'Small spaces', 'Indoor',
  ];

  const SEARCH_TAGS = [
    { label: 'Privacy screens', q: 'privacy' },
    { label: 'Low water', q: 'low water' },
    { label: 'Fruit trees', q: 'fruit' },
    { label: 'Pollinators', q: 'pollinator' },
    { label: 'Houseplants', q: 'houseplant' },
    { label: 'Fall color', q: 'fall' },
    { label: 'Deer resistant', q: 'deer' },
  ];

  /* ------------------------------------------------------------------------
     State
     ------------------------------------------------------------------------ */
  const state = {
    category: 'all',
    search: '',
    light: '',
    zone: '',
    purpose: '',
    deer: false,
    sort: 'featured',
    visible: 9,
    guide: 'All',
    cart: [],
    wishlist: [],
    promo: '',
    user: null,
  };

  function loadCart() {
    const raw = store.get(KEYS.cart, []);
    if (!Array.isArray(raw)) return [];
    const map = new Map();
    raw.forEach((it) => {
      if (!it || !it.qty) return;
      let entry = null;
      if (it.kind === 'bundle') {
        const b = DATA.bundle;
        entry = {
          key: 'bundle::' + b.id, kind: 'bundle', id: b.id, name: b.name,
          detail: b.detail, price: b.price, qty: clampQty(it.qty), image: b.image, alt: b.alt,
        };
      } else {
        const p = productById(it.id);
        if (!p) return;
        const si = Math.max(0, Math.min(p.sizes.length - 1, Number(it.sizeIndex) || 0));
        const s = p.sizes[si];
        entry = {
          key: p.id + '::' + si, kind: 'product', id: p.id, sizeIndex: si, name: p.name,
          detail: s.label + ' · ' + s.detail, price: s.price, qty: clampQty(it.qty), image: p.image, alt: p.alt,
        };
      }
      if (map.has(entry.key)) map.get(entry.key).qty = clampQty(map.get(entry.key).qty + entry.qty);
      else map.set(entry.key, entry);
    });
    return Array.from(map.values());
  }

  function loadWishlist() {
    const raw = store.get(KEYS.wishlist, []);
    if (!Array.isArray(raw)) return [];
    return raw.filter((id) => typeof id === 'string' && productById(id));
  }

  function persistCart() {
    store.set(KEYS.cart, state.cart.map((it) => ({
      key: it.key, kind: it.kind, id: it.id, sizeIndex: it.sizeIndex, qty: it.qty,
    })));
  }

  state.cart = loadCart();
  state.wishlist = loadWishlist();
  state.promo = store.get(KEYS.promo, '') === PROMO_CODE ? PROMO_CODE : '';

  /* ------------------------------------------------------------------------
     Toasts
     ------------------------------------------------------------------------ */
  function toast(message, iconName, variant) {
    const stack = $('#toast-stack');
    if (!stack) return;
    while (stack.children.length >= 3) stack.firstElementChild.remove();
    const el = document.createElement('div');
    el.className = 'toast' + (variant ? ' ' + variant : '');
    el.setAttribute('role', variant === 'toast--error' ? 'alert' : 'status');
    el.innerHTML = `<span class="toast__icon">${icon(iconName || 'check')}</span><span>${esc(message)}</span>`;
    stack.appendChild(el);
    setTimeout(() => {
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), 320);
    }, 3200);
  }

  /* ------------------------------------------------------------------------
     Overlay stack (drawers, modals, search)
     ------------------------------------------------------------------------ */
  const stack = [];

  function focusablesIn(root) {
    return $$('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', root)
      .filter((el) => el.getClientRects().length > 0);
  }

  function openOverlay(id, trigger) {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.classList.contains('is-open')) {
      const i = stack.findIndex((s) => s.id === id);
      if (i > -1 && i !== stack.length - 1) stack.push(stack.splice(i, 1)[0]);
      return;
    }
    stack.push({ id: id, el: el, trigger: trigger || document.activeElement });
    el.classList.add('is-open');
    el.setAttribute('aria-hidden', 'false');
    document.body.classList.add('no-scroll');
    setTimeout(() => {
      if (!el.classList.contains('is-open')) return;
      const target = el.querySelector('[data-autofocus]') || focusablesIn(el)[0];
      if (target) target.focus({ preventScroll: true });
    }, 70);
  }

  function closeOverlay(id) {
    const idx = id ? stack.findIndex((s) => s.id === id) : stack.length - 1;
    if (idx < 0) return;
    const entry = stack.splice(idx, 1)[0];
    entry.el.classList.remove('is-open');
    entry.el.setAttribute('aria-hidden', 'true');
    if (!stack.length) document.body.classList.remove('no-scroll');
    if (entry.trigger && document.contains(entry.trigger)) {
      try { entry.trigger.focus({ preventScroll: true }); } catch (err) { /* noop */ }
    }
  }

  function closeAllOverlays() {
    while (stack.length) {
      const entry = stack.pop();
      entry.el.classList.remove('is-open');
      entry.el.setAttribute('aria-hidden', 'true');
    }
    document.body.classList.remove('no-scroll');
  }

  /* ------------------------------------------------------------------------
     Static ratings fill
     ------------------------------------------------------------------------ */
  function fillRatings() {
    $$('[data-avg-rating]').forEach((el) => { el.textContent = AVG_RATING; });
    $$('[data-review-count]').forEach((el) => { el.textContent = reviewLabel; });
  }

  /* ------------------------------------------------------------------------
     Categories
     ------------------------------------------------------------------------ */
  function renderCategories() {
    const grid = $('#category-grid');
    if (!grid) return;
    grid.innerHTML = DATA.categories.map((c, i) => {
      const count = DATA.products.filter((p) => p.category === c.id).length;
      return `<a class="category-card" href="#shop" data-category-jump="${c.id}" style="--i:${i}">
        <img src="${c.image}" alt="${esc(c.alt)}" loading="lazy" width="600" height="712">
        <span class="category-card__count">${icon(c.icon)} ${count === 1 ? TE('{n} variety', { n: count }) : TE('{n} varieties', { n: count })}</span>
        <span class="category-card__arrow">${icon('arrow-up-right')}</span>
        <div class="category-card__body">
          <h3>${esc(c.name)}</h3>
          <p>${esc(c.tagline)}</p>
        </div>
      </a>`;
    }).join('');

    const footer = $('#footer-shop');
    if (footer) {
      footer.innerHTML = DATA.categories.map((c) =>
        `<li><a href="#shop" data-category-jump="${c.id}">${esc(c.name)}</a></li>`).join('');
    }
  }

  /* ------------------------------------------------------------------------
     Shop: filtering, sorting, rendering
     ------------------------------------------------------------------------ */
  const lightSet = {
    full: ['Full sun'],
    part: ['Part shade', 'Full sun'],
    shade: ['Shade', 'Part shade'],
  };

  function lightIcon(p) {
    if (p.light.includes('Indoor')) return 'home';
    if (p.light.includes('Full sun')) return 'sun';
    if (p.light.includes('Part shade')) return 'cloud-sun';
    return 'shade';
  }

  function productHaystack(p) {
    const cat = catById(p.category);
    return [
      p.name, p.botanical, p.short, p.description, p.purposes.join(' '), p.light.join(' '),
      p.lightLabel, p.zonesShort, p.zonesLabel, p.deer, p.care, p.water, p.growthRate,
      p.matureHeight, p.matureWidth, cat ? cat.name : '', cat ? cat.tagline : '',
      /* Arabic names / summaries so Arabic searches match in Arabic mode (no-ops in English). */
      T(p.name), T(p.short), T(p.badge), cat ? T(cat.name) : '', cat ? T(cat.tagline) : '',
    ].join(' ').toLowerCase();
  }

  function articleHaystack(a) {
    return [
      a.title, a.excerpt, a.category, a.intro, a.takeaway,
      a.sections.map((s) => s.heading + ' ' + s.body.join(' ') + ' ' + (s.list || []).join(' ')).join(' '),
    ].join(' ').toLowerCase();
  }

  const HAYSTACKS = new Map();
  DATA.products.forEach((p) => HAYSTACKS.set('p:' + p.id, productHaystack(p)));
  DATA.articles.forEach((a) => HAYSTACKS.set('a:' + a.id, articleHaystack(a)));

  function hasActiveFilters() {
    return Boolean(state.category !== 'all' || state.search || state.light || state.zone || state.purpose || state.deer);
  }

  function zoneText(z) {
    return z === 'indoor' ? 'Grown indoors' : 'Zone ' + z;
  }

  function filteredProducts() {
    const tokens = state.search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const list = DATA.products.filter((p) => {
      if (state.category !== 'all' && p.category !== state.category) return false;
      if (state.light && !p.light.includes(state.light)) return false;
      if (state.purpose && !p.purposes.includes(state.purpose)) return false;
      if (state.deer && p.deer !== 'Rarely browsed') return false;
      if (state.zone) {
        if (state.zone === 'indoor') {
          if (!p.light.includes('Indoor')) return false;
        } else {
          const z = Number(state.zone);
          if (p.light.includes('Indoor')) return false;
          if (z < p.zoneMin || z > p.zoneMax) return false;
        }
      }
      if (tokens.length) {
        const hay = HAYSTACKS.get('p:' + p.id);
        if (!tokens.every((t) => hay.includes(t))) return false;
      }
      return true;
    });

    const sorters = {
      featured: (a, b) => a.order - b.order,
      'price-asc': (a, b) => a.price - b.price || a.order - b.order,
      'price-desc': (a, b) => b.price - a.price || a.order - b.order,
      rating: (a, b) => b.rating - a.rating || b.reviews - a.reviews,
      name: (a, b) => a.name.localeCompare(b.name),
    };
    return list.sort(sorters[state.sort] || sorters.featured);
  }

  function productCard(p, i) {
    const cat = catById(p.category);
    const wished = state.wishlist.includes(p.id);
    const deerBadge = p.deer === 'Rarely browsed'
      ? `<span class="badge badge--lime">${icon('shield')} Deer resistant</span>` : '';
    return `<article class="product-card" style="--i:${Math.min(i, 8)}">
      <div class="product-card__media">
        <img src="${p.image}" alt="${esc(p.alt)}" loading="lazy" width="600" height="552">
        <div class="product-card__badges">
          ${p.badge ? `<span class="badge badge--${p.tone}">${esc(p.badge)}</span>` : ''}
          ${deerBadge}
        </div>
        <button class="wish-btn${wished ? ' is-active' : ''}" type="button" data-wish-toggle="${p.id}" aria-pressed="${wished}" aria-label="${esc(wished ? TE('Remove {name} from saved trees', { name: T(p.name) }) : TE('Save {name} to saved trees', { name: T(p.name) }))}">${icon('heart')}</button>
        <button class="quick-view-pill" type="button" data-open-product="${p.id}">${icon('search')} Quick view</button>
        <button class="quick-add" type="button" data-quick-add="${p.id}" aria-label="${esc(TE('Quick add {name} to cart', { name: T(p.name) }))}">${icon('plus')}</button>
      </div>
      <div class="product-card__body">
        <div class="product-meta">
          <span class="product-cat">${esc(cat ? cat.name : '')}</span>
          <span class="product-rating">${icon('star')} ${p.rating.toFixed(1)} <span>(${p.reviews})</span></span>
        </div>
        <button class="product-title-btn" type="button" data-open-product="${p.id}">${esc(p.name)}</button>
        <span class="product-botanical">${esc(p.botanical)}</span>
        <p class="product-short">${esc(p.short)}</p>
        <div class="spec-chips">
          <span class="spec-chip">${icon(lightIcon(p))} ${esc(p.lightLabel)}</span>
          <span class="spec-chip">${icon('pin')} ${esc(p.zonesShort)}</span>
          <span class="spec-chip">${icon('ruler')} ${esc(p.matureHeight)}</span>
        </div>
        <div class="product-foot">
          <span class="price"><small>From</small><strong>${fmt(p.price)}</strong></span>
          <button class="product-foot__link" type="button" data-open-product="${p.id}">Details ${icon('arrow-right')}</button>
        </div>
      </div>
    </article>`;
  }

  function renderChips() {
    const wrap = $('#category-chips');
    if (!wrap) return;
    const counts = {};
    DATA.products.forEach((p) => { counts[p.category] = (counts[p.category] || 0) + 1; });
    wrap.innerHTML = `<button class="chip" type="button" data-chip="all" aria-pressed="false">All trees <span class="chip__count">${DATA.products.length}</span></button>` +
      DATA.categories.map((c) =>
        `<button class="chip" type="button" data-chip="${c.id}" aria-pressed="false">${esc(c.name)} <span class="chip__count">${counts[c.id] || 0}</span></button>`).join('');
  }

  function renderActiveFilters() {
    const wrap = $('#active-filters');
    if (!wrap) return;
    const chips = [];
    const add = (key, label) =>
      chips.push(`<button class="active-chip" type="button" data-clear-filter="${key}" aria-label="${esc(TE('Remove filter: {label}', { label: T(label) }))}">${esc(label)} <span class="active-chip__x">${icon('close')}</span></button>`);
    if (state.category !== 'all') {
      const c = catById(state.category);
      if (c) add('category', c.name);
    }
    if (state.search) add('search', TE('Search: “{query}”', { query: state.search.trim() }));
    if (state.light) add('light', state.light === 'Indoor' ? 'Indoor light' : state.light);
    if (state.zone) add('zone', zoneText(state.zone));
    if (state.purpose) add('purpose', state.purpose);
    if (state.deer) add('deer', 'Deer resistant');
    wrap.innerHTML = chips.join('');
    wrap.hidden = chips.length === 0;
  }

  function syncControls() {
    const search = $('#shop-search');
    if (search && search.value !== state.search) search.value = state.search;
    const clear = $('#shop-search-clear');
    if (clear) clear.hidden = !state.search;
    const sort = $('#sort-select');
    if (sort) sort.value = state.sort;
    const light = $('#filter-light');
    if (light) { light.value = state.light; light.classList.toggle('is-active', Boolean(state.light)); }
    const zone = $('#filter-zone');
    if (zone) { zone.value = state.zone; zone.classList.toggle('is-active', Boolean(state.zone)); }
    const purpose = $('#filter-purpose');
    if (purpose) { purpose.value = state.purpose; purpose.classList.toggle('is-active', Boolean(state.purpose)); }
    const deer = $('#deer-toggle');
    if (deer) {
      deer.classList.toggle('is-active', state.deer);
      deer.setAttribute('aria-pressed', String(state.deer));
    }
    const reset = $('#reset-filters');
    if (reset) reset.hidden = !hasActiveFilters();
    $$('#category-chips [data-chip]').forEach((btn) => {
      const on = btn.dataset.chip === state.category;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
  }

  function renderShop() {
    const grid = $('#product-grid');
    if (!grid) return;
    const list = filteredProducts();
    const shown = Math.min(state.visible, list.length);

    grid.innerHTML = list.slice(0, shown).map(productCard).join('');
    grid.hidden = list.length === 0;

    const empty = $('#shop-empty');
    if (empty) empty.hidden = list.length > 0;

    const count = $('#results-count');
    if (count) {
      count.innerHTML = list.length
        ? TE(list.length === 1 ? 'Showing {shown} of {total} tree' : 'Showing {shown} of {total} trees', { shown: `<strong>${shown}</strong>`, total: `<strong>${list.length}</strong>` })
        : T('No trees match');
    }

    const loadBtn = $('#load-more');
    if (loadBtn) {
      const remaining = list.length - shown;
      loadBtn.hidden = remaining <= 0;
      loadBtn.textContent = remaining > 0 ? TE('Show more trees ({n})', { n: remaining }) : T('Show more trees');
      const wrap = loadBtn.closest('.load-more-wrap');
      if (wrap) wrap.hidden = remaining <= 0;
    }

    renderActiveFilters();
    syncControls();
  }

  function resetAllFilters() {
    state.category = 'all';
    state.search = '';
    state.light = '';
    state.zone = '';
    state.purpose = '';
    state.deer = false;
    state.sort = 'featured';
    state.visible = 9;
    renderShop();
  }

  function scrollToShop() {
    const el = document.getElementById('shop');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function applyCategoryJump(id) {
    const c = catById(id);
    if (!c) return;
    state.category = id;
    state.search = '';
    state.light = '';
    state.zone = '';
    state.purpose = '';
    state.deer = false;
    state.sort = 'featured';
    state.visible = 9;
    renderShop();
    scrollToShop();
    toast(TE('Showing {category}', { category: T(c.name) }), c.icon || 'leaf', 'toast--info');
  }

  function applyZoneJump(zone) {
    state.category = 'all';
    state.search = '';
    state.light = '';
    state.purpose = '';
    state.deer = false;
    state.zone = zone;
    state.sort = 'featured';
    state.visible = 9;
    renderShop();
    scrollToShop();
    toast(zone === 'indoor' ? T('Showing plants that thrive indoors') : TE('Showing plants hardy in Zone {zone}', { zone: zone }), 'pin', 'toast--info');
  }

  function applyPurposeJump(purpose) {
    state.category = 'all';
    state.search = '';
    state.light = '';
    state.zone = '';
    state.deer = false;
    state.purpose = purpose;
    state.visible = 9;
    renderShop();
    scrollToShop();
    toast(TE('Showing picks for “{purpose}”', { purpose: T(purpose) }), 'leaf', 'toast--info');
  }

  function clearFilter(key) {
    if (key === 'search') state.search = '';
    else if (key === 'category') state.category = 'all';
    else if (key === 'deer') state.deer = false;
    else if (key in state) state[key] = '';
    state.visible = 9;
    renderShop();
  }

  /* ------------------------------------------------------------------------
     Cart
     ------------------------------------------------------------------------ */
  function cartTotals() {
    const subtotal = r2(state.cart.reduce((s, it) => s + it.price * it.qty, 0));
    const lines = state.cart.reduce((s, it) => s + it.qty, 0);
    const plantCount = state.cart.reduce((s, it) => s + it.qty * (it.kind === 'bundle' ? BUNDLE_PLANTS : 1), 0);
    const eligible = state.promo === PROMO_CODE && plantCount >= PROMO_MIN_PLANTS;
    const discount = eligible ? r2(subtotal * PROMO_PERCENT / 100) : 0;
    const afterDiscount = r2(subtotal - discount);
    const shipping = lines === 0 ? 0 : (afterDiscount >= FREE_SHIP ? 0 : SHIP_FEE);
    const total = r2(afterDiscount + shipping);
    return { subtotal: subtotal, lines: lines, plantCount: plantCount, promoEligible: eligible, discount: discount, afterDiscount: afterDiscount, shipping: shipping, total: total };
  }

  function updateCartCount(animate) {
    const count = state.cart.reduce((s, it) => s + it.qty, 0);
    const el = $('#cart-count');
    if (el) {
      el.textContent = String(count);
      if (animate) {
        el.classList.remove('bump');
        void el.offsetWidth;
        el.classList.add('bump');
      }
    }
    const tc = $('#cart-title-count');
    if (tc) tc.textContent = `(${count})`;
  }

  function cartItemHTML(it) {
    const openId = it.kind === 'bundle' ? 'green-giant' : it.id;
    return `<div class="cart-item">
      <img class="cart-item__img" src="${it.image}" alt="" width="76" height="76">
      <div class="cart-item__info">
        <div class="cart-item__top">
          <button class="cart-item__name" type="button" data-open-product="${openId}">${esc(it.name)}</button>
          <button class="cart-item__remove" type="button" data-cart-remove="${esc(it.key)}" aria-label="${esc(TE('Remove {name} from cart', { name: T(it.name) }))}">${icon('trash')}</button>
        </div>
        <span class="cart-item__meta">${esc(detailText(it))}</span>
        <div class="cart-item__controls">
          <div class="qty">
            <button class="qty__btn" type="button" data-cart-dec="${esc(it.key)}" aria-label="${esc(TE('Decrease quantity of {name}', { name: T(it.name) }))}">${icon('minus')}</button>
            <span class="qty__val">${it.qty}</span>
            <button class="qty__btn" type="button" data-cart-inc="${esc(it.key)}" aria-label="${esc(TE('Increase quantity of {name}', { name: T(it.name) }))}">${icon('plus')}</button>
          </div>
          <span class="cart-item__price">${fmt(it.price * it.qty)}</span>
        </div>
      </div>
    </div>`;
  }

  function promoHTML(t) {
    if (state.promo === PROMO_CODE) {
      const need = PROMO_MIN_PLANTS - t.plantCount;
      const note = t.plantCount < PROMO_MIN_PLANTS
        ? `<p class="promo-note">${esc(TE(need === 1 ? 'Add {n} more plant to unlock {p}% off. Your discount applies automatically.' : 'Add {n} more plants to unlock {p}% off. Your discount applies automatically.', { n: need, p: PROMO_PERCENT }))}</p>`
        : `<p class="promo-note is-good">${esc(TE('{p}% off applied to {n} plants — nice work.', { p: PROMO_PERCENT, n: t.plantCount }))}</p>`;
      return `<div class="promo-applied">
          <span>${icon('check')} <code>${esc(PROMO_CODE)}</code> ${esc(TE('applied — {p}% off {m}+ plants', { p: PROMO_PERCENT, m: PROMO_MIN_PLANTS }))}</span>
          <button type="button" data-promo-remove>${esc(T('Remove'))}</button>
        </div>${note}`;
    }
    return `<form class="promo-form" id="promo-form" novalidate>
        <input id="promo-input" type="text" placeholder="${esc(T('Promo code'))}" aria-label="${esc(T('Promo code'))}" autocomplete="off" spellcheck="false">
        <button class="btn btn--outline" type="submit">${esc(T('Apply'))}</button>
      </form>
      <p class="promo-note" id="promo-note">${esc(TE('Have a code? Try {code} for {p}% off orders of {m}+ plants.', { code: PROMO_CODE, p: PROMO_PERCENT, m: PROMO_MIN_PLANTS })).replace(esc(PROMO_CODE), '<strong>' + esc(PROMO_CODE) + '</strong>')}</p>`;
  }

  function renderCart() {
    const body = $('#cart-body');
    const foot = $('#cart-foot');
    if (!body || !foot) return;
    const t = cartTotals();

    const titleCount = $('#cart-title-count');
    if (titleCount) titleCount.textContent = `(${t.lines})`;

    if (!state.cart.length) {
      body.innerHTML = `<div class="cart-empty">
        <span class="cart-empty__icon">${icon('bag')}</span>
        <h3>Your cart is feeling light</h3>
        <p>Add a tree or two — future shade, privacy, and fresh lemons start here.</p>
        <button class="btn btn--dark" type="button" data-cart-shop>Browse the nursery ${icon('arrow-right', 'icon--arrow')}</button>
      </div>`;
      foot.innerHTML = '';
      return;
    }

    const remaining = Math.max(0, FREE_SHIP - t.afterDiscount);
    const pct = Math.min(100, Math.round((t.afterDiscount / FREE_SHIP) * 100));
    const meter = t.shipping === 0
      ? `<div class="ship-meter is-free"><strong>You’ve unlocked free shipping!</strong> Every plant in this order ships free.<div class="ship-meter__bar"><span style="width:100%"></span></div></div>`
      : `<div class="ship-meter">${TE('You’re {amount} away from free shipping.', { amount: `<strong>${fmt(remaining)}</strong>` })}<div class="ship-meter__bar"><span style="width:${pct}%"></span></div></div>`;

    body.innerHTML = meter + state.cart.map(cartItemHTML).join('') +
      `<div class="promo-box">${promoHTML(t)}</div>`;

    foot.innerHTML = `<div class="cart-summary">
        <div class="summary-row"><span>Subtotal</span><span>${fmt(t.subtotal)}</span></div>
        ${t.discount > 0 ? `<div class="summary-row summary-row--discount"><span>${esc(TE('{code} · {p}% off', { code: PROMO_CODE, p: PROMO_PERCENT }))}</span><span>−${fmt(t.discount)}</span></div>` : ''}
        <div class="summary-row"><span>Shipping</span><span>${t.shipping === 0 ? 'Free' : fmt(t.shipping)}</span></div>
        <div class="summary-row summary-row--total"><span>Total</span><span>${fmt(t.total)}</span></div>
      </div>
      <button class="btn btn--dark btn--lg btn--full" type="button" data-checkout>Checkout securely ${icon('arrow-right', 'icon--arrow')}</button>
      <p class="cart-guarantee">${icon('shield')} Covered by our 1-year Arrive Alive Guarantee</p>`;
  }

  function openCart() {
    renderCart();
    openOverlay('cart-drawer');
  }

  function addProduct(id, sizeIndex, qty, options) {
    const p = productById(id);
    if (!p) return;
    const si = Math.max(0, Math.min(p.sizes.length - 1, Number(sizeIndex) || 0));
    const size = p.sizes[si];
    const q = clampQty(qty);
    const key = p.id + '::' + si;
    const existing = state.cart.find((it) => it.key === key);
    if (existing) existing.qty = clampQty(existing.qty + q);
    else {
      state.cart.push({
        key: key, kind: 'product', id: p.id, sizeIndex: si, name: p.name,
        detail: size.label + ' · ' + size.detail, price: size.price, qty: q, image: p.image, alt: p.alt,
      });
    }
    persistCart();
    updateCartCount(true);
    toast(TE('{name} added to your cart', { name: T(p.name) }), 'check');
    if (!options || options.open !== false) openCart();
  }

  function addBundle() {
    const b = DATA.bundle;
    const key = 'bundle::' + b.id;
    const existing = state.cart.find((it) => it.key === key);
    if (existing) existing.qty = clampQty(existing.qty + 1);
    else {
      state.cart.push({
        key: key, kind: 'bundle', id: b.id, name: b.name, detail: b.detail,
        price: b.price, qty: 1, image: b.image, alt: b.alt,
      });
    }
    persistCart();
    updateCartCount(true);
    toast(T('The Living Fence Bundle added to your cart'), 'check');
    openCart();
  }

  function changeCartQty(key, delta) {
    const item = state.cart.find((it) => it.key === key);
    if (!item) return;
    const next = item.qty + delta;
    if (next <= 0) {
      state.cart = state.cart.filter((it) => it.key !== key);
      toast(TE('{name} removed from your cart', { name: T(item.name) }), 'trash', 'toast--info');
    } else {
      item.qty = clampQty(next);
    }
    persistCart();
    updateCartCount(delta > 0);
    renderCart();
  }

  function removeCartItem(key) {
    const item = state.cart.find((it) => it.key === key);
    state.cart = state.cart.filter((it) => it.key !== key);
    persistCart();
    updateCartCount();
    renderCart();
    if (item) toast(TE('{name} removed from your cart', { name: T(item.name) }), 'trash', 'toast--info');
  }

  function applyPromo(codeRaw) {
    const note = $('#promo-note');
    const code = codeRaw.trim().toUpperCase();
    if (!code) {
      if (note) { note.textContent = T('Enter a promo code first.'); note.className = 'promo-note is-error'; }
      const input = $('#promo-input');
      if (input) input.focus();
      return;
    }
    if (code === PROMO_CODE) {
      state.promo = PROMO_CODE;
      store.set(KEYS.promo, PROMO_CODE);
      renderCart();
      const t = cartTotals();
      if (t.plantCount >= PROMO_MIN_PLANTS) {
        toast(TE('{code} applied — {p}% off your order', { code: PROMO_CODE, p: PROMO_PERCENT }), 'sparkle');
      } else {
        const need = PROMO_MIN_PLANTS - t.plantCount;
        toast(TE(need === 1 ? '{code} saved — add {n} more plant to unlock {p}% off' : '{code} saved — add {n} more plants to unlock {p}% off', { code: PROMO_CODE, n: need, p: PROMO_PERCENT }), 'sparkle', 'toast--info');
      }
      return;
    }
    if (note) {
      note.textContent = TE('“{code}” isn’t a valid code. Try {promo} for {p}% off orders of {m}+ plants.', { code: code, promo: PROMO_CODE, p: PROMO_PERCENT, m: PROMO_MIN_PLANTS });
      note.className = 'promo-note is-error';
    }
    const input = $('#promo-input');
    if (input) { input.focus(); input.select(); }
  }

  function removePromo() {
    state.promo = '';
    store.set(KEYS.promo, '');
    renderCart();
    toast(T('Promo code removed'), 'close', 'toast--info');
  }

  /* ------------------------------------------------------------------------
     Quick view
     ------------------------------------------------------------------------ */
  const qv = { id: null, sizeIndex: 0, qty: 1, trigger: null };

  function renderQuickView() {
    const p = productById(qv.id);
    const root = $('#quick-view-content');
    if (!p || !root) return;
    const cat = catById(p.category);
    const size = p.sizes[qv.sizeIndex] || p.sizes[0];
    const wished = state.wishlist.includes(p.id);
    const specs = [
      ['Mature height', p.matureHeight],
      ['Mature width', p.matureWidth],
      ['Growth rate', p.growthRate],
      ['Light', p.lightLabel],
      ['Hardy zones', p.zonesLabel],
      ['Water', p.water],
      ['Deer', p.deer],
      ['Care', p.care],
    ];

    root.innerHTML = `<div class="qv">
      <div class="qv__media">
        <img src="${p.image}" alt="${esc(p.alt)}" width="800" height="900">
        <div class="qv__media-badges">
          ${p.badge ? `<span class="badge badge--${p.tone}">${esc(p.badge)}</span>` : ''}
          ${p.deer === 'Rarely browsed' ? `<span class="badge badge--lime">${icon('shield')} Deer resistant</span>` : ''}
        </div>
        <span class="qv__media-note">${icon('shield')} 1-year Arrive Alive Guarantee</span>
      </div>
      <div class="qv__body">
        <div class="qv__eyebrow">
          <span class="product-cat">${esc(cat ? cat.name : '')}</span>
          <span class="product-rating">${icon('star')} ${p.rating.toFixed(1)} <span>${esc(TE('({n} reviews)', { n: p.reviews }))}</span></span>
        </div>
        <h2 class="qv__title" id="qv-title">${esc(p.name)}</h2>
        <p class="qv__botanical">${esc(p.botanical)}</p>
        <p class="qv__desc">${esc(p.description)}</p>
        <ul class="qv__highlights">
          ${p.highlights.map((h) => `<li>${icon('check')} <span>${esc(h)}</span></li>`).join('')}
        </ul>
        <div class="spec-grid">
          ${specs.map(([k, v]) => `<div class="spec"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join('')}
        </div>
        <p class="qv__label">Choose a size</p>
        <div class="size-options" role="group" aria-label="Choose a size">
          ${p.sizes.map((s, i) => `<button class="size-opt${i === qv.sizeIndex ? ' is-selected' : ''}" type="button" data-qv-size="${i}" aria-pressed="${i === qv.sizeIndex}">
            <strong>${esc(s.label)}</strong><small>${esc(s.detail)}</small><b>${fmt(s.price)}</b>
          </button>`).join('')}
        </div>
        <div class="qv__buy">
          <div class="qty qty--lg">
            <button class="qty__btn" type="button" data-qv-minus aria-label="Decrease quantity">${icon('minus')}</button>
            <span class="qty__val" id="qv-qty">${qv.qty}</span>
            <button class="qty__btn" type="button" data-qv-plus aria-label="Increase quantity">${icon('plus')}</button>
          </div>
          <button class="btn btn--dark btn--lg" type="button" data-qv-add>${icon('bag')} ${esc(T('Add to cart'))} · <span id="qv-price">${fmt(size.price)}</span></button>
          <button class="qv__wish${wished ? ' is-active' : ''}" type="button" data-qv-wish aria-pressed="${wished}">${icon('heart')} ${wished ? 'Saved' : 'Save'}</button>
        </div>
        <div class="qv__trust">
          <span>${icon('truck')} Ships in 1–3 business days</span>
          <span>${icon('leaf')} Nursery-grown, hand-inspected</span>
          <span>${icon('shield')} 1-year guarantee</span>
        </div>
      </div>
    </div>`;
  }

  function updateQuickView() {
    const root = $('#quick-view-content');
    if (!root || !root.querySelector('.qv')) return;
    const p = productById(qv.id);
    if (!p) return;
    const size = p.sizes[qv.sizeIndex] || p.sizes[0];
    $$('[data-qv-size]', root).forEach((btn) => {
      const on = Number(btn.dataset.qvSize) === qv.sizeIndex;
      btn.classList.toggle('is-selected', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    const qtyEl = $('#qv-qty');
    if (qtyEl) qtyEl.textContent = String(qv.qty);
    const priceEl = $('#qv-price');
    if (priceEl) priceEl.textContent = fmt(size.price);
    const wishBtn = $('[data-qv-wish]', root);
    if (wishBtn) {
      const wished = state.wishlist.includes(p.id);
      wishBtn.classList.toggle('is-active', wished);
      wishBtn.setAttribute('aria-pressed', String(wished));
      wishBtn.innerHTML = `${icon('heart')} ${wished ? 'Saved' : 'Save'}`;
    }
  }

  function openQuickView(id) {
    const p = productById(id);
    if (!p) return;
    qv.id = id;
    qv.sizeIndex = 0;
    qv.qty = 1;
    renderQuickView();
    openOverlay('quick-view');
    const dlg = $('#quick-view .modal__dialog');
    if (dlg) dlg.scrollTop = 0;
  }

  /* ------------------------------------------------------------------------
     Wishlist
     ------------------------------------------------------------------------ */
  function updateWishUI() {
    $$('[data-wish-toggle]').forEach((btn) => {
      const id = btn.dataset.wishToggle;
      const on = state.wishlist.includes(id);
      const p = productById(id);
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
      if (p) btn.setAttribute('aria-label', on ? TE('Remove {name} from saved trees', { name: T(p.name) }) : TE('Save {name} to saved trees', { name: T(p.name) }));
    });
    const count = $('#wishlist-count');
    if (count) {
      count.textContent = String(state.wishlist.length);
      count.hidden = state.wishlist.length === 0;
    }
    if (qv.id) updateQuickView();
  }

  function toggleWishlist(id) {
    const p = productById(id);
    if (!p) return;
    const idx = state.wishlist.indexOf(id);
    if (idx > -1) {
      state.wishlist.splice(idx, 1);
      toast(TE('{name} removed from saved trees', { name: T(p.name) }), 'heart', 'toast--info');
    } else {
      state.wishlist.push(id);
      toast(TE('{name} saved for later', { name: T(p.name) }), 'heart');
    }
    store.set(KEYS.wishlist, state.wishlist);
    updateWishUI();
    const modal = $('#wishlist-modal');
    if (modal && modal.classList.contains('is-open')) renderWishlist();
  }

  function renderWishlist() {
    const root = $('#wishlist-content');
    if (!root) return;
    if (!state.wishlist.length) {
      root.innerHTML = `<div class="wish-wrap">
        <div class="wish-empty">
          <span class="cart-empty__icon">${icon('heart')}</span>
          <h2 id="wishlist-title">Nothing saved yet</h2>
          <p>Tap the heart on any tree to keep it here while you make up your mind.</p>
          <button class="btn btn--dark" type="button" data-wish-shop>Browse the nursery ${icon('arrow-right', 'icon--arrow')}</button>
        </div>
      </div>`;
      return;
    }
    const items = state.wishlist.map((id) => {
      const p = productById(id);
      if (!p) return '';
      return `<div class="wish-item">
        <img src="${p.image}" alt="" width="72" height="72">
        <div class="wish-item__info">
          <strong>${esc(p.name)}</strong>
          <small>${esc(p.botanical)}</small>
          <span class="wish-item__price">${esc(TE('From {price}', { price: fmt(p.price) }))}</span>
        </div>
        <div class="wish-item__actions">
          <button class="btn btn--dark btn--sm" type="button" data-wish-add="${p.id}">Add to cart</button>
          <button class="wish-item__remove" type="button" data-wish-toggle="${p.id}">Remove</button>
        </div>
      </div>`;
    }).join('');
    root.innerHTML = `<div class="wish-wrap">
      <div class="wish-head">
        <span class="eyebrow">Saved for later</span>
        <h2 id="wishlist-title">Your wishlist</h2>
        <p>${esc(state.wishlist.length === 1 ? TE('{n} saved tree — ready when you are.', { n: state.wishlist.length }) : TE('{n} saved trees — ready when you are.', { n: state.wishlist.length }))}</p>
      </div>
      <div class="wish-list">${items}</div>
    </div>`;
  }

  function openWishlist() {
    renderWishlist();
    openOverlay('wishlist-modal');
  }

  /* ------------------------------------------------------------------------
     Search overlay
     ------------------------------------------------------------------------ */
  function openSearch() {
    const input = $('#site-search');
    if (input) input.value = '';
    renderSearch('');
    openOverlay('search-overlay');
    if (input) setTimeout(() => input.focus(), 90);
  }

  function renderSearch(queryRaw) {
    const body = $('#search-body');
    const clearBtn = $('#search-clear');
    if (!body) return;
    const query = String(queryRaw || '').trim();
    if (clearBtn) clearBtn.hidden = query.length === 0;

    if (!query) {
      body.innerHTML = `<p class="search-hint">Popular right now</p>
        <div class="search-tags">
          ${SEARCH_TAGS.map((t) => `<button class="search-tag" type="button" data-search-tag="${esc(t.q)}">${icon('sparkle')} ${esc(t.label)}</button>`).join('')}
        </div>
        <p class="search-hint">Or jump straight to a need</p>
        <div class="search-tags">
          ${['Privacy', 'Shade', 'Color & blooms', 'Small spaces', 'Edible fruit', 'Low water'].map((p) =>
            `<button class="search-tag" type="button" data-search-purpose="${esc(p)}">${icon('leaf')} ${esc(p)}</button>`).join('')}
        </div>`;
      return;
    }

    const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = (hay) => tokens.every((t) => hay.includes(t));
    const nameScore = (name) => {
      const n = name.toLowerCase();
      if (tokens.every((t) => n.includes(t))) return 2;
      return tokens.some((t) => n.includes(t)) ? 1 : 0;
    };
    const products = DATA.products
      .filter((p) => hits(HAYSTACKS.get('p:' + p.id)))
      .sort((a, b) => nameScore(b.name + ' ' + b.botanical) - nameScore(a.name + ' ' + a.botanical) || a.order - b.order)
      .slice(0, 5);
    const articles = DATA.articles
      .filter((a) => hits(HAYSTACKS.get('a:' + a.id)))
      .sort((a, b) => nameScore(b.title) - nameScore(a.title))
      .slice(0, 3);

    if (!products.length && !articles.length) {
      body.innerHTML = `<div class="search-empty">
        <strong>${esc(TE('No matches for “{query}”', { query: query }))}</strong>
        Try “privacy”, “lemon”, “lavender”, “hydrangea”, “shade”, or “indoor”.
      </div>`;
      return;
    }

    let html = '';
    if (products.length) {
      html += `<p class="search-section-title">Trees &amp; plants <span>${esc(TE('{n} found', { n: products.length }))}</span></p>
        <div class="search-results">
          ${products.map((p) => {
            const cat = catById(p.category);
            return `<button class="search-result" type="button" data-search-product="${p.id}">
              <img class="search-result__img" src="${p.image}" alt="" width="52" height="52" loading="lazy">
              <span class="search-result__copy"><strong>${esc(p.name)}</strong><small>${esc(cat ? cat.name : '')} · ${esc(p.lightLabel)} · ${esc(p.zonesShort)}</small></span>
              <span class="search-result__meta"><strong>${fmt(p.price)}</strong><small>${icon('star')} ${p.rating.toFixed(1)}</small></span>
            </button>`;
          }).join('')}
        </div>`;
    }
    if (articles.length) {
      html += `<p class="search-section-title">Field notes <span>${esc(TE('{n} found', { n: articles.length }))}</span></p>
        <div class="search-results">
          ${articles.map((a) => `<button class="search-result" type="button" data-search-article="${a.id}">
            <img class="search-result__img search-result__img--article" src="${a.image}" alt="" width="52" height="52" loading="lazy">
            <span class="search-result__copy"><strong>${esc(a.title)}</strong><small>${esc(a.category)} · ${esc(a.readTime)}</small></span>
            <span class="search-result__meta"><small>Read guide ${icon('arrow-right')}</small></span>
          </button>`).join('')}
        </div>`;
    }
    body.innerHTML = html;
  }

  /* ------------------------------------------------------------------------
     Field notes (articles)
     ------------------------------------------------------------------------ */
  const GUIDE_TABS = ['All', 'Choosing', 'Planting & Care', 'Design', 'Seasonal'];

  function renderGuideTabs() {
    const wrap = $('#guide-tabs');
    if (!wrap) return;
    wrap.innerHTML = GUIDE_TABS.map((t) =>
      `<button class="tab${state.guide === t ? ' is-active' : ''}" type="button" data-guide-tab="${esc(t)}" aria-pressed="${state.guide === t}">${esc(t)}</button>`).join('');
  }

  function articleCard(a, featured, i) {
    return `<button class="article-card${featured ? ' article-card--featured' : ''}" type="button" data-article="${a.id}" style="--i:${i}">
      <div class="article-card__media">
        <img src="${a.image}" alt="${esc(a.imageAlt)}" loading="lazy" width="900" height="560">
      </div>
      <div class="article-card__body">
        <span class="article-card__tag">${esc(a.category)}</span>
        <h3 class="article-card__title">${esc(a.title)}</h3>
        <p class="article-card__excerpt">${esc(a.excerpt)}</p>
        <div class="article-card__meta">
          <span>${esc(a.readTime)}</span><span class="dot"></span><span>By the Shagar growers</span>
          <span class="article-card__read">Read guide ${icon('arrow-right')}</span>
        </div>
      </div>
    </button>`;
  }

  function renderGuide() {
    const grid = $('#guide-grid');
    if (!grid) return;
    const list = DATA.articles.filter((a) => state.guide === 'All' || a.category === state.guide);
    grid.innerHTML = list.map((a, i) => articleCard(a, i === 0, i)).join('');
    grid.dataset.count = String(list.length);
  }

  function openArticle(id) {
    const a = articleById(id);
    const root = $('#article-content');
    if (!a || !root) return;
    const related = (a.related || []).map(productById).filter(Boolean);
    root.innerHTML = `<article>
      <div class="article-hero">
        <img src="${a.image}" alt="${esc(a.imageAlt)}" width="1200" height="560">
        <span class="article-hero__tag">${esc(a.category)} · ${esc(a.readTime)}</span>
      </div>
      <div class="article-body">
        <div class="article-meta">
          <span>${esc(a.category)}</span><span class="dot"></span><span>${esc(a.readTime)}</span><span class="dot"></span><span>By the Shagar growing team</span>
        </div>
        <h2 class="article-title" id="article-title">${esc(a.title)}</h2>
        <p class="article-intro">${esc(a.intro)}</p>
        ${a.sections.map((s) => `<section class="article-section">
          <h3>${esc(s.heading)}</h3>
          ${s.body.map((p) => `<p>${esc(p)}</p>`).join('')}
          ${s.list && s.list.length ? `<ul>${s.list.map((li) => `<li>${esc(li)}</li>`).join('')}</ul>` : ''}
        </section>`).join('')}
        ${a.takeaway ? `<div class="article-takeaway">
          <span class="article-takeaway__icon">${icon('sprout')}</span>
          <div><strong>The takeaway</strong><p>${esc(a.takeaway)}</p></div>
        </div>` : ''}
        ${related.length ? `<div class="article-related">
          <p class="article-related__title">Shop the trees in this guide</p>
          <div class="article-related__grid">
            ${related.map((p) => `<button class="related-card" type="button" data-related-product="${p.id}">
              <img src="${p.image}" alt="" loading="lazy" width="200" height="125">
              <span class="related-card__body"><strong>${esc(p.name)}</strong><span>${esc(TE('From {price}', { price: fmt(p.price) }))}</span></span>
            </button>`).join('')}
          </div>
        </div>` : ''}
      </div>
    </article>`;
    openOverlay('article-modal');
    const dlg = $('#article-modal .modal__dialog');
    if (dlg) dlg.scrollTop = 0;
  }

  /* ------------------------------------------------------------------------
     Plant matchmaker quiz
     ------------------------------------------------------------------------ */
  const QUIZ = [
    {
      key: 'light',
      title: 'How much sun does the spot get?',
      sub: 'A rough guess is fine — most plants forgive a little.',
      options: [
        { value: 'full', icon: 'sun', label: 'Full sun', desc: '6+ hours of direct sun' },
        { value: 'part', icon: 'cloud-sun', label: 'Part shade', desc: '3–6 hours or dappled light' },
        { value: 'shade', icon: 'shade', label: 'Mostly shade', desc: 'Less than 3 hours of sun' },
        { value: 'indoor', icon: 'home', label: 'It’s indoors', desc: 'A bright window or sunny room' },
      ],
    },
    {
      key: 'space',
      title: 'How much room do you have?',
      sub: 'Think about the plant at its full-grown size.',
      options: [
        { value: 'small', icon: 'flower', label: 'A small spot', desc: 'Patio, balcony, or tight border' },
        { value: 'medium', icon: 'ruler', label: 'A medium bed', desc: 'Room for a 10–20 ft tree' },
        { value: 'large', icon: 'tree', label: 'A big yard', desc: 'Space for a 30+ ft shade tree' },
        { value: 'any', icon: 'sparkle', label: 'Flexible', desc: 'Show me the best options' },
      ],
    },
    {
      key: 'job',
      title: 'What should this plant do for you?',
      sub: 'Pick the job that matters most.',
      options: [
        { value: 'privacy', icon: 'shield', label: 'Create privacy', desc: 'A living screen or hedge' },
        { value: 'shade', icon: 'shade', label: 'Give shade & fall color', desc: 'A canopy tree for the yard' },
        { value: 'color', icon: 'flower', label: 'Bring color & blooms', desc: 'Flowers, foliage, or foliage color' },
        { value: 'fruit', icon: 'fruit', label: 'Grow something edible', desc: 'Homegrown fruit and citrus' },
        { value: 'pollinator', icon: 'sprout', label: 'Feed pollinators', desc: 'Bees, butterflies, and hummingbirds' },
        { value: 'easy', icon: 'check', label: 'Keep it low-effort', desc: 'Tough, drought-tolerant, simple' },
      ],
    },
    {
      key: 'zone',
      title: 'Where will it grow?',
      sub: 'Growing zones are based on your coldest winter. Not sure? Pick the closest.',
      options: [
        { value: 'zone-low', icon: 'shield', label: 'Cold winters', desc: 'Zones 3–4 · Northern plains & mountains' },
        { value: 'zone-mid', icon: 'leaf', label: 'Cool to mild', desc: 'Zones 5–6 · Northeast & Midwest' },
        { value: 'zone-warm', icon: 'sun', label: 'Mild winters', desc: 'Zones 7–8 · Mid-Atlantic & Pacific NW' },
        { value: 'zone-hot', icon: 'flower', label: 'Warm to frost-free', desc: 'Zones 9–11 · South & coasts' },
        { value: 'zone-indoor', icon: 'home', label: 'Indoors year-round', desc: 'Houseplants and tropical pots' },
      ],
    },
  ];

  const quiz = { step: 0, answers: {}, done: false, locked: false, results: [] };
  const MATCH_RANKS = ['Best match', 'Great fit', 'Also worth a look'];

  function matchQuiz() {
    const a = quiz.answers;
    const indoor = a.light === 'indoor' || a.zone === 'zone-indoor';
    const jobMap = { privacy: 'Privacy', shade: 'Shade', color: 'Color & blooms', fruit: 'Edible fruit', pollinator: 'Pollinator favorite', easy: 'Low water' };
    const jobReasons = { privacy: 'Dense, fast-growing privacy', shade: 'Shade + seasonal color', color: 'Standout color & blooms', fruit: 'Homegrown fruit for you', pollinator: 'A pollinator magnet', easy: 'Low-water, easy care' };
    const zoneRange = { 'zone-low': [3, 4], 'zone-mid': [5, 6], 'zone-warm': [7, 8], 'zone-hot': [9, 11] };
    const out = [];

    DATA.products.forEach((p) => {
      const isIndoor = p.light.includes('Indoor');
      if (indoor ? !isIndoor : isIndoor) return;

      let score = 0;
      const matched = [];
      if (indoor) score += 14;

      if (!indoor) {
        const lights = lightSet[a.light] || [];
        if (p.light.some((l) => lights.includes(l))) {
          score += 6;
          const primary = a.light === 'full' ? 'Full sun' : a.light === 'part' ? 'Part shade' : 'Shade';
          if (p.light.includes(primary)) score += 2;
        }
        const zr = zoneRange[a.zone];
        if (zr && p.zoneMin <= zr[1] && p.zoneMax >= zr[0]) score += 5;
      }

      if (a.space && a.space !== 'any') {
        if (p.space.includes(a.space)) score += 4;
        else if (a.space === 'small' && p.space.includes('medium')) score += 1;
        else if (a.space === 'small' && p.space.includes('large')) score -= 1;
        else if (a.space === 'large' && p.space.includes('medium')) score += 1;
      }

      const job = jobMap[a.job];
      if (job && p.purposes.includes(job)) {
        score += 6;
        matched.push(jobReasons[a.job]);
      }
      if (a.space === 'small' && p.purposes.includes('Small spaces')) score += 1;

      score += p.rating * 0.4 + (30 - p.order) * 0.02;

      const lightPart = indoor ? T('made for indoor light') : (LANG === 'ar' ? T(p.lightLabel) : p.lightLabel.toLowerCase());
      let reason = matched.length
        ? `${T(matched[0])} · ${lightPart}`
        : (LANG === 'ar' ? lightPart : `${lightPart.charAt(0).toUpperCase()}${lightPart.slice(1)}`);
      if (a.space && a.space !== 'any' && p.space.includes(a.space)) {
        reason += ' · ' + TE('fits a {space} space', { space: T(a.space) });
      }
      out.push({ p: p, score: score, reason: reason });
    });

    out.sort((x, y) => y.score - x.score);
    return out.slice(0, 3);
  }

  function quizResultsHTML() {
    const results = quiz.results.length ? quiz.results : matchQuiz();
    if (!results.length) {
      return `<div class="quiz-result"><div class="quiz-result__head"><div><h3 tabindex="-1">Let’s try that again</h3><p>We couldn’t find a match for that combination. Restart and pick a different spot.</p></div></div><button class="btn btn--dark" type="button" data-quiz-restart>Start over ${icon('arrow-right')}</button></div>`;
    }
    return `<div class="quiz-result">
      <div class="quiz-result__head">
        <div>
          <span class="eyebrow">Your matches</span>
          <h3 tabindex="-1">Three trees that fit your spot.</h3>
          <p>Matched on your light, space, zone, and what you need the plant to do.</p>
        </div>
      </div>
      <div class="match-list">
        ${results.map((r, i) => `<button class="match-card${i === 0 ? ' match-card--top' : ''}" type="button" data-match-view="${r.p.id}">
          <img class="match-card__img" src="${r.p.image}" alt="" width="70" height="70" loading="lazy">
          <span class="match-card__body">
            <span class="match-card__rank">${MATCH_RANKS[i]}</span>
            <strong>${esc(r.p.name)}</strong>
            <span class="match-card__reason">${esc(r.reason)}</span>
          </span>
          <span class="match-card__price"><strong>${fmt(r.p.price)}</strong><span>View ${icon('arrow-right')}</span></span>
        </button>`).join('')}
      </div>
      <div class="quiz-result__foot">
        <button class="text-link" type="button" data-quiz-restart>${icon('arrow-left')} Start over</button>
        <a class="text-link" href="#shop" data-quiz-shop>${esc(TE('Browse all {n} trees', { n: DATA.products.length }))} ${icon('arrow-right')}</a>
      </div>
    </div>`;
  }

  function renderQuiz() {
    const panel = $('#quiz-panel');
    if (!panel) return;
    quiz.locked = false;

    if (quiz.done) {
      panel.innerHTML = quizResultsHTML();
      const heading = panel.querySelector('[tabindex="-1"]');
      if (heading) heading.focus({ preventScroll: true });
      return;
    }

    const q = QUIZ[quiz.step];
    const selected = quiz.answers[q.key];
    const pct = Math.round((quiz.step / QUIZ.length) * 100);
    panel.innerHTML = `<div class="quiz-step">
      <div class="quiz-top">
        <span class="quiz-count">${esc(TE('Question {a} of {b}', { a: quiz.step + 1, b: QUIZ.length }))}</span>
        <div class="quiz-progress" role="progressbar" aria-label="Matchmaker progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}">
          <div class="quiz-progress__bar" style="width:${pct}%"></div>
        </div>
      </div>
      <h3 class="quiz-question" tabindex="-1">${esc(q.title)}</h3>
      <p class="quiz-sub">${esc(q.sub)}</p>
      <div class="quiz-options">
        ${q.options.map((o) => `<button class="quiz-option${selected === o.value ? ' is-selected' : ''}" type="button" data-quiz-option="${o.value}" data-quiz-key="${q.key}" aria-pressed="${selected === o.value}">
          <span class="quiz-option__icon">${icon(o.icon)}</span>
          <span class="quiz-option__copy"><strong>${esc(o.label)}</strong><small>${esc(o.desc)}</small></span>
        </button>`).join('')}
      </div>
      <div class="quiz-nav">
        <button class="quiz-back" type="button" data-quiz-back${quiz.step === 0 ? ' disabled' : ''}>${icon('arrow-left')} Back</button>
        <span class="quiz-count" style="letter-spacing:.02em;text-transform:none;color:var(--muted);font-weight:650">${quiz.step === QUIZ.length - 1 ? 'Last one — results next' : 'Pick the closest option'}</span>
      </div>
    </div>`;
  }

  function chooseQuizOption(key, value) {
    if (quiz.locked || quiz.step >= QUIZ.length) return;
    const q = QUIZ[quiz.step];
    if (q.key !== key) return;
    quiz.locked = true;
    quiz.answers[key] = value;
    $$('#quiz-panel .quiz-option').forEach((btn) => {
      const on = btn.dataset.quizOption === value;
      btn.classList.toggle('is-selected', on);
      btn.setAttribute('aria-pressed', String(on));
    });

    if (quiz.step < QUIZ.length - 1) {
      quiz.step += 1;
      setTimeout(() => {
        quiz.locked = false;
        renderQuiz();
        const heading = $('#quiz-panel .quiz-question');
        if (heading) heading.focus({ preventScroll: true });
      }, 230);
    } else {
      setTimeout(() => {
        quiz.results = matchQuiz();
        quiz.done = true;
        renderQuiz();
      }, 280);
    }
  }

  function quizBack() {
    if (quiz.locked || quiz.step === 0) return;
    quiz.step -= 1;
    renderQuiz();
    const heading = $('#quiz-panel .quiz-question');
    if (heading) heading.focus({ preventScroll: true });
  }

  function quizRestart() {
    quiz.step = 0;
    quiz.answers = {};
    quiz.done = false;
    quiz.locked = false;
    quiz.results = [];
    renderQuiz();
    const heading = $('#quiz-panel .quiz-question');
    if (heading) heading.focus({ preventScroll: true });
  }

  /* ------------------------------------------------------------------------
     Seasonal care checklist
     ------------------------------------------------------------------------ */
  const SEASON_ICONS = { spring: 'sprout', summer: 'sun', fall: 'leaf', winter: 'sparkle' };
  const seasonState = {
    active: 'spring',
    checks: { spring: new Set(), summer: new Set(), fall: new Set(), winter: new Set() },
    celebrated: {},
  };

  function renderSeasonTabs() {
    const wrap = $('#season-tabs');
    if (!wrap) return;
    wrap.innerHTML = Object.keys(DATA.seasons).map((key) => {
      const s = DATA.seasons[key];
      const on = seasonState.active === key;
      return `<button class="season-tab${on ? ' is-active' : ''}" type="button" data-season="${key}" aria-pressed="${on}">
        <span class="season-tab__icon">${icon(SEASON_ICONS[key] || 'leaf')}</span>
        <span class="season-tab__copy"><strong>${esc(s.label)}</strong><small>${esc(s.months)}</small></span>
      </button>`;
    }).join('');
  }

  function renderSeasonPanel() {
    const panel = $('#season-panel');
    if (!panel) return;
    const key = seasonState.active;
    const s = DATA.seasons[key];
    if (!s) return;
    const done = seasonState.checks[key];
    const count = s.tasks.filter((_, i) => done.has(i)).length;
    const allDone = count === s.tasks.length;

    panel.innerHTML = `<div class="season-card">
      <div class="season-card__head">
        <span class="season-months">${icon(SEASON_ICONS[key] || 'leaf')} ${esc(T(s.label))} · ${esc(T(s.months))}</span>
        <h3 class="season-card__title">${esc(s.title)}</h3>
        <p class="season-summary">${esc(s.summary)}</p>
      </div>
      <div class="season-progress"><span>${TE('{done} of {total} tasks done', { done: `<strong>${count}</strong>`, total: s.tasks.length })}</span><span>${allDone ? T('Season ready!') : esc(TE('{n} to go', { n: s.tasks.length - count }))}</span></div>
      <div class="season-tasks">
        ${s.tasks.map((t, i) => `<button class="season-task${done.has(i) ? ' is-done' : ''}" type="button" data-season-task="${i}" aria-pressed="${done.has(i)}">
          <span class="season-task__check">${icon('check')}</span><span>${esc(t)}</span>
        </button>`).join('')}
      </div>
      <div class="season-tip">${icon('sprout')}<p><strong>Grower’s tip:</strong> ${esc(s.tip)}</p></div>
    </div>`;
  }

  function toggleSeasonTask(index) {
    const key = seasonState.active;
    const s = DATA.seasons[key];
    if (!s || !s.tasks[index]) return;
    const set = seasonState.checks[key];
    if (set.has(index)) set.delete(index);
    else set.add(index);
    renderSeasonPanel();
    const again = $(`#season-panel [data-season-task="${index}"]`);
    if (again) again.focus({ preventScroll: true });
    if (set.size === s.tasks.length && !seasonState.celebrated[key]) {
      seasonState.celebrated[key] = true;
      toast(TE('{season} checklist complete — your garden thanks you', { season: T(s.label) }), 'sprout');
    }
    if (set.size < s.tasks.length) seasonState.celebrated[key] = false;
  }

  /* ------------------------------------------------------------------------
     Testimonials & FAQ
     ------------------------------------------------------------------------ */
  function renderTestimonials() {
    const grid = $('#testimonials-grid');
    if (!grid) return;
    grid.innerHTML = DATA.testimonials.map((t, i) => `<figure class="testimonial" style="--i:${i}">
      <div class="testimonial__top">
        <span class="stars" role="img" aria-label="Rated 5 out of 5">${icon('star')}${icon('star')}${icon('star')}${icon('star')}${icon('star')}</span>
        <span class="testimonial__quote-mark" aria-hidden="true">”</span>
      </div>
      <blockquote class="testimonial__quote">“${esc(t.quote)}”</blockquote>
      <figcaption class="testimonial__foot">
        <span class="avatar avatar--${esc(t.color)}">${esc(t.initials)}</span>
        <span class="testimonial__who"><strong>${esc(t.name)}</strong><span>${esc(t.meta)}</span></span>
        <span class="testimonial__product">${icon('leaf')} ${esc(t.product)}</span>
      </figcaption>
    </figure>`).join('');
  }

  function renderFaqs() {
    const list = $('#faq-list');
    if (!list) return;
    list.innerHTML = DATA.faqs.map((f) => {
      const open = Boolean(f.open);
      return `<div class="faq-item${open ? ' is-open' : ''}" data-faq="${f.id}">
        <h3><button class="faq-q" type="button" data-faq-toggle="${f.id}" aria-expanded="${open}" aria-controls="faq-a-${f.id}">
          <span>${esc(f.q)}</span><span class="faq-icon">${icon('plus')}</span>
        </button></h3>
        <div class="faq-a" id="faq-a-${f.id}" role="region"><div class="faq-a__inner"><p>${esc(f.a)}</p></div></div>
      </div>`;
    }).join('');
  }

  function toggleFaq(id, forceOpen) {
    const items = $$('#faq-list .faq-item');
    const target = items.find((el) => el.dataset.faq === id);
    if (!target) return;
    const willOpen = forceOpen === true ? true : !target.classList.contains('is-open');
    items.forEach((item) => {
      const open = item === target && willOpen;
      item.classList.toggle('is-open', open);
      const btn = $('[data-faq-toggle]', item);
      if (btn) btn.setAttribute('aria-expanded', String(open));
    });
  }

  function openFaq(id) {
    if (!DATA.faqs.some((f) => f.id === id)) return;
    toggleFaq(id, true);
    const section = document.getElementById('faq');
    if (section) section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const btn = document.querySelector(`[data-faq-toggle="${id}"]`);
    if (btn) setTimeout(() => btn.focus({ preventScroll: true }), 500);
  }

  /* ------------------------------------------------------------------------
     Newsletter
     ------------------------------------------------------------------------ */
  function handleNewsletterSubmit(form) {
    const input = $('#newsletter-email');
    if (!input) return;
    if (typeof form.reportValidity === 'function' && !form.reportValidity()) {
      input.focus();
      return;
    }
    const email = input.value.trim();
    const action = $('#newsletter-action');
    if (!action) return;
    postToApi('/api/newsletter', { email: email });
    action.innerHTML = `<div class="newsletter-success" role="status">
      <span class="newsletter-success__icon">${icon('check')}</span>
      <div>
        <strong>You’re on the list!</strong>
        <p>Welcome aboard — your first growing notes will land at <b>${esc(email)}</b> next month. (Demo: no email was actually sent.)</p>
      </div>
    </div>`;
    toast(T('You’re subscribed to the growing notes'), 'mail');
  }

  /* ------------------------------------------------------------------------
     Demo checkout
     ------------------------------------------------------------------------ */
  const checkout = {
    priority: false, done: false, orderId: null, email: '', customer: '',
    total: 0, items: 0, plants: 0, eta: '',
  };

  function checkoutTotals(priority) {
    const t = cartTotals();
    const fee = priority ? PRIORITY_FEE : 0;
    return {
      subtotal: t.subtotal, discount: t.discount, lines: t.lines, plantCount: t.plantCount,
      shipping: t.shipping, priorityFee: fee, shippingFinal: r2(t.shipping + fee), totalFinal: r2(t.total + fee),
    };
  }

  function checkoutSummaryHTML() {
    const t = checkoutTotals(checkout.priority);
    return `<p class="checkout-summary__title">Order summary</p>
      <div class="checkout-items">
        ${state.cart.map((it) => `<div class="checkout-item">
          <img src="${it.image}" alt="" width="46" height="46">
          <span class="checkout-item__copy"><strong>${esc(it.name)}</strong><small>${esc(detailText(it))} · ${esc(T('Qty'))} ${it.qty}</small></span>
          <span class="checkout-item__price">${fmt(it.price * it.qty)}</span>
        </div>`).join('')}
      </div>
      <div class="cart-summary">
        <div class="summary-row"><span>Subtotal</span><span>${fmt(t.subtotal)}</span></div>
        ${t.discount > 0 ? `<div class="summary-row summary-row--discount"><span>${esc(TE('{code} · {p}% off', { code: PROMO_CODE, p: PROMO_PERCENT }))}</span><span>−${fmt(t.discount)}</span></div>` : ''}
        <div class="summary-row"><span>Shipping</span><span>${t.shipping === 0 ? 'Free' : fmt(t.shipping)}</span></div>
        ${t.priorityFee > 0 ? `<div class="summary-row"><span>Priority delivery</span><span>${fmt(t.priorityFee)}</span></div>` : ''}
        <div class="summary-row summary-row--total"><span>Total</span><span>${fmt(t.totalFinal)}</span></div>
      </div>
      <p class="checkout-demo-note">${icon('leaf')} <span>${esc(TE(t.plantCount === 1 ? '{n} plant in this order, each hand-inspected before it ships.' : '{n} plants in this order, each hand-inspected before it ships.', { n: t.plantCount }))}</span></p>`;
  }

  function updateCheckoutSummary() {
    const summary = $('#checkout-summary');
    if (summary) summary.innerHTML = checkoutSummaryHTML();
    const btnTotal = $('#co-submit-total');
    if (btnTotal) btnTotal.textContent = fmt(checkoutTotals(checkout.priority).totalFinal);
  }

  function checkoutSuccessHTML() {
    const first = checkout.customer ? checkout.customer.split(' ')[0] : '';
    const itemsText = checkout.items === 1 ? TE('{n} item', { n: checkout.items }) : TE('{n} items', { n: checkout.items });
    const plantsText = checkout.plants === 1 ? TE('{n} plant', { n: checkout.plants }) : TE('{n} plants', { n: checkout.plants });
    return `<div class="checkout-wrap">
      <div class="checkout-success">
        <span class="checkout-success__icon">${icon('check')}</span>
        <h2 id="checkout-title">Your trees are <em>on their way.</em></h2>
        <p>${esc(first ? TE('Thanks, {name}!', { name: first }) : T('Thanks!'))} ${TE(checkout.plants === 1 ? 'A confirmation was sent to {email}. Your {n} plant will be hand-inspected and shipped within 1–3 business days.' : 'A confirmation was sent to {email}. Your {n} plants will be hand-inspected and shipped within 1–3 business days.', { email: '<strong>' + esc(checkout.email) + '</strong>', n: checkout.plants })}</p>
        <div class="order-receipt">
          <div class="order-receipt__row"><span>Order number</span><strong>${esc(checkout.orderId || '')}</strong></div>
          <div class="order-receipt__row"><span>Delivery</span><strong>${esc(T(checkout.priority ? 'Priority' : 'Standard'))} · ${esc(T(checkout.eta))}</strong></div>
          <div class="order-receipt__row"><span>Items</span><strong>${esc(itemsText + ' · ' + plantsText)}</strong></div>
          <div class="order-receipt__row order-receipt__row--total"><span>Total (demo)</span><strong>${fmt(checkout.total)}</strong></div>
        </div>
        <div class="checkout-success__actions">
          <button class="btn btn--dark btn--lg" type="button" data-checkout-done>Keep exploring ${icon('arrow-right', 'icon--arrow')}</button>
          <button class="btn btn--outline btn--lg" type="button" data-open-faq="guarantee">How the guarantee works</button>
        </div>
        <p class="checkout-success__demo">This was a demo order — no payment was collected and nothing will ship. ${icon('leaf')}</p>
      </div>
    </div>`;
  }

  function renderCheckout() {
    const root = $('#checkout-content');
    if (!root) return;
    if (checkout.done) {
      root.innerHTML = checkoutSuccessHTML();
      return;
    }
    const t = checkoutTotals(checkout.priority);
    root.innerHTML = `<div class="checkout-wrap">
      <div class="checkout-head">
        <span class="eyebrow">Secure checkout</span>
        <h2 id="checkout-title">Almost <em>rooted.</em></h2>
        <p>Enter your delivery details below. This is a demo storefront — no payment is collected and no order ships.</p>
      </div>
      <div class="checkout-grid">
        <form class="checkout-form" id="checkout-form" novalidate>
          <div>
            <p class="form-section-title">1 · Contact</p>
            <div class="form-grid">
              <div class="field field--full">
                <label for="co-email">Email address</label>
                <input id="co-email" name="email" type="email" autocomplete="email" placeholder="you@example.com" required>
              </div>
            </div>
          </div>
          <div>
            <p class="form-section-title">2 · Shipping address</p>
            <div class="form-grid">
              <div class="field"><label for="co-first">First name</label><input id="co-first" name="firstName" autocomplete="given-name" placeholder="Maya" required></div>
              <div class="field"><label for="co-last">Last name</label><input id="co-last" name="lastName" autocomplete="family-name" placeholder="Rivera" required></div>
              <div class="field field--full"><label for="co-street">Street address</label><input id="co-street" name="street" autocomplete="address-line1" placeholder="12 Nile St, Maadi" required></div>
              <div class="field"><label for="co-city">City</label><input id="co-city" name="city" autocomplete="address-level2" placeholder="Cairo" required></div>
              <div class="field">
                <label for="co-state">Governorate</label>
                <span class="select-wrap" style="display:block">
                  <select id="co-state" name="state" autocomplete="address-level1" required style="width:100%">
                    <option value="" selected>Select governorate</option>
                    ${EG_GOVERNORATES.map((g) => `<option value="${g}">${g}</option>`).join('')}
                  </select>
                  ${icon('chevron-down')}
                </span>
              </div>
              <div class="field field--full"><label for="co-phone">Phone <span style="font-weight:500;color:var(--muted)">(optional)</span></label><input id="co-phone" name="phone" type="tel" autocomplete="tel" placeholder="+20 100 123 4567"></div>
            </div>
          </div>
          <div>
            <p class="form-section-title">3 · Delivery</p>
            <div class="delivery-options">
              <label class="delivery-opt">
                <input type="radio" name="delivery" value="standard" checked>
                <span class="delivery-opt__copy"><strong>Standard delivery</strong><small>Arrives in 3–6 business days · hand-inspected</small></span>
                <span class="delivery-opt__price">${t.shipping === 0 ? 'Free' : fmt(t.shipping)}</span>
              </label>
              <label class="delivery-opt">
                <input type="radio" name="delivery" value="priority">
                <span class="delivery-opt__copy"><strong>Priority delivery</strong><small>Arrives in 1–2 business days</small></span>
                <span class="delivery-opt__price">+${fmt(PRIORITY_FEE)}</span>
              </label>
            </div>
          </div>
          <p class="checkout-demo-note">${icon('shield')} <span>No card details are requested and no payment is taken. A real order would be covered by our 1-year Arrive Alive Guarantee.</span></p>
          <button class="btn btn--dark btn--lg btn--full" type="submit">Place demo order · <span id="co-submit-total">${fmt(t.totalFinal)}</span> ${icon('arrow-right', 'icon--arrow')}</button>
        </form>
        <aside class="checkout-summary" id="checkout-summary" aria-label="Order summary">${checkoutSummaryHTML()}</aside>
      </div>
    </div>`;
    if (state.user) {
      const u = state.user;
      const fill = (id, val) => { const el = $('#' + id, root); if (el && !el.value && val) el.value = val; };
      fill('co-email', u.email);
      fill('co-first', u.firstName);
      fill('co-last', u.lastName);
    }
  }

  function openCheckout() {
    if (!state.cart.length) return;
    checkout.priority = false;
    checkout.done = false;
    checkout.orderId = null;
    checkout.email = '';
    checkout.customer = '';
    closeOverlay('cart-drawer');
    renderCheckout();
    openOverlay('checkout-modal');
    const dlg = $('#checkout-modal .modal__dialog');
    if (dlg) dlg.scrollTop = 0;
  }

  function handleCheckoutSubmit(form) {
    if (!state.cart.length) return;
    if (typeof form.reportValidity === 'function' && !form.reportValidity()) {
      const firstInvalid = form.querySelector(':invalid');
      if (firstInvalid) firstInvalid.focus();
      return;
    }
    const fd = new FormData(form);
    const t = checkoutTotals(fd.get('delivery') === 'priority');
    checkout.priority = fd.get('delivery') === 'priority';
    checkout.email = String(fd.get('email') || '').trim();
    checkout.customer = `${fd.get('firstName') || ''} ${fd.get('lastName') || ''}`.trim();
    checkout.orderId = 'SHG-' + Math.random().toString(36).slice(2, 7).toUpperCase() + '-' + Math.floor(100 + Math.random() * 900);
    checkout.total = t.totalFinal;
    checkout.items = t.lines;
    checkout.plants = t.plantCount;
    checkout.eta = checkout.priority ? '1–2 business days' : '3–6 business days';
    checkout.done = true;

    postToApi('/api/orders', {
      orderId: checkout.orderId,
      delivery: checkout.priority ? 'priority' : 'standard',
      promo: state.promo,
      items: state.cart.map((it) => (it.kind === 'bundle' ? { kind: 'bundle', qty: it.qty } : { kind: 'product', id: it.id, sizeIndex: it.sizeIndex, qty: it.qty })),
      customer: {
        email: checkout.email,
        firstName: String(fd.get('firstName') || '').trim(),
        lastName: String(fd.get('lastName') || '').trim(),
        street: String(fd.get('street') || '').trim(),
        city: String(fd.get('city') || '').trim(),
        state: String(fd.get('state') || '').trim(),
        phone: String(fd.get('phone') || '').trim(),
      },
    });

    state.cart = [];
    state.promo = '';
    store.set(KEYS.promo, '');
    persistCart();
    updateCartCount();
    renderCart();
    renderCheckout();
    const dlg = $('#checkout-modal .modal__dialog');
    if (dlg) dlg.scrollTop = 0;
    toast(T('Order placed — your confirmation is on its way'), 'check');
  }

  /* ------------------------------------------------------------------------
     Promo copy
     ------------------------------------------------------------------------ */
  async function copyPromo(code) {
    let ok = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(code);
        ok = true;
      }
    } catch (err) { ok = false; }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = code;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-200px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        ta.remove();
      } catch (err) { ok = false; }
    }
    const pitch = TE('{p}% off orders of {m}+ plants', { p: PROMO_PERCENT, m: PROMO_MIN_PLANTS });
    toast(ok ? TE('Code {code} copied — {pitch}', { code: code, pitch: pitch }) : TE('Use code {code} at checkout for {pitch}', { code: code, pitch: pitch }), ok ? 'check' : 'sparkle', ok ? '' : 'toast--info');
  }

  /* ------------------------------------------------------------------------
     Customer accounts (optional — guest checkout always works)
     ------------------------------------------------------------------------ */
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const AUTH = { mode: 'login', busy: false, error: '', draft: null };

  /* Calls the account API. Non-GET requests carry the JSON content type and
     the X-Requested-With header the server requires as a CSRF guard. */
  async function accountApi(url, opts) {
    const options = opts || {};
    const method = String(options.method || 'GET').toUpperCase();
    const headers = {};
    if (method !== 'GET' && method !== 'HEAD') {
      headers['Content-Type'] = 'application/json';
      headers['X-Requested-With'] = 'shagar-account';
    }
    try {
      const res = await fetch(url, {
        method: method,
        headers: headers,
        credentials: 'same-origin',
        cache: 'no-store',
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      });
      let data = null;
      try { data = await res.json(); } catch (err) { data = null; }
      return { ok: res.ok, status: res.status, data: data || {} };
    } catch (err) {
      return { ok: false, status: 0, data: {} };
    }
  }

  async function loadAccount() {
    if (!/^https?:$/.test(location.protocol)) return;
    const res = await accountApi('/api/auth/me');
    if (res.status === 0) return;
    state.user = res.ok && res.data && res.data.user ? res.data.user : null;
    updateAccountUI();
  }

  function updateAccountUI() {
    const u = state.user;
    const label = $('#account-btn-label');
    if (label) label.textContent = u ? T('My account') : T('Sign in');
    const btn = $('.account-btn');
    if (btn) {
      btn.classList.toggle('is-signed-in', Boolean(u));
      btn.setAttribute('aria-label', u ? T('My account') : T('Sign in to view your account'));
    }
  }

  function renderAuthModal() {
    const root = $('#auth-content');
    if (!root) return;
    const signup = AUTH.mode === 'signup';
    const d = AUTH.draft || {};
    root.innerHTML = `<div class="auth-wrap">
      <div class="auth-head">
        <span class="eyebrow">${esc(signup ? T('Create account') : T('Sign in'))}</span>
        <h2 id="auth-title">${esc(signup ? T('Create your account') : T('Welcome back'))}</h2>
        <p>${esc(signup ? T('Create an account to track your orders and check out faster. It’s optional — guest checkout always works.') : T('Sign in to your Shagar account to see your orders and check out faster.'))}</p>
      </div>
      ${AUTH.error ? `<p class="auth-alert" role="alert">${esc(AUTH.error)}</p>` : ''}
      <form class="auth-form" id="auth-form" data-mode="${signup ? 'signup' : 'login'}" novalidate>
        ${signup ? `<div class="form-grid">
          <div class="field"><label for="auth-first">${esc(T('First name'))}</label><input id="auth-first" name="firstName" autocomplete="given-name" maxlength="60" required value="${esc(d.firstName || '')}"></div>
          <div class="field"><label for="auth-last">${esc(T('Last name'))}</label><input id="auth-last" name="lastName" autocomplete="family-name" maxlength="60" required value="${esc(d.lastName || '')}"></div>
        </div>` : ''}
        <div class="field">
          <label for="auth-email">${esc(T('Email'))}</label>
          <input id="auth-email" name="email" type="email" autocomplete="email" maxlength="254" required value="${esc(d.email || '')}" placeholder="you@example.com">
        </div>
        <div class="field">
          <label for="auth-password">${esc(T('Password'))}</label>
          <input id="auth-password" name="password" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" minlength="8" maxlength="200" required${signup ? ` placeholder="${esc(T('At least 8 characters'))}"` : ''}>
        </div>
        <button class="btn btn--dark btn--lg btn--full" type="submit" id="auth-submit">${esc(signup ? T('Create account') : T('Sign in'))} ${icon('arrow-right', 'icon--arrow')}</button>
      </form>
      <p class="auth-alt">
        <button type="button" class="auth-link" data-auth-switch="${signup ? 'login' : 'signup'}">${esc(signup ? T('Already have an account? Sign in') : T('New here? Create an account'))}</button>
      </p>
    </div>`;
  }

  function openAuth(mode) {
    AUTH.mode = mode === 'signup' ? 'signup' : 'login';
    AUTH.error = '';
    AUTH.draft = null;
    AUTH.busy = false;
    renderAuthModal();
    const closeBtn = $('#auth-modal .modal__close');
    if (closeBtn) closeBtn.setAttribute('aria-label', T('Close sign in'));
    openOverlay('auth-modal');
    const dlg = $('#auth-modal .modal__dialog');
    if (dlg) dlg.scrollTop = 0;
    const firstInput = $('#auth-form input');
    if (firstInput) setTimeout(() => firstInput.focus(), 120);
  }

  async function handleAuthSubmit(form) {
    if (AUTH.busy) return;
    const signup = form.dataset.mode === 'signup';
    const fd = new FormData(form);
    const email = String(fd.get('email') || '').trim();
    const password = String(fd.get('password') || '');
    const firstName = String(fd.get('firstName') || '').trim();
    const lastName = String(fd.get('lastName') || '').trim();
    let err = '';
    if (signup && (!firstName || !lastName)) err = T('Please enter your first and last name.');
    else if (!EMAIL_RE.test(email)) err = T('Enter a valid email address.');
    else if (!password) err = T('Enter your password.');
    else if (signup && password.length < 8) err = T('Use at least 8 characters.');
    if (err) {
      AUTH.error = err;
      AUTH.draft = { email: email, firstName: firstName, lastName: lastName };
      renderAuthModal();
      return;
    }

    AUTH.busy = true;
    AUTH.error = '';
    AUTH.draft = { email: email, firstName: firstName, lastName: lastName };
    const btn = $('#auth-submit');
    if (btn) btn.disabled = true;
    const res = await accountApi(signup ? '/api/auth/signup' : '/api/auth/login', {
      method: 'POST',
      body: signup ? { firstName: firstName, lastName: lastName, email: email, password: password } : { email: email, password: password },
    });
    AUTH.busy = false;
    if (!res.ok || !res.data || !res.data.user) {
      AUTH.error = res.status === 0
        ? T('Could not reach the server. Please try again.')
        : T(res.data && res.data.error ? res.data.error : 'Could not reach the server. Please try again.');
      renderAuthModal();
      return;
    }
    state.user = res.data.user;
    AUTH.error = '';
    AUTH.draft = null;
    closeOverlay('auth-modal');
    updateAccountUI();
    toast(signup ? TE('Welcome, {name}! Your account is ready.', { name: state.user.firstName }) : TE('Welcome back, {name}!', { name: state.user.firstName }), 'user');
    /* Signed in while the checkout form is open: fill their details in. */
    if ($('#checkout-form')) renderCheckout();
  }

  function accountOrderHTML(o) {
    const when = new Date(o.ts || Date.now());
    const dateText = isNaN(when.getTime())
      ? ''
      : when.toLocaleDateString(LANG === 'ar' ? 'ar-EG' : 'en-US', { year: 'numeric', month: 'short', day: 'numeric' });
    const items = Array.isArray(o.items) ? o.items : [];
    const plants = Number(o.plantCount) || 0;
    return `<article class="account-order">
      <header class="account-order__head">
        <strong class="account-order__id">${esc(o.id || '')}</strong>
        <span class="account-order__date">${esc(dateText)}</span>
      </header>
      <ul class="account-order__items">
        ${items.map((it) => `<li><span>${esc(T(it.name))} <small>${esc(detailText(it))}</small></span><span>×${esc(String(it.qty))}</span></li>`).join('')}
      </ul>
      <footer class="account-order__foot">
        <span>${esc(T(o.delivery === 'priority' ? 'Priority delivery' : 'Standard delivery'))} · ${esc(plants === 1 ? TE('{n} plant', { n: plants }) : TE('{n} plants', { n: plants }))}</span>
        <strong>${fmt(o.total)}</strong>
      </footer>
    </article>`;
  }

  function renderAccountModal() {
    const root = $('#account-content');
    if (!root || !state.user) return;
    const u = state.user;
    const since = new Date(u.createdAt || Date.now());
    const sinceText = isNaN(since.getTime())
      ? ''
      : since.toLocaleDateString(LANG === 'ar' ? 'ar-EG' : 'en-US', { year: 'numeric', month: 'short', day: 'numeric' });
    root.innerHTML = `<div class="account-wrap">
      <div class="account-head">
        <span class="eyebrow">${esc(T('My account'))}</span>
        <h2 id="account-title">${esc(TE('Hi, {name}', { name: u.firstName }))}</h2>
        <p>${esc(u.email)}</p>
      </div>
      <dl class="account-facts">
        <div><dt>${esc(T('Name'))}</dt><dd>${esc((u.firstName || '') + ' ' + (u.lastName || ''))}</dd></div>
        <div><dt>${esc(T('Email'))}</dt><dd>${esc(u.email)}</dd></div>
        <div><dt>${esc(T('Member since'))}</dt><dd>${esc(sinceText)}</dd></div>
      </dl>
      <h3 class="account-orders__title">${esc(T('Your orders'))}</h3>
      <div class="account-orders" id="account-orders"><p class="account-empty">${esc(T('Loading orders…'))}</p></div>
      <div class="account-foot">
        <button class="btn btn--outline" type="button" data-account-logout>${esc(T('Sign out'))}</button>
      </div>
    </div>`;
  }

  async function loadAccountOrders() {
    if (!state.user) return;
    const res = await accountApi('/api/account/orders');
    if (!state.user) return;
    const box = $('#account-orders');
    if (!box) return;
    if (res.status === 401) {
      state.user = null;
      updateAccountUI();
      closeOverlay('account-modal');
      openAuth('login');
      return;
    }
    if (!res.ok) {
      box.innerHTML = `<p class="account-empty">${esc(T('Could not load your orders.'))}</p>`;
      return;
    }
    const orders = Array.isArray(res.data.orders) ? res.data.orders : [];
    box.innerHTML = orders.length
      ? orders.map(accountOrderHTML).join('')
      : `<p class="account-empty">${esc(T('No orders yet — they will appear here after you check out while signed in.'))}</p>`;
  }

  function openAccount() {
    if (!state.user) {
      openAuth('login');
      return;
    }
    renderAccountModal();
    const closeBtn = $('#account-modal .modal__close');
    if (closeBtn) closeBtn.setAttribute('aria-label', T('Close account'));
    openOverlay('account-modal');
    const dlg = $('#account-modal .modal__dialog');
    if (dlg) dlg.scrollTop = 0;
    loadAccountOrders();
  }

  async function handleAccountLogout() {
    await accountApi('/api/auth/logout', { method: 'POST', body: {} });
    state.user = null;
    updateAccountUI();
    closeOverlay('account-modal');
    toast(T('You have been signed out.'), 'check', 'toast--info');
  }

  /* ------------------------------------------------------------------------
     Event wiring
     ------------------------------------------------------------------------ */
  function bindEvents() {
    /* Global click delegation */
    document.addEventListener('click', (e) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;

      const closer = target.closest('[data-close]');
      if (closer) {
        const root = closer.closest('.overlay, .modal');
        if (root && root.classList.contains('is-open')) closeOverlay(root.id);
        return;
      }

      const hit = (attr) => target.closest('[' + attr + ']');

      let el;
      if ((el = hit('data-open-menu'))) { openOverlay('mobile-nav'); return; }
      if ((el = hit('data-open-cart'))) { openCart(); return; }
      if ((el = hit('data-open-wishlist'))) { openWishlist(); return; }
      if ((el = hit('data-open-search'))) { openSearch(); return; }
      if ((el = hit('data-open-account'))) { openAccount(); return; }
      if ((el = hit('data-auth-switch'))) { openAuth(el.dataset.authSwitch); return; }
      if ((el = hit('data-account-logout'))) { handleAccountLogout(); return; }
      if ((el = hit('data-copy-promo'))) { copyPromo(el.dataset.copyPromo); return; }

      if ((el = hit('data-category-jump'))) {
        e.preventDefault();
        applyCategoryJump(el.dataset.categoryJump);
        return;
      }
      if ((el = hit('data-add-bundle'))) { addBundle(); return; }
      if ((el = hit('data-clear-all'))) { resetAllFilters(); return; }

      if ((el = hit('data-chip'))) {
        state.category = el.dataset.chip;
        state.visible = 9;
        renderShop();
        return;
      }
      if ((el = hit('data-clear-filter'))) { clearFilter(el.dataset.clearFilter); return; }

      if ((el = hit('data-wish-toggle'))) { toggleWishlist(el.dataset.wishToggle); return; }
      if ((el = hit('data-wish-add'))) {
        closeOverlay('wishlist-modal');
        addProduct(el.dataset.wishAdd, 0, 1);
        return;
      }
      if ((el = hit('data-wish-shop'))) {
        closeOverlay('wishlist-modal');
        scrollToShop();
        return;
      }

      if ((el = hit('data-cart-inc'))) { changeCartQty(el.dataset.cartInc, 1); return; }
      if ((el = hit('data-cart-dec'))) { changeCartQty(el.dataset.cartDec, -1); return; }
      if ((el = hit('data-cart-remove'))) { removeCartItem(el.dataset.cartRemove); return; }
      if ((el = hit('data-cart-shop'))) {
        closeOverlay('cart-drawer');
        scrollToShop();
        return;
      }
      if ((el = hit('data-promo-remove'))) { removePromo(); return; }
      if ((el = hit('data-checkout'))) { openCheckout(); return; }
      if ((el = hit('data-checkout-done'))) {
        closeOverlay('checkout-modal');
        scrollToShop();
        return;
      }

      if ((el = hit('data-quick-add'))) { addProduct(el.dataset.quickAdd, 0, 1); return; }
      if ((el = hit('data-open-product'))) { openQuickView(el.dataset.openProduct); return; }

      if ((el = hit('data-qv-size'))) {
        qv.sizeIndex = Number(el.dataset.qvSize) || 0;
        updateQuickView();
        return;
      }
      if ((el = hit('data-qv-minus'))) {
        qv.qty = Math.max(1, qv.qty - 1);
        updateQuickView();
        return;
      }
      if ((el = hit('data-qv-plus'))) {
        qv.qty = Math.min(99, qv.qty + 1);
        updateQuickView();
        return;
      }
      if ((el = hit('data-qv-add'))) {
        const cur = { id: qv.id, sizeIndex: qv.sizeIndex, qty: qv.qty };
        closeOverlay('quick-view');
        addProduct(cur.id, cur.sizeIndex, cur.qty);
        return;
      }
      if ((el = hit('data-qv-wish'))) { toggleWishlist(qv.id); return; }

      if ((el = hit('data-article'))) { openArticle(el.dataset.article); return; }
      if ((el = hit('data-related-product'))) {
        closeOverlay('article-modal');
        openQuickView(el.dataset.relatedProduct);
        return;
      }

      if ((el = hit('data-guide-tab'))) {
        state.guide = el.dataset.guideTab;
        renderGuideTabs();
        renderGuide();
        return;
      }

      if ((el = hit('data-season'))) {
        if (DATA.seasons[el.dataset.season]) {
          seasonState.active = el.dataset.season;
          renderSeasonTabs();
          renderSeasonPanel();
        }
        return;
      }
      if ((el = hit('data-season-task'))) {
        toggleSeasonTask(Number(el.dataset.seasonTask));
        return;
      }

      if ((el = hit('data-quiz-option'))) {
        chooseQuizOption(el.dataset.quizKey, el.dataset.quizOption);
        return;
      }
      if ((el = hit('data-quiz-back'))) { quizBack(); return; }
      if ((el = hit('data-quiz-restart'))) { quizRestart(); return; }
      if ((el = hit('data-match-view'))) { openQuickView(el.dataset.matchView); return; }

      if ((el = hit('data-faq-toggle'))) { toggleFaq(el.dataset.faqToggle); return; }
      if ((el = hit('data-open-faq'))) {
        closeAllOverlays();
        openFaq(el.dataset.openFaq);
        return;
      }

      if ((el = hit('data-search-tag'))) {
        const input = $('#site-search');
        if (input) {
          input.value = el.dataset.searchTag;
          input.focus();
        }
        renderSearch(el.dataset.searchTag);
        return;
      }
      if ((el = hit('data-search-purpose'))) {
        closeOverlay('search-overlay');
        applyPurposeJump(el.dataset.searchPurpose);
        return;
      }
      if ((el = hit('data-search-product'))) {
        closeOverlay('search-overlay');
        openQuickView(el.dataset.searchProduct);
        return;
      }
      if ((el = hit('data-search-article'))) {
        closeOverlay('search-overlay');
        openArticle(el.dataset.searchArticle);
        return;
      }
    });

    /* Global submit delegation */
    document.addEventListener('submit', (e) => {
      const form = e.target instanceof Element ? e.target : null;
      if (!form) return;

      if (form.id === 'promo-form') {
        e.preventDefault();
        const input = $('#promo-input');
        applyPromo(input ? input.value : '');
        return;
      }
      if (form.id === 'checkout-form') {
        e.preventDefault();
        handleCheckoutSubmit(form);
        return;
      }
      if (form.id === 'newsletter-form') {
        e.preventDefault();
        handleNewsletterSubmit(form);
        return;
      }
      if (form.id === 'auth-form') {
        e.preventDefault();
        handleAuthSubmit(form);
        return;
      }
    });

    /* Hero zone finder */
    const heroForm = $('#hero-zone-form');
    if (heroForm) {
      heroForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const select = $('#hero-zone');
        if (select) applyZoneJump(select.value);
      });
    }

    /* Shop controls */
    const shopSearch = $('#shop-search');
    if (shopSearch) {
      shopSearch.addEventListener('input', () => {
        state.search = shopSearch.value;
        state.visible = 9;
        renderShop();
      });
    }
    const shopSearchClear = $('#shop-search-clear');
    if (shopSearchClear) {
      shopSearchClear.addEventListener('click', () => {
        state.search = '';
        state.visible = 9;
        renderShop();
        if (shopSearch) shopSearch.focus();
      });
    }
    const sortSelect = $('#sort-select');
    if (sortSelect) {
      sortSelect.addEventListener('change', () => {
        state.sort = sortSelect.value;
        renderShop();
      });
    }
    const filterLight = $('#filter-light');
    if (filterLight) {
      filterLight.addEventListener('change', () => {
        state.light = filterLight.value;
        state.visible = 9;
        renderShop();
      });
    }
    const filterZone = $('#filter-zone');
    if (filterZone) {
      filterZone.addEventListener('change', () => {
        state.zone = filterZone.value;
        state.visible = 9;
        renderShop();
      });
    }
    const filterPurpose = $('#filter-purpose');
    if (filterPurpose) {
      filterPurpose.addEventListener('change', () => {
        state.purpose = filterPurpose.value;
        state.visible = 9;
        renderShop();
      });
    }
    const deerToggle = $('#deer-toggle');
    if (deerToggle) {
      deerToggle.addEventListener('click', () => {
        state.deer = !state.deer;
        state.visible = 9;
        renderShop();
      });
    }
    const resetFilters = $('#reset-filters');
    if (resetFilters) resetFilters.addEventListener('click', resetAllFilters);

    const loadMore = $('#load-more');
    if (loadMore) {
      loadMore.addEventListener('click', () => {
        state.visible += 6;
        renderShop();
        const firstNew = $$('#product-grid .product-card')[state.visible - 6];
        if (firstNew) {
          const btn = $('.product-title-btn', firstNew);
          if (btn) btn.focus({ preventScroll: true });
          firstNew.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
    }

    /* Search overlay input */
    const siteSearch = $('#site-search');
    if (siteSearch) siteSearch.addEventListener('input', () => renderSearch(siteSearch.value));
    const searchClear = $('#search-clear');
    if (searchClear) {
      searchClear.addEventListener('click', () => {
        if (siteSearch) {
          siteSearch.value = '';
          siteSearch.focus();
        }
        renderSearch('');
      });
    }

    /* Checkout delivery change */
    document.addEventListener('change', (e) => {
      const input = e.target;
      if (input instanceof HTMLInputElement && input.name === 'delivery' && input.closest('#checkout-form')) {
        checkout.priority = input.value === 'priority';
        updateCheckoutSummary();
      }
    });

    /* Keyboard: Esc closes top overlay, Tab is trapped, "/" opens search */
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (stack.length) {
          e.preventDefault();
          closeOverlay();
        }
        return;
      }
      if (e.key === '/' && !stack.length && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const t = e.target;
        const typing = t instanceof Element && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
        if (!typing) {
          e.preventDefault();
          openSearch();
        }
        return;
      }
      if (e.key === 'Tab' && stack.length) {
        const top = stack[stack.length - 1].el;
        const list = focusablesIn(top);
        if (!list.length) return;
        const first = list[0];
        const last = list[list.length - 1];
        const active = document.activeElement;
        if (!top.contains(active)) {
          e.preventDefault();
          first.focus();
        } else if (e.shiftKey && active === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });

    /* Header shadow on scroll */
    const header = $('#site-header');
    const onScroll = () => {
      if (header) header.classList.toggle('is-scrolled', window.scrollY > 24);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    /* Reveal on scroll */
    const revealEls = $$('.reveal');
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      revealEls.forEach((el) => el.classList.add('is-visible'));
    } else {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      }, { threshold: 0.08, rootMargin: '0px 0px -5% 0px' });
      revealEls.forEach((el) => io.observe(el));
    }
  }

  /* ------------------------------------------------------------------------
     Live catalog (admin dashboard)
     ------------------------------------------------------------------------ */
  function postToApi(url, payload) {
    if (!/^https?:$/.test(location.protocol)) return;
    try {
      fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).catch(() => {});
    } catch (err) { /* offline — nothing to record */ }
  }

  function applySettings(s) {
    if (!s || typeof s !== 'object') return;
    if (typeof s.promoCode === 'string' && s.promoCode) PROMO_CODE = s.promoCode;
    if (Number.isFinite(s.promoPercent)) PROMO_PERCENT = s.promoPercent;
    if (Number.isFinite(s.promoMinPlants)) PROMO_MIN_PLANTS = s.promoMinPlants;
    if (Number.isFinite(s.freeShip)) FREE_SHIP = s.freeShip;
    if (Number.isFinite(s.shipFee)) SHIP_FEE = s.shipFee;
    if (Number.isFinite(s.priorityFee)) PRIORITY_FEE = s.priorityFee;
    if (Number.isFinite(s.bundlePlants)) BUNDLE_PLANTS = s.bundlePlants;
    if (s.bundle && typeof s.bundle === 'object') {
      if (s.bundle.name) DATA.bundle.name = s.bundle.name;
      if (typeof s.bundle.detail === 'string') DATA.bundle.detail = s.bundle.detail;
      if (Number.isFinite(s.bundle.price)) DATA.bundle.price = s.bundle.price;
      if (Number.isFinite(s.bundle.compareAt)) DATA.bundle.compareAt = s.bundle.compareAt;
    }
  }

  function syncStaticCopy() {
    $$('[data-copy-promo]').forEach((btn) => {
      btn.dataset.copyPromo = PROMO_CODE;
      btn.textContent = PROMO_CODE;
      btn.setAttribute('aria-label', TE('Copy promo code {code}', { code: PROMO_CODE }));
    });
    $$('[data-ann-promo]').forEach((el) => { el.textContent = TE('{p}% off {m}+ plants', { p: PROMO_PERCENT, m: PROMO_MIN_PLANTS }); });
    $$('[data-free-ship-text]').forEach((el) => { el.textContent = TE('Free shipping over {price}', { price: fmt(FREE_SHIP) }); });
    const lowest = DATA.products.reduce((min, p) => Math.min(min, p.price), Infinity);
    $$('[data-hero-from]').forEach((el) => { el.textContent = fmt(Number.isFinite(lowest) ? lowest : 0); });
    const b = DATA.bundle;
    $$('[data-bundle-label]').forEach((el) => { el.textContent = TE('The {n}-tree bundle', { n: BUNDLE_PLANTS }); });
    $$('[data-bundle-price]').forEach((el) => { el.textContent = fmt(b.price); });
    const saving = r2(b.compareAt - b.price);
    $$('[data-bundle-compare]').forEach((el) => { el.hidden = !(saving > 0); el.textContent = fmt(b.compareAt); });
    $$('[data-bundle-save]').forEach((el) => { el.hidden = !(saving > 0); el.textContent = TE('Save {price}', { price: fmt(saving) }); });
    $$('[data-bundle-note]').forEach((el) => { el.textContent = T(b.detail); });
  }

  function rebuildProductHaystacks() {
    Array.from(HAYSTACKS.keys()).forEach((k) => { if (k.indexOf('p:') === 0) HAYSTACKS.delete(k); });
    DATA.products.forEach((p) => HAYSTACKS.set('p:' + p.id, productHaystack(p)));
  }

  async function hydrateCatalog() {
    if (!/^https?:$/.test(location.protocol)) return;
    try {
      const res = await fetch('/api/catalog', { cache: 'no-store' });
      if (!res.ok) return;
      const payload = await res.json();
      if (!payload || !Array.isArray(payload.products)) return;
      DATA.products = payload.products;
      applySettings(payload.settings);
      rebuildProductHaystacks();
      refreshDerived();
      state.cart = loadCart();
      state.wishlist = loadWishlist();
      state.promo = store.get(KEYS.promo, '') === PROMO_CODE ? PROMO_CODE : '';
      persistCart();
    } catch (err) { /* no API available (static hosting) — keep the bundled catalog */ }
  }

  /* ------------------------------------------------------------------------
     Init
     ------------------------------------------------------------------------ */
  function init() {
    syncStaticCopy();
    fillRatings();
    renderCategories();
    renderChips();
    renderShop();
    renderGuideTabs();
    renderGuide();
    renderSeasonTabs();
    renderSeasonPanel();
    renderQuiz();
    renderTestimonials();
    renderFaqs();
    updateWishUI();
    updateCartCount(false);
    renderCart();
    bindEvents();
  }

  async function start() {
    await Promise.all([hydrateCatalog(), loadAccount()]);
    init();
    updateAccountUI();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
