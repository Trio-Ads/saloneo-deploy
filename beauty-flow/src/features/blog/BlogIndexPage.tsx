import React from 'react';
import { useTranslation } from 'react-i18next';
import { SiteNav, SiteFooter, container } from '../marketing/components/site';
import { useSeoMeta } from '../directory/seo';
import { GuidesCta } from '../guides/shared';
import { BlogCard, BlogSummary, useBlog, usePageLng } from './shared';

/** /blog: published posts in the page language, newest first (server order). */
const BlogIndexPage: React.FC = () => {
  const { t } = useTranslation('marketing', { keyPrefix: 'blog' });
  const lng = usePageLng();
  const posts = useBlog<BlogSummary[]>('', lng);
  useSeoMeta('blog');

  return (
    <div className="min-h-screen bg-white text-gray-900 dark:bg-[#0F1419] dark:text-gray-50">
      <SiteNav />
      <main>
        <section className="bg-gray-50 pt-28 pb-20 sm:pt-36 dark:bg-gray-900/40">
          <div className={container}>
            <div className="max-w-2xl">
              <h1 className="font-display text-[2.5rem] sm:text-6xl font-semibold leading-[1.05] tracking-[-0.035em]">{t('h1')}</h1>
              <p className="mt-4 text-lg text-gray-600 dark:text-gray-300">{t('intro')}</p>
            </div>
            {posts === undefined ? (
              <p className="mt-10 text-gray-500 dark:text-gray-400" role="status">{t('loading')}</p>
            ) : !posts?.length ? (
              <p className="mt-10 text-gray-600 dark:text-gray-300">{t('empty')}</p>
            ) : (
              <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {posts.map((p) => <BlogCard key={p.slug} post={p} lng={lng} />)}
              </div>
            )}
          </div>
        </section>
        <GuidesCta ns="marketing" keyPrefix="blog" />
      </main>
      <SiteFooter />
    </div>
  );
};

export default BlogIndexPage;
