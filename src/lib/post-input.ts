/** True for an empty date or one that public pages can parse (an invalid Date breaks /blog and the feed). */
export function isValidPublishedAt(value: unknown): boolean {
  return value == null || value === '' ||
    (typeof value === 'string' && value.length <= 100 && Number.isFinite(Date.parse(value)));
}

/** Validates the editor payload with the same limits as the backup import, so every saved post can be restored. */
export function validatePostBody(body: any): string | null {
  const content = body?.content ?? body?.content_markdown;
  if (!body?.title || !content || !body.slug) return 'Title, content, and slug are required';
  if (typeof body.title !== 'string' || !body.title.trim() || body.title.length > 200) {
    return 'Title must be text of 1 to 200 characters';
  }
  if (typeof content !== 'string' || !content.trim()) return 'Content must be non-empty text';
  if (typeof body.slug !== 'string' || !/[a-z0-9]/i.test(body.slug) || body.slug.length > 200) {
    return 'Slug must contain Latin letters or digits (at most 200 characters)';
  }
  const optionalText = (value: unknown, max: number) =>
    value == null || (typeof value === 'string' && value.length <= max);
  if (!optionalText(body.excerpt, 4000)) return 'Excerpt is too long';
  if (!optionalText(body.cover_image, 2000)) return 'Invalid cover image';
  if (!isValidPublishedAt(body.published_at)) return 'Invalid publish date';
  if (body.tags != null && !(Array.isArray(body.tags) && body.tags.length <= 20 &&
      body.tags.every((tag: unknown) => typeof tag === 'string' && tag.length <= 100))) {
    return 'Use at most 20 tags of up to 100 characters';
  }
  return null;
}

export function isSlugConflict(error: unknown): boolean {
  return /UNIQUE constraint failed: posts\.slug/i.test(String(error));
}
