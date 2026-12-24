import { AdminError, adminRoute } from '../../../../lib/admin-api';
import { createPost, getPostById, updatePost } from '../../../../lib/db';
import { createProject, projectFields, updateProject } from '../../../../lib/project-admin';
import { getRevision } from '../../../../lib/revisions';
import { isSiteCopyKey, setSiteCopy } from '../../../../lib/site-content';

export const prerender = false;

/** Restores one stored state. The state it replaces goes to the history, so a restore can be undone too. */
export const POST = adminRoute(async ({ db, params, actor }) => {
  const revision = await getRevision(db, Number(params.id));
  if (!revision) throw new AdminError(404, 'Bu variant topilmadi');
  const { kind, item_id: id, state } = revision;

  if (kind === 'text') {
    if (!isSiteCopyKey(id)) throw new AdminError(410, 'Bu matn saytda endi ishlatilmaydi');
    await setSiteCopy(db, id, state.value, actor, 'restore');
  } else if (kind === 'project') {
    const exists = await db.prepare('SELECT 1 FROM projects WHERE id = ?').bind(id).first();
    if (exists) await updateProject(db, id, projectFields(state), actor, 'restore');
    else await createProject(db, projectFields(state), { id, state });
  } else {
    const live = await getPostById(db, id);
    if (!live) {
      await createPost(db, { ...state, id } as Parameters<typeof createPost>[1]);
    } else {
      // An older text must not silently move or unpublish a live post: address and publication stay.
      const { title, content, excerpt, cover_image, tags } = state;
      const post = await updatePost(db, id, live.updated_at,
        { title, content, excerpt, cover_image, tags, slug: live.slug, published: live.published }, actor, 'restore');
      if (!post) throw new AdminError(409, 'Bu post hozirgina o‘zgardi. Qayta urinib ko‘ring.');
    }
  }
  return { data: { kind, id }, purge: ['home', 'blog', 'pages', 'projects'] };
});
