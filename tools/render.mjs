#!/usr/bin/env node
// Render an HTML file/URL (or a specific element) to PNG/JPEG with headless Chrome via CDP.
// Waits for fonts and images, so typography renders correctly.
//
//   node tools/render.mjs --in page.html --out shot.png --w 1080 --h 1350 [--dpr 1] [--selector .post] [--full] [--wait 300]
//   node tools/render.mjs --batch jobs.json     (jobs: [{in,out,w,h,dpr,selector,full}])

import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const argv = process.argv.slice(2);
const opt = {};
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const n = argv[i + 1]; opt[argv[i].slice(2)] = n && !n.startsWith('--') ? (i++, n) : true; }

const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean).find(existsSync);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const jobs = opt.batch ? [].concat(JSON.parse(readFileSync(opt.batch, 'utf8').replace(/^﻿/, ''))) : [{ in: opt.in, out: opt.out, w: +opt.w || 1440, h: +opt.h || 900, dpr: +opt.dpr || 1, selector: opt.selector, full: !!opt.full, wait: +opt.wait || 250, format: opt.format }];
  const port = 9900 + Math.floor(Math.random() * 90);
  const userDir = mkdtempSync(path.join(tmpdir(), 'mel-render-'));
  const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`, '--no-first-run', '--hide-scrollbars', '--disable-extensions', '--force-color-profile=srgb', 'about:blank'], { stdio: 'ignore' });
  let info;
  for (let i = 0; i < 150 && !info; i++) { try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) info = await r.json(); } catch {} if (!info) await sleep(100); }
  const ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const pending = new Map(); const events = [];
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } else if (m.method) events.push(m); });
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });
  try {
    for (const j of jobs) {
      const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      const S = (m, p) => send(m, p, sessionId);
      await S('Page.enable');
      await S('Emulation.setDeviceMetricsOverride', { width: j.w, height: j.h, deviceScaleFactor: j.dpr || 1, mobile: !!j.mobile });
      if (!String(j.out).endsWith('.jpg')) await S('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
      const url = /^https?:|^file:/.test(j.in) ? j.in : pathToFileURL(path.resolve(j.in)).href;
      await S('Page.navigate', { url });
      for (let t = 0; t < 200; t++) { const r = await S('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true }); if (r.result.value === 'complete') break; await sleep(50); }
      await S('Runtime.evaluate', { expression: 'document.fonts ? document.fonts.ready.then(() => true) : true', awaitPromise: true });
      await S('Runtime.evaluate', { expression: 'Promise.all([...document.images].map(i => i.complete ? 1 : new Promise(r => { i.onload = i.onerror = r; })))', awaitPromise: true });
      if (j.mobile) await S('Runtime.evaluate', { expression: 'document.documentElement.classList.add("is-shot")' });
      await S('Runtime.evaluate', { expression: 'document.querySelectorAll(".rv").forEach(e => e.classList.add("is-in")); document.querySelectorAll("[data-sparks]").forEach(c => c.style.display = "none"); true' });
      await sleep(j.wait || 250);
      let clip;
      if (j.selector) {
        const r = await S('Runtime.evaluate', { expression: `(() => { const el = document.querySelector(${JSON.stringify(j.selector)}); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.left + scrollX, y: b.top + scrollY, width: b.width, height: b.height }; })()`, returnByValue: true });
        if (r.result.value) clip = { ...r.result.value, scale: 1 };
      } else if (j.full) {
        const m = await S('Page.getLayoutMetrics');
        clip = { x: 0, y: 0, width: j.w, height: Math.ceil(m.cssContentSize.height), scale: 1 };
      }
      const fmt = j.format || (j.out.endsWith('.jpg') ? 'jpeg' : 'png');
      const shot = await S('Page.captureScreenshot', { format: fmt, ...(fmt === 'jpeg' ? { quality: 84 } : {}), captureBeyondViewport: !!clip, ...(clip ? { clip } : {}) });
      mkdirSync(path.dirname(path.resolve(j.out)), { recursive: true });
      writeFileSync(j.out, Buffer.from(shot.data, 'base64'));
      console.log('wrote', j.out);
      await send('Target.closeTarget', { targetId });
    }
  } finally {
    ws.close(); if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); else proc.kill(); for (let i = 0; i < 60 && existsSync(userDir); i++) { try { rmSync(userDir, { recursive: true, force: true }); } catch {} if (existsSync(userDir)) await sleep(200); }
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
