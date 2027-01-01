#!/usr/bin/env node
// Layout check: every language × page × viewport is loaded in headless Chrome and inspected for
//   - content pushed outside the viewport (clipped buttons, shifted pages, horizontal scroll)
//   - text cut off inside its own box
//   - two pieces of text drawn on top of each other
//   - the tails of letters (long in Arabic) reaching into a badge, a button or other text below or above
//   - lines of a heading packed so tightly that glyphs/diacritics collide
//   - a phone number, e-mail address or quote reference broken over two lines
//   - a word broken in the middle over two lines (a soft-hyphen break is fine)
//   - text running past the edge of a box that cuts it off (overflow hidden, or a mask like the weight record's torn edge)
//   - text whose colour is too close to its background to read (e.g. dark button text on a dark card)
//   - the floating WhatsApp button / phone action bar sitting on text at the end of a page, where it can't scroll away
// The quote page is also checked with kilograms filled in (the estimate, and the trial-order note), and with each result
// card shown (what a customer sees after sending the form), the way site.js shows it and with a sample reference number.
//
//   node tools/layout-check.mjs [--base http://127.0.0.1:8091] [--langs ar,de] [--pages home,quote] [--widths 390,1440] [--contrast 3] [--fonts android|apple|brand] [--json out.json]
// --fonts: check with other letters than this computer's. A visitor whose browser does not get the site's own fonts sees the fonts of
//   their device, and those are wider on phones than on Windows: android = Noto Serif, Roboto, Roboto Mono; apple = stand-ins at least as
//   wide as Iowan Old Style, San Francisco and SF Mono; brand = the site's own Fraunces, Instrument Sans, DM Mono. Needs internet.
// Needs the built site served over HTTP (python -m http.server 8091 --directory dist).

import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync, readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sitePages } from '../src/templates/core.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = {};
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const n = argv[i + 1]; opt[argv[i].slice(2)] = n && !n.startsWith('--') ? (i++, n) : true; }
const data = (f) => JSON.parse(readFileSync(path.join(ROOT, 'src/data', f), 'utf8'));
const site = { ...data('site.json'), offer: data('offer.json') };
const BASE = opt.base || 'http://127.0.0.1:8091';
const LANGS = opt.langs ? opt.langs.split(',') : site.languages;
const PGS = sitePages(site, data('products.json')).filter((p) => !opt.pages || opt.pages.split(',').includes(p.key));
const WIDTHS = (opt.widths || '320,360,390,768,1024,1280,1366,1440,1536,1825,1920').split(',').map(Number); // 320: the narrowest phones, and a desktop zoomed to 400%
const MIN_CONTRAST = +opt.contrast || 3; // below this the text is treated as unreadable (WCAG's floor for large text)
const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean).find(existsSync);
const FONT_SETS = {
  android: { css: 'family=Noto+Serif:ital,wght@0,300..600;1,300..500&family=Roboto:wght@400..700&family=Roboto+Mono:wght@400;500', display: 'Noto Serif', body: 'Roboto', mono: 'Roboto Mono' },
  apple: { css: 'family=Gelasio:ital,wght@0,400..600;1,400..500&family=Inter:wght@400..700&family=Roboto+Mono:wght@400;500', display: 'Gelasio', body: 'Inter', mono: 'Roboto Mono' },
  brand: { css: 'family=Fraunces:ital,opsz,wght,SOFT,WONK@0,9..144,300..600,0..100,0..1;1,9..144,300..500,0..100,0..1&family=Instrument+Sans:wght@400..700&family=DM+Mono:wght@400;500', display: 'Fraunces', body: 'Instrument Sans', mono: 'DM Mono' },
};
const FONTS = opt.fonts ? FONT_SETS[opt.fonts] : null;
if (opt.fonts && !FONTS) { console.error(`--fonts must be one of: ${Object.keys(FONT_SETS).join(', ')}`); process.exit(2); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Runs inside the page. mode 'end': only the check for the docked buttons at the end of the page.
const PROBE = (mode) => {
  const vw = document.documentElement.clientWidth;
  const out = [];
  const desc = (el) => { const c = (el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className) || ''; return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (c ? '.' + String(c).trim().split(/\s+/).slice(0, 3).join('.') : ''); };
  const txt = (el) => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  const styleOf = (el) => getComputedStyle(el);
  const hidden = (el) => { for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const s = styleOf(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0 || e.hasAttribute('hidden') || e.getAttribute('aria-hidden') === 'true' || e.inert) return true; } return false; };
  const fixedAnc = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) { const p = styleOf(e).position; if (p === 'fixed' || p === 'sticky') return e; } return null; };
  const srOnly = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) { const s = styleOf(e); if (s.position === 'absolute' && (parseFloat(s.width) <= 2 || s.clip !== 'auto' || s.clipPath !== 'none')) return true; } return false; };
  const inSvg = (el) => !!el.closest('svg');
  // 10. scrolled to the very end: the floating WhatsApp button / phone action bar must not sit on text, which could
  //     not scroll out from under it any more (e.g. the footer's last line)
  if (mode === 'end') {
    if (Math.abs(scrollY + innerHeight - document.documentElement.scrollHeight) > 4) return out; // the page cannot scroll to its end
    const range = document.createRange();
    for (const dock of document.querySelectorAll('.wa-fab, .actionbar')) {
      const st = styleOf(dock); if (st.display === 'none' || st.visibility === 'hidden' || +st.opacity < 0.05) continue;
      const d = dock.getBoundingClientRect(); if (d.width < 2 || d.height < 2) continue;
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const el = n.parentElement;
        if (!n.nodeValue.trim() || !el || dock.contains(el) || inSvg(el) || /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|OPTION)$/.test(el.tagName) || hidden(el) || srOnly(el) || fixedAnc(el)) continue;
        range.selectNodeContents(n);
        const hit = [...range.getClientRects()].find((r) => Math.min(r.right, d.right) - Math.max(r.left, d.left) > 2 && Math.min(r.bottom, d.bottom) - Math.max(r.top, d.top) > 2);
        if (hit) out.push({ k: 'dock-covers-end', d: `${desc(dock)} covers ${desc(el)} "${txt(el)}" at the end of the page` });
      }
    }
    return out;
  }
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
    for (const r of range.getClientRects()) { if (r.width < 3 || r.height < 3) continue; boxes.push({ n, el, fa, l: r.left, t: r.top + scrollY, r: r.right, b: r.bottom + scrollY, fs: parseFloat(styleOf(el).fontSize) }); }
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
  // 4b. the letters themselves: each line that comes close to a badge, a button or other text is drawn on a canvas, and its ink is compared
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
  const inkOf = (x) => { // the drawn line: which points are ink, in page coordinates
    if (x.ink) return x.ink;
    const st = styleOf(x.el), R = document.createRange(), mid = (x.t + x.b) / 2 - scrollY; let from = -1, to = -1;
    for (const m of x.n.nodeValue.matchAll(/\S+/g)) { R.setStart(x.n, m.index); R.setEnd(x.n, m.index + m[0].length); if ([...R.getClientRects()].some((q) => q.top <= mid && q.bottom >= mid && q.right > x.l - 1 && q.left < x.r + 1)) { if (from < 0) from = m.index; to = m.index + m[0].length; } }
    if (from < 0) return (x.ink = null);
    let t = x.n.nodeValue.slice(from, to).replace(/\s+/g, ' '); if (st.textTransform === 'uppercase') t = t.toLocaleUpperCase(document.documentElement.lang);
    const pad = Math.ceil(x.fs), W = Math.ceil(x.r - x.l) + 2 * pad, H = Math.ceil(x.b - x.t) + 2 * pad, k = 2;
    cv.width = W * k; cv.height = H * k; cx.scale(k, k); cx.font = `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`; cx.direction = st.direction; cx.textAlign = 'left'; cx.textBaseline = 'alphabetic';
    if ('letterSpacing' in cx) cx.letterSpacing = st.letterSpacing === 'normal' ? '0px' : st.letterSpacing;
    const m = cx.measureText(t), base = pad + (x.b - x.t - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent;
    cx.fillText(t, pad, base); const d = cx.getImageData(0, 0, cv.width, cv.height).data, w = cv.width, h = cv.height;
    return (x.ink = { at: (px, py) => { const i = Math.round((px - x.l + pad) * k), j = Math.round((py - x.t + pad) * k); return i >= 0 && j >= 0 && i < w && j < h && d[(j * w + i) * 4 + 3] > 110; } });
  };
  const near = (x) => ({ l: x.l, r: x.r, t: x.t - x.fs * 0.3, b: x.b + x.fs * 0.3 });
  const points = (a, L, R, T, B, other) => { const ink = inkOf(a); if (!ink) return 0; let c = 0; for (let py = T; py < B; py += 0.5) for (let px = L; px < R; px += 0.5) if (ink.at(px, py) && (!other || other(px, py))) c++; return c; };
  const badges = [...document.querySelectorAll('body *')].filter((e) => { if (inSvg(e) || /^(IMG|SVG|VIDEO|SCRIPT|STYLE)$/i.test(e.tagName)) return false; const q = e.getBoundingClientRect(); if (q.width < 12 || q.height < 10 || q.height > 90 || q.width > 460) return false; const s = styleOf(e); const bg = /rgba?\(([^)]+)\)/.exec(s.backgroundColor), al = bg ? +(bg[1].split(',')[3] ?? 1) : 0; return (al > 0.2 || (parseFloat(s.borderTopWidth) >= 1 && parseFloat(s.borderBottomWidth) >= 1 && !/, 0\)$/.test(s.borderTopColor))) && !hidden(e) && !srOnly(e); }).map((e) => { const q = e.getBoundingClientRect(); return { e, fa: fixedAnc(e), l: q.left, r: q.right, t: q.top + scrollY, b: q.bottom + scrollY }; });
  const seenInk = new Set();
  const tail = (a, what, c) => { const key = desc(a.el) + '|' + what; if (seenInk.has(key)) return; seenInk.add(key); out.push({ k: 'letters-covered', d: `${desc(a.el)} "${txt(a.el)}" reaches into ${what} (${c} points)` }); };
  for (const a of boxes) {
    const A = near(a);
    for (const q of badges) {
      if (q.fa !== a.fa || q.e.contains(a.el) || a.el.contains(q.e) || q.b < A.t || q.t > A.b || q.r < A.l || q.l > A.r) continue;
      const c = points(a, Math.max(a.l - 2, q.l), Math.min(a.r + 2, q.r), Math.max(A.t, q.t), Math.min(A.b, q.b)); if (c > 1) tail(a, `${desc(q.e)} "${txt(q.e)}"`, c);
    }
  }
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length && boxes[j].t < boxes[i].b + boxes[i].fs * 0.3; j++) {
    const a = boxes[i], b = boxes[j]; if (a.el === b.el || a.fa !== b.fa || a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const A = near(a), B = near(b), L = Math.max(a.l, b.l) - 1, R = Math.min(a.r, b.r) + 1, T = Math.max(A.t, B.t), D = Math.min(A.b, B.b); if (R - L < 2 || D - T < 1) continue;
    const ib = inkOf(b); if (!ib) continue; const c = points(a, L, R, T, D, (px, py) => ib.at(px, py)); if (c > 1) tail(a, `${desc(b.el)} "${txt(b.el)}"`, c);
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
  // 8. a phone number, e-mail address or quote reference broken over two lines
  for (const el of document.querySelectorAll('.ltr, a[href^="tel:"], a[href^="mailto:"], [data-ref]')) {
    if (el.children.length && !el.classList.contains('ltr')) continue;
    if (hidden(el) || srOnly(el) || inSvg(el)) continue;
    range.selectNodeContents(el);
    const tops = [...range.getClientRects()].filter((r) => r.width > 2 && r.height > 2).map((r) => r.top);
    const lines = tops.filter((t, i) => tops.findIndex((u) => Math.abs(u - t) < 4) === i).length;
    if (lines > 1) out.push({ k: 'number-wrapped', d: `${desc(el)} "${txt(el)}" breaks over ${lines} lines` });
  }
  // 11. a word broken in the middle over two lines ("Datenschutzerkl|ärung"); a break at a soft hyphen is proper hyphenation.
  //     Text marked aria-hidden is still on screen, so it is checked here too.
  // 12. text running past the edge of a box that cuts it off: overflow hidden/clip, or a CSS mask such as the weight
  //     record's torn-paper edge (a whole column of the table could vanish there without the page getting any wider)
  {
    const SHY = String.fromCharCode(0xad);
    const shown = (el) => { for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const s = styleOf(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0 || e.hasAttribute('hidden')) return false; } return true; };
    const clips = new Map();
    const clipOf = (e) => {
      if (clips.has(e)) return clips.get(e);
      const s = styleOf(e); let c = null;
      const masked = (s.maskImage && s.maskImage !== 'none') || (s.webkitMaskImage && s.webkitMaskImage !== 'none');
      if ((masked || /hidden|clip/.test(s.overflowX)) && s.textOverflow !== 'ellipsis') {
        const q = e.getBoundingClientRect();
        c = masked ? { l: q.left, r: q.right } : { l: q.left + parseFloat(s.borderLeftWidth), r: q.right - parseFloat(s.borderRightWidth) };
      }
      clips.set(e, c); return c;
    };
    const wordRe = new RegExp('[\\p{L}\\p{M}\\p{N}' + SHY + ']{2,}', 'gu');
    const lineOf = (n, i) => { range.setStart(n, i); range.setEnd(n, i + 1); const r = [...range.getClientRects()].filter((q) => q.width > 0.3).pop(); return r ? r.top : null; };
    const seenW = new Set(), seenK = new Set();
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      const el = n.parentElement;
      if (!n.nodeValue.trim() || !el || inSvg(el) || /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|OPTION|TEXTAREA)$/.test(el.tagName) || srOnly(el) || !shown(el)) continue;
      wordRe.lastIndex = 0; let m;
      while ((m = wordRe.exec(n.nodeValue))) {
        range.setStart(n, m.index); range.setEnd(n, m.index + m[0].length);
        if (new Set([...range.getClientRects()].filter((q) => q.width > 0.5).map((q) => Math.round(q.top))).size < 2) continue; // on one line
        let prev = null, afterShy = false, broken = false;
        for (let i = m.index; i < m.index + m[0].length && !broken; i++) {
          if (n.nodeValue[i] === SHY) { afterShy = true; continue; }
          const top = lineOf(n, i); if (top === null) continue;
          if (prev !== null && Math.abs(top - prev) > 2 && !afterShy) broken = true;
          prev = top; afterShy = false;
        }
        const word = m[0].split(SHY).join('');
        if (broken && !seenW.has(desc(el) + '|' + word)) { seenW.add(desc(el) + '|' + word); out.push({ k: 'word-broken', d: `${desc(el)} "${word}" breaks mid-word${styleOf(el).hyphens === 'auto' ? ' (hyphens: auto, but no hyphenation happened)' : ''}` }); }
      }
      range.selectNodeContents(n);
      for (const q of range.getClientRects()) {
        if (q.width < 2 || q.height < 2) continue;
        for (let a = el; a && a !== document.body; a = a.parentElement) {
          const c = clipOf(a); if (!c) continue;
          const by = Math.max(c.l - q.left, q.right - c.r);
          if (by > 1.5) { const key = desc(a) + '|' + desc(el); if (!seenK.has(key)) { seenK.add(key); out.push({ k: 'text-clipped', d: `${desc(el)} "${txt(el)}" runs ${Math.round(by)}px past the edge of ${desc(a)}, which cuts it off` }); } break; }
        }
      }
    }
  }
  // 9. text too close to its background colour to read (e.g. dark button text on a dark card)
  {
    const MIN = Number('__MIN_CONTRAST__') || 3;
    const cv = document.createElement('canvas'); cv.width = cv.height = 1;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    const memo = new Map();
    const rgba = (c) => { if (memo.has(c)) return memo.get(c); cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const p = cx.getImageData(0, 0, 1, 1).data; const v = [p[0], p[1], p[2], p[3] / 255]; memo.set(c, v); return v; };
    const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
    // the colour behind an element: its own and its ancestors' background colours, stacked; unknown (null) over a picture or gradient
    const behind = (el) => {
      const layers = [];
      for (let e = el; e; e = e.parentElement) {
        const s = styleOf(e);
        if (s.backgroundImage && s.backgroundImage !== 'none') return null;
        const c = rgba(s.backgroundColor);
        if (c[3] > 0) { layers.push(c); if (c[3] >= 0.99) break; }
      }
      let base = [255, 255, 255];
      for (let i = layers.length - 1; i >= 0; i--) { const c = layers[i]; base = [0, 1, 2].map((j) => c[3] * c[j] + (1 - c[3]) * base[j]); }
      return base;
    };
    const seenC = new Set();
    for (const x of boxes) {
      const el = x.el; if (seenC.has(el)) continue; seenC.add(el);
      if (el.closest('input, select, textarea, :disabled, [aria-disabled="true"]')) continue;
      const s = styleOf(el);
      if (s.backgroundClip === 'text' || s.webkitBackgroundClip === 'text') continue;
      const fill = s.webkitTextFillColor || s.color; const fg = rgba(fill); if (fg[3] < 0.05) continue;
      // a photo under the text (not an ancestor's background) makes the colour behind it unknown
      if (imgs.some((q) => Math.min(x.r, q.r) - Math.max(x.l, q.l) > 2 && Math.min(x.b, q.b) - Math.max(x.t, q.t) > 2)) continue;
      const bg = behind(el); if (!bg) continue;
      let a = fg[3]; for (let e = el; e && e !== document.documentElement; e = e.parentElement) a *= +styleOf(e).opacity;
      const eff = [0, 1, 2].map((j) => a * fg[j] + (1 - a) * bg[j]);
      const L1 = lum(eff), L2 = lum(bg), ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      if (ratio < MIN) out.push({ k: 'low-contrast', d: `${desc(el)} "${txt(el)}" ${ratio.toFixed(2)}:1 (${fill} on rgb(${bg.map(Math.round).join(', ')}))` });
    }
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
  // under load Windows can hold a test browser's folder for a while after it has stopped: folders of earlier checks (over an hour old) go now
  for (const n of readdirSync(tmpdir())) if (/^mel-(layout|audit|render|logo)-[A-Za-z0-9]{6}$/.test(n)) { const d = path.join(tmpdir(), n); try { if (Date.now() - statSync(d).mtimeMs > 3600e3) rmSync(d, { recursive: true, force: true }); } catch {} }
  // port 0: Chrome takes a free one and writes it into its profile folder, so several checks can run side by side
  const userDir = mkdtempSync(path.join(tmpdir(), 'mel-layout-'));
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${userDir}`, '--no-first-run', '--disable-extensions', 'about:blank'], { stdio: 'ignore' });
  let info;
  for (let i = 0; i < 150 && !info; i++) { try { const [port] = readFileSync(path.join(userDir, 'DevToolsActivePort'), 'utf8').split('\n'); const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) info = await r.json(); } catch {} if (!info) await sleep(100); }
  const ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const pending = new Map();
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } });
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });
  const problems = []; let checked = 0, extra = 0;
  const probe = (mode) => `(${PROBE.toString().replace('__MIN_CONTRAST__', String(MIN_CONTRAST))})(${mode ? JSON.stringify(mode) : ''})`;
  try {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const S = (m, p) => send(m, p, sessionId);
    await S('Page.enable');
    const resize = (w) => S('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 700 });
    // Wait until the page is at rest: at least three drawn frames, so that everything that reacts to a new size or scroll position has done so.
    // Fade-ins and other finite transitions are put straight to their end; endless decorations are paused (they only cost computing time).
    const settle = () => S('Runtime.evaluate', { awaitPromise: true, expression: `(async () => { const frame = () => new Promise((r) => { const k = setTimeout(r, 150); requestAnimationFrame(() => { clearTimeout(k); r(); }); });
      for (let i = 0; i < 9; i++) { document.documentElement.getBoundingClientRect(); let open = 0;
        for (const a of document.getAnimations()) { const t = a.effect && a.effect.getComputedTiming(); if (!t) continue; if (!Number.isFinite(t.endTime)) { if (a.playState === 'running') a.pause(); } else if (a.playState !== 'finished') { open++; try { a.finish(); } catch {} } }
        if (i > 2 && !open) break; await frame(); } })()` });
    const run = async (l, page, w, mode) => {
      const r = await S('Runtime.evaluate', { expression: probe(mode), returnByValue: true });
      if (r.exceptionDetails) { problems.push({ l, page, w, k: 'probe-error', d: (r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text }); return; }
      for (const x of r.result.value || []) problems.push({ l, page, w, ...x });
    };
    for (const l of LANGS) for (const p of PGS) {
      const url = `${BASE}/${l}/${p.slug ? p.slug + '/' : ''}`;
      await resize(WIDTHS[0]);
      // load the page; again if the local server dropped the stylesheet, the script or a picture (it can, when several checks run at once)
      for (let attempt = 0; ; attempt++) {
        await S('Page.navigate', { url });
        for (let t = 0; t < 200; t++) { const r = await S('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true }); if (r.result.value === 'complete') break; await sleep(50); }
        const loaded = await S('Runtime.evaluate', { expression: 'getComputedStyle(document.documentElement).getPropertyValue("--ink").trim() !== "" && performance.getEntriesByType("resource").every((e) => !e.name.startsWith(location.origin) || (e.responseStatus >= 200 && e.responseStatus < 400))', returnByValue: true });
        if (loaded.result.value) break;
        if (attempt === 7) { problems.push({ l, page: p.key, w: 0, k: 'not-loaded', d: 'the page never loaded completely, so its result does not count' }); break; }
        await sleep(300);
      }
      await S('Runtime.evaluate', { expression: 'document.fonts.ready.then(() => true)', awaitPromise: true });
      if (FONTS && l !== 'ar') { // the Arabic pages always get all their fonts
        const set = await S('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `(async () => { const F = ${JSON.stringify(FONTS)};
          await new Promise((ok) => { const k = document.createElement('link'); k.rel = 'stylesheet'; k.href = 'https://fonts.googleapis.com/css2?' + F.css + '&display=block'; k.onload = k.onerror = ok; document.head.append(k); });
          const st = document.createElement('style'); st.textContent = ':root { --f-display: "' + F.display + '", serif; --f-body: "' + F.body + '", sans-serif; --f-mono: "' + F.mono + '", monospace; }'; document.head.append(st);
          document.documentElement.getBoundingClientRect(); await new Promise((r) => setTimeout(r, 60)); await document.fonts.ready;
          const got = new Set([...document.fonts].filter((x) => x.status === 'loaded').map((x) => x.family.replace(/["']/g, ''))); return [F.display, F.body, F.mono].filter((x) => !got.has(x)).join(', '); })()` });
        if (set.exceptionDetails || set.result.value) problems.push({ l, page: p.key, w: 0, k: 'not-loaded', d: `test fonts missing (${set.result.value || 'error'}), so this result does not count` });
      }
      await S('Runtime.evaluate', { expression: 'document.querySelectorAll(".rv").forEach(e => e.classList.add("is-in")); document.querySelectorAll("details").forEach(d => d.open = true); document.querySelectorAll("canvas").forEach((c) => c.remove()); true' }); // canvas: the sparks behind the headline, no text in them
      await settle();
      for (const w of WIDTHS) { await resize(w); await settle(); await run(l, p.key, w); checked++; }
      // the order form filled in: kid goat, a custom delivery quote, below the minimum, every error text at once, then a large order with its total
      if (p.key === 'quote') for (const [state, product, kg, country] of [['kid-goat', 'goat', '800', 'AT'], ['delivery-quote', 'lamb', '3000', 'AT'], ['below-minimum', 'lamb', '400', 'DE'], ['all-errors', 'lamb', '400', 'DE'], ['large-order', 'lamb', '12750.5', 'DE']]) {
        const filled = await S('Runtime.evaluate', { returnByValue: true, expression: `(() => { const f = document.querySelector('form[data-order]'); if (!f) return 'full range';
          const r = f.querySelector('input[name="product"][value="${product}"]'); if (!r || r.disabled) return 'not on sale';
          r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); f.elements.country.value = '${country}'; f.elements.kg.value = '${kg}'; f.elements.kg.dispatchEvent(new Event('input', { bubbles: true }));
          const bad = ${state === 'all-errors'}; f.querySelectorAll('.field').forEach((x) => x.classList.toggle('is-invalid', bad && !!x.querySelector('.field__err'))); const sum = f.querySelector('[data-errsum]'); sum.hidden = !bad; if (bad) sum.textContent = f.querySelector('[data-calc-warn]').textContent;
          return ''; })()` });
        if (filled.result.value === 'full range') break; // that form has no kilogram field
        if (filled.result.value) continue;
        if (filled.exceptionDetails) { problems.push({ l, page: p.key, w: 0, k: 'probe-error', d: `order form could not be filled in (${state})` }); continue; }
        for (const w of WIDTHS) { await resize(w); await settle(); await run(l, `${p.key}+${state}`, w); extra++; }
      }
      // what a customer sees after sending the quote form: each result card in turn, shown the way site.js shows it
      // (with a sample reference number; the "ready to send" card keeps the form below it, a successful send hides the form)
      for (const tpl of p.key === 'quote' ? ['fallback', 'success'] : []) {
        const shown = await S('Runtime.evaluate', { expression: `(() => { const box = document.querySelector('[data-quote-result]'), t = document.getElementById('tpl-${tpl}'), form = document.querySelector('form[data-quote]'); if (!box || !t) return false; box.innerHTML = t.innerHTML; box.hidden = false; const ref = box.querySelector('[data-ref]'); if (ref) ref.textContent = 'MEL-' + new Date().toISOString().slice(2, 10).replace(/-/g, '') + '-K7QX'; if (form) form.hidden = ${tpl === 'success'}; return true; })()`, returnByValue: true });
        if (!shown.result.value) { problems.push({ l, page: p.key, w: 0, k: 'probe-error', d: `result card tpl-${tpl} not found` }); continue; }
        for (const w of WIDTHS) { await resize(w); await settle(); await run(l, `${p.key}+${tpl}-card`, w); extra++; }
      }
      if (p.key === 'quote') await S('Runtime.evaluate', { expression: `(() => { const box = document.querySelector('[data-quote-result]'), form = document.querySelector('form[data-quote]'); if (box) { box.innerHTML = ''; box.hidden = true; } if (form) form.hidden = false; return true; })()` }); // back to the form for the end-of-page check
      // the end of the page, after the floating WhatsApp button / phone action bar have appeared
      for (const w of WIDTHS) {
        await resize(w);
        await S('Runtime.evaluate', { expression: 'scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }); true' });
        await settle(); // the button / bar appear on the next observer callback, then fade in
        await run(l, `${p.key}@end`, w, 'end'); extra++;
      }
    }
  } finally { ws.close(); if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); else proc.kill(); for (let i = 0; i < 60 && existsSync(userDir); i++) { try { rmSync(userDir, { recursive: true, force: true }); } catch {} if (existsSync(userDir)) await sleep(200); } } // Windows lets go of the files only when the browser has really stopped
  // group identical findings across widths
  const groups = new Map();
  for (const x of problems) { const key = `${x.l}|${x.page}|${x.k}|${x.d.replace(/-?\d+(\.\d+)?/g, '#')}`; if (!groups.has(key)) groups.set(key, { ...x, widths: [] }); groups.get(key).widths.push(x.w); }
  const list = [...groups.values()];
  if (opt.json) writeFileSync(opt.json, JSON.stringify(list, null, 1));
  const byKind = {}; for (const g of list) byKind[g.k] = (byKind[g.k] || 0) + 1;
  console.log(`checked ${checked} views (${LANGS.length} languages × ${PGS.length} pages × ${WIDTHS.length} widths) + ${extra} end-of-page and quote-result views`);
  console.log(Object.keys(byKind).length ? Object.entries(byKind).map(([k, n]) => `${k}: ${n}`).join(' · ') : 'no layout problems found');
  for (const g of list.slice(0, +opt.max || 120)) console.log(`  [${g.l}/${g.page} @${g.widths.join(',')}] ${g.k}: ${g.d}`);
  if (list.length) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(2); });
