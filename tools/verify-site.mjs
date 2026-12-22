#!/usr/bin/env node
// Verify the built site (dist/): every language × page is wired correctly.
//   node tools/verify-site.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGES, UNIT_GAP } from '../src/templates/core.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const site = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/site.json'), 'utf8'));
const langs = site.languages.filter((l) => l === 'en' || fs.existsSync(path.join(ROOT, `src/content/${l}.json`)));
const en = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/content/en.json'), 'utf8'));
const offer = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/offer.json'), 'utf8'));
const products = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/products.json'), 'utf8'));
const limited = offer.everythingElse === 'sold-out';
const count = (s, re) => (s.match(re) || []).length;
const fileFor = (urlPath) => path.join(DIST, decodeURI(urlPath).replace(/^\//, ''), urlPath.endsWith('/') ? 'index.html' : '');
const strip = (html) => html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ');
// English sentinels that must not appear on translated pages (visible text only)
const SENTINELS = [en.common.requestQuote, en.common.addToQuote, en.nav.wholeLamb, en.nav.privateLabel, en.products['lamb-whole-carcass'].name, en.footer.rights, en.quote.submit, en.drawer.title, en.cta.or].filter(Boolean);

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
    // the company behind the website, on every page
    for (const v of [site.legal.companyName, site.legal.ico, site.legal.vat].filter(Boolean)) if (!text.includes(v)) errs.push(`company detail missing: ${v}`);
    // what is on sale: notice on every page, order buttons only for those products, the rest marked sold out
    if (limited) {
      const c = JSON.parse(fs.readFileSync(path.join(ROOT, `src/content/${l}.json`), 'utf8'));
      if (!html.includes('class="strip"')) errs.push('sold-out notice missing');
      const s = p.species && products.species.find((x) => x.key === p.species);
      if (s) {
        const on = s.items.filter((it) => it.id in offer.products), adds = [...html.matchAll(/data-add="([^"]+)"/g)].map((m) => m[1]);
        if (adds.join() !== on.map((it) => it.id).join()) errs.push(`order buttons: ${adds.join() || 'none'}`);
        const off = count(html.slice(html.indexOf('class="range__list"')), /class="tag tag--off"/g);
        if (off !== s.items.length - on.length) errs.push(`${off} of ${s.items.length - on.length} products marked sold out`);
        if (count(html, /schema\.org\/InStock/g) !== on.length || count(html, /schema\.org\/SoldOut/g) !== s.items.length - on.length) errs.push('availability in the structured data');
      }
      if (p.key === 'quote') for (const id of Object.keys(offer.products)) if (!html.includes(`data-kg="${id}"`)) errs.push(`no kilogram field for ${id}`);
      if (p.key !== 'quote' && /href="[^"]*\?(add=whole-lamb|pl=1|species=)/.test(html)) errs.push('link that orders a sold-out product or service');
      if (p.key === 'home' && !text.includes(c.offer.off)) errs.push('nothing marked sold out');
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
// sitemap + chooser
const sm = fs.readFileSync(path.join(DIST, 'sitemap.xml'), 'utf8');
const locs = (sm.match(/<loc>/g) || []).length;
if (locs !== langs.length * PAGES.length) problems.push(`sitemap has ${locs} URLs, expected ${langs.length * PAGES.length}`);
const chooser = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
for (const l of langs) if (!chooser.includes(`hreflang="${l}" lang="${l}"`)) problems.push(`chooser missing ${l}`);
for (const l of langs) for (const f of [`og-${l}.jpg`, `og-offer-${l}.jpg`]) if (!fs.existsSync(path.join(DIST, 'assets/img/og', f))) problems.push(`share image missing ${f}`);

console.log('lang  pages  clean');
for (const [l, n, ok] of rows) console.log(`${l.padEnd(5)} ${String(n).padStart(5)}  ${String(ok).padStart(5)}`);
console.log(`sitemap URLs: ${locs} · languages: ${langs.join(', ')}`);
if (problems.length) { console.log(`\n${problems.length} problem(s):`); problems.slice(0, 80).forEach((p) => console.log('  - ' + p)); process.exit(1); }
console.log('\nAll language versions verified: no problems found.');
