#!/usr/bin/env node
// Verify the built site (dist/): every language × page is wired correctly.
//   node tools/verify-site.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGES as ALL_PAGES, sitePages, siteTexts, isLimited, isHidden, waIsMain, waNumber, priceSteps, UNIT_GAP } from '../src/templates/core.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const site = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/site.json'), 'utf8'));
const langs = site.languages.filter((l) => l === 'en' || fs.existsSync(path.join(ROOT, `src/content/${l}.json`)));
const en = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/content/en.json'), 'utf8'));
const offer = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/offer.json'), 'utf8'));
const products = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/products.json'), 'utf8'));
site.offer = offer;
const limited = isLimited(site), hidden = isHidden(site); // hidden: the site does not mention what is not listed in offer.json
const PAGES = sitePages(site, products), gone = ALL_PAGES.filter((p) => !PAGES.includes(p));
const canOrder = (id) => id in offer.products && !offer.products[id].soldOut;
const priced = (id) => priceSteps(site, id).length > 0; // without a price: sold by quote
const PRICES = new Set(Object.keys(offer.products).flatMap((id) => priceSteps(site, id)).map((x) => x.perKg.toFixed(2)));
const known = new Set([site.phoneHref, ...(site.countryContacts || []).map((x) => x.number)].map((x) => String(x || '').replace(/\D/g, '')).filter(Boolean)); // the numbers of the site
const count = (s, re) => (s.match(re) || []).length;
const fileFor = (urlPath) => path.join(DIST, decodeURI(urlPath).replace(/^\//, ''), urlPath.endsWith('/') ? 'index.html' : '');
const letters = (t) => t.replace(/&[a-z#0-9]+;/gi, ' ').replace(/[^\p{L}]+/gu, ''); // compares wording without punctuation, spaces and soft hyphens
const strip = (html) => html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ');
// English sentinels that must not appear on translated pages (visible text only)
const SENTINELS = [en.common.requestQuote, en.common.addToQuote, en.nav.wholeLamb, en.nav.privateLabel, en.products['lamb-whole-carcass'].name, en.footer.rights, en.quote.submit, en.drawer.title, en.cta.or].filter(Boolean);

// words for meat that is not sold while "hidden" is set, in all languages, also inside longer words
const NOT_SOLD = hidden && ['beef', 'turkey'].every((k) => gone.some((g) => g.key === k)) && /(?<!\p{L})(beef|cow|cattle|veal|turkey|chicken|poultry|hověz|telec|krůt|kuře|drůbe|rind|kalb|pute|truthahn|huhn|hähnchen|geflügel|manzo|bovin|vitell|tacchin|pollo|pollame|bœuf|boeuf|veau|dinde|poulet|volaille|vacuno|ternera|pavo|aves|sığır|dana|hindi|tavuk)|بقر|رومي|دجاج/iu;
const problems = [];
const rows = [];
for (const l of langs) {
  let pages = 0, ok = 0;
  for (const p of PAGES) {
    pages++;
    const rel = `/${l}/${p.slug ? p.slug + '/' : ''}`;
    const f = fileFor(rel);
    if (!fs.existsSync(f)) { problems.push(`${rel}: missing file`); continue; }
    const html = fs.readFileSync(f, 'utf8');
    const errs = [];
    const lang = (html.match(/<html[^>]*\slang="([^"]+)"/) || [])[1];
    const dir = (html.match(/<html[^>]*\sdir="([^"]+)"/) || [])[1];
    if (lang !== l) errs.push(`lang="${lang}"`);
    if (dir !== (l === 'ar' ? 'rtl' : 'ltr')) errs.push(`dir="${dir}"`);
    const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
    if (!title.trim()) errs.push('empty title');
    if (!/<meta name="description" content="[^"]{20,}"/.test(html)) errs.push('meta description');
    const canon = (html.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
    if (canon !== site.baseUrl + rel) errs.push(`canonical ${canon}`);
    const alts = [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1], m[2]]);
    const altLangs = alts.map((a) => a[0]).sort().join(',');
    const want = [...langs, 'x-default'].sort().join(',');
    if (altLangs !== want) errs.push(`hreflang ${altLangs}`);
    for (const [hl, href] of alts) { if (hl === 'x-default') continue; const local = href.replace(site.baseUrl, ''); if (!fs.existsSync(fileFor(local))) errs.push(`hreflang ${hl} → missing ${local}`); }
    const menu = (html.match(/<ul class="lang__menu"[\s\S]*?<\/ul>/) || [''])[0];
    const menuLinks = [...menu.matchAll(/<a href="([^"]+)" hreflang="([^"]+)"/g)].map((m) => [m[1], m[2]]);
    if (menuLinks.length !== langs.length) errs.push(`language menu has ${menuLinks.length}/${langs.length}`);
    for (const [href, hl] of menuLinks) { if (href !== `/${hl}/${p.slug ? p.slug + '/' : ''}`) errs.push(`menu link ${hl} → ${href}`); if (!fs.existsSync(fileFor(href))) errs.push(`menu target missing ${href}`); }
    if (!/aria-current="true"[^>]*>|data-setlang="[a-z]+" aria-current="true"/.test(menu)) errs.push('no current language marked');
    const text = strip(html);
    if (/\{\w+\}/.test(text)) errs.push('unfilled ' + text.match(/\{\w+\}/)[0]);
    if (/\{(price|deposit|rest)\}/.test(html)) errs.push('unfilled price or deposit in the page data');
    // every amount with cents is one of the prices in offer.json (the full range also shows weights with two decimals: there only amounts beside a euro sign)
    if (limited) for (const m of text.matchAll(hidden ? /(?<![\d.,+])(\d{1,3})[.,](\d{2})(?![\d.,])/g : /(?<![\d.,+])(\d{1,3})[.,](\d{2})(?![\d.,])(?:(?<=€[\s\u00a0\u2060]*[\d.,]+)|(?=[\s\u00a0\u202f\u2060]*(?:€|يورو)))/g)) if (!PRICES.has(`${m[1]}.${m[2]}`)) errs.push(`amount that is not in offer.json: ${m[0]}`);
    // the company behind the website, on every page
    for (const v of [site.legal.companyName, site.legal.ico, site.legal.vat].filter(Boolean)) if (!text.includes(v)) errs.push(`company detail missing: ${v}`);
    // only the numbers in site.json; a WhatsApp number that is not the main number is shown as well
    for (const m of html.matchAll(/href="tel:([^"]*)"/g)) if (!known.has(m[1].replace(/\D/g, ''))) errs.push(`unknown number ${m[1]}`);
    for (const m of html.matchAll(/wa\.me\/(\d*)/g)) if (m[1] !== site.whatsappNumber && !known.has(m[1])) errs.push(`unknown WhatsApp number ${m[1]}`);
    for (const n of new Set([site.phone, waNumber(site)])) if (!text.includes(n)) errs.push(`number missing: ${n}`);
    for (const u of Object.values(site.social || {}).filter(Boolean)) if (!html.includes(`href="${u}"`)) errs.push(`no link to ${u}`);
    // nothing leads to a page that is not shown
    for (const g of gone) if (html.includes(`/${g.slug}/`)) errs.push(`link to the page "${g.key}", which is not shown`);
    // what is on sale: notice on every page, order buttons only for those products, the rest marked sold out or not mentioned at all
    if (limited) {
      const c = siteTexts(JSON.parse(fs.readFileSync(path.join(ROOT, `src/content/${l}.json`), 'utf8')), site);
      const meat = NOT_SOLD && html.match(NOT_SOLD); if (meat) errs.push(`the page mentions "${meat[0]}"`);
      if (!html.includes('class="strip"')) errs.push('sold-out notice missing');
      const s = p.species && products.species.find((x) => x.key === p.species);
      if (s) {
        const items = hidden ? s.items.filter((it) => it.id in offer.products) : s.items, on = items.filter((it) => canOrder(it.id));
        const order = new RegExp(`href="/${l}/quote/\\?product=${s.key}"`, 'g');
        // without the rest of the range there is no list: the order button stands at the top; a product that is sold out has the tag there instead
        const list = hidden ? html.slice(html.indexOf('class="phero'), html.indexOf('</section>', html.indexOf('class="phero'))) : html.slice(html.indexOf('class="range__list"'));
        const buttons = count(list.split('</section>')[0], order);
        if (buttons !== on.length || html.includes('data-add=')) errs.push(`order buttons: ${buttons} of ${on.length}`);
        if (hidden && html.includes('class="range__list"')) errs.push('list of the whole range');
        if (!on.length && count(html, order)) errs.push('order button for a product that is sold out');
        const off = count(list, /class="tag tag--off"/g);
        // lamb: the facts with breeds, slaughter and live video, photos and video; the other products lead to the gallery on the home page
        if (on.length && s.key === 'lamb' && !(html.includes('id="gallery"') && c.offer.facts.every((x) => letters(text).includes(letters(x.t))))) errs.push('gallery or facts missing');
        if (on.length && s.key !== 'lamb' && !html.includes(`href="/${l}/#gallery"`)) errs.push('link to the photos missing');
        // a product by quote has its own terms, without the minimum order and the payment steps
        const at = html.search(/id="(facts|terms)-title"/), own = c.offer[s.key] && c.offer[s.key].terms, main = letters(html.slice(at, html.indexOf('</section>', at)).replace(/<[^>]+>/g, ' '));
        // one line for each price step
        const steps = on.reduce((n, it) => n + priceSteps(site, it.id).length, 0); if (on.length && count(html.slice(html.indexOf('class="phero'), at), /data-step="/g) !== steps) errs.push('price table');
        if (on.length && !(own || c.offer.terms).every((x) => main.includes(letters(x.t.replace(/\{\w+\}/g, '').split(/[:：]/)[0])))) errs.push('order terms of the product');
        // a product sold by quote never shows a price
        if (on.length && !on.some((it) => priced(it.id)) && (/€|EUR|يورو/.test(text) || (html.match(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g) || []).some((x) => x.includes('"price"')))) errs.push('price on the page of a product that is sold by quote');
        if (off !== items.length - on.length) errs.push(`${off} of ${items.length - on.length} products marked sold out`);
        // a product by quote has no availability there: it is confirmed in the quote
        if (count(html, /schema\.org\/InStock/g) !== on.filter((it) => priced(it.id)).length || count(html, /schema\.org\/SoldOut/g) !== items.length - on.length) errs.push('availability in the structured data');
      }
      const keyOf = (id) => products.species.find((x) => x.items.some((it) => it.id === id)).key;
      const keys = Object.keys(offer.products).filter(canOrder).map(keyOf), out = Object.keys(offer.products).filter((id) => !canOrder(id)).map(keyOf);
      if (p.key === 'quote') for (const k of keys) if (!new RegExp(`name="product" value="${k}"(?! disabled)`).test(html)) errs.push(`the form does not offer ${k}`);
      if (p.key === 'quote') for (const k of out) if (!html.includes(`name="product" value="${k}" disabled`)) errs.push(`the form offers ${k}, which is sold out`);
      for (const k of out) if (html.includes(`product=${k}`)) errs.push(`link that orders ${k}, which is sold out`);
      if (p.key === 'home') for (const k of keys) if (!html.slice(html.indexOf('id="offer"')).includes(`?product=${k}"`)) errs.push(`no card with a button for ${k}`);
      if (p.key !== 'quote' && /href="[^"]*\?(add=whole-lamb|pl=1|species=)/.test(html)) errs.push('link that orders a sold-out product or service');
      if (['home', 'quote'].includes(p.key) && (!hidden || out.length) && !(p.key === 'quote' && !out.length) && !text.includes(c.offer.off)) errs.push('nothing marked sold out');
      if (/href="#([^"]+)"/.test(html)) for (const m of html.matchAll(/href="#([^"]+)"/g)) if (!html.includes(`id="${m[1]}"`)) errs.push(`link to #${m[1]}, which is not on the page`);
    }
    // "3 tonnes", "20 kg" and the postcode must not be torn apart at the end of a line
    const torn = html.replace(/<(script|style)[\s\S]*?<\/\1>|<[^>]+>/g, '\n').match(new RegExp(`.{0,20}(?:${UNIT_GAP.source}).{0,12}`, 'u'));
    if (torn) errs.push(`number and unit can be separated: "${torn[0].trim()}"`);
    const pc = (site.legal.address || {}).postalCode || '';
    if (/ /.test(pc) && text.includes(pc)) errs.push('postcode can be separated');
    if (/(^|\s)\*[^\s*][^*]{0,80}\*(\s|$)/.test(text)) errs.push('leaked *emphasis*');
    if (/\b(undefined|NaN)\b/.test(text)) errs.push('undefined/NaN in text');
    if (l !== 'en') for (const s of SENTINELS) if (text.includes(s)) errs.push(`English text "${s}"`);
    if (errs.length) problems.push(`${rel}: ${errs.join('; ')}`); else ok++;
  }
  rows.push([l, pages, ok]);
}
// every photo, video and file the pages use exists
const used = new Set();
for (const l of langs) for (const p of PAGES) { const h = fs.readFileSync(fileFor(`/${l}/${p.slug ? p.slug + '/' : ''}`), 'utf8'); for (const m of h.matchAll(/(?:src|href|poster)="(\/(?:assets|docs)\/[^"?#]+)|(\/assets\/[^\s",?]+)(?:\?[^\s",]*)? \d+w/g)) used.add(m[1] || m[2]); }
for (const u of used) if (!fs.existsSync(path.join(DIST, u))) problems.push(`missing file ${u}`);
// sitemap + chooser
const sm = fs.readFileSync(path.join(DIST, 'sitemap.xml'), 'utf8');
const locs = (sm.match(/<loc>/g) || []).length;
// the address of a page that is not shown leads on to a page that is there, and nothing advertises it
for (const l of langs) for (const g of gone) {
  const f = fileFor(`/${l}/${g.slug}/`), h = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
  const to = (h.match(/http-equiv="refresh" content="0; url=([^"]+)"/) || [])[1], canon = (h.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
  if (!to || !fs.existsSync(fileFor(to)) || canon !== site.baseUrl + to || !h.includes(`<a href="${to}">`)) problems.push(`/${l}/${g.slug}/: does not lead on`);
  if (sm.includes(`/${l}/${g.slug}/`)) problems.push(`sitemap lists /${l}/${g.slug}/`);
}
if (locs !== langs.length * PAGES.length) problems.push(`sitemap has ${locs} URLs, expected ${langs.length * PAGES.length}`);
const chooser = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
if (NOT_SOLD) for (const f of ['index.html', '404.html']) { const m = fs.readFileSync(path.join(DIST, f), 'utf8').match(NOT_SOLD); if (m) problems.push(`${f} mentions "${m[0]}"`); }
if (limited && fs.readdirSync(path.join(DIST, 'assets/img/photo')).some((f) => f.startsWith('hero-trays-'))) problems.push('the photo of the trays with beef and turkey is published');
for (const l of langs) if (!chooser.includes(`hreflang="${l}" lang="${l}"`)) problems.push(`chooser missing ${l}`);
for (const l of langs) for (const f of [`og-${l}.jpg`, `og-offer-${l}.jpg`]) if (!fs.existsSync(path.join(DIST, 'assets/img/og', f))) problems.push(`share image missing ${f}`);

console.log('lang  pages  clean');
for (const [l, n, ok] of rows) console.log(`${l.padEnd(5)} ${String(n).padStart(5)}  ${String(ok).padStart(5)}`);
console.log(`sitemap URLs: ${locs} · languages: ${langs.join(', ')}${gone.length ? ` · not shown, leading on: ${gone.map((p) => p.slug).join(', ')}` : ''}`);
if (problems.length) { console.log(`\n${problems.length} problem(s):`); problems.slice(0, 80).forEach((p) => console.log('  - ' + p)); process.exit(1); }
console.log('\nAll language versions verified: no problems found.');
