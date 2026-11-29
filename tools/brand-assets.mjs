#!/usr/bin/env node
// Generate favicons, app icons, logo PNGs and per-language Open Graph images (1200×630).
//   node tools/brand-assets.mjs        (requires Chrome; uses tools/render.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { markPaths } from '../src/templates/icons.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GEN = path.join(ROOT, '.scratch', 'brand-gen');
fs.mkdirSync(GEN, { recursive: true });
const site = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/site.json'), 'utf8'));
const en = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/content/en.json'), 'utf8'));
const lamb = fs.existsSync(path.join(ROOT, 'src/assets/img/cuts/lamb.svg')) ? fs.readFileSync(path.join(ROOT, 'src/assets/img/cuts/lamb.svg'), 'utf8') : '';
const FONTS = `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght,SOFT,WONK@0,9..144,300..600,0..100,0..1;1,9..144,300..500,0..100,0..1&family=Instrument+Sans:wght@400..700&family=DM+Mono:wght@400;500&family=Amiri:wght@400;700&family=IBM+Plex+Sans+Arabic:wght@400;600&display=swap">`;
const MARK = (leaf = '#A3AE8E', flame = '#E0592A') => `<svg viewBox="0 0 64 64"><path fill="${leaf}" d="${markPaths.leaf}"/><path fill="${flame}" fill-rule="evenodd" d="${markPaths.flame}"/></svg>`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const jobs = [];
const page = (name, w, h, body, css = '') => {
  const f = path.join(GEN, name + '.html');
  fs.writeFileSync(f, `<!doctype html><html><head><meta charset="utf-8">${FONTS}<style>*{margin:0;box-sizing:border-box}html,body{width:${w}px;height:${h}px;overflow:hidden}${css}</style></head><body>${body}</body></html>`);
  return f;
};
const icon = (name, size, { pad = 0.17, radius = 0.22, bg = '#110e0c' } = {}) => {
  const f = page(name, size, size, `<div class="i">${MARK()}</div>`, `body{background:transparent}.i{width:${size}px;height:${size}px;border-radius:${Math.round(size * radius)}px;background:${bg};display:grid;place-items:center}.i svg{width:${Math.round(size * (1 - 2 * pad))}px;height:${Math.round(size * (1 - 2 * pad))}px}`);
  return f;
};
const out = (p) => path.join(ROOT, p);
jobs.push({ in: icon('fav32', 32, { pad: 0.08, radius: 0.22 }), out: out('src/static/favicon-32.png'), w: 32, h: 32 });
jobs.push({ in: icon('apple', 180, { pad: 0.16, radius: 0 }), out: out('src/static/apple-touch-icon.png'), w: 180, h: 180 });
jobs.push({ in: icon('i192', 192, { pad: 0.16, radius: 0.22 }), out: out('src/static/icon-192.png'), w: 192, h: 192 });
jobs.push({ in: icon('i512', 512, { pad: 0.16, radius: 0.22 }), out: out('src/static/icon-512.png'), w: 512, h: 512 });
jobs.push({ in: icon('imask', 512, { pad: 0.27, radius: 0 }), out: out('src/static/icon-maskable-512.png'), w: 512, h: 512 });
jobs.push({ in: icon('logo512', 512, { pad: 0.2, radius: 0.5 }), out: out('src/assets/img/brand/logo-512.png'), w: 512, h: 512 });
// Horizontal logo lockups (transparent background)
const lock = (name, color, sub) => page(name, 1200, 300, `<div class="l">${MARK(name.includes('light') ? '#5E6B49' : '#A3AE8E', name.includes('light') ? '#C2441B' : '#E0592A')}<div><div class="w">MEATELDA</div><div class="s">PREMIUM MEAT</div></div></div>`, `body{background:transparent}.l{height:300px;display:flex;align-items:center;justify-content:center;gap:42px;color:${color}}.l svg{width:150px;height:150px}.w{font-family:Fraunces;font-variation-settings:'opsz' 144;font-size:104px;letter-spacing:.3em;line-height:1;margin-right:-.3em}.s{font:500 25px 'DM Mono';letter-spacing:.5em;opacity:.75;margin-top:22px}`);
jobs.push({ in: lock('lock-dark', '#efe7dc'), out: out('src/assets/img/brand/logo-horizontal-on-dark.png'), w: 1200, h: 300 });
jobs.push({ in: lock('lock-light', '#191512'), out: out('src/assets/img/brand/logo-horizontal-on-light.png'), w: 1200, h: 300 });

for (const l of site.languages) {
  let c = en;
  const f = path.join(ROOT, `src/content/${l}.json`);
  if (fs.existsSync(f)) { try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); if (j.meta && j.meta.lang === l) c = j; } catch {} }
  const rtl = c.meta.dir === 'rtl';
  const g = (p) => p.split('.').reduce((o, k) => o && o[k], c) ?? p.split('.').reduce((o, k) => o && o[k], en);
  const body = `<div class="og" dir="${rtl ? 'rtl' : 'ltr'}">
    <div class="glow"></div><div class="art">${lamb}</div>
    <div class="top"><div class="b">${MARK()}<span>MEATELDA</span></div><span class="halal">HALAL · <b>حلال</b></span></div>
    <h1>${esc(g('home.hero.titleA'))}<br><em>${esc(g('home.hero.titleB'))}</em></h1>
    <div class="bot"><span>${esc(g('home.hero.eyebrow'))}</span><span>meatelda.com</span></div>
  </div>`;
  const css = `body{background:#110e0c}.og{position:relative;width:1200px;height:630px;padding:56px 64px;color:#efe7dc;font-family:${rtl ? "'IBM Plex Sans Arabic'" : "'Instrument Sans'"};overflow:hidden;display:flex;flex-direction:column}
  .glow{position:absolute;inset:auto -10% -55% 25%;height:110%;background:radial-gradient(closest-side,rgba(224,89,42,.45),transparent)}
  .art{position:absolute;${rtl ? 'left' : 'right'}:-30px;top:150px;width:620px;opacity:.35;color:#efe7dc}.art svg{width:100%;height:auto}.art .outline{fill:none;stroke:currentColor;stroke-width:1.6}.art .cut{fill:none;stroke:currentColor;stroke-dasharray:3 3;stroke-opacity:.5}.art .detail{fill:none;stroke:currentColor;opacity:.6}.art .callout circle{fill:#E0592A}.art .callout text{display:none}
  .top{position:relative;display:flex;justify-content:space-between;align-items:center}.b{display:flex;align-items:center;gap:16px}.b svg{width:52px;height:52px}.b span{font-family:Fraunces;font-variation-settings:'opsz' 144;font-size:30px;letter-spacing:.3em}
  .halal{border:1.5px solid #c9a46a;color:#c9a46a;border-radius:99px;padding:10px 20px;font:500 18px 'DM Mono';letter-spacing:.18em}.halal b{font-family:Amiri;font-weight:400;font-size:24px;letter-spacing:0}
  h1{position:relative;margin-top:auto;font-family:${rtl ? 'Amiri' : 'Fraunces'};font-weight:${rtl ? 700 : 330};font-size:${rtl ? 74 : 82}px;line-height:${rtl ? 1.25 : 0.98};letter-spacing:${rtl ? 0 : '-.02em'};max-width:900px}
  h1 em{color:#E0592A;font-style:${rtl ? 'normal' : 'italic'};font-weight:${rtl ? 700 : 300}}
  .bot{position:relative;display:flex;justify-content:space-between;margin-top:34px;padding-top:22px;border-top:1px solid rgba(239,231,220,.18);font:500 17px 'DM Mono';letter-spacing:.14em;text-transform:uppercase;color:#a89c90}`;
  jobs.push({ in: page('og-' + l, 1200, 630, body, css), out: out(`src/assets/img/og/og-${l}.png`), w: 1200, h: 630, wait: 400 });
}
const jf = path.join(GEN, 'jobs.json');
fs.writeFileSync(jf, JSON.stringify(jobs.map((j) => ({ ...j, in: j.in.replace(/\\/g, '/') }))));
const r = spawnSync(process.execPath, [path.join(ROOT, 'tools/render.mjs'), '--batch', jf], { stdio: 'inherit' });
process.exit(r.status || 0);
