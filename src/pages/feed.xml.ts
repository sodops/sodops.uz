import rss from '@astrojs/rss';
import { strings } from '../lib/strings';
import { getPublicPosts } from '../lib/public-posts';
import type { APIRoute } from 'astro';

export const prerender = false;

import { env } from 'cloudflare:workers';

export const GET: APIRoute = async (context) => {
  const { posts, fromD1 } = await getPublicPosts();
  context.locals.skipCache = !fromD1;
  const items = posts.map((post) => ({
    title: post.title,
    pubDate: new Date(post.published_at || post.created_at),
    description: post.excerpt,
    link: `/blog/${post.slug}`,
    categories: post.tags,
  }));

  const site = (env?.SITE_URL || context.site?.toString() || 'https://sodops.uz').replace(/\/$/, '');

  return rss({
    title: strings.site.feedTitle,
    description: strings.site.description,
    site,
    // Match the canonical post URLs, which have no trailing slash
    trailingSlash: false,
    items,
    xmlns: { atom: 'http://www.w3.org/2005/Atom' },
    customData: `<language>en-us</language><atom:link href="${site}/feed.xml" rel="self" type="application/rss+xml"/>`,
  });
};
