import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { ArrowLeftIcon } from '@heroicons/react/20/solid';
import { SiteNav, SiteFooter, container } from '../marketing/components/site';
import { usePageMeta } from '../directory/seo';
import { GuidesCta } from '../guides/shared';
import { LANGUAGES } from '../../components/AuthLanguageSelector';
import { LANG_KEY, localePath, useLocalePath } from '../../utils/locale';
import { Markdown } from './Markdown';
import { BlogCard, BlogPost, BlogSummary, formatDate, useBlog, usePageLng } from './shared';

/** /blog/:slug: one post in the page language, sign-up CTA, 3 other posts, its other languages. */
const BlogPostPage: React.FC = () => {
  const { slug = '' } = useParams();
  const { t } = useTranslation('marketing', { keyPrefix: 'blog' });
  const lp = useLocalePath();
  const lng = usePageLng();
  const res = useBlog<BlogPost>(`/${encodeURIComponent(slug)}`, lng);
  const list = useBlog<BlogSummary[]>('', lng);
  // The server may answer with another language's text: that page does not exist in this language
  const post = res && res.langs.includes(lng) ? res : res === undefined ? undefined : null;
  const others = (list || []).filter((p) => p.slug !== slug).slice(0, 3);
  usePageMeta(post ? post.metaTitle || post.title : undefined, post ? post.metaDescription || post.excerpt : undefined);

  const back = (
    <Link to={lp('/blog')} className="btn-ghost -ms-3">
      <ArrowLeftIcon className="size-4 rtl:rotate-180" aria-hidden="true" />{t('back')}
    </Link>
  );
  const langs = post ? LANGUAGES.filter(([code]) => code !== lng && post.langs.includes(code)) : [];

  return (
    <div className="min-h-screen bg-white text-gray-900 dark:bg-[#0F1419] dark:text-gray-50">
      <SiteNav />
      <main>
        {post === undefined ? (
          <p className={clsx(container, 'pt-36 pb-24 text-gray-500 dark:text-gray-400')} role="status">{t('loading')}</p>
        ) : !post ? (
          <section className={clsx(container, 'pt-28 pb-24 sm:pt-36')}>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.025em]">{t('notFoundTitle')}</h1>
            <p className="mt-3 text-gray-600 dark:text-gray-300">{t('notFoundBody')}</p>
            <div className="mt-6">{back}</div>
          </section>
        ) : (
          <>
            <article>
              <header className="bg-gray-50 pt-28 pb-12 sm:pt-36 sm:pb-16 dark:bg-gray-900/40">
                <div className={container}>
                  <div className="max-w-3xl">
                    {back}
                    <h1 className="mt-6 font-display text-[2.25rem] sm:text-5xl font-semibold leading-[1.08] tracking-[-0.035em]">{post.title}</h1>
                    <p className="mt-4 text-sm text-gray-500 dark:text-gray-400">
                      <time dateTime={post.publishedAt}>{formatDate(post.publishedAt, lng)}</time>
                    </p>
                    {langs.length > 0 && (
                      <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
                        {t('otherLangs')}{' '}
                        {langs.map(([code, name], i) => (
                          <React.Fragment key={code}>
                            {i > 0 && ' · '}
                            {/* The choice is saved first, or an unprefixed (fr) link would be sent back to the saved language */}
                            <Link to={localePath(`/blog/${post.slug}`, code)} hrefLang={code} lang={code} onClick={() => localStorage.setItem(LANG_KEY, code)}
                              className="font-medium text-gray-700 underline underline-offset-2 hover:text-gray-900 dark:text-gray-300 dark:hover:text-gray-50">{name}</Link>
                          </React.Fragment>
                        ))}
                      </p>
                    )}
                  </div>
                </div>
              </header>
              <div className={clsx(container, 'py-14 sm:py-20')}>
                <div className="max-w-3xl">
                  {post.coverImage && <img src={post.coverImage} alt="" className="mb-10 aspect-[16/9] w-full rounded-2xl bg-gray-100 object-cover dark:bg-gray-800" />}
                  <Markdown text={post.body} />
                </div>
              </div>
            </article>

            {others.length > 0 && (
              <section className="border-t border-gray-200 py-16 sm:py-20 dark:border-gray-800">
                <div className={container}>
                  <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.025em]">{t('related')}</h2>
                  <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {others.map((p) => <BlogCard key={p.slug} post={p} lng={lng} />)}
                  </div>
                </div>
              </section>
            )}
            <GuidesCta ns="marketing" keyPrefix="blog" />
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
};

export default BlogPostPage;
