import React from 'react';
import { SiteNav, SiteFooter, container } from '../marketing/components/site';
import { usePageMeta } from '../directory/seo';
import { useGuides, GuideCard, GuidesCta } from './shared';

/** /guides: list of the guides for salon owners. */
const GuidesIndexPage: React.FC = () => {
  const { t, ready, guides } = useGuides();
  usePageMeta(ready ? t('index.title') : undefined, ready ? t('index.description') : undefined);

  return (
    <div className="min-h-screen bg-white text-gray-900 dark:bg-[#0F1419] dark:text-gray-50">
      <SiteNav />
      <main>
        <section className="bg-gray-50 pt-28 pb-20 sm:pt-36 dark:bg-gray-900/40">
          <div className={container}>
            <div className="max-w-2xl">
              <h1 className="font-display text-[2.5rem] sm:text-6xl font-semibold leading-[1.05] tracking-[-0.035em]">{t('index.h1')}</h1>
              <p className="mt-4 text-lg text-gray-600 dark:text-gray-300">{t('index.intro')}</p>
            </div>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(guides).map(([slug, guide]) => <GuideCard key={slug} slug={slug} guide={guide} />)}
            </div>
          </div>
        </section>
        <GuidesCta />
      </main>
      <SiteFooter />
    </div>
  );
};

export default GuidesIndexPage;
