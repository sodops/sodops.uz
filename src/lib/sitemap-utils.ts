/**
 * Pure utilities for generating sitemap.xml and robots.txt.
 * Isolated from virtual modules (astro:content, cloudflare:workers)
 * for testability in Node unit test runners.
 */

export interface SitemapEntry {
  loc: string;
  lastmod?: string;
  priority?: string;
}

const escapeXml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function generateSitemapXml(
  staticPages: SitemapEntry[],
  postUrls: SitemapEntry[]
): string {
  const urls = [...staticPages, ...postUrls.map((post) => ({ ...post, priority: '0.7' }))].map((page) =>
    [
      '  <url>',
      `    <loc>${escapeXml(page.loc)}</loc>`,
      ...(page.lastmod ? [`    <lastmod>${page.lastmod}</lastmod>`] : []),
      ...(page.priority ? [`    <priority>${page.priority}</priority>`] : []),
      '  </url>',
    ].join('\n')
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
  ].join('\n');
}

export function generateRobotsTxt(siteIndexing: string, siteUrl: string): string {
  const isIndexingOn = siteIndexing.toLowerCase() === 'on';
  const cleanUrl = siteUrl.replace(/\/$/, '');

  if (!isIndexingOn) {
    return 'User-agent: *\nDisallow: /\n';
  }

  return `User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/admin/\n\nSitemap: ${cleanUrl}/sitemap.xml\n`;
}
