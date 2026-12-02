#!/usr/bin/env node
// Layout check: every language × page × viewport is loaded in headless Chrome and inspected for
//   - content pushed outside the viewport (clipped buttons, shifted pages, horizontal scroll)
//   - text cut off inside its own box
//   - two pieces of text drawn on top of each other
//   - lines of a heading packed so tightly that glyphs/diacritics collide
//   - a phone number or e-mail address broken over two lines
//
//   node tools/layout-check.mjs [--base http://127.0.0.1:8091] [--langs ar,de] [--pages home,quote] [--widths 390,1440] [--json out.json]
// Needs the built site served over HTTP (python -m http.server 8091 --directory dist).

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGES } from '../src/templates/core.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = {};
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const n = argv[i + 1]; opt[argv[i].slice(2)] = n && !n.startsWith('--') ? (i++, n) : true; }
const site = JSON.parse(readFileSync(path.join(ROOT, 'src/data/site.json'), 'utf8'));
const BASE = opt.base || 'http://127.0.0.1:8091';
const LANGS = opt.langs ? opt.langs.split(',') : site.languages;
const PGS = PAGES.filter((p) => !opt.pages || opt.pages.split(',').includes(p.key));
const WIDTHS = (opt.widths || '360,390,768,1024,1280,1366,1440,1536,1825,1920').split(',').map(Number);
const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean).find(existsSync);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Runs inside the page.
const PROBE = () => {
  const vw = document.documentElement.clientWidth;
  const out = [];
  const desc = (el) => { const c = (el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className) || ''; return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (c ? '.' + String(c).trim().split(/\s+/).slice(0, 3).join('.') : ''); };
  const txt = (el) => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  const styleOf = (el) => getComputedStyle(el);
  const hidden = (el) => { for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const s = styleOf(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0 || e.hasAttribute('hidden') || e.getAttribute('aria-hidden') === 'true' || e.inert) return true; } return false; };
  const fixedAnc = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) { const p = styleOf(e).position; if (p === 'fixed' || p === 'sticky') return e; } return null; };
  const srOnly = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) { const s = styleOf(e); if (s.position === 'absolute' && (parseFloat(s.width) <= 2 || s.clip !== 'auto' || s.clipPath !== 'none')) return true; } return false; };
  const inSvg = (el) => !!el.closest('svg');
  // 1. page wider than viewport
  const sw = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
  if (sw > vw + 1) out.push({ k: 'page-wider', d: `scrollWidth ${sw} > ${vw}` });
  // 2. meaningful elements outside the viewport
  const seenOff = new Set();
  for (const el of document.querySelectorAll('a,button,input,select,textarea,h1,h2,h3,h4,p,li,label,td,th,span,strong,em,summary,img,.btn,.fab,.brand')) {
    if (inSvg(el) || hidden(el) || srOnly(el)) continue;
    const r0 = el.getBoundingClientRect(); if (r0.width < 2 || r0.height < 2) continue;
    // what is actually visible: clip by ancestors that hide overflow (e.g. a photo frame during its zoom-in)
    let L = r0.left, R = r0.right;
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) { if (/hidden|clip/.test(styleOf(a).overflowX)) { const q = a.getBoundingClientRect(); L = Math.max(L, q.left); R = Math.min(R, q.right); } }
    const r = { left: L, right: R };
    if (R - L < 2) continue;
    if (r.left < -1.5 || r.right > vw + 1.5) {
      if ([...seenOff].some((p) => p.contains(el))) continue; seenOff.add(el);
      // the outermost ancestor that is itself too wide is where the layout breaks
      let cause = el; for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) { const q = e.getBoundingClientRect(); if (q.left < -1.5 || q.right > vw + 1.5) cause = e; }
      const par = cause.parentElement;
      out.push({ k: 'off-screen', d: `${desc(el)} "${txt(el)}" x ${Math.round(r.left)}..${Math.round(r.right)} of ${vw} ← ${desc(cause)} in ${par ? desc(par) + ' [' + styleOf(par).display + ']' : '-'}` });
    }
  }
  // 3. text cut off inside its own box
  for (const el of document.querySelectorAll('body *')) {
    if (inSvg(el) || !txt(el) || ![...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) continue; // only elements that hold text themselves
    const s = styleOf(el); if (s.display === 'inline') continue;
    if (hidden(el) || srOnly(el)) continue;
    const clipX = /hidden|clip/.test(s.overflowX), clipY = /hidden|clip/.test(s.overflowY);
    if (clipX && el.scrollWidth > el.clientWidth + 2 && s.textOverflow !== 'ellipsis') out.push({ k: 'text-cut', d: `${desc(el)} "${txt(el)}" needs ${el.scrollWidth}px, has ${el.clientWidth}px` });
    if (clipY && el.scrollHeight > el.clientHeight + 3 && el.clientHeight > 0 && el.clientHeight < 400) out.push({ k: 'text-cut-v', d: `${desc(el)} "${txt(el)}" needs ${el.scrollHeight}px high, has ${el.clientHeight}px` });
    if (!clipX && el.scrollWidth > el.clientWidth + 3 && el.clientWidth > 0 && /^(BUTTON|A|TD|TH|LABEL|H1|H2|H3|H4|P|LI|DIV|SPAN)$/.test(el.tagName) && el.children.length === 0) out.push({ k: 'text-spills', d: `${desc(el)} "${txt(el)}" needs ${el.scrollWidth}px, box ${el.clientWidth}px` });
  }
  // 4. text drawn over other text
  const boxes = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.nodeValue.trim()) continue; const el = n.parentElement;
    if (!el || inSvg(el) || /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|OPTION)$/.test(el.tagName) || hidden(el) || srOnly(el)) continue;
    const fa = fixedAnc(el);
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) { if (r.width < 3 || r.height < 3) continue; boxes.push({ el, fa, l: r.left, t: r.top + scrollY, r: r.right, b: r.bottom + scrollY, fs: parseFloat(styleOf(el).fontSize) }); }
  }
  boxes.sort((a, b) => a.t - b.t);
  const seenPair = new Set();
  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i];
    for (let j = i + 1; j < boxes.length && boxes[j].t < a.b; j++) {
      const b = boxes[j];
      if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el) || a.fa !== b.fa) continue;
      // shrink to the ink area (line boxes are taller than glyphs)
      const sh = (x) => { const pad = Math.max(0, (x.b - x.t - x.fs * 0.78) / 2); return { l: x.l + 1, r: x.r - 1, t: x.t + pad, b: x.b - pad }; };
      const A = sh(a), B = sh(b);
      const w = Math.min(A.r, B.r) - Math.max(A.l, B.l), h = Math.min(A.b, B.b) - Math.max(A.t, B.t);
      if (w > 3 && h > 3) {
        // inline siblings on the same line are not an overlap
        const key = desc(a.el) + '|' + desc(b.el) + '|' + txt(a.el) + '|' + txt(b.el); if (seenPair.has(key)) continue; seenPair.add(key);
        out.push({ k: 'text-overlap', d: `${desc(a.el)} "${txt(a.el)}" ✕ ${desc(b.el)} "${txt(b.el)}" (${Math.round(w)}×${Math.round(h)}px)` });
      }
    }
  }
  // 6. text drawn over a photo or logo (<img>), e.g. a headline running into the hero picture
  const imgs = [...document.querySelectorAll('img')].filter((im) => !hidden(im) && !fixedAnc(im)).map((im) => {
    const r = im.getBoundingClientRect(); let L = r.left, R = r.right, T = r.top, B = r.bottom;
    for (let a = im.parentElement; a && a !== document.documentElement; a = a.parentElement) { const st = styleOf(a); if (/hidden|clip/.test(st.overflowX + st.overflowY)) { const q = a.getBoundingClientRect(); L = Math.max(L, q.left); R = Math.min(R, q.right); T = Math.max(T, q.top); B = Math.min(B, q.bottom); } }
    return { im, l: L, r: R, t: T + scrollY, b: B + scrollY };
  }).filter((q) => q.r - q.l > 8 && q.b - q.t > 8);
  const seenImg = new Set();
  for (const x of boxes) {
    if (x.fa) continue;
    for (const q of imgs) {
      if (q.im.closest('a, button') && q.im.closest('a, button').contains(x.el)) continue;
      const w = Math.min(x.r, q.r) - Math.max(x.l, q.l), h = Math.min(x.b, q.b) - Math.max(x.t, q.t);
      if (w > 4 && h > 4) { const key = desc(x.el) + '|' + (q.im.getAttribute('src') || '').split('/').pop(); if (seenImg.has(key)) continue; seenImg.add(key); out.push({ k: 'text-on-image', d: `${desc(x.el)} "${txt(x.el)}" over img ${(q.im.getAttribute('src') || '').split('/').pop().split('?')[0]}` }); }
    }
  }
  // 7. floating WhatsApp button / phone action bar covering content on the first screen
  for (const dock of document.querySelectorAll('.wa-fab, .actionbar')) {
    if (hidden(dock)) continue; const st = styleOf(dock); if (st.display === 'none' || st.visibility === 'hidden' || +st.opacity === 0) continue;
    const d = dock.getBoundingClientRect(); if (d.width < 2) continue;
    for (const x of boxes) {
      if (x.fa || dock.contains(x.el)) continue;
      const top = x.t - scrollY, bot = x.b - scrollY;
      if (bot < 0 || top > innerHeight) continue;
      const w = Math.min(x.r, d.right) - Math.max(x.l, d.left), h = Math.min(bot, d.bottom) - Math.max(top, d.top);
      if (w > 4 && h > 4) { out.push({ k: 'dock-covers', d: `${desc(dock)} covers ${desc(x.el)} "${txt(x.el)}" on the first screen` }); break; }
    }
  }
  // 8. a phone number or e-mail address broken over two lines
  for (const el of document.querySelectorAll('.ltr, a[href^="tel:"], a[href^="mailto:"]')) {
    if (el.children.length && !el.classList.contains('ltr')) continue;
    if (hidden(el) || srOnly(el) || inSvg(el)) continue;
    range.selectNodeContents(el);
    const tops = [...range.getClientRects()].filter((r) => r.width > 2 && r.height > 2).map((r) => r.top);
    const lines = tops.filter((t, i) => tops.findIndex((u) => Math.abs(u - t) < 4) === i).length;
    if (lines > 1) out.push({ k: 'number-wrapped', d: `${desc(el)} "${txt(el)}" breaks over ${lines} lines` });
  }
  // 5. lines too tight for the script (diacritics / descenders colliding)
  for (const el of document.querySelectorAll('h1,h2,h3,.display,.h1,.h2,.h3')) {
    if (hidden(el) || inSvg(el)) continue; const s = styleOf(el); const fs = parseFloat(s.fontSize); const lh = parseFloat(s.lineHeight);
    const min = document.documentElement.lang === 'ar' ? 1.3 : 0.93;
    if (lh && lh / fs < min - 0.005 && el.getClientRects().length && el.getBoundingClientRect().height > lh * 1.5) out.push({ k: 'tight-lines', d: `${desc(el)} "${txt(el)}" line-height ${(lh / fs).toFixed(2)} (< ${min})` });
  }
  return out;
};

async function main() {
  const port = 9700 + Math.floor(Math.random() * 90);
  const userDir = mkdtempSync(path.join(tmpdir(), 'mel-layout-'));
  const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`, '--no-first-run', '--disable-extensions', 'about:blank'], { stdio: 'ignore' });
  let info;
  for (let i = 0; i < 150 && !info; i++) { try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) info = await r.json(); } catch {} if (!info) await sleep(100); }
  const ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const pending = new Map();
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } });
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });
  const problems = []; let checked = 0;
  try {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const S = (m, p) => send(m, p, sessionId);
    await S('Page.enable');
    for (const l of LANGS) for (const p of PGS) {
      const url = `${BASE}/${l}/${p.slug ? p.slug + '/' : ''}`;
      await S('Emulation.setDeviceMetricsOverride', { width: WIDTHS[0], height: 900, deviceScaleFactor: 1, mobile: WIDTHS[0] < 700 });
      await S('Page.navigate', { url });
      for (let t = 0; t < 200; t++) { const r = await S('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true }); if (r.result.value === 'complete') break; await sleep(50); }
      await S('Runtime.evaluate', { expression: 'document.fonts.ready.then(() => true)', awaitPromise: true });
      await S('Runtime.evaluate', { expression: 'document.querySelectorAll(".rv").forEach(e => e.classList.add("is-in")); document.querySelectorAll("details").forEach(d => d.open = true); true' });
      for (const w of WIDTHS) {
        await S('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 700 });
        await sleep(140);
        const r = await S('Runtime.evaluate', { expression: `(${PROBE.toString()})()`, returnByValue: true });
        checked++;
        if (r.exceptionDetails) { problems.push({ l, page: p.key, w, k: 'probe-error', d: r.exceptionDetails.text }); continue; }
        for (const x of r.result.value || []) problems.push({ l, page: p.key, w, ...x });
      }
    }
  } finally { ws.close(); proc.kill(); await sleep(300); try { rmSync(userDir, { recursive: true, force: true }); } catch {} }
  // group identical findings across widths
  const groups = new Map();
  for (const x of problems) { const key = `${x.l}|${x.page}|${x.k}|${x.d.replace(/-?\d+(\.\d+)?/g, '#')}`; if (!groups.has(key)) groups.set(key, { ...x, widths: [] }); groups.get(key).widths.push(x.w); }
  const list = [...groups.values()];
  if (opt.json) writeFileSync(opt.json, JSON.stringify(list, null, 1));
  const byKind = {}; for (const g of list) byKind[g.k] = (byKind[g.k] || 0) + 1;
  console.log(`checked ${checked} views (${LANGS.length} languages × ${PGS.length} pages × ${WIDTHS.length} widths)`);
  console.log(Object.keys(byKind).length ? Object.entries(byKind).map(([k, n]) => `${k}: ${n}`).join(' · ') : 'no layout problems found');
  for (const g of list.slice(0, +opt.max || 120)) console.log(`  [${g.l}/${g.page} @${g.widths.join(',')}] ${g.k}: ${g.d}`);
  if (list.length) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(2); });
