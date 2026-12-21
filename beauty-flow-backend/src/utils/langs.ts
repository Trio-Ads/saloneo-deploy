/** Languages of the public site; French is the default (unprefixed URLs). */
export const LANGS = ['fr', 'en', 'ar', 'ber', 'es', 'pt', 'tr'] as const;
export type Lang = (typeof LANGS)[number];
export const isLang = (l: unknown): l is Lang => LANGS.includes(l as Lang);
