import { AdminError, adminRoute } from '../../../lib/admin-api';
import { importPosts } from '../../../lib/db';
import { validatePostBody } from '../../../lib/post-input';
import { createProject, projectFields, updateProject, validateProject } from '../../../lib/project-admin';
import { isSiteCopyKey, loadSiteCopy, setSiteCopy, validateSiteCopyInput } from '../../../lib/site-content';

export const prerender = false;

/**
 * Restores a backup (version 1 had posts only). By default it adds what is missing;
 * `?mode=overwrite` also replaces what is there, keeping the replaced state in the history.
 * The posts are one atomic batch. The admin page sends large backups in parts.
 */
export const POST = adminRoute(async ({ db, body, url, actor }) => {
  const overwrite = url.searchParams.get('mode') === 'overwrite';
  const { posts = [], texts = {}, projects = [] } = body ?? {};
  if (!body || !Array.isArray(posts) || !Array.isArray(projects) || !texts || typeof texts !== 'object') {
    throw new AdminError(400, 'Bu zaxira nusxa fayliga o‘xshamaydi');
  }
  if (posts.length > 100 || projects.length > 20) throw new AdminError(413, 'Bir martada 100 ta postgacha');

  // Everything is checked before anything is written.
  for (const post of posts) {
    const problem = validatePostBody(post);
    if (problem) throw new AdminError(400, `${String(post?.title ?? 'Post').slice(0, 60)}: ${problem}`);
    if (post.id != null && (typeof post.id !== 'string' || post.id.length > 200)) throw new AdminError(400, 'Post ID noto‘g‘ri');
    if (post.created_at != null && Number.isNaN(Date.parse(post.created_at))) throw new AdminError(400, 'Post sanasi noto‘g‘ri');
  }
  for (const unique of [posts.map((post) => post.id).filter(Boolean), posts.map((post) => post.slug)]) {
    if (new Set(unique).size !== unique.length) throw new AdminError(400, 'Zaxirada bitta post ikki marta uchraydi');
  }
  // A text that the site no longer uses is not an error in an old backup.
  const wanted = Object.entries(texts).filter(([key]) => isSiteCopyKey(key)) as Array<[Parameters<typeof setSiteCopy>[1], string]>;
  for (const [key, value] of wanted) {
    const problem = validateSiteCopyInput(key, value);
    if (problem) throw new AdminError(400, `${key}: ${problem}`);
  }

  for (const project of projects) {
    if (!/^[\w-]{1,128}$/.test(String(project?.id))) throw new AdminError(400, 'Loyiha ID noto‘g‘ri');
    validateProject(projectFields(project));
  }

  const count = { posts: await importPosts(db, posts, overwrite, actor), texts: 0, projects: 0 };
  const current = await loadSiteCopy(db);
  for (const [key, value] of wanted) {
    if (current[key] === value || (key in current && !overwrite)) continue;
    await setSiteCopy(db, key, value, actor, 'import');
    count.texts++;
  }
  for (const project of projects) {
    const id = project.id as string;
    const exists = await db.prepare('SELECT 1 FROM projects WHERE id = ?').bind(id).first();
    if (exists && !overwrite) continue;
    if (exists) await updateProject(db, id, projectFields(project), actor, 'import');
    else await createProject(db, projectFields(project), { id, state: { ...project, tech_tags: JSON.stringify(project.tech_tags ?? []) } });
    count.projects++;
  }
  return { data: { count }, purge: ['home', 'blog', 'pages', 'projects'] };
}, { maxBytes: 20 * 1024 * 1024 });
