import type { APIRoute } from 'astro';
import { resolveAdminAuth } from '../../../../lib/admin-request-auth';
import { getPostById, savePost, deletePost } from '../../../../lib/db';
import { isSlugConflict, validatePostBody } from '../../../../lib/post-input';

import { env } from 'cloudflare:workers';

export const prerender = false;

export const GET: APIRoute = async ({ params, request, locals }) => {
  const auth = await resolveAdminAuth(request, locals);

  if (!auth.authenticated) {
    console.warn(`[Admin API Guard] ${auth.statusCode || 401}: ${auth.error}`);
    return new Response(JSON.stringify({ error: auth.statusCode === 403 ? 'Forbidden' : 'Unauthorized' }), {
      status: auth.statusCode || 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const { id } = params;
  if (!id) {
    return new Response(JSON.stringify({ error: 'Post ID is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const post = await getPostById(env.DB, id);
  if (!post) {
    return new Response(JSON.stringify({ error: 'Post not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ post }), {
    headers: { 'Content-Type': 'application/json' },
  });
};

export const PUT: APIRoute = async ({ params, request, locals }) => {
  const auth = await resolveAdminAuth(request, locals);

  if (!auth.authenticated) {
    console.warn(`[Admin API Guard] ${auth.statusCode || 401}: ${auth.error}`);
    return new Response(JSON.stringify({ error: auth.statusCode === 403 ? 'Forbidden' : 'Unauthorized' }), {
      status: auth.statusCode || 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const { id } = params;
  if (!id) {
    return new Response(JSON.stringify({ error: 'Post ID is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (!env.DB) {
    return new Response(JSON.stringify({ error: 'DB unavailable' }), {
      status: 500,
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

    const existing = await getPostById(env.DB, id);
    if (!existing) return Response.json({ error: 'Post not found' }, { status: 404 });
    // shortcut: check-then-write, so two saves in the same instant can still race; move into the UPDATE if there is ever more than one editor.
    if (body.expected_updated_at && body.expected_updated_at !== existing.updated_at) {
      return Response.json(
        { error: 'This post was changed in another tab. Copy your text, reload, and apply it again.' },
        { status: 409 }
      );
    }

    const saved = await savePost(env.DB, {
      id,
      title: body.title,
      slug: body.slug,
      content,
      excerpt: body.excerpt,
      // The editor form has no cover field: keep the stored value when it is not sent.
      cover_image: body.cover_image ?? existing.cover_image,
      published: body.published ?? existing.published,
      published_at: body.published_at,
      tags: body.tags,
    });

    // Invalidate edge cache tags immediately for instant publishing
    try {
      const { cache } = await import('cloudflare:workers');
      if (cache && typeof cache.purge === 'function') {
        await cache.purge({ tags: ['blog', 'home', `post-${saved.slug}`] });
      }
    } catch {
      // Ignore if cache API not available
    }

    return new Response(JSON.stringify({ post: saved }), {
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

export const DELETE: APIRoute = async ({ params, request, locals }) => {
  const auth = await resolveAdminAuth(request, locals);

  if (!auth.authenticated) {
    console.warn(`[Admin API Guard] ${auth.statusCode || 401}: ${auth.error}`);
    return new Response(JSON.stringify({ error: auth.statusCode === 403 ? 'Forbidden' : 'Unauthorized' }), {
      status: auth.statusCode || 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const { id } = params;
  if (!id) {
    return new Response(JSON.stringify({ error: 'Post ID is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (!env.DB) {
    return new Response(JSON.stringify({ error: 'DB unavailable' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const deleted = await deletePost(env.DB, id);

  // Invalidate cache
  try {
    const { cache } = await import('cloudflare:workers');
    if (cache && typeof cache.purge === 'function') {
      await cache.purge({ tags: ['blog', 'home'] });
    }
  } catch {
    // Ignore if cache API not available
  }

  return new Response(JSON.stringify({ success: deleted }), {
    headers: { 'Content-Type': 'application/json' },
  });
};
