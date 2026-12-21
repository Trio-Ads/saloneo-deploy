import mongoose, { Schema, Document } from 'mongoose';
import { isLang } from '../utils/langs';

export interface BlogTranslation {
  title: string;
  metaTitle?: string;
  metaDescription?: string;
  excerpt?: string;
  /** Markdown subset, see renderMarkdown in services/seo.ts. */
  body: string;
}

export interface IBlogPost extends Document {
  slug: string;
  status: 'draft' | 'published';
  publishedAt?: Date;
  coverImage?: string;
  translations: Map<string, BlogTranslation>;
  createdAt: Date;
  updatedAt: Date;
}

const TranslationSchema = new Schema<BlogTranslation>({
  title: { type: String, required: true, trim: true, maxlength: 200 },
  metaTitle: { type: String, trim: true, maxlength: 70 },
  metaDescription: { type: String, trim: true, maxlength: 170 },
  excerpt: { type: String, trim: true, maxlength: 500 },
  body: { type: String, required: true },
}, { _id: false });

const BlogPostSchema = new Schema<IBlogPost>({
  slug: { type: String, required: true, unique: true, trim: true, maxlength: 120, match: [/^[a-z0-9]+(-[a-z0-9]+)*$/, 'slug must be kebab-case (a-z, 0-9, -)'] },
  status: { type: String, enum: ['draft', 'published'], default: 'draft' },
  publishedAt: { type: Date },
  coverImage: { type: String, trim: true, match: [/^(https?:\/\/|\/)\S+$/, 'coverImage must be an http(s) or /relative URL'] },
  translations: { type: Map, of: TranslationSchema, default: {} },
}, { timestamps: true });

BlogPostSchema.index({ status: 1, publishedAt: -1 });

BlogPostSchema.pre('validate', function (next) {
  // A language left blank in the editor is no translation at all
  for (const [l, t] of this.translations) if (!t?.title?.trim() && !t?.body?.trim()) this.translations.delete(l);
  const bad = [...this.translations.keys()].find((l) => !isLang(l));
  if (bad) this.invalidate('translations', `unknown language "${bad}"`);
  if (!this.translations.has('fr')) this.invalidate('translations.fr', 'the French translation (title and body) is required');
  if (this.status === 'published' && !this.publishedAt) this.publishedAt = new Date();
  next();
});

export const BlogPost = mongoose.model<IBlogPost>('BlogPost', BlogPostSchema);
