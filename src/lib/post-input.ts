/** True for an empty date or one that public pages can parse (an invalid Date breaks /blog and the feed). */
export function isValidPublishedAt(value: unknown): boolean {
  return value == null || value === '' ||
    (typeof value === 'string' && value.length <= 100 && Number.isFinite(Date.parse(value)));
}

const MAX_CONTENT_BYTES = 64 * 1024; // about 12,000 words

/** Validates the editor payload from the editor and from a backup alike, so every saved post can be restored. */
export function validatePostBody(body: any): string | null {
  const content = body?.content;
  if (!body?.title || !content || !body.slug) return 'Sarlavha, matn va manzil (slug) kerak';
  if (typeof body.title !== 'string' || !body.title.trim() || body.title.length > 200) {
    return 'Sarlavha 1 dan 200 belgigacha bo‘lsin';
  }
  if (typeof content !== 'string' || !content.trim()) return 'Matn bo‘sh bo‘lmasin';
  if (new TextEncoder().encode(content).length > MAX_CONTENT_BYTES) return 'Matn 64 KB dan oshmasin';
  if (typeof body.slug !== 'string' || !/[a-z0-9]/i.test(body.slug) || body.slug.length > 200) {
    return 'Manzil (slug) lotin harflari yoki raqamlardan iborat bo‘lsin, 200 belgigacha';
  }
  const optionalText = (value: unknown, max: number) =>
    value == null || (typeof value === 'string' && value.length <= max);
  if (!optionalText(body.excerpt, 4000)) return 'Qisqa tavsif juda uzun';
  if (!optionalText(body.cover_image, 2000)) return 'Muqova rasmi manzili noto‘g‘ri';
  // There is no scheduler: a post with a future date would go live at once.
  if (!isValidPublishedAt(body.published_at) || Date.parse(body.published_at) > Date.now() + 24 * 3600 * 1000) return 'Nashr sanasi noto‘g‘ri yoki kelajakda';
  if (body.tags != null && !(Array.isArray(body.tags) && body.tags.length <= 20 &&
      body.tags.every((tag: unknown) => typeof tag === 'string' && tag.length <= 100))) {
    return 'Ko‘pi bilan 20 ta teg, har biri 100 belgigacha';
  }
  return null;
}

export function isSlugConflict(error: unknown): boolean {
  return /UNIQUE constraint failed: posts\.slug/i.test(String(error));
}
