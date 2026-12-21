import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import Backend from 'i18next-http-backend';
import { InitOptions } from 'i18next';
import { LANG_KEY, pageLang } from './utils/locale';

// Logged-in users picked their language before it had its own key (i18next's cache): keep it.
const legacy = localStorage.getItem('beauty-flow-language');
if (legacy && localStorage.getItem('token') && !localStorage.getItem(LANG_KEY)) localStorage.setItem(LANG_KEY, legacy);

export type Language = 'fr' | 'en' | 'ar' | 'es' | 'tr' | 'pt' | 'ber';

const i18nConfig: InitOptions = {
  // Public pages take their language from the URL; elsewhere undefined = detect
  lng: pageLang(window.location.pathname),
  fallbackLng: 'fr',
  supportedLngs: ['fr', 'en', 'ar', 'es', 'tr', 'pt', 'ber'],
  debug: process.env.NODE_ENV === 'development',
  
  interpolation: {
    escapeValue: false,
  },

  detection: {
    order: ['localStorage', 'navigator'],
    // Never cache: visiting /en/… must not change the saved choice (switchers write LANG_KEY themselves)
    caches: [],
    lookupLocalStorage: LANG_KEY,
  },

  backend: {
    loadPath: '/locales/{{lng}}/{{ns}}.json',
    addPath: '/locales/add/{{lng}}/{{ns}}',
  },

  react: {
    useSuspense: false,
  },
  
  defaultNS: 'common',
  ns: ['common', 'admin', 'clients', 'appointments', 'services', 'team', 'interface', 'public', 'profile', 'auth', 'subscription', 'marketing', 'dashboard', 'errors', 'marketplace'],
};

i18n
  .use(Backend)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init(i18nConfig);

export default i18n;
