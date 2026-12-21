import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { BlogPost, BlogTranslation } from '../models/BlogPost';
import { LANGS, Lang, isLang } from '../utils/langs';
import { logger } from '../utils/logger';

/** A post as `.lean()` returns it: translations is a plain object. */
export interface BlogDoc {
  slug: string;
  status?: string;
  coverImage?: string;
  publishedAt?: Date;
  updatedAt?: Date;
  translations?: Partial<Record<string, BlogTranslation>>;
}
export type PublicPost = NonNullable<ReturnType<typeof publicPost>>;

export const blogLangs = (p: BlogDoc): Lang[] => LANGS.filter((l) => p.translations?.[l]?.title);

/** The post in one language, or null when it has no such translation. */
export function publicPost(p: BlogDoc, lng: string) {
  const t = isLang(lng) ? p.translations?.[lng] : undefined;
  if (!t?.title) return null;
  return {
    slug: p.slug, coverImage: p.coverImage, publishedAt: p.publishedAt, updatedAt: p.updatedAt, langs: blogLangs(p),
    title: t.title, metaTitle: t.metaTitle, metaDescription: t.metaDescription, excerpt: t.excerpt, body: t.body,
  };
}

export const findPublished = (slug: string) => BlogPost.findOne({ slug, status: 'published' }).lean<BlogDoc>();

/** Published posts having `lng`, newest first. */
export async function publishedList(lng: string) {
  if (!isLang(lng)) return [];
  const posts = await BlogPost.find({ status: 'published', [`translations.${lng}.title`]: { $exists: true } })
    .sort({ publishedAt: -1 }).lean<BlogDoc[]>();
  return posts.map((p) => {
    const t = p.translations![lng]!;
    return { slug: p.slug, title: t.title, excerpt: t.excerpt, coverImage: p.coverImage, publishedAt: p.publishedAt, langs: blogLangs(p) };
  });
}

const lngOf = (req: Request) => String(req.query.lng || 'fr');

// ---- public ----
export const listPublic = async (req: Request, res: Response): Promise<void> => {
  try {
    res.json(await publishedList(lngOf(req)));
  } catch (error) {
    logger.error('Blog list error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const getPublic = async (req: Request, res: Response): Promise<void> => {
  try {
    const doc = await findPublished(String(req.params.slug));
    const post = doc && publicPost(doc, lngOf(req));
    if (!post) { res.status(404).json({ error: 'Post not found' }); return; }
    res.json(post);
  } catch (error) {
    logger.error('Blog post error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

// ---- admin ----
const editable = (b: any) => {
  const out: Record<string, unknown> = {};
  for (const k of ['slug', 'status', 'coverImage', 'translations'] as const) if (b?.[k] !== undefined) out[k] = b[k];
  if (out.coverImage === '') out.coverImage = undefined;
  return out;
};

async function save(res: Response, doc: InstanceType<typeof BlogPost>, status: number) {
  try {
    await doc.save();
    res.status(status).json(doc); // toJSON flattens the translations Map
  } catch (error: any) {
    if (error instanceof mongoose.Error.ValidationError) {
      res.status(400).json({ error: Object.values(error.errors).map((e) => e.message).join('; ') });
    } else if (error?.code === 11000) {
      res.status(409).json({ error: 'A post with this slug already exists' });
    } else {
      logger.error('Blog save error:', error);
      res.status(500).json({ error: 'Server error' });
    }
  }
}

export const adminList = async (_req: Request, res: Response): Promise<void> => {
  try {
    res.json(await BlogPost.find().sort({ updatedAt: -1 }).lean());
  } catch (error) {
    logger.error('Blog admin list error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const create = (req: Request, res: Response) => save(res, new BlogPost(editable(req.body)), 201);

export const update = async (req: Request, res: Response): Promise<void> => {
  try {
    const doc = mongoose.isValidObjectId(req.params.id) && await BlogPost.findById(req.params.id);
    if (!doc) { res.status(404).json({ error: 'Post not found' }); return; }
    doc.set(editable(req.body));
    await save(res, doc, 200);
  } catch (error) {
    logger.error('Blog update error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const remove = async (req: Request, res: Response): Promise<void> => {
  try {
    const doc = mongoose.isValidObjectId(req.params.id) && await BlogPost.findByIdAndDelete(req.params.id);
    if (!doc) { res.status(404).json({ error: 'Post not found' }); return; }
    res.json({ success: true });
  } catch (error) {
    logger.error('Blog delete error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};
