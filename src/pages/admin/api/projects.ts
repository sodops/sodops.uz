import { adminRoute } from '../../../lib/admin-api';
import { createProject, listProjects, orderProjects } from '../../../lib/project-admin';

export const prerender = false;
const purge = ['home', 'projects'];

export const GET = adminRoute(async ({ db }) => ({ data: { projects: await listProjects(db) } }));

export const POST = adminRoute(async ({ db, body }) => ({ status: 201, data: { project: await createProject(db, body) }, purge }));

/** New order: `{ ids: [...] }` with every project exactly once. */
export const PUT = adminRoute(async ({ db, body }) => {
  await orderProjects(db, body?.ids);
  return { data: { ok: true }, purge };
});
