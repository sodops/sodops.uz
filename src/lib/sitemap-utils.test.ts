import { it } from 'node:test';
import assert from 'node:assert/strict';
import { generateSitemapXml } from './sitemap-utils';

it('sitemap leaves out missing fields without blank lines and escapes URLs', () => {
  const xml = generateSitemapXml(
    [{ loc: 'https://sodops.uz/?a=1&b=2' }],
    [{ loc: 'https://sodops.uz/blog/a', lastmod: '' }, { loc: 'https://sodops.uz/blog/b', lastmod: '2026-10-02' }]
  );
  assert.equal(
    xml,
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://sodops.uz/?a=1&amp;b=2</loc>
  </url>
  <url>
    <loc>https://sodops.uz/blog/a</loc>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>https://sodops.uz/blog/b</loc>
    <lastmod>2026-10-02</lastmod>
    <priority>0.7</priority>
  </url>
</urlset>`
  );
});
