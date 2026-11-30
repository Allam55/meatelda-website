# MEATELDA – Premium Meat · website

*Rooted in Nature. Inspired by Fire.*

Static, multilingual website (Czech, German, English, Arabic (RTL), Italian, French, Spanish, Turkish) for
MEATELDA — supplier of fresh halal lamb, beef, goat and turkey to restaurants, butchers, retailers
and distributors. No frameworks, no build dependencies: Node.js 18+ is the only requirement.

## Everyday commands

| Task | Command |
|---|---|
| Build the site into `dist/` | `node build.mjs` |
| Preview locally | `python -m http.server 8080 --directory dist` → http://localhost:8080 |
| Publish to GitHub Pages | `node tools/deploy.mjs` |
| Check a translation | `node tools/check-i18n.mjs de` (or `all`) |
| Check every language version (links, hreflang, leftovers) | `node tools/verify-site.mjs` |
| Check layout in every language and width (overlaps, cut-off text, overflow) | `node tools/layout-check.mjs` (serve `dist/` on port 8091 first) |
| Rebuild the vector logo set (ME monogram, lockups, favicon) | `node tools/logo-build.mjs --preview` |
| Make web versions of the photos in `design/photos/` | `python tools/photo-build.py` (needs Pillow) |
| Regenerate icons + share images | `node tools/brand-assets.mjs` |
| Audit a page (same tool used for competitors) | `node tools/audit.mjs --url <url> --out research/x` |

## Where things live

| What | File |
|---|---|
| Phone, WhatsApp, email, **company legal details (IČO, VAT, address)**, social links, form settings | `src/data/site.json` |
| All English copy (master) | `src/content/en.json` |
| Translations | `src/content/{cs,de,ar,it,fr,es,tr}.json` |
| Product catalogue (species → cuts → map regions) | `src/data/products.json` |
| Whole-lamb weight record (replace with real trial figures, set `"illustrative": false`) | `src/data/weight-record.json` |
| Design system | `src/assets/css/site.css` |
| Behaviour (quote list, cut maps, spec builder, label preview, quote form) | `src/assets/js/site.js` |
| Page templates | `src/templates/*.mjs` |
| Illustrations (cut maps, packaging, Europe map) | `src/assets/img/**.svg` |
| Logo (gold, ink and bone versions of every lockup) | `src/assets/img/brand/*.svg` — traced vector, no font needed |
| Photos: originals / web versions | `design/photos/` (not published) / `src/assets/img/photo/` |

### Logo
The ME monogram follows the packaging logo: Roman capitals (Cinzel, OFL) where the M's right leg is the E's
upright. Its geometry was measured from the label (thin upright left leg, a wide V of two 55° strokes, heavy E);
adjust with `--mono-angle`, `--mono-thick`, `--mono-thin`, `--mono-weight` and preview into a scratch folder with
`--out .scratch/logo-try/x` before writing the site's files. `tools/logo-build.mjs` renders the lettering in Chrome, traces it to vector paths and writes every lockup
(`horizontal` for the desktop header, `compact` for phones, `stacked` with the حلال seal for the footer,
`monogram`, `wordmark`, `seal`) plus `src/static/favicon.svg`. Run `node tools/brand-assets.mjs` afterwards for the
PNG icons and share images.

A language is published only when its file exists in `src/content/`; add the code to `languages` in
`src/data/site.json` and run `node tools/check-i18n.mjs <code>` until it reports 0 errors.

### Adding the registered company details
Fill `legal` in `src/data/site.json` (`companyName`, `address`, `ico`, `vat`, `registry`), then build and deploy.
They appear in the footer, on the Contact page, in the privacy notice and in the structured data.

### Quote form delivery
GitHub Pages cannot process forms, so the form uses **Web3Forms** (free):
1. Go to https://web3forms.com, enter the inbox that should receive quote requests (e.g. info@meatelda.com), copy the access key from the email.
2. Paste it into `src/data/site.json` → `form.accessKey`, then `node tools/deploy.mjs`.

Until a key is set, the form still works: it prepares the full request and lets the customer send it by
email or WhatsApp with one click.

## Hosting: GitHub Pages + Namecheap

* Repository: https://github.com/Allam55/meatelda-website — source on `main`, built site on `gh-pages`
  (published by `tools/deploy.mjs`).
* Custom domain: `src/static/CNAME` (`meatelda.com`).
* Namecheap → Domain List → meatelda.com → **Advanced DNS** → remove the parking records (keep all mail
  records for Private Email), then add:

| Type | Host | Value |
|---|---|---|
| A | @ | 185.199.108.153 |
| A | @ | 185.199.109.153 |
| A | @ | 185.199.110.153 |
| A | @ | 185.199.111.153 |
| CNAME | www | `allam55.github.io.` |

* GitHub → repository → Settings → Pages → tick **Enforce HTTPS** once the certificate is issued.
* Email: `info@meatelda.com` runs on Namecheap Private Email (https://privateemail.com).
