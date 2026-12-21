import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { DocumentTextIcon, PencilSquareIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import api from '../../services/api';
import { Badge, EmptyState, IconButton, Panel, Segmented } from '../../components/ui';
import { confirmDialog } from '../../components/confirmDialog';
import { useToastStore } from '../../components/Toast';
import { LANGUAGES } from '../../components/AuthLanguageSelector';
import { localePath } from '../../utils/locale';
import { toSlug } from '../directory/api';
import { Markdown } from '../blog/Markdown';
import { formatDate } from '../blog/shared';

type Tr = { title: string; metaTitle: string; metaDescription: string; excerpt: string; body: string };
interface AdminPost {
  _id: string; slug: string; status: 'draft' | 'published'; coverImage?: string; publishedAt?: string;
  translations: Record<string, Partial<Tr>>;
}

const labelClass = 'mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300';
const help = 'mt-1 text-xs text-gray-500 dark:text-gray-400';
const EMPTY: Tr = { title: '', metaTitle: '', metaDescription: '', excerpt: '', body: '' };
const toTr = (tr?: Partial<Tr>) => Object.fromEntries(Object.keys(EMPTY).map((k) => [k, tr?.[k as keyof Tr] ?? ''])) as Tr;
const filled = (tr?: Partial<Tr>) => !!(tr?.title?.trim() && tr?.body?.trim());
const apiError = (e: any, fallback: string) => e?.response?.data?.error || e?.response?.data?.message || fallback;

/** "42/60", amber with a warning past the length Google shows. */
function Counter({ n, max }: { n: number; max: number }) {
  const { t } = useTranslation('admin');
  return (
    <p className={clsx('mt-1 text-xs tabular-nums', n > max ? 'text-amber-700 dark:text-amber-400' : 'text-gray-500 dark:text-gray-400')} aria-live="polite">
      {n}/{max}{n > max && ` · ${t('blog.too_long')}`}
    </p>
  );
}

function Editor({ post, onClose }: { post: AdminPost | null; onClose: (saved: boolean) => void }) {
  const { t } = useTranslation('admin');
  const showToast = useToastStore((s) => s.showToast);
  const [slug, setSlug] = useState(post?.slug || '');
  const [slugTouched, setSlugTouched] = useState(!!post);
  const [status, setStatus] = useState<AdminPost['status']>(post?.status || 'draft');
  const [coverImage, setCoverImage] = useState(post?.coverImage || '');
  const [trs, setTrs] = useState<Record<string, Tr>>(() =>
    Object.fromEntries(LANGUAGES.map(([code]) => [code, toTr(post?.translations[code])])));
  const [tab, setTab] = useState('fr');
  const [saving, setSaving] = useState(false);
  const tr = trs[tab];

  const set = (key: keyof Tr, value: string) => {
    setTrs((all) => ({ ...all, [tab]: { ...all[tab], [key]: value } }));
    if (tab === 'fr' && key === 'title' && !slugTouched) setSlug(toSlug(value));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    // Untouched languages are left out: the post simply has no page in them
    const translations = Object.fromEntries(Object.entries(trs).filter(([, v]) => Object.values(v).some((s) => s.trim())));
    const payload = { slug, status, coverImage: coverImage.trim(), translations };
    try {
      await (post ? api.put(`/admin/blog/${post._id}`, payload) : api.post('/admin/blog', payload));
      showToast(t('blog.saved'), 'success');
      onClose(true);
    } catch (err) {
      showToast(apiError(err, t('blog.save_error')), 'error');
      setSaving(false);
    }
  };

  const field = (key: keyof Tr, max?: number, warn?: number) => (
    <div>
      <label htmlFor={`blog-${key}`} className={labelClass}>{t(`blog.fields.${key}`)}</label>
      <input id={`blog-${key}`} type="text" dir="auto" value={tr[key]} maxLength={max} onChange={(e) => set(key, e.target.value)} className="field" />
      {warn && <Counter n={tr[key].length} max={warn} />}
    </div>
  );

  return (
    <form onSubmit={save}>
      <Panel
        title={post ? t('blog.edit_title') : t('blog.new')}
        actions={<>
          <button type="button" className="btn-secondary" onClick={() => onClose(false)} disabled={saving}>{t('edit_modal.cancel')}</button>
          <button type="submit" className="btn-primary" disabled={saving || !slug || !filled(trs.fr)}>{saving ? t('edit_modal.saving') : t('edit_modal.save')}</button>
        </>}
      >
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="blog-slug" className={labelClass}>{t('blog.slug')}</label>
              <input id="blog-slug" type="text" dir="ltr" value={slug} required pattern="[a-z0-9]+(-[a-z0-9]+)*" className="field font-mono"
                onChange={(e) => { setSlugTouched(true); setSlug(e.target.value); }} />
              <p className={help}>{t('blog.slug_help')}</p>
            </div>
            <div>
              <label htmlFor="blog-status" className={labelClass}>{t('blog.status')}</label>
              <select id="blog-status" value={status} onChange={(e) => setStatus(e.target.value as AdminPost['status'])} className="field">
                <option value="draft">{t('blog.status_draft')}</option>
                <option value="published">{t('blog.status_published')}</option>
              </select>
            </div>
            <div>
              <label htmlFor="blog-cover" className={labelClass}>{t('blog.cover')}</label>
              <input id="blog-cover" type="url" dir="ltr" value={coverImage} onChange={(e) => setCoverImage(e.target.value)} className="field" placeholder="https://" />
            </div>
          </div>

          <div>
            <Segmented
              value={tab}
              onChange={setTab}
              options={LANGUAGES.map(([code, name]) => ({
                value: code,
                label: <>{name}{!filled(trs[code]) && <Badge tone={code === 'fr' ? 'red' : 'amber'}>{code === 'fr' ? t('blog.required') : t('blog.missing')}</Badge>}</>,
              }))}
            />
            <p className={help}>{t('blog.fr_required')}</p>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {field('title', 200)}
            <div className="hidden lg:block" />
            <div>
              {field('metaTitle', 70, 60)}
              {!tr.metaTitle && <p className={help}>{t('blog.meta_fallback')}</p>}
            </div>
            <div>
              {field('metaDescription', 170, 160)}
              {!tr.metaDescription && <p className={help}>{t('blog.meta_fallback')}</p>}
            </div>
          </div>
          <div>
            <label htmlFor="blog-excerpt" className={labelClass}>{t('blog.fields.excerpt')}</label>
            <textarea id="blog-excerpt" dir="auto" rows={2} value={tr.excerpt} onChange={(e) => set('excerpt', e.target.value)} className="field" />
          </div>

          <div className="rounded-xl border border-gray-100 p-4 dark:border-gray-800">
            <p className="text-[0.8125rem] font-medium text-gray-500 dark:text-gray-400">{t('blog.google_preview')}</p>
            <div dir={tab === 'ar' ? 'rtl' : 'ltr'} className="mt-2 max-w-xl">
              <p dir="ltr" className="truncate text-sm text-gray-600 dark:text-gray-400">{window.location.host}{localePath(`/blog/${slug}`, tab)}</p>
              <p className="truncate text-lg text-[#1a0dab] dark:text-blue-300">{tr.metaTitle || tr.title || '—'}</p>
              <p className="line-clamp-2 text-sm text-gray-600 dark:text-gray-400">{tr.metaDescription || tr.excerpt || '—'}</p>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <label htmlFor="blog-body" className={labelClass}>{t('blog.fields.body')}</label>
              <textarea id="blog-body" dir="auto" rows={20} value={tr.body} onChange={(e) => set('body', e.target.value)} className="field font-mono text-sm" />
              <p className={help}>{t('blog.body_help')}</p>
            </div>
            <div>
              <p className={labelClass}>{t('blog.preview')}</p>
              <div dir={tab === 'ar' ? 'rtl' : 'ltr'} className="max-h-[34rem] overflow-y-auto rounded-xl border border-gray-100 px-5 pb-5 pt-1 dark:border-gray-800">
                <Markdown text={tr.body} />
              </div>
            </div>
          </div>
        </div>
      </Panel>
    </form>
  );
}

/** Admin → Blog: posts list, create / edit / delete. */
const AdminBlog: React.FC = () => {
  const { t, i18n } = useTranslation('admin');
  const showToast = useToastStore((s) => s.showToast);
  const [posts, setPosts] = useState<AdminPost[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [editing, setEditing] = useState<AdminPost | 'new' | null>(null);

  const load = useCallback(() => {
    api.get<AdminPost[]>('/admin/blog').then(({ data }) => setPosts(data)).catch(() => setLoadError(true));
  }, []);
  useEffect(load, [load]);

  const remove = async (p: AdminPost) => {
    const ok = await confirmDialog({
      title: t('blog.delete_title'),
      message: t('blog.delete_confirm', { title: p.translations.fr?.title || p.slug }),
      confirmLabel: t('blog.delete'),
      cancelLabel: t('edit_modal.cancel'),
    });
    if (!ok) return;
    try {
      await api.delete(`/admin/blog/${p._id}`);
      showToast(t('blog.deleted'), 'success');
      load();
    } catch (err) {
      showToast(apiError(err, t('blog.delete_error')), 'error');
    }
  };

  if (editing) return <Editor post={editing === 'new' ? null : editing} onClose={(saved) => { setEditing(null); if (saved) load(); }} />;
  if (loadError) return <Panel><p className="text-sm text-red-600 dark:text-red-400">{t('blog.load_error')}</p></Panel>;

  return (
    <Panel
      flush
      title={t('blog.title')}
      description={t('blog.description')}
      actions={<button type="button" className="btn-primary" onClick={() => setEditing('new')}><PlusIcon className="size-4" />{t('blog.new')}</button>}
    >
      {!posts ? (
        <div className="flex justify-center py-14"><span className="size-6 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" /></div>
      ) : posts.length === 0 ? (
        <EmptyState icon={DocumentTextIcon} title={t('blog.empty')} body={t('blog.empty_body')} />
      ) : (
        <ul className="divide-y divide-gray-100 border-t border-gray-100 dark:divide-gray-800 dark:border-gray-800">
          {posts.map((p) => (
            <li key={p._id} className="flex flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center sm:gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate font-medium text-gray-900 dark:text-gray-50">{p.translations.fr?.title || p.slug}</p>
                  <Badge tone={p.status === 'published' ? 'green' : 'neutral'}>{t(`blog.status_${p.status}`)}</Badge>
                </div>
                <p className="truncate text-sm text-gray-500 dark:text-gray-400">
                  {[
                    `/blog/${p.slug}`,
                    p.publishedAt ? formatDate(p.publishedAt, i18n.language) : t('blog.not_published'),
                    LANGUAGES.filter(([code]) => filled(p.translations[code])).map(([code]) => code.toUpperCase()).join(' '),
                  ].join(' · ')}
                </p>
              </div>
              <div className="flex items-center gap-1 self-end sm:self-auto">
                <IconButton label={t('actions.edit')} onClick={() => setEditing(p)}><PencilSquareIcon className="size-5" /></IconButton>
                <IconButton label={t('blog.delete')} tone="danger" onClick={() => remove(p)}><TrashIcon className="size-5" /></IconButton>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
};

export default AdminBlog;
