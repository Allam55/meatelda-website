# MEATELDA – Premium Halal Meat · website

*Rooted in Nature. Inspired by Fire.*

Static, multilingual website (Czech, German, English, Arabic (RTL), Italian, French, Spanish, Turkish) for
MEATELDA — supplier of halal lamb, sheep and goat carcasses to restaurants, butchers, retailers
and distributors. No frameworks, no build dependencies: Node.js 18+ is the only requirement.

## Everyday commands

| Task | Command |
|---|---|
| Build the site into `dist/` | `node build.mjs` |
| Preview locally | `python -m http.server 8080 --directory dist` → http://localhost:8080 |
| Publish to GitHub Pages | `node tools/deploy.mjs` (`--dry-run` lists the files and publishes nothing) |
| Check a translation | `node tools/check-i18n.mjs de` (or `all`) |
| Check every language version (links, hreflang, leftovers) | `node tools/verify-site.mjs` |
| Check layout in every language and width (overlaps, cut-off text, overflow) | `node tools/layout-check.mjs` (serve `dist/` on port 8091 first) |
| Make every version of the logo and the favicon from `design/logo/meatelda-logo.svg` | `node tools/logo-build.mjs` (`--preview` also writes `.scratch/logo-sheet.html` with all of them) |
| Make web versions of the photos in `design/photos/` | `python tools/photo-build.py [name …]` (needs Pillow) |
| Put the logo on a new photo (more light, no metadata; options straighten it, crop it and make the writing on yellow labels unreadable) | `python tools/photo-brand.py <photo> <name> [--turn …] [--box …] [--labels …]` (explained at the top of the file; a photo with labels always needs `--labels`, otherwise the writing stays on them), then add `<name>` to `tools/photo-build.py` |
| Add a photo to the gallery | both steps above, then its name in `SHOTS` (`src/templates/pages.mjs`) and its caption in `offer.gallery.shots` in every language |
| Regenerate icons + share images (full range and current offer) | `node tools/brand-assets.mjs` (`--only og-offer`: only the share images of the current offer) |
| Audit a page (same tool used for competitors) | `node tools/audit.mjs --url <url> --out research/x` |

## Where things live

| What | File |
|---|---|
| Phone, WhatsApp, email, **company legal details (IČO, VAT, address)**, social links, form settings | `src/data/site.json` |
| **What is on sale now**: products, prices per kg by order weight, sold out, minimum order, deposit, countries with delivery included, sample certificate | `src/data/offer.json` |
| All English copy (master) | `src/content/en.json` |
| Translations | `src/content/{cs,de,ar,it,fr,es,tr}.json` |
| Product catalogue (species → cuts → map regions) | `src/data/products.json` |
| Whole-lamb weight record (replace with real trial figures, set `"illustrative": false`) | `src/data/weight-record.json` |
| Design system | `src/assets/css/site.css` |
| Behaviour (order form, quote list, gallery, delivery check, cut maps, spec builder, label preview) | `src/assets/js/site.js` |
| Page templates | `src/templates/*.mjs` |
| Illustrations (cut maps, packaging, Europe map) | `src/assets/img/**.svg` |
| Logo: master drawing / versions for the site (gold, and `-ink` = dark for light backgrounds) | `design/logo/meatelda-logo.svg` / `src/assets/img/brand/` (outlines, no font needed) |
| Photos: originals / web versions | `design/photos/` (not published) / `src/assets/img/photo/` |
| Video in the gallery and its first picture | `src/assets/video/cold-room.mp4` and `cold-room.jpg` (without them the gallery shows only photos) |

### Logo
The logo of 1 January 2027: a gold ME monogram with a lamb's head, MEATELDA, PREMIUM HALAL MEAT, on dark red. Gold `#f5cb83` and dark red
`#2e010e` were measured in the original picture; the site's colours follow them (`src/assets/css/site.css`, at the top).
`design/logo/meatelda-logo.svg` is the master drawing. A new logo:
1. Replace the three paths in it and run `node tools/logo-build.mjs`. It writes `horizontal` (header on computers), `compact` (header on
   phones), `stacked` (footer, language chooser), `monogram` and `wordmark`, each in gold and as `-ink`, and `src/static/favicon.svg`.
2. `node tools/brand-assets.mjs`: app icons, PNG logos and share pictures.
3. The logo stands in every photo (`tools/photo-brand.py`, then `tools/photo-build.py`) and in the video and its first picture.

Pictures, video, icons and logos carry a version in their address (`?v=…`) that changes with their content, so nobody sees an old one for hours.

A language is published only when its file exists in `src/content/`; add the code to `languages` in
`src/data/site.json` and run `node tools/check-i18n.mjs <code>` until it reports 0 errors.

### Changing what is on sale
`src/data/offer.json` drives the whole site in every language. Only the products listed there can be ordered.
* `everythingElse` decides about all other products and services: `"hidden"` = the site does not mention them (their old
  addresses lead on to the home page), `"sold-out"` = they are shown and marked as sold out, `"available"` = the whole range
  is back on sale, with its original pages, forms and share images.
* Kid goat sold out: `"soldOut": true` beside its `prices`. It stays on the site with the mark "Sold out" and cannot be
  ordered. Back on sale: remove `soldOut`. Afterwards run `node tools/brand-assets.mjs --only og-offer` for the share images.
  Only kid goat can be marked like this; for lamb or sheep the headings, the notice at the top and the texts need new wordings first.
* The texts for these two cases are under `overrides` in `src/content/*.json`: each line replaces the text with that path.
* Prices: `prices` is a list by order weight, lightest first. `fromKg` = from this weight on, `aboveKg` = only above it, `perKg` = euro per kg
  before VAT; the first step begins at `minOrderKg`. An empty list = sold by quote, no price shown. Price tables, texts and the total in
  the order form follow this file. Only lamb and sheep can have a price.
* New minimum: change `minOrderKg` and the first `fromKg`. Average weight of a lamb carcass: `lambWeightKg`.
* `deliveryIncluded`: the countries (two-letter codes) where the price includes refrigerated delivery. Every other country
  gets a custom delivery quote. The form, the delivery check and the delivery texts follow this list.
* `sampleCertificate`: put the approved sample, clearly marked as a sample, into `src/static/docs/` and write its path here
  (`docs/halal-certificate-sample.pdf`). The link beside each product then opens it; while empty it asks for it by WhatsApp.
* `onlinePayment`: set to `true` once customers can pay the advance through a payment link; the form then says so.
* One more product on sale (one per kind of animal, by quote; the build stops at anything else): add its id from `src/data/products.json` and its texts (`offer.names`, `offer.<species>`,
  `offer.form.<species>`); the build names the texts that are missing. A product sold by quote can have its own order terms
  and list line (`offer.<species>.terms`, `offer.<species>.listLead`, as kid goat has).
* Products on sale come first in the menus, the footer and the lists by themselves.

### Phone and WhatsApp
`phone` / `phoneHref` in `src/data/site.json` is the main number everywhere on the site. `whatsapp` / `whatsappNumber` receives the
WhatsApp messages and the order requests. As long as the two differ, the pages show both: one to call, one beside WhatsApp, and no WhatsApp button
beside the main number. Enter the same number in both once it is registered on WhatsApp.

### Order code
Every request from the order form carries one line that reads the same in all languages:
`[MEL2|reference|type|goods|country|postcode|town|date|language]`
(type: O = order, C = lamb or sheep with a custom delivery quote, Q = quote; goods: `L3500` = 3,500 kg lamb, `S4000` = 4,000 kg sheep, `G800` = 800 kg kid goat).
The `MEL-…` part is the reference shown to the customer. The line holds no name, email address or phone number.

### Company details
`legal` in `src/data/site.json`: `companyName`, `address` (`street`, `postalCode`, `city`, `country` as a two-letter code),
`ico`, `vat`, `registry`. They appear in the footer, on the Contact page, in the privacy notice and in the structured data.

### Quote form delivery
GitHub Pages cannot process forms, so the form uses **Web3Forms** (free):
1. Go to https://web3forms.com, enter the inbox that should receive quote requests (e.g. info@meatelda.com), copy the access key from the email.
2. Paste it into `src/data/site.json` → `form.accessKey`, then `node tools/deploy.mjs`.
3. With the key set, the request goes only to that inbox: the customer sees the reference on the screen but gets no email. Send it the
   same day (the message "Request received" of the order desk), or switch on the automatic reply at Web3Forms (Form Settings →
   Autoresponder, with a copy of the request; this needs a paid plan). Send one test request to your own address first.

Until a key is set, the form still works: it prepares the full request and lets the customer send it by
email or WhatsApp with one click. The privacy notice follows this setting (`offer.privacy.sent` while no service is set).

## Hosting: GitHub Pages behind Cloudflare

* Repository: https://github.com/Allam55/meatelda-website — source on `main`, built site on `gh-pages`
  (published by `tools/deploy.mjs`). Custom domain: `src/static/CNAME` (`meatelda.com`).
* Domain registered at **Namecheap**; its nameservers point to **Cloudflare** (Free plan):
  `ada.ns.cloudflare.com`, `leonidas.ns.cloudflare.com`. All DNS records are edited in Cloudflare → DNS.
* Cloudflare DNS (orange = proxied through Cloudflare, grey = DNS only):

| Type | Host | Value | Proxy |
|---|---|---|---|
| A | @ | 185.199.108.153 / .109.153 / .110.153 / .111.153 (GitHub Pages) | proxied |
| CNAME | www | `allam55.github.io` | proxied |
| MX | @ | `mx1.privateemail.com`, `mx2.privateemail.com` (priority 10) | DNS only |
| TXT | @ | `v=spf1 include:spf.privateemail.com ~all` | DNS only |
| TXT | privateemail._domainkey | DKIM key from Namecheap Private Email | DNS only |
| TXT | _dmarc | `v=DMARC1; p=quarantine; rua=mailto:info@meatelda.com; adkim=r; aspf=r` | DNS only |
| TXT | _github-pages-challenge-Allam55 | GitHub domain verification (keep it) | DNS only |
| CNAME | autodiscover, autoconfig | `privateemail.com` (mail-app setup) | DNS only |
| SRV | _autodiscover._tcp | `0 0 443 autodiscover.privateemail.com` | DNS only |

* Cloudflare settings: SSL/TLS mode **Full** (not strict: GitHub cannot renew its own certificate behind the
  proxy, Full keeps working regardless), Always Use HTTPS, minimum TLS 1.2, HSTS 6 months (no subdomains, no
  preload) with nosniff, Email Address Obfuscation off, Rocket Loader off, Real User Monitoring disabled.
* Security headers come from the Cloudflare rule **Rules → Transform Rules → Response Header → "Security headers"**
  (Content-Security-Policy incl. `frame-ancestors`, X-Frame-Options, Referrer-Policy, Permissions-Policy,
  Cross-Origin-Opener-Policy). Keep its CSP in step with the meta CSP in `src/templates/core.mjs`.
  securityheaders.com grade: **A+** (30 Nov 2026).
* GitHub → Settings → Pages will report the DNS check as unsuccessful because the domain resolves to Cloudflare;
  that is expected. Enforce HTTPS stays on.
* Email: `info@meatelda.com` runs on Namecheap Private Email (https://privateemail.com).
