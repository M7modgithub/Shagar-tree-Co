# Shagar Tree Co.

An online storefront for a plant nursery — 22 types of trees, shrubs, and houseplants in 8 categories — with a built-in **admin dashboard** so the owner can add trees, change prices, and edit store promotions without touching code. The storefront is plain HTML/CSS/JS; the server is a single zero-dependency Node.js file (`server.js`) that also stores everything in plain JSON files. Prices are in **Egyptian pounds (EGP)**, and the storefront can be switched between **English and Arabic (right-to-left)**.

## What the website does

### Storefront (`/`)
- **English / Arabic** — the button in the header switches the whole storefront to Arabic and flips the layout to right-to-left (`<html lang="ar" dir="rtl">`); the choice is remembered (localStorage + cookie) and `#lang-toggle` flips back. Headings, buttons, labels, cart/checkout text, forms, product names/descriptions, guides, FAQs, and error messages are translated. Long-form article paragraphs that have no Arabic entry fall back to English, and currency switches from `E£3,000.00` to `3,000.00 ج.م`.
- **Shop by category** — Evergreen & Privacy, Shade Trees, Flowering Trees, Fruit Trees, Palms, Shrubs & Hedges, Perennials & Grasses, Houseplants. Filter by light, growing zone, purpose, and deer resistance; sort by price, rating, or name; search with name matches ranked first.
- **Product quick view** — sizes and prices per tree (e.g. 3/5/7/10-gallon), highlights, care specs, add to cart or save to wishlist.
- **Cart and demo checkout** — quantity controls, free shipping threshold (default E£5,000), optional priority delivery (default E£500), standard shipping (default E£250), promo code (default `ROOT15` — 15% off 3+ plants), and the "Living Fence" 12-plant bundle (default E£29,950). Checkout asks for name, email, street, city, an Egyptian **governorate** (the 27 governorates — Cairo, Alexandria, Aswan, Luxor, the Red Sea, and so on; no ZIP code), and an optional phone number; the server accepts only those 27 governorates. Checkout shows a receipt and **never collects payment**. Totals are recalculated on the server.
- **Customer accounts** — **Sign in** in the header opens a modal to create an account (first name, last name, email, password of at least 8 characters) or sign in. Once signed in, the header shows **My account**: your name, email, member-since date, and your past orders (order number, date, items, delivery method, total). Checkout pre-fills your name and email, and orders you place are linked to your account. Sign out from the account modal.
- **Plant Matchmaker quiz** — 4 questions (light, space, job, zone) that recommend matching trees with reasons. Hidden trees are excluded.
- **Field Notes** — 8 in-depth growing guides with a full-screen reader and related products.
- **Seasonal care checklist** — tasks for spring, summer, fall, and winter, with per-season progress saved in the browser.
- **FAQ, newsletter signup, testimonials, zone finder** — newsletter signups are stored so the owner can see them in the dashboard.
- The catalog the storefront shows is loaded from the live store (`/api/catalog`). If the catalog is edited in the dashboard, the next page load reflects it — the hard-coded copy in `js/data.js` is only the seed/default.

### Admin dashboard (`/admin`)
- **Sign in with email + password** — the first visit asks for the admin **email** and a password (at least 8 characters). The email is stored in `data/admin.json` and is required at every later sign-in.
- **Forgot password** — the sign-in screen links to **Forgot password?**. Clicking *Print reset link in the server terminal* creates a one-time link, valid for 15 minutes, and prints it in the terminal where `npm start` is running (e.g. `http://localhost:4173/admin?reset=<token>`). Open that link, choose a new password, and you're signed in. The link works once; requesting a new one cancels the old one; using it signs out all existing admin sessions. The link is never returned in the API response or shown in the browser, so only someone with access to the server terminal can reset the password. No email is sent (there is no mail provider configured).
- **Overview** — live tree count, hidden drafts, starting prices, average rating, demo order count, subscriber count, customer count, current promo, recent orders, and a storefront snapshot.
- **Trees** — search, filter by category, add, edit, duplicate, delete, and hide/show any tree. The editor covers every field on the site: name, botanical name, category, badge, card tone, short description, full description, highlights, sizes & prices (any number of sizes, in EGP), light levels, growing zones, mature height/width, growth rate, water, deer resistance, care level, purposes, space, photo (pick an existing one or upload a new image), rating, review count, display order, and published/draft status. The "From" price on the shop card is always the lowest size price.
- **Store settings** — promo code, discount %, minimum plants, free-shipping threshold, standard shipping fee, priority fee, and the bundle deal (name, contents line, plant count, bundle price, compare-at price) — all in EGP. Changes appear across the storefront instantly.
- **Orders** — every demo order placed through the storefront checkout: order ID, date, delivery method, customer and address, items, and totals (linked orders show the customer's account email). Can be cleared.
- **Customers** — everyone who created a storefront account: name, email, join date, and how many orders they have placed. Passwords are never shown anywhere.
- **Subscribers** — emails collected by the newsletter form. Can be cleared.
- **Backup & data** — download a full JSON backup of products, settings, orders, subscribers, and customer profiles (without password hashes); restore products, settings, orders, and subscribers from a backup file. Customer accounts are not overwritten by an import.

## Project structure

| Path | What it is |
| --- | --- |
| `index.html` | Storefront page (markup, SVG icon sprite) |
| `admin.html` | Admin dashboard page shell |
| `css/styles.css`, `css/admin.css` | Storefront and dashboard styling |
| `js/data.js` | Seed catalog: trees, categories, guides, FAQs, testimonials |
| `js/i18n.js` | English → Arabic dictionary and the runtime translator (text nodes + `placeholder`/`aria-label`/`title`/`alt`), language memory, RTL switch |
| `js/app.js` | Storefront interactive logic (hydrates live catalog from `/api/catalog`, customer auth modals, account view) |
| `js/admin.js` | Dashboard logic (auth + forgot/reset screens, views, tree editor, settings, customers, backup) |
| `server.js` | Zero-dependency Node.js server: static files, public API, customer auth API, admin API, auth |
| `assets/` | Self-hosted fonts, tree photos, favicon; `assets/images/uploads/` holds admin-uploaded photos |
| `data/` | Created at first run, **not in git**: `store.json` (products, settings, orders, subscribers), `admin.json` (admin email + password hash), `customers.json` (customer accounts, hashed passwords) |
| `tests/run.js` | Test orchestrator: starts a throwaway server per suite (random port, temp data folder, temp log file) |
| `tests/qa.js` | 24 storefront end-to-end browser checks |
| `tests/admin.js` | 13 dashboard, reset-password, and security end-to-end browser checks |
| `tests/accounts.js` | 7 customer-account, privacy, admin-customers, and Arabic/RTL end-to-end browser checks |
| `tests/visual.js` | Desktop/mobile screenshot run |

## How to run it

You need [Node.js](https://nodejs.org) (18 or newer). The server has zero runtime dependencies.

```bash
cd C:\Desk\Shagar\Website
npm start          # serves http://localhost:4173
```

- Storefront: http://localhost:4173
- Admin dashboard: http://localhost:4173/admin

Press `Ctrl+C` in the terminal to stop it.

**First visit to `/admin`:** you are asked to create an admin account — an email address and a password (at least 8 characters). The password is hashed (scrypt) and saved to `data/admin.json`; there is no default password, and every later sign-in needs that email and password.

**Forgot the admin password?** Open `/admin`, click **Forgot password?**, then **Print reset link in the server terminal**. Copy the `http://…/admin?reset=…` link from the terminal where the server is running and open it in your browser within 15 minutes to set a new password. If you no longer have terminal access, stop the server, delete `data/admin.json`, start it again, and create the account from scratch at `/admin`. Your trees, settings, orders, and customer accounts are untouched.

- `npm test` runs all three suites (44 browser checks total). Each suite gets its own server on a random port with a temporary data folder and temporary log file, so your real `data/` is never touched. Needs Chrome installed (`@playwright/test` and `sharp` are dev-only; run `npm install` once). Run one suite with `node tests/run.js admin.js` (or `qa.js`, `accounts.js`).
- `npm run shots` saves desktop and mobile screenshots to `tests/shots/` (needs the server running).
- Optional environment variables: `PORT` (default `4173`) and `SHAGAR_DATA_DIR` (where `store.json`/`admin.json`/`customers.json` live; default `<project>/data`).

## Where your data lives

| What | Where |
| --- | --- |
| Trees, prices, settings, orders, subscribers | `data/store.json` (auto-created on first run from `js/data.js`) |
| Admin email + password hash | `data/admin.json` (not readable over the web; delete to reset the admin account) |
| Customer accounts (name, email, salted password hash, join date) | `data/customers.json` (not readable over the web) |
| Uploaded tree photos | `assets/images/uploads/` |
| Backups | Downloaded from the dashboard as `shagar-backup-YYYY-MM-DD.json` (customer profiles included, password hashes not included) |

`data/` is listed in `.gitignore` so it will not be pushed to GitHub by accident. To move or back up the whole shop, copy `data/` and `assets/images/uploads/`.

## Monthly costs

**Today: $0 per month.** No hosting, domain, database, or third-party service is attached. Fonts and images are self-hosted.

Because the dashboard and customer accounts now need a running Node server, a purely static host (GitHub Pages etc.) will only serve the storefront — the browser cannot save changes or sign in without the server. Typical costs if you publish it:

| Item | Typical cost |
| --- | --- |
| Domain name (.com) | ~$10–15 per year (about $1/month) |
| Node hosting (Render, Railway, Fly.io, a small VPS, or a free tier if available) | $0–7/month for a site this size; a small VPS is ~$5–6/month |
| Disk for the JSON store and uploads | Included on a VPS; on PaaS attach a small persistent disk (~$1–2/month) or data resets on redeploy |
| Fonts and images | $0 (self-hosted) |
| Database | None needed — JSON files — $0 |
| Newsletter / password-reset email (optional, if a real provider is wanted) | $0–15/month depending on provider and list size |
| Payments (only if real checkout, e.g. Stripe) | No monthly fee; about 2.9% + $0.30 per transaction |

**Realistic total: $0/month running locally, or roughly $6–9/month hosted with a domain.** Note: in this demo, orders, subscribers, admin, and customer accounts are stored in JSON files; if the hosting plan has no persistent disk, they would be lost on each redeploy — use a host with persistent storage or a small VPS for real use.

## Security notes

- **No API keys or secrets** exist anywhere in the code. This site calls no third-party services, so there is nothing to hide, leak, or rotate. Nothing is read from a `.env` file, and no keys appear in `index.html`, `admin.html`, or any file in `js/`.
- **Passwords (admin and customers)** are stored only as salted scrypt hashes (16-byte random salt, 64-byte key) in `data/admin.json` and `data/customers.json` — never in plain text, never returned by any API, and never included in the dashboard payload or backup export. Verification uses `crypto.timingSafeEqual`, and a missing account still runs a dummy hash so response time doesn't reveal which emails exist. API responses use the same "That email or password is not correct." message for wrong email and wrong password.
- **Sessions** are server-side random tokens in memory. Admin cookie `shagar_admin` (12-hour sliding expiry) and customer cookie `shagar_customer` (30-day sliding expiry) are `HttpOnly`, `SameSite=Strict`, `Path=/`, and `Secure` automatically when the site is served over HTTPS (directly or via `X-Forwarded-Proto: https`). Logout invalidates the token on the server and clears the cookie.
- **Admin password reset** — the reset token is 32 random bytes, only its SHA-256 hash is kept in memory, it expires after 15 minutes, works once, is cancelled when a new one is requested, and using it clears all admin sessions. The link is written only to the server terminal — never sent in the API response — so it cannot be read by another browser or by someone who only knows the admin email. Forgot and reset endpoints are rate-limited.
- **CSRF protection:** every state-changing admin request must carry `X-Requested-With: shagar-admin`, and every state-changing customer request (`/api/auth/*`, `/api/account/*`) must carry `X-Requested-With: shagar-account` — headers browsers will not send cross-site. Cookies are also `SameSite=Strict`.
- **Visitors cannot see each other's data or the admin data.** The public API (`/api/catalog`) returns only published trees and public settings. Orders, subscribers, hidden drafts, customer lists, and the admin store require a logged-in admin session (401 otherwise). `/api/admin/export` also requires login. On the customer side, `/api/auth/me` returns only the signed-in account's public profile, and `/api/account/orders` returns only orders whose `customerId` matches the session — there is no endpoint that takes a customer ID or email from the request. Orders placed while signed in are linked to the session's account, and the email on the order is forced to the account's email, so a customer cannot attach orders to someone else's account or read another customer's history.
- **Visitors cannot reach private files.** `server.js` serves only `index.html`, `admin.html`, `css/`, `js/`, `assets/` — `data/` (including `admin.json` and `customers.json`), `server.js`, `package.json`, `tests/`, `node_modules/` all return 404. Path traversal and dotfiles are blocked. `admin.html` is sent with `X-Robots-Tag: noindex, nofollow`.
- **Input is validated and escaped.** All user-supplied text (admin edits, customer names/emails, order fields, Arabic/English UI text) is HTML-escaped before display (`esc()` in `js/app.js` and `js/admin.js`); the translator only rewrites text nodes and fixed attributes and never injects HTML. All JSON bodies must be `Content-Type: application/json`; request sizes are capped (256 KB JSON, 5 MB images, 4 MB import); uploads are limited to PNG/JPEG/WebP with verified file signatures (not just the file extension); both the storefront and admin enforce a strict Content-Security-Policy (`script-src 'self'`, no inline scripts, `connect-src 'self'`).
- **Rate limits:** admin login 5 per 15 min, admin setup 10 per 15 min, forgot-password 5 per 15 min, reset 10 per 15 min, customer signup 10 per 15 min, customer login 10 per 15 min, orders 30 per 5 min, newsletter 20 per 5 min (per IP address).
- **Orders are recalculated on the server** — the browser cannot force a price, discount, or shipping total it was not entitled to. Checkout remains a demo: **no card details are requested or processed.**
- **Be aware before going live:** "Secure checkout" is display copy for the demo flow. Reviews, ratings, testimonials, and most prices are sample content. Password reset works through the server terminal, not email; if you want emailed resets, add a mail provider with its API key kept on the server or in host environment variables — never in `js/` or `index.html`. Serve the site over HTTPS in production (hosts above do this automatically) so passwords and cookies travel encrypted. The JSON store is single-server only — do not run multiple instances against the same files.

## Ownership and transfer

Nothing is tied to any account today: there is **no domain, no GitHub repository, no hosting account, and no database**. The code is plain files and the data is plain JSON, so ownership is already unambiguous.

- **Code + data (GitHub):** create the repository under an account you control (a company/organization account is best). To hand it over later: repo **Settings → General → Transfer ownership**. Never commit `data/` or `.env` files (already in `.gitignore`).
- **Domain:** register using a company email address, not a personal one. Moving to a new registrar needs the domain unlocked plus an authorization (EPP) code; moving between accounts at the same registrar is an owner change in the registrar dashboard.
- **Hosting:** create the site under a team/company account. Add the successor as a member first, then transfer or move the service. The admin password (`data/admin.json`) should be reset on handover by deleting it (or by using the forgot-password link before handover).
- **Data:** the "database" is `data/store.json`, `data/admin.json`, `data/customers.json`, and `assets/images/uploads/`. Download a backup from **Backup & data** (or copy `data/`) and hand that over along with the code repo.
- **Handover kit:** keep registrar, GitHub, and hosting logins in a shared password manager, enable two-factor authentication on each, and record the recovery email as a company mailbox. That makes a full ownership change a one-day task instead of a puzzle.
