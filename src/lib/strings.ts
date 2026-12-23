// Centralized UI strings for sodops.uz
// Structured to easily allow adding Uzbek (uz) translations in the future.
// `title` and `description` of a page are its <title> and meta description; the visible heading and lead are in site-content.ts.

export const strings = {
  site: {
    name: 'sodops.uz',
    author: 'Sodiq',
    title: 'Sodiq (sodops): DevOps developer and AI student in Tashkent',
    description:
      'DevOps developer and AI student in Tashkent, Uzbekistan. I run servers, set up monitoring, automate releases and build small Linux tools.',
    ogImageAlt: 'I run servers and build Linux tools. Sodiq, DevOps developer in Tashkent, sodops.uz',
    feedTitle: 'Writing by Sodiq (sodops.uz)',
    location: 'Tashkent, Uzbekistan',
    domain: 'sodops.uz',
    email: 'me@sodops.uz',
    github: 'https://github.com/sodops',
    telegram: 'https://t.me/sodops',
    linkedin: 'https://www.linkedin.com/in/sodops',
  },
  nav: {
    blog: 'Blog',
    projects: 'Projects',
    uses: 'Uses',
    now: 'Now',
    admin: 'Admin',
    commandPalette: 'Command palette (Ctrl+K)',
    toggleTheme: 'Toggle theme',
    rss: 'RSS Feed',
  },
  blog: {
    title: 'Writing on DevOps, infrastructure and AI',
    description: 'Notes by Sodiq on DevOps, infrastructure, edge architecture and AI, such as deploying an Astro site on Cloudflare Workers with D1 and R2.',
    readingTime: 'min read',
    publishedOn: 'Published on',
    tags: 'Tags',
    tableOfContents: 'Table of Contents',
    sharePost: 'Share post',
    copiedLink: 'Link copied!',
    prevPost: 'Previous',
    nextPost: 'Next',
    backToBlog: 'Back to all posts',
    noPostsYet: 'No published posts yet. Check back soon!',
  },
  projects: {
    title: 'Projects: monitoring, Linux tools and web apps',
    description: 'Open source projects by Sodiq: server monitoring, Linux wallpaper tools, a NixOS setup, a Telegram bot and web apps, plus live uptime checks.',
    liveStatus: 'Live Status',
    uptime30d: '30-day uptime',
    latency: 'Latency',
    statusUp: 'Operational',
    statusDegraded: 'Degraded',
    statusDown: 'Outage',
    viewSite: 'Visit site',
    viewSource: 'Source code',
    openSourceTitle: 'Open source',
    openSourceDescription: 'Other things I have built, from tools for my own Linux desktop to full web apps. Code is public on GitHub.',
    allRepos: 'All repositories on GitHub',
    allReposCount: 'All {count} public repositories on GitHub',
    repoStars: 'GitHub stars',
    repoArchived: 'Archived',
  },
  uses: {
    title: 'Uses: Cloudflare, Astro, Docker and Linux',
    description: 'The tools Sodiq works with: Cloudflare Workers and D1, GitHub Actions, Astro, TypeScript, Playwright, Docker, k3s, Prometheus, Grafana and Loki.',
  },
  now: {
    title: 'Now: work, study and location',
    description: 'What Sodiq is doing now: working at Registan, a learning centre in Tashkent, studying artificial intelligence at TSUE and building his projects.',
    updated: 'Last updated',
  },
  footer: {
    license: 'CC BY-NC-SA 4.0',
    allRightsReserved: 'All rights reserved.',
  },
  common: {
    loading: 'Loading...',
    error: 'Something went wrong.',
    notFound: 'Page not found',
    backHome: 'Back to home',
  },
} as const;

export type Strings = typeof strings;
