#!/usr/bin/env node
// Validate a translation file against the English master.
//   node tools/check-i18n.mjs de      → checks src/content/de.json
//   node tools/check-i18n.mjs all
// Checks: valid JSON, identical key structure (incl. array lengths), placeholders ({n}, {name}, …)
// preserved, *emphasis* marker count preserved, meta block, untranslated (identical) strings.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const en = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/content/en.json'), 'utf8'));
const META = { cs: ['ltr', 'Čeština'], de: ['ltr', 'Deutsch'], ar: ['rtl', 'العربية'], it: ['ltr', 'Italiano'], fr: ['ltr', 'Français'], es: ['ltr', 'Español'], tr: ['ltr', 'Türkçe'], en: ['ltr', 'English'] };
const ALLOWED_SAME = /^(MEATELDA.*|Halal|WhatsApp|Email|E-mail|OK|kg|Ribeye|Info|SPEC.*|[\d\s:–\-+.,/%()]+|Instagram|Facebook)$/i;

const OPTIONAL = /^offer\.inList(\.|$)/; // only the countries whose name needs an article (or a fixed hyphen) inside a sentence, different in every language
const OWN_FACTS = /(^|\.)description$/; // search descriptions: each language names the facts that fit into the line, with any placeholder of the offer
const OFFER_VARS = ['{lambPrice}', '{sheepPrice}', '{weight}', '{min}', '{deposit}', '{rest}', '{destinations}'];

function check(lang) {
  const file = path.join(ROOT, `src/content/${lang}.json`);
  const errors = [], warnings = [];
  let tr;
  try { tr = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return { lang, errors: [`invalid or missing JSON: ${e.message}`], warnings }; }
  const walk = (a, b, p) => {
    if (Array.isArray(a)) {
      if (!Array.isArray(b)) return errors.push(`${p}: expected array`);
      if (a.length !== b.length) errors.push(`${p}: array length ${b.length} ≠ ${a.length}`);
      a.forEach((v, i) => walk(v, b[i], `${p}[${i}]`));
    } else if (a && typeof a === 'object') {
      if (!b || typeof b !== 'object' || Array.isArray(b)) return errors.push(`${p}: expected object`);
      for (const k of Object.keys(a)) if (!(k in b) && !OPTIONAL.test(`${p}.${k}`)) errors.push(`${p}.${k}: missing`);
      for (const k of Object.keys(b)) if (!(k in a) && !OPTIONAL.test(`${p}.${k}`)) warnings.push(`${p}.${k}: extra key`);
      for (const k of Object.keys(a)) if (k in b) walk(a[k], b[k], p ? `${p}.${k}` : k);
    } else if (typeof a === 'string') {
      if (typeof b !== 'string') return errors.push(`${p}: expected string`);
      const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join(',');
      if (OWN_FACTS.test(p) ? !(b.match(/\{\w+\}/g) || []).every((x) => a.includes(x) || OFFER_VARS.includes(x)) : ph(a) !== ph(b)) errors.push(`${p}: placeholders ${ph(b) || '∅'} ≠ ${ph(a) || '∅'}`);
      const stars = (s) => (s.match(/\*/g) || []).length;
      if (stars(a) !== stars(b)) errors.push(`${p}: *emphasis* markers ${stars(b)} ≠ ${stars(a)}`);
      if (!b.trim() && a.trim()) errors.push(`${p}: empty`);
      if (lang !== 'en' && a === b && a.length > 3 && !ALLOWED_SAME.test(a) && !p.startsWith('meta.') && !p.startsWith('record.rows') ) warnings.push(`${p}: identical to English ("${a.slice(0, 40)}")`);
    }
  };
  walk(en, tr, '');
  const m = tr.meta || {};
  if (m.lang !== lang) errors.push(`meta.lang must be "${lang}"`);
  if (META[lang] && m.dir !== META[lang][0]) errors.push(`meta.dir must be "${META[lang][0]}"`);
  if (META[lang] && m.nativeName !== META[lang][1]) errors.push(`meta.nativeName must be "${META[lang][1]}"`);
  return { lang, errors, warnings };
}

const arg = process.argv[2] || 'all';
const langs = arg === 'all' ? ['cs', 'de', 'ar', 'it', 'fr', 'es', 'tr'] : [arg];
let bad = 0;
for (const l of langs) {
  const r = check(l);
  console.log(`\n[${l}] ${r.errors.length} errors, ${r.warnings.length} warnings`);
  r.errors.slice(0, 60).forEach((e) => console.log('  ERROR  ' + e));
  r.warnings.slice(0, 40).forEach((w) => console.log('  warn   ' + w));
  if (r.errors.length) bad++;
}
process.exit(bad ? 1 : 0);
