import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { uptimeChart } from './uptime-chart';
import type { DayStatus } from './db';

const day = (date: string, status: DayStatus['status'], avgLatency?: number): DayStatus => ({ date, status, percent: 99, avgLatency });

describe('uptimeChart', () => {
  it('fits an ordinary month under the upper mark and names the bad days', () => {
    const c = uptimeChart([day('2026-12-09', 'up', 291), day('2026-12-10', 'degraded', 364), day('2026-12-11', 'up', 406)]);
    assert.deepEqual(c.marks, [400, 200]);
    assert.deepEqual(c.range, [291, 406]);
    assert.deepEqual(c.degraded, ['10 Dec']);
    assert.deepEqual(c.bars.map((b) => [b.height, b.state]), [[64.7, ''], [80.9, 'is-slow'], [90.2, '']]);
  });

  it('caps one very slow day, and tells a dead day from a day without checks', () => {
    const c = uptimeChart([day('2026-12-01', 'up', 300), day('2026-12-02', 'up', 300), day('2026-12-03', 'up', 9000), day('2026-12-04', 'down'), day('2026-12-05', 'none')]);
    assert.deepEqual(c.marks, [800, 400]);
    assert.deepEqual(c.bars.map((b) => b.height), [33.3, 33.3, 100, 100, 0]);
    assert.equal(c.bars[3].state, 'is-down');
    assert.equal(c.bars[4].title, '2026-12-05: no checks');
  });

  it('survives an empty history', () => {
    assert.deepEqual(uptimeChart([]), { bars: [], marks: [100, 50], range: null, degraded: [], down: [] });
  });
});
