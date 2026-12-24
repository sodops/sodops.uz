import type { APIContext, APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { resolveAdminAuth } from './admin-request-auth';
import { isSlugConflict } from './post-input';

/** An error whose message is meant for the owner. Anything else is logged and hidden behind a plain 500. */
export class AdminError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

interface AdminContext {
  db: D1Database;
  /** Parsed JSON body, or undefined when the request has none. */
  body: any;
  params: APIContext['params'];
  url: URL;
  request: Request;
  actor: string;
}
interface AdminResult {
  data: unknown;
  status?: number;
  /** Cache tags of the public pages this change touches. */
  purge?: string[];
  headers?: Record<string, string>;
}

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

/** Reads at most `max` bytes, whatever Content-Length claims. */
export async function readLimited(request: Request, max: number): Promise<Uint8Array<ArrayBuffer>> {
  const tooLarge = () => new AdminError(413, 'So‘rov hajmi juda katta');
  if (Number(request.headers.get('content-length')) > max) throw tooLarge();
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/** True when purged, false when Cloudflare refused, null where there is no edge cache (local, tests). */
async function purgeCache(tags: string[]): Promise<boolean | null> {
  try {
    const { cache } = await import('cloudflare:workers');
    if (typeof cache?.purge !== 'function') return null;
    const result = await cache.purge({ tags });
    if (result?.success === false) console.error('[Admin] Cache purge refused', result.errors);
    return result?.success !== false;
  } catch (error) {
    console.error('[Admin] Cache purge failed', error);
    return false;
  }
}

/**
 * Every admin endpoint goes through here: sign-in, same origin for writes, JSON with a real
 * size limit, database, one error shape, and the cache purge whose result the owner is told.
 */
export function adminRoute(
  handler: (context: AdminContext) => Promise<AdminResult>,
  { maxBytes = 512 * 1024, raw = false } = {}
): APIRoute {
  return async ({ request, params, locals, url }) => {
    try {
      const auth = await resolveAdminAuth(request, locals);
      if (!auth.authenticated) {
        return json({ error: auth.statusCode === 403 ? 'Forbidden' : 'Unauthorized' }, auth.statusCode || 401);
      }
      const isWrite = !['GET', 'HEAD'].includes(request.method);
      if (isWrite && request.headers.get('origin') !== new URL(request.url).origin) {
        throw new AdminError(403, 'So‘rov boshqa saytdan kelgan');
      }
      if (!env.DB) throw new AdminError(503, 'Baza ulanmagan');

      let body: unknown;
      if (isWrite && !raw && request.body) {
        if (!request.headers.get('content-type')?.startsWith('application/json')) {
          throw new AdminError(415, 'JSON kutilgan edi');
        }
        const text = new TextDecoder().decode(await readLimited(request, maxBytes));
        try {
          body = text ? JSON.parse(text) : undefined;
        } catch {
          throw new AdminError(400, 'JSON noto‘g‘ri');
        }
      }

      const result = await handler({
        db: env.DB, body, params, request,
        url: url ?? new URL(request.url),
        actor: auth.email || 'admin',
      });
      const data = result.purge
        ? { ...(result.data as object), purged: await purgeCache(result.purge) }
        : result.data;
      return json(data, result.status, result.headers);
    } catch (error) {
      if (error instanceof AdminError) return json({ error: error.message }, error.status);
      if (isSlugConflict(error)) return json({ error: 'Bu manzil (slug) boshqa postda band' }, 409);
      console.error(`[Admin] ${request.method} failed`, error);
      return json({ error: 'Serverda xato. Qayta urinib ko‘ring.' }, 500);
    }
  };
}
