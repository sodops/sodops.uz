import { AdminError, adminRoute } from '../../../lib/admin-api';
import { createPost, getAllPostSummaries } from '../../../lib/db';
import { validatePostBody } from '../../../lib/post-input';

export const prerender = false;

export const GET = adminRoute(async ({ db }) => ({ data: { posts: await getAllPostSummaries(db) } }));

export const POST = adminRoute(async ({ db, body }) => {
  const problem = validatePostBody(body);
  if (problem) throw new AdminError(400, problem);
  const { title, slug, content, excerpt, cover_image, published, published_at, tags } = body;
  const post = await createPost(db, { title, slug, content, excerpt, cover_image, published, published_at, tags });
  return { status: 201, data: { post }, purge: ['blog', 'home'] };
});
