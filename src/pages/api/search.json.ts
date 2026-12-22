import type { APIRoute } from 'astro';
import { getPublicPosts } from '../../lib/public-posts';
import { buildSearchIndex } from '../../lib/search';

export const prerender = false;

export const GET: APIRoute = async () => {
  const { posts, fromD1 } = await getPublicPosts();
  const items = buildSearchIndex(posts);

  if (!fromD1) {
    // Stay searchable, but do not cache an index built from the bundled copies.
    return new Response(JSON.stringify(items), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }

  return new Response(JSON.stringify(items), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=60, s-maxage=60, stale-while-revalidate=300',
      'Cloudflare-CDN-Cache-Control': 'max-age=60',
      'Cache-Tag': 'blog,search',
    },
  });
};
