import { AdminError, adminRoute } from '../../../lib/admin-api';
import { SITE_COPY, isSiteCopyKey, loadSiteCopy, setSiteCopy, validateSiteCopyInput } from '../../../lib/site-content';

export const prerender = false;
const purge = ['home', 'blog', 'pages', 'projects'];

export const GET = adminRoute(async ({ db }) => ({ data: { defaults: SITE_COPY, overrides: await loadSiteCopy(db) } }));

export const PUT = adminRoute(async ({ db, body, actor }) => {
  const problem = validateSiteCopyInput(body?.key, body?.value);
  if (problem) throw new AdminError(400, problem);
  const key = body.key as keyof typeof SITE_COPY;
  // shortcut: check-then-write, so two saves in the same instant can still race; the history keeps both.
  const current = (await loadSiteCopy(db))[key] ?? SITE_COPY[key];
  if (body.expected !== undefined && body.expected !== current) throw new AdminError(412, 'Bu matn boshqa oynada o‘zgartirilgan');
  await setSiteCopy(db, key, body.value, actor);
  return { data: { key, value: body.value }, purge };
});

/** Back to the text in the code. */
export const DELETE = adminRoute(async ({ db, body, actor }) => {
  if (!isSiteCopyKey(body?.key)) throw new AdminError(400, 'Bu matnni o‘zgartirib bo‘lmaydi');
  await setSiteCopy(db, body.key, null, actor);
  return { data: { key: body.key, value: SITE_COPY[body.key as keyof typeof SITE_COPY] }, purge };
});
