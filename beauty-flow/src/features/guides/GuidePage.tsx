import React from 'react';
import { Link, useParams } from 'react-router-dom';
import clsx from 'clsx';
import { ArrowLeftIcon } from '@heroicons/react/20/solid';
import { SiteNav, SiteFooter, container } from '../marketing/components/site';
import { usePageMeta } from '../directory/seo';
import { useLocalePath } from '../../utils/locale';
import { useGuides, GuideCard, GuidesCta } from './shared';

/** /guides/:slug: one guide (h1, h2 sections), sign-up CTA, links to the other guides. */
const GuidePage: React.FC = () => {
  const { slug = '' } = useParams();
  const { t, ready, guides } = useGuides();
  const lp = useLocalePath();
  const guide = Object.prototype.hasOwnProperty.call(guides, slug) ? guides[slug] : undefined;
  const others = Object.entries(guides).filter(([s]) => s !== slug);

  const ld = guide && JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: guide.title,
    description: guide.description,
    inLanguage: document.documentElement.lang || undefined,
    mainEntityOfPage: window.location.origin + window.location.pathname,
    publisher: { '@type': 'Organization', name: 'Saloneo', url: window.location.origin },
  });
  usePageMeta(guide?.title, guide?.description, ld || undefined);

  const back = (
    <Link to={lp('/guides')} className="btn-ghost -ms-3">
      <ArrowLeftIcon className="size-4 rtl:rotate-180" aria-hidden="true" />{t('ui.back')}
    </Link>
  );

  return (
    <div className="min-h-screen bg-white text-gray-900 dark:bg-[#0F1419] dark:text-gray-50">
      <SiteNav />
      <main>
        {!ready ? (
          <p className={clsx(container, 'pt-36 pb-24 text-gray-500 dark:text-gray-400')} role="status">{t('ui.loading')}</p>
        ) : !guide ? (
          <section className={clsx(container, 'pt-28 pb-24 sm:pt-36')}>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.025em]">{t('ui.notFoundTitle')}</h1>
            <p className="mt-3 text-gray-600 dark:text-gray-300">{t('ui.notFoundBody')}</p>
            <div className="mt-6">{back}</div>
          </section>
        ) : (
          <>
            <article>
              <header className="bg-gray-50 pt-28 pb-12 sm:pt-36 sm:pb-16 dark:bg-gray-900/40">
                <div className={container}>
                  <div className="max-w-3xl">
                    {back}
                    <h1 className="mt-6 font-display text-[2.25rem] sm:text-5xl font-semibold leading-[1.08] tracking-[-0.035em]">{guide.title}</h1>
                    <p className="mt-4 text-lg leading-relaxed text-gray-600 dark:text-gray-300">{guide.description}</p>
                  </div>
                </div>
              </header>
              <div className={clsx(container, 'py-14 sm:py-20')}>
                <div className="max-w-3xl">
                  {guide.sections.map((s, i) => (
                    <section key={s.h2} className={clsx(i > 0 && 'mt-12')}>
                      <h2 className="font-display text-2xl sm:text-[1.75rem] font-semibold leading-tight tracking-[-0.02em]">{s.h2}</h2>
                      {s.paragraphs.map((p) => <p key={p} className="mt-4 text-[1.0625rem] leading-relaxed text-gray-700 dark:text-gray-300">{p}</p>)}
                    </section>
                  ))}
                </div>
              </div>
            </article>

            {others.length > 0 && (
              <section className="border-t border-gray-200 py-16 sm:py-20 dark:border-gray-800">
                <div className={container}>
                  <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.025em]">{t('ui.related')}</h2>
                  <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {others.map(([s, g]) => <GuideCard key={s} slug={s} guide={g} />)}
                  </div>
                </div>
              </section>
            )}
            <GuidesCta />
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
};

export default GuidePage;
