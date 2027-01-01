#!/usr/bin/env node
// Build every version of the MEATELDA logo from the master drawing design/logo/meatelda-logo.svg
// (ME monogram with the lamb's head, MEATELDA, PREMIUM HALAL MEAT: outlines, no font needed).
//
//   node tools/logo-build.mjs            → src/assets/img/brand/*.svg + src/data/logo.json + src/static/favicon.svg
//   node tools/logo-build.mjs --preview  → also writes .scratch/logo-sheet.html (all versions, on dark and on light)
//
// A new logo: replace the three paths in the master drawing, run this, then tools/brand-assets.mjs (app icons, share
// pictures, PNG logos) and put the new logo on the photos (tools/photo-brand.py, tools/photo-build.py).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BRAND = path.join(ROOT, 'src/assets/img/brand');
export const TITLE = 'MEATELDA – Premium Halal Meat';
const GOLD = '#f5cb83', BURGUNDY = '#2e010e';                  // gold on dark, burgundy on light ("-ink"); both measured in the logo

// ---- the three parts of the master drawing, as lists of [letter, x, y, x, y, …] with absolute M, L and C only ----
const master = fs.readFileSync(path.join(ROOT, 'design/logo/meatelda-logo.svg'), 'utf8');
const parse = (d) => d.match(/[A-Za-z][^A-Za-z]*/g).map((s) => {
  const n = (s.slice(1).match(/-?\d*\.?\d+/g) || []).map(Number);
  if (!'MLCZ'.includes(s[0]) || n.length !== { M: 2, L: 2, C: 6, Z: 0 }[s[0]]) throw new Error(`logo master: only absolute M, L, C and Z, one point set each (found "${s.slice(0, 40)}")`);
  return [s[0], ...n];
});
const part = (id) => { const m = master.match(new RegExp(`<path id="${id}" d="([^"]+)"`)); if (!m) throw new Error(`logo master: no path "${id}"`); return parse(m[1]); };
const ME = part('monogram'), WORD = part('word'), TAG = part('tagline');

// exact box of a part: end points, plus the turning points of every curve
function box(p) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, at = [0, 0];
  const put = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
  for (const [c, ...n] of p) {
    if (c === 'Z') continue;
    const end = n.slice(-2);
    if (c === 'C') for (const k of [0, 1]) {
      const [a, b, d, e] = [at[k], n[k], n[k + 2], n[k + 4]], A = e - 3 * d + 3 * b - a, B = 2 * (d - 2 * b + a), C = b - a, D = B * B - 4 * A * C;
      for (const t of Math.abs(A) < 1e-9 ? [-C / B] : D < 0 ? [] : [(-B + Math.sqrt(D)) / (2 * A), (-B - Math.sqrt(D)) / (2 * A)]) if (t > 0 && t < 1) {
        const q = [0, 1].map((j) => (1 - t) ** 3 * at[j] + 3 * (1 - t) ** 2 * t * n[j] + 3 * (1 - t) * t * t * n[j + 2] + t ** 3 * n[j + 4]); put(...q);
      }
    }
    put(...end); at = end;
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
const B = { me: box(ME), word: box(WORD), tag: box(TAG) };
const num = (v, k = 2) => { const r = +v.toFixed(k); return Object.is(r, -0) ? '0' : String(r); };
// path data of a part, scaled by s, its box starting at x, y
const draw = (p, b, s, x, y, k = 2) => p.map(([c, ...n]) => c + n.map((v, i) => num((v - (i % 2 ? b.y : b.x)) * s + (i % 2 ? y : x), k)).join(' ')).join('');

// ---- versions; sizes in the units of the drawing (MEATELDA is about 75 high) ----
const text = B.tag.y + B.tag.h - B.word.y;                     // from the top of MEATELDA to the foot of PREMIUM HALAL MEAT
const V = {};
V.monogram = { w: B.me.w, h: B.me.h, d: [draw(ME, B.me, 1, 0, 0)] };
V.wordmark = { w: B.word.w, h: B.word.h, d: [draw(WORD, B.word, 1, 0, 0)] };
V.stacked = { w: B.word.w, h: B.tag.y + B.tag.h - B.me.y, d: [[ME, B.me], [WORD, B.word], [TAG, B.tag]].map(([p, b]) => draw(p, b, 1, b.x - B.word.x, b.y - B.me.y)) }; // exactly as drawn
{ // desktop header, photos, documents: ME beside MEATELDA over PREMIUM HALAL MEAT
  const h = text * 1.16, s = h / B.me.h, x = B.me.w * s + 44, y = (h - text) / 2;
  V.horizontal = { w: x + B.word.w, h, d: [draw(ME, B.me, s, 0, 0), draw(WORD, B.word, 1, x, y), draw(TAG, B.tag, 1, x + B.tag.x - B.word.x, y + B.tag.y - B.word.y)] };
}
{ // phone header: ME beside MEATELDA
  const h = B.word.h * 1.5, s = h / B.me.h, x = B.me.w * s + 32;
  V.compact = { w: x + B.word.w, h, d: [draw(ME, B.me, s, 0, 0), draw(WORD, B.word, 1, x, (h - B.word.h) / 2)] };
}

const PAD = 2, size = (v) => ({ w: Math.round(v.w + 2 * PAD), h: Math.round(v.h + 2 * PAD) });
const svg = (v, fill) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-PAD} ${-PAD} ${num(v.w + 2 * PAD)} ${num(v.h + 2 * PAD)}" width="${size(v).w}" height="${size(v).h}" role="img" aria-label="${TITLE}"><title>${TITLE}</title><path fill="${fill}" fill-rule="evenodd" d="${v.d.join('')}"/></svg>\n`;
fs.mkdirSync(BRAND, { recursive: true });
const files = [];
for (const [name, v] of Object.entries(V)) for (const [end, fill] of [['', GOLD], ['-ink', BURGUNDY]]) { files.push(`${name}${end}.svg`); fs.writeFileSync(path.join(BRAND, `${name}${end}.svg`), svg(v, fill)); }
// favicon: gold ME on the burgundy of the logo
const S = 64, inner = S * 0.84, s = inner / B.me.w;
fs.writeFileSync(path.join(ROOT, 'src/static/favicon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}"><rect width="${S}" height="${S}" rx="12" fill="${BURGUNDY}"/><path fill="${GOLD}" fill-rule="evenodd" d="${draw(ME, B.me, s, (S - inner) / 2, (S - B.me.h * s) / 2)}"/></svg>\n`);
// for the templates: sizes of all versions, and the outlines drawn directly in a page
const inline = (k) => ({ viewBox: `0 0 ${num(V[k].w)} ${num(V[k].h)}`, d: V[k].d.join('') });
fs.writeFileSync(path.join(ROOT, 'src/data/logo.json'), JSON.stringify({ sizes: Object.fromEntries(Object.entries(V).map(([k, v]) => [k, size(v)])), wordmark: inline('wordmark') }) + '\n');
console.log(`wrote ${files.length} SVGs, favicon.svg and logo.json;`, Object.entries(V).map(([k, v]) => `${k} ${size(v).w}×${size(v).h}`).join(', '));

if (process.argv.includes('--preview')) {
  const img = (f, h) => `<img src="${pathToFileURL(path.join(BRAND, f)).href}" height="${h}">`, fav = (h) => `<img src="${pathToFileURL(path.join(ROOT, 'src/static/favicon.svg')).href}" height="${h}">`;
  fs.mkdirSync(path.join(ROOT, '.scratch'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, '.scratch/logo-sheet.html'), `<!doctype html><meta charset="utf-8"><style>body{margin:0;width:1600px;background:${BURGUNDY}}section{display:flex;gap:44px;align-items:center;padding:30px 40px}.l{background:#f9f6ec}img{display:block}</style>
<section>${img('stacked.svg', 300)}${img('monogram.svg', 150)}${fav(128)}${fav(64)}${fav(32)}${fav(16)}</section>
<section>${img('horizontal.svg', 46)}${img('horizontal.svg', 40)}${img('compact.svg', 26)}${img('compact.svg', 22)}${img('compact.svg', 18)}</section>
<section class="l">${img('horizontal-ink.svg', 46)}${img('compact-ink.svg', 26)}${img('stacked-ink.svg', 200)}${img('monogram-ink.svg', 60)}${img('wordmark-ink.svg', 40)}</section>`);
  console.log('preview: .scratch/logo-sheet.html');
}
