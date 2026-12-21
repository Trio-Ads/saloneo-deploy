// Blog: public API, card and date shared by the index, the post page and the admin.
import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import { format } from 'date-fns';
import { ArrowRightIcon } from '@heroicons/react/20/solid';
import { dateLocale } from '../dashboard/dateLocale';
import { publicLang, useLocalePath } from '../../utils/locale';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/api\/?$/, '');

export type BlogSummary = { slug: string; title: string; excerpt: string; coverImage?: string; publishedAt: string; langs: string[] };
export type BlogPost = BlogSummary & { updatedAt: string; metaTitle?: string; metaDescription?: string; body: string };

/** Language of the page: its URL prefix ("fr" unprefixed), the UI language in the native app. */
export function usePageLng() {
  const { i18n } = useTranslation();
  return publicLang(useLocation().pathname) ?? (i18n.resolvedLanguage || 'fr');
}

/** GET a public blog URL: undefined while loading, null on 404 / error. */
export function useBlog<T>(path: string, lng: string) {
  const [data, setData] = useState<T | null>();
  useEffect(() => {
    setData(undefined);
    const ctrl = new AbortController();
    axios.get<T>(`${API_BASE}/api/public/blog${path}`, { params: { lng }, signal: ctrl.signal })
      .then((r) => setData(r.data))
      .catch((e) => { if (!axios.isCancel(e)) setData(null); });
    return () => ctrl.abort();
  }, [path, lng]);
  return data;
}

export const formatDate = (iso: string, lng: string) => format(new Date(iso), 'd MMMM yyyy', { locale: dateLocale(lng) });

export function BlogCard({ post, lng }: { post: BlogSummary; lng: string }) {
  const { t } = useTranslation('marketing', { keyPrefix: 'blog' });
  const lp = useLocalePath();
  return (
    <Link
      to={lp(`/blog/${post.slug}`)}
      className="group flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white transition-colors duration-150 ease-out hover:border-gray-300 dark:border-gray-800 dark:bg-gray-900 dark:hover:border-gray-700"
    >
      {post.coverImage && <img src={post.coverImage} alt="" loading="lazy" className="aspect-[16/9] w-full bg-gray-100 object-cover dark:bg-gray-800" />}
      <div className="flex flex-1 flex-col p-6">
        <time dateTime={post.publishedAt} className="text-sm text-gray-500 dark:text-gray-400">{formatDate(post.publishedAt, lng)}</time>
        <h2 className="mt-2 text-lg font-semibold leading-snug text-gray-900 dark:text-gray-50">{post.title}</h2>
        <p className="mt-2 mb-6 text-sm leading-relaxed text-gray-600 dark:text-gray-400">{post.excerpt}</p>
        <span className="mt-auto inline-flex items-center gap-1.5 text-sm font-semibold text-orange-600 dark:text-orange-400">
          {t('read')}
          <ArrowRightIcon className="size-4 transition-transform duration-150 ease-out group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}
