import rss from '@astrojs/rss';
import { strings } from '../lib/strings';
import { getPublicPosts } from '../lib/public-posts';
import type { APIRoute } from 'astro';

export const prerender = false;

import { env } from 'cloudflare:workers';

export const GET: APIRoute = async (context) => {
  const { posts } = await getPublicPosts();
  const items = posts.map((post) => ({
    title: post.title,
    pubDate: new Date(post.published_at || post.created_at),
    description: post.excerpt,
    link: `/blog/${post.slug}`,
    categories: post.tags,
  }));

  return rss({
    title: strings.site.title,
    description: strings.site.description,
    site: (env?.SITE_URL || context.site?.toString() || 'https://sodops.uz').replace(/\/$/, ''),
    // Match the canonical post URLs, which have no trailing slash
    trailingSlash: false,
    items,
    customData: `<language>en-us</language>`,
  });
};
