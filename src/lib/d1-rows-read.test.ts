/**
 * Guards the D1 rows-read fixes on uptime_checks with a real SQLite database
 * built from schema.sql (node:sqlite), so query plans match what D1 runs.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { DAILY_AGGREGATES_30D_SQL, LATEST_CHECK_PER_PROJECT_SQL, getProjectsWithStatus } from './db';
import { isDailyCleanupTick } from './status';

function seededDb(checksPerProject: number) {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../../schema.sql', import.meta.url), 'utf8'));
  const insertProject = db.prepare(
    "INSERT INTO projects (id, name, description, url, tech_tags) VALUES (?, ?, '', ?, '[]')"
  );
  const insertCheck = db.prepare(
    'INSERT INTO uptime_checks (project_id, timestamp, status, status_code, latency_ms) VALUES (?, ?, ?, ?, ?)'
  );
  const start = Date.UTC(2026, 11, 7, 0, 0, 0);
  for (const id of ['a', 'b', 'c']) {
    insertProject.run(id, id, `https://${id}.sodops.uz`);
    for (let i = 0; i < checksPerProject; i++) {
      const ts = new Date(start + i * 5 * 60_000).toISOString();
      insertCheck.run(id, ts, i === checksPerProject - 1 ? `last-${id}` : 'up', 200, i);
    }
  }
  return db;
}

test('latest-check query returns the newest check of each project', () => {
  const db = seededDb(50);
  const rows = db.prepare(LATEST_CHECK_PER_PROJECT_SQL).all() as any[];
  const byProject = Object.fromEntries(rows.map((r) => [r.project_id, r.status]));
  assert.deepEqual(byProject, { a: 'last-a', b: 'last-b', c: 'last-c' });
});

test('latest-check query uses the (project_id, timestamp) index, not a scan', () => {
  const db = seededDb(5);
  const plan = (db.prepare(`EXPLAIN QUERY PLAN ${LATEST_CHECK_PER_PROJECT_SQL}`).all() as any[])
    .map((r) => String(r.detail))
    .join('\n');
  assert.match(plan, /idx_uptime_checks_project_time/);
  assert.doesNotMatch(plan, /SCAN (c|uptime_checks)\b(?! USING)/);
});

test('30-day aggregates query seeks per project instead of scanning all history', async () => {
  const db = seededDb(1);
  const plan = (db.prepare(`EXPLAIN QUERY PLAN ${DAILY_AGGREGATES_30D_SQL}`).all() as any[])
    .map((r) => String(r.detail))
    .join('\n');
  assert.match(plan, /SEARCH a USING .*\(project_id=\? AND date>\?\)/);

  // One failed check out of 288 must not be shown as "100% available".
  const today = new Date().toISOString().slice(0, 10);
  const insert = db.prepare("INSERT INTO uptime_daily_aggregates VALUES ('a', ?, 288, 287, 40)");
  insert.run('2020-01-01');
  insert.run(today);
  const d1 = { prepare: (sql: string) => ({ all: async () => ({ results: db.prepare(sql).all() }) }) };
  const project = (await getProjectsWithStatus(d1 as any)).find((p) => p.id === 'a')!;
  assert.equal(project.uptime_percentage_30d, 99.65);
  assert.deepEqual(project.uptime_history_30d.at(-1), {
    date: today, status: 'degraded', percent: 99.65, avgLatency: 40,
  });
});

test('retention DELETE uses the timestamp index and keeps exactly 7 days', () => {
  const db = seededDb(5);
  const sql =
    "DELETE FROM uptime_checks WHERE timestamp < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-' || ? || ' days')";
  const plan = (db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(7) as any[])
    .map((r) => String(r.detail))
    .join('\n');
  assert.match(plan, /idx_uptime_checks_timestamp/);

  db.exec('DELETE FROM uptime_checks');
  const insert = db.prepare(
    "INSERT INTO uptime_checks (project_id, timestamp, status) VALUES ('a', ?, ?)"
  );
  const day = 24 * 60 * 60_000;
  insert.run(new Date(Date.now() - 7 * day - 60 * 60_000).toISOString(), 'past');
  insert.run(new Date(Date.now() - 7 * day + 60 * 60_000).toISOString(), 'inside');
  db.prepare(sql).run(7);
  const left = (db.prepare('SELECT status FROM uptime_checks').all() as any[]).map((r) => r.status);
  assert.deepEqual(left, ['inside']);
});

test('cleanup runs on exactly one 5-minute tick per day', () => {
  let ticks = 0;
  const day = Date.UTC(2026, 11, 14);
  for (let m = 0; m < 24 * 60; m += 5) {
    if (isDailyCleanupTick(new Date(day + m * 60_000))) ticks++;
  }
  assert.equal(ticks, 1);
  assert.equal(isDailyCleanupTick(new Date(Date.UTC(2026, 11, 14, 3, 0, 12))), true);
  assert.equal(isDailyCleanupTick(new Date(Date.UTC(2026, 11, 14, 3, 5, 0))), false);
});
