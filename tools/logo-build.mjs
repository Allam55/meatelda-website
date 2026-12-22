#!/usr/bin/env node
// Build the MEATELDA logo set as font-free vector SVG.
//
// The lettering is Cinzel (OFL, a Trajan-style Roman capital that matches the packaging logo) and Amiri (OFL)
// for حلال. Headless Chrome renders each part large on a canvas, and the outlines are traced back into vector
// paths here, so the finished SVGs need no web font anywhere (favicon, share images, emails, print).
// The "ME" monogram is a ligature: the M's right leg is removed and the E's upright takes its place.
//
//   node tools/logo-build.mjs            → src/assets/img/brand/*.svg + src/data/logo.json + favicon.svg
//   node tools/logo-build.mjs --preview  → also writes .scratch/logo-sheet.html (all lockups, dark + light)

import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, d) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : d; };
const TRY = arg('out', '');                                     // --out DIR: write a trial set there instead of the site
const BRAND = TRY ? path.resolve(TRY) : path.join(ROOT, 'src/assets/img/brand');
const PREVIEW = process.argv.includes('--preview');
const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].filter(Boolean).find(existsSync);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- design constants (units: the MEATELDA cap height is 100) ----
const CFG = {
  weightMono: +arg('mono-weight', 850), weightWord: 600, weightTag: 700,
  // ME monogram geometry, measured from the packaging label (fractions of the cap height)
  monoAngle: +arg('mono-angle', 55),         // both V strokes, degrees from horizontal
  monoThick: +arg('mono-thick', 0.22),       // thick down-stroke weight
  monoThin: +arg('mono-thin', 0.082),        // thin up-stroke weight
  monoStart: +arg('mono-start', -0.035),     // thick stroke's left edge at the top, relative to the leg
  monoJoin: +arg('mono-join', 0.18),         // thin stroke meets the E's upright this far below the top
  monoOvershoot: 0.012, monoSerif: 0.16, monoFoot: 0.12,   // V point below the baseline; leg foot-serif reach and height
  wordSpacing: 0.07, tagSpacing: 0.42,       // letter-spacing in em
  monoH: 173,                                // stacked lockup: ME height (packaging ratio ≈ 1.73 × cap height)
  tagH: 31,                                  // PREMIUM MEAT cap height
  seal: 250,                                 // halal seal diameter
};
const GOLD = [['0', '#f3d9a4'], ['.46', '#ddac6f'], ['1', '#b5834b']];
const FILLS = { gold: 'url(#g)', ink: '#110e0c', bone: '#f4eee6', oxblood: '#4a1611' };

// ------------------------------------------------------------------------------------------------
// In-page code: compose the parts on canvases and trace them (marching squares + Douglas–Peucker).
const PAGE = String.raw`<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@400..900&family=Amiri:wght@700&display=block">
</head><body><script>
window.build = async (CFG) => {
  for (const f of ['600 200px Cinzel', '700 200px Cinzel', '700 200px Amiri']) await document.fonts.load(f, f.includes('Amiri') ? 'حلال' : 'MEATLDPRIU');
  await document.fonts.ready;
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.textBaseline = 'alphabetic'; return [c, x]; };
  const runs = (x, w, y) => { const d = x.getImageData(0, y, w, 1).data; const r = []; let s = -1; for (let i = 0; i < w; i++) { const on = d[i * 4 + 3] >= 128; if (on && s < 0) s = i; if (!on && s >= 0) { r.push([s, i - 1]); s = -1; } } if (s >= 0) r.push([s, w - 1]); return r; };
  const inkRows = (x, w, h) => { let top = -1, bot = -1; for (let y = 0; y < h; y++) { if (runs(x, w, y).length) { if (top < 0) top = y; bot = y; } } return [top, bot]; };

  // ---------- ME ligature ----------
  const F = 1000, BASE = 1150;
  const font = (wt, size, fam = 'Cinzel') => wt + ' ' + size + 'px ' + fam;
  // Construction measured from the packaging monogram (proportions in units of cap height):
  // a thin upright left leg with serifs (Cinzel's M leg, straightened), a V of two straight strokes at the same angle
  // (thick down-stroke, thin up-stroke) whose point sits on the baseline, and the E whose upright is the M's
  // right leg; the thin stroke runs into the E's upright a little below the top, as on the label.
  const W1 = 2800, H1 = 1400, NX = 300;
  const at = (L, y) => L.a + L.b * y;
  const cross = (L1, L2) => (L2.a - L1.a) / (L1.b - L2.b);
  const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  // 1. the E: cap height and the left edge of its upright
  const [ce, xe] = canvas(1400, H1); xe.font = font(CFG.weightMono, F); xe.fillText('E', 100, BASE);
  const [eTop, eBot] = inkRows(xe, 1400, H1);
  const capH = eBot - eTop;
  const eStem = Math.min(runs(xe, 1400, Math.round(eTop + capH * 0.3))[0][0], runs(xe, 1400, Math.round(eTop + capH * 0.72))[0][0]) - 100;
  // 2. the thin left leg of Cinzel's M, sheared upright (its natural splay removed)
  const [cm, xm] = canvas(W1, H1); xm.font = font(CFG.weightMono, F); xm.fillText('M', NX, BASE);
  const legPts = [];
  for (let y = Math.round(eTop + capH * 0.62); y < eTop + capH * 0.82; y += 2) { const r = runs(xm, W1, y); if (r.length >= 3) legPts.push([y, (r[0][0] + r[0][1]) / 2]); }
  const n = legPts.length, sy = legPts.reduce((t, q) => t + q[0], 0), sxs = legPts.reduce((t, q) => t + q[1], 0), syy = legPts.reduce((t, q) => t + q[0] * q[0], 0), syx = legPts.reduce((t, q) => t + q[0] * q[1], 0);
  const k = -((n * syx - sy * sxs) / (n * syy - sy * sy));                     // shear that makes the leg vertical
  const shear = (c) => c.setTransform(1, 0, k, 1, -k * eTop, 0);
  const [cn, xn] = canvas(W1, H1); shear(xn); xn.font = font(CFG.weightMono, F); xn.fillText('M', NX, BASE); xn.setTransform(1, 0, 0, 1, 0, 0);
  const legL = [], legR = [];
  for (let y = Math.round(eTop + capH * 0.62); y < eTop + capH * 0.82; y += 2) { const r = runs(xn, W1, y); if (r.length >= 2) { legL.push(r[0][0]); legR.push(r[0][1]); } }
  const stemL = avg(legL), stemR = avg(legR);
  // 3. the V
  const th = CFG.monoAngle * Math.PI / 180, slope = 1 / Math.tan(th);
  const thickH = CFG.monoThick * capH / Math.sin(th), thinH = CFG.monoThin * capH / Math.sin(th);
  const L0 = { a: stemL + CFG.monoStart * capH - slope * eTop, b: slope };   // left edge of the thick stroke
  const L1 = { a: L0.a + thickH, b: slope };                                   // its right edge
  const yP = eBot + CFG.monoOvershoot * capH, Px = at(L0, yP);                 // point of the V
  const Rt = { a: Px + slope * yP, b: -slope };                                // right edge of the thin stroke
  const Lt = { a: Rt.a - thinH, b: -slope };                                   // its left edge
  const yQ = cross(Lt, L1);                                                    // inside corner of the V
  // 4. compose: leg (the N, clipped to its left leg and serifs), the V, then the E
  const [c1, x1] = canvas(W1, H1);
  x1.save();
  const footY = eBot - CFG.monoFoot * capH;                                    // keep only the leg (and its foot serif)
  x1.beginPath(); x1.moveTo(0, 0); x1.lineTo(stemR + 1, 0); x1.lineTo(stemR + 1, footY); x1.lineTo(stemR + CFG.monoSerif * capH, footY);
  x1.lineTo(stemR + CFG.monoSerif * capH, H1); x1.lineTo(0, H1); x1.closePath(); x1.clip();
  shear(x1); x1.font = font(CFG.weightMono, F); x1.fillText('M', NX, BASE);
  x1.restore();
  // the thin stroke stops where its left edge reaches the E's upright, so nothing pokes out above the join
  const joinY = eTop + CFG.monoJoin * capH;                                    // where the thin stroke meets the E
  const yT = joinY - thinH / slope;
  x1.beginPath();
  x1.moveTo(at(L0, eTop), eTop); x1.lineTo(Px, yP); x1.lineTo(at(Rt, yT), yT);
  x1.lineTo(at(Lt, yT), yT); x1.lineTo(at(Lt, yQ), yQ); x1.lineTo(at(L1, eTop), eTop);
  x1.closePath(); x1.fill();
  const eX = at(Rt, joinY) - eStem - 2;
  x1.font = font(CFG.weightMono, F); x1.fillText('E', eX, BASE);
  const dbg = { capH, shear: +k.toFixed(4), stemW: +(stemR - stemL).toFixed(1), vertexFromStem: +((Px - stemL) / capH).toFixed(3), eStemFromStem: +((at(Rt, joinY) - stemL) / capH).toFixed(3), legRows: legL.length };

  // ---------- word, tagline, seal text ----------
  const textPart = (txt, wt, size, spacing, fam = 'Cinzel', rtl = false) => {
    const [c, x] = canvas(Math.round(size * (txt.length * (1 + spacing) + 2)), Math.round(size * 1.6));
    x.font = font(wt, size, fam); x.letterSpacing = (spacing * size) + 'px';
    if (rtl) { x.direction = 'rtl'; x.textAlign = 'center'; x.fillText(txt, c.width / 2, size * 1.15); }
    else x.fillText(txt, size * 0.5, size * 1.15);
    return c;
  };
  const word = textPart('MEATELDA', CFG.weightWord, 600, CFG.wordSpacing);
  const tag = textPart('PREMIUM MEAT', CFG.weightTag, 400, CFG.tagSpacing);
  const halEn = textPart('HALAL', 700, 400, 0.14);
  const halAr = textPart('حلال', 700, 700, 0, 'Amiri', true);

  // ---------- tracer ----------
  const trace = (cv, eps) => {
    const W = cv.width, H = cv.height, img = cv.getContext('2d').getImageData(0, 0, W, H).data;
    const PW = W + 2, PH = H + 2, A = new Float32Array(PW * PH), T = 0.5;
    for (let y = 0; y < H; y++) { const o = (y + 1) * PW + 1, s = y * W; for (let i = 0; i < W; i++) A[o + i] = img[(s + i) * 4 + 3] / 255; }
    const nb = new Map();
    const add = (p, q) => { (nb.get(p) || nb.set(p, []).get(p)).push(q); (nb.get(q) || nb.set(q, []).get(q)).push(p); };
    for (let y = 0; y < PH - 1; y++) for (let x = 0; x < PW - 1; x++) {
      const i = y * PW + x, tl = A[i] >= T, tr = A[i + 1] >= T, br = A[i + PW + 1] >= T, bl = A[i + PW] >= T;
      const c = (tl << 3) | (tr << 2) | (br << 1) | bl; if (c === 0 || c === 15) continue;
      const top = i * 2, left = i * 2 + 1, bottom = (i + PW) * 2, right = (i + 1) * 2 + 1;
      const mid = (A[i] + A[i + 1] + A[i + PW] + A[i + PW + 1]) / 4 >= T;
      switch (c) {
        case 1: case 14: add(left, bottom); break; case 2: case 13: add(bottom, right); break;
        case 3: case 12: add(left, right); break; case 4: case 11: add(top, right); break;
        case 6: case 9: add(top, bottom); break; case 7: case 8: add(left, top); break;
        case 5: if (mid) { add(left, top); add(bottom, right); } else { add(top, right); add(left, bottom); } break;
        case 10: if (mid) { add(top, right); add(left, bottom); } else { add(left, top); add(bottom, right); } break;
      }
    }
    const P = (id) => { const i = id >> 1, x = i % PW, y = (i - x) / PW; if ((id & 1) === 0) { const t = (T - A[i]) / (A[i + 1] - A[i]); return [x + t - 0.5, y - 0.5]; } const t = (T - A[i]) / (A[i + PW] - A[i]); return [x - 0.5, y + t - 0.5]; };
    const rdp = (pts) => { const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]]; while (st.length) { const [s, e] = st.pop(); const [ax, ay] = pts[s], [bx, by] = pts[e], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-9; let md = 0, mi = -1; for (let k = s + 1; k < e; k++) { const d = Math.abs(dy * (pts[k][0] - ax) - dx * (pts[k][1] - ay)) / L; if (d > md) { md = d; mi = k; } } if (md > eps) { keep[mi] = 1; st.push([s, mi], [mi, e]); } } return pts.filter((_, k) => keep[k]); };
    const seen = new Set(), out = [];
    for (const start of nb.keys()) {
      if (seen.has(start)) continue;
      const pts = []; let prev = -1, cur = start;
      for (;;) { seen.add(cur); pts.push(P(cur)); const [p, q] = nb.get(cur); const nx = p !== prev ? p : q; prev = cur; cur = nx; if (cur === start || seen.has(cur)) break; }
      if (pts.length < 8) continue;
      let far = 0, fd = -1; for (let k = 1; k < pts.length; k++) { const d = (pts[k][0] - pts[0][0]) ** 2 + (pts[k][1] - pts[0][1]) ** 2; if (d > fd) { fd = d; far = k; } }
      const s1 = rdp(pts.slice(0, far + 1)), s2 = rdp(pts.slice(far).concat([pts[0]]));
      out.push(s1.slice(0, -1).concat(s2.slice(0, -1)));
    }
    return out;
  };
  return {
    mono: trace(c1, 0.55), word: trace(word, 0.45), tag: trace(tag, 0.4), halEn: trace(halEn, 0.4), halAr: trace(halAr, 0.5),
    debug: dbg,
  };
};
</script></body></html>`;

// ------------------------------------------------------------------------------------------------
async function renderParts() {
  const port = 9600 + Math.floor(Math.random() * 90);
  const userDir = mkdtempSync(path.join(tmpdir(), 'mel-logo-'));
  const page = path.join(userDir, 'logo.html');
  writeFileSync(page, PAGE);
  const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`, '--no-first-run', '--disable-extensions', 'about:blank'], { stdio: 'ignore' });
  let info;
  for (let i = 0; i < 150 && !info; i++) { try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) info = await r.json(); } catch {} if (!info) await sleep(100); }
  const ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const pending = new Map();
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } });
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });
  try {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const S = (m, p) => send(m, p, sessionId);
    await S('Page.enable');
    await S('Page.navigate', { url: pathToFileURL(page).href });
    for (let t = 0; t < 200; t++) { const r = await S('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true }); if (r.result.value === 'complete') break; await sleep(50); }
    const r = await S('Runtime.evaluate', { expression: `build(${JSON.stringify(CFG)})`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return r.result.value;
  } finally { ws.close(); if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); else proc.kill(); for (let i = 0; i < 60 && existsSync(userDir); i++) { try { rmSync(userDir, { recursive: true, force: true }); } catch {} if (existsSync(userDir)) await sleep(200); } }
}

// ---- geometry helpers ----
const bbox = (cs) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const c of cs) for (const [x, y] of c) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; } return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 }; };
// place contours so their ink box is (ox, oy) and scaled by s
const place = (cs, s, ox, oy) => { const b = bbox(cs); return cs.map((c) => c.map(([x, y]) => [(x - b.x0) * s + ox, (y - b.y0) * s + oy])); };
const num = (v) => { const r = Math.round(v * 10) / 10; return Object.is(r, -0) ? '0' : String(r); };
const d = (cs) => cs.map((c) => 'M' + c.map(([x, y], i) => (i === 1 ? 'L' : i ? ' ' : '') + num(x) + ' ' + num(y)).join('') + 'Z').join('');

function lockups(P) {
  const word = P.word, sWord = 100 / bbox(word).h;
  const wordW = bbox(word).w * sWord;
  const tagS = CFG.tagH / bbox(P.tag).h, tagW = bbox(P.tag).w * tagS;
  const out = {};
  // monogram alone
  { const s = CFG.monoH / bbox(P.mono).h, w = bbox(P.mono).w * s; out.monogram = { w, h: CFG.monoH, parts: [{ cs: place(P.mono, s, 0, 0) }] }; }
  // wordmark alone
  out.wordmark = { w: wordW, h: 100, parts: [{ cs: place(word, sWord, 0, 0) }] };
  // seal
  const seal = (cx, top) => {
    const D = CFG.seal, R = D / 2, ring = D * 0.028;
    const arS = (D * 0.6) / bbox(P.halAr).w, arH = bbox(P.halAr).h * arS;
    const enS = (D * 0.44) / bbox(P.halEn).w, enH = bbox(P.halEn).h * enS;
    const arTop = top + D * 0.47 - arH * 0.62, enTop = top + D * 0.69;
    return [
      { circle: { cx, cy: top + R, r: R - ring / 2, sw: ring } },
      { cs: place(P.halAr, arS, cx - (D * 0.6) / 2, arTop) },
      { cs: place(P.halEn, enS, cx - (D * 0.44) / 2, enTop) },
    ];
  };
  out.seal = { w: CFG.seal, h: CFG.seal, parts: seal(CFG.seal / 2, 0) };
  // stacked: ME / MEATELDA / PREMIUM MEAT (/ seal)
  const stack = (withSeal) => {
    const sM = CFG.monoH / bbox(P.mono).h, mW = bbox(P.mono).w * sM;
    const W = Math.max(wordW, tagW, mW), cx = W / 2;
    let y = 0; const parts = [];
    parts.push({ cs: place(P.mono, sM, cx - mW / 2, y) }); y += CFG.monoH + 56;
    parts.push({ cs: place(word, sWord, cx - wordW / 2, y) }); y += 100 + 46;
    parts.push({ cs: place(P.tag, tagS, cx - tagW / 2, y) }); y += CFG.tagH;
    if (withSeal) { y += 52; parts.push(...seal(cx, y)); y += CFG.seal; }
    return { w: W, h: y, parts };
  };
  out.stacked = stack(true);
  out.stackedPlain = stack(false);
  // horizontal: ME | MEATELDA over PREMIUM MEAT
  {
    const blockH = 100 + 40 + CFG.tagH, sM = blockH / bbox(P.mono).h, mW = bbox(P.mono).w * sM, gap = 62;
    const tx = mW + gap, W = tx + Math.max(wordW, tagW);
    out.horizontal = { w: W, h: blockH, parts: [
      { cs: place(P.mono, sM, 0, 0) },
      { cs: place(word, sWord, tx, 0) },
      { cs: place(P.tag, tagS, tx + (wordW - tagW) / 2, 140) },
    ] };
  }
  // compact (narrow screens): ME + MEATELDA on one line
  {
    const mH = 132, sM = mH / bbox(P.mono).h, mW = bbox(P.mono).w * sM, gap = 50;
    out.compact = { w: mW + gap + wordW, h: mH, parts: [{ cs: place(P.mono, sM, 0, 0) }, { cs: place(word, sWord, mW + gap, (mH - 100) / 2) }] };
  }
  return out;
}

function svg(L, fill, { title = 'MEATELDA – Premium Meat', pad = 2 } = {}) {
  const W = L.w + pad * 2, H = L.h + pad * 2, f = FILLS[fill];
  const grad = fill === 'gold' ? `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">${GOLD.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient></defs>` : '';
  const body = L.parts.map((p) => p.circle
    ? `<circle cx="${num(p.circle.cx)}" cy="${num(p.circle.cy)}" r="${num(p.circle.r)}" fill="none" stroke="${f}" stroke-width="${num(p.circle.sw)}"/>`
    : `<path fill="${f}" fill-rule="evenodd" d="${d(p.cs)}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${num(W)} ${num(H)}" width="${Math.round(W)}" height="${Math.round(H)}" role="img" aria-label="${title}"><title>${title}</title>${grad}${body}</svg>\n`;
}

const P = await renderParts();
console.log('traced:', Object.fromEntries(Object.entries(P).filter(([k]) => k !== 'debug').map(([k, v]) => [k, `${v.length} contours / ${v.reduce((s, c) => s + c.length, 0)} pts`])), P.debug);
const L = lockups(P);
mkdirSync(BRAND, { recursive: true });
const files = [];
for (const [name, lk] of Object.entries(L)) for (const fill of ['gold', 'ink', 'bone']) {
  if (name === 'stackedPlain' && fill === 'bone') continue;
  const file = `${name.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}${fill === 'gold' ? '' : '-' + fill}.svg`;
  writeFileSync(path.join(BRAND, file), svg(lk, fill));
  files.push(file);
}
// favicon: gold ME on the packaging maroon
{
  const m = L.monogram, S = 64, inner = S * 0.8, s = inner / m.w, h = m.h * s;
  const cs = m.parts[0].cs.map((c) => c.map(([x, y]) => [x * s + (S - inner) / 2, y * s + (S - h) / 2]));
  const fav = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">${GOLD.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient></defs><rect width="64" height="64" rx="13" fill="#3a1216"/><path fill="url(#g)" fill-rule="evenodd" d="${d(cs)}"/></svg>\n`;
  writeFileSync(TRY ? path.join(BRAND, 'favicon.svg') : path.join(ROOT, 'src/static/favicon.svg'), fav);
}
// data for inline use in templates (monogram + wordmark outlines, sizes of every lockup)
const data = { sizes: Object.fromEntries(Object.entries(L).map(([k, v]) => [k, { w: Math.round(v.w + 4), h: Math.round(v.h + 4) }])), monogram: { viewBox: `0 0 ${num(L.monogram.w)} ${num(L.monogram.h)}`, d: d(L.monogram.parts[0].cs) }, wordmark: { viewBox: `0 0 ${num(L.wordmark.w)} ${num(L.wordmark.h)}`, d: d(L.wordmark.parts[0].cs) }, gold: GOLD };
writeFileSync(TRY ? path.join(BRAND, 'logo.json') : path.join(ROOT, 'src/data/logo.json'), JSON.stringify(data) + '\n');
console.log('wrote', files.length, 'SVGs + src/static/favicon.svg + src/data/logo.json;', 'sizes', JSON.stringify(data.sizes));

if (PREVIEW) {
  mkdirSync(path.join(ROOT, '.scratch'), { recursive: true });
  const rel = (f) => pathToFileURL(path.join(BRAND, f)).href;
  const sheet = `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:14px system-ui;background:#110e0c;color:#bbb;width:1600px}section{display:flex;gap:40px;align-items:center;padding:28px 40px;flex-wrap:wrap}.l{background:#f4eee6}.m{background:#351113}img{display:block}</style>
<section class="m"><img src="${rel('stacked.svg')}" height="420"><img src="${rel('stacked-plain.svg')}" height="230"><img src="${rel('seal.svg')}" height="120"><img src="${pathToFileURL(path.join(ROOT, 'src/static/favicon.svg')).href}" height="64"><img src="${pathToFileURL(path.join(ROOT, 'src/static/favicon.svg')).href}" height="32"><img src="${pathToFileURL(path.join(ROOT, 'src/static/favicon.svg')).href}" height="16"></section>
<section><img src="${rel('horizontal.svg')}" height="44"><img src="${rel('horizontal.svg')}" height="36"><img src="${rel('compact.svg')}" height="24"><img src="${rel('monogram.svg')}" height="90"><img src="${rel('wordmark.svg')}" height="60"></section>
<section class="l"><img src="${rel('horizontal-ink.svg')}" height="44"><img src="${rel('compact-ink.svg')}" height="26"><img src="${rel('stacked-ink.svg')}" height="300"><img src="${rel('monogram-ink.svg')}" height="60"></section>`;
  writeFileSync(path.join(ROOT, '.scratch/logo-sheet.html'), sheet);
  console.log('preview: .scratch/logo-sheet.html');
}
