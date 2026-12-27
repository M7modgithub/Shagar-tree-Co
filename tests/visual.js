const { chromium } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const URL = process.env.SITE_URL || 'http://localhost:4173/';
const OUT = path.join(__dirname, 'shots');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const SECTIONS = ['#top', '#categories', '#shop', '#privacy', '#matchmaker', '#guide', '#care', '#why', '#faq', '#newsletter'];

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const results = [];

  for (const vp of [{ name: 'desktop', width: 1440, height: 900 }, { name: 'mobile', width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on('console', (msg) => { if (msg.type() === 'error') errors.push('console: ' + msg.text()); });
    page.on('pageerror', (err) => errors.push('pageerror: ' + err.message));
    page.on('requestfailed', (req) => errors.push('requestfailed: ' + req.url() + ' ' + (req.failure() ? req.failure().errorText : '')));
    page.on('response', (res) => { if (res.status() >= 400) errors.push('http ' + res.status() + ': ' + res.url()); });

    await page.goto(URL, { waitUntil: 'networkidle' });
    await page.waitForTimeout(700);

    // scroll through the whole page to trigger lazy load + reveal animations
    const total = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < total; y += Math.floor(vp.height * 0.7)) {
      await page.evaluate((yy) => window.scrollTo({ top: yy, behavior: 'instant' }), y);
      await page.waitForTimeout(140);
    }
    await page.waitForTimeout(600);
    await page.evaluate(() => {
      if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
    await page.waitForFunction(() => window.scrollY === 0);
    await page.waitForTimeout(250);

    const info = await page.evaluate(() => {
      const doc = document.documentElement;
      const imgs = Array.from(document.images).map((i) => ({ src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0 }));
      const clipped = (el) => {
        let p = el.parentElement;
        while (p && p !== document.documentElement) {
          const cs = getComputedStyle(p);
          if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') return true;
          p = p.parentElement;
        }
        return false;
      };
      const overflow = [];
      const vw = doc.clientWidth;
      document.querySelectorAll('body *').forEach((el) => {
        const cs = getComputedStyle(el);
        if (cs.position === 'fixed' || cs.visibility === 'hidden' || cs.display === 'none') return;
        const r = el.getBoundingClientRect();
        if (r.width > 0 && (r.right > vw + 1.5 || r.left < -1.5) && !clipped(el)) {
          overflow.push(el.tagName + '.' + String(el.className || '').split(' ').slice(0, 2).join('.') + ' [' + Math.round(r.left) + '→' + Math.round(r.right) + ']');
        }
      });
      const revealHidden = Array.from(document.querySelectorAll('.reveal')).filter((el) => !el.classList.contains('is-visible')).length;
      return {
        scrollW: doc.scrollWidth, clientW: doc.clientWidth, docH: doc.scrollHeight,
        brokenImgs: imgs.filter((i) => !i.ok).map((i) => i.src),
        totalImgs: imgs.length,
        overflow: Array.from(new Set(overflow)).slice(0, 15),
        revealHidden,
        productCards: document.querySelectorAll('#product-grid .product-card').length,
        resultsText: (document.querySelector('#results-count') || {}).textContent,
        fonts: Array.from(document.fonts).map((f) => f.family + ' ' + f.status),
      };
    });

    await page.screenshot({ path: path.join(OUT, vp.name + '-fold.png'), fullPage: false });
    await page.screenshot({ path: path.join(OUT, vp.name + '-full.png'), fullPage: true });

    for (const sel of SECTIONS) {
      const el = page.locator(sel);
      if (await el.count()) {
        const file = path.join(OUT, `${vp.name}-${sel.replace('#', '')}.png`);
        try {
          await el.screenshot({ path: file });
        } catch (err) { errors.push('screenshot ' + sel + ': ' + err.message); }
      }
    }
    const footer = page.locator('footer.site-footer');
    if (await footer.count()) {
      try { await footer.screenshot({ path: path.join(OUT, vp.name + '-footer.png') }); } catch (err) { errors.push('footer shot: ' + err.message); }
    }

    results.push({ vp: vp.name, errors, info });
    await context.close();
  }

  await browser.close();
  console.log(JSON.stringify(results, null, 1));
}

main().catch((err) => { console.error(err); process.exit(1); });
