import { AdminError, adminRoute } from '../../../../lib/admin-api';

export const prerender = false;

const found = ({ meta }: D1Result) => {
  if (!meta.changes) throw new AdminError(404, 'Bu izoh topilmadi');
  return { data: { ok: true } };
};

/** Shows the comment on the site, or hides it again. */
export const PUT = adminRoute(async ({ db, params, body }) => {
  if (typeof body?.approved !== 'boolean') throw new AdminError(400, 'approved: true yoki false kutilgan edi');
  return found(await db.prepare('UPDATE comments SET approved = ? WHERE id = ?').bind(Number(body.approved), Number(params.id)).run());
});
export const DELETE = adminRoute(async ({ db, params }) =>
  found(await db.prepare('DELETE FROM comments WHERE id = ?').bind(Number(params.id)).run()));
