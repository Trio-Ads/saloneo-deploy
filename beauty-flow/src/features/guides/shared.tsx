// Guides content (public/locales/*/guides.json) and the pieces shared by the index and the guide pages.
import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { ArrowRightIcon } from '@heroicons/react/20/solid';
import { container } from '../marketing/components/site';
import { useLocalePath } from '../../utils/locale';

export type Guide = { title: string; description: string; sections: { h2: string; paragraphs: string[] }[] };

/** All guides by slug, in file order; empty until the namespace has loaded. */
export function useGuides() {
  const { t, ready } = useTranslation('guides');
  const raw: unknown = t('articles', { returnObjects: true });
  const guides = raw && typeof raw === 'object' ? (raw as Record<string, Guide>) : {};
  return { t, ready, guides };
}

export function GuideCard({ slug, guide }: { slug: string; guide: Guide }) {
  const { t } = useTranslation('guides');
  const lp = useLocalePath();
  return (
    <Link
      to={lp(`/guides/${slug}`)}
      className="group flex flex-col rounded-2xl border border-gray-200 bg-white p-6 transition-colors duration-150 ease-out hover:border-gray-300 dark:border-gray-800 dark:bg-gray-900 dark:hover:border-gray-700"
    >
      <h2 className="text-lg font-semibold leading-snug text-gray-900 dark:text-gray-50">{guide.title}</h2>
      <p className="mt-2 mb-6 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{guide.description}</p>
      <span className="mt-auto inline-flex items-center gap-1.5 text-sm font-semibold text-orange-600 dark:text-orange-400">
        {t('ui.read')}
        <ArrowRightIcon className="size-4 transition-transform duration-150 ease-out group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" aria-hidden="true" />
      </span>
    </Link>
  );
}

/** Orange sign-up band, same as the pricing page (the blog passes its own texts). */
export function GuidesCta({ ns = 'guides', keyPrefix = 'ui' }: { ns?: string; keyPrefix?: string }) {
  const { t } = useTranslation(ns, { keyPrefix });
  return (
    <section className="bg-orange-500">
      <div className={clsx(container, 'flex flex-col gap-6 py-14 sm:flex-row sm:items-center sm:justify-between')}>
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl sm:text-4xl font-semibold leading-tight tracking-[-0.025em] text-gray-900">{t('ctaTitle')}</h2>
          <p className="mt-2 text-gray-900/80">{t('ctaBody')}</p>
        </div>
        <Link to="/auth/register" className="inline-flex shrink-0 items-center justify-center rounded-xl bg-gray-900 px-6 py-3.5 text-[0.9375rem] font-semibold text-white transition-[background-color,transform] duration-150 ease-out hover:bg-black active:scale-[0.98]">
          {t('ctaButton')}
        </Link>
      </div>
    </section>
  );
}
