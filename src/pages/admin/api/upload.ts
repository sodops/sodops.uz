import { env } from 'cloudflare:workers';
import { AdminError, adminRoute, readLimited } from '../../../lib/admin-api';
import { validateImageUpload, MAX_UPLOAD_SIZE } from '../../../lib/upload';

export const prerender = false;

export const POST = adminRoute(async ({ request }) => {
  if (!env.UPLOADS_BUCKET) throw new AdminError(503, 'Rasm ombori hali ulanmagan');
  // Multipart boundaries add a little to the 5 MB image limit.
  const bytes = await readLimited(request, MAX_UPLOAD_SIZE + 64 * 1024);
  const form = await new Response(bytes, { headers: { 'Content-Type': request.headers.get('content-type') ?? '' } }).formData()
    .catch(() => { throw new AdminError(400, 'Rasm fayli yuborilmagan'); });
  const file = form.get('file');
  if (!(file instanceof File)) throw new AdminError(400, 'Rasm fayli yuborilmagan');
  if (file.size === 0 || file.size > MAX_UPLOAD_SIZE) throw new AdminError(413, 'Rasm 5 MB dan oshmasin');

  const buffer = new Uint8Array(await file.arrayBuffer());
  const image = validateImageUpload(buffer, file.type);
  if (!image.valid || !image.mimeType || !image.extension) throw new AdminError(400, 'Bu fayl PNG, JPEG, WebP, AVIF yoki GIF rasm emas');

  const name = file.name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9-_]/g, '-').toLowerCase().slice(0, 80) || 'image';
  const key = `posts/${crypto.randomUUID()}-${name}.${image.extension}`;
  await env.UPLOADS_BUCKET.put(key, buffer, { httpMetadata: { contentType: image.mimeType } });
  return { status: 201, data: { url: `/images/${key}`, key } };
}, { raw: true });
