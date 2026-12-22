// AI Home's online anomaly model, ported line for line from
// github.com/sodops/AI-Home/blob/main/host-monitor/local_ai_model.py (thresholds: core/scoring.py).
const ALPHA = 0.2;
const MIN_STD = 1.5;
const WARMUP = 6;
const WEIGHTS: Record<string, number> = {
  cpu: 0.33, ram: 0.24, disk: 0.14, error_rate: 0.29, network: 0.22,
  cpu_step: 0.18, ram_step: 0.12, network_step: 0.16, error_step: 0.2, cpu_ram_ratio: 0.1,
};
const RAW = ['cpu', 'ram', 'disk', 'network', 'error_rate'] as const;
export type Metrics = Record<(typeof RAW)[number], number>;
export interface Reading {
  score: number;
  active: string[];
  severity: 'OK' | 'WARNING' | 'CRITICAL';
  mean: number;
  std: number;
}

export function createModel() {
  const state: Record<string, { mean: number; variance: number }> = {};
  let prev: Metrics | null = null;
  let count = 0;
  return (m: Metrics): Reading => {
    const p = prev ?? m;
    const now: Record<string, number> = {
      ...m,
      cpu_ram_ratio: m.cpu / Math.max(1, m.ram),
      cpu_step: m.cpu - p.cpu,
      ram_step: m.ram - p.ram,
      network_step: m.network - p.network,
      error_step: m.error_rate - p.error_rate,
    };
    prev = { ...m };
    let weighted = 0;
    const active: string[] = [];
    for (const [name, value] of Object.entries(now)) {
      const old = state[name];
      const mean = old ? ALPHA * value + (1 - ALPHA) * old.mean : value;
      const variance = old ? ALPHA * (value - mean) ** 2 + (1 - ALPHA) * old.variance : MIN_STD ** 2;
      state[name] = { mean, variance: Math.max(variance, MIN_STD ** 2) };
      const z = (value - mean) / Math.sqrt(state[name].variance);
      weighted += Math.abs(z) * WEIGHTS[name];
      if (Math.abs(z) >= 1.35) active.push(name);
    }
    const warm = count++ >= WARMUP;
    const score = warm ? Math.min(10, weighted * 1.45) : 0;
    return {
      score,
      active: warm ? active.sort() : [],
      severity: score >= 4.2 ? 'CRITICAL' : score >= 1.8 ? 'WARNING' : 'OK',
      mean: state.cpu.mean,
      std: Math.sqrt(state.cpu.variance),
    };
  };
}
