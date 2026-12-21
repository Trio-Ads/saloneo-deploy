// Checks that every guides.json locale has the same keys, slugs and section/paragraph/FAQ counts as fr.
// Run: node src/features/guides/check-locales.cjs
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '../../../public/locales');
const LOCALES = ['fr', 'en', 'ar', 'ber', 'es', 'pt', 'tr'];
// Arrays are compared by length and the shape of each element, so this captures sections, paragraphs and FAQ items.
const shape = (v) =>
  Array.isArray(v) ? v.map(shape) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, shape(v[k])])) : typeof v;
const words = (a) => a.sections.flatMap((s) => [s.h2, ...s.paragraphs]).join(' ').split(/\s+/).length;
const vars = (s) => (s.match(/{{\w+}}/g) || []).sort().join(',');

const data = Object.fromEntries(LOCALES.map((l) => [l, JSON.parse(fs.readFileSync(path.join(dir, l, 'guides.json'), 'utf8'))]));
const ref = JSON.stringify(shape(data.fr));
let ok = true;
for (const l of LOCALES) {
  const g = data[l];
  const same = JSON.stringify(shape(g)) === ref;
  const varsOk = g.faq.items.every((it, i) => vars(it.a) === vars(data.fr.faq.items[i].a));
  if (!same || !varsOk) ok = false;
  const stats = Object.entries(g.articles).map(([s, a]) => `${s.split('-')[0]}:${words(a)}w/t${a.title.length}/d${a.description.length}`).join(' ');
  console.log(`${l.padEnd(3)} ${same ? 'shape ok' : 'SHAPE MISMATCH'} ${varsOk ? 'vars ok' : 'VARS MISMATCH'} faq:${g.faq.items.length} ${stats}`);
}
process.exit(ok ? 0 : 1);
