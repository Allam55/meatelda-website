#!/usr/bin/env node
// Generate the PNG brand files from the vector logo (tools/logo-build.mjs) and the hero photo (tools/photo-build.py):
// favicon-32 / apple-touch / app icons, logo PNGs and one Open Graph share image (1200×630) per language.
//   node tools/brand-assets.mjs        (requires Chrome; uses tools/render.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { siteTexts } from '../src/templates/core.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GEN = path.join(ROOT, '.scratch', 'brand-gen');
fs.mkdirSync(GEN, { recursive: true });
const site = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/site.json'), 'utf8'));
site.offer = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/offer.json'), 'utf8')); // the share images of the offer show what can be ordered now
const en = siteTexts(JSON.parse(fs.readFileSync(path.join(ROOT, 'src/content/en.json'), 'utf8')), site);
const url = (p) => pathToFileURL(path.join(ROOT, p)).href;
const BRAND = (f) => url(`src/assets/img/brand/${f}`);
const PHOTO = url('src/assets/img/photo/hero-trays-1280.jpg');
const MAROON = '#3a1216';
const FONTS = `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght,SOFT,WONK@0,9..144,300..600,0..100,0..1;1,9..144,300..500,0..100,0..1&family=Instrument+Sans:wght@400..700&family=DM+Mono:wght@400;500&family=Amiri:wght@400;700&family=IBM+Plex+Sans+Arabic:wght@400;500&display=block">`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const jobs = [];
const page = (name, w, h, body, css = '') => {
  const f = path.join(GEN, name + '.html');
  fs.writeFileSync(f, `<!doctype html><html><head><meta charset="utf-8">${FONTS}<style>*{margin:0;box-sizing:border-box}html,body{width:${w}px;height:${h}px;overflow:hidden}${css}</style></head><body>${body}</body></html>`);
  return f;
};
const out = (p) => path.join(ROOT, p);

// ---- icons: gold ME on the packaging maroon ----
const icon = (name, size, { pad = 0.16, radius = 0.22 } = {}) => page(name, size, size, `<div class="i"><img src="${BRAND('monogram.svg')}" alt=""></div>`,
  `body{background:transparent}.i{width:${size}px;height:${size}px;border-radius:${Math.round(size * radius)}px;display:grid;place-items:center;
   background:radial-gradient(120% 90% at 50% 0%,#4f1a1f 0%,${MAROON} 55%,#2a0d10 100%)}.i img{width:${Math.round(size * (1 - 2 * pad))}px;height:auto;display:block}`);
jobs.push({ in: icon('fav32', 32, { pad: 0.09, radius: 0.2 }), out: out('src/static/favicon-32.png'), w: 32, h: 32 });
jobs.push({ in: icon('apple', 180, { pad: 0.17, radius: 0 }), out: out('src/static/apple-touch-icon.png'), w: 180, h: 180 });
jobs.push({ in: icon('i192', 192, { pad: 0.17, radius: 0.22 }), out: out('src/static/icon-192.png'), w: 192, h: 192 });
jobs.push({ in: icon('i512', 512, { pad: 0.17, radius: 0.22 }), out: out('src/static/icon-512.png'), w: 512, h: 512 });
jobs.push({ in: icon('imask', 512, { pad: 0.27, radius: 0 }), out: out('src/static/icon-maskable-512.png'), w: 512, h: 512 });

// ---- logo PNGs (for documents, e-mail and the structured-data logo) ----
jobs.push({ in: page('logo512', 512, 512, `<div class="l"><img src="${BRAND('stacked-plain.svg')}" alt=""></div>`,
  `.l{width:512px;height:512px;display:grid;place-items:center;background:radial-gradient(120% 90% at 50% 0%,#4f1a1f 0%,${MAROON} 55%,#2a0d10 100%)}.l img{width:380px;height:auto}`),
  out: out('src/assets/img/brand/logo-512.png'), w: 512, h: 512 });
const lock = (name, file) => page(name, 1200, 300, `<div class="l"><img src="${BRAND(file)}" alt=""></div>`, `body{background:transparent}.l{width:1200px;height:300px;display:grid;place-items:center}.l img{width:1040px;height:auto}`);
jobs.push({ in: lock('lock-dark', 'horizontal.svg'), out: out('src/assets/img/brand/logo-horizontal-on-dark.png'), w: 1200, h: 300 });
jobs.push({ in: lock('lock-light', 'horizontal-ink.svg'), out: out('src/assets/img/brand/logo-horizontal-on-light.png'), w: 1200, h: 300 });

// ---- Open Graph share images: copy + logo on the dark side, the tray photo on the other (og-<lang>.jpg);
//      while only whole carcasses are on sale: the offer headline with a drawing of each animal that can be ordered (og-offer-<lang>.jpg);
//      run this again with --only og-offer whenever a product is sold out or back ----
const drawing = (f) => fs.readFileSync(path.join(ROOT, `src/assets/img/cuts/${f}.svg`), 'utf8').replace(/<g class="callouts">[\s\S]*?<\/g>\s*(?=<\/svg>)/, '').replace(/-clip/g, `-${f}-clip`);
const species = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/products.json'), 'utf8')).species;
const animals = species.filter((s) => s.items.some((it) => it.id in site.offer.products && !site.offer.products[it.id].soldOut)).map((s) => s.key);
for (const l of site.languages) {
  let c = en;
  const f = path.join(ROOT, `src/content/${l}.json`);
  if (fs.existsSync(f)) { try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); if (j.meta && j.meta.lang === l) c = siteTexts(j, site); } catch {} }
  const rtl = c.meta.dir === 'rtl';
  const g = (p) => p.split('.').reduce((o, k) => o && o[k], c) ?? p.split('.').reduce((o, k) => o && o[k], en);
  const side = rtl ? 'left' : 'right', toCopy = rtl ? 'to right' : 'to left';
  for (const [kind, texts] of [['og-', 'home.hero'], ['og-offer-', 'offer.hero']]) {
  const body = `<div class="og${kind === 'og-' ? '' : ' og--offer'}" dir="${rtl ? 'rtl' : 'ltr'}">
    ${kind === 'og-' ? `<div class="photo"><img src="${PHOTO}" alt=""></div>` : `<div class="animals">${animals.map(drawing).join('')}</div>`}
    <div class="copy">
      <img class="logo" src="${BRAND('horizontal.svg')}" alt="">
      <h1>${esc(g(texts + '.titleA'))}<br><em>${esc(g(texts + '.titleB'))}</em></h1>
      <div class="meta"><span class="halal"><span class="l">HALAL</span> • <b>حلال</b></span><span class="url">meatelda.com</span></div>
    </div>
  </div>`;
  const css = `body{background:#110e0c}.og{position:relative;width:1200px;height:630px;overflow:hidden;color:#efe7dc;font-family:${rtl ? "'IBM Plex Sans Arabic'" : "'Instrument Sans'"}}
  .og::before{content:'';position:absolute;inset:auto auto -40% ${rtl ? 'auto' : '-10%'};${rtl ? 'right:-10%;' : ''}width:70%;height:90%;background:radial-gradient(closest-side,rgba(224,89,42,.28),transparent);z-index:0}
  .photo{position:absolute;top:0;bottom:0;${side}:0;width:640px;z-index:1}
  .photo img{width:100%;height:100%;object-fit:cover;object-position:${rtl ? '6%' : '94%'} 50%;display:block}
  .photo::after{content:'';position:absolute;inset:0;background:linear-gradient(${toCopy},transparent 50%,rgba(17,14,12,.72) 80%,#110e0c 100%),linear-gradient(180deg,rgba(17,14,12,.35),transparent 18%,transparent 82%,rgba(17,14,12,.45))}
  .og--offer h1{font-size:${{ de: 52, ar: 56 }[l] || 60}px}.og--offer h1 em{display:block;text-wrap:balance}
  .animals{position:absolute;z-index:1;top:0;bottom:0;${side}:44px;width:440px;display:flex;flex-direction:column;justify-content:center;gap:14px;color:#efe7dc}
  .animals svg{width:100%;height:auto;display:block}.animals .outline{fill:none;stroke:currentColor;stroke-width:3;stroke-linejoin:round;stroke-linecap:round}
  .animals .detail{fill:none;stroke:currentColor;stroke-width:2;opacity:.6;stroke-linecap:round}.animals .cut,.animals .callouts{display:none}
  .copy{position:absolute;z-index:2;top:0;bottom:0;${rtl ? 'right' : 'left'}:0;width:580px;padding:54px ${rtl ? '60px' : '0'} 50px ${rtl ? '0' : '60px'};display:flex;flex-direction:column}
  .logo{height:46px;width:auto;align-self:flex-start;${rtl ? 'margin-right:auto;margin-left:0;' : ''}}
  h1{margin-top:auto;font-family:${rtl ? 'Amiri' : 'Fraunces'};font-weight:${rtl ? 700 : 330};font-size:${rtl ? 56 : 60}px;line-height:${rtl ? 1.45 : 1.0};letter-spacing:${rtl ? 0 : '-.01em'};font-optical-sizing:auto;font-variation-settings:'SOFT' 30,'WONK' 0}
  h1 em{color:#E0592A;font-style:${rtl ? 'normal' : 'italic'};font-weight:${rtl ? 700 : 300}}
  .meta{display:flex;align-items:center;justify-content:space-between;gap:20px;margin-top:30px;padding-top:20px;border-top:1px solid rgba(239,231,220,.18)}
  .halal{border:1.5px solid #c9a46a;color:#c9a46a;border-radius:99px;padding:8px 18px;font:500 16px 'DM Mono';letter-spacing:.18em;white-space:nowrap}.halal b{font-family:Amiri;font-weight:700;font-size:21px;letter-spacing:0}
  .url{font:500 17px 'DM Mono';letter-spacing:.12em;color:#a89c90}`;
  jobs.push({ in: page(kind + l, 1200, 630, body, css), out: out(`src/assets/img/og/${kind}${l}.jpg`), w: 1200, h: 630, wait: 600 });
  }
}
const jf = path.join(GEN, 'jobs.json');
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : ''; // --only og-offer: just the files whose name contains this
fs.writeFileSync(jf, JSON.stringify(jobs.filter((j) => path.basename(j.out).includes(only)).map((j) => ({ ...j, in: j.in.replace(/\\/g, '/') }))));
const r = spawnSync(process.execPath, [path.join(ROOT, 'tools/render.mjs'), '--batch', jf], { stdio: 'inherit' });
process.exit(r.status || 0);
