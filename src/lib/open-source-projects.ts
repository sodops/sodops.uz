/**
 * Public GitHub repositories shown in the "Open source" section of /projects.
 *
 * These are code projects, not monitored services, so they live here instead of
 * the D1 `projects` table (which drives the cron uptime checks). Descriptions are
 * taken from each repository's own README; do not add claims the repo doesn't make.
 * Each project's own page is src/work/projects/<slug>.html.
 */
export interface OpenSourceProject {
  /** Repository name under github.com/sodops */
  repo: string;
  /** Display name (the README title when it differs from the repo name) */
  name: string;
  /** What it is, in the words people search for; part of the page title */
  kind: string;
  /** Shown on /projects; also the meta description of the project's page */
  description: string;
  /** One line for the command palette */
  short: string;
  tags: string[];
  /** Public address of the running app */
  app?: string;
}

export const GITHUB_USER = 'sodops';

export const OPEN_SOURCE_PROJECTS: OpenSourceProject[] = [
  {
    repo: 'AI-Home',
    name: 'AI HOME',
    kind: 'self-hosted server monitoring',
    description:
      'Self-hosted cloud server monitoring: Prometheus, Grafana, Loki, Alertmanager, exporters and a local Python anomaly monitor with rule-based recommendations.',
    short: 'Server monitoring that learns what normal looks like, then flags what is not.',
    tags: ['Prometheus', 'Grafana', 'Loki', 'Docker Compose', 'Python'],
  },
  {
    repo: 'sodops.uz',
    name: 'sodops.uz',
    kind: 'Astro site on Cloudflare Workers',
    description:
      'This site: Astro on Cloudflare Workers with D1, scheduled uptime checks, a small post editor and a pipeline that tests in a real browser before it deploys.',
    short: 'This site. It checks itself every five minutes and shows the result.',
    tags: ['Astro', 'TypeScript', 'Cloudflare Workers', 'D1', 'GitHub Actions'],
  },
  {
    repo: 'wallctl',
    name: 'wallctl',
    kind: 'video wallpaper app for niri on Linux',
    description:
      'Live video wallpapers for the niri Wayland compositor: a GTK4 / libadwaita app with tray icon, battery-aware playback and a Steam Workshop browser.',
    short: 'Plays video as the desktop wallpaper on Linux. On battery it can hold one still frame.',
    tags: ['Bash', 'Python', 'GTK4', 'Wayland'],
  },
  {
    repo: 'anki-formatter',
    name: 'AnkiFlow',
    kind: 'spaced repetition flashcard app',
    description:
      'Flashcard learning platform built around the SM-2 spaced repetition algorithm, with Supabase authentication and cloud sync across devices.',
    short: 'Flashcards that wait longer each time you remember them.',
    tags: ['Next.js', 'TypeScript', 'Supabase', 'PostgreSQL'],
    app: 'https://anki-formatter.vercel.app',
  },
  {
    repo: 'nix-flake-gnome',
    name: 'NixOS configuration',
    kind: 'flake-based GNOME desktop',
    description:
      'Modular, reproducible NixOS setup managed with Nix Flakes and Home Manager: GNOME desktop, Zsh with Starship, ZRAM swap and automatic garbage collection.',
    short: 'My whole desktop written down as code, so it can be rebuilt.',
    tags: ['Nix', 'NixOS', 'Home Manager'],
  },
  {
    repo: 'nm2vbot',
    name: 'Audio to Voice Bot',
    kind: 'Telegram voice message bot',
    description:
      'Telegram bot that converts MP3, WAV and M4A files into voice messages with FFmpeg, trims files longer than 60 seconds and keeps user statistics in MongoDB.',
    short: 'A Telegram bot that turns an audio file into a voice message.',
    tags: ['TypeScript', 'Node.js', 'MongoDB', 'FFmpeg', 'Docker'],
  },
  {
    repo: 'wpe',
    name: 'WPE',
    kind: 'Wallpaper Engine CLI manager for Linux',
    description:
      'Command-line manager for linux-wallpaperengine with favorites, history, presets, performance stats and systemd autostart.',
    short: 'Controls Wallpaper Engine on Linux from the command line.',
    tags: ['Bash', 'systemd', 'Linux'],
  },
  {
    repo: 'talim',
    name: 'EduSpace',
    kind: 'online course platform prototype',
    description:
      'Online learning platform: course catalog, YouTube-based video lessons, quizzes and a PDF certificate for passing with 80% or more.',
    short: 'Video lessons, a quiz, and a certificate for passing with 80%.',
    tags: ['React', 'Vite', 'Tailwind CSS', 'Zustand'],
    app: 'https://talim-six.vercel.app',
  },
];

export function projectPath(project: Pick<OpenSourceProject, 'repo'>): string {
  return `/projects/${project.repo.toLowerCase().replaceAll('.', '-')}`;
}

export function repoUrl(project: Pick<OpenSourceProject, 'repo'>): string {
  return `https://github.com/${GITHUB_USER}/${project.repo}`;
}

/** Live GitHub data shown next to a curated project. */
export interface RepoLiveData {
  stars: number;
  language: string | null;
  archived: boolean;
}

export interface OpenSourceView {
  projects: (OpenSourceProject & { live: RepoLiveData | null })[];
  /** Public repository count, or null when GitHub could not be reached. */
  publicRepoCount: number | null;
}

/**
 * Join the curated list with the public repositories GitHub returned.
 * With no GitHub data (API down, rate limited) the curated list is shown as is.
 * With GitHub data, curated repos that are no longer public are dropped so the
 * page never links to a 404.
 */
export function mergeWithGitHub(
  curated: OpenSourceProject[],
  repos: { name: string; stargazers_count: number; language: string | null; archived: boolean; fork: boolean }[] | null
): OpenSourceView {
  if (!repos) {
    return { projects: curated.map((p) => ({ ...p, live: null })), publicRepoCount: null };
  }
  const byName = new Map(repos.map((r) => [r.name.toLowerCase(), r]));
  const projects = curated.flatMap((p) => {
    const r = byName.get(p.repo.toLowerCase());
    return r ? [{ ...p, live: { stars: r.stargazers_count, language: r.language, archived: r.archived } }] : [];
  });
  return { projects, publicRepoCount: repos.length };
}
