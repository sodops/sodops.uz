import type { APIRoute } from 'astro';
import { resolveAdminAuth } from '../../../lib/admin-request-auth';
import { getAllPosts, savePost } from '../../../lib/db';
import { isSlugConflict, validatePostBody } from '../../../lib/post-input';

import { env } from 'cloudflare:workers';

export const prerender = false;

export const GET: APIRoute = async ({ request, locals }) => {
  const auth = await resolveAdminAuth(request, locals);

  if (!auth.authenticated) {
    console.warn(`[Admin API Guard] ${auth.statusCode || 401}: ${auth.error}`);
    return new Response(JSON.stringify({ error: auth.statusCode === 403 ? 'Forbidden' : 'Unauthorized' }), {
      status: auth.statusCode || 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const posts = await getAllPosts(env.DB);
  return new Response(JSON.stringify({ posts }), {
    headers: { 'Content-Type': 'application/json' },
  });
};

export const POST: APIRoute = async ({ request, locals }) => {
  const auth = await resolveAdminAuth(request, locals);

  if (!auth.authenticated) {
    console.warn(`[Admin API Guard] ${auth.statusCode || 401}: ${auth.error}`);
    return new Response(JSON.stringify({ error: auth.statusCode === 403 ? 'Forbidden' : 'Unauthorized' }), {
      status: auth.statusCode || 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const body: any = await request.json();
    const problem = validatePostBody(body);
    if (problem) return Response.json({ error: problem }, { status: 400 });
    const content = body.content ?? body.content_markdown;

    const MAX_CONTENT_BYTES = 64 * 1024; // 64 KB limit (~12,000 words)
    const contentBytes = new TextEncoder().encode(content).length;
    if (contentBytes > MAX_CONTENT_BYTES) {
      return new Response(
        JSON.stringify({
          error: `Post content exceeds the 64 KB limit (${Math.round(contentBytes / 1024)} KB submitted). Please shorten the content or split into multiple posts.`,
        }),
        { status: 413, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (!env.DB) {
      return new Response(
        JSON.stringify({ error: 'D1 database binding (DB) is not available' }),
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const saved = await savePost(env.DB, {
      title: body.title,
      slug: body.slug,
      content,
      excerpt: body.excerpt,
      cover_image: body.cover_image,
      published: body.published,
      published_at: body.published_at,
      tags: body.tags,
    });

    // Invalidate edge cache tags immediately for instant publishing
    try {
      // Invalidate tags via Cloudflare Worker cache API
      const { cache } = await import('cloudflare:workers');
      if (cache && typeof cache.purge === 'function') {
        await cache.purge({ tags: ['blog', 'home'] });
      }
    } catch {
      // Ignore if cache API not available in local test environment
    }

    return new Response(JSON.stringify({ post: saved }), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    if (isSlugConflict(err)) {
      return Response.json({ error: 'Another post already uses this slug' }, { status: 409 });
    }
    return new Response(JSON.stringify({ error: err?.message || 'Server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
