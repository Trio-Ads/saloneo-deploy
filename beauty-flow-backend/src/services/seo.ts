import fs from 'fs';
import path from 'path';
import { Request, Response } from 'express';
import { logger } from '../utils/logger';
import { CATEGORIES, DirectoryCard, listedCards, salonCard } from '../controllers/directory.controller';
import { findSalonBySlug } from './salonLookup';
import { PUBLIC_SERVICE } from './availability';
import { Service } from '../models/Service';
import { WILAYAS, wilayaSlug } from '../utils/wilayas';
import { siteUrl } from '../utils/siteUrl';
import { PLAN_LIMITS } from '../middleware/checkLimits';
import { DURATION_DISCOUNTS, PlanType, PriceCalculator, SubscriptionDuration } from '../utils/priceCalculator';
import { LANGS, Lang } from '../utils/langs';
import { BlogPost } from '../models/BlogPost';
import { BlogDoc, PublicPost, blogLangs, findPublished, publicPost, publishedList } from '../controllers/blog.controller';

/** Server-side head + crawlable snapshot for the SPA shell, robots.txt and sitemap.xml. */

export { LANGS };
const OG_LOCALES: Record<Lang, string> = { fr: 'fr_DZ', en: 'en_US', ar: 'ar_DZ', ber: 'ber_DZ', es: 'es_ES', pt: 'pt_PT', tr: 'tr_TR' };
const LANG_NAMES: Record<Lang, string> = { fr: 'Français', en: 'English', ar: 'العربية', ber: 'Tamaziɣt', es: 'Español', pt: 'Português', tr: 'Türkçe' };
const DEFAULT_PRIVACY = 'dz'; // mirrors DEFAULT_PRIVACY_POLICY in beauty-flow/src/features/marketing/privacy.ts
const DIRECTORY_PAGE = 12; // first page size of DirectoryPage.tsx

export const localePath = (lng: Lang, p: string) => (lng === 'fr' ? p : `/${lng}${p === '/' ? '' : p}`);

// ---- built files, read once ----
let publicDir = path.join(__dirname, '..', 'public');
const files = new Map<string, any>();
export const setPublicDir = (dir: string) => { publicDir = dir; files.clear(); };
function file(name: string, json = true): any {
  if (!files.has(name)) {
    let value: any = json ? {} : '';
    try {
      const text = fs.readFileSync(path.join(publicDir, name), 'utf8');
      value = json ? JSON.parse(text) : text;
    } catch { /* missing or invalid: empty, callers fall back */ }
    files.set(name, value);
  }
  return files.get(name);
}
const dig = (o: any, key: string) => key.split('.').reduce((v, k) => v?.[k], o);
/** Value of `ns:key` in `lng`, then in French. */
const tr = (lng: Lang, ns: string, key: string): any => dig(file(`locales/${lng}/${ns}.json`), key) ?? dig(file(`locales/fr/${ns}.json`), key);
const fill = (s: unknown, vars: Record<string, string | undefined> = {}) =>
  (typeof s === 'string' ? s.replace(/{{\s*(\w+)\s*}}/g, (m, k) => vars[k] ?? m) : '');
const txt = (lng: Lang, ns: string, key: string, vars?: Record<string, string | undefined>) => fill(tr(lng, ns, key), vars);

function shell() {
  const html: string = file('index.html', false);
  return {
    html,
    title: /<title>([\s\S]*?)<\/title>/.exec(html)?.[1].trim() || 'Saloneo',
    description: /<meta name="description" content="([^"]*)"/.exec(html)?.[1] || '',
  };
}
export const guideSlugs = (): string[] => Object.keys(tr('fr', 'guides', 'articles') || {});

// ---- escaping (salon data is user input) ----
const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const ldJson = (o: object) => JSON.stringify(o).replace(/</g, '\\u003c');
const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const absolute = (url?: string) => {
  if (!url) return undefined;
  try { return new URL(url, siteUrl()).href; } catch { return undefined; }
};

// ---- page model ----
export interface Page {
  status: number;
  lng: Lang;
  title: string;
  description: string;
  /** Canonical path without language prefix; none for private and missing pages. */
  path?: string;
  /** Has the 7 language versions (hreflang). */
  localized?: boolean;
  /** Languages it exists in when not all 7 (blog posts). */
  langs?: readonly Lang[];
  robots?: string;
  type?: 'website' | 'article';
  image?: string;
  /** ISO dates, article pages. */
  published?: string;
  modified?: string;
  jsonLd?: object[];
  /** Snapshot inside #root, already escaped; React replaces it on mount. */
  body?: string;
}

// Mirrors the routes of beauty-flow/src/App.tsx: keep this list in sync when a route is added there.
const PRIVATE_ROUTES = [
  /^\/(login|register|reset-password|verify-email|booking\/payment-return|appointments\/list)$/,
  /^\/auth(\/.*)?$/,
  /^\/(appointment|modify-appointment|waitlist|invitation)\/[^/]+$/,
  /^\/salon\/[^/]+\/appointments\/list$/,
  /^\/fournisseur(\/.*)?$/,
  /^\/(dashboard|clients|services|appointments|appointments\/history|team|team\/[^/]+\/file|products|interface|profile|subscription|admin|marketplace\/payment-return|my-planning|my-leaves|my-profile)$/,
];
const OTHER_PUBLIC = ['/devenir-fournisseur'];
const ROBOTS_DISALLOW = ['/api/', '/auth', '/login', '/register', '/reset-password', '/verify-email', '/booking/', '/appointment/', '/appointments',
  '/modify-appointment/', '/waitlist/', '/invitation/', '/salon/*/appointments', '/fournisseur', '/dashboard', '/clients', '/services', '/team',
  '/products', '/interface', '/profile', '/subscription', '/admin', '/marketplace/', '/my-planning', '/my-leaves', '/my-profile'];

const notFound = (lng: Lang): Page => ({ status: 404, lng, ...meta(), robots: 'noindex' });
const meta = () => { const s = shell(); return { title: s.title, description: s.description }; };
const seoMeta = (lng: Lang, key: string, title?: string, description?: string) => ({
  title: txt(lng, 'seo', `${key}.title`) || title || shell().title,
  description: txt(lng, 'seo', `${key}.description`) || description || shell().description,
});
const decode = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };

/** Head, status and snapshot of one URL path. Throws only on database errors. */
export async function resolvePage(rawPath: string): Promise<Page> {
  const p = rawPath.length > 1 ? rawPath.replace(/\/+$/, '') : rawPath;
  const m = /^\/(en|ar|ber|es|pt|tr)(\/.*)?$/.exec(p);
  const lng = (m?.[1] || 'fr') as Lang;
  const rest = m ? m[2] || '/' : p;
  const seg = rest.split('/').slice(1).map(decode);

  if (rest === '/') return home(lng);
  if (rest === '/pricing') return page(lng, '/pricing', seoMeta(lng, 'pricing', `${txt(lng, 'marketing', 'site.pricing.title')} | Saloneo`, txt(lng, 'marketing', 'site.pricing.subtitle')),
    txt(lng, 'marketing', 'site.pricing.title'), txt(lng, 'marketing', 'site.pricing.subtitle'));
  if (seg[0] === 'privacy' && seg.length <= 2) return privacy(lng, seg[1]);
  if (seg[0] === 'salons' && seg.length <= 3) return directory(lng, seg[1], seg[2]);
  if (seg[0] === 'guides' && seg.length <= 2) return seg[1] ? guide(lng, seg[1]) : guides(lng);
  if (seg[0] === 'blog' && seg.length <= 2) return seg[1] ? blogPostPage(lng, await findPublished(seg[1]).then((d) => d && publicPost(d, lng))) : blog(lng);
  if (m) return notFound(lng); // the other routes have no language prefix
  if (seg[0] === 'salon' && seg.length === 2 && seg[1]) return salon(seg[1]);
  if (PRIVATE_ROUTES.some((re) => re.test(p))) return { status: 200, lng, ...meta(), robots: 'noindex,nofollow' };
  if (OTHER_PUBLIC.includes(p)) return { status: 200, lng, ...meta(), path: p };
  return notFound(lng);
}

// ---- snapshot pieces ----
const link = (href: string, label: string, attrs = '') => `<a href="${esc(href)}"${attrs}>${esc(label)}</a>`;
function nav(lng: Lang, p?: string, available: readonly Lang[] = LANGS) {
  const items = [
    link(localePath(lng, '/'), 'Saloneo'),
    link(localePath(lng, '/pricing'), txt(lng, 'marketing', 'site.nav.pricing') || 'Tarifs'),
    link(localePath(lng, '/salons'), txt(lng, 'marketing', 'site.nav.directory') || 'Salons'),
    link(localePath(lng, '/guides'), txt(lng, 'guides', 'index.h1') || 'Guides'),
    link(localePath(lng, '/blog'), txt(lng, 'marketing', 'site.footer.blog') || 'Blog'),
  ];
  const langs = p === undefined ? '' : `<ul>${available.map((l) => `<li>${link(localePath(l, p), LANG_NAMES[l], ` hreflang="${l}" lang="${l}"`)}</li>`).join('')}</ul>`;
  return `<nav>${items.join(' · ')}${langs}</nav>`;
}
const wrap = (inner: string) => `<div style="max-width:44rem;margin:0 auto;padding:2rem 1rem;font:16px/1.6 system-ui,sans-serif;color:#374151">${inner}</div>`;
const paragraphs = (list: unknown) => (Array.isArray(list) ? list.map((x) => `<p>${esc(x)}</p>`).join('') : '');

function page(lng: Lang, p: string, head: { title: string; description: string }, h1: string, intro: string, extra = '', more: Partial<Page> = {}): Page {
  return {
    status: 200, lng, ...head, path: p, localized: true,
    body: wrap(`${nav(lng, p, more.langs)}<h1>${esc(h1 || head.title)}</h1>${intro ? `<p>${esc(intro)}</p>` : ''}${extra}`),
    ...more,
  };
}

const organization = () => ({ '@type': 'Organization', name: 'Saloneo', url: `${siteUrl()}/`, logo: `${siteUrl()}/icons/apple-touch-icon.png` });

const dzd = (n: number | null) => `${(n ?? 0).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} DA`; // formatPrice(n, 'DZD') of the SPA
/** Same values as beauty-flow/src/features/guides/Faq.tsx. */
const faqVars = () => ({
  freeAppointments: String(PLAN_LIMITS.FREE.appointments),
  freeClients: String(PLAN_LIMITS.FREE.clients),
  freeServices: String(PLAN_LIMITS.FREE.services),
  starter: dzd(PriceCalculator.getDisplayPrice(PlanType.STARTER, SubscriptionDuration.MONTHLY)),
  pro: dzd(PriceCalculator.getDisplayPrice(PlanType.PRO, SubscriptionDuration.MONTHLY)),
  discount: String(DURATION_DISCOUNTS[SubscriptionDuration.YEARLY]),
  email: 'contact@saloneo.app', // CONTACT_EMAIL of marketing/components/site.tsx
});

function faqItems(lng: Lang): Array<{ q: string; a: string }> {
  const items = tr(lng, 'guides', 'faq.items');
  const vars = faqVars();
  return (Array.isArray(items) ? items : [])
    .map((i) => ({ q: fill(i?.q, vars), a: fill(i?.a, vars) }))
    .filter((i) => i.q && i.a && !`${i.q}${i.a}`.includes('{{')); // an unknown placeholder: drop rather than show it
}

function home(lng: Lang): Page {
  const faq = faqItems(lng);
  const faqHtml = faq.length ? `<h2>${esc(txt(lng, 'guides', 'faq.title'))}</h2>${faq.map((i) => `<h3>${esc(i.q)}</h3><p>${esc(i.a)}</p>`).join('')}` : '';
  const head = seoMeta(lng, 'home');
  return page(lng, '/', head, txt(lng, 'marketing', 'site.hero.title'), txt(lng, 'marketing', 'site.hero.subtitle'), faqHtml, {
    jsonLd: [
      { '@context': 'https://schema.org', ...organization() },
      { '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'Saloneo', applicationCategory: 'BusinessApplication', operatingSystem: 'Web',
        url: `${siteUrl()}${localePath(lng, '/')}`, description: head.description, inLanguage: lng, offers: { '@type': 'Offer', price: 0, priceCurrency: 'DZD' } },
      ...(faq.length ? [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((i) => ({ '@type': 'Question', name: i.q, acceptedAnswer: { '@type': 'Answer', text: i.a } })) }] : []),
    ],
  });
}

function privacy(lng: Lang, country?: string): Page {
  const c = (country || DEFAULT_PRIVACY).toLowerCase();
  const policy = tr(lng, 'marketing', `privacy.policies.${c}`);
  if (!policy) return notFound(lng);
  const p = c === DEFAULT_PRIVACY ? '/privacy' : `/privacy/${c}`;
  return page(lng, p, seoMeta(lng, 'privacy', `${policy.title} | Saloneo`, policy.intro), policy.title, policy.intro);
}

function guides(lng: Lang): Page {
  const index = tr(lng, 'guides', 'index') || {};
  const list = guideSlugs().map((s) => {
    const a = tr(lng, 'guides', `articles.${s}`) || {};
    return `<li>${link(localePath(lng, `/guides/${s}`), a.title || s)}${a.description ? ` — ${esc(a.description)}` : ''}</li>`;
  }).join('');
  return page(lng, '/guides', seoMeta(lng, 'guides', index.title, index.description), index.h1, index.intro, list && `<ul>${list}</ul>`);
}

function guide(lng: Lang, slug: string): Page {
  const a = guideSlugs().includes(slug) && tr(lng, 'guides', `articles.${slug}`);
  if (!a?.title) return notFound(lng);
  const p = `/guides/${slug}`;
  const url = siteUrl() + localePath(lng, p);
  const sections = Array.isArray(a.sections) ? a.sections.map((s: any) => `<h2>${esc(s?.h2)}</h2>${paragraphs(s?.paragraphs)}`).join('') : '';
  const guidesTitle = txt(lng, 'guides', 'index.h1') || 'Guides';
  return page(lng, p, { title: `${a.title} | Saloneo`, description: a.description || '' }, a.title, a.description, sections, {
    type: 'article',
    jsonLd: [
      { '@context': 'https://schema.org', '@type': 'Article', headline: a.title, description: a.description, inLanguage: lng, url, mainEntityOfPage: url,
        image: `${siteUrl()}/images/og-cover.png`, author: organization(), publisher: organization() },
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Saloneo', item: siteUrl() + localePath(lng, '/') },
        { '@type': 'ListItem', position: 2, name: guidesTitle, item: siteUrl() + localePath(lng, '/guides') },
        { '@type': 'ListItem', position: 3, name: a.title, item: url },
      ] },
    ],
  });
}

// ---- blog: posts from the database, body in a Markdown subset ----
const SAFE_HREF = /^(https?:\/\/|\/)/i; // http(s) or site-relative; anything else (javascript:, data:…) stays plain text
const inline = (s: string) => esc(s)
  .replace(/\*\*(.+?)\*\*/g, (_m, b) => `<strong>${b}</strong>`)
  .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, href) => (SAFE_HREF.test(href) ? `<a href="${href}">${label}</a>` : label));

/** `## ` h2, `### ` h3, `- ` list items, **bold**, [text](url), blank-line paragraphs; everything else is text (escaped). */
export function renderMarkdown(md: string): string {
  const out: string[] = [];
  let para: string[] = [];
  let list: string[] = [];
  const flush = () => {
    if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`);
    if (list.length) out.push(`<ul>${list.map((i) => `<li>${inline(i)}</li>`).join('')}</ul>`);
    para = []; list = [];
  };
  for (const raw of String(md || '').split(/\r?\n/)) {
    const line = raw.trim();
    const h = /^(#{2,3}) (.+)$/.exec(line);
    if (!line || h) flush();
    if (h) out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`);
    else if (line.startsWith('- ')) { if (para.length) flush(); list.push(line.slice(2)); }
    else if (line) { if (list.length) flush(); para.push(line); }
  }
  flush();
  return out.join('');
}

const blogTitle = (lng: Lang) => txt(lng, 'marketing', 'blog.h1') || 'Blog'; // keys of beauty-flow/src/features/blog

async function blog(lng: Lang): Promise<Page> {
  const list = (await publishedList(lng))
    .map((p) => `<li>${link(localePath(lng, `/blog/${p.slug}`), p.title)}${p.excerpt ? ` — ${esc(p.excerpt)}` : ''}</li>`).join('');
  const head = seoMeta(lng, 'blog', 'Blog | Saloneo', 'Conseils et actualités pour les salons de beauté, coiffure et esthétique — Saloneo.');
  return page(lng, '/blog', head, blogTitle(lng), txt(lng, 'marketing', 'blog.intro') || head.description, list && `<ul>${list}</ul>`);
}

/** Post page from its public data (null: no such post in that language); pure so it can be checked without a database. */
export function blogPostPage(lng: Lang, post: PublicPost | null): Page {
  if (!post) return notFound(lng);
  const p = `/blog/${post.slug}`;
  const url = siteUrl() + localePath(lng, p);
  const image = absolute(post.coverImage);
  const published = post.publishedAt && new Date(post.publishedAt).toISOString();
  const modified = post.updatedAt && new Date(post.updatedAt).toISOString();
  const description = post.metaDescription || post.excerpt || '';
  return page(lng, p, { title: post.metaTitle || post.title, description }, post.title, post.excerpt || '', `<article>${renderMarkdown(post.body)}</article>`, {
    type: 'article', langs: post.langs, image, published, modified,
    jsonLd: [
      { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: post.title, description, datePublished: published, dateModified: modified || published,
        inLanguage: lng, image: image || `${siteUrl()}/images/og-cover.png`, author: organization(), publisher: organization(),
        mainEntityOfPage: { '@type': 'WebPage', '@id': url }, url },
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Saloneo', item: siteUrl() + localePath(lng, '/') },
        { '@type': 'ListItem', position: 2, name: blogTitle(lng), item: siteUrl() + localePath(lng, '/blog') },
        { '@type': 'ListItem', position: 3, name: post.title, item: url },
      ] },
    ],
  });
}

// ---- directory and salon: mirror beauty-flow/src/features/directory/{DirectoryPage.tsx,seo.ts} ----
const wilayaBySlug = new Map(WILAYAS.map((name) => [wilayaSlug(name), name]));
const isCategory = (s?: string) => !!s && CATEGORIES.some(([k]) => k === s);
const schemaType = (c?: string) => (c === 'coiffure' || c === 'barbier' ? 'HairSalon' : c === 'ongles' ? 'NailSalon' : c === 'spa-hammam' ? 'DaySpa' : 'BeautySalon');
const salonUrl = (slug: string) => `${siteUrl()}/salon/${encodeURIComponent(slug)}`;

function salonLd(card: DirectoryCard) {
  return {
    '@type': schemaType(card.categories[0]),
    name: card.name,
    url: salonUrl(card.slug),
    image: absolute(card.banner || card.logo),
    address: { '@type': 'PostalAddress', addressLocality: card.city, addressRegion: card.wilaya, addressCountry: 'DZ' },
    ...(card.ratingCount > 0 && card.ratingAvg !== null
      ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: card.ratingAvg, reviewCount: card.ratingCount, bestRating: 5 } }
      : {}),
  };
}

async function directory(lng: Lang, a?: string, b?: string): Promise<Page> {
  const wilaya = a && wilayaBySlug.has(a) ? a : undefined;
  const category = [b, a].find(isCategory);
  if ((a && !wilaya && !isCategory(a)) || (b && !(wilaya && isCategory(b)))) return notFound(lng);
  const t = (key: string, vars?: Record<string, string | undefined>) => txt(lng, 'marketing', `directory.${key}`, vars);
  const wilayaName = wilaya && wilayaBySlug.get(wilaya);
  const what = category && t(`plural.${category}`);
  const heading = what && wilayaName ? t('heading.both', { what, wilaya: wilayaName })
    : what ? t('heading.category', { what })
    : wilayaName ? t('heading.wilaya', { wilaya: wilayaName })
    : t('heading.all');
  const description = wilayaName ? t('seo.description', { what: what || t('seo.salons'), wilaya: wilayaName }) : t('seo.descriptionAll', { what: what || t('seo.salons') });

  const inWilaya = (await listedCards()).filter((c) => !wilaya || c.wilayaSlug === wilaya);
  const all = inWilaya.filter((c) => !category || c.categories.includes(category));
  const salons = all.slice(0, DIRECTORY_PAGE);
  const present = new Set(inWilaya.flatMap((c) => c.categories)); // like the facets: only categories with salons
  const list = salons.map((c) => `<li>${link(`/salon/${encodeURIComponent(c.slug)}`, c.name)}${c.city || c.wilaya ? ` — ${esc(c.city || c.wilaya)}` : ''}</li>`).join('');
  const filters = CATEGORIES.filter(([k]) => present.has(k)).map(([k]) => `<li>${link(localePath(lng, `/salons/${wilaya ? `${wilaya}/` : ''}${k}`), t(`categories.${k}`) || k)}</li>`).join('');
  const p = `/salons${wilaya ? `/${wilaya}` : ''}${category ? `/${category}` : ''}`;
  return page(lng, p, { title: `${heading} | Saloneo`, description }, heading, t('subtitle'), `${filters && `<ul>${filters}</ul>`}${list && `<ul>${list}</ul>`}`, {
    jsonLd: salons.length ? [{
      '@context': 'https://schema.org', '@type': 'ItemList', name: heading, numberOfItems: all.length,
      itemListElement: salons.map((s, i) => ({ '@type': 'ListItem', position: i + 1, item: salonLd(s) })),
    }] : [],
  });
}

export interface SalonData {
  slug: string;
  establishmentName?: string;
  presentation?: string;
  address?: string;
  publicPhone?: string;
  phone?: string;
  logo?: string;
  banner?: string;
}

/** Salon page from its data; pure so it can be checked without a database. */
export function salonPage(slug: string, p: SalonData, card: DirectoryCard | undefined, services: Array<{ name?: string; price?: number; currency?: string }>): Page {
  const lng: Lang = 'fr';
  const t = (key: string, vars?: Record<string, string | undefined>) => txt(lng, 'marketing', `directory.${key}`, vars);
  const name = p.establishmentName || slug;
  const category = card?.categories[0] && t(`categories.${card.categories[0]}`);
  const city = card?.city || card?.wilaya;
  const title = category && city ? t('seo.salonTitle', { name, category, city }) : t('seo.salonTitleShort', { name });
  const description = p.presentation?.trim().slice(0, 155) || (city ? t('seo.salonDescription', { name, city }) : t('seo.salonDescriptionShort', { name }));
  const path = `/salon/${encodeURIComponent(p.slug || slug)}`;
  const ld = {
    '@context': 'https://schema.org',
    ...(card ? salonLd(card) : { '@type': 'BeautySalon', name, url: salonUrl(p.slug || slug), image: absolute(p.banner || p.logo) }),
    ...(p.address ? { address: { '@type': 'PostalAddress', streetAddress: p.address, addressLocality: card?.city, addressRegion: card?.wilaya, addressCountry: 'DZ' } } : {}),
    ...(p.publicPhone || p.phone ? { telephone: p.publicPhone || p.phone } : {}),
    ...(p.logo ? { logo: absolute(p.logo) } : {}),
  };
  const list = services.filter((s) => s.name).map((s) => `<li>${esc(s.name)}${s.price ? ` — ${esc(s.price)} ${esc(s.currency || card?.currency || 'DZD')}` : ''}</li>`).join('');
  return {
    status: 200, lng, title: title || name, description, path,
    image: absolute(p.banner || p.logo),
    jsonLd: [ld],
    body: wrap(`<h1>${esc(name)}</h1>${p.presentation ? `<p>${esc(p.presentation)}</p>` : ''}${p.address ? `<address>${esc(p.address)}</address>` : ''}${list && `<ul>${list}</ul>`}${nav(lng)}`),
  };
}

async function salon(slug: string): Promise<Page> {
  const user: any = await findSalonBySlug(slug, 'establishmentName presentation address publicPhone phone logo banner slug');
  if (!user) return notFound('fr');
  const [card, services] = await Promise.all([
    salonCard(user.slug || slug),
    Service.find({ userId: user._id, ...PUBLIC_SERVICE }).select('name price currency').lean(),
  ]);
  return salonPage(slug, user.toObject(), card, services as any);
}

// ---- rendering ----
export function renderPage(html: string, p: Page): string {
  const base = siteUrl();
  const url = p.path !== undefined ? base + localePath(p.lng, p.path) : undefined;
  const image = p.image || `${base}/images/og-cover.png`;
  const cover = !p.image; // only the default cover has known dimensions
  const tags = [
    `<title>${esc(p.title)}</title>`,
    `<meta name="description" content="${esc(p.description)}">`,
    p.robots && `<meta name="robots" content="${p.robots}">`,
    url && `<link rel="canonical" href="${esc(url)}">`,
    ...(p.localized && p.path !== undefined
      ? [...(p.langs || LANGS).map((l) => `<link rel="alternate" hreflang="${l}" href="${esc(base + localePath(l, p.path!))}">`),
        `<link rel="alternate" hreflang="x-default" href="${esc(base + p.path)}">`]
      : []),
    `<meta property="og:type" content="${p.type || 'website'}">`,
    '<meta property="og:site_name" content="Saloneo">',
    `<meta property="og:title" content="${esc(p.title)}">`,
    `<meta property="og:description" content="${esc(p.description)}">`,
    url && `<meta property="og:url" content="${esc(url)}">`,
    p.published && `<meta property="article:published_time" content="${esc(p.published)}">`,
    p.modified && `<meta property="article:modified_time" content="${esc(p.modified)}">`,
    `<meta property="og:image" content="${esc(image)}">`,
    cover && '<meta property="og:image:width" content="1200">',
    cover && '<meta property="og:image:height" content="630">',
    `<meta property="og:locale" content="${OG_LOCALES[p.lng]}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:title" content="${esc(p.title)}">`,
    `<meta name="twitter:description" content="${esc(p.description)}">`,
    `<meta name="twitter:image" content="${esc(image)}">`,
    ...(p.jsonLd || []).map((ld) => `<script type="application/ld+json" data-seo>${ldJson(ld)}</script>`),
  ].filter(Boolean).join('\n    ');
  // Function replacers: injected text may contain "$&"-style patterns.
  return html
    .replace(/<html[^>]*>/, () => `<html lang="${p.lng}" dir="${p.lng === 'ar' ? 'rtl' : 'ltr'}">`)
    .replace(/\s*<title>[\s\S]*?<\/title>/, '')
    .replace(/\s*<meta name="description"[^>]*>/, '')
    .replace(/\s*<meta (property="og:|name="twitter:)[^>]*>/g, '') // the shell's defaults, replaced below
    .replace('</head>', () => `    ${tags}\n  </head>`)
    .replace('<div id="root"></div>', () => `<div id="root">${p.body || ''}</div>`);
}

/** SPA fallback: index.html with this URL's head, status and snapshot. */
export const spaPage = async (req: Request, res: Response): Promise<void> => {
  const { html } = shell();
  res.setHeader('Cache-Control', 'no-cache');
  try {
    const p = await resolvePage(req.path);
    res.status(p.status).type('html').send(renderPage(html, p));
  } catch (error) {
    // Database down: serve the bare shell rather than a false 404.
    logger.error('SEO page error:', error);
    res.type('html').send(html);
  }
};

export const robots = (_req: Request, res: Response): void => {
  res.type('text/plain').set('Cache-Control', 'public, max-age=86400').send([
    'User-agent: *',
    'Allow: /',
    // The public pages render from these; blocking them would hide their content from rendering crawlers.
    'Allow: /api/public/',
    'Allow: /api/reviews/',
    ...ROBOTS_DISALLOW.map((p) => `Disallow: ${p}`),
    '',
    `Sitemap: ${siteUrl()}/sitemap.xml`,
    '',
  ].join('\n'));
};

/** GET /sitemap.xml — every language version of the marketing pages, guides, directory filters and blog posts, then every listed salon. */
export const sitemap = async (_req: Request, res: Response): Promise<void> => {
  try {
    const base = siteUrl();
    const cards = await listedCards();
    const localized = new Set(['/', '/pricing', '/privacy', '/salons', '/guides', '/blog']);
    for (const c of Object.keys(tr('fr', 'marketing', 'privacy.policies') || {})) if (c !== DEFAULT_PRIVACY) localized.add(`/privacy/${c}`);
    for (const s of guideSlugs()) localized.add(`/guides/${s}`);
    for (const c of cards) {
      for (const k of c.categories) localized.add(`/salons/${k}`);
      if (!c.wilayaSlug) continue;
      localized.add(`/salons/${c.wilayaSlug}`);
      for (const k of c.categories) localized.add(`/salons/${c.wilayaSlug}/${k}`);
    }
    const alternates = (p: string, langs: readonly Lang[] = LANGS) => [...langs.map((l) => [l, base + localePath(l, p)]), ['x-default', base + p]]
      .map(([l, href]) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${xml(href)}"/>`).join('\n');
    const urls = [...localized].flatMap((p) => LANGS.map((l) => `  <url><loc>${xml(base + localePath(l, p))}</loc>\n${alternates(p)}\n  </url>`));
    const posts = await BlogPost.find({ status: 'published' }).select('slug translations updatedAt').lean<BlogDoc[]>();
    for (const post of posts) {
      const p = `/blog/${post.slug}`, langs = blogLangs(post);
      const lastmod = post.updatedAt ? `\n    <lastmod>${new Date(post.updatedAt).toISOString()}</lastmod>` : '';
      for (const l of langs) urls.push(`  <url><loc>${xml(base + localePath(l, p))}</loc>${lastmod}\n${alternates(p, langs)}\n  </url>`);
    }
    for (const c of cards) urls.push(`  <url><loc>${xml(salonUrl(c.slug))}</loc></url>`);
    res.type('application/xml').set('Cache-Control', 'public, max-age=3600').send(
      '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
      + urls.join('\n')
      + '\n</urlset>\n');
  } catch (error) {
    logger.error('Sitemap error:', error);
    res.status(500).send('');
  }
};
