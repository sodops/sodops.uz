/**
 * Public GitHub repositories shown in the "Open source" section of /projects.
 *
 * These are code projects, not monitored services, so they live here instead of
 * the D1 `projects` table (which drives the cron uptime checks). Descriptions are
 * taken from each repository's own README; do not add claims the repo doesn't make.
 */
export interface OpenSourceProject {
  /** Repository name under github.com/sodops */
  repo: string;
  /** Display name (the README title when it differs from the repo name) */
  name: string;
  description: string;
  /** One line for the home page */
  short: string;
  tags: string[];
  /** Public address of the running app */
  app?: string;
  study?: ProjectStudy;
}

/** The project's own page. Every sentence must be checkable in the repository. */
export interface ProjectStudy {
  /** The problem, in the words of somebody who has it */
  problem: string;
  steps: { title: string; body: string }[];
  /** What it does not do */
  limit: string;
}

export const GITHUB_USER = 'sodops';

/** The first three open the home page. */
export const OPEN_SOURCE_PROJECTS: OpenSourceProject[] = [
  {
    repo: 'AI-Home',
    name: 'AI HOME',
    description:
      'Self-hosted monitoring stack for a cloud server: Prometheus, Grafana, Loki, Alertmanager and exporters, plus a local Python anomaly monitor with rule-based recommendations.',
    short: 'Server monitoring that learns what normal looks like, then flags what is not.',
    tags: ['Prometheus', 'Grafana', 'Loki', 'Docker Compose', 'Python'],
    study: {
      problem: 'A fixed limit such as "CPU over 90%" misses a server that is acting strangely at 40%. It also keeps firing on a server that is always busy.',
      steps: [
        { title: 'Collect', body: 'Prometheus reads the server, its containers and network devices. Loki collects the logs. The stack is one Docker Compose file, and Prometheus, Loki and Alertmanager listen only on the machine itself.' },
        { title: 'Learn what is normal', body: 'A Python service keeps a moving average and spread for CPU, memory, disk, network and errors, and for how quickly each one changes.' },
        { title: 'Score the difference', body: 'Each reading is scored by how far it sits from normal. Signals that move together score higher. From 1.8 it is a warning, from 4.2 it is critical.' },
        { title: 'Say what to look at', body: 'The alert names the likely cause and the busiest process, and goes to Telegram with a pause between messages. The rules run locally; a cloud language model is optional.' },
        { title: 'Survive a crash', body: 'State goes to a temporary file first and is swapped in under a lock, so a crash cannot leave half a file. A script checks that the latest backup can really be unpacked.' },
      ],
      limit: 'The model keeps learning, so a problem that lasts long enough slowly becomes normal. You can see it in the demo: the band climbs to meet the load. For that reason the stack also has plain Prometheus alerts for a service that is down, high memory and high CPU load.',
    },
  },
  {
    repo: 'sodops.uz',
    name: 'sodops.uz',
    description:
      'This site: Astro on Cloudflare Workers with a D1 database, scheduled uptime checks, a small editor for posts and a pipeline that tests in a real browser before it deploys.',
    short: 'This site. It checks itself every five minutes and shows the result.',
    tags: ['Astro', 'TypeScript', 'Cloudflare Workers', 'D1', 'GitHub Actions'],
    study: {
      problem: 'A site that says "I run servers" should be able to show it. This one checks itself and publishes the answers, failures included.',
      steps: [
        { title: 'Serve from the edge', body: 'The pages are rendered by a Cloudflare Worker and cached near the visitor. Publishing a post clears only the pages it appears on.' },
        { title: 'Check every five minutes', body: 'A scheduled job requests each site, and stores the status and the time it took in a D1 database. The lines above come from there.' },
        { title: 'Test before release', body: 'A push runs the linter, the unit tests, the type check and a real browser. Only then does it deploy, and the live site is checked again.' },
        { title: 'Keep previews apart', body: 'A preview of a change has no access to the live database or the admin area, which sits behind Cloudflare Access.' },
      ],
      limit: 'The checks run on the same platform as the site. If Cloudflare itself is down, they cannot record it.',
    },
  },
  {
    repo: 'wallctl',
    name: 'wallctl',
    description:
      'Live video wallpapers for the niri Wayland compositor: a GTK4 / libadwaita app with tray icon, battery-aware playback and a Steam Workshop browser.',
    short: 'Plays video as the desktop wallpaper on Linux. On battery it can hold one still frame.',
    tags: ['Bash', 'Python', 'GTK4', 'Wayland'],
    study: {
      problem: 'A video wallpaper looks good and drains a laptop. It can also play sound over your work, and start loud after a reboot.',
      steps: [
        { title: 'Follow the power source', body: 'The script checks for mains power or battery. On battery it stops the video and shows one frame, cut out with ffmpeg and kept in a cache.' },
        { title: 'Stay quiet', body: 'Sound goes off while another window has focus, using niri\'s own messages. After a reboot it always starts muted.' },
        { title: 'One command underneath', body: 'The GTK4 window and the tray icon call the same Bash command that works in a terminal, so all three behave the same.' },
        { title: 'Keep the key private', body: 'The Steam Workshop tab needs an API key. It is written to a file only the owner can read, never to the repository.' },
      ],
      limit: 'It is made for the niri compositor on Ubuntu and Debian. Other wlroots compositors can play the video, but muting by focus needs niri.',
    },
  },
  {
    repo: 'anki-formatter',
    name: 'AnkiFlow',
    description:
      'Flashcard learning platform built around the SM-2 spaced repetition algorithm, with Supabase authentication and cloud sync across devices.',
    short: 'Flashcards that wait longer each time you remember them.',
    tags: ['Next.js', 'TypeScript', 'Supabase', 'PostgreSQL'],
    app: 'https://anki-formatter.vercel.app',
    study: {
      problem: 'Reviewing every card every day wastes time on the ones you know. Leaving it to chance loses the ones you do not.',
      steps: [
        { title: 'Space the reviews', body: 'The SM-2 algorithm moves a card further away each time you remember it, and brings it back at once when you forget.' },
        { title: 'Work offline', body: 'Cards are kept in the browser and synced to Supabase two seconds after the last change.' },
        { title: 'Separate the users', body: 'Row-level security in PostgreSQL decides who can read a row, so the rule holds even if the interface has a mistake.' },
        { title: 'Move cards in and out', body: 'It reads text, CSV, Word files and Google Docs, and exports to Anki\'s own format.' },
      ],
      limit: 'The app needs an account. The cards above run the same scheduling rules without one.',
    },
  },
  {
    repo: 'nix-flake-gnome',
    name: 'NixOS configuration',
    description:
      'Modular, reproducible NixOS setup managed with Nix Flakes and Home Manager: GNOME desktop, Zsh with Starship, ZRAM swap and automatic garbage collection.',
    short: 'My whole desktop written down as code, so it can be rebuilt.',
    tags: ['Nix', 'NixOS', 'Home Manager'],
    study: {
      problem: 'Setting up a Linux computer by hand takes days, and nobody remembers every step the second time.',
      steps: [
        { title: 'Write it down', body: 'The system, the desktop and the shell are modules in one repository. One command applies them.' },
        { title: 'Pin the versions', body: 'A lock file records the exact version of every input, so a rebuild next month gives the same system.' },
        { title: 'Split by purpose', body: 'Core, network, desktop and programs are separate from the settings of the user, which Home Manager handles.' },
      ],
      limit: 'The hardware file belongs to one computer. A new machine needs its own before the first build.',
    },
  },
  {
    repo: 'nm2vbot',
    name: 'Audio to Voice Bot',
    description:
      'Telegram bot that converts MP3, WAV and M4A files into voice messages with FFmpeg, trims files longer than 60 seconds and keeps user statistics in MongoDB.',
    short: 'A Telegram bot that turns an audio file into a voice message.',
    tags: ['TypeScript', 'Node.js', 'MongoDB', 'FFmpeg', 'Docker'],
    study: {
      problem: 'Telegram shows a music file as a file. A voice message plays in place, at any speed, without a download.',
      steps: [
        { title: 'Take the file', body: 'The bot accepts an audio file and answers at once that it is working on it.' },
        { title: 'Convert it', body: 'FFmpeg turns it into the format Telegram uses for voice: mono Opus at 48 kHz. Anything longer than 60 seconds is cut, and the bot says so.' },
        { title: 'Clean up', body: 'Both temporary files are deleted after sending. The project ships with a Dockerfile and a Compose file.' },
      ],
      limit: 'The 60-second limit is fixed in the code. The bot speaks Uzbek only.',
    },
  },
  {
    repo: 'wpe',
    name: 'WPE',
    description:
      'Command-line manager for linux-wallpaperengine with favorites, history, presets, performance stats and systemd autostart.',
    short: 'Controls Wallpaper Engine on Linux from the command line.',
    tags: ['Bash', 'systemd', 'Linux'],
    study: {
      problem: 'linux-wallpaperengine shows Steam wallpapers on Linux, but it has to be started by hand with a long command.',
      steps: [
        { title: 'Short commands', body: 'start, stop, toggle, favourites, history and presets, all from one Bash script.' },
        { title: 'One change at a time', body: 'A lock with a timeout stops two commands from starting two wallpapers.' },
        { title: 'Explain a failure', body: 'After starting it checks that the process is still alive. If not, it prints the last lines of the log and what to check.' },
        { title: 'Start with the computer', body: 'A systemd service brings the wallpaper back after a reboot.' },
      ],
      limit: 'It controls linux-wallpaperengine and needs it installed.',
    },
  },
  {
    repo: 'talim',
    name: 'EduSpace',
    description:
      'Online learning platform: course catalog, YouTube-based video lessons, quizzes and a PDF certificate for passing with 80% or more.',
    short: 'Video lessons, a quiz, and a certificate for passing with 80%.',
    tags: ['React', 'Vite', 'Tailwind CSS', 'Zustand'],
    study: {
      problem: 'A course is easy to start and easy to leave. A test at the end gives a reason to finish.',
      steps: [
        { title: 'Browse', body: 'A catalogue with search and categories, and a page for each course with its plan.' },
        { title: 'Learn', body: 'Lessons play from YouTube, and the dashboard keeps the progress.' },
        { title: 'Prove it', body: 'A quiz closes the course. From 80% the browser makes a PDF certificate.' },
      ],
      limit: 'It is a prototype: the courses, teachers and accounts are sample data.',
    },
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
