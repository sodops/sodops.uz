import { OPEN_SOURCE_PROJECTS, projectPath } from '../lib/open-source-projects';
import type { APIRoute } from 'astro';
import { getPublicPosts } from '../lib/public-posts';
import { generateSitemapXml } from '../lib/sitemap-utils';

export const prerender = false;

import { env } from 'cloudflare:workers';

export const GET: APIRoute = async ({ locals }) => {
  const siteIndexing = (
    (env as any)?.SITE_INDEXING ||
    (locals as any)?.runtime?.env?.SITE_INDEXING ||
    import.meta.env.SITE_INDEXING ||
    'off'
  ).toLowerCase();

  // If site indexing is disabled, do not advertise or serve sitemap
  if (siteIndexing !== 'on') {
    return new Response('Not Found', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  }

  const baseUrl = (env?.SITE_URL || 'https://sodops.uz').replace(/\/$/, '');

  const { posts, fromD1 } = await getPublicPosts();
  locals.skipCache = !fromD1;
  const postUrls = posts.map((p) => ({
    // The editor accepts any characters in a slug; encode it the way the canonical link does
    loc: new URL(`/blog/${p.slug}`, baseUrl).href,
    lastmod: (p.updated_at || p.published_at || '').slice(0, 10),
  }));

  const staticPages = [
    { loc: `${baseUrl}/`, priority: '1.0' },
    { loc: `${baseUrl}/blog`, priority: '0.8' },
    { loc: `${baseUrl}/projects`, priority: '0.8' },
    ...OPEN_SOURCE_PROJECTS.map((p) => ({ loc: `${baseUrl}${projectPath(p)}`, priority: '0.7' })),
    { loc: `${baseUrl}/uses`, priority: '0.5' },
    { loc: `${baseUrl}/now`, priority: '0.5' },
  ];

  const sitemapXml = generateSitemapXml(staticPages, postUrls);

  return new Response(sitemapXml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
};
