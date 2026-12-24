import { adminRoute } from '../../../../lib/admin-api';
import { deleteProject, updateProject } from '../../../../lib/project-admin';

export const prerender = false;
const purge = ['home', 'projects'];

/** Takes any subset of the fields; the merged project is validated as a whole. */
export const PUT = adminRoute(async ({ db, params, body, actor }) => ({
  data: { project: await updateProject(db, params.id!, body, actor) }, purge,
}));

export const DELETE = adminRoute(async ({ db, params, actor }) => {
  await deleteProject(db, params.id!, actor);
  return { data: { ok: true }, purge };
});
