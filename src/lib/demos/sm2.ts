// AnkiFlow's default scheduler, ported from
// github.com/sodops/anki-formatter/blob/main/public/js/core/srs/scheduler.js (calculateNextReviewSM2).
export interface Card { interval: number; ease: number; repetitions: number; step: number; learning: boolean }
/** Again, Hard, Good, Easy */
export type Quality = 0 | 2 | 3 | 5;
const STEPS = [1, 10]; // minutes

export const newCard = (): Card => ({ interval: 0, ease: 2.5, repetitions: 0, step: 0, learning: true });

/** Returns the card after a review and how many minutes until it comes back. */
export function review(card: Card, q: Quality): { card: Card; minutes: number } {
  const c = { ...card };
  let minutes: number;
  if (c.learning) {
    if (q === 0) {
      c.step = 0;
      c.interval = 0;
      minutes = STEPS[0];
    } else if (q >= 3) {
      c.step++;
      if (c.step >= STEPS.length) {
        c.learning = false;
        c.step = 0;
        c.interval = q === 5 ? 4 : 1;
        c.repetitions = 1;
        minutes = c.interval * 1440;
      } else {
        c.interval = 0;
        minutes = STEPS[c.step];
      }
    } else {
      c.interval = 0;
      minutes = Math.max(1, STEPS[c.step] * 0.5);
    }
  } else if (q >= 3) {
    c.interval = c.repetitions === 0 ? 1 : c.repetitions === 1 ? 6 : Math.round(c.interval * c.ease);
    c.repetitions++;
    if (q === 5) c.interval = Math.round(c.interval * 1.3);
    minutes = c.interval * 1440;
  } else {
    c.learning = true;
    c.step = 0;
    c.repetitions = 0;
    c.interval = Math.max(1, Math.round(c.interval * 0.5));
    minutes = STEPS[0];
  }
  if (!c.learning) c.ease = Math.min(5, Math.max(1.3, c.ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))));
  return { card: c, minutes };
}

export function wait(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const days = Math.round(minutes / 1440);
  return days === 1 ? '1 day' : `${days} days`;
}
