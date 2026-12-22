/* MEATELDA — site behaviour (vanilla JS, no dependencies) */
(() => {
  'use strict';
  // Never run inside someone else's frame (clickjacking guard; GitHub Pages cannot send X-Frame-Options)
  if (window.top !== window.self) { document.documentElement.style.display = 'none'; try { window.top.location = window.self.location.href; } catch (e) { /* cross-origin frame: stay hidden */ } return; }
  const D = document;
  const root = D.documentElement;
  const $ = (s, c = D) => c.querySelector(s);
  const $$ = (s, c = D) => [...c.querySelectorAll(s)];
  const I = (() => { try { return JSON.parse(($('#i18n') || {}).textContent || '{}'); } catch { return {}; } })();
  const T = I.t || {};
  const fill = (s, v = {}) => String(s || '').replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
  const COLON = I.lang === 'fr' ? ' : ' : ': '; // French typography: narrow no-break space before the colon
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mem = {}; // stands in when the browser blocks storage, so the quote form still works on this page
  const LS = {
    get: (k, d) => { try { const v = k in mem ? mem[k] : localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set: (k, v) => { const j = JSON.stringify(v); try { localStorage.setItem(k, j); delete mem[k]; } catch { mem[k] = j; } },
  };

  /* ---------- Language chooser (root page) ---------- */
  const chooser = D.body && D.body.hasAttribute('data-chooser');
  $$('[data-setlang]').forEach((a) => a.addEventListener('click', () => LS.set('mel.lang', a.dataset.setlang)));
  if (chooser) {
    const langs = (D.body.dataset.langs || 'en').split(',');
    let pick = LS.get('mel.lang', null);
    if (!langs.includes(pick)) {
      pick = null;
      for (const l of navigator.languages || [navigator.language || 'en']) { const b = String(l).toLowerCase().split('-')[0]; if (langs.includes(b)) { pick = b; break; } }
    }
    const target = pick || 'en';
    const prod = D.body.dataset.mode === 'prod';
    location.replace(prod ? `/${target}/` : `${target}/index.html`);
    return;
  }

  /* ---------- Reveal on scroll ---------- */
  const rv = $$('.rv');
  const vh = innerHeight;
  rv.forEach((el) => { const r = el.getBoundingClientRect(); if (r.top < vh * 0.95) el.classList.add('is-in'); });
  root.classList.add('js');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    rv.filter((el) => !el.classList.contains('is-in')).forEach((el) => io.observe(el));
  } else rv.forEach((el) => el.classList.add('is-in'));

  /* ---------- Toast ---------- */
  const toastEl = $('[data-toast]');
  let toastTimer;
  function toast(msg, action) {
    if (!toastEl) return;
    toastEl.innerHTML = `<span>${esc(msg)}</span>`;
    if (action) { const b = D.createElement('button'); b.type = 'button'; b.textContent = action.label; b.addEventListener('click', action.fn); toastEl.appendChild(b); }
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), 4200);
  }

  /* ---------- Language menu ---------- */
  const langBtn = $('.lang__btn');
  const langMenu = $('#lang-menu');
  const closeLang = () => { if (!langMenu) return; langMenu.hidden = true; langBtn.setAttribute('aria-expanded', 'false'); };
  if (langBtn && langMenu) {
    langBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = langMenu.hidden;
      langMenu.hidden = !open;
      langBtn.setAttribute('aria-expanded', String(open));
      if (open) { const cur = $('a[aria-current="true"]', langMenu) || $('a', langMenu); cur && cur.focus(); }
    });
    langMenu.addEventListener('keydown', (e) => {
      const items = $$('a', langMenu); const i = items.indexOf(D.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
      if (e.key === 'Escape') { closeLang(); langBtn.focus(); }
    });
    D.addEventListener('click', (e) => { if (!e.target.closest('[data-lang]')) closeLang(); });
  }

  /* ---------- Mobile menu ---------- */
  const burger = $('[data-burger]');
  const mnav = $('#mnav');
  const setMenu = (open) => { if (!burger || !mnav) return; mnav.hidden = !open; burger.setAttribute('aria-expanded', String(open)); D.body.classList.toggle('menu-open', open); };
  if (burger) burger.addEventListener('click', () => setMenu(mnav.hidden));
  D.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (mnav && !mnav.hidden) { setMenu(false); burger.focus(); } closeLang(); closeDrawer(); } });

  /* ---------- What can be ordered now (src/data/offer.json; null when the whole range is on sale) ---------- */
  const OFFER = I.offer || null;
  // kilograms typed in any of the site's languages: 3000, 3.000, 3,000, 3 000 and ٣٠٠٠ are all three thousand; 3000,5 keeps its half;
  // "3 t", "3,5 Tonnen", "3 tuny" and "3 أطنان" are tonnes. Only a word for tonne (or thousand) counts, not every word with t: "3000 to 5000",
  // "3000 total" and "100 tane" stay kilograms. Of a range the first number counts: "3-5 t" is 3 tonnes
  const TONNES = /^[\d.,\s'’]+(?:(?:to|bis|až|do|a|à|ile|إلى|الى|[-–])\s*[\d.,]+\s*)?(?:t[nm]?(?![a-zà-ž])|to(?![a-zà-ž]|\s*\d)|ton|tun|tis|tsd|tau|tho|طن|[أا]طن)/i;
  const kgOf = (v) => {
    let s = String(v ?? '').replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0)
      .replace(/[٬،]/g, ',').replace(/٫/g, '.');
    const tonnes = TONNES.test(s);
    s = s.replace(/[\s'’]/g, '');
    if (!tonnes) s = s.replace(/[.,](?=\d{3}(?!\d))/g, '');
    const n = Math.round(parseFloat(s.replace(',', '.')) * (tonnes ? 1000 : 1) * 100) / 100;
    return n > 0 && n < 1e7 ? n : 0;
  };
  const intl = I.lang === 'ar' ? 'ar-u-nu-latn' : (I.lang || 'en');
  const fmtNum = (n) => new Intl.NumberFormat(intl, { maximumFractionDigits: 2 }).format(n);
  const fmtMoney = (n) => {
    const o = Number.isInteger(n) ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 };
    return I.lang === 'ar' ? `${new Intl.NumberFormat(intl, o).format(n)}\u00a0يورو` : new Intl.NumberFormat(intl, { style: 'currency', currency: 'EUR', ...o }).format(n);
  };

  /* ---------- Quote list store ---------- */
  const KEY = 'mel.quote.v1';
  const uid = () => Math.random().toString(36).slice(2, 9);
  const Q = {
    all: () => { const v = LS.get(KEY, []); return Array.isArray(v) ? v.filter((x) => x && typeof x === 'object' && typeof x.uid === 'string') : []; },
    save(list) { LS.set(KEY, list); renderAll(); },
    has: (id) => Q.all().some((x) => x.kind === 'product' && x.id === id),
    add(item) { const list = Q.all(); list.push({ uid: uid(), qty: '', unit: item.unit || 'kg', portion: '', pack: '', notes: '', ...item }); Q.save(list); },
    remove(u) { Q.save(Q.all().filter((x) => x.uid !== u)); },
    toggle(id) { if (Q.has(id)) { Q.save(Q.all().filter((x) => !(x.kind === 'product' && x.id === id))); return false; } const p = (I.products || {})[id] || {}; Q.add(OFFER ? { kind: 'product', id, unit: 'kg', qty: String(OFFER.min) } : { kind: 'product', id, unit: p.u === 'carcass' ? 'carcass' : (p.u || 'kg') }); return true; },
    update(u, patch) { if (OFFER && 'qty' in patch) patch = { qty: String(kgOf(patch.qty) || '') }; const list = Q.all().map((x) => (x.uid === u ? { ...x, ...patch } : x)); LS.set(KEY, list); updateCount(); if (OFFER) renderQuoteList(); },
    clear() { Q.save([]); },
    // kilograms of a product that is on sale (0 = not ordered)
    kg: (id) => { const it = Q.all().find((x) => x.kind === 'product' && x.id === id && x.unit === 'kg'); return it ? kgOf(it.qty) : 0; },
    setKg(id, value) {
      const list = Q.all(), it = list.find((x) => x.kind === 'product' && x.id === id);
      const n = kgOf(value);
      if (!n) Q.save(list.filter((x) => x !== it));
      else if (it) { it.qty = String(n); it.unit = 'kg'; Q.save(list); } else Q.add({ kind: 'product', id, unit: 'kg', qty: String(n) });
    },
  };
  const nameOf = (it) => {
    if (it.kind === 'product') { if (it.id === 'whole-lamb') return T.spec; const p = (I.products || {})[it.id]; return p ? p.n : it.id; }
    if (it.kind === 'spec') return T.spec;
    return `${T.custom}${COLON}${it.text || ''}`;
  };
  const speciesOf = (it) => {
    if (it.kind === 'product') { if (it.id === 'whole-lamb') return (I.species || {}).lamb; const p = (I.products || {})[it.id]; return p ? (I.species || {})[p.s] : ''; }
    if (it.kind === 'spec') return (I.species || {}).lamb;
    return (I.species || {})[it.species] || '';
  };
  /* While only some products are on sale: a list saved earlier loses what is sold out, carcass counts become the minimum order in kg, and each
     product stays once, without the portion, pack and notes that the form does not show now */
  const onSale = (id) => Object.keys(OFFER.products).includes(id);
  if (OFFER) {
    const before = Q.all(), kept = before.filter((x) => x.kind === 'product' && onSale(x.id));
    LS.set(KEY, kept.filter((x) => x.unit !== 'kg' || kgOf(x.qty)).filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i)
      .map((x) => ({ uid: x.uid, kind: 'product', id: x.id, unit: 'kg', qty: String(x.unit === 'kg' ? kgOf(x.qty) : OFFER.min), portion: '', pack: '', notes: '' })));
    if (kept.length < before.length) toast(OFFER.t.removed);
  }
  const unitOptions = (sel) => Object.entries(I.units || { kg: 'kg' }).map(([k, v]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${esc(v)}</option>`).join('');

  function updateCount() {
    const n = Q.all().length;
    $$('[data-qcount]').forEach((el) => { el.textContent = n; el.classList.toggle('is-on', n > 0); });
    const qb = $('.qbtn');
    if (qb) qb.setAttribute('aria-label', fill(T.aQuoteCount || '{n}', { n }));
  }

  /* ---------- Drawer ---------- */
  const drawer = $('[data-drawer]');
  const scrim = $('[data-scrim]');
  let lastFocus;
  function openDrawer() { if (!drawer) return; lastFocus = D.activeElement; renderDrawer(); drawer.classList.add('is-open'); scrim.classList.add('is-on'); D.body.style.overflow = 'hidden'; setTimeout(() => $('[data-drawer-close]', drawer).focus(), 50); }
  function closeDrawer() { if (!drawer || !drawer.classList.contains('is-open')) return; drawer.classList.remove('is-open'); scrim.classList.remove('is-on'); D.body.style.overflow = ''; if (OFFER) Q.save(Q.all().filter((x) => kgOf(x.qty))); lastFocus && lastFocus.focus && lastFocus.focus(); }
  $$('[data-drawer-open]').forEach((b) => b.addEventListener('click', openDrawer));
  $$('[data-drawer-close]').forEach((b) => b.addEventListener('click', closeDrawer));
  scrim && scrim.addEventListener('click', closeDrawer);
  $$('[data-drawer-clear]').forEach((b) => b.addEventListener('click', () => Q.clear()));
  drawer && drawer.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const f = $$('a[href], button:not([disabled]), input, select, textarea', drawer).filter((el) => el.offsetParent !== null);
    if (!f.length) return;
    if (e.shiftKey && D.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && D.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });

  function itemRow(it, { full = false } = {}) {
    const name = esc(nameOf(it));
    const sp = esc(speciesOf(it) || '');
    const fields = OFFER ? `<div class="qitem__fields qitem__fields--kg"><label>${esc(OFFER.t.kg)}<input type="text" inputmode="numeric" autocomplete="off" data-f="qty" value="${esc(it.qty)}"></label></div>` : it.kind === 'spec' ? `<div class="qitem__spec">${esc(it.summary || '')}</div>` : `
      <div class="qitem__fields ${full ? '' : 'qitem__fields--2'}">
        <label>${esc(T.qty)}<input type="number" min="0" step="any" inputmode="decimal" data-f="qty" value="${esc(it.qty)}"></label>
        <label>${esc(T.unit)}<select data-f="unit">${unitOptions(it.unit)}</select></label>
        ${full ? `<label>${esc(T.portion)}<input type="text" data-f="portion" placeholder="${esc(T.portionPh)}" value="${esc(it.portion)}"></label>
        <label>${esc(T.pack)}<input type="text" data-f="pack" placeholder="${esc(T.packPh)}" value="${esc(it.pack)}"></label>
        <label>${esc(T.notes)}<input type="text" data-f="notes" placeholder="${esc(T.notesPh)}" value="${esc(it.notes)}"></label>` : ''}
      </div>`;
    return `<li class="qitem" data-uid="${it.uid}"><div class="qitem__name"><span class="qitem__sp">${sp}</span>${name}</div><button class="qitem__x" type="button" data-remove aria-label="${esc(fill(T.aRemove, { name: nameOf(it) }))}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>${fields}</li>`;
  }
  function bindRows(container) {
    $$('.qitem', container).forEach((li) => {
      const u = li.dataset.uid;
      $('[data-remove]', li).addEventListener('click', () => Q.remove(u));
      $$('[data-f]', li).forEach((inp) => inp.addEventListener('input', () => Q.update(u, { [inp.dataset.f]: inp.value })));
    });
  }
  function renderDrawer() {
    const body = $('[data-drawer-body]');
    if (!body) return;
    const list = Q.all();
    body.innerHTML = list.length ? `<p class="muted" style="font-size:.85rem;padding-top:1rem">${esc(list.length === 1 ? T.item : fill(T.items, { n: list.length }))}</p><ul class="qitems">${list.map((it) => itemRow(it)).join('')}</ul>` : `<p class="drawer__empty">${esc(T.drawerEmpty)}</p>`;
    bindRows(body);
  }

  /* ---------- Species page: add buttons + cut map ---------- */
  function syncAddButtons() {
    $$('[data-add]').forEach((b) => { const on = Q.has(b.dataset.add); b.classList.toggle('is-added', on); b.setAttribute('aria-pressed', String(on)); });
  }
  $$('[data-add]').forEach((b) => b.addEventListener('click', () => {
    const added = Q.toggle(b.dataset.add);
    if (added) { const qb = $('.qbtn'); qb && (qb.classList.remove('bump'), void qb.offsetWidth, qb.classList.add('bump')); toast(`${T.added}${COLON}${nameOf({ kind: 'product', id: b.dataset.add })}`, { label: T.view, fn: openDrawer }); }
  }));
  $$('[data-custom]').forEach((f) => f.addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('input', f); const v = inp.value.trim(); if (!v) { inp.focus(); return; }
    Q.add({ kind: 'custom', text: v, species: f.dataset.custom, unit: 'kg' });
    inp.value = '';
    toast(`${T.added}${COLON}${T.custom}`, { label: T.view, fn: openDrawer });
  }));

  const cm = $('[data-cutmap]');
  if (cm) {
    const items = $$('.item[data-regions]');
    const cuts = $$('.cut[data-cut], .callout[data-cut]', cm);
    const legend = $$('[data-region]');
    let selected = null;
    const regionsOf = (el) => (el.dataset.regions || '').split(' ').filter(Boolean);
    const hot = (regs) => {
      const all = regs.includes('*');
      cm.classList.toggle('has-hot', regs.length > 0);
      cuts.forEach((c) => c.classList.toggle('is-hot', regs.length > 0 && (all || regs.includes(c.dataset.cut))));
      legend.forEach((b) => b.classList.toggle('is-hot', all || regs.includes(b.dataset.region)));
    };
    const highlightItems = (region) => items.forEach((it) => { const r = regionsOf(it); it.classList.toggle('is-hot', !!region && (r.includes(region))); });
    const select = (region) => {
      selected = selected === region ? null : region;
      cuts.forEach((c) => c.classList.toggle('is-sel', !!selected && c.dataset.cut === selected));
      legend.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.region === selected)));
      items.forEach((it) => { const r = regionsOf(it); it.classList.toggle('is-dim', !!selected && !r.includes(selected) && !r.includes('*')); it.classList.toggle('is-hot', !!selected && r.includes(selected)); });
      if (selected) { const first = items.find((it) => regionsOf(it).includes(selected)); if (first && innerWidth < 1100) first.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' }); }
    };
    cuts.forEach((c) => {
      c.addEventListener('mouseenter', () => { hot([c.dataset.cut]); highlightItems(c.dataset.cut); });
      c.addEventListener('mouseleave', () => { hot([]); if (!selected) highlightItems(null); });
      c.addEventListener('click', () => select(c.dataset.cut));
    });
    legend.forEach((b) => {
      b.addEventListener('mouseenter', () => hot([b.dataset.region]));
      b.addEventListener('mouseleave', () => hot([]));
      b.addEventListener('focus', () => hot([b.dataset.region]));
      b.addEventListener('blur', () => hot([]));
      b.addEventListener('click', () => select(b.dataset.region));
    });
    items.forEach((it) => {
      it.addEventListener('mouseenter', () => hot(regionsOf(it)));
      it.addEventListener('mouseleave', () => hot([]));
      it.addEventListener('focusin', () => hot(regionsOf(it)));
      it.addEventListener('focusout', () => hot([]));
    });
  }

  /* ---------- Whole lamb spec builder ---------- */
  const builder = $('[data-builder]');
  function specSummary(form) {
    const fd = new FormData(form);
    const rows = [];
    $$('.bpart', form).forEach((fs) => {
      const title = ($('.bpart__t', fs) || {}).textContent || '';
      const t = title.replace(/^\s*[\d+]+/, '').trim();
      const inputs = $$('input', fs);
      const names = [...new Set(inputs.map((i) => i.name))];
      if (names.some((n) => n.startsWith('part_') || ['pack', 'label'].includes(n))) {
        const v = names.map((n) => fd.getAll(n).join(', ')).filter(Boolean).join(' · ');
        rows.push([t, v]);
      } else if (names.includes('offal')) {
        const off = fd.getAll('offal');
        const labels = $$('.field__label', fs).map((p) => p.textContent.trim());
        rows.push([labels[0] || 'Offal', off.length ? off.join(', ') : '—']);
        rows.push([labels[1] || 'Bones', fd.get('bones') || '—']);
        rows.push([labels[2] || 'Trim', fd.get('trim') || '—']);
      } else {
        $$('.field', fs).forEach((f) => { const inp = $('input', f); const lab = ($('label', f) || {}).textContent || ''; if (inp && inp.value.trim()) rows.push([lab.trim(), inp.value.trim()]); });
      }
    });
    return rows;
  }
  if (builder) {
    const sheet = $('[data-sheet]', builder);
    const ok = $('[data-builder-ok]', builder);
    const render = () => { sheet.innerHTML = specSummary(builder).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join(''); ok.hidden = true; };
    builder.addEventListener('input', render);
    builder.addEventListener('change', render);
    render();
    const saveSpec = () => {
      const rows = specSummary(builder);
      const summary = rows.map(([k, v]) => `${k}${COLON}${v}`).join('\n');
      const list = Q.all().filter((x) => !(x.kind === 'product' && x.id === 'whole-lamb'));
      const lambs = (new FormData(builder).get('lambs') || '1').toString();
      list.push({ uid: uid(), kind: 'spec', summary, qty: lambs, unit: 'carcass', portion: '', pack: '', notes: '' });
      Q.save(list);
    };
    $('[data-builder-add]', builder).addEventListener('click', () => { saveSpec(); ok.hidden = false; toast(T.specAdded, { label: T.view, fn: openDrawer }); });
    builder.addEventListener('submit', (e) => { e.preventDefault(); saveSpec(); location.href = (I.urls || {}).quote || '../quote/'; });
  }

  /* ---------- Private label preview ---------- */
  const lp = $('[data-labelpreview]');
  if (lp) {
    const form = $('[data-lp-form]', lp);
    form.addEventListener('submit', (e) => e.preventDefault());
    const lbl = $('[data-lbl]', lp);
    const nameEls = $$('[data-lbl-name], [data-lbl-name2]', lp);
    const prodEl = $('[data-lbl-product]', lp);
    const logoEl = $('[data-lbl-logo]', lp);
    const brandIn = $('#lp-brand', lp);
    const prodSel = $('#lp-product', lp);
    const ph = brandIn.getAttribute('placeholder') || 'Brand';
    // Mini label on the tray illustration
    const tray = $('.lp__tray svg', lp);
    let trayText, trayRect, trayImg;
    if (tray) {
      const r = tray.querySelector('[id^="tray-label-rect"]');
      if (r) {
        const NS = 'http://www.w3.org/2000/svg';
        const x = +r.getAttribute('x'), y = +r.getAttribute('y'), w = +r.getAttribute('width'), h = +r.getAttribute('height');
        trayRect = D.createElementNS(NS, 'rect');
        Object.entries({ x, y, width: w, height: h, rx: 3 }).forEach(([k, v]) => trayRect.setAttribute(k, v));
        trayRect.setAttribute('style', 'stroke:none');
        trayText = D.createElementNS(NS, 'text');
        Object.entries({ x: x + w / 2, y: y + h * 0.5, 'text-anchor': 'middle', 'dominant-baseline': 'central' }).forEach(([k, v]) => trayText.setAttribute(k, v));
        trayText.setAttribute('style', `font:600 ${Math.max(9, Math.min(h * 0.32, 22))}px 'Fraunces', Georgia, serif; letter-spacing:.08em`);
        trayImg = D.createElementNS(NS, 'image');
        Object.entries({ x: x + w * 0.1, y: y + h * 0.15, width: w * 0.8, height: h * 0.7, preserveAspectRatio: 'xMidYMid meet' }).forEach(([k, v]) => trayImg.setAttribute(k, v));
        trayImg.setAttribute('visibility', 'hidden');
        r.parentNode.appendChild(trayRect); r.parentNode.appendChild(trayText); r.parentNode.appendChild(trayImg);
      }
    }
    const light = (hex) => { const n = parseInt(hex.slice(1), 16); const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; return (0.299 * r + 0.587 * g + 0.114 * b) > 160; };
    const update = () => {
      const brand = brandIn.value.trim() || ph;
      const c = (form.querySelector('input[name="colour"]:checked') || {}).value || '#191512';
      nameEls.forEach((el) => { el.textContent = brand; });
      lbl.style.setProperty('--lc', c);
      lbl.classList.toggle('lbl--light', light(c));
      prodEl.textContent = prodSel.options[prodSel.selectedIndex].text;
      if (trayRect) { trayRect.setAttribute('fill', c); trayText.setAttribute('fill', light(c) ? '#191512' : '#fbf8f3'); trayText.textContent = logoEl.hidden ? brand.toUpperCase() : ''; }
    };
    form.addEventListener('input', update);
    form.addEventListener('change', update);
    $('#lp-logo', lp).addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f || !/^image\//.test(f.type) || f.size > 5e6) { logoEl.hidden = true; if (trayImg) trayImg.setAttribute('visibility', 'hidden'); update(); return; }
      const rd = new FileReader();
      rd.onload = () => { logoEl.src = rd.result; logoEl.hidden = false; if (trayImg) { trayImg.setAttribute('href', rd.result); trayImg.setAttribute('visibility', 'visible'); } update(); };
      rd.readAsDataURL(f);
    });
    update();
  }

  /* ---------- Delivery check → quote ---------- */
  $$('[data-delivery-check]').forEach((f) => f.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(f);
    try { sessionStorage.setItem('mel.delivery', JSON.stringify({ country: fd.get('country'), postcode: fd.get('postcode'), time: fd.get('time') })); } catch {}
    location.href = (I.urls || {}).quote;
  }));

  /* ---------- Quote form ---------- */
  const qform = $('[data-quote]');
  // Estimate for the kilograms entered: total, lamb at the published price, half now / half on delivery, transport
  function estimate() {
    const rows = Object.keys(OFFER.products).map((id) => ({ id, kg: Q.kg(id), price: OFFER.products[id] })).filter((r) => r.kg);
    const total = rows.reduce((a, r) => a + r.kg, 0), t = OFFER.t;
    if (!total) return { total, lines: [], trial: false };
    const unit = (I.units || {}).kg || 'kg';
    const lines = [[t.total, `${fmtNum(total)}\u00a0${unit}`]];
    const trial = total < OFFER.min; // below the minimum order: the price comes with the quote
    if (!trial) {
      const priced = rows.filter((r) => r.price != null), sum = priced.reduce((a, r) => a + Math.round(r.kg * r.price * 100) / 100, 0);
      if (priced.length) lines.push([t.goods, fmtMoney(sum)]);
      if (rows.length > priced.length) lines.push([t.goat, t.goatV]); else lines.push([t.now, fmtMoney(Math.round(sum * OFFER.deposit) / 100)]);
    }
    lines.push([t.transport, total > OFFER.free ? t.free : t.country]);
    return { total, lines, trial };
  }
  function renderBuy() {
    $$('[data-kg]', qform).forEach((inp) => { if (inp !== D.activeElement) inp.value = Q.kg(inp.dataset.kg) || ''; });
    const box = $('[data-calc]', qform), e = estimate();
    const dl = $('[data-calc-rows]', box);
    dl.innerHTML = e.lines.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
    dl.hidden = !e.lines.length;
    $('[data-calc-trial]', box).hidden = !e.trial;
    $('[data-calc-note]', box).textContent = e.lines.length ? OFFER.t.note : OFFER.t.empty;
  }
  function renderQuoteList() {
    if (!qform) return;
    if (OFFER) { renderBuy(); return; }
    const ul = $('[data-qlist]', qform);
    const list = Q.all();
    ul.innerHTML = list.map((it) => itemRow(it, { full: true })).join('');
    $('[data-qempty]', qform).hidden = list.length > 0;
    bindRows(ul);
  }
  if (qform) {
    const params = new URLSearchParams(location.search);
    if (OFFER) {
      const id = params.get('add');
      if (id && onSale(id) && !Q.kg(id)) Q.setKg(id, OFFER.min);
      if (id) try { history.replaceState(null, '', location.pathname + location.hash); } catch {} // a reload keeps what the customer typed
      $$('[data-kg]', qform).forEach((inp) => {
        inp.addEventListener('input', () => Q.setKg(inp.dataset.kg, inp.value));
        inp.addEventListener('blur', () => renderBuy());
      });
    } else if (params.get('add') === 'whole-lamb' && !Q.all().some((x) => x.kind === 'spec' || x.id === 'whole-lamb')) Q.add({ kind: 'product', id: 'whole-lamb', unit: 'carcass', qty: '1' });
    if (params.get('pl')) { const r = $$('input[name="private_label"]', qform)[1]; if (r) r.checked = true; }
    const spSel = $('#q-species', qform);
    const prSel = $('#q-product', qform);
    if (spSel) {
      const fillProducts = () => { prSel.innerHTML = Object.entries(I.products || {}).filter(([, p]) => p.s === spSel.value).map(([id, p]) => `<option value="${id}">${esc(p.n)}</option>`).join(''); };
      const spParam = params.get('species'); if (spParam && [...spSel.options].some((o) => o.value === spParam)) spSel.value = spParam;
      spSel.addEventListener('change', fillProducts);
      fillProducts();
      $('[data-qadd]', qform).addEventListener('click', () => { const id = prSel.value; if (!id) return; const p = I.products[id]; Q.add({ kind: 'product', id, unit: p.u === 'carcass' ? 'carcass' : (p.u || 'kg') }); });
    }
    try {
      const d = JSON.parse(sessionStorage.getItem('mel.delivery') || 'null');
      if (d) {
        if (d.country) $('#q-country', qform).value = d.country;
        if (d.postcode) $('#q-postcode', qform).value = d.postcode;
        if (d.time) { const r = $$('input[name="delivery_time"]', qform).find((x) => x.value === d.time); if (r) r.checked = true; }
      }
    } catch {}
    renderQuoteList();

    const REQUIRED = ['company', 'contact_name', 'email', 'phone', 'country', 'city', 'postcode'];
    const fieldOf = (name) => { const el = qform.elements[name]; return el && el.closest ? el.closest('.field') : null; };
    const setErr = (name, msg) => { const f = fieldOf(name); if (!f) return; f.classList.toggle('is-invalid', !!msg); const er = $('.field__err', f); if (er && msg) er.textContent = msg; const el = qform.elements[name]; if (el && el.setAttribute) el.setAttribute('aria-invalid', msg ? 'true' : 'false'); };
    const check = (n) => {
      const v = (qform.elements[n].value || '').trim();
      const msg = !v ? T.errRequired : n === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? T.errEmail : '';
      setErr(n, msg);
      return !msg;
    };
    const validate = () => {
      let first = null;
      for (const n of REQUIRED) if (!check(n) && !first) first = qform.elements[n];
      const hasItems = OFFER ? estimate().total > 0 : Q.all().length > 0 || (qform.elements.cutting.value || '').trim().length > 3;
      const sum = $('[data-errsum]', qform);
      if (!first && !hasItems) { sum.textContent = OFFER ? OFFER.t.errItems : T.errItems; sum.hidden = false; const kg = $('[data-kg]', qform); if (kg) kg.focus({ preventScroll: true }); sum.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }); return false; }
      if (first) { sum.textContent = T.errSummary; sum.hidden = false; first.focus(); return false; }
      sum.hidden = true;
      return true;
    };
    REQUIRED.forEach((n) => { const el = qform.elements[n]; el && el.addEventListener('blur', () => { if (fieldOf(n).classList.contains('is-invalid') && check(n) && !$('.is-invalid', qform)) $('[data-errsum]', qform).hidden = true; }); });

    const L = T.labels || {};
    /* One line with the order in a fixed form, the same in every language, so the office can process it:
       [MEL1|reference|L3500+G500|country|postcode|city|date|time|frequency|documents|language]
       L = lamb, G = goat (kg); time and frequency = position of the choice in the form (1 = first; empty = none), the same in every language;
       documents: C = certificates, V = videos. It holds no name, e-mail address or phone number. */
    const orderCode = (ref, fd) => {
      const safe = (v) => [...String(v || '').replace(/[|[\]\s]+/g, ' ').trim()].slice(0, 60).join('');
      const goods = Object.keys(OFFER.products).filter((id) => Q.kg(id)).map((id) => `${id === 'lamb-whole-carcass' ? 'L' : id === 'goat-whole-carcass' ? 'G' : id + '='}${Q.kg(id)}`).join('+');
      const docs = $$('input[name="documents"]', qform).map((c, i) => (c.checked ? 'CV'[i] : '')).join('');
      const time = $$('input[name="delivery_time"]', qform).findIndex((r) => r.checked) + 1 || '';
      const often = Math.max(0, qform.elements.frequency.selectedIndex) || '';
      return `[${['MEL1', ref, goods, safe(fd.get('country')), safe(fd.get('postcode')), safe(fd.get('city')), safe(fd.get('delivery_date')), time, often, docs, I.lang].join('|')}]`;
    };
    const buildSummary = (ref, short) => {
      const fd = new FormData(qform);
      const line = (k, v) => (v ? `${k}${COLON}${v}` : '');
      const items = Q.all().filter((it) => !OFFER || kgOf(it.qty)).map((it, i) => {
        const bits = [it.qty ? `${it.qty} ${(I.units || {})[it.unit] || it.unit}` : '', it.portion && `${T.portion}${COLON}${it.portion}`, it.pack && `${T.pack}${COLON}${it.pack}`, it.notes].filter(Boolean).join(' · ');
        return `${i + 1}. ${speciesOf(it) ? speciesOf(it) + ' – ' : ''}${nameOf(it)}${bits ? ' — ' + bits : ''}${it.kind === 'spec' ? '\n   ' + String(it.summary || '').split('\n').join('\n   ') : ''}`;
      });
      const block = (...ls) => ls.filter(Boolean).join('\n');
      const country = ($('#q-country').selectedOptions[0] || {}).text;
      // short form for the e-mail and WhatsApp links. How to reach the customer comes first, then the goods, then free text: only the end gets cut off
      if (short) return [
        block(`${T.summaryTitle} ${ref}`, OFFER ? line(OFFER.t.code, orderCode(ref, fd)) : ''),
        block(fd.get('email'), fd.get('phone'), line(L.pref, fd.get('contact_pref')), fd.get('contact_name'), `${fd.get('postcode')} ${fd.get('city')}, ${country}`, fd.get('company'), line(L.type, fd.get('business_type'))),
        items.join('\n'),
        OFFER ? '' : block(line(L.date, fd.get('delivery_date')), line(L.time, fd.get('delivery_time')), line(L.frequency, fd.get('frequency')), line(L.packaging, fd.getAll('packaging').join(', ')), line(L.privateLabel, fd.get('private_label')), line(L.specRef, fd.get('spec_ref')), line(L.cutting, fd.get('cutting'))),
        fd.get('message'),
      ].filter(Boolean).join('\n\n');
      return [
        block(`${T.summaryTitle} ${ref}`, OFFER ? line(OFFER.t.code, orderCode(ref, fd)) : ''), // the code comes first, so a long message never cuts it off
        block(`${L.products}${COLON.trimEnd()}`, items.length ? items.join('\n') : '—'),
        OFFER ? block(`${OFFER.t.t}${COLON.trimEnd()}`, ...estimate().lines.map(([k, v]) => line(k, v)), estimate().trial ? OFFER.t.trial : '') : '',
        block(line(L.company, fd.get('company')), line(L.type, fd.get('business_type')), line(L.name, fd.get('contact_name')), line(L.email, fd.get('email')), line(L.phone, fd.get('phone')), line(L.pref, fd.get('contact_pref'))),
        block(line(L.country, country), line(L.city, fd.get('city')), line(L.postcode, fd.get('postcode')), line(L.date, fd.get('delivery_date')), line(L.time, fd.get('delivery_time')), line(L.frequency, fd.get('frequency'))),
        block(OFFER ? line(OFFER.t.docs, fd.getAll('documents').join(', ')) : '', line(L.cutting, fd.get('cutting')), line(L.packaging, fd.getAll('packaging').join(', ')), line(L.privateLabel, fd.get('private_label')), line(L.specRef, fd.get('spec_ref')), line(L.message, fd.get('message'))),
        `${T.fromPage}${COLON}${location.href.split('?')[0]} (${I.lang})`,
      ].filter(Boolean).join('\n\n');
    };
    const makeRef = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `MEL-${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`; };
    /* The e-mail and WhatsApp buttons carry the request inside a link. Chrome on Windows opens nothing when such a link has more than about
       2000 characters, and an Arabic letter takes 6 of them: use the first text that fits, or cut the last one until it does. */
    const LINK_MAX = 1800;
    const fitLink = (start, texts, newline) => {
      const url = (t) => start + encodeURIComponent(t).replace(/%0A/g, newline);
      const ok = texts.find((t) => url(t).length <= LINK_MAX);
      if (ok) return url(ok);
      const t = [...texts[texts.length - 1]];
      while (t.length > 10 && url(t.join('') + '…').length > LINK_MAX) t.length -= 10;
      return url(t.join('') + '…');
    };
    const showResult = (tplId, ref, summary) => {
      const box = $('[data-quote-result]');
      box.innerHTML = $('#' + tplId).innerHTML;
      box.hidden = false;
      const r = $('[data-ref]', box); if (r) r.textContent = ref;
      if (tplId === 'tpl-fallback') {
        const subject = `${T.summaryTitle} ${ref} – ${[...qform.elements.company.value.trim()].slice(0, 30).join('')}`;
        const texts = [summary, buildSummary(ref, true)];
        $('[data-fb-mail]', box).href = fitLink(`mailto:${(I.site || {}).email}?subject=${encodeURIComponent(subject)}&body=`, texts, '%0D%0A');
        $('[data-fb-wa]', box).href = fitLink(`https://wa.me/${(I.site || {}).wa}?text=`, texts, '%0A');
        $('[data-fb-copy]', box).addEventListener('click', async (e) => { try { await navigator.clipboard.writeText(summary); e.target.textContent = T.copied; } catch {} });
      } else {
        qform.hidden = true;
        Q.clear();
      }
      const card = $('.result', box); card && card.focus();
      box.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    };

    qform.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!validate()) return;
      const ref = makeRef();
      const summary = buildSummary(ref);
      qform.elements.summary.value = summary;
      qform.elements.items_json.value = JSON.stringify(Q.all().filter((it) => !OFFER || kgOf(it.qty)).map((it) => ({ name: nameOf(it), species: speciesOf(it), qty: it.qty, unit: it.unit, portion: it.portion, pack: it.pack, notes: it.notes, spec: it.summary || undefined })));
      if (qform.elements['bot-field'].value) { showResult('tpl-success', ref, summary); return; }
      const btn = $('[data-submit]', qform);
      const label = btn.innerHTML; btn.disabled = true; btn.textContent = T.sending;
      const cfg = I.form || {};
      const fd = new FormData(qform);
      const data = Object.fromEntries([...fd.keys()].map((k) => [k, fd.getAll(k).join(', ')]));
      data.reference = ref;
      let ok = false;
      try {
        if (cfg.provider === 'netlify') {
          const body = new URLSearchParams(); for (const [k, v] of Object.entries(data)) body.append(k, v);
          const r = await fetch(qform.getAttribute('action') || location.pathname, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
          ok = r.ok;
        } else if (cfg.provider === 'web3forms' && cfg.accessKey) {
          const r = await fetch('https://api.web3forms.com/submit', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ access_key: cfg.accessKey, subject: `${T.summaryTitle} ${ref} – ${data.company}`, from_name: 'MEATELDA website', replyto: data.email, message: summary, ...data }) });
          const j = await r.json().catch(() => ({})); ok = r.ok && j.success !== false;
        } else if ((cfg.provider === 'formspree' || cfg.provider === 'custom') && cfg.endpoint) {
          const r = await fetch(cfg.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ _subject: `${T.summaryTitle} ${ref} – ${data.company}`, _replyto: data.email, message: summary, ...data }) });
          ok = r.ok;
        }
      } catch { ok = false; }
      btn.disabled = false; btn.innerHTML = label;
      showResult(ok ? 'tpl-success' : 'tpl-fallback', ref, summary);
    });
  }

  /* ---------- Render all store-driven UI ---------- */
  function renderAll() { updateCount(); syncAddButtons(); if (drawer && drawer.classList.contains('is-open')) renderDrawer(); renderQuoteList(); }
  renderAll();
  window.addEventListener('storage', (e) => { if (e.key === KEY) renderAll(); });

  /* ---------- Dot map routes ---------- */
  if ('IntersectionObserver' in window && !reduced) {
    const io2 = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('is-live', e.isIntersecting)), { threshold: 0.2 });
    $$('.dotmap').forEach((m) => io2.observe(m));
  }

  /* ---------- Floating WhatsApp (desktop) and action bar (phones): shown when the hero's own buttons are off screen ---------- */
  {
    const fab = $('.wa-fab'), bar = $('.actionbar'), heroActions = $('.hero .actions, .phero .actions');
    const dock = (on) => { if (fab) fab.classList.toggle('is-on', on); if (bar) bar.classList.toggle('is-on', on); };
    if (heroActions && 'IntersectionObserver' in window) {
      // on once the hero buttons have scrolled away above the screen (not while they are still below it)
      new IntersectionObserver(([e]) => dock(!e.isIntersecting && e.boundingClientRect.top < 0), { threshold: 0 }).observe(heroActions);
    } else if (fab || bar) {
      const onScroll = () => dock(scrollY > Math.min(160, innerHeight * 0.2));
      addEventListener('scroll', onScroll, { passive: true }); onScroll();
    }
  }

  /* ---------- Hero sparks (embers) ---------- */
  const cv = $('[data-sparks]');
  if (cv && !reduced && cv.getContext) {
    const ctx = cv.getContext('2d');
    let W = 0, H = 0, dpr = Math.min(devicePixelRatio || 1, 2), parts = [], raf = 0, visible = true, last = 0;
    const N = innerWidth < 700 ? 16 : 34;
    const resize = () => { const r = cv.getBoundingClientRect(); W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    const spawn = (p = {}) => Object.assign(p, { x: W * (0.35 + Math.random() * 0.65), y: H + Math.random() * H * 0.4, r: 0.6 + Math.random() * 1.8, vy: 0.25 + Math.random() * 0.7, vx: (Math.random() - 0.5) * 0.25, life: 0, max: 260 + Math.random() * 380, h: 14 + Math.random() * 22 });
    const tick = (t) => {
      raf = requestAnimationFrame(tick);
      if (!visible || t - last < 33) return; last = t;
      ctx.clearRect(0, 0, W, H);
      for (const p of parts) {
        p.life++; p.y -= p.vy; p.x += p.vx + Math.sin((p.life + p.h) / 40) * 0.25;
        const a = Math.max(0, Math.sin(Math.PI * Math.min(1, p.life / p.max))) * 0.85;
        ctx.beginPath(); ctx.fillStyle = `hsla(${p.h},90%,${55 + p.r * 6}%,${a})`; ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
        if (p.life > p.max || p.y < -10) spawn(p);
      }
    };
    resize(); parts = Array.from({ length: N }, () => { const p = spawn({}); p.y = Math.random() * H; p.life = Math.random() * p.max; return p; });
    addEventListener('resize', resize, { passive: true });
    if ('IntersectionObserver' in window) new IntersectionObserver((es) => { visible = es[0].isIntersecting; }).observe(cv);
    D.addEventListener('visibilitychange', () => { visible = !D.hidden; });
    raf = requestAnimationFrame(tick);
  }
})();
