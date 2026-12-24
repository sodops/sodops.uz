import { adminRoute } from '../../../lib/admin-api';
import { getAllPosts, getAllProjects } from '../../../lib/db';
import { loadSiteCopy } from '../../../lib/site-content';

export const prerender = false;

/** Everything the admin can edit. Uptime records and the history stay in D1 only. */
export const GET = adminRoute(async ({ db }) => {
  const [posts, texts, projects] = await Promise.all([getAllPosts(db), loadSiteCopy(db), getAllProjects(db)]);
  const now = new Date().toISOString();
  return {
    // The HTML is rendered again from the Markdown on import, so the two cannot disagree.
    data: { version: '2.0', site: 'sodops.uz', exported_at: now, posts: posts.map(({ content_html: _, ...post }) => post), texts, projects },
    headers: { 'Content-Disposition': `attachment; filename="sodops-backup-${now.slice(0, 10)}.json"` },
  };
});
