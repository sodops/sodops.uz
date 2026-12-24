import { AdminError, adminRoute } from '../../../../lib/admin-api';
import { deletePost, getPostById, updatePost } from '../../../../lib/db';
import { validatePostBody } from '../../../../lib/post-input';

export const prerender = false;
const missing = () => new AdminError(404, 'Post topilmadi');

export const GET = adminRoute(async ({ db, params }) => {
  const post = await getPostById(db, params.id!);
  if (!post) throw missing();
  return { data: { post } };
});

export const PUT = adminRoute(async ({ db, params, body, actor }) => {
  const problem = validatePostBody(body);
  if (problem) throw new AdminError(400, problem);
  if (typeof body.expected_updated_at !== 'string') throw new AdminError(400, 'expected_updated_at kerak');
  const existing = await getPostById(db, params.id!);
  if (!existing) throw missing();
  const post = await updatePost(db, existing.id, body.expected_updated_at, {
    title: body.title,
    slug: body.slug,
    content: body.content,
    excerpt: body.excerpt,
    // The editor form has no cover field: keep the stored value when it is not sent.
    cover_image: body.cover_image ?? existing.cover_image,
    published: body.published ?? existing.published,
    published_at: body.published_at,
    tags: body.tags,
  }, actor);
  if (!post) throw new AdminError(412, 'Bu post boshqa oynada o‘zgartirilgan');
  return { data: { post }, purge: ['blog', 'home', `post-${existing.slug}`, `post-${post.slug}`] };
});

export const DELETE = adminRoute(async ({ db, params, actor }) => {
  if (!(await deletePost(db, params.id!, actor))) throw missing();
  return { data: { ok: true }, purge: ['blog', 'home'] };
});
