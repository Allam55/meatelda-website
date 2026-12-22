#!/usr/bin/env node
// MEATELDA site audit instrument — zero dependencies (Node 22+, Chrome).
// The SAME instrument is used for competitor sites and for the MEATELDA site,
// so scores are comparable. It never clicks, accepts banners or submits forms.
//
// Usage:
//   node tools/audit.mjs --url https://example.com --out research/x/home
//        [--profiles desktop,mobile] [--segments 6] [--no-throttle] [--perf-only] [--shots-only]
//
// Output (in --out):
//   metrics-desktop.json / metrics-mobile.json   (performance + structure + a11y/SEO checks)
//   desktop-fold.jpg, desktop-01.jpg ...          (viewport + full-page segments)
//   mobile-fold.jpg,  mobile-01.jpg ...

import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => {
    if (cur.startsWith('--')) {
      const next = arr[i + 1];
      acc.push([cur.slice(2), next && !next.startsWith('--') ? next : true]);
    }
    return acc;
  }, [])
);

if (!args.url || !args.out) {
  console.error('usage: node tools/audit.mjs --url <url> --out <dir> [--profiles desktop,mobile] [--segments 6]');
  process.exit(2);
}

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const CHROME = CHROME_CANDIDATES.find((p) => existsSync(p));

const PROFILES = {
  // Mirrors Lighthouse's default mobile conditions (simulated slow 4G, 4x CPU).
  mobile: {
    width: 390, height: 844, dpr: 2, mobile: true,
    latency: 150, down: (1.6 * 1024 * 1024) / 8, up: (750 * 1024) / 8, cpu: 4,
    ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36',
    segH: 1600,
  },
  // Mirrors Lighthouse's desktop conditions.
  desktop: {
    width: 1440, height: 900, dpr: 1, mobile: false,
    latency: 40, down: (10 * 1024 * 1024) / 8, up: (10 * 1024 * 1024) / 8, cpu: 1,
    ua: null,
    segH: 1350,
  },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.handlers = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : ev.data.toString());
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
      } else if (msg.method) {
        const key = (msg.sessionId || '') + ':' + msg.method;
        for (const h of this.handlers.get(key) || []) h(msg.params);
      }
    });
  }
  send(method, params = {}, sessionId, timeout = 90000) {
    const id = ++this.id;
    const msg = { id, method, params };
    if (sessionId) msg.sessionId = sessionId;
    this.ws.send(JSON.stringify(msg));
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      setTimeout(() => {
        if (this.pending.has(id)) { this.pending.delete(id); reject(new Error('CDP timeout: ' + method)); }
      }, timeout);
    });
  }
  on(method, sessionId, fn) {
    const key = (sessionId || '') + ':' + method;
    if (!this.handlers.has(key)) this.handlers.set(key, []);
    this.handlers.get(key).push(fn);
  }
}

async function launchChrome() {
  const port = 9300 + Math.floor(Math.random() * 600);
  const userDir = mkdtempSync(path.join(tmpdir(), 'mel-audit-'));
  const proc = spawn(CHROME, [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars',
    '--mute-audio', '--disable-background-networking', '--disable-sync', '--disable-default-apps',
    '--disable-features=Translate,MediaRouter,OptimizationHints', '--lang=en-US',
    '--window-size=1440,900', ...(process.env.CHROME_EXTRA_ARGS ? process.env.CHROME_EXTRA_ARGS.split('|') : []), 'about:blank',
  ], { stdio: 'ignore' }); // e.g. CHROME_EXTRA_ARGS='--host-resolver-rules=MAP example.com 1.2.3.4'
  for (let i = 0; i < 150; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (r.ok) return { proc, userDir, info: await r.json() };
    } catch {}
    await sleep(100);
  }
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); else proc.kill();
  throw new Error('Chrome did not start');
}

const OBSERVER = `(() => { try {
  window.__audit = { lcp: 0, lcpEl: '', cls: 0, fcp: 0, longTasks: [] };
  const A = window.__audit;
  new PerformanceObserver(l => { for (const e of l.getEntries()) { A.lcp = e.startTime; const el = e.element;
    A.lcpEl = el ? (el.tagName + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\\s+/).slice(0,2).join('.') : '')) : (e.url || ''); } })
    .observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) A.cls += e.value; })
    .observe({ type: 'layout-shift', buffered: true });
  new PerformanceObserver(l => { for (const e of l.getEntries()) A.longTasks.push([e.startTime, e.duration]); })
    .observe({ type: 'longtask', buffered: true });
  new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') A.fcp = e.startTime; })
    .observe({ type: 'paint', buffered: true });
} catch (e) {} })();`;

const ANALYZE = `(() => {
  const q = (s) => [...document.querySelectorAll(s)];
  const txt = document.body ? document.body.innerText : '';
  const imgs = q('img');
  const ld = q('script[type="application/ld+json"]').flatMap((s) => {
    try { const j = JSON.parse(s.textContent); const types = [];
      const walk = (o) => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') {
        if (o['@type']) types.push([].concat(o['@type']).join('/')); Object.values(o).forEach(walk); } };
      walk(j); return types; } catch (e) { return ['(invalid JSON-LD)']; } });
  const hrefs = q('a[href]').map((a) => a.getAttribute('href') || '');
  const fields = q('input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=reset]), select, textarea');
  const unlabeled = fields.filter((el) => {
    if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.title) return false;
    if (el.id && document.querySelector('label[for="' + CSS.escape(el.id) + '"]')) return false;
    return !el.closest('label');
  }).length;
  const nameless = q('button, a[href], [role=button]').filter((el) => {
    if ((el.innerText || '').trim()) return false;
    if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.getAttribute('title')) return false;
    if (el.querySelector('img[alt]:not([alt=""]), svg title, [aria-label]')) return false;
    return true;
  }).length;
  // Approximate text contrast (solid backgrounds only; images/gradients are skipped).
  const parse = (c) => { const m = c.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const bgOf = (el) => { let n = el; while (n && n.nodeType === 1) { const cs = getComputedStyle(n);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null;
      const c = parse(cs.backgroundColor); if (c && c.a > 0.9) return c; n = n.parentElement; } return { r: 255, g: 255, b: 255, a: 1 }; };
  let checked = 0, low = 0; const lowSamples = [];
  for (const el of q('p, li, a, span, h1, h2, h3, h4, label, button, td, th, small, strong, em, dd, dt')) {
    if (checked > 600) break;
    const t = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
    if (!t) continue; const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    const fg = parse(cs.color); const bg = bgOf(el); if (!fg || !bg) continue; checked++;
    const L1 = lum(fg), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const size = parseFloat(cs.fontSize); const bold = +cs.fontWeight >= 700;
    const need = size >= 24 || (size >= 18.66 && bold) ? 3 : 4.5;
    if (ratio < need) { low++; if (lowSamples.length < 8) lowSamples.push(t.slice(0, 40) + ' (' + ratio.toFixed(2) + ')'); }
  }
  const heads = q('h1,h2,h3,h4,h5,h6').map((h) => +h.tagName[1]);
  let skips = 0; for (let i = 1; i < heads.length; i++) if (heads[i] - heads[i - 1] > 1) skips++;
  return {
    finalUrl: location.href, title: document.title,
    lang: document.documentElement.getAttribute('lang') || '',
    dir: document.documentElement.getAttribute('dir') || getComputedStyle(document.documentElement).direction,
    metaDescription: (document.querySelector('meta[name="description"]') || {}).content || '',
    viewportMeta: (document.querySelector('meta[name="viewport"]') || {}).content || '',
    canonical: (document.querySelector('link[rel="canonical"]') || {}).href || '',
    hreflangs: q('link[rel="alternate"][hreflang]').map((l) => l.hreflang),
    openGraph: !!document.querySelector('meta[property="og:title"]'),
    h1: q('h1').map((h) => h.innerText.trim().slice(0, 140)),
    headingCount: heads.length, headingLevelSkips: skips,
    images: imgs.length, imagesMissingAlt: imgs.filter((i) => !i.hasAttribute('alt')).length,
    jsonLdTypes: ld,
    forms: q('form').length, formFields: fields.length, unlabeledFields: unlabeled,
    namelessControls: nameless,
    telLinks: hrefs.filter((h) => h.startsWith('tel:')).length,
    mailtoLinks: hrefs.filter((h) => h.startsWith('mailto:')).length,
    whatsappLinks: hrefs.filter((h) => /wa\\.me|whatsapp/i.test(h)).length,
    links: hrefs.length, domNodes: document.getElementsByTagName('*').length,
    textChars: txt.length,
    mentionsHalal: /halal|حلال/i.test(txt),
    contrastChecked: checked, contrastFailures: low, contrastFailureSamples: lowSamples,
    cookieTextVisible: /cookie/i.test(txt.slice(0, 30000)),
    navLinks: q('header a, nav a').slice(0, 50).map((a) => ((a.innerText || a.getAttribute('aria-label') || '').trim().replace(/\\s+/g, ' ').slice(0, 40)) + ' -> ' + (a.getAttribute('href') || '')),
    docHeight: document.documentElement.scrollHeight,
    fontFamilies: [...new Set(q('body *').slice(0, 500).map((e) => getComputedStyle(e).fontFamily.split(',')[0].replace(/["']/g, '').trim()))].slice(0, 10),
    textSample: txt.replace(/\\s+/g, ' ').slice(0, 2500),
  };
})()`;

async function auditOne(cdp, url, profileName, outDir, opts) {
  const P = PROFILES[profileName];
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => cdp.send(m, p, sessionId);
  await S('Page.enable'); await S('Network.enable'); await S('Runtime.enable'); await S('Log.enable');
  await S('Network.setCacheDisabled', { cacheDisabled: true });
  await S('Emulation.setDeviceMetricsOverride', { width: P.width, height: P.height, deviceScaleFactor: P.dpr, mobile: P.mobile });
  if (P.mobile) await S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  if (P.ua) await S('Network.setUserAgentOverride', { userAgent: P.ua });
  const throttle = !opts.noThrottle && !opts.shotsOnly;
  if (throttle) {
    await S('Network.emulateNetworkConditions', { offline: false, latency: P.latency, downloadThroughput: P.down, uploadThroughput: P.up });
    await S('Emulation.setCPUThrottlingRate', { rate: P.cpu });
  }
  await S('Page.addScriptToEvaluateOnNewDocument', { source: OBSERVER });

  const reqs = new Map(); let inflight = 0; let last = Date.now(); const errors = [];
  cdp.on('Network.requestWillBeSent', sessionId, (p) => { if (!reqs.has(p.requestId)) inflight++; reqs.set(p.requestId, { url: p.request.url, type: p.type }); last = Date.now(); });
  cdp.on('Network.responseReceived', sessionId, (p) => { const r = reqs.get(p.requestId); if (r) { r.status = p.response.status; r.type = p.type || r.type; r.mime = p.response.mimeType; } });
  cdp.on('Network.loadingFinished', sessionId, (p) => { const r = reqs.get(p.requestId); if (r) r.bytes = p.encodedDataLength; inflight = Math.max(0, inflight - 1); last = Date.now(); });
  cdp.on('Network.loadingFailed', sessionId, (p) => { const r = reqs.get(p.requestId); if (r) r.failed = p.errorText; inflight = Math.max(0, inflight - 1); last = Date.now(); });
  cdp.on('Runtime.exceptionThrown', sessionId, (p) => errors.push(String((p.exceptionDetails && (p.exceptionDetails.exception?.description || p.exceptionDetails.text)) || 'exception').slice(0, 200)));
  cdp.on('Log.entryAdded', sessionId, (p) => { if (p.entry.level === 'error') errors.push(String(p.entry.text).slice(0, 200)); });
  let loaded = false; cdp.on('Page.loadEventFired', sessionId, () => { loaded = true; });

  const t0 = Date.now();
  let navError = null;
  try { const nav = await S('Page.navigate', { url }); if (nav.errorText) navError = nav.errorText; } catch (e) { navError = e.message; }
  while (!loaded && Date.now() - t0 < 60000 && !navError) await sleep(100);
  const loadMs = Date.now() - t0;
  // network idle: 1.2s with <=1 request in flight, capped at 20s
  const idleStart = Date.now();
  while (Date.now() - idleStart < 20000) { if (inflight <= 1 && Date.now() - last > 1200) break; await sleep(100); }
  await sleep(800);

  const evalJSON = async (expr, awaitPromise = false) => {
    const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise });
    return r.result ? r.result.value : null;
  };
  const vitals = (await evalJSON('JSON.stringify(window.__audit || {})').catch(() => '{}')) || '{}';
  const V = JSON.parse(vitals);
  const nav = await evalJSON(`(() => { const n = performance.getEntriesByType('navigation')[0]; return n ? { ttfb: n.responseStart, domContentLoaded: n.domContentLoadedEventEnd, load: n.loadEventEnd, transferSize: n.transferSize } : null; })()`).catch(() => null);
  const tbt = (V.longTasks || []).filter(([s]) => s >= (V.fcp || 0)).reduce((a, [, d]) => a + Math.max(0, d - 50), 0);
  const analysis = await evalJSON(ANALYZE).catch((e) => ({ error: e.message }));

  const list = [...reqs.values()];
  const byType = {};
  let totalBytes = 0;
  const origin = (() => { try { return new URL(analysis?.finalUrl || url).hostname.split('.').slice(-2).join('.'); } catch { return ''; } })();
  const thirdParty = new Set();
  for (const r of list) {
    const b = r.bytes || 0; totalBytes += b;
    const t = (r.type || 'Other'); byType[t] = byType[t] || { count: 0, bytes: 0 }; byType[t].count++; byType[t].bytes += b;
    try { const h = new URL(r.url).hostname; if (h && !h.endsWith(origin) && !r.url.startsWith('data:')) thirdParty.add(h); } catch {}
  }
  if (throttle) { await S('Emulation.setCPUThrottlingRate', { rate: 1 }); await S('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); }

  const metrics = {
    url, profile: profileName, throttled: throttle, auditedAt: new Date().toISOString(), navError,
    timings: { loadEventMs: loadMs, fcp: Math.round(V.fcp || 0), lcp: Math.round(V.lcp || 0), lcpElement: V.lcpEl || '', cls: +(V.cls || 0).toFixed(3), tbt: Math.round(tbt), ttfb: nav ? Math.round(nav.ttfb) : null, domContentLoaded: nav ? Math.round(nav.domContentLoaded) : null },
    network: { requests: list.length, totalKB: Math.round(totalBytes / 1024), byType: Object.fromEntries(Object.entries(byType).map(([k, v]) => [k, { count: v.count, kb: Math.round(v.bytes / 1024) }])), thirdPartyHosts: [...thirdParty].slice(0, 40), failed: list.filter((r) => r.failed).length, http4xx5xx: list.filter((r) => r.status >= 400).length },
    consoleErrors: errors.slice(0, 15), consoleErrorCount: errors.length,
    page: analysis,
  };

  if (!opts.perfOnly) {
    mkdirSync(outDir, { recursive: true });
    const shot = async (file, clip) => {
      const r = await S('Page.captureScreenshot', { format: 'jpeg', quality: 72, captureBeyondViewport: !!clip, ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
      writeFileSync(path.join(outDir, file), Buffer.from(r.data, 'base64'));
    };
    await shot(`${profileName}-fold.jpg`);
    // scroll through to trigger lazy content / reveal animations, then return to top
    await evalJSON(`(async () => { const H = document.documentElement.scrollHeight; for (let y = 0; y < H; y += Math.round(innerHeight * 0.7)) { scrollTo(0, y); await new Promise(r => setTimeout(r, 220)); } scrollTo(0, 0); await new Promise(r => setTimeout(r, 600)); return true; })()`, true).catch(() => null);
    const { cssContentSize } = await S('Page.getLayoutMetrics');
    const H = Math.min(Math.ceil(cssContentSize.height), P.segH * (opts.segments || 6));
    const W = P.width;
    let n = 0;
    for (let y = 0; y < H; y += P.segH) {
      n++;
      await shot(`${profileName}-${String(n).padStart(2, '0')}.jpg`, { x: 0, y, width: W, height: Math.min(P.segH, H - y) });
    }
    metrics.screenshots = { fold: `${profileName}-fold.jpg`, segments: n, capturedHeight: H, fullHeight: Math.ceil(cssContentSize.height) };
    writeFileSync(path.join(outDir, `metrics-${profileName}.json`), JSON.stringify(metrics, null, 2));
  }
  await cdp.send('Target.closeTarget', { targetId }).catch(() => {});
  return metrics;
}

(async () => {
  if (!CHROME) { console.error('No Chrome/Edge found. Set CHROME_PATH.'); process.exit(1); }
  const { proc, userDir, info } = await launchChrome();
  const ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  const cdp = new CDP(ws);
  const profiles = String(args.profiles || 'desktop,mobile').split(',');
  const out = [];
  try {
    for (const p of profiles) {
      const m = await auditOne(cdp, args.url, p, args.out, {
        segments: +args.segments || 6, noThrottle: !!args['no-throttle'], perfOnly: !!args['perf-only'], shotsOnly: !!args['shots-only'],
      });
      out.push({ profile: p, lcp: m.timings.lcp, cls: m.timings.cls, tbt: m.timings.tbt, kb: m.network.totalKB, requests: m.network.requests, errors: m.consoleErrorCount, navError: m.navError, title: m.page && m.page.title });
      if (args['perf-only']) { mkdirSync(args.out, { recursive: true }); writeFileSync(path.join(args.out, `perf-${p}.json`), JSON.stringify(m, null, 2)); }
    }
    console.log(JSON.stringify(out, null, 2));
  } catch (e) {
    console.error('AUDIT FAILED:', e.message);
    process.exitCode = 1;
  } finally {
    try { ws.close(); } catch {}
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); else proc.kill();
    await sleep(400);
    for (let i = 0; i < 60 && existsSync(userDir); i++) { try { rmSync(userDir, { recursive: true, force: true }); } catch {} if (existsSync(userDir)) await sleep(200); }
  }
})();
