// The working parts of the project demos. Each runs only while it is on screen.
import moon from '../assets/moon.webp';
import n1 from '../assets/scene/night-1.webp';
import n2 from '../assets/scene/night-2.webp';
import n3 from '../assets/scene/night-3.webp';
import d1 from '../assets/scene/dawn-1.webp';
import d2 from '../assets/scene/dawn-2.webp';
import d3 from '../assets/scene/dawn-3.webp';
import { createModel, type Reading } from '../lib/demos/anomaly';
import { newCard, review, wait, type Quality } from '../lib/demos/sm2';

type El = HTMLElement;
type Root = Pick<ParentNode, 'querySelector' | 'querySelectorAll'>;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const one = <T extends Element = El>(root: Root, q: string) => root.querySelector(q) as T;
const all = <T extends Element = El>(root: Root, q: string) => [...root.querySelectorAll<T>(q)];
const color = (el: Element, name: string) => getComputedStyle(el).getPropertyValue(name).trim();
const demo = (repo: string, run: (root: El) => void) => {
  const root = document.querySelector<El>(`[data-demo="${repo}"]`);
  if (root) run(root);
};

/** Calls tick about `fps` times a second while the element is on screen; `size` runs when its canvas changes size. */
function live(canvas: HTMLCanvasElement, fps: number, tick: (dt: number) => void, size?: () => void) {
  let frame = 0;
  let last = 0;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    if (now - last < 1000 / fps - 2) return;
    tick(Math.min(0.1, (now - last) / 1000));
    last = now;
  };
  new IntersectionObserver(([e]) => {
    cancelAnimationFrame(frame);
    if (e.isIntersecting) frame = requestAnimationFrame(loop);
  }).observe(canvas);
  new ResizeObserver(() => {
    const ratio = Math.min(1.5, devicePixelRatio || 1);
    canvas.width = canvas.clientWidth * ratio;
    canvas.height = canvas.clientHeight * ratio;
    canvas.getContext('2d')!.setTransform(ratio, 0, 0, ratio, 0, 0);
    size?.();
  }).observe(canvas);
}

// ---------- a moving wallpaper, painted from the layers of the page's own landscape
const picture = (from: { src: string }) => Object.assign(new Image(), { src: from.src });
let art: { night: HTMLImageElement[]; dawn: HTMLImageElement[]; moon: HTMLImageElement } | null = null;
const loadArt = () => (art ??= { night: [n1, n2, n3].map(picture), dawn: [d1, d2, d3].map(picture), moon: picture(moon) });
const snow = Array.from({ length: 90 }, () => [Math.random(), Math.random(), 0.3 + Math.random() * 0.7]);
export type Look = 'night' | 'dawn' | 'moon';
function paint(canvas: HTMLCanvasElement, t: number, look: Look) {
  const { night, dawn, moon } = loadArt();
  const c = canvas.getContext('2d')!;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const sky = c.createLinearGradient(0, 0, 0, h * 0.7);
  const [top, low] = look === 'dawn' ? ['#6f93bd', '#efdfd8'] : ['#0d1a30', '#47658c'];
  sky.addColorStop(0, top);
  sky.addColorStop(1, low);
  c.globalAlpha = 1;
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  const big = look === 'moon';
  const m = h * (big ? 1.15 : 0.34);
  if (look !== 'dawn' && moon.complete && moon.naturalWidth)
    c.drawImage(moon, w * (big ? 0.62 : 0.7) - m / 2 + Math.sin(t / 9) * 6, h * (big ? 0.5 : 0.24) - m / 2 - (big ? t * 1.5 % 40 : 0), m, m);
  (look === 'dawn' ? dawn : night).forEach((img, i) => {
    if (!img.complete || !img.naturalWidth) return;
    const lw = Math.max(w * 1.12, h * 1.9);
    const drift = Math.sin(t / 14) * (8 + i * 16);
    c.drawImage(img, (w - lw) / 2 + drift, h - lw / 2 + (big ? h * 0.24 : h * 0.06), lw, lw / 2);
  });
  c.fillStyle = '#fff';
  for (const [x, y, z] of snow) {
    c.globalAlpha = 0.25 + z * 0.55;
    c.beginPath();
    c.arc(((((x - t * z * 0.02) % 1) + 1) % 1) * w, ((y + t * z * 0.07) % 1) * h, z * 1.7, 0, 7);
    c.fill();
  }
}

// ---------- wallctl: live on mains power, one still frame on battery
demo('wallctl', (root) => {
  const canvas = one<HTMLCanvasElement>(root, 'canvas');
  const plug = one(root, '[data-plug]');
  const out = one(root, '[data-out]');
  let battery = false;
  let t = 3;
  const show = () => {
    plug.setAttribute('aria-pressed', String(battery));
    plug.textContent = battery ? 'Plug it back in' : 'Unplug the charger';
    one(root, '[data-power-label]').textContent = battery ? 'BAT' : 'AC';
    one(root, '[data-say]').textContent = battery
      ? 'On battery wallctl swaps the video for one frame of it, cut out with ffmpeg.'
      : 'On mains power the video plays.';
    out.textContent = `$ wallctl.sh is-ac\n${battery ? 'BAT' : 'AC'}\n$ wallctl.sh ${battery ? 'start-static' : 'auto-start'} night.mp4`;
    one(root, '[data-desk]').classList.toggle('is-still', battery);
  };
  plug.addEventListener('click', () => { battery = !battery; show(); });
  live(canvas, 30, (dt) => {
    if (!battery && !still.matches) t += dt;
    if (!battery || !canvas.dataset.held) paint(canvas, t, 'night');
    canvas.dataset.held = battery ? '1' : '';
    one(root, '[data-clock]').textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  }, () => { canvas.dataset.held = ''; });
  show();
});

// ---------- AI Home: a simulated server read by the project's own model
demo('AI-Home', (root) => {
  const canvas = one<HTMLCanvasElement>(root, 'canvas');
  const c = canvas.getContext('2d')!;
  let model = createModel();
  const seen: { cpu: number; r: Reading }[] = [];
  const LOAD = 22;
  let busy = 0;
  let since = 0;
  let drift = 0;
  const sample = () => {
    drift = drift * 0.9 + (Math.random() - 0.5) * 0.7;
    if (busy) busy--;
    const cpu = busy ? 86 + Math.random() * 8 : 24 + drift * 1.4 + (Math.random() - 0.5);
    const r = model({ cpu, ram: busy ? 63 : 41 + drift * 0.3, disk: 37, network: busy ? 48 : 12 + drift * 0.3, error_rate: busy ? 9 : 0 });
    seen.push({ cpu, r });
    if (seen.length > 150) seen.shift();
    return r;
  };
  for (let i = 0; i < 150; i++) sample();
  // after the button, the worst reading of the overload stays on screen until the server has settled
  let run = 0;
  let caught = 0;
  let peak: Reading | null = null;
  const say = one(root, '[data-say]');
  const report = (r: Reading) => {
    if (run && ++run <= LOAD) {
      if (!caught && r.severity !== 'OK') caught = run - 1;
      if (!peak || r.score > peak.score) {
        peak = r;
        say.textContent = `Caught on reading ${caught}: ${r.active.filter((a) => !/step|ratio/.test(a)).join(', ').replaceAll('_', ' ')} moved away from normal. Watch the band climb as the model gets used to the load.`;
      }
    } else if (run > LOAD + 22) {
      run = 0;
      peak = null;
      say.textContent = 'The load is gone and the score is back to normal. The sudden drop was marked as well.';
    }
    const shown = peak ?? r;
    one(root, '[data-score]').textContent = shown.score.toFixed(1);
    one(root, '[data-severity]').textContent = shown.severity;
    root.dataset.severity = shown.severity;
  };
  one(root, '[data-load]').addEventListener('click', () => { busy = LOAD; since = 1; run = 1; caught = 0; peak = null; });
  live(canvas, 30, (dt) => {
    since += dt;
    if (since > 0.22) { since = 0; if (!still.matches || busy) report(sample()); }
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const x = (i: number) => ((i - (still.matches ? 0 : since / 0.22)) / (seen.length - 2)) * w;
    const y = (v: number) => h - 24 - (Math.max(0, Math.min(100, v)) / 100) * (h - 60);
    c.clearRect(0, 0, w, h);
    c.fillStyle = color(root, '--up');
    c.globalAlpha = 0.22;
    c.beginPath();
    seen.forEach((s, i) => c.lineTo(x(i), y(s.r.mean + s.r.std * 1.35)));
    [...seen].reverse().forEach((s, i) => c.lineTo(x(seen.length - 1 - i), y(s.r.mean - s.r.std * 1.35)));
    c.fill();
    c.globalAlpha = 1;
    c.lineWidth = 2;
    c.lineJoin = 'round';
    const tone = { OK: color(root, '--ink'), WARNING: color(root, '--degraded'), CRITICAL: color(root, '--down') };
    for (let i = 1; i < seen.length; i++) {
      c.strokeStyle = tone[seen[i].r.severity];
      c.beginPath();
      c.moveTo(x(i - 1), y(seen[i - 1].cpu));
      c.lineTo(x(i), y(seen[i].cpu));
      c.stroke();
    }
  });
});

// ---------- AnkiFlow: cards spaced by its own scheduler
demo('anki-formatter', (root) => {
  const words = [['qor', 'snow'], ['tog‘', 'mountain'], ['oy', 'moon'], ['yorug‘lik', 'light'], ['tong', 'dawn'], ['qilich', 'sword']];
  const cards = words.map(newCard);
  let at = 0;
  const flip = one(root, '[data-flip]');
  const grades = one(root, '[data-grades]');
  const say = one(root, '[data-say]');
  const track = one(root, '[data-line]');
  const deal = () => {
    flip.classList.remove('is-over');
    grades.hidden = true;
    one(root, '[data-front]').textContent = words[at][0];
    one(root, '[data-front]').ariaHidden = 'false';
    one(root, '[data-back]').ariaHidden = 'true';
    // change the hidden side only once it is out of sight
    setTimeout(() => { one(root, '[data-back]').textContent = words[at][1]; }, 200);
  };
  flip.addEventListener('click', () => {
    const over = flip.classList.toggle('is-over');
    one(root, '[data-front]').ariaHidden = String(over);
    one(root, '[data-back]').ariaHidden = String(!over);
    grades.hidden = !over;
    say.textContent = over ? 'How well did you know it? The answer decides when it comes back.' : 'Do you know this Uzbek word? Turn the card over.';
    all(grades, '[data-q]').forEach((b) => { one(b, '[data-wait]').textContent = wait(review(cards[at], Number(b.dataset.q) as Quality).minutes); });
  });
  // 1 minute to 120 days on a logarithmic line
  const place = (m: number) => Math.min(1, Math.log(m) / Math.log(120 * 1440)) * 100;
  [[1, '1 min'], [10, '10 min'], [1440, '1 day'], [8640, '6 days'], [43200, '1 month'], [129600, '3 months']].forEach(([m, label]) => {
    const tick = document.createElement('span');
    tick.className = 'spacing__tick';
    tick.style.left = `${place(m as number)}%`;
    tick.textContent = label as string;
    track.appendChild(tick);
  });
  const marks = words.map(([w]) => {
    const m = document.createElement('b');
    m.textContent = w;
    m.hidden = true;
    track.appendChild(m);
    return m;
  });
  grades.addEventListener('click', (e) => {
    const b = (e.target as El).closest<El>('[data-q]');
    if (!b) return;
    const { card, minutes } = review(cards[at], Number(b.dataset.q) as Quality);
    cards[at] = card;
    marks[at].hidden = false;
    marks[at].style.left = `${place(minutes)}%`;
    marks[at].style.top = `${-1.9 - (at % 3) * 1.7}rem`;
    say.textContent = `"${words[at][0]}" comes back in ${wait(minutes)}. Next word.`;
    at = (at + 1) % words.length;
    deal();
    flip.focus({ preventScroll: true });
  });
});

// ---------- NixOS: each line of the configuration switches its part of the desktop
demo('nix-flake-gnome', (root) => {
  const gnome = one(root, '[data-gnome]');
  const canvas = one<HTMLCanvasElement>(root, 'canvas');
  const on = new Set(gnome.dataset.gnome!.split(' '));
  let t = 40;
  let typed = 0;
  root.addEventListener('click', (e) => {
    const b = (e.target as El).closest<El>('[data-nix]');
    if (!b) return;
    const id = b.dataset.nix!;
    if (!on.delete(id)) on.add(id);
    b.setAttribute('aria-pressed', String(on.has(id)));
    const cmd = one(root, '[data-cmd]');
    clearInterval(typed);
    const full = '$ sudo nixos-rebuild switch --flake ~/nixos-config#sodiq';
    let n = 2;
    typed = window.setInterval(() => {
      cmd.textContent = full.slice(0, (n += 3));
      if (n >= full.length) { clearInterval(typed); gnome.dataset.gnome = [...on].join(' '); }
    }, 16);
  });
  live(canvas, 24, (dt) => {
    if (!still.matches) t += dt;
    paint(canvas, t, 'dawn');
    one(root, '[data-tashkent]').textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: on.has('clock') ? 'Asia/Tashkent' : 'UTC' }) + (on.has('clock') ? '' : ' UTC');
  });
});

// ---------- the voice bot: 60 seconds, the rest is cut off
demo('nm2vbot', (root) => {
  const LIMIT = 60; // MAX_DURATION in bot.ts
  const canvas = one<HTMLCanvasElement>(root, '[data-wave]');
  const c = canvas.getContext('2d')!;
  const send = one<HTMLButtonElement>(root, '[data-send]');
  const say = one(root, '[data-say]');
  const reply = one(root, '[data-reply]');
  const RATE = 8000;
  let samples = new Float32Array(0);
  let rate = RATE;
  let peaks: number[] = [];
  let sent = 0; // 0 before, then 0..1 while the tail falls away
  let audio: AudioContext | null = null;
  let source: AudioBufferSourceNode | null = null;
  let started = 0;
  const seconds = () => samples.length / rate;
  const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const measure = () => {
    const bars = 220;
    const size = Math.floor(samples.length / bars) || 1;
    peaks = Array.from({ length: bars }, (_, i) => {
      let top = 0;
      for (let k = i * size; k < (i + 1) * size; k += 7) top = Math.max(top, Math.abs(samples[k] ?? 0));
      return top;
    });
    const max = Math.max(...peaks, 0.001);
    peaks = peaks.map((p) => p / max);
  };
  const wind = () => {
    samples = new Float32Array(94 * RATE);
    let a = 0;
    let b = 0;
    for (let i = 0; i < samples.length; i++) {
      const s = i / RATE;
      const gust = 0.35 + 0.3 * Math.sin(s * 0.31) + 0.25 * Math.sin(s * 0.83 + 1) + 0.1 * Math.sin(s * 2.9);
      a += (Math.random() * 2 - 1 - a) * (0.03 + 0.09 * Math.max(0, gust));
      b += (a - b) * 0.3;
      samples[i] = b * Math.max(0.05, gust) * 2.4;
    }
    measure();
  };
  const stop = () => { source?.stop(); source = null; };
  const play = async () => {
    audio ??= new AudioContext();
    await audio.resume();
    const kept = samples.subarray(0, Math.floor(LIMIT * rate));
    const buffer = audio.createBuffer(1, kept.length, rate);
    buffer.copyToChannel(new Float32Array(kept), 0);
    source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(audio.destination);
    const mine = source;
    source.onended = () => { if (source === mine) { source = null; send.textContent = 'Play the voice message'; } };
    started = audio.currentTime;
    source.start();
  };
  const reset = (name: string) => {
    stop();
    sent = 0;
    reply.hidden = true;
    send.textContent = 'Send it to the bot';
    say.textContent = `${name}, ${clock(seconds())}.`;
    measure();
  };
  send.addEventListener('click', () => {
    if (!sent) {
      const long = seconds() > LIMIT;
      sent = still.matches ? 1 : 0.001;
      reply.hidden = !long;
      say.textContent = `Voice message, ${clock(Math.min(LIMIT, seconds()))}.`;
      send.textContent = 'Play the voice message';
    } else if (source) {
      stop();
      send.textContent = 'Play the voice message';
    } else {
      void play();
      send.textContent = 'Stop';
    }
  });
  one<HTMLInputElement>(root, '[data-file]').addEventListener('change', async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      audio ??= new AudioContext();
      const data = await audio.decodeAudioData(await file.arrayBuffer());
      samples = new Float32Array(data.getChannelData(0));
      rate = data.sampleRate;
      reset(file.name);
    } catch {
      say.textContent = `${file.name} is not audio this browser can read. Try an MP3, WAV or M4A file.`;
    }
  });
  live(canvas, 30, (dt) => {
    if (!samples.length) wind();
    if (sent && sent < 1) sent = Math.min(1, sent + dt / 0.9);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const total = seconds();
    const cutAt = Math.min(1, LIMIT / total);
    const ease = 1 - (1 - sent) ** 3;
    const scale = sent ? 1 + (1 / cutAt - 1) * ease : 1; // what is kept grows to the full width
    const now = source && audio ? (audio.currentTime - started) / Math.min(LIMIT, total) : 0;
    c.clearRect(0, 0, w, h);
    const slope = h * 0.22;
    peaks.forEach((p, i) => {
      const f = i / peaks.length;
      const keep = f < cutAt;
      const x = f * w * scale;
      const bar = Math.max(2, p * h * 0.8);
      c.globalAlpha = keep ? 1 : 0.55 * (1 - ease);
      c.fillStyle = keep && sent && f / cutAt < now ? color(root, '--accent') : keep ? color(root, '--ink') : color(root, '--muted');
      c.fillRect(x, (h - bar) / 2 + (keep ? 0 : ease * h * 0.7), Math.max(1.5, (w / peaks.length) * scale * 0.45), bar);
    });
    if (cutAt < 1 && sent < 1) {
      c.globalAlpha = 1 - ease;
      c.strokeStyle = color(root, '--ink');
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(cutAt * w * scale - slope / 2, h);
      c.lineTo(cutAt * w * scale + slope / 2, 0);
      c.stroke();
      c.fillStyle = color(root, '--muted');
      c.font = `15px ${getComputedStyle(root).fontFamily}`;
      c.fillText('1:00', cutAt * w * scale + slope / 2 + 8, 14);
    }
    c.globalAlpha = 1;
  });
});

// ---------- wpe: a prompt that answers in the tool's own words
demo('wpe', (root) => {
  const canvas = one<HTMLCanvasElement>(root, 'canvas');
  const out = one(root, '[data-out]');
  const box = one<HTMLInputElement>(root, 'input');
  const looks: Record<string, Look> = { '1001': 'night', '1002': 'dawn', '1003': 'moon' };
  let id = '1003';
  let on = true;
  let t = 0;
  let pid = 4127;
  const start = (next: string) => {
    if (!/^\d+$/.test(next)) return `⚠ Wallpaper ID should be numeric: ${next}`;
    if (!looks[next]) return `⚠ Wallpaper ID ${next} not found locally.\n  Here: ${Object.keys(looks).join(', ')}`;
    const was = on ? '⚠ Stopping current wallpaper...\n' : '';
    id = next;
    on = true;
    return `${was}ℹ Starting wallpaper (ID: ${id})\n✓ Wallpaper started successfully (PID: ${++pid})`;
  };
  const stop = () => {
    if (!on) return '⚠ Wallpaper is not running';
    on = false;
    return '✓ Wallpaper stopped';
  };
  const run = (line: string): string => {
    const [tool, cmd, ...rest] = line.trim().split(/\s+/);
    if (tool !== 'wpe') return `${tool}: command not found`;
    if (cmd === 'start') return rest[0] ? start(rest[0]) : '✗ Wallpaper ID cannot be empty';
    if (cmd === 'stop') return stop();
    if (cmd === 'restart') return start(id);
    if (cmd === 'toggle') return on ? stop() : start(id);
    if (cmd === 'status') return `Wallpaper Engine Status\nStatus:      ● ${on ? `Running\nPID:         ${pid}\nWallpaper:   ${id}` : `Stopped\nLast ID:     ${id}`}`;
    if (cmd === 'fav' && rest[0] === 'list') return Object.keys(looks).join('\n');
    if (cmd === 'fav' && rest[0] === 'random') { const other = Object.keys(looks).filter((k) => k !== id); return start(other[Math.floor(Math.random() * other.length)]); }
    if (!cmd || cmd === 'help') return 'start <ID>  stop  toggle  restart  status  fav list  fav random';
    return `✗ Unknown command: ${cmd}\nRun 'wpe help' for usage information`;
  };
  const submit = (line: string) => {
    if (!line.trim()) return;
    out.textContent = `${out.textContent}\n$ ${line}\n${run(line)}`.split('\n').slice(-60).join('\n');
    out.scrollTop = out.scrollHeight;
  };
  one<HTMLFormElement>(root, '[data-form]').addEventListener('submit', (e) => { e.preventDefault(); submit(box.value || box.placeholder); box.value = ''; });
  all(root, '[data-run]').forEach((b) => b.addEventListener('click', () => submit(b.dataset.run!)));
  live(canvas, 24, (dt) => {
    if (!still.matches) t += dt;
    if (on) paint(canvas, t, looks[id]);
    else { const c = canvas.getContext('2d')!; c.globalAlpha = 1; c.fillStyle = '#0b1424'; c.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight); }
  });
});

// ---------- EduSpace: 80% or no certificate
demo('talim', (root) => {
  const form = one(root, '[data-quiz]');
  const right = form.dataset.right!;
  const sets = all<HTMLFieldSetElement>(form, 'fieldset');
  const say = one(form, '[data-say]');
  const cert = one(form, '[data-cert]');
  const again = one(form, '[data-again]');
  const first = say.textContent;
  let at = 0;
  let good = 0;
  form.addEventListener('submit', (e) => e.preventDefault());
  form.addEventListener('click', (e) => {
    const b = (e.target as El).closest<El>('[data-answer]');
    if (!b) return;
    const ok = b.dataset.answer === right[at];
    if (ok) good++;
    sets[at].hidden = true;
    at++;
    if (at < sets.length) {
      say.textContent = `${ok ? 'Right.' : 'Not that one.'} Question ${at + 1} of ${sets.length}.`;
      sets[at].hidden = false;
      one(sets[at], 'button').focus({ preventScroll: true });
      return;
    }
    const pct = Math.round((good / sets.length) * 100);
    const passed = pct >= 80;
    say.textContent = passed ? 'You passed. The certificate is yours; write your name on it.' : `${pct}%. You need 80%. The answers are all on this page.`;
    cert.hidden = !passed;
    again.hidden = passed;
    one(form, '[data-pct]').textContent = `${pct}%`;
    one(form, '[data-date]').textContent = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    (passed ? cert : again).focus({ preventScroll: true });
  });
  again.addEventListener('click', () => {
    at = good = 0;
    again.hidden = true;
    sets[0].hidden = false;
    say.textContent = first;
  });
});
