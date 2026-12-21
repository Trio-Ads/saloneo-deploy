import { useLocation } from 'react-router-dom';
import { isNativeApp } from '../native';

/** Languages with a URL prefix on public pages (/en/pricing); French, the default, has none. */
export const URL_LANGS = ['en', 'ar', 'ber', 'es', 'pt', 'tr'];
/** The visitor's own language choice: written by the language switchers only, never by a visited URL. */
export const LANG_KEY = 'saloneo-language';

const PREFIX = /^\/(en|ar|ber|es|pt|tr)(?=\/|$)/;
// Indexable public pages: /, /pricing, /privacy…, /salons…, /guides…, /blog…, each with an optional prefix
const PUBLIC = /^(?:\/(?:en|ar|ber|es|pt|tr))?(?:\/?$|\/(?:pricing|privacy|salons|guides|blog)(?:\/|$))/;

/** URL language of a public page ("fr" when unprefixed), undefined for every other page. */
export const publicLang = (pathname: string) => (!isNativeApp && PUBLIC.test(pathname) ? PREFIX.exec(pathname)?.[1] ?? 'fr' : undefined);
export const stripLang = (pathname: string) => pathname.replace(PREFIX, '') || '/';
/** A public path ("/pricing", "/#features") in a language: "/en/pricing", "/en#features"; fr stays unprefixed. */
export const localePath = (path: string, lng?: string) =>
  lng && URL_LANGS.includes(lng) ? `/${lng}${path.replace(/^\/(?=[#?]|$)/, '')}` : path;

/** Language to show at a path: a public page's URL language, except that an unprefixed one follows a saved choice (App redirects it); other pages: the saved choice. */
export function pageLang(pathname: string) {
  const saved = localStorage.getItem(LANG_KEY) || undefined;
  const url = publicLang(pathname);
  return url === 'fr' && saved ? saved : url ?? saved;
}

/** Links of a public page keep its language prefix. */
export function useLocalePath() {
  const lng = PREFIX.exec(useLocation().pathname)?.[1];
  return (path: string) => localePath(path, lng);
}
