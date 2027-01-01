#!/usr/bin/env node
// MEATELDA static site generator — zero dependencies.
//   node build.mjs            → dist/          (production, root-relative URLs)
//   node build.mjs --preview  → dist-preview/  (relative URLs + index.html links; works from file:// and sub-paths)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { PAGES, sitePages, siteTexts, makeCtx, layout, esc, strip, fill, isLimited, offerVars, textVars, shareImage } from './src/templates/core.mjs';
import { RENDERERS, notFound } from './src/templates/pages.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const preview = process.argv.includes('--preview');
const OUT = path.join(ROOT, preview ? 'dist-preview' : 'dist');
const mode = preview ? 'rel' : 'prod';

const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const readJSON = (p) => {
  try { return JSON.parse(read(p)); } catch (e) { console.error(`${p} cannot be read: ${e.message}\nWrite numbers with a point (10.8, not 10,8) and keep every comma and quotation mark.`); process.exit(1); }
};
const exists = (p) => fs.existsSync(path.join(ROOT, p));
const write = (rel, data) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };
const copyDir = (from, to) => {
  if (!fs.existsSync(from)) return;
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    if (/^(desktop\.ini|thumbs\.db|\.ds_store)$/i.test(e.name)) continue; // folder settings written by Google Drive, Windows or macOS
    const a = path.join(from, e.name), b = path.join(to, e.name);
    if (e.isDirectory()) copyDir(a, b); else { fs.mkdirSync(to, { recursive: true }); fs.copyFileSync(a, b); }
  }
};

const site = readJSON('src/data/site.json');
// Only publish languages that have a translation file (English is the master).
const pending = site.languages.filter((l) => l !== 'en' && !exists(`src/content/${l}.json`));
site.languages = site.languages.filter((l) => !pending.includes(l));
if (pending.length) console.log('Not yet translated (skipped):', pending.join(', '));
const products = readJSON('src/data/products.json');
const record = readJSON('src/data/weight-record.json');
site.logo = readJSON('src/data/logo.json');                                   // traced logo (tools/logo-build.mjs)
// Pictures keep their names, so a changed one gets a new address (?v=…): otherwise browsers and Cloudflare show the old one for hours
const versionOf = (...files) => crypto.createHash('sha1').update(Buffer.concat(files.map((f) => fs.readFileSync(path.join(ROOT, f))))).digest('hex').slice(0, 8);
site.logo.v = crypto.createHash('sha1').update(JSON.stringify(site.logo)).digest('hex').slice(0, 8); // logo files and icons
site.photos = exists('src/data/photos.json') ? readJSON('src/data/photos.json') : {}; // web photos (tools/photo-build.py)
for (const [name, p] of Object.entries(site.photos)) p.v = versionOf(`src/assets/img/photo/${name}-${p.widths[p.widths.length - 1]}.jpg`);
const VIDEO = ['mp4', 'jpg'].map((x) => `src/assets/video/cold-room.${x}`);
site.video = VIDEO.every(exists) ? versionOf(...VIDEO) : ''; // the video in the gallery and its first picture
site.offer = readJSON('src/data/offer.json'); // what is on sale now, prices and order terms
site.ogV = versionOf(...site.languages.map((l) => `src/assets/img/og/og-${isLimited(site) ? 'offer-' : ''}${l}.jpg`)); // share pictures
const texts = (l) => siteTexts(readJSON(`src/content/${l}.json`), site); // with the texts that fit the current offer
const en = texts('en');
const content = {};
for (const l of site.languages) content[l] = l !== 'en' && exists(`src/content/${l}.json`) ? texts(l) : en;
checkOffer();
const pages = sitePages(site, products), gone = PAGES.filter((p) => !pages.includes(p)); // gone: what the site does not show at the moment
const langNames = Object.fromEntries(site.languages.map((l) => [l, (content[l].meta && content[l].meta.lang === l ? content[l].meta.nativeName : null) || { cs: 'Čeština', de: 'Deutsch', en: 'English', ar: 'العربية', it: 'Italiano', fr: 'Français', es: 'Español', tr: 'Türkçe' }[l]]));
const untranslated = site.languages.filter((l) => !(content[l].meta && content[l].meta.lang === l));

const SVG_FILES = {
  lamb: 'src/assets/img/cuts/lamb.svg', sheep: 'src/assets/img/cuts/sheep.svg', beef: 'src/assets/img/cuts/beef.svg', goat: 'src/assets/img/cuts/goat.svg', turkey: 'src/assets/img/cuts/turkey.svg',
  'pack-vacuum': 'src/assets/img/pack/vacuum.svg', 'pack-tray': 'src/assets/img/pack/tray.svg', 'pack-case': 'src/assets/img/pack/case.svg',
  map: 'src/assets/img/map/europe-dots.svg',
};
const svgs = {};
for (const [k, f] of Object.entries(SVG_FILES)) if (exists(f)) svgs[k] = read(f);

const css = read('src/assets/css/site.css');
const js = read('src/assets/js/site.js');
const assetVersion = crypto.createHash('sha1').update(css + js).digest('hex').slice(0, 10);

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

let count = 0;
for (const lang of site.languages) {
  for (const page of pages) {
    const ctx = makeCtx({ lang, content: content[lang], en, site, products, record, svgs, mode, assetVersion, page, langNames });
    const r = RENDERERS[page.key](ctx);
    const html = layout(ctx, { ...r, bodyClass: `p-${page.key}` });
    write(`${lang}/${page.slug ? page.slug + '/' : ''}index.html`, html);
    count++;
  }
  // The address of a page that is not shown leads on to the offer: old links, bookmarks and search results do not end at an error page
  for (const page of gone) {
    const ctx = makeCtx({ lang, content: content[lang], en, site, products, record, svgs, mode, assetVersion, page, langNames });
    const to = page.key === 'wholeLamb' && ctx.hasPage('lamb') ? 'lamb' : 'home';
    write(`${lang}/${page.slug}/index.html`, `<!doctype html>
<html lang="${lang}" dir="${ctx.dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="0; url=${ctx.url(to)}">
<title>${esc(strip(ctx.raw('meta.siteName')))}</title>
<link rel="canonical" href="${ctx.absUrl(to)}">
<link rel="icon" href="${ctx.rootFile('favicon.svg')}?v=${site.logo.v}" type="image/svg+xml">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#2e010e;color:#fcf3e5;font:1.1rem/1.6 system-ui,sans-serif}a{color:inherit}</style>
</head>
<body><p><a href="${ctx.url(to)}">${ctx.t('offer.gone.cta')}</a></p></body>
</html>
`);
  }
}

// 404 (root-relative links — served from any path)
{
  const page = { key: 'home', slug: '' };
  const ctx = makeCtx({ lang: 'en', content: en, en, site, products, record, svgs, mode: 'abs', assetVersion, page, langNames });
  const r = notFound(ctx);
  write('404.html', layout(ctx, { ...r, bodyClass: 'p-404' }));
}

// Root language chooser (x-default)
{
  const alts = site.languages.map((l) => `<link rel="alternate" hreflang="${l}" href="${site.baseUrl}/${l}/">`).join('\n');
  const rel = (p) => (mode === 'prod' ? '/' + p : p);
  const link = (l) => (mode === 'prod' ? `/${l}/` : `${l}/index.html`);
  const intro = isLimited(site) ? { title: en.offer.meta.title, description: fill(en.offer.meta.description, textVars(site, 'en', en, en)) } : en.home;
  const html = `<!doctype html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'self'; object-src 'none'; upgrade-insecure-requests">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${esc(en.chooser.title)}</title>
<meta name="description" content="${esc(intro.description)}">
<link rel="canonical" href="${site.baseUrl}/">
${alts}
<link rel="alternate" hreflang="x-default" href="${site.baseUrl}/">
<meta property="og:title" content="${esc(strip(intro.title))}">
<meta property="og:description" content="${esc(intro.description)}">
<meta property="og:image" content="${shareImage(site, 'en')}">
<meta name="theme-color" content="#2e010e">
<link rel="icon" href="${rel('favicon.svg')}?v=${site.logo.v}" type="image/svg+xml">
<link rel="icon" href="${rel('favicon-32.png')}?v=${site.logo.v}" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="${rel('apple-touch-icon.png')}?v=${site.logo.v}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300..500;1,9..144,300..400&family=Instrument+Sans:wght@400..600&family=DM+Mono&display=swap">
<link rel="stylesheet" href="${rel('assets/css/site.css')}?v=${assetVersion}">
</head>
<body data-chooser data-langs="${site.languages.join(',')}" data-mode="${mode}">
<main class="chooser">
  <div class="chooser__in">
    <h1 class="chooser__h"><img class="chooser__logo" src="${rel('assets/img/brand/stacked.svg')}?v=${site.logo.v}" width="${site.logo.sizes.stacked.w}" height="${site.logo.sizes.stacked.h}" alt="MEATELDA – Premium Halal Meat"></h1>
    <p class="chooser__tag">${esc(en.meta.tagline)}</p>
    <p class="eyebrow chooser__ask"><span>${site.languages.filter((l) => content[l].chooser && content[l].meta.lang === l).map((l) => `<bdi lang="${l}">${esc(content[l].chooser.prompt)}</bdi>`).join(' · ')}</span></p>
    <ul class="chooser__langs">${site.languages.map((l) => `<li><a href="${link(l)}" hreflang="${l}" lang="${l}" data-setlang="${l}">${esc(langNames[l])}</a></li>`).join('')}</ul>
  </div>
</main>
<script src="${rel('assets/js/site.js')}?v=${assetVersion}" defer></script>
</body>
</html>`;
  write('index.html', html);
}

// Assets
write('assets/css/site.css', css);
write('assets/js/site.js', js);
copyDir(path.join(ROOT, 'src/assets/img/brand'), path.join(OUT, 'assets/img/brand'));
copyDir(path.join(ROOT, 'src/assets/img/og'), path.join(OUT, 'assets/img/og'));
copyDir(path.join(ROOT, 'src/assets/img/photo'), path.join(OUT, 'assets/img/photo'));
if (isLimited(site)) { // the pictures of the full range (trays with beef and turkey) are not published; the earlier share addresses show the current picture
  for (const l of site.languages) fs.copyFileSync(path.join(OUT, `assets/img/og/og-offer-${l}.jpg`), path.join(OUT, `assets/img/og/og-${l}.jpg`));
  for (const f of fs.readdirSync(path.join(OUT, 'assets/img/photo'))) if (f.startsWith('hero-trays-')) fs.rmSync(path.join(OUT, 'assets/img/photo', f));
}
if (exists('src/assets/video')) copyDir(path.join(ROOT, 'src/assets/video'), path.join(OUT, 'assets/video'));
copyDir(path.join(ROOT, 'src/assets/fonts'), path.join(OUT, 'assets/fonts'));
copyDir(path.join(ROOT, 'src/static'), OUT);

// favicon.svg comes from src/static (generated by tools/logo-build.mjs)

// Manifest
write('site.webmanifest', JSON.stringify({
  name: 'MEATELDA – Premium Halal Meat', short_name: 'MEATELDA', start_url: '/', display: 'standalone', background_color: '#2e010e', theme_color: '#2e010e',
  icons: [{ src: `/icon-192.png?v=${site.logo.v}`, sizes: '192x192', type: 'image/png' }, { src: `/icon-512.png?v=${site.logo.v}`, sizes: '512x512', type: 'image/png' }, { src: `/icon-maskable-512.png?v=${site.logo.v}`, sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
}, null, 2));

// Sitemap + robots
const today = new Date().toISOString().slice(0, 10);
const urls = [];
for (const page of pages) for (const l of site.languages) {
  const loc = `${site.baseUrl}/${l}/${page.slug ? page.slug + '/' : ''}`;
  const alts = site.languages.map((x) => `    <xhtml:link rel="alternate" hreflang="${x}" href="${site.baseUrl}/${x}/${page.slug ? page.slug + '/' : ''}"/>`).join('\n');
  const def = page.key === 'home' ? `${site.baseUrl}/` : `${site.baseUrl}/${site.defaultLanguage}/${page.slug}/`;
  urls.push(`  <url>\n    <loc>${loc}</loc>\n    <lastmod>${today}</lastmod>\n${alts}\n    <xhtml:link rel="alternate" hreflang="x-default" href="${def}"/>\n  </url>`);
}
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`);
write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${site.baseUrl}/sitemap.xml\n`);

// Security & caching headers (Netlify / Cloudflare Pages format)
const fontSrc = site.fonts && site.fonts.provider === 'self' ? '' : ' https://fonts.gstatic.com';
const styleSrc = site.fonts && site.fonts.provider === 'self' ? '' : ' https://fonts.googleapis.com';
const headerHost = site.host === 'netlify' || site.host === 'cloudflare-pages'; // GitHub Pages ignores these files, so they are not published there
if (headerHost) write('_headers', `/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: SAMEORIGIN
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'${styleSrc}; font-src 'self'${fontSrc}; img-src 'self' data: blob:; connect-src 'self' https://formspree.io https://api.web3forms.com; form-action 'self' https://formspree.io https://api.web3forms.com; frame-ancestors 'self'; base-uri 'self'; object-src 'none'

/assets/css/*
  Cache-Control: public, max-age=31536000, immutable
/assets/js/*
  Cache-Control: public, max-age=31536000, immutable
/assets/img/*
  Cache-Control: public, max-age=604800
`);
if (headerHost) write('_redirects', `# Language-less shortcuts\n/quote   /en/quote/   301\n/contact /en/contact/ 301\n`);

// src/data/offer.json and the texts that quote it must agree: stop the build rather than publish a wrong price or minimum
function checkOffer() {
  const o = site.offer, bad = [];
  const species = Object.fromEntries(products.species.flatMap((s) => s.items.map((it) => [it.id, s.key])));
  const at = (c, p) => p.split('.').reduce((x, k) => (x == null ? x : x[k]), c);
  if (!['hidden', 'sold-out', 'available'].includes(o.everythingElse)) bad.push('everythingElse must be "hidden", "sold-out" or "available"');
  for (const k of ['minOrderKg', 'depositPercent']) if (!(o[k] > 0)) bad.push(`${k} is missing`);
  if (!(o.deliveryIncluded || []).length) bad.push('deliveryIncluded needs at least one country');
  for (const k of o.deliveryIncluded || []) if (!en.countries[k]) bad.push(`deliveryIncluded: unknown country "${k}"`);
  if (o.sampleCertificate && !exists('src/static/' + o.sampleCertificate)) bad.push(`sampleCertificate: src/static/${o.sampleCertificate} does not exist`);
  for (const [id, p] of Object.entries(o.products || {})) {
    if (!species[id]) { bad.push(`unknown product "${id}"`); continue; }
    // price steps: lightest weight first, the first one begins at the minimum order
    const steps = Array.isArray(p.prices) ? p.prices : bad.push(`${id}: prices must be a list (empty = by quote)`) && [];
    steps.forEach((x, i) => {
      const kg = (y) => y.fromKg ?? y.aboveKg;
      if (('fromKg' in x) === ('aboveKg' in x) || !(kg(x) > 0) || !(typeof x.perKg === 'number' && x.perKg > 0)) bad.push(`${id}: price ${i + 1} needs fromKg or aboveKg, and perKg`);
      if (i && !(kg(x) > kg(steps[i - 1]))) bad.push(`${id}: the weights in prices must rise`);
      // typing mistakes such as 1.08 or 108 instead of 10.8
      if (!(x.perKg >= 2 && x.perKg <= 50)) bad.push(`${id}: price ${i + 1} is ${x.perKg} euro per kg; expected is something between 2 and 50`);
      else if (i && !(x.perKg <= steps[i - 1].perKg && x.perKg > steps[i - 1].perKg / 2)) bad.push(`${id}: price ${i + 1} (${x.perKg}) does not fit the one before (${steps[i - 1].perKg}): a heavier order costs a little less per kg`);
    });
    if (steps.length && steps[0].fromKg !== o.minOrderKg) bad.push(`${id}: the first price must begin at minOrderKg (${o.minOrderKg})`);
    if ('soldOut' in p && typeof p.soldOut !== 'boolean') bad.push(`${id}: soldOut must be true or false`);
    for (const l of site.languages) for (const k of [`offer.names.${id}`, `offer.${species[id]}.title1`, `offer.form.${species[id]}.lead`]) if (!at(content[l], k)) bad.push(`${l}.json has no text ${k}`);
  }
  if (isLimited(site) && !(o.products || {})['goat-whole-carcass']) bad.push('goat-whole-carcass is missing: the notice at the top of every page names kid goat; keep it with "soldOut": true');
  if (isLimited(site)) for (const k of ['lambPrice', 'sheepPrice', 'weight']) if (offerVars(site, 'en')[k] == null) bad.push(`the texts quote {${k}}: set the prices of lamb-whole-carcass and sheep-whole-carcass, and lambWeightKg`);
  // the texts for a sold-out product exist for kid goat only; the lamb and sheep carcasses are what the pages, the form and the texts are about
  for (const [id, p] of Object.entries(o.products || {})) if (p.soldOut && id !== 'goat-whole-carcass') bad.push(`${id}: only goat-whole-carcass can be marked soldOut (there are no texts for another one)`);
  if (!isLimited(site)) for (const [id, p] of Object.entries(o.products || {})) if (p.soldOut) bad.push(`${id}: soldOut has no effect with everythingElse "available"; use "hidden" or "sold-out", or remove soldOut`);
  // the order form knows one product per kind of animal and works out a total for lamb and sheep
  if (isLimited(site)) {
    const ids = Object.keys(o.products || {}).filter((id) => species[id]);
    for (const k of new Set(ids.map((id) => species[id]))) if (ids.filter((id) => species[id] === k).length > 1) bad.push(`the order form takes one ${k} product at a time`);
    for (const id of ids) if (!['lamb', 'sheep'].includes(species[id]) && (o.products[id].prices || []).length) bad.push(`${id}: only lamb and sheep can have a price in the order form; use an empty list (by quote)`);
  }
  // the texts take price and minimum from offer.json; a figure typed into a text would not follow a change
  for (const l of site.languages) {
    const c = content[l], texts = JSON.stringify([c.offer, c.delivery, c.quote.aside, c.home.process, c.home.delivery]).replace(/\u00a0/g, ' ');
    for (const k of ['{lambPrice}', '{sheepPrice}', '{weight}', '{min}', '{deposit}', '{rest}', '{destinations}']) if (!texts.includes(k)) bad.push(`${l}.json never uses ${k}`);
    const typed = texts.match(/\d+[.,]\d+ ?(€|EUR|euro|يورو)|€ ?\d|\b3[., ]?000\b|\b\d+ ?(t\b|ton|tun|طن|أطنان)|\{price\}/);
    if (typed) bad.push(`${l}.json has a typed figure "${typed[0]}": use {lambPrice}, {sheepPrice} or {min}`);
  }
  if (bad.length) { console.error('src/data/offer.json and the site texts do not match:\n  - ' + bad.join('\n  - ')); process.exit(1); }
}

console.log(`Built ${count} pages (${site.languages.length} languages × ${pages.length})${gone.length ? ` + ${gone.length * site.languages.length} addresses that lead on (${gone.map((p) => p.slug).join(', ')})` : ''} + chooser + 404 → ${path.relative(ROOT, OUT)}  [assets v${assetVersion}]`);
if (Object.keys(svgs).length < Object.keys(SVG_FILES).length) console.log('Missing illustrations:', Object.keys(SVG_FILES).filter((k) => !svgs[k]).join(', '));
if (untranslated.length) console.log('Using English fallback for:', untranslated.join(', '));
