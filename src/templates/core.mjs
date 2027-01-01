import { icons } from './icons.mjs';

export const PAGES = [
  { key: 'home', slug: '' },
  { key: 'lamb', slug: 'lamb', species: 'lamb' },
  { key: 'sheep', slug: 'sheep', species: 'sheep' },
  { key: 'beef', slug: 'beef', species: 'beef' },
  { key: 'goat', slug: 'goat', species: 'goat' },
  { key: 'turkey', slug: 'turkey', species: 'turkey' },
  { key: 'wholeLamb', slug: 'whole-lamb' },
  { key: 'privateLabel', slug: 'private-label' },
  { key: 'delivery', slug: 'delivery' },
  { key: 'quote', slug: 'quote' },
  { key: 'contact', slug: 'contact' },
  { key: 'privacy', slug: 'privacy' },
];

export const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
// *emphasis* → <em>, after escaping. Two short first words stay together, so that no single coloured word hangs at the end of a line
// (long pairs may part: joined they would not fit on a small phone)
export const em = (v) => esc(v).replace(/\*(.+?)\*/g, (_, t) => `<em>${t.replace(/^\S+ \S+/, (m) => (m.length < 16 ? m.replace(' ', '&nbsp;') : m))}</em>`);
export const strip = (v) => String(v ?? '').replace(/\*/g, '');
export const plain = (v) => strip(v).replace(/\u00ad/g, ''); // without soft hyphens: for messages, page titles and structured data

export function get(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

// A number and its unit stay on one line ("3 tonnes", "5 أطنان", "20 kg", "per kg", "06:00 Uhr"): the texts are written with a normal space, the pages get a fixed one
export const UNIT_GAP = /(\d|(?<!\p{L})(?:per|pro|za|al|au|le|por|in|en|v)) (?=(?:kg|t|Uhr)(?!\p{L})|[Tt]on|tun|طن|أطنان|كغ|كيلوغرام|يورو)/gu;
export function fill(str, vars = {}) {
  return String(str ?? '').replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)).replace(UNIT_GAP, '$1\u00a0').replace(/ ([–—]) /g, '\u00a0$1 '); // no line begins with a dash
}

/* What is on sale (src/data/offer.json). everythingElse decides about all products that are not listed there:
   "hidden" = the site does not mention them, "sold-out" = shown and marked as sold out, "available" = the full range can be ordered.
   With the first two the pages use the texts under "offer" in src/content/*.json. */
export const isLimited = (site) => ['hidden', 'sold-out'].includes((site.offer || {}).everythingElse);
export const isHidden = (site) => (site.offer || {}).everythingElse === 'hidden';

// The pages of the site. With "hidden", an animal without a listed product and a service that is not offered have none
export function sitePages(site, products) {
  if (!isHidden(site)) return PAGES;
  const O = site.offer, listed = products.species.filter((s) => s.items.some((it) => it.id in O.products)).map((s) => s.key);
  return PAGES.filter((p) => (p.species ? listed.includes(p.species) : !['wholeLamb', 'privateLabel'].includes(p.key) || (O.services || {})[p.key]));
}

// The texts of one language for the current offer: what stands under "overrides" replaces the text with that path (for example "offer.strip")
export function siteTexts(content, site) {
  const O = site.offer || {}, c = structuredClone(content), all = c.overrides || {};
  delete c.overrides;
  const use = [isHidden(site) && 'hidden', isLimited(site) && (O.products['goat-whole-carcass'] || {}).soldOut && 'goatSoldOut'].filter(Boolean);
  for (const k of use) for (const [path, text] of Object.entries(all[k] || {})) {
    const keys = path.split('.'), last = keys.pop(), at = get(c, keys.join('.'));
    if (!at || typeof at[last] !== 'string') throw new Error(`${c.meta.lang}: overrides.${k} replaces "${path}", which does not exist`);
    at[last] = text;
  }
  return c;
}
const locale = (lang) => (lang === 'ar' ? 'ar-u-nu-latn' : lang);
export function money(lang, n, digits = 2) {
  const o = { minimumFractionDigits: digits, maximumFractionDigits: digits };
  if (lang === 'ar') return `${new Intl.NumberFormat(locale(lang), o).format(n)}\u00a0يورو`; // "10.50 يورو" keeps the reading order in Arabic sentences
  return new Intl.NumberFormat(lang, { style: 'currency', currency: 'EUR', ...o }).format(n);
}
// The price steps of a product: [{ kg, over, perKg }], over = the price applies only above this weight. Empty: sold by quote
export const priceSteps = (site, id) => ((((site.offer || {}).products || {})[id] || {}).prices || []).map((x) => ({ kg: x.fromKg ?? x.aboveKg, over: x.fromKg == null, perKg: x.perKg }));
// "€9.80–€10.80", "20–22 kg": the two figures are never torn apart at the end of a line. In Arabic in words, because a dash between two numbers can be read from either side
const span = (lang, a, b, unit) => (a === b ? `${b}${unit}` : lang === 'ar' ? `من ${a} إلى ${b}${unit}` : `${a}\u2060–\u2060${b}${unit}`);
function priceSpan(site, lang, id) {
  const p = priceSteps(site, id).map((x) => x.perKg);
  if (!p.length) return null;
  const lo = Math.min(...p), hi = Math.max(...p);
  if (lo === hi) return money(lang, lo);
  const n = new Intl.NumberFormat(locale(lang), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return lang === 'en' || lang === 'tr' ? span(lang, money(lang, lo), money(lang, hi), '') : span(lang, n.format(lo), n.format(hi), '\u00a0' + (lang === 'ar' ? 'يورو' : '€'));
}
// {lambPrice}, {sheepPrice}, {weight}, {min}, {deposit} and {rest} can be used in any text; they come from src/data/offer.json
export function offerVars(site, lang, kg = 'kg') {
  const o = site.offer || {};
  const pct = (n) => (lang === 'ar' ? `\u200e${n}%\u200e` : new Intl.NumberFormat(lang, { style: 'percent', maximumFractionDigits: 0 }).format(n / 100));
  const lamb = priceSpan(site, lang, 'lamb-whole-carcass'), sheep = priceSpan(site, lang, 'sheep-whole-carcass');
  const deposit = o.depositPercent ?? 50;
  return { ...(lamb == null ? {} : { lambPrice: lamb }), ...(sheep == null ? {} : { sheepPrice: sheep }), ...(o.lambWeightKg ? { weight: span(lang, ...o.lambWeightKg, `\u00a0${kg}`) } : {}), ...(o.minOrderKg ? { min: `${new Intl.NumberFormat(locale(lang)).format(o.minOrderKg)}\u00a0${kg}` } : {}), deposit: pct(deposit), rest: pct(100 - deposit) };
}

// The same with {destinations}: the countries where delivery is included in the price, as a list ("Germany, Austria and the Netherlands");
// offer.inList holds the names that need an article there
export function textVars(site, lang, c, en) {
  const countries = ((site.offer || {}).deliveryIncluded || []).map((k) => strip(get(c, 'offer.inList.' + k) ?? get(c, 'countries.' + k) ?? get(en, 'countries.' + k)).replace(/ /g, '\u00a0').replace(/-(?!\u2060)/g, '-\u2060')); // a country name is never split
  return { ...offerVars(site, lang, get(c, 'units.kg')), destinations: new Intl.ListFormat(lang === 'en' ? 'en-GB' : lang, { type: 'conjunction' }).format(countries) };
}

export function makeCtx({ lang, content, en, site, products, record, svgs, mode, assetVersion, page, langNames }) {
  const c = content;
  const dir = c.meta.dir || 'ltr';
  const O = site.offer || { products: {} };
  const limited = isLimited(site), hidden = isHidden(site);
  const pages = sitePages(site, products).map((p) => p.key);
  const canOrder = (id) => id in O.products && !O.products[id].soldOut;
  const base = textVars(site, lang, c, en);
  const fillDeep = (v) => (typeof v === 'string' ? fill(v, base) : Array.isArray(v) ? v.map(fillDeep) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fillDeep(x)])) : v);
  const pageDir = (key, l = lang) => {
    const p = PAGES.find((x) => x.key === key);
    return `/${l}/${p.slug ? p.slug + '/' : ''}`;
  };
  const here = pageDir(page.key);
  const rel = (to) => {
    // relative path from "here" (a directory) to "to" (directory or file path)
    const from = here.split('/').filter(Boolean);
    const target = to.split('/').filter(Boolean);
    let i = 0;
    while (i < from.length && i < target.length && from[i] === target[i]) i++;
    const up = from.slice(i).map(() => '..');
    const down = target.slice(i);
    const out = [...up, ...down].join('/');
    return out || '.';
  };
  const listed = limited ? Object.entries(O.products).map(([id, p]) => ({ id, key: products.species.find((s) => s.items.some((it) => it.id === id)).key, steps: priceSteps(site, id), on: canOrder(id) })) : [];
  const ctx = {
    lang, dir, c, en, site, products, record, svgs, mode, page, limited, hidden,
    hasPage: (key) => pages.includes(key),
    onSale: (id) => !limited || canOrder(id),
    speciesOnSale: (key) => products.species.find((s) => s.key === key).items.filter((it) => !limited || canOrder(it.id)),
    serviceOn: (key) => !limited || !!(O.services || {})[key],
    // the listed products: [{ id, key: 'lamb' | 'sheep' | 'goat', steps, on }] – without price steps they are sold by quote, on = false: sold out; offers: only what can be ordered
    listed, offers: listed.filter((x) => x.on),
    priced: (id) => priceSteps(site, id).length > 0,
    priceSpan: (id) => priceSpan(site, lang, id) || '',
    t: (path, vars) => {
      const v = get(c, path) ?? get(en, path);
      if (v == null) { console.warn(`[i18n] missing ${lang}:${path}`); return ''; }
      return esc(fill(v, { ...base, ...vars }));
    },
    tm: (path, vars) => {
      const v = get(c, path) ?? get(en, path);
      return em(fill(v ?? '', { ...base, ...vars }));
    },
    raw: (path) => fillDeep(get(c, path) ?? get(en, path)),
    url: (key, l = lang, hash = '') => {
      const d = pageDir(key, l);
      if (mode === 'prod' || mode === 'abs') return d + hash;
      const r = rel(d);
      return (r === '.' ? '' : r + '/') + 'index.html' + hash;
    },
    absUrl: (key, l = lang) => site.baseUrl + pageDir(key, l),
    asset: (p) => {
      const q = assetVersion ? `?v=${assetVersion}` : '';
      if (mode === 'prod' || mode === 'abs') return `/${p}${q}`;
      return `${rel('/' + p)}${q}`;
    },
    rootFile: (p) => (mode === 'prod' || mode === 'abs') ? `/${p}` : rel('/' + p),
    langNames,
    num: (n, d = 2) => new Intl.NumberFormat(lang === 'ar' ? 'ar-u-nu-latn' : lang, { minimumFractionDigits: d, maximumFractionDigits: d }).format(n),
    pct: (n) => new Intl.NumberFormat(lang === 'ar' ? 'ar-u-nu-latn' : lang, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n),
    svg: (name, opts) => inlineSvg(svgs, name, opts),
  };
  return ctx;
}

let svgCounter = 0;
export function inlineSvg(svgs, name, { cls = '', label = '', quiet = false } = {}) {
  const src = svgs[name];
  if (!src) return `<div class="svg-missing" data-missing="${esc(name)}"></div>`;
  const uid = `u${++svgCounter}`;
  let out = src.replace(/<\?xml[^>]*>/g, '').replace(/<!--[\s\S]*?-->/g, '').trim();
  const ids = [...out.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  for (const id of ids) {
    const re = new RegExp(`(["(#])${id.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}([")])`, 'g');
    out = out.replace(new RegExp(`\\sid="${id}"`, 'g'), ` id="${id}-${uid}"`).replace(re, `$1${id}-${uid}$2`);
  }
  const a11y = label ? ` role="img" aria-label="${esc(label)}"` : ' aria-hidden="true" focusable="false"';
  out = out.replace(/<svg\b([^>]*)>/, (m, attrs) => {
    let a = attrs.replace(/\s(width|height)="[^"]*"/g, '');
    if (/class="/.test(a)) a = a.replace(/class="([^"]*)"/, `class="$1 ${cls}${quiet ? ' cutmap--quiet' : ''}"`);
    else a += ` class="${cls}${quiet ? ' cutmap--quiet' : ''}"`;
    return `<svg${a}${a11y}>`;
  });
  return out;
}

/* ---------------- Small components ---------------- */
export function halalChip(ctx, extra = '') {
  // In Arabic the localized word already is حلال, so pair it with the Latin "HALAL" instead of repeating it.
  if (ctx.lang === 'ar') return `<span class="halal ${extra}"><span class="halal__ar">حلال</span><span class="halal__dot" aria-hidden="true"></span><span lang="en" dir="ltr">HALAL</span></span>`;
  return `<span class="halal ${extra}"><span>${ctx.t('common.halal')}</span><span class="halal__dot" aria-hidden="true"></span><span class="halal__ar" lang="ar">حلال</span></span>`;
}

export function eyebrow(idx, text, { rule = true, after = '' } = {}) {
  return `<p class="eyebrow">${idx ? `<span class="eyebrow__idx">${esc(idx)}</span>` : ''}${rule ? '<span class="eyebrow__rule" aria-hidden="true"></span>' : ''}<span>${text}</span>${after}</p>`;
}

// Colon after a label: French puts a no-break space before it
export const colon = (ctx) => (ctx.lang === 'fr' ? '\u00a0: ' : ': ');

/* ---------------- What is on sale now ---------------- */
// What can be ordered comes first in menus and lists; with the whole range on sale the order of products.json stays
export const speciesInOrder = (ctx) => { const all = ctx.products.species.map((s) => s.key).filter(ctx.hasPage), on = (k) => ctx.speciesOnSale(k).length > 0; return [...all.filter(on), ...all.filter((k) => !on(k))]; };

// A kind of meat that is on the site, but sold out at the moment
export const isGone = (ctx, key) => ctx.limited && ctx.products.species.some((s) => s.key === key) && !ctx.speciesOnSale(key).length;

// Of these products: true = one can be ordered at a fixed price, 'quote' = only with a quote, which also confirms the availability, false = all sold out
export const saleState = (ctx, items) => (items.some((it) => ctx.priced(it.id)) ? true : items.length ? 'quote' : false);
export function saleTag(ctx, state) {
  return `<span class="tag tag--${state ? 'on' : 'off'}">${ctx.t(state === 'quote' ? 'offer.onQuote' : state ? 'offer.on' : 'offer.off')}</span>`;
}

// Thin notice above the header on every page
export function offerStrip(ctx) {
  if (!ctx.limited) return '';
  const href = ctx.page.key === 'home' && ctx.mode !== 'abs' ? '#offer' : ctx.url('home', ctx.lang, '#offer');
  return `<aside class="strip" aria-label="${ctx.t('offer.eyebrow')}"><div class="wrap strip__in"><p>${ctx.t('offer.strip')}</p><a href="${href}">${ctx.t('offer.stripCta')}</a></div></aside>`;
}

// Quantity, payment, delivery. path: 'offer.terms' for a product with a price (its box about delivery leads to the check of the address), its own terms for a product by quote.
// items: only the boxes, for a longer list
export function offerTerms(ctx, { heading = 'h3', path = 'offer.terms', items = false } = {}) {
  const boxes = (ctx.raw(path) || []).map((p, i) => `<li class="rv rv-d${i}">${[icons.scale, icons.euro, icons.truck][i] || icons.check}<${heading} class="h3">${esc(p.t)}</${heading}><p>${esc(p.d)}</p>${i === 2 && path === 'offer.terms' ? `<a class="link-arrow" href="${ctx.url('delivery')}#check">${ctx.t('offer.check.button')}${icons.arrow}</a>` : ''}</li>`).join('');
  return items ? boxes : `<ul class="pillars">${boxes}</ul>`;
}

// The price steps of a product, as on the printed offer: "From 3 t to under 5 t  €10.80/kg". site.js marks the step that fits the weight in the order form
export function rates(ctx, id, key) {
  const S = priceSteps(ctx.site, id), t = (kg) => new Intl.NumberFormat(ctx.lang === 'ar' ? 'ar-u-nu-latn' : ctx.lang, { maximumFractionDigits: 3 }).format(kg / 1000);
  if (!S.length) return '';
  const label = (s, n) => (n ? ctx.t(n.over ? 'offer.steps.to' : 'offer.steps.under', { a: t(s.kg), b: t(n.kg) }) : ctx.t(s.over ? 'offer.steps.over' : 'offer.steps.from', { a: t(s.kg) }));
  // the sign stands where the language puts it: before the large figure, or small behind it ("10,80 €/kg")
  const figure = (n) => { const [, a, b] = money(ctx.lang, n).match(/^(.*?)\s*(€|يورو)?$/); return `<b>${esc(a)}</b>${b ? '\u00a0' : ''}<span>${esc(b || '')}${ctx.t('offer.steps.unit')}</span>`; };
  return `<div class="rates rates--${key}"><p class="sr-only">${ctx.t('offer.steps.title')}</p><dl>${S.map((s, i) => `<div data-step="${i}"><dt>${label(s, S[i + 1])}</dt><dd>${figure(s.perKg)}</dd></div>`).join('')}</dl></div>`;
}

// "€9.80–€10.80 per kg", or "Price and availability confirmed by quote"
export function priceLine(ctx, id, cls = 'price') {
  const p = ctx.priceSpan(id);
  return p ? `<span class="${cls}"><b>${esc(p)}</b> <span>${ctx.t('offer.perKg')}</span></span>` : `<span class="${cls} ${cls}--ask"><b>${ctx.t('offer.byQuote')}</b></span>`;
}

// The order form with one product already chosen
export const orderUrl = (ctx, key) => `${ctx.url('quote')}?product=${key}`;

// On the order page a link to the form only goes up to it: loading the page again would lose what the customer has typed
const quoteUrl = (ctx) => (ctx.page.key === 'quote' ? '#f-products' : ctx.url('quote'));

// The main button of a page: with the whole range on sale a quote; now an order for lamb or sheep, and on the goat page a quote for kid goat
export function mainCta(ctx) {
  if (!ctx.limited) return { href: quoteUrl(ctx), label: ctx.t('common.requestQuote'), short: ctx.t('nav.quote') };
  const o = ctx.offers.find((x) => x.key === ctx.page.key) || ctx.offers[0];
  const label = ctx.t(o.steps.length ? 'offer.order' : 'offer.quote');
  return { href: o === ctx.offers[0] ? quoteUrl(ctx) : orderUrl(ctx, o.key), label, short: label };
}

// Beside each product on sale: the approved sample certificate or, until there is one, a WhatsApp message that asks for it
export function certLink(ctx) {
  const file = (ctx.site.offer || {}).sampleCertificate;
  return tabLink(ctx, file ? ctx.rootFile(file) : waHref(ctx, ctx.raw('offer.cert.msg')), file ? icons.doc : icons.whatsapp, ctx.t(file ? 'offer.cert.view' : 'offer.cert.ask'));
}
const tabLink = (ctx, href, icon, label) => `<a class="link-arrow" href="${href}" target="_blank" rel="noopener">${icon}<span>${label}</span><span class="sr-only"> (${ctx.t('a11y.newTab')})</span></a>`;
// A WhatsApp message that asks for the live video call
export const liveLink = (ctx) => tabLink(ctx, waHref(ctx, ctx.raw('offer.live.msg')), icons.whatsapp, ctx.t('offer.live.ask'));

// Search and share description of a page whose products are sold out right now ("Halal beef: sold out. We are currently selling …")
export const goneDescription = (ctx, nameKey) => `${ctx.raw('offer.gone.meta').replace('{name}', strip(ctx.raw(nameKey)))} ${ctx.raw('offer.gone.d')}`;

// In the page hero of something that is sold out: what can be ordered instead
export function soldOutNote(ctx, { note = true, href = ctx.url('home', ctx.lang, '#offer') } = {}) {
  return `${note ? `<p class="gone">${saleTag(ctx, false)}<span>${ctx.t('offer.gone.d')}</span></p>
        ` : ''}<div class="actions"><a class="btn" href="${href}">${ctx.t('offer.gone.cta')}${icons.arrow}</a>${btnWa(ctx)}</div>`;
}

export function waHref(ctx, text = '') {
  return `${ctx.site.whatsapp}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

export function btnQuote(ctx, { label, href, cls = '' } = {}) {
  const main = mainCta(ctx);
  return `<a class="btn ${cls}" href="${href || main.href}">${label || main.label}${icons.arrow}</a>`;
}
export function btnWa(ctx, { label, cls = 'btn--ghost' } = {}) {
  return `<a class="btn ${cls} btn--wa" href="${waHref(ctx)}" target="_blank" rel="noopener">${icons.whatsapp}<span>${label || ctx.t('common.whatsappUs')}</span><span class="sr-only"> (${ctx.t('a11y.newTab')})</span></a>`;
}

// Logo file from src/assets/img/brand (traced vector, see tools/logo-build.mjs).
// name: horizontal | compact | stacked | monogram | wordmark (+ -ink: for light backgrounds)
export function logo(ctx, name, alt = 'MEATELDA', cls = '') {
  const key = name.replace(/-ink$/, '');
  const S = ctx.site.logo.sizes[key];
  return `<img${cls ? ` class="${cls}"` : ''} src="${ctx.rootFile(`assets/img/brand/${name}.svg`)}?v=${ctx.site.logo.v}" width="${S.w}" height="${S.h}" alt="${esc(alt)}">`;
}

export function recordCard(ctx, { mini = false } = {}) {
  const R = ctx.record;
  const net = R.cuts.reduce((a, r) => a + r.kg, 0);
  const accounted = net + R.bonesKg + R.trimKg;
  const loss = Math.max(0, R.carcassKg - accounted);
  const share = (kg) => kg / R.carcassKg;
  const rows = mini ? R.cuts.slice(0, 3) : R.cuts;
  const kg = ctx.t('common.kg');
  const bar = `<div class="record__bar" aria-hidden="true"><i class="b-cuts" style="width:${(share(net) * 100).toFixed(1)}%"></i><i class="b-bones" style="width:${(share(R.bonesKg) * 100).toFixed(1)}%"></i><i class="b-trim" style="width:${(share(R.trimKg) * 100).toFixed(1)}%"></i><i class="b-loss" style="width:${Math.max(0.6, share(loss) * 100).toFixed(1)}%"></i></div>`;
  const legend = `<div class="record__legend" aria-hidden="true"><span style="--c:var(--claret)">${ctx.t('record.netTotal')}</span><span style="--c:var(--gold)">${ctx.t('record.bones')}</span><span style="--c:var(--sage)">${ctx.t('record.trim')}</span></div>`;
  return `<figure class="record ${mini ? 'ticket' : ''}${R.illustrative ? ' record--illus' : ''}" aria-label="${ctx.t('record.title').replace(/\xad/g, '')}">
  <div class="record__head">
    <div class="record__brand">${logo(ctx, 'compact-ink', 'MEATELDA')}</div>
    <div class="record__title"><strong>${ctx.t('record.title')}</strong><span class="record__ref">${ctx.t('record.ref')} <span class="nowrap">${esc(R.reference)}</span></span></div>
  </div>
  <div class="record__carcass"><span>${ctx.t('record.carcass')}</span><strong>${ctx.num(R.carcassKg)}<small>${kg}</small></strong></div>
  ${bar}${mini ? '' : legend}
  <table>
    <thead><tr><th scope="col">${ctx.t('record.cut')}</th>${mini ? '' : `<th scope="col">${ctx.t('record.count')}</th>`}<th scope="col">${ctx.t('record.weight')}</th>${mini ? '' : `<th scope="col">${ctx.t('record.share')}</th>`}</tr></thead>
    <tbody>
      ${rows.map((r) => `<tr><td>${ctx.t('record.rows.' + r.key)}</td>${mini ? '' : `<td>${esc(r.count || '—')}</td>`}<td>${ctx.num(r.kg)}</td>${mini ? '' : `<td class="c-share">${ctx.pct(share(r.kg))}<span class="bar" style="width:${(share(r.kg) * 100 * 3).toFixed(1)}%"></span></td>`}</tr>`).join('')}
      ${mini ? `<tr class="r-sub"><td>${ctx.t('record.netTotal')}</td><td>${ctx.num(net)}</td></tr>` : `
      <tr class="r-sub"><td>${ctx.t('record.netTotal')}</td><td></td><td>${ctx.num(net)}</td><td class="c-share">${ctx.pct(share(net))}</td></tr>
      <tr><td>${ctx.t('record.bones')}</td><td></td><td>${ctx.num(R.bonesKg)}</td><td class="c-share">${ctx.pct(share(R.bonesKg))}</td></tr>
      <tr><td>${ctx.t('record.trim')}</td><td></td><td>${ctx.num(R.trimKg)}</td><td class="c-share">${ctx.pct(share(R.trimKg))}</td></tr>
      <tr><td>${ctx.t('record.loss')}</td><td></td><td>${ctx.num(loss)}</td><td class="c-share">${ctx.pct(share(loss))}</td></tr>
      <tr class="r-total"><td>${ctx.t('record.carcass')}</td><td></td><td>${ctx.num(R.carcassKg)}</td><td class="c-share">${ctx.pct(1)}</td></tr>`}
    </tbody>
  </table>
  ${R.illustrative ? `<span class="stamp" aria-hidden="true">${ctx.t('record.stamp')}</span>` : ''}
  ${!mini && R.illustrative ? `<figcaption class="record__note">${ctx.t('record.note')}</figcaption>` : ''}
</figure>`;
}

export function ctaBand(ctx) {
  const s = ctx.site;
  return `<section class="cta-band" aria-labelledby="cta-title">
  <div class="wrap cta-band__grid">
    <div>
      <h2 class="h2" id="cta-title">${ctx.tm('cta.title')}</h2>
      <p class="lead">${ctx.t(!ctx.limited ? 'cta.lead' : ctx.offers.some((o) => o.key === ctx.page.key) ? `offer.form.${ctx.page.key}.lead` : 'offer.ctaLead')}</p>
      <div class="actions">${btnQuote(ctx)}${btnWa(ctx)}</div>
    </div>
    <div>
      <p class="direct__or">${ctx.t('cta.or')}</p>
      <div class="direct">
        <a href="tel:${s.phoneHref}"><span>${icons.phone}<span class="ltr">${esc(s.phone)}</span></span><small>${ctx.t('common.call')}</small></a>
        <a href="${waHref(ctx)}" target="_blank" rel="noopener"><span>${icons.whatsapp}<span class="ltr">${esc(waNumber(s))}</span></span><small>${ctx.t('common.whatsapp')}</small></a>
        <a href="mailto:${s.email}"><span>${icons.mail}<span class="ltr">${esc(s.email)}</span></span><small>${ctx.t('common.email')}</small></a>
      </div>
    </div>
  </div>
</section>`;
}

export function faqBlock(ctx, path) {
  const items = ctx.raw(path) || [];
  return `<div class="faq">${items.map((f) => `<details><summary>${esc(f.q)}<i aria-hidden="true"></i></summary><p>${esc(f.a)}</p></details>`).join('')}</div>`;
}

export function stepsList(ctx, path, { headingTag = 'h3' } = {}) {
  const steps = ctx.raw(path) || [];
  return `<ol class="steps">${steps.map((st, i) => `<li class="rv rv-d${i % 4}"><${headingTag}>${esc(st.t)}</${headingTag}><p>${esc(st.d)}</p></li>`).join('')}</ol>`;
}

export function crumbs(ctx, items) {
  const all = [{ name: ctx.t('nav.home'), href: ctx.url('home') }, ...items];
  return `<nav aria-label="${ctx.t('nav.breadcrumb')}"><ol class="crumbs">${all.map((it, i) => i === all.length - 1 ? `<li aria-current="page">${it.name}</li>` : `<li><a href="${it.href}">${it.name}</a></li>`).join('')}</ol></nav>`;
}

/* ---------------- Layout ---------------- */
function fontLinks(ctx) {
  if (ctx.site.fonts && ctx.site.fonts.provider === 'self') return `<link rel="stylesheet" href="${ctx.asset('assets/fonts/fonts.css')}">`;
  const latin = 'family=Fraunces:ital,opsz,wght,SOFT,WONK@0,9..144,300..600,0..100,0..1;1,9..144,300..500,0..100,0..1&family=Instrument+Sans:wght@400..700&family=DM+Mono:wght@400;500';
  const ar = '&family=Amiri:wght@400;700&family=IBM+Plex+Sans+Arabic:wght@400;600'; // 500 renders as 400 and 700 as 600: fewer files on slow mobile networks
  return `<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${latin}${ctx.lang === 'ar' ? ar : '&family=Amiri:wght@400&text=%D8%AD%D9%84%D8%A7%D9%84'}&display=swap">`;
}

export function header(ctx) {
  const n = (k) => `<li><a class="nav__link" href="${ctx.url(k)}"${ctx.page.key === k ? ' aria-current="page"' : ''}>${ctx.t('nav.' + k)}</a></li>`;
  // with only the listed products on the site the menu is short: it has room for the contact page and fits on smaller screens (hdr--short)
  const more = (ctx.hidden ? ['delivery', 'wholeLamb', 'privateLabel', 'contact'] : ctx.limited ? ['delivery', 'wholeLamb', 'privateLabel'] : ['wholeLamb', 'privateLabel', 'delivery']).filter(ctx.hasPage);
  const moreSmall = (ctx.limited ? ['delivery', 'contact', 'wholeLamb', 'privateLabel'] : ['wholeLamb', 'privateLabel', 'delivery', 'contact']).filter(ctx.hasPage);
  const short = speciesInOrder(ctx).length + more.length < 6;
  const langs = ctx.site.languages;
  const cur = ctx.c.meta;
  return `<header class="hdr${short ? ' hdr--short' : ''}" data-hdr>
  <div class="wrap hdr__in">
    <a class="brand" href="${ctx.url('home')}" aria-label="MEATELDA – ${ctx.t('meta.brandSub')}${ctx.lang === 'ar' ? '،' : ','} ${ctx.t('nav.home')}">
      <picture><source media="(max-width: 640px)" srcset="${ctx.rootFile('assets/img/brand/compact.svg')}?v=${ctx.site.logo.v}" width="${ctx.site.logo.sizes.compact.w}" height="${ctx.site.logo.sizes.compact.h}">${logo(ctx, 'horizontal', '', 'brand__logo')}</picture>
    </a>
    <nav class="nav" aria-label="${ctx.t('nav.primary')}">
      <ul class="nav__list">${speciesInOrder(ctx).map(n).join('')}<li class="nav__sep" aria-hidden="true"></li>${more.map(n).join('')}</ul>
    </nav>
    <div class="hdr__tools">
      <div class="lang" data-lang>
        <button class="lang__btn" type="button" aria-expanded="false" aria-controls="lang-menu" aria-label="${ctx.t('nav.chooseLanguage')} — ${ctx.t('a11y.currentLanguage', { lang: cur.nativeName })}">${icons.globe}<span>${ctx.lang.toUpperCase()}</span>${icons.chev}</button>
        <ul class="lang__menu" id="lang-menu" hidden>
          ${langs.map((l) => `<li><a href="${ctx.url(ctx.page.key, l)}" hreflang="${l}" lang="${l}" data-setlang="${l}"${l === ctx.lang ? ' aria-current="true"' : ''}>${esc(ctx.langNames[l])}<span>${l.toUpperCase()}</span></a></li>`).join('')}
        </ul>
      </div>
      ${ctx.limited ? '' : `<button class="qbtn" type="button" data-drawer-open aria-label="${ctx.t('nav.quoteList')}">${icons.list}<span class="qbtn__count" data-qcount aria-hidden="true">0</span></button>`}
      <a class="btn btn--sm hdr__cta" href="${mainCta(ctx).href}">${mainCta(ctx).short}</a>
      <button class="burger" type="button" aria-expanded="false" aria-controls="mnav" aria-label="${ctx.t('nav.menu')}" data-burger><span></span></button>
    </div>
  </div>
</header>
<div class="mnav" id="mnav" hidden>
  <ul class="mnav__list">
    ${[...speciesInOrder(ctx), ...moreSmall].map((k, i) => `<li><a href="${ctx.url(k)}"${ctx.page.key === k ? ' aria-current="page"' : ''}>${ctx.t('nav.' + k)}<span>${isGone(ctx, k) ? ctx.t('offer.off') : `0${i + 1}`}</span></a></li>`).join('')}
  </ul>
  <div class="mnav__contact">
    ${btnQuote(ctx, { cls: 'btn--block' })}
    ${btnWa(ctx, { cls: 'btn--ghost btn--block' })}
    <a class="btn btn--ghost btn--block" href="tel:${ctx.site.phoneHref}">${icons.phone}<span class="ltr">${esc(ctx.site.phone)}</span></a>
  </div>
  <div>
    <p class="eyebrow">${ctx.t('nav.language')}</p>
    <div class="mnav__langs">${langs.map((l) => `<a href="${ctx.url(ctx.page.key, l)}" hreflang="${l}" lang="${l}" data-setlang="${l}"${l === ctx.lang ? ' aria-current="true"' : ''}>${esc(ctx.langNames[l])}</a>`).join('')}</div>
  </div>
</div>`;
}

export function footer(ctx) {
  const s = ctx.site;
  const L = s.legal || {};
  const legalLine = [
    L.companyName ? `${ctx.t('footer.operator')}${colon(ctx)}<bdi>${esc(L.companyName)}</bdi>` : '', legalAddress(ctx, { html: true }),
    L.ico ? `<span class="nowrap">${ctx.t('footer.ico')}${colon(ctx)}<bdi>${esc(L.ico)}</bdi></span>` : '', L.vat ? `<span class="nowrap">${ctx.t('footer.vat')}${colon(ctx)}<bdi>${esc(L.vat)}</bdi></span>` : '', esc(L.registry || ''),
  ].filter(Boolean).join('&nbsp;· ');
  const social = socialLinks(ctx).map((x) => `<a href="${esc(x.href)}" target="_blank" rel="noopener" aria-label="${x.name} (${ctx.t('a11y.newTab')})">${x.icon}</a>`).join('');
  const year = new Date().getFullYear();
  return `<footer class="ftr">
  <div class="wrap">
    <div class="ftr__grid">
      <div class="ftr__about">
        <a class="ftr__brand" href="${ctx.url('home')}" aria-label="MEATELDA – ${ctx.t('meta.brandSub')}">${logo(ctx, 'stacked', '')}</a>
        <p class="ftr__tag">${ctx.t('meta.tagline')}</p>
        <p>${ctx.t(ctx.limited ? 'offer.hero.lead' : 'footer.about')}</p>
        ${social ? `<div class="social" role="group" aria-label="${ctx.t('footer.follow')}">${social}</div>` : ''}
      </div>
      <div><h2>${ctx.t('footer.products')}</h2><ul>${speciesInOrder(ctx).map((k) => `<li><a href="${ctx.url(k)}">${ctx.t('species.' + k + '.halalName')}</a>${isGone(ctx, k) ? ` <small class="ftr__off">${ctx.t('offer.off')}</small>` : ''}</li>`).join('')}</ul></div>
      <div><h2>${ctx.t('footer.services')}</h2><ul>${(ctx.limited ? ['quote', 'delivery', 'wholeLamb', 'privateLabel'] : ['wholeLamb', 'privateLabel', 'delivery', 'quote']).filter(ctx.hasPage).map((k) => `<li><a href="${k === 'quote' ? quoteUrl(ctx) : ctx.url(k)}">${ctx.t(k === 'quote' && ctx.limited ? 'offer.order' : 'nav.' + k)}</a></li>`).join('')}</ul></div>
      <div><h2>${ctx.t('footer.company')}</h2><ul><li><a href="${ctx.url('contact')}">${ctx.t('nav.contact')}</a></li><li><a href="${ctx.url('privacy')}">${ctx.t('footer.privacy')}</a></li></ul></div>
      <div class="ftr__reach"><h2>${ctx.t('footer.contact')}</h2>
        <ul class="ftr__contact">
          ${[...mainContacts(ctx), ...countryContacts(ctx)].map((c) => `<li><small>${c.name}</small>${contactActions(ctx, c, 'ftr')}</li>`).join('')}
          <li><a href="mailto:${s.email}">${esc(s.email)}</a></li>
        </ul>
        <h2 class="mt-2">${ctx.t('nav.language')}</h2>
        <div class="ftr__langs">${s.languages.map((l) => `<a href="${ctx.url(ctx.page.key, l)}" hreflang="${l}" lang="${l}" data-setlang="${l}"${l === ctx.lang ? ' aria-current="true"' : ''}>${l.toUpperCase()}</a>`).join('')}</div>
      </div>
    </div>
    <svg class="ftr__word" viewBox="${ctx.site.logo.wordmark.viewBox}" aria-hidden="true" focusable="false"><path fill-rule="evenodd" d="${ctx.site.logo.wordmark.d}"/></svg>
    <div class="ftr__legal">
      <span>© ${year} MEATELDA. ${ctx.t('footer.rights')}${legalLine ? `<span class="ftr__firm">${legalLine}</span>` : ''}</span>
      <span>${halalChip(ctx)}&nbsp; ${ctx.t('common.allHalal')}</span>
    </div>
  </div>
</footer>`;
}

function chrome(ctx) {
  return `<a class="wa-fab" href="${waHref(ctx)}" target="_blank" rel="noopener" aria-label="${ctx.t('a11y.whatsappFab')} (${ctx.t('a11y.newTab')})">${icons.whatsapp}<span>WhatsApp</span></a>
<div class="actionbar${ctx.page.key === 'quote' ? ' actionbar--form' : ''}">
  ${ctx.page.key === 'quote' ? // below the form an order button would look like its send button: WhatsApp takes its place
    `<a class="btn actionbar__ic--wa" href="${waHref(ctx)}" target="_blank" rel="noopener" aria-label="${ctx.t('a11y.whatsappFab')} (${ctx.t('a11y.newTab')})">${icons.whatsapp}<span>WhatsApp</span></a>`
    : `<a class="btn" href="${mainCta(ctx).href}">${mainCta(ctx).short}</a>
  <a class="actionbar__ic actionbar__ic--wa" href="${waHref(ctx)}" target="_blank" rel="noopener" aria-label="${ctx.t('a11y.whatsappFab')}">${icons.whatsapp}</a>`}
  <a class="actionbar__ic" href="tel:${ctx.site.phoneHref}" aria-label="${ctx.t('common.callUs')} ${esc(ctx.site.phone)}">${icons.phone}</a>
</div>
${ctx.limited ? '' : `<div class="scrim" data-scrim></div>
<aside class="drawer" id="drawer" aria-labelledby="drawer-title" role="dialog" aria-modal="true" data-drawer>
  <div class="drawer__head"><h2 id="drawer-title">${ctx.t('drawer.title')}</h2><button class="drawer__x" type="button" data-drawer-close aria-label="${ctx.t('common.close')}">${icons.x}</button></div>
  <div class="drawer__body" data-drawer-body></div>
  <div class="drawer__foot"><a class="btn btn--block" href="${quoteUrl(ctx)}" data-drawer-send>${ctx.t('drawer.send')}${icons.arrow}</a><button class="btn btn--ghost btn--sm" type="button" data-drawer-clear>${ctx.t('drawer.clear')}</button></div>
</aside>`}
<div class="toast" role="status" aria-live="polite" data-toast></div>`;
}

// The texts of the order form for one product: sheep shares what it does not have itself with lamb, without the step about the live video
export const formTexts = (ctx, key) => { const F = ctx.raw('offer.form'); return key === 'sheep' ? { ...F.lamb, next: F.lamb.next.filter((x, i) => i !== 3), ...F.sheep } : F[key]; };

export function i18nPayload(ctx) {
  const P = {};
  for (const sp of ctx.products.species) for (const it of sp.items) if (!ctx.hidden || it.id in ctx.site.offer.products) P[it.id] = { n: strip(ctx.raw('products.' + it.id + '.name')), s: sp.key, u: it.unit };
  const O = ctx.site.offer || {};
  return {
    lang: ctx.lang, dir: ctx.dir,
    // only while the rest of the range is sold out: what can be ordered, its price steps [from kg, 1 = only above it, price per kg], the order terms and the texts of the order form
    offer: ctx.limited ? {
      products: Object.fromEntries(ctx.offers.map((o) => [o.key, { name: plain(ctx.raw('offer.names.' + o.id)), steps: o.steps.length ? o.steps.map((s) => [s.kg, +s.over, s.perKg]) : null, submit: formTexts(ctx, o.key).submit, title: formTexts(ctx, o.key).sum }])),
      custom: { submit: ctx.raw('offer.form.goat.submit'), title: ctx.raw('offer.form.goat.sum') }, // a country where delivery is not included: a quote request
      min: O.minOrderKg, deposit: O.depositPercent, included: O.deliveryIncluded,
      t: { ...ctx.raw('offer.calc'), code: ctx.raw('offer.code'), errMin: ctx.raw('offer.form.errMin'), errKg: ctx.raw('offer.form.errKg'), errDate: ctx.raw('offer.form.errDate'), vat: ctx.raw('offer.form.vat'), street: ctx.raw('offer.form.street'), product: ctx.raw('quote.products.product'), yes: ctx.raw('delivery.check.yes'), no: ctx.raw('delivery.check.no'), order: ctx.raw('offer.order'), quote: ctx.raw('offer.quote') },
    } : null,
    urls: { quote: ctx.url('quote'), privacy: ctx.url('privacy'), ...(ctx.hasPage('wholeLamb') ? { wholeLamb: ctx.url('wholeLamb') } : {}) },
    site: { email: ctx.site.email, wa: ctx.site.whatsappNumber, phone: ctx.site.phone },
    form: { provider: ctx.site.form.provider, endpoint: ctx.site.form.endpoint, accessKey: ctx.site.form.accessKey },
    products: P,
    species: Object.fromEntries(Object.entries(ctx.raw('species')).filter(([k]) => ctx.hasPage(k)).map(([k, v]) => [k, v.name])),
    units: ctx.raw('units'),
    t: {
      add: ctx.raw('common.addToQuote'), added: ctx.raw('common.addedToQuote'), remove: ctx.raw('common.remove'), view: ctx.raw('common.viewQuoteList'),
      drawerEmpty: ctx.raw('drawer.empty'), items: ctx.raw('drawer.items'), item: ctx.raw('drawer.item'), qty: ctx.raw('drawer.qty'),
      unit: ctx.raw('quote.products.unit'), portion: ctx.raw('quote.products.portion'), portionPh: ctx.raw('quote.products.portionPh'),
      pack: ctx.raw('quote.products.pack'), packPh: ctx.raw('quote.products.packPh'), notes: ctx.raw('quote.products.notes'), notesPh: ctx.raw('quote.products.notesPh'),
      empty: ctx.raw('quote.products.empty'), browse: ctx.raw('quote.products.browse'), choose: ctx.raw('quote.products.choose'),
      custom: ctx.raw('speciesPage.customName'), ...(ctx.hasPage('wholeLamb') ? { spec: ctx.raw('wholeLamb.builder.itemName'), specAdded: ctx.raw('wholeLamb.builder.added') } : {}),
      errRequired: ctx.raw('quote.errors.required'), errEmail: ctx.raw('quote.errors.email'), errSummary: ctx.raw('quote.errors.summary'), errItems: ctx.raw('quote.errors.items'),
      sending: ctx.raw('quote.sending'), submit: ctx.raw('quote.submit'), copied: ctx.raw('quote.fallback.copied'), summaryTitle: ctx.raw('quote.summaryTitle'), fromPage: ctx.raw('quote.fromPage'),
      aQuoteCount: ctx.raw('a11y.quoteCount'), aRemove: ctx.raw('a11y.removeItem'),
      labels: {
        company: ctx.raw('quote.business.company'), type: ctx.raw('quote.business.type'), name: ctx.raw('quote.business.name'), email: ctx.raw('quote.business.email'), phone: ctx.raw('quote.business.phone'), pref: ctx.raw('quote.business.contactPref'),
        country: ctx.raw('quote.delivery.country'), city: ctx.raw('quote.delivery.city'), postcode: ctx.raw('quote.delivery.postcode'), date: ctx.raw('quote.delivery.date'), time: ctx.raw('quote.delivery.time'), frequency: ctx.raw('quote.delivery.frequency'),
        cutting: ctx.raw('quote.requirements.cutting'), packaging: ctx.raw('quote.requirements.packaging'), ...(ctx.hasPage('privateLabel') ? { privateLabel: ctx.raw('quote.requirements.privateLabel') } : {}), specRef: ctx.raw('quote.requirements.specRef'), message: ctx.raw('quote.products.notes'), products: ctx.raw('quote.products.t'),
      },
    },
  };
}

// Picture shown when a link is shared: the current offer while only part of the range is on sale (both sets come from tools/brand-assets.mjs)
export const shareImage = (site, lang) => `${site.baseUrl}/assets/img/og/og-${isLimited(site) ? 'offer-' : ''}${lang}.jpg?v=${site.ogV}`;

// “1er janvier 2027”, “1° gennaio 2027”: the first day of a month in French and Italian
export const longDate = (lang, day) => new Intl.DateTimeFormat({ ar: 'ar-u-nu-latn', en: 'en-GB' }[lang] || lang, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(day + 'T00:00:00Z')).replace(/^1 /, { fr: '1er ', it: '1° ' }[lang] || '1 ');

export function layout(ctx, { title, description, body, jsonld = [], bodyClass = '', noindex = false, ogImage }) {
  const s = ctx.site;
  const alts = s.languages.map((l) => `<link rel="alternate" hreflang="${l}" href="${ctx.absUrl(ctx.page.key, l)}">`).join('\n') + `\n<link rel="alternate" hreflang="x-default" href="${ctx.page.key === 'home' ? s.baseUrl + '/' : ctx.absUrl(ctx.page.key, s.defaultLanguage)}">`;
  const og = ogImage || shareImage(s, ctx.lang);
  const ld = jsonld.filter(Boolean).map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('\n');
  const html = `<!doctype html>
<html lang="${ctx.lang}" dir="${ctx.dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self' https://api.web3forms.com https://formspree.io; form-action 'self' https://api.web3forms.com https://formspree.io; base-uri 'self'; object-src 'none'; upgrade-insecure-requests">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${ctx.absUrl(ctx.page.key)}">\n${alts}`}
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(strip(ctx.raw('meta.siteName')))}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${ctx.absUrl(ctx.page.key)}">
<meta property="og:image" content="${og}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="${esc(ctx.raw('meta.ogLocale'))}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#2e010e">
<meta name="format-detection" content="telephone=no">
<link rel="icon" href="${ctx.rootFile('favicon.svg')}?v=${ctx.site.logo.v}" type="image/svg+xml">
<link rel="icon" href="${ctx.rootFile('favicon-32.png')}?v=${ctx.site.logo.v}" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="${ctx.rootFile('apple-touch-icon.png')}?v=${ctx.site.logo.v}">
<link rel="manifest" href="${ctx.rootFile('site.webmanifest')}?v=${ctx.site.logo.v}">
<noscript><style>.wa-fab,.actionbar{opacity:1!important;visibility:visible!important;transform:none!important;pointer-events:auto!important}.shots .shot--rest{display:block!important}[data-quote],[data-delivery-check],#check .lead{display:none!important}</style></noscript>
${fontLinks(ctx)}
<link rel="stylesheet" href="${ctx.asset('assets/css/site.css')}">
${ld}
</head>
<body class="${bodyClass}">
<a class="skip-link" href="#main">${ctx.t('nav.skip')}</a>
${offerStrip(ctx)}
${header(ctx)}
<main id="main" tabindex="-1">
${body}
</main>
${footer(ctx)}
${chrome(ctx)}
<script id="i18n" type="application/json">${JSON.stringify(i18nPayload(ctx)).replace(/</g, '\\u003c')}</script>
<script src="${ctx.asset('assets/js/site.js')}" defer></script>
</body>
</html>`;
  return ctx.lang === 'cs' ? tieShortWords(html) : html;
}

// Czech typesetting: a one-letter word (k, s, v, z, o, u, a, i) does not stand at the end of a line. Only the visible text is changed, not the page data
export const tieShortWords = (html) => html.replace(/<(script|style|title|textarea|option)\b[\s\S]*?<\/\1>|>([^<]+)(?=<)/g, (m, tag, text) => (tag ? m : '>' + text.replace(/(?<=^|[\s(„])([kKsSvVzZoOuUaAiI])[ \n](?=\S|$)/g, '$1&nbsp;')));

// Countries in the alphabetical order of the page's language, “another country” last
export const countryOptions = (ctx, selected = '') => Object.entries(ctx.raw('countries')).sort(([a, x], [b, y]) => (a === 'OTHER') - (b === 'OTHER') || x.localeCompare(y, ctx.lang)).map(([k, v]) => `<option value="${k}"${k === selected ? ' selected' : ''}>${esc(v)}</option>`).join('');

// Address of the company behind the website (src/data/site.json → legal.address), with the country in the page's language
export function legalAddress(ctx, { html = false } = {}) {
  const a = (ctx.site.legal || {}).address;
  if (!a) return '';
  const lines = typeof a === 'string' ? [a] : [a.street, [a.postalCode, a.city].filter(Boolean).join(' ')].filter(Boolean).map((x) => x.replace(/ /g, '\u00a0')); // street and number, postcode and town: a line breaks only between them
  const country = typeof a === 'object' && a.country ? strip(ctx.raw('countries.' + a.country)) : '';
  // the street and town are Latin text: isolated, so an Arabic page keeps them in reading order
  if (html) return [`<bdi dir="ltr">${lines.map(esc).join(', ')}</bdi>`, esc(country)].filter(Boolean).join(ctx.lang === 'ar' ? '، ' : ', ');
  return [...lines, country].filter(Boolean).join(ctx.lang === 'ar' ? '، ' : ', ');
}

// Local numbers per country (src/data/site.json → countryContacts); the main number serves all of Europe.
export function countryContacts(ctx) {
  return (ctx.site.countryContacts || []).filter((c) => c.number).map((c) => contactLine(ctx, ctx.t('countries.' + c.country), c.number, c.channels || [c.channel || 'phone']));
}

// The main number for all of Europe. While WhatsApp has a number of its own (site.json), it stands in a line of its own below the one for calls
export const waIsMain = (site) => site.whatsappNumber === site.phoneHref.replace(/\D/g, '');
export const waNumber = (site) => (waIsMain(site) ? site.phone : '+' + site.whatsappNumber.replace(/^(\d{3})(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3 $4'));
export const mainContacts = (ctx, name = ctx.t('common.whatsapp')) => { const all = ctx.t('contact.byCountry.europe'); return waIsMain(ctx.site) ? [contactLine(ctx, all, ctx.site.phone, ['phone', 'whatsapp'])] : [contactLine(ctx, all, ctx.site.phone, ['phone']), contactLine(ctx, name, waNumber(ctx.site), ['whatsapp'])]; };

// Instagram and Facebook (src/data/site.json → social)
export function socialLinks(ctx) {
  const s = ctx.site.social || {};
  return [['Instagram', s.instagram, icons.instagram], ['Facebook', s.facebook, icons.facebook]].filter((x) => x[1]).map(([name, href, icon]) => ({ name, href, icon }));
}

// One number with its call link and WhatsApp link (channels: 'phone', 'whatsapp')
export function contactLine(ctx, name, number, channels = ['phone', 'whatsapp']) {
  const digits = number.replace(/\D/g, '');
  const tel = channels.includes('phone'), wa = channels.includes('whatsapp');
  const channelLabel = tel && wa ? ctx.t('contact.byCountry.phoneWa') : ctx.t(wa ? 'contact.cards.whatsapp' : 'contact.cards.phone');
  return { name, number, channelLabel, tel: tel ? `tel:+${digits}` : '', wa: wa ? `https://wa.me/${digits}` : '' };
}

// The number (tap to call) followed by a WhatsApp button; cls prefixes the class names
export function contactActions(ctx, c, cls) {
  const num = `<span class="ltr">${esc(c.number)}</span>`;
  const main = c.tel ? `<a class="${cls}__num" href="${c.tel}">${num}</a>` : `<a class="${cls}__num" href="${c.wa}" target="_blank" rel="noopener">${num}</a>`;
  const waBtn = c.tel && c.wa ? `<a class="${cls}__wa" href="${c.wa}" target="_blank" rel="noopener" aria-label="WhatsApp ${esc(c.number)} (${ctx.t('a11y.newTab')})" title="WhatsApp">${icons.whatsapp}</a>` : '';
  return `<span class="${cls}__acts">${main}${waBtn}</span>`;
}

export function orgLd(ctx) {
  const s = ctx.site;
  const sameAs = socialLinks(ctx).map((x) => x.href);
  const L = s.legal || {};
  return {
    '@context': 'https://schema.org', '@type': 'Organization', '@id': `${s.baseUrl}/#organization`,
    name: 'MEATELDA', alternateName: 'MEATELDA – Premium Halal Meat', url: `${s.baseUrl}/`,
    logo: `${s.baseUrl}/assets/img/brand/logo-512.png?v=${s.logo.v}`, image: shareImage(s, 'en'),
    slogan: 'Rooted in Nature. Inspired by Fire.', email: s.email, telephone: s.phoneHref,
    ...(L.companyName ? { legalName: L.companyName } : {}),
    ...(L.ico ? { identifier: { '@type': 'PropertyValue', propertyID: 'IČO', value: L.ico } } : {}),
    ...(L.vat ? { vatID: L.vat } : {}),
    ...(L.address ? { address: typeof L.address === 'string' ? L.address : { '@type': 'PostalAddress', streetAddress: L.address.street, postalCode: L.address.postalCode, addressLocality: L.address.city, addressCountry: L.address.country } } : {}),
    areaServed: { '@type': 'Place', name: 'Europe' },
    contactPoint: [{ '@type': 'ContactPoint', contactType: 'sales', telephone: s.phoneHref, email: s.email, areaServed: 'Europe' },
      ...(s.countryContacts || []).filter((c) => c.number).map((c) => ({ '@type': 'ContactPoint', contactType: 'sales', telephone: '+' + c.number.replace(/\D/g, ''), areaServed: c.country }))],
    knowsAbout: [...['lamb', 'sheep', 'beef', 'goat', 'turkey'].filter(ctx.hasPage).map((k) => 'Halal ' + k), ...(ctx.hasPage('wholeLamb') ? ['Meat cutting to specification'] : []), ...(ctx.hasPage('privateLabel') ? ['Private label meat packaging'] : [])],
    ...(sameAs.length ? { sameAs } : {}),
  };
}

export function breadcrumbLd(ctx, trail) {
  const items = [{ name: strip(ctx.raw('nav.home')), url: ctx.absUrl('home') }, ...trail];
  return { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: it.url })) };
}

export function faqLd(ctx, path) {
  const items = ctx.raw(path) || [];
  return { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) };
}
