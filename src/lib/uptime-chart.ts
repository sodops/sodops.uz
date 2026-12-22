import type { DayStatus } from './db';

export interface UptimeChart {
  bars: { date: string; label: string; title: string; ms?: number; state: string; height: number }[];
  /** Two marks of the scale, in milliseconds; they sit at 8/9 and 4/9 of the chart's height */
  marks: [number, number];
  range: [number, number] | null;
  degraded: string[];
  down: string[];
}

const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const formatDay = (date: string) => dayFormat.format(new Date(`${date}T00:00:00Z`));

/** Turns the 30-day history into bars. The scale stops at three times the median, so one slow day does not flatten the rest. */
export function uptimeChart(history: DayStatus[]): UptimeChart {
  const times = history.flatMap((d) => (d.status !== 'none' && d.avgLatency ? [d.avgLatency] : [])).sort((a, b) => a - b);
  const longest = Math.min(times.at(-1) ?? 0, (times[Math.floor(times.length / 2)] ?? 0) * 3);
  const mark = Math.max(100, Math.ceil(longest / 112.5) * 100);
  const on = (status: DayStatus['status']) => history.filter((d) => d.status === status).map((d) => formatDay(d.date));
  return {
    bars: history.map((d) => {
      const none = d.status === 'none';
      return {
        date: d.date,
        label: formatDay(d.date),
        title: none ? `${d.date}: no checks` : `${d.date}: ${d.percent}% available${d.avgLatency ? `, ${d.avgLatency} ms on average` : ''}`,
        ms: none ? undefined : d.avgLatency || undefined,
        state: d.status === 'degraded' ? 'is-slow' : d.status === 'down' ? 'is-down' : '',
        // a day without one answer has no time to draw: show it as a full bar, not as a gap
        height: none ? 0 : !d.avgLatency ? 100 : Math.min(100, Math.round((d.avgLatency / (mark * 1.125)) * 1000) / 10),
      };
    }),
    marks: [mark, mark / 2],
    range: times.length ? [times[0], times.at(-1)!] : null,
    degraded: on('degraded'),
    down: on('down'),
  };
}
