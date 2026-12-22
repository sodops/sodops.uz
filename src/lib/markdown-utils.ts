/**
 * Lightweight, zero-dependency Markdown text utilities.
 * Kept strictly isolated from the unified/rehype/highlight.js pipeline
 * so reader-facing public pages never bundle heavy compiler dependencies.
 */

/**
 * Estimates reading time in minutes (assuming 200 words per minute).
 */
export function calculateReadingTimeMinutes(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

/**
 * Reads the h2 and h3 headings from post HTML written by renderAndSanitizeMarkdown,
 * so each contents link uses the id that the heading really has.
 */
export function extractHeadings(
  html: string
): Array<{ depth: number; text: string; slug: string }> {
  const text = (s: string) =>
    s
      .replace(/<[^>]*>/g, '')
      .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)));
  return [...html.matchAll(/<h([23]) id="([^"]+)">([\s\S]*?)<\/h\1>/g)].map((m) => ({
    depth: Number(m[1]),
    text: text(m[3]),
    slug: text(m[2]),
  }));
}
