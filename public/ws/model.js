// The scoring pipeline of github.com/sodops/AI-Home, ported from
// host-monitor/main.py (run_once), core/scoring.py, core/baseline.py and local_ai_model.py.
// src/lib/demos.test.ts compares both ports in this file with the originals.
(() => {
  const ALPHA = 0.2, MIN_STD = 1.5, WARMUP = 6;
  const WEIGHTS = { cpu: 0.38, ram: 0.24, disk: 0.08, network: 0.22, error_rate: 0.35 };
  const MODEL_WEIGHT = 0.55;
  const FEATURES = {
    cpu: 0.33, ram: 0.24, disk: 0.14, error_rate: 0.29, network: 0.22,
    cpu_step: 0.18, ram_step: 0.12, network_step: 0.16, error_step: 0.2, cpu_ram_ratio: 0.1,
  };
  const CAUSES = {
    cpu: 'CPU saturation spike', ram: 'Memory pressure increasing', disk: 'Disk usage growth',
    network: 'Network throughput anomaly', error_rate: 'Application error burst',
  };
  const ACTIONS = {
    cpu: 'Inspect top CPU processes and container limits',
    ram: 'Check memory leaks and restart affected service if needed',
    disk: 'Audit disk growth under /var/log and rotate old files',
    network: 'Check sudden traffic bursts and related service logs',
    error_rate: 'Inspect recent error logs and failing endpoints',
  };

  function step(state, name, value) {
    const old = state[name];
    const mean = old ? ALPHA * value + (1 - ALPHA) * old.mean : value;
    const raw = old ? ALPHA * (value - mean) ** 2 + (1 - ALPHA) * old.variance : MIN_STD ** 2;
    const variance = Math.max(raw, MIN_STD ** 2);
    state[name] = { mean, variance };
    const std = Math.sqrt(variance);
    return { mean, std, z: (value - mean) / std };
  }

  function create() {
    const metrics = {}, features = {};
    let prev = null, count = 0;
    return (m) => {
      const base = {};
      for (const k in WEIGHTS) base[k] = step(metrics, k, m[k]);
      const p = prev || m;
      const now = {
        ...m, cpu_ram_ratio: m.cpu / Math.max(1, m.ram), cpu_step: m.cpu - p.cpu, ram_step: m.ram - p.ram,
        network_step: m.network - p.network, error_step: m.error_rate - p.error_rate,
      };
      prev = { ...m };
      let sum = 0;
      for (const k in FEATURES) sum += Math.abs(step(features, k, now[k]).z) * FEATURES[k];
      const model = count++ < WARMUP ? 0 : Math.min(10, sum * 1.45);

      const abs = Object.fromEntries(Object.keys(WEIGHTS).map((k) => [k, Math.abs(base[k].z)]));
      let bonus = 0;
      if (abs.cpu >= 1.2 && abs.ram >= 1.2) bonus += 0.35;
      if (abs.cpu >= 1.2 && abs.network >= 1.2) bonus += 0.4;
      if (abs.error_rate >= 1.2 && (abs.cpu >= 1.1 || abs.ram >= 1.1)) bonus += 0.45;

      const parts = Object.keys(WEIGHTS).map((k) => ({ name: k, z: base[k].z, weight: WEIGHTS[k], points: abs[k] * WEIGHTS[k] }));
      parts.push({ name: 'model', z: model, weight: MODEL_WEIGHT, points: model * MODEL_WEIGHT });
      parts.push({ name: 'together', z: null, weight: null, points: bonus });
      const score = Math.min(10, parts.reduce((s, x) => s + x.points, 0));

      const active = Object.keys(WEIGHTS).filter((k) => abs[k] >= 1.4).sort((a, b) => abs[b] - abs[a]);
      let severity = score >= 4.2 ? 'CRITICAL' : score >= 1.8 ? 'WARNING' : 'OK';
      if (severity === 'OK' && active.length && score >= 0.5) severity = 'WARNING';
      return {
        score, severity, active, parts, mean: base.cpu.mean, std: base.cpu.std,
        confidence: Math.min(1, Math.max(model / 3.4, score / 3.5)),
        cause: active.length ? CAUSES[active[0]] : 'No strong anomaly signal',
        actions: active.length ? Object.keys(ACTIONS).filter((k) => active.includes(k)).map((k) => ACTIONS[k]).slice(0, 3)
          : ['Continue monitoring for next cycles'],
      };
    };
  }
  globalThis.createModel = create;

  // Port of calculateNextReviewSM2 from sodops/anki-formatter, public/js/core/srs/scheduler.js
  const STEPS = [1, 10];
  const fresh = () => ({ interval: 0, ease: 2.5, repetitions: 0, step: 0, learning: true });
  function review(card, q) {
    const c = { ...card };
    let minutes;
    if (c.learning) {
      if (q === 0) { c.step = 0; c.interval = 0; minutes = STEPS[0]; }
      else if (q >= 3) {
        c.step++;
        if (c.step >= STEPS.length) { c.learning = false; c.step = 0; c.interval = q === 5 ? 4 : 1; c.repetitions = 1; minutes = c.interval * 1440; }
        else { c.interval = 0; minutes = STEPS[c.step]; }
      } else { c.interval = 0; minutes = Math.max(1, STEPS[c.step] * 0.5); }
    } else if (q >= 3) {
      c.interval = c.repetitions === 0 ? 1 : c.repetitions === 1 ? 6 : Math.round(c.interval * c.ease);
      c.repetitions++;
      if (q === 5) c.interval = Math.round(c.interval * 1.3);
      minutes = c.interval * 1440;
    } else { c.learning = true; c.step = 0; c.repetitions = 0; c.interval = Math.max(1, Math.round(c.interval * 0.5)); minutes = STEPS[0]; }
    if (!c.learning) c.ease = Math.min(5, Math.max(1.3, c.ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))));
    return { card: c, minutes };
  }
  globalThis.sm2 = { fresh, review };
})();
