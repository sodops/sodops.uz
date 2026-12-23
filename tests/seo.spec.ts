import { test, expect } from '@playwright/test';

test.describe('SEO: canonical and feed URLs', () => {
  test('both slash variants of a page name one canonical URL', async ({ request }) => {
    for (const path of ['/blog', '/blog/']) {
      const html = await (await request.get(path)).text();
      expect(html, path).toContain('<link rel="canonical" href="https://sodops.uz/blog">');
    }
    expect(await (await request.get('/')).text()).toContain('<link rel="canonical" href="https://sodops.uz/">');
  });

  test('feed links equal the canonical URLs in the sitemap', async ({ request }) => {
    const feed = await (await request.get('/feed.xml')).text();
    const sitemap = await (await request.get('/sitemap.xml')).text();
    const links = [...feed.matchAll(/<item>.*?<link>([^<]+)<\/link>/gs)].map((m) => m[1]);
    expect(links.length).toBeGreaterThan(0);
    expect(feed).toContain('<atom:link href="https://sodops.uz/feed.xml" rel="self" type="application/rss+xml"/>');
    for (const link of links) expect(sitemap).toContain(`<loc>${link}</loc>`);
    for (const [, date] of sitemap.matchAll(/<lastmod>([^<]*)<\/lastmod>/g)) {
      expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  test('every sitemap URL answers 200 without a redirect and is its own canonical', async ({ request }) => {
    const sitemap = await (await request.get('/sitemap.xml')).text();
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs.length).toBeGreaterThan(0);
    for (const loc of locs) {
      const response = await request.get(new URL(loc).pathname, { maxRedirects: 0 });
      expect(response.status(), loc).toBe(200);
      expect(await response.text(), loc).toContain(`<link rel="canonical" href="${loc}">`);
    }
  });

  test('unknown addresses answer 404, not a page with status 200', async ({ request }) => {
    for (const path of ['/no-such-page', '/projects/no-such-project']) {
      expect((await request.get(path)).status(), path).toBe(404);
    }
    // CI has no D1 tables: the post cannot be looked up there, and 503 says so instead of "gone"
    expect([404, 503]).toContain((await request.get('/blog/no-such-post')).status());
  });
});
