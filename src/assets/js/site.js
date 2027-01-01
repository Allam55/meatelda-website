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

  const lock = (on) => root.classList.toggle('is-locked', on || D.body.classList.contains('menu-open')); // the page stands still behind the open menu, drawer or large photo

  /* ---------- Mobile menu ---------- */
  const burger = $('[data-burger]');
  const mnav = $('#mnav');
  const setMenu = (open) => { if (!burger || !mnav) return; mnav.hidden = !open; burger.setAttribute('aria-expanded', String(open)); D.body.classList.toggle('menu-open', open); lock(open); };
  if (burger) burger.addEventListener('click', () => setMenu(mnav.hidden));
  if (mnav) $$('a', mnav).forEach((a) => a.addEventListener('click', () => setMenu(false))); // also for a link to a place on this page
  addEventListener('resize', () => { if (mnav && !mnav.hidden && !burger.getClientRects().length) setMenu(false); }); // the wide header has no menu button: turning a tablet closes the menu and the page scrolls again
  D.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (mnav && !mnav.hidden) { setMenu(false); burger.focus(); } closeLang(); closeDrawer(); } });

  /* ---------- What can be ordered now (src/data/offer.json; null when the whole range is on sale) ---------- */
  const OFFER = I.offer || null;
  // kilograms typed in any of the site's languages: 3000, 3.000, 3,000, 3 000 and ٣٠٠٠ are all three thousand; 3000,5 keeps its half;
  // "3 t", "3,5 Tonnen", "3 tuny", "3 bin" and "3 أطنان" are tonnes. Only a word for tonne (or thousand) counts, not every word with t: "3000 to 5000",
  // "3000 total" and "100 tane" stay kilograms. Of a range the first number counts: "3-5 t" is 3 tonnes. "3 bin 500 kg" and "3 t 500 kg" are 3500
  const TONNES = /^[\d.,\s'’]+(?:(?:to|bis|až|do|a|à|ile|إلى|الى|[-–])\s*[\d.,]+\s*)?(?:t[nm]?(?![a-zà-ž])|to(?![a-zà-ž]|\s*\d)|mt(?![a-zà-ž])|metri|mil(?:a|le)?(?![a-zà-ž])|bin(?![a-zà-ž])|ton|tun|tis|tsd|tau|tho|طن|[أا]طن|[أا]لف|[آأا]لاف)/i;
  const kgOf = (v) => {
    const s = String(v ?? '').trim().replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0)
      .replace(/[٬،]/g, ',').replace(/٫/g, '.');
    const word = TONNES.exec(s), tonnes = !!word;
    const more = word && /^[\p{L}.]*\s*(?:و\s*)?(\d{3})(?!\d)\s*(?:kg|kil|chil|ك[غجيل]|[.,]?$)/iu.exec(s.slice(word[0].length)); // kilograms or nothing: "3 t 250 ks" are pieces
    // the number at the start and nothing behind it: neither the full stop of "3,5 tis. kg" nor the comma of "3.5 t, chilled" belongs to it
    let d = ((/^\d{1,3}(?:[\s'’.,]\d{3}(?!\d))+(?:[.,]\d+)?|^\d+(?:[.,]\d+)?/.exec(s) || [''])[0]).replace(/[\s'’]/g, '');
    const dot = d.lastIndexOf('.'), com = d.lastIndexOf(',');
    if (dot > 0 && com > 0) d = dot > com ? d.replace(/,/g, '') : d.replace(/\./g, ''); // 3.000,50 or 3,000.50: the last one is the decimal sign
    else if (!tonnes && /^[1-9]\d{0,2}(?:[.,]\d{3})+$/.test(d)) d = d.replace(/[.,]/g, ''); // 3.000 and 1,234,567, but not 3000,125
    const n = Math.round(parseFloat(d.replace(',', '.')) * (tonnes ? 1000 : 1) * 100) / 100 + (more ? +more[1] : 0);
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
    toggle(id) { if (Q.has(id)) { Q.save(Q.all().filter((x) => !(x.kind === 'product' && x.id === id))); return false; } const p = (I.products || {})[id] || {}; Q.add({ kind: 'product', id, unit: p.u === 'carcass' ? 'carcass' : (p.u || 'kg') }); return true; },
    update(u, patch) { const list = Q.all().map((x) => (x.uid === u ? { ...x, ...patch } : x)); LS.set(KEY, list); updateCount(); },
    clear() { Q.save([]); },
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
  function openDrawer() { if (!drawer) return; lastFocus = D.activeElement; renderDrawer(); drawer.classList.add('is-open'); scrim.classList.add('is-on'); lock(true); setTimeout(() => $('[data-drawer-close]', drawer).focus(), 50); }
  function closeDrawer() { if (!drawer || !drawer.classList.contains('is-open')) return; drawer.classList.remove('is-open'); scrim.classList.remove('is-on'); lock(false); lastFocus && lastFocus.focus && lastFocus.focus(); }
  $$('[data-drawer-open]').forEach((b) => b.addEventListener('click', openDrawer));
  $$('[data-drawer-close], [data-drawer-send]').forEach((b) => b.addEventListener('click', closeDrawer));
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
    const fields = it.kind === 'spec' ? `<div class="qitem__spec">${esc(it.summary || '')}</div>` : `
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
      $$('[data-f]', li).forEach((inp) => inp.addEventListener('input', () => { Q.update(u, { [inp.dataset.f]: inp.value }); if (drawer && drawer.contains(inp)) renderQuoteList(); }));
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

  /* ---------- Photo gallery: the button opens the photos after the first rows (hidden in the page itself, so that they do not load early) ---------- */
  $$('[data-shots-more]').forEach((b) => {
    const list = $('.shots'), first = list && $('.shot--rest a', list);
    if (!first) return;
    b.hidden = false;
    b.addEventListener('click', () => {
      root.style.overflowAnchor = 'none'; // they open where the button was: without this, a browser that has the rows above out of sight moves on past them
      list.classList.remove('is-short'); b.hidden = true; first.focus({ preventScroll: true });
      requestAnimationFrame(() => requestAnimationFrame(() => { root.style.overflowAnchor = ''; }));
    });
  });

  /* ---------- Photo gallery: the photos open large on the page; without this script they open as files ---------- */
  const shots = $$('[data-shot]'), box = $('[data-lightbox]');
  if (shots.length && box && box.showModal) {
    const img = $('img', box), cap = $('[data-lb-cap]', box), num = $('[data-lb-n]', box);
    let at = 0;
    const show = (i) => {
      at = (i + shots.length) % shots.length;
      const a = shots[at];
      img.width = a.dataset.w; img.height = a.dataset.h; img.alt = a.dataset.cap; img.src = a.href;
      cap.textContent = a.dataset.cap; num.textContent = `${at + 1} / ${shots.length}`;
    };
    shots.forEach((a, i) => a.addEventListener('click', (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); show(i); box.showModal(); lock(true); }));
    $('[data-lb-prev]', box).addEventListener('click', () => show(at - 1));
    $('[data-lb-next]', box).addEventListener('click', () => show(at + 1));
    $('[data-lb-close]', box).addEventListener('click', () => box.close());
    box.addEventListener('click', (e) => { if (e.target === box || e.target.tagName === 'FIGURE') box.close(); });
    box.addEventListener('close', () => lock(false));
    box.addEventListener('keydown', (e) => { const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (step) { e.preventDefault(); show(at + (I.dir === 'rtl' ? -step : step)); } });
    let x0 = null; // swipe on phones
    box.addEventListener('touchstart', (e) => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
    box.addEventListener('touchend', (e) => { const d = x0 == null ? 0 : e.changedTouches[0].clientX - x0; if (Math.abs(d) > 50) show(at + (d < 0 ? 1 : -1) * (I.dir === 'rtl' ? -1 : 1)); x0 = null; });
  }

  /* ---------- Video: one large play button; the player's own controls appear with the video ---------- */
  $$('[data-video]').forEach((w) => {
    const v = $('video', w), b = $('[data-play]', w);
    if (!v) return;
    // the cover picture only loads when the visitor comes near it
    const cover = () => { v.poster = v.dataset.poster; };
    if ('IntersectionObserver' in window) {
      const near = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { near.disconnect(); cover(); } }, { rootMargin: '900px 0px' });
      near.observe(w);
    } else cover();
    if (!b || !v.canPlayType || !v.canPlayType('video/mp4')) return;
    const idle = (on) => { b.hidden = !on; v.controls = !on; };
    idle(true);
    b.addEventListener('click', () => { idle(false); v.focus(); const p = v.play(); if (p) p.catch(() => {}); });
    v.addEventListener('ended', () => { v.load(); idle(true); });
  });

  /* ---------- Delivery check ---------- */
  $$('[data-delivery-check]').forEach((f) => {
    const res = $('[data-delivery-result]', f);
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(f), to = fd.get('country');
      try { sessionStorage.setItem('mel.delivery', JSON.stringify({ country: to, postcode: fd.get('postcode'), time: fd.get('time') })); } catch {}
      if (!OFFER || !res) { location.href = (I.urls || {}).quote; return; }
      // included in the price, or a custom delivery quote: the answer stays on this page and the button takes the address to the order form
      const ok = OFFER.included.includes(to), name = f.elements.country.selectedOptions[0].text;
      res.innerHTML = `<p class="dres__t dres__t--${ok ? 'yes' : 'no'}">${esc(fill(ok ? OFFER.t.yes : OFFER.t.no, { country: name }))}</p><a class="btn btn--block" href="${esc((I.urls || {}).quote)}">${esc(ok ? OFFER.t.order : OFFER.t.quote)}</a>`;
    });
    if (res) f.addEventListener('input', () => { res.innerHTML = ''; });
  });

  /* ---------- Order and quote forms ---------- */
  const qform = $('[data-quote]');
  const unitKg = (I.units || {}).kg || 'kg';
  const makeRef = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `MEL-${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-${Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, '0')}`; };
  const line = (k, v) => (v ? `${k}${COLON}${v}` : '');
  const iso = (v) => (v && I.dir === 'rtl' ? `\u2068${v}\u2069` : v); // on an Arabic line, “12 rue de la Paix” and “1012 AB” keep their own order
  const block = (...ls) => ls.filter(Boolean).join('\n');
  const longDate = (v) => (v ? new Intl.DateTimeFormat(I.lang === 'en' ? 'en-GB' : intl, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${v}T00:00:00Z`)).replace(/^1 /, { fr: '1er ', it: '1° ' }[I.lang] || '1 ') : ''); // as in core.mjs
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
  const fieldOf = (name) => { const el = qform.elements[name]; return el && el.closest ? el.closest('.field') : null; };
  const setErr = (name, msg) => { const f = fieldOf(name); if (!f) return; f.classList.toggle('is-invalid', !!msg); const er = $('.field__err', f); if (er && msg) er.textContent = msg; const el = qform.elements[name]; if (!el || !el.setAttribute) return;
    el.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (!er) return;
    const ids = (el.getAttribute('aria-describedby') || '').split(' ').filter((x) => x && x !== er.id); // read out with the field, next to its help text, only while there is an error
    if (msg) ids.push(er.id);
    if (ids.length) el.setAttribute('aria-describedby', ids.join(' ')); else el.removeAttribute('aria-describedby');
  };
  const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
  // The notice above the form while a field is marked: why() can name the reason itself, otherwise "check the highlighted fields"
  const notice = (why) => { const sum = $('[data-errsum]', qform), s = (why && why()) || T.errSummary; sum.hidden = !$('.is-invalid', qform); if (!sum.hidden && sum.textContent !== s) sum.textContent = s; };
  // Checks the named fields in the order of the form, marks what is wrong and goes to the first one. problem(name) → message or ''
  const checkAll = (names, problem, why) => {
    const bad = names().filter((n) => { const msg = problem(n); setErr(n, msg); return msg; });
    notice(why);
    if (bad.length) qform.elements[bad[0]].focus();
    return !bad.length;
  };
  // A field that was wrong is checked again when the visitor leaves it; the notice above goes away with the last mistake
  const recheck = (names, problem, why) => qform.addEventListener('focusout', (e) => {
    const n = e.target.name;
    if (!n || !names().includes(n) || !fieldOf(n).classList.contains('is-invalid')) return;
    setErr(n, problem(n));
    notice(why);
  });
  const fillFromCheck = () => { // country and postcode from the delivery check
    try {
      const d = JSON.parse(sessionStorage.getItem('mel.delivery') || 'null');
      if (!d) return;
      const c = qform.elements.country, z = qform.elements.postcode; // never over what the customer has typed, and no postcode of another country
      if (d.country && !c.value) c.value = d.country;
      if (d.postcode && !z.value && c.value === d.country) z.value = d.postcode;
      if (d.time && !$('input[name="delivery_time"]:checked', qform)) { const r = $$('input[name="delivery_time"]', qform).find((x) => x.value === d.time); if (r) r.checked = true; }
    } catch {}
  };
  /* The card "ready to send" holds the request as it was when the customer pressed the button. A later change takes it away, so an old
     weight or product cannot go out; what the customer is looking at stays where it is. */
  const dropResult = (at) => {
    const out = $('[data-quote-result]');
    if (!qform || qform.hidden || !out || out.hidden) return;
    const y = at && at.getBoundingClientRect().top;
    out.hidden = true; out.innerHTML = '';
    if (at) scrollBy({ top: at.getBoundingClientRect().top - y, behavior: 'instant' });
  };
  /* Sends the request (src/data/site.json → form). Without a form service, or when it fails, the customer gets the finished request
     to send by e-mail or WhatsApp. title() and summary(ref, form) give the texts (form: '' full, 'mid' or 'short' for long links),
     items() what goes along as data. */
  const wireForm = ({ validate, title, summary, items, sent }) => {
    const showResult = (tplId, ref, text) => {
      const out = $('[data-quote-result]');
      out.innerHTML = $('#' + tplId).innerHTML;
      out.hidden = false;
      const r = $('[data-ref]', out); if (r) r.textContent = ref;
      if (tplId === 'tpl-fallback') {
        const who = (qform.elements.company.value.trim() || qform.elements.contact_name.value.trim());
        const subject = `${title()} ${ref} – ${[...who].slice(0, 30).join('')}`;
        const texts = [text, summary(ref, 'mid'), summary(ref, 'short')];
        $('[data-fb-mail]', out).href = fitLink(`mailto:${(I.site || {}).email}?subject=${encodeURIComponent(subject)}&body=`, texts, '%0D%0A');
        $('[data-fb-wa]', out).href = fitLink(`https://wa.me/${(I.site || {}).wa}?text=`, texts, '%0A');
        $('[data-fb-copy]', out).addEventListener('click', async (e) => { try { await navigator.clipboard.writeText(text); e.target.textContent = T.copied; } catch {} });
      } else {
        qform.hidden = true;
        sent();
      }
      const card = $('.result', out); card && card.focus();
      out.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    };
    qform.addEventListener('input', (e) => dropResult(e.target));
    qform.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!validate()) return;
      const ref = makeRef();
      const text = summary(ref);
      qform.elements.summary.value = text;
      qform.elements.items_json.value = JSON.stringify(items());
      if (qform.elements['bot-field'].value) { showResult('tpl-success', ref, text); return; }
      const btn = $('[data-submit]', qform);
      const label = btn.innerHTML; btn.disabled = true; btn.textContent = T.sending;
      const cfg = I.form || {};
      const fd = new FormData(qform);
      const { message: note, ...data } = Object.fromEntries([...fd.keys()].map((k) => [k, fd.getAll(k).join(', ')]));
      Object.assign(data, { reference: ref, note, message: text }); // "message" is the whole request, "note" what the customer added
      const subject = `${title()} ${ref} – ${data.company || data.contact_name}`;
      let ok = false;
      try {
        if (cfg.provider === 'netlify') {
          const body = new URLSearchParams(); for (const [k, v] of Object.entries(data)) body.append(k, v);
          const r = await fetch(qform.getAttribute('action') || location.pathname, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
          ok = r.ok;
        } else if (cfg.provider === 'web3forms' && cfg.accessKey) {
          const r = await fetch('https://api.web3forms.com/submit', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ ...data, access_key: cfg.accessKey, subject, from_name: 'MEATELDA website', replyto: data.email }) });
          const j = await r.json().catch(() => ({})); ok = r.ok && j.success !== false;
        } else if ((cfg.provider === 'formspree' || cfg.provider === 'custom') && cfg.endpoint) {
          const r = await fetch(cfg.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ ...data, _subject: subject, _replyto: data.email }) });
          ok = r.ok;
        }
      } catch { ok = false; }
      btn.disabled = false; btn.innerHTML = label;
      showResult(ok ? 'tpl-success' : 'tpl-fallback', ref, text);
    });
  };
  const L = T.labels || {};

  /* ---------- Order form: lamb and sheep at the published price for the weight, kid goat by quote (src/data/offer.json) ---------- */
  if (qform && OFFER) {
    const t = OFFER.t, el = (n) => qform.elements[n], val = (n) => (el(n) && !el(n).disabled ? String(el(n).value || '').trim() : '');
    const kgs = Object.fromEntries(Object.entries(OFFER.products).map(([k, p]) => [k, p.steps ? String(OFFER.min) : ''])); // lamb and sheep share the weight, a product by quote keeps its own
    const keys = Object.keys(OFFER.products);
    let now = keys[0];
    const priced = () => !!OFFER.products[now].steps;
    // the price step for a weight: the last one that has begun; "over 10 t" begins above its weight, all others at it. -1 = below the minimum
    const stepOf = (kg) => OFFER.products[now].steps.reduce((at, [from, over], i) => ((over ? kg > from : kg >= from) ? i : at), -1);
    const priceOf = (kg) => (OFFER.products[now].steps[Math.max(0, stepOf(kg))] || [])[2];
    const custom = () => priced() && !!val('country') && !OFFER.included.includes(val('country')); // outside the area with delivery included
    const kind = () => (!priced() ? 'Q' : custom() ? 'C' : 'O'); // O = order, C = lamb or sheep with a custom delivery quote, Q = quote
    const words = () => (kind() === 'C' ? OFFER.custom : OFFER.products[now]); // a custom delivery quote is called a quote request, like kid goat
    const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
    // in whole cents, so the two halves always add up to the total
    const sums = () => { const kg = kgOf(val('kg')), total = priced() ? Math.round(kg * priceOf(kg) * 100) : 0, adv = Math.round(total * OFFER.deposit / 100); return { kg, total: total / 100, now: adv / 100, rest: (total - adv) / 100 }; };
    const rows = () => {
      const x = sums(), k = [t.weight, `${fmtNum(x.kg)}\u00a0${unitKg}`];
      if (kind() === 'Q') return [k];
      if (kind() === 'C') return [k, [t.delivery, t.customV]];
      return [k, [t.price, fmtMoney(priceOf(x.kg))], [t.delivery, t.included], [t.total, fmtMoney(x.total)], [t.now, fmtMoney(x.now)], [t.rest, fmtMoney(x.rest)]];
    };
    let shown = '';
    const put = (e, s) => { if (e && e.textContent !== s) e.textContent = s; }; // only what changed, so a screen reader does not repeat it with every key
    const render = () => {
      const kg = kgOf(val('kg')), low = priced() && kg > 0 && kg < OFFER.min, ready = priced() && kg >= OFFER.min && !!val('country');
      const calc = $('[data-calc]', qform), dl = $('[data-calc-rows]', calc), warn = $('[data-calc-warn]', calc);
      const html = ready ? rows().map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('') : '';
      if (html !== shown) dl.innerHTML = shown = html;
      dl.hidden = !ready;
      if (priced()) $$(`.rates--${now} [data-step]`, qform).forEach((x) => x.classList.toggle('is-now', +x.dataset.step === stepOf(kg)));
      put(warn, low ? t.errMin : ready && custom() ? t.custom : '');
      warn.hidden = !warn.textContent;
      const note = $('[data-calc-note]', calc);
      put(note, ready ? t.note : t.empty); note.hidden = low;
      $('[data-calc-net]', calc).hidden = !ready || custom();
      put($('[data-submit-label]', qform), words().submit); // not there while the request is being sent
    };
    const choose = (key) => {
      const was = now, typed = el('kg').value;
      kgs[was] = typed;
      now = key;
      if (OFFER.products[was].steps && OFFER.products[key].steps) kgs[key] = typed; // comparing lamb and sheep must not change the order
      el('kg').value = kgs[key];
      $$('[data-for]').forEach((x) => { x.hidden = !x.dataset.for.split(' ').includes(key); $$('input, select, textarea', x).forEach((i) => { i.disabled = x.hidden; }); }); // what is hidden is neither checked nor sent
      el('company').required = priced();
      $$('.is-invalid', qform).forEach((x) => { const i = $('input, select, textarea', x); if (i) setErr(i.name, ''); });
      $('[data-errsum]', qform).hidden = true;
      if (priced()) el('kg').setAttribute('aria-describedby', 'q-kg-help'); else el('kg').removeAttribute('aria-describedby');
      $$('a[data-setlang]').forEach((a) => { a.search = key === keys[0] ? '' : `?product=${key}`; }); // another language keeps the product
      render();
    };
    const picks = $$('input[name="product"]:not(:disabled)', qform); // a product that is sold out cannot be chosen, not even by what the browser remembers
    const asked = new URLSearchParams(location.search).get('product');
    const start = keys.includes(asked) ? asked : (picks.find((r) => r.checked) || {}).value || now;
    picks.forEach((r) => {
      r.checked = r.value === start;
      r.addEventListener('change', () => { choose(r.value); try { history.replaceState(null, '', `${location.pathname}?product=${r.value}${location.hash}`); } catch {} });
    });
    fillFromCheck();
    el('delivery_date').min = today();
    now = start;
    if (!el('kg').value) el('kg').value = kgs[start]; // otherwise the browser has kept what was typed before a reload
    choose(start);
    // "3,5 t" becomes 3 500 when the customer leaves the field: they see how it was understood, for kid goat too, where no total is shown
    el('kg').addEventListener('change', () => { const kg = kgOf(el('kg').value); if (kg && /[^\d.,\s'’]/.test(el('kg').value.replace(/\s*kg\.?\s*$/i, ''))) el('kg').value = fmtNum(kg); });
    qform.addEventListener('input', render);
    qform.addEventListener('change', render);
    addEventListener('pageshow', () => { const r = picks.find((x) => x.checked); if (!r) picks.forEach((x) => { x.checked = x.value === now; }); if (r && r.value !== now) choose(r.value); else render(); }); // back button: the browser fills in what was typed

    const names = () => ['kg', 'country', 'postcode', 'street', 'city', 'delivery_date', 'company', 'contact_name', 'email', 'phone'].filter((n) => el(n) && !el(n).disabled);
    const problem = (n) => {
      const v = val(n);
      if (n === 'kg') { const kg = kgOf(v); return !kg ? t.errKg : priced() && kg < OFFER.min ? t.errMin : ''; }
      if (!v) return n === 'company' && !priced() ? '' : T.errRequired;
      if (n === 'email' && !emailOk(v)) return T.errEmail;
      if (n === 'delivery_date' && v < today()) return t.errDate;
      return '';
    };
    const why = () => (problem('kg') === t.errMin ? t.errMin : ''); // the reason itself, not only "check the fields"
    const validate = () => checkAll(names, problem, why);
    recheck(names, problem, why);

    /* One line with the request in a fixed form, the same in every language, so the office can process it (private/order-desk.html):
       [MEL2|reference|type|goods|country|postcode|town|date|language]   type: O order, C lamb or sheep with a custom delivery quote, Q quote;
       goods: L3500 = 3,500 kg lamb, S4000 = 4,000 kg sheep, G800 = 800 kg kid goat. It holds no name, e-mail address or phone number. */
    const safe = (v) => [...String(v || '').replace(/[|[\]\s]+/g, ' ').trim()].slice(0, 60).join('');
    const code = (ref) => `[${['MEL2', ref, kind(), ({ lamb: 'L', sheep: 'S', goat: 'G' }[now] || now) + sums().kg, val('country'), safe(val('postcode')), safe(val('city')), val('delivery_date'), I.lang].join('|')}]`;
    const title = () => words().title;
    const summary = (ref, form) => {
      const pref = (qform.querySelector('input[name="contact_pref"]:checked') || {}).value || '';
      // short forms for the links: fixed order, "–" for what is empty; the code holds the goods, the country, the town and the date. The middle
      // one also names the product, the weight and the total (or the custom delivery quote) in words, always above the code: the order desk reads what follows it by position
      const main = () => [OFFER.products[now].name, rows().filter(([k]) => kind() === 'C' || k === t.weight || k === t.total).map(([k, v]) => line(k, v)).join(' · ')];
      if (form) return [[`${title()} ${ref}`, ...(form === 'mid' ? main() : []), code(ref)].join('\n'), [val('company'), val('vat'), val('contact_name'), val('email'), val('phone'), pref, val('street'), val('message')].map((v) => v.replace(/\s+/g, ' ') || '–').join('\n')].join('\n\n');
      return [
        block(`${title()} ${ref}`, line(t.code, code(ref))),
        block(line(t.product, OFFER.products[now].name), ...rows().map(([k, v]) => line(k, v))),
        block(line(L.company, iso(val('company'))), line(t.vat, val('vat')), line(L.name, iso(val('contact_name'))), line(L.email, val('email')), line(L.phone, val('phone')), line(L.pref, pref)),
        block(line(t.street, iso(val('street'))), line(L.postcode, iso(val('postcode'))), line(L.city, iso(val('city'))), line(L.country, el('country').selectedOptions[0].text), line(L.date, longDate(val('delivery_date')))),
        line(L.message, val('message')),
        `${T.fromPage}${COLON}${location.href.split(/[?#]/)[0]} (${I.lang})`,
      ].filter(Boolean).join('\n\n');
    };
    wireForm({ validate, title, summary, items: () => [{ name: OFFER.products[now].name, kg: sums().kg, type: kind(), ...(kind() === 'O' ? { total: sums().total, advance: sums().now, balance: sums().rest, currency: 'EUR' } : {}) }], sent: () => {} });
  }

  /* ---------- Quote form (full range) ---------- */
  function renderQuoteList() {
    if (!qform || OFFER) return;
    const ul = $('[data-qlist]', qform);
    const list = Q.all();
    ul.innerHTML = list.map((it) => itemRow(it, { full: true })).join('');
    $('[data-qempty]', qform).hidden = list.length > 0;
    dropResult();
    const sum = $('[data-errsum]', qform);
    if (list.length && sum.textContent === T.errItems) sum.hidden = true;
    bindRows(ul);
  }
  if (qform && !OFFER) {
    const params = new URLSearchParams(location.search);
    if (params.get('add') === 'whole-lamb' && !Q.all().some((x) => x.kind === 'spec' || x.id === 'whole-lamb')) Q.add({ kind: 'product', id: 'whole-lamb', unit: 'carcass', qty: '1' });
    if (params.get('pl')) { const r = $$('input[name="private_label"]', qform)[1]; if (r) r.checked = true; }
    const spSel = $('#q-species', qform);
    const prSel = $('#q-product', qform);
    const fillProducts = () => { prSel.innerHTML = Object.entries(I.products || {}).filter(([, p]) => p.s === spSel.value).map(([id, p]) => `<option value="${id}">${esc(p.n)}</option>`).join(''); };
    const spParam = params.get('species'); if (spParam && [...spSel.options].some((o) => o.value === spParam)) spSel.value = spParam;
    spSel.addEventListener('change', fillProducts);
    fillProducts();
    $('[data-qadd]', qform).addEventListener('click', () => { const id = prSel.value; if (!id) return; const p = I.products[id]; Q.add({ kind: 'product', id, unit: p.u === 'carcass' ? 'carcass' : (p.u || 'kg') }); });
    fillFromCheck();
    renderQuoteList();

    const names = () => ['company', 'contact_name', 'email', 'phone', 'country', 'city', 'postcode'];
    const problem = (n) => { const v = (qform.elements[n].value || '').trim(); return !v ? T.errRequired : n === 'email' && !emailOk(v) ? T.errEmail : ''; };
    const validate = () => {
      if (!checkAll(names, problem)) return false;
      if (Q.all().length || (qform.elements.cutting.value || '').trim().length > 3) return true;
      const sum = $('[data-errsum]', qform);
      sum.textContent = T.errItems; sum.hidden = false;
      sum.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      return false;
    };
    recheck(names, problem);
    const summary = (ref, short) => {
      const fd = new FormData(qform);
      const items = Q.all().map((it, i) => {
        const bits = [it.qty ? `${it.qty} ${(I.units || {})[it.unit] || it.unit}` : '', it.portion && `${T.portion}${COLON}${it.portion}`, it.pack && `${T.pack}${COLON}${it.pack}`, it.notes].filter(Boolean).join(' · ');
        return `${i + 1}. ${speciesOf(it) ? speciesOf(it) + ' – ' : ''}${nameOf(it)}${bits ? ' — ' + bits : ''}${it.kind === 'spec' ? '\n   ' + String(it.summary || '').split('\n').join('\n   ') : ''}`;
      });
      const country = ($('#q-country').selectedOptions[0] || {}).text;
      // short form for the e-mail and WhatsApp links. How to reach the customer comes first, then the goods, then free text: only the end gets cut off
      if (short) return [
        `${T.summaryTitle} ${ref}`,
        block(fd.get('email'), fd.get('phone'), line(L.pref, fd.get('contact_pref')), fd.get('contact_name'), `${fd.get('postcode')} ${fd.get('city')}, ${country}`, fd.get('company'), line(L.type, fd.get('business_type'))),
        items.join('\n'),
        block(line(L.date, longDate(fd.get('delivery_date'))), line(L.time, fd.get('delivery_time')), line(L.frequency, fd.get('frequency')), line(L.packaging, fd.getAll('packaging').join(', ')), line(L.privateLabel, fd.get('private_label')), line(L.specRef, fd.get('spec_ref')), line(L.cutting, fd.get('cutting'))),
        fd.get('message'),
      ].filter(Boolean).join('\n\n');
      return [
        `${T.summaryTitle} ${ref}`,
        block(`${L.products}${COLON.trimEnd()}`, items.length ? items.join('\n') : '—'),
        block(line(L.company, iso(fd.get('company'))), line(L.type, fd.get('business_type')), line(L.name, iso(fd.get('contact_name'))), line(L.email, fd.get('email')), line(L.phone, fd.get('phone')), line(L.pref, fd.get('contact_pref'))),
        block(line(L.country, country), line(L.city, iso(fd.get('city'))), line(L.postcode, iso(fd.get('postcode'))), line(L.date, longDate(fd.get('delivery_date'))), line(L.time, fd.get('delivery_time')), line(L.frequency, fd.get('frequency'))),
        block(line(L.cutting, fd.get('cutting')), line(L.packaging, fd.getAll('packaging').join(', ')), line(L.privateLabel, fd.get('private_label')), line(L.specRef, fd.get('spec_ref')), line(L.message, fd.get('message'))),
        `${T.fromPage}${COLON}${location.href.split('?')[0]} (${I.lang})`,
      ].filter(Boolean).join('\n\n');
    };
    wireForm({ validate, title: () => T.summaryTitle, summary, sent: () => Q.clear(),
      items: () => Q.all().map((it) => ({ name: nameOf(it), species: speciesOf(it), qty: it.qty, unit: it.unit, portion: it.portion, pack: it.pack, notes: it.notes, spec: it.summary || undefined })) });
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
      // on once the hero buttons have scrolled away above the screen, not while they are still below it. On the home page with the two product
      // cards these buttons stand below the cards on phones: there it comes with the first movement, so WhatsApp stays at hand all the way down
      const cards = !!heroActions.closest('.hero--offer');
      let seen = true, above = false;
      const set = () => dock(!seen && (above || (cards && scrollY > 24)));
      new IntersectionObserver(([e]) => { seen = e.isIntersecting; above = e.boundingClientRect.top < 0; set(); }, { threshold: 0 }).observe(heroActions);
      if (cards) addEventListener('scroll', set, { passive: true });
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
    const spawn = (p = {}) => Object.assign(p, { x: W * (0.35 + Math.random() * 0.65), y: H + Math.random() * H * 0.4, r: 0.6 + Math.random() * 1.8, vy: 0.25 + Math.random() * 0.7, vx: (Math.random() - 0.5) * 0.25, life: 0, max: 260 + Math.random() * 380, h: 34 + Math.random() * 12 });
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
