// @ts-check
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import preact from '@astrojs/preact';
import tailwindcss from '@tailwindcss/vite';
import { cacheCloudflare } from '@astrojs/cloudflare/cache';

import fs from 'node:fs';
import { checkPublicSafetyGuards } from './src/lib/safety.ts';

function assertNoPlaceholders() {
  // Check both process.env and wrangler.jsonc for SITE_INDEXING
  const isIndexingOn =
    (process.env.SITE_INDEXING || '').toLowerCase() === 'on' ||
    /"SITE_INDEXING"\s*:\s*"on"/i.test(fs.readFileSync('wrangler.jsonc', 'utf-8'));

  const { passed, violations } = checkPublicSafetyGuards(process.cwd(), isIndexingOn ? 'on' : 'off');
  if (passed) return;
  const details = violations.map((v) => `  - ${v.file}:${v.line} -> ${v.text}`).join('\n');
  throw new Error(
    `\n\n[FATAL SAFETY GUARD] Production build aborted!\n` +
      `SITE_INDEXING is 'on', but ${violations.length} unresolved TODO(sodiq) placeholder(s) were found:\n${details}\n`
  );
}

export default defineConfig({
  site: 'https://sodops.uz',
  output: 'server',
  adapter: cloudflare(),
  integrations: [
    preact(),
    {
      name: 'site-indexing-safety',
      hooks: {
        'astro:config:setup': () => {
          assertNoPlaceholders();
        },
      },
    },
  ],
  vite: {
    plugins: [tailwindcss()],
    build: {
      assetsInlineLimit: 0,
    },
  },
  markdown: {
    shikiConfig: {
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
    },
  },

  // Astro route cache: Cloudflare CDN-level caching with tag-based invalidation.
  // The cacheCloudflare() provider sets `Cloudflare-CDN-Cache-Control` and
  // `Cache-Tag` headers — no manual Cache.delete() purge needed.
  // Phase 3 admin routes can call Astro.cache.invalidate({ tags: ['blog'] })
  // to bust the CDN cache immediately on post save.
  cache: {
    provider: cacheCloudflare(),
  },

  // Per-route cache rules applied at config level.
  // Astro.cache.set() inside pages can override or extend these.
  routeRules: {
    // Home page: edge-cached 60s, stale-while-revalidate 5 min
    '/': { maxAge: 60, swr: 300, tags: ['home', 'blog', 'projects'] },
    // Blog list: same policy, tagged for group invalidation
    '/blog': { maxAge: 60, swr: 300, tags: ['blog'] },
    // Individual blog posts: cache longer, post-specific tag + group tag
    '/blog/[slug]': { maxAge: 300, swr: 600, tags: ['blog'] },
    // Projects & Status: edge-cached 60s, tagged for cron invalidation
    '/projects': { maxAge: 60, swr: 300, tags: ['projects'] },
    // RSS feed: cache 5 min, tagged with blog
    '/feed.xml': { maxAge: 300, swr: 600, tags: ['blog'] },
    // Dynamic sitemap: cache 1 hour, tagged with blog
    '/sitemap.xml': { maxAge: 3600, swr: 86400, tags: ['blog'] },
  },
});
