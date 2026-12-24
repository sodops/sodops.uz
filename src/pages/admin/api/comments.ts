import { adminRoute } from '../../../lib/admin-api';
import { listComments } from '../../../lib/talk';

export const prerender = false;

export const GET = adminRoute(async ({ db }) => ({ data: { comments: await listComments(db) } }));
