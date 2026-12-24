import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';

/** For tests only: a real SQLite database with schema.sql behind D1's interface. */
export function createD1(schema = readFileSync(new URL('../../schema.sql', import.meta.url), 'utf8')) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(schema);
  const prepare = (sql: string, params: any[] = []): any => {
    const run = () => {
      const statement = sqlite.prepare(sql);
      if (/^\s*SELECT/i.test(sql)) return { results: statement.all(...params), meta: { changes: 0 } };
      return { results: [], meta: { changes: Number(statement.run(...params).changes) } };
    };
    return {
      sql,
      bind: (...values: any[]) => prepare(sql, values),
      first: async () => sqlite.prepare(sql).get(...params) ?? null,
      all: async () => run(),
      run: async () => run(),
      runNow: run,
    };
  };
  const db = {
    prepare,
    async batch(statements: any[]) {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map((statement) => statement.runNow());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  return { sqlite, db: db as unknown as D1Database };
}

/** Replaces `cloudflare:workers`, which exists only inside workerd. Call before importing a route. */
export function stubWorkers() {
  const runtime = {
    env: {} as Record<string, unknown>,
    cache: { purge: async (_: { tags: string[] }): Promise<{ success: boolean }> => ({ success: true }) },
  };
  (globalThis as any).__workersStub = runtime;
  registerHooks({
    resolve(specifier, context, next) {
      if (specifier !== 'cloudflare:workers') return next(specifier, context);
      const source = 'export const { env, cache } = globalThis.__workersStub;';
      return { url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true };
    },
  });
  return runtime;
}
