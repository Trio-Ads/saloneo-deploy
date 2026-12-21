import React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import AuthLanguageSelector from '../../../components/AuthLanguageSelector';
import SaloneoLogo from '../../../components/SaloneoLogo';
import { isNativeApp } from '../../../native';
import { CONTACT_EMAIL } from '../components/site';
import { useLocalePath } from '../../../utils/locale';
import { useSeoMeta } from '../../directory/seo';
import { PolicySection, PRIVACY_FACTS, fillPolicy, privacyPolicyFor } from '../privacy';

/** Public privacy policy: /privacy (default country) and /privacy/:country. The URL given to the App Store and Google Play; no login, reachable in the native app. */
const PrivacyPage: React.FC = () => {
  const { t: tp } = useTranslation('marketing', { keyPrefix: 'privacy' });
  const policy = privacyPolicyFor(useParams().country);
  const t = (key: string, opts?: object) => tp(`policies.${policy}.${key}`, { ...PRIVACY_FACTS, ...opts });
  const navigate = useNavigate();
  const raw = t('sections', { returnObjects: true, skipInterpolation: true }) as unknown as PolicySection[];
  const sections = Array.isArray(raw) ? fillPolicy(raw) : [];
  const lp = useLocalePath();
  useSeoMeta('privacy');
  const home = isNativeApp ? '/auth/login' : lp('/');
  // Opened from a link inside the app: go back there; opened directly (store listing): go home
  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(home));

  return (
    <div className="min-h-dvh bg-white pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] dark:bg-[#0F1419]">
      <header className="container-2025 flex h-16 items-center justify-between gap-4">
        <Link to={home} aria-label="Saloneo"><SaloneoLogo size="sm" /></Link>
        <AuthLanguageSelector />
      </header>
      <main className="container-2025 py-8 sm:py-14">
        <article className="mx-auto max-w-2xl">
          <button type="button" onClick={back} className="btn-ghost -ms-3 mb-6">
            <ArrowLeftIcon className="size-4 rtl:rotate-180" aria-hidden="true" />{tp('back')}
          </button>
          <h1 className="font-display text-[2rem] font-semibold leading-tight tracking-tight text-gray-900 sm:text-[2.5rem] dark:text-gray-50">{t('title')}</h1>
          <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">{t('updated')}</p>
          <p className="mt-6 text-lg leading-relaxed text-gray-600 dark:text-gray-300">{t('intro')}</p>
          {sections.map((s) => (
            <section key={s.title} className="mt-10">
              <h2 className="font-display text-lg font-semibold text-gray-900 dark:text-gray-50">{s.title}</h2>
              {s.body?.map((p) => <p key={p} className="mt-3 leading-relaxed text-gray-600 dark:text-gray-300">{p}</p>)}
              {s.list && (
                <ul className="mt-3 list-disc space-y-2 ps-5 leading-relaxed text-gray-600 marker:text-gray-400 dark:text-gray-300">
                  {s.list.map((li) => <li key={li}>{li}</li>)}
                </ul>
              )}
            </section>
          ))}
          <a href={`mailto:${CONTACT_EMAIL}`} className="btn-primary mt-12">{tp('contact')}</a>
        </article>
      </main>
    </div>
  );
};

export default PrivacyPage;
