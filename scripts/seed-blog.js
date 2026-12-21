// Loads the blog articles of content/blog/<slug>.json into the database as published posts.
// A slug already in the database is left alone (admin edits survive) unless --update is given.
// Usage (backend deps installed): MONGODB_URI=mongodb://127.0.0.1:27017/saloneo node scripts/seed-blog.js [--update] [file.json …]
// Without file arguments every content/blog/*.json is loaded.
const fs = require('fs');
const path = require('path');
const BACKEND = path.join(__dirname, '..', 'beauty-flow-backend');
// Real Mongoose model from src (slug/language/length validation), compiled on the fly
require(require.resolve('ts-node', { paths: [BACKEND] })).register({ transpileOnly: true, project: path.join(BACKEND, 'tsconfig.json') });
const mongoose = require(require.resolve('mongoose', { paths: [BACKEND] }));
const { BlogPost } = require(path.join(BACKEND, 'src/models/BlogPost'));

const { MONGODB_URI } = process.env;
if (!MONGODB_URI) { console.error('MONGODB_URI is required'); process.exit(1); }
const update = process.argv.includes('--update');
const DIR = path.join(__dirname, '..', 'content', 'blog');
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const files = args.length ? args.map((f) => path.resolve(f)) : fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).sort().map((f) => path.join(DIR, f));

(async () => {
  await mongoose.connect(MONGODB_URI);
  const counts = { created: 0, updated: 0, skipped: 0, failed: 0 };
  for (const file of files) {
    const name = path.basename(file);
    try {
      const { slug, publishedAt, coverImage, translations } = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (`${slug}.json` !== name) throw new Error(`slug "${slug}" does not match the file name`);
      let post = await BlogPost.findOne({ slug });
      if (post && !update) { counts.skipped++; console.log(`skip    ${slug} (already in the database)`); continue; }
      const created = !post;
      if (!post) post = new BlogPost({ slug });
      post.set({ status: 'published', publishedAt: publishedAt ? new Date(publishedAt) : post.publishedAt, coverImage, translations });
      await post.save();
      counts[created ? 'created' : 'updated']++;
      console.log(`${created ? 'create' : 'update'}  ${slug} [${[...post.translations.keys()].join(', ')}]`);
    } catch (e) {
      counts.failed++;
      console.error(`FAILED  ${name}: ${e.message || e}`);
    }
  }
  console.log('Blog seed done', counts);
  await mongoose.disconnect();
  if (counts.failed) process.exit(1);
})().catch(async (e) => { console.error(e.message || e); await mongoose.disconnect(); process.exit(1); });
