import type { APIContext, APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { AdminError, readLimited } from '../../../lib/admin-api';
import { addComment, cleanText, getTalk, isReaction, MAX_COMMENT, MAX_NAME, publishedPostId, react } from '../../../lib/talk';

export const prerender = false;

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
const fail = (status: number, error: string) => json({ error }, status);

const VISITOR = /(?:^|;\s*)visitor=([0-9a-f-]{36})(?:;|$)/;
const visitorOf = (request: Request) => request.headers.get('cookie')?.match(VISITOR)?.[1] ?? null;

function route(handler: (context: APIContext, db: D1Database, postId: string) => Promise<Response>): APIRoute {
  return async (context) => {
    try {
      if (!env.DB) return fail(503, 'Comments are not available right now.');
      const postId = await publishedPostId(env.DB, context.params.slug ?? '');
      return postId ? await handler(context, env.DB, postId) : fail(404, 'There is no such post.');
    } catch (error) {
      if (error instanceof AdminError) return fail(error.status, 'The request is too large.');
      console.error(`[Talk] ${context.request.method} failed`, error);
      return fail(500, 'Something went wrong. Please try again.');
    }
  };
}

export const GET = route(async ({ request }, db, postId) => json(await getTalk(db, postId, visitorOf(request))));

/** `{ react, on }` sets or removes a reaction, `{ name, text }` sends a comment to the owner. */
export const POST = route(async ({ request }, db, postId) => {
  const { origin, protocol } = new URL(request.url);
  if (request.headers.get('origin') !== origin) return fail(403, 'The request came from another site.');
  if (!request.headers.get('content-type')?.startsWith('application/json')) return fail(415, 'JSON expected.');

  let body: any;
  const text = new TextDecoder().decode(await readLimited(request, 16 * 1024));
  try {
    body = JSON.parse(text);
  } catch {
    return fail(400, 'JSON expected.');
  }

  const isReact = body?.react !== undefined;
  // The address is only a key inside the rate limiter; it is never stored.
  const ip = request.headers.get('cf-connecting-ip') ?? 'local';
  const limiter = isReact ? env.REACT_LIMIT : env.COMMENT_LIMIT;
  if (limiter && !(await limiter.limit({ key: ip })).success) return fail(429, 'Too fast. Please wait a minute.');

  if (isReact) {
    if (!isReaction(body.react) || typeof body.on !== 'boolean') return fail(400, 'Unknown reaction.');
    const known = visitorOf(request);
    const visitor = known ?? crypto.randomUUID();
    await react(db, postId, body.react, visitor, body.on);
    const { reactions, mine } = await getTalk(db, postId, visitor);
    // A random number, set only when somebody reacts, so that they can take it back.
    const cookie = `visitor=${visitor}; Path=/api/talk; Max-Age=31536000; HttpOnly; SameSite=Lax${protocol === 'https:' ? '; Secure' : ''}`;
    return json({ reactions, mine }, 200, known ? {} : { 'Set-Cookie': cookie });
  }

  // People do not see this field; a program that fills in everything gives itself away.
  if (body?.website) return json({ ok: true }, 201);
  const name = cleanText(body?.name).replace(/\s+/g, ' ');
  const comment = cleanText(body?.text);
  if (!name || !comment) return fail(400, 'Please write your name and a comment.');
  if (name.length > MAX_NAME) return fail(400, `The name can have up to ${MAX_NAME} characters.`);
  if (comment.length > MAX_COMMENT) return fail(400, `The comment can have up to ${MAX_COMMENT} characters.`);
  if (!(await addComment(db, postId, name, comment))) return fail(429, 'Too many comments are waiting to be read. Please try later.');
  return json({ ok: true }, 201);
});
