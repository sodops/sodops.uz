import { adminRoute } from '../../../lib/admin-api';
import { listRevisions, type ItemKind } from '../../../lib/revisions';

export const prerender = false;

/** The last 50 changes; `?kind=post&id=...` narrows them to one item. */
export const GET = adminRoute(async ({ db, url }) => ({
  data: {
    revisions: await listRevisions(db, (url.searchParams.get('kind') ?? undefined) as ItemKind | undefined, url.searchParams.get('id') ?? undefined),
  },
}));
