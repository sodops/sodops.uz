import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createModel } from './demos/anomaly';
import { newCard, review, type Quality } from './demos/sm2';

describe('home page demos behave like the projects they show', () => {
  it('scores a load spike exactly as AI Home\'s Python model does', () => {
    // produced by OnlineAnomalyModel in host-monitor/local_ai_model.py for the same samples
    const python = [0, 0, 0, 0, 0, 0, 0.078, 0.06, 3.955, 2.047, 1.632, 1.97, 1.142];
    const step = createModel();
    const scores = [22, 22.4, 21.8, 22.1, 22.5, 21.9, 22.2, 22.3, 88, 90, 87, 40, 23].map((cpu) => {
      const busy = cpu > 80;
      return step({ cpu, ram: busy ? 47 : 41, disk: 37, network: busy ? 32 : 12, error_rate: 0 });
    });
    scores.forEach((r, i) => assert.ok(Math.abs(r.score - python[i]) < 0.001, `sample ${i}: ${r.score} vs ${python[i]}`));
    assert.deepEqual(scores[8].active, ['cpu', 'cpu_step', 'network', 'network_step', 'ram', 'ram_step']);
    assert.equal(scores[8].severity, 'WARNING');
  });

  it('spaces reviews exactly as AnkiFlow\'s scheduler does', () => {
    // [minutes, interval, ease] produced by calculateNextReviewSM2 in public/js/core/srs/scheduler.js
    const original: Array<[Quality[], number[][]]> = [
      [[3, 3, 3, 3, 3], [[10, 0, 2.5], [1440, 1, 2.36], [8640, 6, 2.22], [18720, 13, 2.08], [38880, 27, 1.94]]],
      [[5, 5, 5, 5], [[10, 0, 2.5], [5760, 4, 2.6], [11520, 8, 2.7], [41760, 29, 2.8]]],
      [[3, 3, 3, 0, 3, 3], [[10, 0, 2.5], [1440, 1, 2.36], [8640, 6, 2.22], [1, 3, 2.22], [10, 0, 2.22], [1440, 1, 2.08]]],
      [[2, 3, 3, 2], [[1, 0, 2.5], [10, 0, 2.5], [1440, 1, 2.36], [1, 1, 2.36]]],
    ];
    for (const [answers, expected] of original) {
      let card = newCard();
      const got = answers.map((q) => {
        const r = review(card, q);
        card = r.card;
        return [r.minutes, card.interval, Number(card.ease.toFixed(2))];
      });
      assert.deepEqual(got, expected);
    }
  });
});
