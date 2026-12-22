import { getCollection } from 'astro:content';
import { env } from 'cloudflare:workers';
import { getPublishedPosts, readOrFallback } from './db';

/** Published posts, newest first. `fromD1` is false when they are the bundled Markdown copies. */
export async function getPublicPosts() {
  let fromD1 = true;
  const posts = await readOrFallback(env?.DB, getPublishedPosts, async () => {
    fromD1 = false;
    const bundled = await getCollection('posts', ({ data }) => !data.draft);
    return bundled
      .map(({ data }) => {
        const date = data.published_at.toISOString();
        return { ...data, id: data.slug, cover_image: data.cover_image ?? '', published: 1, published_at: date, created_at: date, updated_at: date };
      })
      .sort((a, b) => b.published_at.localeCompare(a.published_at));
  });
  return { posts, fromD1 };
}
