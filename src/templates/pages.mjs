import { icons } from './icons.mjs';
import { esc, em, strip, plain, colon, logo, countryContacts, mainContacts, waNumber, socialLinks, contactActions, halalChip, eyebrow, btnQuote, btnWa, waHref, recordCard, ctaBand, faqBlock, stepsList, crumbs, orgLd, breadcrumbLd, faqLd, saleTag, saleState, speciesInOrder, offerTerms, priceSteps, rates, priceLine, soldOutNote, goneDescription, legalAddress, countryOptions, longDate, certLink, liveLink, orderUrl, formTexts } from './core.mjs';

/* Responsive photo from src/assets/img/photo (tools/photo-build.py): AVIF, then WebP, then JPEG.
   wide = { name, at, sizes }: another photo of the same thing for the screens that match the media query "at" */
const HERO_SIZES = '(min-width: 1024px) 56vw, 100vw';
const photoUrl = (ctx, name, w, ext) => `${ctx.rootFile(`assets/img/photo/${name}-${w}.${ext}`)}?v=${ctx.site.photos[name].v}`;
const photoFile = (ctx, name, ext = 'jpg') => { const p = ctx.site.photos[name]; return photoUrl(ctx, name, p.widths.includes(1280) ? 1280 : p.widths[p.widths.length - 1], ext); };
function photo(ctx, name, { cls = '', sizes = '100vw', alt = '', priority = false, wide } = {}) {
  const P = ctx.site.photos || {}, p = P[name];
  if (!p) return '';
  const set = (n, ext) => P[n].widths.map((w) => `${photoUrl(ctx, n, w, ext)} ${w}w`).join(', ');
  const source = (n, ext, sz, media = '') => `<source type="image/${ext === 'jpg' ? 'jpeg' : ext}"${media} srcset="${set(n, ext)}" sizes="${sz}"${media ? ` width="${P[n].w}" height="${P[n].h}"` : ''}>`;
  return `<picture>
      ${wide && P[wide.name] ? ['avif', 'webp', 'jpg'].map((x) => source(wide.name, x, wide.sizes, ` media="${wide.at}"`)).join('') : ''}${source(name, 'avif', sizes)}
      ${source(name, 'webp', sizes)}
      <img${cls ? ` class="${cls}"` : ''} src="${photoFile(ctx, name)}" srcset="${set(name, 'jpg')}" sizes="${sizes}" width="${p.w}" height="${p.h}" alt="${esc(alt)}"${priority ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">
    </picture>`;
}

/* The current offer: one card per product in src/data/offer.json, with its price steps as on the printed price list. A product that is
   sold out gets a slim line below the cards that says so */
function offerCards(ctx, list = ctx.listed) {
  const on = list.filter((x) => x.on), off = list.filter((x) => !x.on);
  const name = (x) => `<h2 class="offer__name"><a href="${ctx.url(x.key)}">${ctx.t('offer.names.' + x.id).replace('Kid Goat', 'Kid&nbsp;Goat')}</a></h2>`;
  const card = (x) => {
    const { id, key, steps } = x, about = ctx.raw('offer.about')[key];
    const media = key === 'lamb'
      ? photo(ctx, 'cold-room', { sizes: `(min-width: 1024px) 26vw, (min-width: 700px) ${on.length === 1 ? 92 : 46}vw, 92vw`, wide: { name: 'cold-room-aisle-low', at: '(min-width: 1024px)', sizes: '800px' }, alt: ctx.raw('offer.gallery.shots.cold-room'), priority: true })
      : ctx.svg(key, { quiet: true });
    return `<article class="offer offer--${key}">
        <div class="offer__media${key === 'lamb' ? '' : ' offer__media--art'}">${media}</div>
        <div class="offer__body">
          <p class="offer__top">${saleTag(ctx, steps.length ? true : 'quote')}${halalChip(ctx)}</p>
          ${name(x)}${about ? `
          <p class="offer__about">${esc(about)}</p>` : ''}
          ${steps.length ? `${rates(ctx, id, key)}
          <ul class="offer__facts"><li>${icons.scale}<span>${ctx.t('offer.min')}</span></li><li>${icons.truck}<span>${ctx.t('offer.included')}</span></li>${key === 'lamb' ? [icons.badge, icons.video].map((ic, i) => `<li>${ic}<span>${esc(ctx.raw('offer.facts')[i + 1].t)}</span></li>`).join('') : ''}</ul>
          <p class="offer__vat">${ctx.t('offer.vat')}</p>` : `<p class="offer__price">${priceLine(ctx, id)}</p>`}
          <div class="offer__go">${btnQuote(ctx, { label: ctx.t(steps.length ? 'offer.order' : 'offer.quote'), href: orderUrl(ctx, key) })}${certLink(ctx)}</div>
        </div>
      </article>`;
  };
  const line = (x) => `<article class="offer offer--off">
        <div class="offer__media offer__media--art">${ctx.svg(x.key, { quiet: true })}</div>
        ${name(x)}
        ${saleTag(ctx, false)}
      </article>`;
  return `<div class="offers offers--${Math.min(on.length, 3)}">${on.map(card).join('')}${off.map(line).join('')}</div>`;
}

/* What makes the offer: breeds, slaughter and live video of the lambs, then quantity, payment and delivery (six boxes, offer.facts and offer.terms) */
function factsSection(ctx, idx = '') {
  const more = [() => '', () => certLink(ctx), () => liveLink(ctx)];
  return `
<section class="sec sec--paper" id="facts" aria-labelledby="facts-title">
  <div class="wrap">
    <div class="sec-head">${eyebrow(idx, ctx.t('offer.eyebrow'))}<h2 class="h2" id="facts-title">${ctx.tm('offer.factsTitle')}</h2></div>
    <ul class="pillars pillars--six">${ctx.raw('offer.facts').map((p, i) => `<li class="rv rv-d${i}">${[icons.tag, icons.badge, icons.video][i]}<h3 class="h3">${esc(p.t)}</h3>${p.d.split('\n').map((x) => `<p>${esc(x)}</p>`).join('')}${more[i]()}</li>`).join('')}${offerTerms(ctx, { items: true })}</ul>
  </div>
</section>`;
}

/* Real photos and the video from the slaughterhouse. The first photo (upright) stands beside
   the video, six more follow, a button opens the rest. A multiple of six after the first photo keeps every row full, on phones and on computers.
   Captions: offer.gallery.shots. Without JavaScript all photos are there (<noscript> style in core.mjs) and open as files. */
const SHOTS = ['cold-room-aisle', 'wrapped-cold-room', 'cold-room', 'wrapped-labelled', 'cold-room-rows', 'wrapped-cooling', 'slaughterhouse-dock',
  'wrapped-row', 'wrapped-side', 'wrapped-rails', 'wrapped-close', 'cold-room-close', 'fresh-row', 'fresh-close', 'slaughterhouse-hall', 'slaughterhouse-building', 'slaughterhouse-drive',
  'slaughterhouse-outside', 'slaughterhouse-yard'];
const SHOTS_FIRST = 7;
function gallerySection(ctx, idx = '') {
  const G = ctx.raw('offer.gallery');
  const shots = SHOTS.filter((n) => (ctx.site.photos || {})[n]);
  for (const n of shots) if (!G.shots[n]) throw new Error(`${ctx.lang}: no caption for the photo ${n} (offer.gallery.shots)`);
  return `
<section class="sec sec--linen" id="gallery" aria-labelledby="gallery-title">
  <div class="wrap">
    <div class="sec-head sec-head--split">
      <div>${eyebrow(idx, esc(G.eyebrow))}<h2 class="h2" id="gallery-title">${em(G.title)}</h2></div>
      <p class="lead">${esc(G.lead)}</p>
    </div>
    <ul class="shots is-short">
      ${!ctx.site.video ? '' : `<li class="shots__video" data-video><video controls preload="none" playsinline muted data-poster="${ctx.rootFile('assets/video/cold-room.jpg')}?v=${ctx.site.video}" width="1024" height="576" aria-label="${esc(G.video)}"><source src="${ctx.rootFile('assets/video/cold-room.mp4')}?v=${ctx.site.video}" type="video/mp4"></video><button class="shots__play" type="button" data-play hidden><span aria-hidden="true">${icons.play}</span><b>${esc(G.video)}</b><span class="sr-only">${colon(ctx)}${esc(G.play)}</span></button></li>`}
      ${shots.map((n, i) => `<li class="shot${i ? '' : ' shot--tall'}${i < SHOTS_FIRST ? '' : ' shot--rest'}"><a href="${photoFile(ctx, n)}" data-shot="${i}" data-cap="${esc(G.shots[n])}" data-w="${ctx.site.photos[n].w}" data-h="${ctx.site.photos[n].h}" aria-label="${esc(G.open)}${colon(ctx)}${esc(G.shots[n])}">${photo(ctx, n, { sizes: '(min-width: 900px) 32vw, 46vw', alt: G.shots[n] })}</a></li>`).join('')}
    </ul>
    <div class="shots__foot"><button class="btn btn--ghost" type="button" data-shots-more hidden>${ctx.t('offer.gallery.all', { n: shots.length })}</button><p>${esc(G.note)}</p></div>
  </div>
  <dialog class="lightbox" data-lightbox aria-label="${esc(G.eyebrow)}">
    <figure><img alt=""><figcaption aria-live="polite"><span data-lb-cap></span><span class="ltr" data-lb-n></span></figcaption></figure>
    <button class="lightbox__b lightbox__x" type="button" data-lb-close aria-label="${ctx.t('common.close')}">${icons.x}</button>
    <button class="lightbox__b lightbox__prev" type="button" data-lb-prev aria-label="${esc(G.prev)}">${icons.arrow}</button>
    <button class="lightbox__b lightbox__next" type="button" data-lb-next aria-label="${esc(G.next)}">${icons.arrow}</button>
  </dialog>
</section>`;
}

/* ======================= HOME ======================= */
export function home(ctx) {
  const sp = speciesInOrder(ctx).map((k) => ctx.products.species.find((s) => s.key === k));
  const lim = ctx.limited; // only part of the range is on sale (src/data/offer.json)
  const hero = { ...ctx.raw('home.hero'), ...(lim ? ctx.raw('offer.hero') : {}) };
  const facts = hero.facts || [];
  const wholeLambOn = ctx.serviceOn('wholeLamb'), labelOn = ctx.serviceOn('privateLabel');
  const audience = (ctx.raw('home.audience.items') || []).map((a, i) => (lim ? { ...a, d: ctx.raw('offer.audience')[i] || a.d } : a));
  let sec = 0; const no = () => String(++sec).padStart(2, '0');
  const headline = `<p class="eyebrow">${halalChip(ctx, 'halal--lg')}<span>${esc(hero.eyebrow)}</span></p>
      <h1 class="display" id="hero-title"><span>${esc(hero.titleA)}</span> <em>${esc(hero.titleB)}</em></h1>`;

  const S = {
    range: () => `
<section class="sec sec--bone" id="range" aria-labelledby="range-title">
  <div class="wrap">
    <div class="sec-head sec-head--split">
      <div>${eyebrow(no(), ctx.t('home.range.eyebrow'))}<h2 class="h2" id="range-title">${ctx.tm('home.range.title')}</h2></div>
      <p class="lead">${ctx.t(lim ? 'offer.rangeLead' : 'home.range.lead')}</p>
    </div>
    <div class="species-grid">
      ${sp.map((s, i) => {
        const names = s.items.filter((it) => it.group === 'cuts').slice(0, 6).map((it) => strip(ctx.raw('products.' + it.id + '.name')));
        const now = lim ? ctx.speciesOnSale(s.key) : []; // what can be ordered while the rest is sold out
        return `<a class="scard ticks rv rv-d${i}${lim && !now.length ? ' scard--off' : ''}" href="${ctx.url(s.page)}">
        <span class="scard__top"><span>0${i + 1}</span>${halalChip(ctx)}</span>
        <span class="scard__art" aria-hidden="true">${ctx.svg(s.key, { quiet: true })}</span>
        <h3 class="scard__name">${ctx.t('species.' + s.key + '.name')}</h3>
        <span class="scard__count">${lim ? saleTag(ctx, saleState(ctx, now)) : ctx.t('common.productsCount', { n: s.items.length })}</span>
        <span class="scard__cuts">${now.length ? now.map((it) => `<b>${ctx.t('products.' + it.id + '.name')}</b>${priceLine(ctx, it.id)}`).join('') : names.map(esc).join(' · ')}</span>
        <span class="scard__go">${ctx.t('common.explore', { name: ctx.raw('species.' + s.key + '.lower') })}${icons.arrow}</span>
      </a>`;
      }).join('')}
    </div>
  </div>
</section>`,

    feature: () => `
<section class="sec sec--dark grain" id="whole-lamb" aria-labelledby="feature-title">
  <div class="feature__glow" aria-hidden="true"></div>
  <div class="wrap feature">
    <div>
      ${eyebrow(no(), ctx.t('home.feature.eyebrow'), { after: wholeLambOn ? '' : saleTag(ctx, false) })}
      <h2 class="h2" id="feature-title">${ctx.tm('home.feature.title')}</h2>
      <p class="lead mt-1">${ctx.t('home.feature.lead')}</p>
      <ol class="points">${(ctx.raw('home.feature.points') || []).map((p) => `<li><b>${esc(p.t)}</b><span>${esc(p.d)}</span></li>`).join('')}</ol>
      <div class="actions">${wholeLambOn ? btnQuote(ctx, { label: ctx.t('home.feature.cta'), href: ctx.url('quote') + '?add=whole-lamb' }) : ''}<a class="btn btn--ghost" href="${ctx.url('wholeLamb')}">${ctx.t('home.feature.secondary')}</a></div>
    </div>
    <div class="rv">${recordCard(ctx)}</div>
  </div>
</section>`,

    audience: () => `
<section class="sec sec--linen" aria-labelledby="aud-title">
  <div class="wrap">
    <div class="sec-head">${eyebrow(no(), ctx.t('home.audience.eyebrow'))}<h2 class="h2" id="aud-title">${ctx.tm('home.audience.title')}</h2></div>
    <ul class="aud">${audience.map((a, i) => `<li class="rv rv-d${i}"><span class="aud__n">0${i + 1}</span><h3 class="h3">${esc(a.t)}</h3><p>${esc(a.d)}</p></li>`).join('')}</ul>
  </div>
</section>`,

    packaging: () => `
<section class="sec sec--bone" aria-labelledby="pack-title">
  <div class="wrap">
    <div class="sec-head sec-head--split">
      <div>${eyebrow(no(), ctx.t('home.packaging.eyebrow'), { after: labelOn ? '' : saleTag(ctx, false) })}<h2 class="h2" id="pack-title">${ctx.tm('home.packaging.title')}</h2></div>
      <p class="lead">${ctx.t('home.packaging.lead')}</p>
    </div>
    <div class="grid-4">
      ${['vacuum', 'tray', 'case'].map((k, i) => `<article class="pcard rv rv-d${i}"><div class="pcard__art">${ctx.svg('pack-' + k)}</div><div class="pcard__body"><h3 class="h3">${ctx.t('pack.' + k)}</h3><p>${ctx.t('pack.' + k + 'D')}</p></div></article>`).join('')}
      <article class="pcard pcard--cta rv rv-d3">
        <div>${logo(ctx, 'monogram', '', 'pcard__mono')}<h3 class="h3 mt-2">${ctx.t('privateLabel.options.items.0.t')}</h3><p class="mt-1">${ctx.t('privateLabel.lead')}</p></div>
        <a class="btn mt-2" href="${ctx.url('privateLabel')}">${ctx.t('home.packaging.cta')}${icons.arrow}</a>
      </article>
    </div>
  </div>
</section>`,

    delivery: () => `
<section class="sec sec--dark grain" aria-labelledby="deliv-title">
  <div class="wrap deliv">
    <div>
      ${eyebrow(no(), ctx.t('home.delivery.eyebrow'))}
      <h2 class="h2" id="deliv-title">${ctx.tm('home.delivery.title')}</h2>
      <ul class="dpoints">${(ctx.raw('home.delivery.points') || []).map((p, i) => `<li>${[icons.snow, icons.clock, icons.truck][i] || icons.check}<b>${esc(p.t)}</b><span>${esc(p.d)}</span></li>`).join('')}</ul>
      <div class="actions">${btnQuote(ctx, { label: ctx.t(ctx.limited ? 'offer.check.button' : 'home.delivery.cta'), href: ctx.url('delivery') + '#check' })}</div>
    </div>
    <div class="rv">${ctx.svg('map', { cls: 'dotmap' })}
      <div class="clock"><span class="clock__t">06:00</span><span class="clock__l">${ctx.t('delivery.pillars.1.d')}</span></div>
    </div>
  </div>
</section>`,

    halal: () => `
<section class="sec sec--paper" aria-labelledby="halal-title">
  <div class="wrap halalblock">
    <div class="halalblock__ar rv" aria-hidden="true">حلال<small>${ctx.lang === 'tr' ? 'HELAL' : 'HALAL'}</small></div>
    <div>
      ${eyebrow(no(), ctx.t('home.halal.eyebrow'))}
      <h2 class="h2" id="halal-title">${ctx.tm('home.halal.title')}</h2>
      <p class="lead mt-1">${ctx.t('home.halal.body')}</p>
      <ul class="checks">${(ctx.raw('home.halal.points') || []).map((p) => `<li>${icons.check}<span>${esc(p)}</span></li>`).join('')}</ul>
    </div>
  </div>
</section>`,

    process: () => `
<section class="sec sec--bone rule-top" aria-labelledby="process-title">
  <div class="wrap">
    <div class="sec-head">${eyebrow(no(), ctx.t('home.process.eyebrow'))}<h2 class="h2" id="process-title">${ctx.tm('home.process.title')}</h2></div>
    ${stepsList(ctx, 'home.process.steps')}
  </div>
</section>`,
  };

  // While only part of the range is on sale it comes first, with its photos and the way to order; what is shown as sold out follows below
  const body = lim ? `
<section class="hero hero--offer" aria-labelledby="hero-title">
  <canvas class="hero__sparks" data-sparks aria-hidden="true"></canvas>
  <div class="hero__glow" aria-hidden="true"></div>
  <div class="wrap hero__first">
    <div class="hero__copy">
      ${headline}
    </div>
    <p class="lead">${esc(hero.lead)}</p>
    <div class="actions">${btnWa(ctx)}<a class="btn btn--ghost" href="#gallery">${icons.play}<span>${esc(hero.see)}</span></a></div>
    <div class="hero__offers" id="offer">${offerCards(ctx)}</div>
  </div>
</section>${factsSection(ctx, no())}${gallerySection(ctx, no())}${S.process()}${S.delivery()}${S.halal()}${S.audience()}${ctx.hidden ? '' : S.range()}${ctx.hasPage('wholeLamb') ? S.feature() : ''}${ctx.hasPage('privateLabel') ? S.packaging() : ''}
${ctaBand(ctx)}` : `
<section class="hero" aria-labelledby="hero-title">
  <canvas class="hero__sparks" data-sparks aria-hidden="true"></canvas>
  <div class="hero__glow" aria-hidden="true"></div>
  <div class="wrap hero__grid">
    <div class="hero__copy">
      ${headline}
      <p class="lead">${esc(hero.lead)}</p>
      <div class="actions">${btnQuote(ctx)}${btnWa(ctx)}</div>
    </div>
    <div class="hero__media" style="background-image:url(${(ctx.site.photos['hero-trays'] || {}).lqip || ''})">
      ${photo(ctx, 'hero-trays', { cls: 'hero__photo', sizes: HERO_SIZES, alt: hero.photoAlt, priority: true })}
    </div>
  </div>
  <div class="wrap"><ul class="hero__facts">${facts.map((f, i) => `<li><b>0${i + 1}</b><span>${esc(f)}</span></li>`).join('')}</ul></div>
</section>${S.range()}${S.feature()}${S.audience()}${S.packaging()}${S.delivery()}${S.halal()}${S.process()}
${ctaBand(ctx)}`;
  return {
    title: strip(ctx.raw(lim ? 'offer.meta.title' : 'home.title')),
    description: ctx.raw(lim ? 'offer.meta.description' : 'home.description'),
    body,
    jsonld: [orgLd(ctx), { '@context': 'https://schema.org', '@type': 'WebSite', name: 'MEATELDA', url: ctx.site.baseUrl + '/', inLanguage: ctx.lang, publisher: { '@id': `${ctx.site.baseUrl}/#organization` } }],
  };
}

/* ======================= SPECIES ======================= */
// Price per kg for each order weight, minimum order and where the price includes delivery, for search engines. Without a price: nothing (sold by quote)
function offerPriceLd(ctx, id) {
  const O = ctx.site.offer || {}, S = priceSteps(ctx.site, id);
  if (!S.length || !ctx.limited) return {};
  const kg = (min, max) => ({ '@type': 'QuantitativeValue', minValue: min, ...(max ? { maxValue: max } : {}), unitCode: 'KGM' });
  return { priceCurrency: 'EUR', eligibleQuantity: kg(O.minOrderKg), eligibleRegion: O.deliveryIncluded, priceSpecification: S.map((s, i) => ({ '@type': 'UnitPriceSpecification', price: s.perKg, priceCurrency: 'EUR', unitCode: 'KGM', valueAddedTaxIncluded: false, eligibleQuantity: kg(s.kg + +s.over, S[i + 1] && S[i + 1].kg - +!S[i + 1].over) })) };
}

export function species(ctx) {
  const key = ctx.page.species;
  const S = ctx.products.species.find((s) => s.key === key);
  const P = `speciesPage.${key}`;
  // Language-own lookup (no English fallback) for optional species-specific region names, e.g. French "Cou" for turkey neck.
  const own = (p) => p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), ctx.c);
  const regionLabel = (r) => {
    if (key === 'turkey' && r === 'breast') return ctx.t('regions.turkeyBreast');
    if (key === 'turkey' && r === 'neck' && own('regions.turkeyNeck')) return esc(own('regions.turkeyNeck'));
    return ctx.t('regions.' + r);
  };
  const groups = ctx.products.groups.map((g) => ({ g, items: S.items.filter((it) => it.group === g) })).filter((x) => x.items.length);
  const others = speciesInOrder(ctx).filter((s) => s !== key);
  const lim = ctx.limited;
  const now = ctx.speciesOnSale(key);                       // products of this species that can be ordered
  const O = ctx.listed.some((x) => x.key === key) ? `offer.${key}` : ''; // texts while only the whole carcass is offered
  const on = !!O && now.length > 0, gone = lim && !now.length;
  const items = ctx.hidden ? S.items.filter((it) => it.id in ctx.site.offer.products) : S.items;
  const offerText = (k) => (O && ctx.raw(`${O}.${k}`) ? `${O}.${k}` : 'offer.' + k); // a product by quote has its own terms and list line
  const quoteHref = O ? orderUrl(ctx, key) : ctx.url('quote') + '?species=' + key;
  const body = `
<section class="phero" aria-labelledby="ph-title">
  <div class="phero__glow" aria-hidden="true"></div>
  <div class="wrap">
    ${crumbs(ctx, [{ name: ctx.t('species.' + key + '.halalName') }])}
    <div class="phero__grid">
      <div>
        <p class="eyebrow">${halalChip(ctx, 'halal--lg')}<span>${ctx.t(P + '.eyebrow')}</span>${O ? saleTag(ctx, saleState(ctx, now)) : ''}</p>
        <h1 class="h1" id="ph-title">${ctx.tm((O || P) + '.title1')}</h1>
        <p class="lead">${ctx.t((O || P) + '.lead')}</p>${on ? now.filter((it) => ctx.priced(it.id)).map((it) => `
        ${rates(ctx, it.id, key)}
        <p class="offer__vat">${ctx.t('offer.vat')}</p>`).join('') : ''}
        ${gone ? soldOutNote(ctx, O ? { note: false, href: ctx.hidden ? '#offer' : undefined } : {}) : `<div class="actions">${btnQuote(ctx, { href: quoteHref })}${O ? btnWa(ctx) : `<a class="btn btn--ghost" href="#range">${ctx.t('speciesPage.listTitle', { species: ctx.raw('species.' + key + '.lower') })}</a>`}</div>`}
        ${lim ? '' : `<p class="phero__meta"><span>${ctx.t('speciesPage.itemsCount', { n: S.items.length })}</span><span>${ctx.t('home.hero.facts.1')}</span><span>${ctx.t('home.delivery.points.0.t')}</span></p>`}
      </div>
      ${O && key === 'lamb' ? `<div class="phero__photo">${photo(ctx, 'cold-room', { sizes: '(min-width: 1024px) 42vw, 92vw', alt: ctx.raw('offer.gallery.shots.cold-room'), priority: true })}</div>` : `<div class="phero__art" aria-hidden="true">${ctx.svg(key, { quiet: true })}</div>`}
    </div>
  </div>
</section>
${gone && ctx.hidden ? `
<section class="sec sec--bone sec--tight" id="offer" aria-labelledby="now-title">
  <div class="wrap">
    <h2 class="eyebrow" id="now-title"><span class="eyebrow__rule" aria-hidden="true"></span>${ctx.t('offer.eyebrow')}</h2>
    ${offerCards(ctx, ctx.offers)}
  </div>
</section>` : ''}${on && key === 'lamb' ? `${factsSection(ctx)}${gallerySection(ctx)}` : on ? `
<section class="sec sec--paper sec--tight" aria-labelledby="terms-title">
  <div class="wrap">
    <h2 class="eyebrow" id="terms-title"><span class="eyebrow__rule" aria-hidden="true"></span>${ctx.t('offer.eyebrow')}</h2>
    ${offerTerms(ctx, { path: offerText('terms') })}
    <p class="offer__ask">${certLink(ctx)}<a class="link-arrow" href="${ctx.url('home', ctx.lang, '#gallery')}">${ctx.t('offer.hero.see')}${icons.arrow}</a></p>
  </div>
</section>` : ''}
${ctx.hidden ? '' : `<section class="sec sec--bone" id="range" aria-labelledby="range-title">
  <div class="wrap range">
    <div class="range__map">
      <div class="mapcard ticks">
        <div class="mapcard__head"><h2>${ctx.t('speciesPage.mapTitle')}</h2>${halalChip(ctx)}</div>
        <div class="cutmap-ui" data-cutmap="${key}">${ctx.svg(key, { label: ctx.raw('a11y.cutMap').replace('{species}', ctx.raw('species.' + key + '.lower')) })}</div>
        <ul class="legend">${S.regions.map((r, i) => `<li><button type="button" data-region="${r}" aria-pressed="false"><b>${i + 1}</b><span>${regionLabel(r)}</span></button></li>`).join('')}</ul>
        <p class="maphint">${ctx.t('speciesPage.mapHint')}</p>
      </div>
    </div>
    <div class="range__list">
      <div class="sec-head" style="margin-bottom:2rem">
        <h2 class="h2" id="range-title">${ctx.t('speciesPage.listTitle', { species: ctx.raw('species.' + key + '.lower') })}</h2>
        ${lim && !now.length ? '' : `<p class="lead">${ctx.t(lim ? offerText('listLead') : 'speciesPage.listLead')}</p>`}
      </div>
      ${groups.map(({ g, items }) => `<div class="items__group">
        <h3 class="items__gh"><span>${ctx.t('groups.' + g)}</span><span>${items.length}</span></h3>
        <ul class="items__list">${items.map((it) => {
          const name = ctx.raw('products.' + it.id + '.name');
          const on = ctx.onSale(it.id);
          return `<li class="item${on ? (lim ? ' item--on' : '') : ' item--off'}" data-item="${it.id}" data-regions="${it.regions.join(' ')}">
            <span class="item__name">${esc(name)}</span>
            <span class="item__note">${lim && on ? priceLine(ctx, it.id) + (ctx.priced(it.id) ? `${ctx.t('offer.min')} · ${ctx.t('offer.included')} · ${ctx.t('offer.vat')}` : '') : ctx.t('products.' + it.id + '.note')}</span>
            <span class="item__add">${!on ? saleTag(ctx, false) : lim ? btnQuote(ctx, { cls: 'btn--sm', label: ctx.t(ctx.priced(it.id) ? 'offer.order' : 'offer.quote'), href: orderUrl(ctx, key) }) : `<button class="addbtn" type="button" data-add="${it.id}" aria-pressed="false" aria-label="${esc(ctx.raw('common.addToQuote'))}${colon(ctx)}${esc(name)}">${icons.plus}<span class="t-add" aria-hidden="true">${ctx.t('common.addToQuote')}</span><span class="t-added" aria-hidden="true">${ctx.t('common.inQuote')}</span></button>`}</span>
          </li>`;
        }).join('')}</ul>
      </div>`).join('')}
      ${lim ? '' : `<div class="specbox">
        <h3>${ctx.t('speciesPage.specTitle')}</h3>
        <ul class="chips">${(ctx.raw('speciesPage.specItems') || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <h3 class="mt-2">${ctx.t('speciesPage.customTitle')}</h3>
        <p>${ctx.t('speciesPage.customLead')}</p>
        <form class="custom" data-custom="${key}">
          <label class="sr-only" for="custom-${key}">${ctx.t('speciesPage.customTitle')}</label>
          <input id="custom-${key}" name="custom" type="text" placeholder="${ctx.t('speciesPage.customPlaceholder')}" autocomplete="off" required>
          <button class="btn" type="submit">${icons.plus}${ctx.t('speciesPage.customAdd')}</button>
        </form>
      </div>`}
    </div>
  </div>
</section>`}
${ctx.serviceOn('wholeLamb') && (key === 'lamb' || key === 'goat') ? `
<section class="sec sec--bone sec--tight" style="padding-top:0">
  <div class="wrap">
    <div class="promo">
      <div>${eyebrow('', ctx.t('home.feature.eyebrow'), { rule: false })}<h2 class="h2">${em(ctx.raw('wholeLamb.title1'))}</h2><p>${ctx.t('speciesPage.wholeLambLead')}</p>
        <div class="actions">${btnQuote(ctx, { label: ctx.t('home.feature.cta'), href: ctx.url('quote') + '?add=whole-lamb' })}<a class="btn btn--ghost" href="${ctx.url('wholeLamb')}">${ctx.t('home.feature.secondary')}</a></div></div>
      <div aria-hidden="true">${recordCard(ctx, { mini: true })}</div>
    </div>
  </div>
</section>` : ''}
${gone && ctx.hidden ? '' : `<section class="sec ${ctx.hidden ? 'sec--bone' : 'sec--linen'} sec--tight" aria-labelledby="more-title">
  <div class="wrap">
    <h2 class="eyebrow" id="more-title"><span class="eyebrow__rule" aria-hidden="true"></span>${ctx.t('speciesPage.otherSpecies')}</h2>
    <div class="crosslinks">
      ${others.map((o) => `<a class="xlink" href="${ctx.url(o)}"><b>${ctx.t('species.' + o + '.halalName')}</b>${ctx.hidden ? saleTag(ctx, saleState(ctx, ctx.speciesOnSale(o))) : ''}${icons.arrow}</a>`).join('')}
      ${ctx.hasPage('privateLabel') ? `<a class="xlink" href="${ctx.url('privateLabel')}"><b>${ctx.t('nav.privateLabel')}</b>${icons.arrow}</a>` : ''}
    </div>
  </div>
</section>`}
${ctaBand(ctx)}`;
  const catalog = {
    '@context': 'https://schema.org', '@type': 'OfferCatalog', name: strip(ctx.raw('species.' + key + '.halalName')),
    url: ctx.absUrl(key), itemListElement: items.map((it) => ({ '@type': 'Offer', itemOffered: { '@type': 'Product', name: O && (ctx.hidden || ctx.onSale(it.id)) ? plain(ctx.raw('offer.names.' + it.id)) : `${strip(ctx.raw('species.' + key + '.halalName'))} – ${strip(ctx.raw('products.' + it.id + '.name'))}`, description: O && ctx.onSale(it.id) ? ctx.raw(O + '.description') : O && ctx.hidden ? goneDescription(ctx, 'offer.names.' + it.id) : ctx.raw('products.' + it.id + '.note'), ...(O && key === 'lamb' && ctx.onSale(it.id) && ctx.site.photos['cold-room'] ? { image: ctx.site.baseUrl + photoFile(ctx, 'cold-room') } : {}), brand: { '@type': 'Brand', name: 'MEATELDA' } }, seller: { '@id': `${ctx.site.baseUrl}/#organization` }, ...(O && ctx.onSale(it.id) && !ctx.priced(it.id) ? {} : { availability: `https://schema.org/${ctx.onSale(it.id) ? 'InStock' : 'SoldOut'}` }), ...offerPriceLd(ctx, it.id), areaServed: O && ctx.priced(it.id) ? ctx.site.offer.deliveryIncluded : 'Europe' })),
  };
  return {
    title: strip(ctx.raw((O || P) + '.title')),
    description: gone ? goneDescription(ctx, O ? 'offer.names.' + ctx.listed.find((x) => x.key === key).id : `species.${key}.halalName`) : ctx.raw((O || P) + '.description'),
    body,
    jsonld: [orgLd(ctx), breadcrumbLd(ctx, [{ name: strip(ctx.raw('species.' + key + '.halalName')), url: ctx.absUrl(key) }]), catalog],
  };
}

/* ======================= WHOLE LAMB ======================= */
export function wholeLamb(ctx) {
  const W = 'wholeLamb';
  const B = ctx.raw('wholeLamb.builder');
  const parts = Object.entries(B.parts);
  const on = ctx.serviceOn('wholeLamb');
  let sec = 0; const no = () => String(++sec).padStart(2, '0');
  const opt = (name, value, label, type = 'radio', checked = false) => `<label class="opt"><input type="${type}" name="${name}" value="${esc(value)}"${checked ? ' checked' : ''}><span>${esc(label)}</span></label>`;
  const body = `
<section class="phero" aria-labelledby="ph-title">
  <div class="phero__glow" aria-hidden="true"></div>
  <div class="wrap">
    ${crumbs(ctx, [{ name: ctx.t('nav.wholeLamb') }])}
    <div class="phero__grid">
      <div>
        <p class="eyebrow">${halalChip(ctx, 'halal--lg')}<span>${ctx.t(W + '.eyebrow')}</span></p>
        <h1 class="h1" id="ph-title">${ctx.tm(W + '.title1')}</h1>
        <p class="lead">${ctx.t(W + '.lead')}</p>
        ${on ? `<div class="actions">${btnQuote(ctx, { label: ctx.t(W + '.cta'), href: ctx.url('quote') + '?add=whole-lamb' })}<a class="btn btn--ghost" href="#build">${ctx.t(W + '.build')}</a></div>` : soldOutNote(ctx)}
      </div>
      <div class="phero__art">${recordCard(ctx, { mini: true })}</div>
    </div>
  </div>
</section>

<section class="sec sec--bone" aria-labelledby="how-title">
  <div class="wrap">
    <div class="sec-head">${eyebrow(no(), ctx.t(W + '.how.eyebrow'))}<h2 class="h2" id="how-title">${ctx.tm(W + '.how.title')}</h2></div>
    ${stepsList(ctx, W + '.how.steps')}
  </div>
</section>

${!on ? '' : `<section class="sec sec--paper rule-top" id="build" aria-labelledby="build-title">
  <div class="wrap">
    <div class="sec-head sec-head--split">
      <div>${eyebrow(no(), ctx.t(W + '.builder.eyebrow'))}<h2 class="h2" id="build-title">${ctx.tm(W + '.builder.title')}</h2></div>
      <p class="lead">${ctx.t(W + '.builder.lead')}</p>
    </div>
    <form class="builder" data-builder novalidate>
      <div class="bparts">
        ${parts.map(([k, p], i) => `<fieldset class="bpart"><legend class="sr-only">${esc(p.t)}</legend><div class="bpart__t" aria-hidden="true"><b>${i + 1}</b>${esc(p.t)}</div><div class="opts">${p.o.map((o, j) => opt('part_' + k, o, o, 'radio', j === 0)).join('')}</div></fieldset>`).join('')}
        <fieldset class="bpart"><legend class="sr-only">${esc(B.extras.t)}</legend><div class="bpart__t" aria-hidden="true"><b>+</b>${esc(B.extras.t)}</div>
          <div style="display:grid;gap:1rem">
            <div><p class="field__label">${esc(B.extras.offal)}</p><div class="opts">${B.extras.offalItems.map((o) => opt('offal', o, o, 'checkbox')).join('')}</div></div>
            <div><p class="field__label">${esc(B.extras.bones)}</p><div class="opts">${B.extras.bonesO.map((o, j) => opt('bones', o, o, 'radio', j === 0)).join('')}</div></div>
            <div><p class="field__label">${esc(B.extras.trim)}</p><div class="opts">${B.extras.trimO.map((o, j) => opt('trim', o, o, 'radio', j === 0)).join('')}</div></div>
          </div>
        </fieldset>
        <fieldset class="bpart"><legend class="sr-only">${esc(B.pack.t)}</legend><div class="bpart__t" aria-hidden="true">${icons.tag}${esc(B.pack.t)}</div><div class="opts">${B.pack.o.map((o, j) => opt('pack', o, o, 'radio', j === 0)).join('')}</div></fieldset>
        <fieldset class="bpart"><legend class="sr-only">${esc(B.label.t)}</legend><div class="bpart__t" aria-hidden="true">${icons.badge}${esc(B.label.t)}</div><div class="opts">${B.label.o.map((o, j) => opt('label', o, o, 'radio', j === 0)).join('')}</div></fieldset>
        <fieldset class="bpart"><legend class="sr-only">${esc(B.order.t)}</legend><div class="bpart__t" aria-hidden="true">${icons.scale}${esc(B.order.t)}</div>
          <div class="frow frow--2">
            <div class="field"><label for="b-lambs">${esc(B.order.lambs)}</label><input class="input" id="b-lambs" name="lambs" type="number" min="1" step="1" value="1" inputmode="numeric"></div>
            <div class="field"><label for="b-weight">${esc(B.order.weight)}</label><input class="input" id="b-weight" name="weight" type="text" placeholder="${esc(B.order.weightPh)}"></div>
            <div class="field" style="grid-column:1/-1"><label for="b-ref">${esc(B.order.ref)}</label><input class="input" id="b-ref" name="ref" type="text" placeholder="${esc(B.order.refPh)}" aria-describedby="b-ref-help"><p class="field__help" id="b-ref-help">${esc(B.order.refHelp)}</p></div>
          </div>
        </fieldset>
      </div>
      <div class="bsheet">
        <div class="sheet ticks" aria-live="polite">
          <div class="sheet__head"><h3>${esc(B.summary)}</h3><span>${ctx.t('common.halal')} · ${ctx.t('species.lamb.name')}</span></div>
          <dl data-sheet></dl>
          <button class="btn btn--block" type="submit" data-builder-go>${ctx.t(W + '.cta')}${icons.arrow}</button>
          <button class="btn btn--ghost btn--block btn--sm mt-1" type="button" data-builder-add>${icons.plus}${esc(B.add)}</button>
          <p class="sheet__ok" data-builder-ok hidden>${icons.check}${esc(B.added)}</p>
        </div>
      </div>
    </form>
  </div>
</section>`}

<section class="sec sec--dark grain" aria-labelledby="rec-title">
  <div class="feature__glow" aria-hidden="true"></div>
  <div class="wrap feature">
    <div>
      ${eyebrow(no(), ctx.t(W + '.record.eyebrow'))}
      <h2 class="h2" id="rec-title">${ctx.tm(W + '.record.title')}</h2>
      <p class="lead mt-1">${ctx.t(W + '.record.lead')}</p>
      <ul class="checks">${(ctx.raw(W + '.record.points') || []).map((p) => `<li>${icons.check}<span>${esc(p)}</span></li>`).join('')}</ul>
    </div>
    <div class="rv">${recordCard(ctx)}</div>
  </div>
</section>

<section class="sec sec--linen" aria-labelledby="rep-title">
  <div class="wrap split" style="align-items:center">
    <div>${eyebrow(no(), ctx.t(W + '.repeat.eyebrow'))}<h2 class="h2" id="rep-title">${ctx.tm(W + '.repeat.title')}</h2></div>
    <div><p class="lead" style="max-width:none">${ctx.t(W + '.repeat.body')}</p>
      <div class="sheet ticks mt-2" aria-hidden="true"><dl><dt>${esc(B.order.ref)}</dt><dd class="mono">SPEC · ________</dd><dt>${esc(B.pack.t)}</dt><dd>${esc(B.pack.o[0])}</dd><dt>${esc(B.label.t)}</dt><dd>${esc(B.label.o[1])}</dd></dl></div>
    </div>
  </div>
</section>

<section class="sec sec--bone" aria-labelledby="faq-title">
  <div class="wrap split">
    <div>${eyebrow(no(), ctx.t('common.faq'))}<h2 class="h2" id="faq-title">${ctx.tm(W + '.title1')}</h2></div>
    ${faqBlock(ctx, W + '.faq')}
  </div>
</section>
${ctaBand(ctx)}`;
  return {
    title: strip(ctx.raw(W + '.title')), description: on ? ctx.raw(W + '.description') : goneDescription(ctx, 'speciesPage.wholeLambTitle'), body,
    jsonld: [orgLd(ctx), breadcrumbLd(ctx, [{ name: strip(ctx.raw('nav.wholeLamb')), url: ctx.absUrl('wholeLamb') }]),
      ...(on ? [{ '@context': 'https://schema.org', '@type': 'Service', name: strip(ctx.raw(W + '.title1')), description: ctx.raw(W + '.description'), serviceType: 'Halal lamb cutting and packing to customer specification', provider: { '@id': `${ctx.site.baseUrl}/#organization` }, areaServed: 'Europe', url: ctx.absUrl('wholeLamb') },
        faqLd(ctx, W + '.faq')] : [])],
  };
}

/* ======================= PRIVATE LABEL ======================= */
export function privateLabel(ctx) {
  const L = 'privateLabel';
  const pv = ctx.raw(L + '.preview');
  const lambItems = ['lamb-rack', 'lamb-chops', 'lamb-leg', 'beef-ribeye', 'beef-mince', 'goat-diced', 'turkey-breast'];
  const swatches = [['#191512', 'Soot'], ['#4a1611', 'Oxblood'], ['#4b5a3a', 'Moss'], ['#1f3a5f', 'Navy'], ['#c2441b', 'Ember'], ['#f4eee6', 'Bone']];
  const body = `
<section class="phero" aria-labelledby="ph-title">
  <div class="phero__glow" aria-hidden="true"></div>
  <div class="wrap">
    ${crumbs(ctx, [{ name: ctx.t('nav.privateLabel') }])}
    <div class="phero__grid">
      <div>
        <p class="eyebrow">${halalChip(ctx, 'halal--lg')}<span>${ctx.t(L + '.eyebrow')}</span></p>
        <h1 class="h1" id="ph-title">${ctx.tm(L + '.title1')}</h1>
        <p class="lead">${ctx.t(L + '.lead')}</p>
        ${ctx.serviceOn('privateLabel') ? `<div class="actions">${btnQuote(ctx, { label: ctx.t(L + '.cta'), href: ctx.url('quote') + '?pl=1' })}<a class="btn btn--ghost" href="#preview">${ctx.t(L + '.preview.eyebrow')}</a></div>` : soldOutNote(ctx)}
      </div>
      <div class="phero__art" aria-hidden="true" style="color:var(--on-dark)">${ctx.svg('pack-tray')}</div>
    </div>
  </div>
</section>

<section class="sec sec--bone" aria-labelledby="fmt-title">
  <div class="wrap">
    <div class="sec-head">${eyebrow('01', ctx.t(L + '.formats.eyebrow'))}<h2 class="h2" id="fmt-title">${ctx.tm(L + '.formats.title')}</h2></div>
    <div class="grid-3">
      ${['vacuum', 'tray', 'case'].map((k, i) => `<article class="pcard rv rv-d${i}"><div class="pcard__art">${ctx.svg('pack-' + k)}</div><div class="pcard__body"><h3 class="h3">${ctx.t(L + '.formats.' + k + '.t')}</h3><p>${ctx.t(L + '.formats.' + k + '.d')}</p></div></article>`).join('')}
    </div>
  </div>
</section>

<section class="sec sec--linen" aria-labelledby="opt-title">
  <div class="wrap">
    <div class="sec-head">${eyebrow('02', ctx.t(L + '.options.eyebrow'))}<h2 class="h2" id="opt-title">${ctx.tm(L + '.options.title')}</h2></div>
    <ul class="aud aud--3">${(ctx.raw(L + '.options.items') || []).map((a, i) => `<li class="rv rv-d${i}"><span class="aud__n">0${i + 1}</span><h3 class="h3">${esc(a.t)}</h3><p>${esc(a.d)}</p></li>`).join('')}</ul>
  </div>
</section>

<section class="sec sec--paper" id="preview" aria-labelledby="pv-title">
  <div class="wrap">
    <div class="sec-head sec-head--split">
      <div>${eyebrow('03', esc(pv.eyebrow))}<h2 class="h2" id="pv-title">${em(pv.title)}</h2></div>
      <p class="lead">${esc(pv.lead)}</p>
    </div>
    <div class="lp" data-labelpreview>
      <form class="lp__form" data-lp-form>
        <div class="field"><label for="lp-brand">${esc(pv.brand)}</label><input class="input" id="lp-brand" name="brand" type="text" maxlength="28" placeholder="${esc(pv.brandPh)}" autocomplete="organization"></div>
        <div class="field"><label for="lp-logo">${esc(pv.logo)}</label><div class="file"><input id="lp-logo" name="logo" type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" aria-describedby="lp-logo-help"></div><p class="field__help" id="lp-logo-help">${esc(pv.logoHelp)}</p></div>
        <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="field__label">${esc(pv.colour)}</legend><div class="lp__swatches">${swatches.map(([c, n], i) => `<label class="swatch"><input type="radio" name="colour" value="${c}"${i === 0 ? ' checked' : ''} aria-label="${n}"><span style="--c:${c}"></span></label>`).join('')}</div></fieldset>
        <div class="field"><label for="lp-product">${esc(pv.product)}</label><select class="select" id="lp-product" name="product">${lambItems.map((id) => { const sp = id.split('-')[0]; return `<option value="${id}">${esc(strip(ctx.raw('species.' + sp + '.halalName')))} – ${esc(strip(ctx.raw('products.' + id + '.name')))}</option>`; }).join('')}</select></div>
        <p class="lp__disc">${esc(pv.disclaimer)}</p>
        ${ctx.serviceOn('privateLabel') ? `<div><a class="btn" href="${ctx.url('quote')}?pl=1" data-lp-quote>${ctx.t(L + '.cta')}${icons.arrow}</a></div>` : ''}
      </form>
      <div class="lp__stage" aria-live="polite">
        <div class="lbl" data-lbl style="--lc:#191512">
          <div class="lbl__brand"><img data-lbl-logo alt="" hidden><span data-lbl-name>${esc(pv.brandPh)}</span></div>
          <div class="lbl__row"><div><span class="lbl__k">${esc(pv.product)}</span><b class="lbl__p" data-lbl-product></b></div><span class="halal lbl__halal">${ctx.lang === 'ar' ? '<span class="halal__ar">حلال</span><span lang="en" dir="ltr">HALAL</span>' : `<span>${ctx.t('common.halal')}</span><span class="halal__ar" lang="ar">حلال</span>`}</span></div>
          <div class="lbl__grid"><div><span class="lbl__k">${esc(pv.weight)}</span><b class="mono">${ctx.num(0.85, 3)}&nbsp;${ctx.t('common.kg')}</b></div><div><span class="lbl__k">${esc(pv.useBy)}</span><b class="mono">— — —</b></div><div class="lbl__bars" aria-hidden="true"></div></div>
          <div class="lbl__foot"><span>${esc(pv.packedFor)} <span data-lbl-name2>${esc(pv.brandPh)}</span></span><span class="mono">${esc(pv.sample)}</span></div>
        </div>
        <div class="lp__tray" aria-hidden="true">${ctx.svg('pack-tray')}</div>
      </div>
    </div>
  </div>
</section>

<section class="sec sec--bone rule-top" aria-labelledby="pr-title">
  <div class="wrap">
    <div class="sec-head">${eyebrow('04', ctx.t(L + '.process.eyebrow'))}<h2 class="h2" id="pr-title">${ctx.tm(L + '.process.title')}</h2></div>
    ${stepsList(ctx, L + '.process.steps')}
  </div>
</section>
${ctaBand(ctx)}`;
  return {
    title: strip(ctx.raw(L + '.title')), description: ctx.serviceOn('privateLabel') ? ctx.raw(L + '.description') : goneDescription(ctx, 'nav.privateLabel'), body,
    jsonld: [orgLd(ctx), breadcrumbLd(ctx, [{ name: strip(ctx.raw('nav.privateLabel')), url: ctx.absUrl('privateLabel') }]),
      ...(ctx.serviceOn('privateLabel') ? [{ '@context': 'https://schema.org', '@type': 'Service', name: strip(ctx.raw(L + '.title1')), serviceType: 'Private label halal meat packing', description: ctx.raw(L + '.description'), provider: { '@id': `${ctx.site.baseUrl}/#organization` }, areaServed: 'Europe', url: ctx.absUrl('privateLabel') }] : [])],
  };
}

/* ======================= DELIVERY ======================= */
export function delivery(ctx) {
  const D = 'delivery';
  const countries = ctx.raw('countries');
  const body = `
<section class="phero" aria-labelledby="ph-title">
  <div class="phero__glow" aria-hidden="true"></div>
  <div class="wrap">
    ${crumbs(ctx, [{ name: ctx.t('nav.delivery') }])}
    <div class="phero__grid">
      <div>
        <p class="eyebrow">${halalChip(ctx, 'halal--lg')}<span>${ctx.t(D + '.eyebrow')}</span></p>
        <h1 class="h1" id="ph-title">${ctx.tm(D + '.title1')}</h1>
        <p class="lead">${ctx.t(D + '.lead')}</p>
        <div class="actions">${btnQuote(ctx)}${btnWa(ctx)}</div>
      </div>
      <div class="phero__art" aria-hidden="true">${ctx.svg('map', { cls: 'dotmap' })}</div>
    </div>
  </div>
</section>

<section class="sec sec--bone" aria-label="${ctx.t(D + '.eyebrow')}">
  <div class="wrap">
    <ul class="pillars">${(ctx.raw(D + '.pillars') || []).map((p, i) => `<li class="rv rv-d${i}">${[icons.snow, icons.clock, icons.truck][i]}<h2 class="h3">${esc(p.t)}</h2><p>${esc(p.d)}</p></li>`).join('')}</ul>
  </div>
</section>

<section class="sec sec--dark grain" id="check" aria-labelledby="check-title">
  <div class="wrap deliv">
    <div>
      ${eyebrow('', ctx.t(D + '.check.eyebrow'))}
      <h2 class="h2" id="check-title">${ctx.tm(D + '.check.title')}</h2>
      <p class="lead mt-1">${ctx.t(ctx.limited ? 'offer.check.lead' : D + '.check.lead')}</p>
      ${ctx.limited ? `<p class="incl">${ctx.t('offer.terms.2.t')}${colon(ctx)}</p><ul class="chips chips--ok">${ctx.site.offer.deliveryIncluded.map((k) => `<li>${icons.check}${esc(countries[k])}</li>`).join('')}</ul>` : ''}
      <div class="clock"><span class="clock__t">06:00</span><span class="clock__l">${ctx.t(D + '.pillars.1.d')}</span></div>
    </div>
    <form class="qaside__card" data-delivery-check style="background:var(--wine-3)">
      <div class="frow" style="gap:1rem">
        <div class="field"><label for="dc-country" style="color:var(--on-dark)">${ctx.t('quote.delivery.country')}</label><select class="select" id="dc-country" name="country" required>${ctx.limited ? `<option value="">${ctx.t('quote.products.choose')}</option>` : ''}${countryOptions(ctx, ctx.limited ? '' : 'CZ')}</select></div>
        <div class="field"><label for="dc-post" style="color:var(--on-dark)">${ctx.t('quote.delivery.postcode')}</label><input class="input" id="dc-post" name="postcode" type="text" autocomplete="postal-code" required></div>
        ${ctx.limited ? '' : `<div class="field"><label for="dc-time" style="color:var(--on-dark)">${ctx.t('quote.delivery.time')}</label><select class="select" id="dc-time" name="time">${(ctx.raw('quote.delivery.times') || []).map((t) => `<option>${esc(t)}</option>`).join('')}</select></div>`}
        <button class="btn btn--block" type="submit">${ctx.t(ctx.limited ? 'offer.check.button' : D + '.check.button')}${icons.arrow}</button>
      </div>
      ${ctx.limited ? `<div class="dres" data-delivery-result role="status"></div>` : ''}
    </form>
  </div>
</section>

<section class="sec sec--linen" aria-labelledby="inc-title">
  <div class="wrap split">
    <h2 class="h2" id="inc-title">${esc(ctx.raw(D + '.include.title'))}</h2>
    <ul class="checks" style="margin-top:0">${(ctx.raw(D + '.include.items') || []).map((p) => `<li>${icons.check}<span>${esc(p)}</span></li>`).join('')}</ul>
  </div>
</section>

<section class="sec sec--bone" aria-labelledby="faq-title">
  <div class="wrap split">
    <div>${eyebrow('', ctx.t('common.faq'))}<h2 class="h2" id="faq-title">${ctx.tm(D + '.faqTitle')}</h2></div>
    ${faqBlock(ctx, D + '.faq')}
  </div>
</section>
${ctaBand(ctx)}`;
  return {
    title: strip(ctx.raw(D + '.title')), description: ctx.raw(D + '.description'), body,
    jsonld: [orgLd(ctx), breadcrumbLd(ctx, [{ name: strip(ctx.raw('nav.delivery')), url: ctx.absUrl('delivery') }]),
      { '@context': 'https://schema.org', '@type': 'Service', name: strip(ctx.raw(D + '.title1')), serviceType: 'Chilled meat delivery', description: ctx.raw(D + '.description'), provider: { '@id': `${ctx.site.baseUrl}/#organization` }, areaServed: 'Europe', url: ctx.absUrl('delivery') },
      faqLd(ctx, D + '.faq')],
  };
}

/* ======================= QUOTE ======================= */
// What the customer sees after sending: thank you, or the request ready to send by e-mail or WhatsApp
const resultTemplates = (ctx, q) => `<template id="tpl-success"><div class="result" tabindex="-1"><h2>${esc(q.success.t)}</h2><p>${esc(q.success.d)}</p><p>${esc(q.success.ref)}${colon(ctx)}<span class="result__ref" data-ref></span></p><div class="actions"><a class="btn btn--ghost" href="${ctx.url('quote')}">${esc(q.success.again)}</a></div></div></template>
<template id="tpl-fallback"><div class="result" tabindex="-1"><h2>${esc(q.fallback.t)}</h2><p>${esc(q.fallback.d)}</p><p>${esc(q.success.ref)}${colon(ctx)}<span class="result__ref" data-ref></span></p><div class="actions"><a class="btn" data-fb-mail href="#">${icons.mail}${esc(q.fallback.email)}</a><a class="btn btn--ghost btn--wa" data-fb-wa href="#" target="_blank" rel="noopener">${icons.whatsapp}${esc(q.fallback.whatsapp)}</a><button class="btn btn--ghost" type="button" data-fb-copy>${esc(q.fallback.copy)}</button></div></div></template>`;
// "Prefer to talk?" beside the form
const talkCard = (ctx, q) => `<div class="qaside__talk"><h3>${esc(q.aside.talk)}</h3><p>${esc(q.aside.talkLead)}</p>
        ${btnWa(ctx, { label: 'WhatsApp', cls: 'btn--ghost btn--block' })}
        <a class="btn btn--ghost btn--block" href="tel:${ctx.site.phoneHref}">${icons.phone}<span class="ltr">${esc(ctx.site.phone)}</span></a>
        <a class="btn btn--ghost btn--block" href="mailto:${ctx.site.email}">${icons.mail}<span>${esc(ctx.site.email)}</span></a>
      </div>`;
const formParts = (ctx) => {
  const req = `<span class="req" aria-hidden="true">*</span>`;
  return {
    field: (id, label, input, { required = false, help = '', cls = '', note = ctx.t('common.optional'), only = '' } = {}) => `<div class="field ${cls}"${only ? ` data-for="${only}"` : ''}><label for="${id}">${esc(label)} ${required ? req : `<small>(${note})</small>`}</label>${input}${help ? `<p class="field__help" id="${id}-help">${esc(help)}</p>` : ''}<p class="field__err" id="${id}-err">${ctx.t('quote.errors.required')}</p></div>`,
    inp: (id, name, type = 'text', extra = '') => `<input class="input" id="${id}" name="${name}" type="${type}" ${extra}>`,
    sel: (id, name, opts, extra = '') => `<select class="select" id="${id}" name="${name}" ${extra}><option value="">${ctx.t('quote.products.choose')}</option>${opts}</select>`,
    chips: (name, list, type = 'radio', first = false) => `<div class="opts">${list.map((o, i) => `<label class="opt"><input type="${type}" name="${name}" value="${esc(o)}"${first && i === 0 ? ' checked' : ''}><span>${esc(o)}</span></label>`).join('')}</div>`,
    hidden: `<input type="hidden" name="form-name" value="quote">
        <input type="hidden" name="lang" value="${ctx.lang}">
        <input type="hidden" name="items_json" value="">
        <input type="hidden" name="summary" value="">
        <p class="hp" aria-hidden="true"><label>Leave empty <input name="bot-field" tabindex="-1" autocomplete="off"></label></p>
        <div class="form__errsum" role="alert" data-errsum hidden></div>`,
    privacyNote: `<p class="form__note">${ctx.t('quote.privacy', { link: `__LINK__` }).replace('__LINK__', `<a href="${ctx.url('privacy')}">${ctx.t('quote.privacyLink')}</a>`)}</p>`,
  };
};

/* Order lamb or sheep, or ask for a kid goat quote (while only these are on sale). Everything marked data-for shows only for the products
   named there; site.js switches between them, checks the minimum order, finds the price for the weight and works out the total. A product
   that is sold out cannot be chosen. */
function order(ctx) {
  const q = ctx.raw('quote'), F = ctx.raw('offer.form'), K = ctx.raw('offer.calc'), T = (o) => formTexts(ctx, o.key);
  const { field, inp, sel, chips, hidden, privacyNote } = formParts(ctx);
  const first = ctx.offers[0].key;
  const both = (html) => ctx.offers.map((o) => html(o, ` data-for="${o.key}"${o.key === first ? '' : ' hidden'}`)).join('');
  const priced = ctx.offers.filter((o) => o.steps.length).map((o) => o.key).join(' '), byQuote = ctx.offers.filter((o) => !o.steps.length);
  // Without JavaScript the form cannot work out anything: the prices and how to send the same details by WhatsApp, email or phone
  const ways = { whatsapp: [waHref(ctx), waNumber(ctx.site)], email: ['mailto:' + ctx.site.email, ctx.site.email], phone: ['tel:' + ctx.site.phoneHref, ctx.site.phone] };
  const noJs = `<noscript><div class="nojs"><p>${esc(F.noJs).replace(/\{(whatsapp|email|phone)\}/g, (m, k) => `<a href="${esc(ways[k][0])}"><bdi dir="ltr" class="nowrap">${esc(ways[k][1])}</bdi></a>`)}</p>${ctx.offers.filter((o) => o.steps.length).map((o) => `<h2 class="h3">${ctx.t('offer.names.' + o.id)}</h2>${rates(ctx, o.id, o.key)}`).join('')}</div></noscript>`;
  const next = (o) => T(o).next.map((x, i) => (o.steps.length && i === 2 && ctx.site.offer.onlinePayment ? `${x} ${ctx.raw('offer.online')}` : x));
  const body = `
<section class="phero" aria-labelledby="ph-title" style="padding-bottom:clamp(2.5rem,1.5rem + 3vw,4rem)">
  <div class="phero__glow" aria-hidden="true"></div>
  <div class="wrap">
    ${crumbs(ctx, [{ name: both((o, only) => `<span${only}>${ctx.t(o.steps.length ? 'offer.order' : 'offer.quote')}</span>`) }])}
    <p class="eyebrow">${halalChip(ctx, 'halal--lg')}${both((o, only) => `<span${only}>${ctx.t('offer.names.' + o.id)}</span>`)}</p>
    <h1 class="h1" id="ph-title">${both((o, only) => `<span${only}>${em(T(o).title1)}</span>`)}</h1>
    ${both((o, only) => `<p class="lead"${only}>${esc(T(o).lead)}</p>`)}
  </div>
</section>

<section class="sec sec--bone" style="padding-top:clamp(2.5rem,1.5rem + 3vw,4.5rem)">
  <div class="wrap quote-layout">
    <div>
      <div data-quote-result hidden></div>${noJs}
      <form class="form" name="quote" method="POST" action="${ctx.url('quote')}" data-quote data-order novalidate>
        ${hidden}

        <fieldset class="fset" id="f-products">
          <legend class="fset__legend"><b>01</b>${esc(F.what)}</legend>
          <div class="field"><p class="field__label" id="q-pick-l">${esc(F.pick)}</p>
            <div class="pick" role="radiogroup" aria-labelledby="q-pick-l">
              ${ctx.offers.map((o) => `<label class="pick__o"><input type="radio" name="product" value="${o.key}"${o.key === first ? ' checked' : ''}><span class="pick__box"><b>${ctx.t('offer.names.' + o.id)}</b>${priceLine(ctx, o.id)}</span></label>`).join('')}${ctx.listed.filter((x) => !x.on).map((o) => `<label class="pick__o pick__o--off"><input type="radio" name="product" value="${o.key}" disabled><span class="pick__box"><b>${ctx.t('offer.names.' + o.id)}</b>${saleTag(ctx, false)}</span></label>`).join('')}
            </div>
          </div>
          <div class="field field--kg"><label for="q-kg">${both((o, only) => `<span${only}>${esc(T(o).kg)}</span>`)} <span class="req" aria-hidden="true">*</span></label>${inp('q-kg', 'kg', 'text', 'inputmode="decimal" required')}${priced ? `<p class="field__help" id="q-kg-help" data-for="${priced}">${ctx.t('offer.min')}</p>` : ''}<p class="field__err" id="q-kg-err">${esc(F.errKg)}</p></div>
          ${both((o, only) => (o.steps.length ? `<div${only}>${rates(ctx, o.id, o.key)}</div>` : ''))}
        </fieldset>

        <fieldset class="fset" id="f-delivery">
          <legend class="fset__legend"><b>02</b>${esc(q.delivery.t)}</legend>
          <div class="frow frow--2">
            ${field('q-country', q.delivery.country, sel('q-country', 'country', countryOptions(ctx), 'autocomplete="country" required'), { required: true })}
            ${field('q-postcode', q.delivery.postcode, inp('q-postcode', 'postcode', 'text', 'autocomplete="postal-code" required'), { required: true })}
            ${field('q-street', F.street, inp('q-street', 'street', 'text', 'autocomplete="address-line1" required'), { required: true, only: priced })}
            ${field('q-city', q.delivery.city, inp('q-city', 'city', 'text', 'autocomplete="address-level2" required'), { required: true, only: priced })}
            ${field('q-date', q.delivery.date, inp('q-date', 'delivery_date', 'date', 'required'), { required: true })}
          </div>
          <div class="calc" data-calc data-for="${priced}" aria-live="polite">
            <p class="calc__t">${esc(K.t)}</p>
            <dl data-calc-rows hidden></dl>
            <p class="calc__warn" data-calc-warn hidden></p>
            <p class="calc__note" data-calc-note>${esc(K.empty)}</p>
            <p class="calc__note" data-calc-net hidden>${esc(K.net)}</p>
          </div>
        </fieldset>

        <fieldset class="fset" id="f-business">
          <legend class="fset__legend"><b>03</b>${esc(q.business.t)}</legend>
          <div class="frow frow--2">
            <div class="field"><label for="q-company">${esc(q.business.company)} <span class="req" data-for="${priced}" aria-hidden="true">*</span>${byQuote.map((o) => `<small data-for="${o.key}" hidden>(${ctx.t('common.optional')})</small>`).join('')}</label>${inp('q-company', 'company', 'text', 'autocomplete="organization" required')}<p class="field__err" id="q-company-err">${ctx.t('quote.errors.required')}</p></div>
            ${field('q-vat', F.vat, inp('q-vat', 'vat', 'text', 'spellcheck="false"'), { note: esc(F.ifAny), only: priced })}
            ${field('q-name', q.business.name, inp('q-name', 'contact_name', 'text', 'autocomplete="name" required'), { required: true })}
            ${field('q-email', q.business.email, inp('q-email', 'email', 'email', 'autocomplete="email" required inputmode="email"'), { required: true })}
            ${field('q-phone', q.business.phone, inp('q-phone', 'phone', 'tel', 'autocomplete="tel" required inputmode="tel"'), { required: true })}
            <div class="field"><p class="field__label" id="q-pref-l">${esc(q.business.contactPref)}</p><div role="radiogroup" aria-labelledby="q-pref-l">${chips('contact_pref', q.business.contactPrefs, 'radio', true)}</div></div>
          </div>
          ${field('q-msg', q.requirements.message, `<textarea class="textarea" id="q-msg" name="message" placeholder="${esc(q.requirements.messagePh)}"></textarea>`)}
        </fieldset>

        <div class="form__submit">
          <button class="btn" type="submit" data-submit><span data-submit-label>${esc(T(ctx.offers[0]).submit)}</span>${icons.arrow}</button>
          ${privacyNote}
        </div>
      </form>
    </div>
    <aside class="qaside" aria-label="${esc(q.aside.t)}">
      <div class="qaside__card"><h2>${esc(q.aside.t)}</h2>${both((o, only) => `<ol${only}>${next(o).map((x) => `<li>${esc(x)}</li>`).join('')}</ol>`)}</div>
      ${ctx.offers.some((o) => o.key === 'lamb') ? `<div class="qaside__talk qaside__live" data-for="lamb"><h3>${ctx.t('offer.live.t')}</h3><p>${ctx.t('offer.live.d')}</p>${certLink(ctx)}</div>` : ''}
      ${talkCard(ctx, q)}
    </aside>
  </div>
</section>
${resultTemplates(ctx, q)}`;
  return {
    title: strip(F.title), description: F.description, body,
    jsonld: [orgLd(ctx), breadcrumbLd(ctx, [{ name: strip(ctx.raw('offer.order')), url: ctx.absUrl('quote') }])],
  };
}

export function quote(ctx) {
  if (ctx.limited) return order(ctx);
  const Q = 'quote';
  const q = ctx.raw('quote');
  const { field, inp, sel, chips, hidden, privacyNote } = formParts(ctx);
  const speciesOpts = ctx.products.species.map((s) => `<option value="${s.key}">${ctx.t('species.' + s.key + '.halalName')}</option>`).join('');
  const body = `
<section class="phero" aria-labelledby="ph-title" style="padding-bottom:clamp(2.5rem,1.5rem + 3vw,4rem)">
  <div class="phero__glow" aria-hidden="true"></div>
  <div class="wrap">
    ${crumbs(ctx, [{ name: ctx.t('nav.quote') }])}
    <p class="eyebrow">${halalChip(ctx, 'halal--lg')}<span>${ctx.t(Q + '.eyebrow')}</span></p>
    <h1 class="h1" id="ph-title">${ctx.tm(Q + '.title1')}</h1>
    <p class="lead">${ctx.t(Q + '.lead')}</p>
  </div>
</section>

<section class="sec sec--bone" style="padding-top:clamp(2.5rem,1.5rem + 3vw,4.5rem)">
  <div class="wrap quote-layout">
    <div>
      <div data-quote-result hidden></div>
      <form class="form" name="quote" method="POST" action="${ctx.url('quote')}" data-quote novalidate>
        ${hidden}

        <fieldset class="fset" id="f-products">
          <legend class="fset__legend"><b>01</b>${esc(q.products.t)}</legend>
          <ul class="qlist" data-qlist></ul>
          <div class="qempty" data-qempty><span>${esc(q.products.empty)}</span><a class="link-arrow" href="${ctx.url('lamb')}">${esc(q.products.browse)}${icons.arrow}</a></div>
          <div class="addrow">
            <div class="field"><label for="q-species">${esc(q.products.species)}</label><select class="select" id="q-species">${speciesOpts}</select></div>
            <div class="field"><label for="q-product">${esc(q.products.product)}</label><select class="select" id="q-product"></select></div>
            <button class="btn btn--ghost" type="button" data-qadd>${icons.plus}${esc(q.products.addBtn)}</button>
          </div>
          <noscript><div class="field"><label for="q-products-nojs">${esc(q.products.t)}</label><textarea class="textarea" id="q-products-nojs" name="products"></textarea></div></noscript>
        </fieldset>

        <fieldset class="fset" id="f-business">
          <legend class="fset__legend"><b>02</b>${esc(q.business.t)}</legend>
          <div class="frow frow--2">
            ${field('q-company', q.business.company, inp('q-company', 'company', 'text', 'autocomplete="organization" required'), { required: true })}
            ${field('q-type', q.business.type, sel('q-type', 'business_type', q.business.types.map((t) => `<option>${esc(t)}</option>`).join('')))}
            ${field('q-name', q.business.name, inp('q-name', 'contact_name', 'text', 'autocomplete="name" required'), { required: true })}
            ${field('q-email', q.business.email, inp('q-email', 'email', 'email', 'autocomplete="email" required inputmode="email"'), { required: true })}
            ${field('q-phone', q.business.phone, inp('q-phone', 'phone', 'tel', 'autocomplete="tel" required inputmode="tel"'), { required: true })}
            <div class="field"><p class="field__label" id="q-pref-l">${esc(q.business.contactPref)}</p><div role="radiogroup" aria-labelledby="q-pref-l">${chips('contact_pref', q.business.contactPrefs, 'radio', true)}</div></div>
          </div>
        </fieldset>

        <fieldset class="fset" id="f-delivery">
          <legend class="fset__legend"><b>03</b>${esc(q.delivery.t)}</legend>
          <div class="frow frow--3b">
            ${field('q-country', q.delivery.country, sel('q-country', 'country', countryOptions(ctx), 'autocomplete="country" required'), { required: true })}
            ${field('q-city', q.delivery.city, inp('q-city', 'city', 'text', 'autocomplete="address-level2" required'), { required: true })}
            ${field('q-postcode', q.delivery.postcode, inp('q-postcode', 'postcode', 'text', 'autocomplete="postal-code" required'), { required: true })}
          </div>
          <div class="frow frow--2">
            ${field('q-date', q.delivery.date, inp('q-date', 'delivery_date', 'date'))}
            ${field('q-freq', q.delivery.frequency, sel('q-freq', 'frequency', q.delivery.frequencies.map((t) => `<option>${esc(t)}</option>`).join('')))}
          </div>
          <div class="field"><p class="field__label" id="q-time-l">${esc(q.delivery.time)}</p><div role="radiogroup" aria-labelledby="q-time-l">${chips('delivery_time', q.delivery.times, 'radio')}</div></div>
        </fieldset>

        <fieldset class="fset" id="f-req">
          <legend class="fset__legend"><b>04</b>${esc(q.requirements.t)}</legend>
          ${field('q-cutting', q.requirements.cutting, `<textarea class="textarea" id="q-cutting" name="cutting" placeholder="${esc(q.requirements.cuttingPh)}"></textarea>`)}
          <div class="field"><p class="field__label" id="q-pack-l">${esc(q.requirements.packaging)}</p><div role="group" aria-labelledby="q-pack-l">${chips('packaging', q.requirements.packagingO, 'checkbox')}</div></div>
          <div class="field"><p class="field__label" id="q-pl-l">${esc(q.requirements.privateLabel)}</p><div role="radiogroup" aria-labelledby="q-pl-l">${chips('private_label', q.requirements.privateLabelO, 'radio', true)}</div></div>
          ${field('q-spec', q.requirements.specRef, inp('q-spec', 'spec_ref', 'text', 'aria-describedby="q-spec-help"'), { help: q.requirements.specRefHelp })}
          ${field('q-msg', q.requirements.message, `<textarea class="textarea" id="q-msg" name="message" placeholder="${esc(q.requirements.messagePh)}"></textarea>`)}
        </fieldset>

        <div class="form__submit">
          <button class="btn" type="submit" data-submit>${esc(q.submit)}${icons.arrow}</button>
          ${privacyNote}
        </div>
      </form>
    </div>
    <aside class="qaside" aria-label="${esc(q.aside.t)}">
      <div class="qaside__card"><h2>${esc(q.aside.t)}</h2><ol>${q.aside.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></div>
      ${talkCard(ctx, q)}
    </aside>
  </div>
</section>
${resultTemplates(ctx, q)}`;
  return {
    title: strip(ctx.raw(Q + '.title')), description: ctx.raw(Q + '.description'), body,
    jsonld: [orgLd(ctx), breadcrumbLd(ctx, [{ name: strip(ctx.raw('nav.quote')), url: ctx.absUrl('quote') }])],
  };
}

/* ======================= CONTACT ======================= */
export function contact(ctx) {
  const C = 'contact';
  const s = ctx.site;
  const L = s.legal || {};
  const hasLegal = L.companyName || L.address || L.ico || L.vat;
  const T = ctx.limited ? { description: 'offer.contact.description', lead: 'offer.contact.lead', card: 'offer.contact.card', cardLead: 'offer.contact.cardLead' } : { description: C + '.description', lead: C + '.lead', card: C + '.cards.quote', cardLead: C + '.quoteLead' };
  const body = `
<section class="phero" aria-labelledby="ph-title">
  <div class="phero__glow" aria-hidden="true"></div>
  <div class="wrap">
    ${crumbs(ctx, [{ name: ctx.t('nav.contact') }])}
    <p class="eyebrow">${halalChip(ctx, 'halal--lg')}<span>${ctx.t(C + '.eyebrow')}</span></p>
    <h1 class="h1" id="ph-title">${ctx.tm(C + '.title1')}</h1>
    <p class="lead">${ctx.t(T.lead)}</p>
  </div>
</section>
<section class="sec sec--bone">
  <div class="wrap">
    <div class="ccards">
      <a class="ccard" href="tel:${s.phoneHref}">${icons.phone}<h2>${ctx.t(C + '.cards.phone')}</h2><b class="ltr">${esc(s.phone)}</b></a>
      <a class="ccard" href="${waHref(ctx)}" target="_blank" rel="noopener">${icons.whatsapp}<h2>${ctx.t(C + '.cards.whatsapp')}</h2><b class="ltr">${esc(waNumber(s))}</b></a>
      <a class="ccard" href="mailto:${s.email}">${icons.mail}<h2>${ctx.t(C + '.cards.email')}</h2><b>${esc(s.email)}</b></a>
      <a class="ccard ccard--dark" href="${ctx.url('quote')}">${icons.list}<h2>${ctx.t(T.card)}</h2><b>${ctx.t(ctx.limited ? 'offer.order' : 'common.requestQuote')}</b><span class="muted" style="font-size:.9rem">${ctx.t(T.cardLead)}</span></a>
    </div>
    <div class="bycountry" id="by-country">
      <h2 class="h3">${ctx.t(C + '.byCountry.title')}</h2>
      <p>${ctx.t(C + '.byCountry.lead')}</p>
      <ul class="bycountry__list">
        ${[...countryContacts(ctx), ...mainContacts(ctx, ctx.t('contact.byCountry.europe'))]
          .map((c) => `<li><span class="bycountry__c">${c.name}</span><span class="bycountry__ch">${c.channelLabel}</span>${contactActions(ctx, c, 'bycountry')}</li>`).join('')}
      </ul>
    </div>
    ${!socialLinks(ctx).length ? '' : `<div class="follow"><h2 class="h3">${ctx.t('footer.follow')}</h2><div class="actions">${socialLinks(ctx).map((x) => `<a class="btn btn--ghost" href="${esc(x.href)}" target="_blank" rel="noopener">${x.icon}<span>${x.name}</span><span class="sr-only"> (${ctx.t('a11y.newTab')})</span></a>`).join('')}</div></div>`}
    ${hasLegal ? `<div class="legalbox"><h2 class="h3">${ctx.t(C + '.company')}</h2>${L.companyName ? `<p>${ctx.t('footer.operator')}${colon(ctx)}<b><bdi>${esc(L.companyName)}</bdi></b></p>` : ''}${L.address ? `<p>${legalAddress(ctx, { html: true })}</p>` : ''}${L.ico ? `<p>${ctx.t('footer.ico')}${colon(ctx)}<bdi class="nowrap">${esc(L.ico)}</bdi></p>` : ''}${L.vat ? `<p>${ctx.t('footer.vat')}${colon(ctx)}<bdi class="nowrap">${esc(L.vat)}</bdi></p>` : ''}${L.registry ? `<p>${esc(L.registry)}</p>` : ''}</div>` : ''}
  </div>
</section>
${ctaBand(ctx)}`;
  return {
    title: strip(ctx.raw(C + '.title')), description: ctx.raw(T.description), body,
    jsonld: [orgLd(ctx), breadcrumbLd(ctx, [{ name: strip(ctx.raw('nav.contact')), url: ctx.absUrl('contact') }]), { '@context': 'https://schema.org', '@type': 'ContactPage', url: ctx.absUrl('contact'), about: { '@id': `${ctx.site.baseUrl}/#organization` } }],
  };
}

/* ======================= PRIVACY ======================= */
export function privacy(ctx) {
  const s = ctx.site;
  const controller = s.legal?.companyName ? [`<bdi>${esc(s.legal.companyName)}</bdi>`, legalAddress(ctx, { html: true }), s.legal.ico ? `<bdi class="nowrap">IČO ${esc(s.legal.ico)}</bdi>` : ''].filter(Boolean).join(ctx.lang === 'ar' ? '، ' : ', ') : 'MEATELDA';
  // The two-product form asks for less and keeps no quote list; without a sending service (site.json, form) the visitor sends the request
  const sends = s.form.provider === 'netlify' || s.form.accessKey || s.form.endpoint;
  const now = { 1: ctx.limited && 'collect', 3: !sends && 'sent', 6: ctx.limited && 'stored' };
  const secs = (ctx.raw('privacy.sections') || []).map((x, i) => (now[i] ? { ...x, p: ctx.raw('offer.privacy.' + now[i]) } : x)).map((x, i) => (i === 3 && socialLinks(ctx).length ? { ...x, p: `${x.p} ${ctx.raw('offer.privacy.social')}` } : x)).filter((x, i, arr) => !(i === arr.length - 1 && s.fonts?.provider === 'self'));
  const date = longDate(ctx.lang, ctx.site.privacyUpdated || '2026-11-30');
  const body = `
<section class="phero" aria-labelledby="ph-title" style="padding-bottom:3rem">
  <div class="wrap">
    ${crumbs(ctx, [{ name: ctx.t('footer.privacy') }])}
    <p class="eyebrow"><span>${ctx.t('privacy.eyebrow')}</span></p>
    <h1 class="h1" id="ph-title">${ctx.tm('privacy.title1')}</h1>
    <p class="lead">${ctx.t('privacy.updated', { date })}</p>
  </div>
</section>
<section class="sec sec--bone"><div class="wrap"><div class="prose">
${secs.map((x) => `<h2>${esc(x.h)}</h2><p>${esc(x.p).replace('{controller}', () => controller).replace('{email}', `<a href="mailto:${s.email}">${esc(s.email)}</a>`).replace('{phone}', `<span class="ltr">${esc(s.phone)}</span>`)}</p>`).join('\n')}
</div></div></section>`;
  return { title: strip(ctx.raw('privacy.title')), description: ctx.raw('privacy.description'), body, jsonld: [orgLd(ctx)] };
}

/* ======================= 404 ======================= */
export function notFound(ctx) {
  const body = `
<section class="phero" aria-labelledby="ph-title" style="min-height:60vh">
  <div class="phero__glow" aria-hidden="true"></div>
  <div class="wrap">
    <p class="eyebrow"><span class="eyebrow__idx">404</span><span class="eyebrow__rule" aria-hidden="true"></span></p>
    <h1 class="h1" id="ph-title">${ctx.tm('notFound.title1')}</h1>
    <p class="lead">${ctx.t('notFound.lead')}</p>
    <div class="actions">${['home', ...speciesInOrder(ctx), 'wholeLamb', 'quote'].filter(ctx.hasPage).map((k) => `<a class="btn ${k === 'quote' ? '' : 'btn--ghost'}" href="${ctx.url(k)}">${k === 'home' ? 'MEATELDA' : ctx.t(k === 'quote' && ctx.limited ? 'offer.order' : 'nav.' + k)}</a>`).join('')}</div>
  </div>
</section>`;
  return { title: strip(ctx.raw('notFound.title')), description: ctx.raw(ctx.limited ? 'offer.meta.description' : 'home.description'), body, jsonld: [], noindex: true };
}

export const RENDERERS = { home, lamb: species, sheep: species, beef: species, goat: species, turkey: species, wholeLamb, privateLabel, delivery, quote, contact, privacy };
