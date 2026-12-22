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
    for (const link of links) expect(sitemap).toContain(`<loc>${link}</loc>`);
    for (const [, date] of sitemap.matchAll(/<lastmod>([^<]*)<\/lastmod>/g)) {
      expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});
