// Centralized UI strings for sodops.uz
// Structured to easily allow adding Uzbek (uz) translations in the future.

export const strings = {
  site: {
    name: 'sodops.uz',
    author: 'Sodiq',
    title: 'Sodiq - DevOps Engineer & AI Student',
    description:
      'DevOps-oriented developer and AI student based in Tashkent, Uzbekistan. Building fast, minimal infrastructure and systems.',
    location: 'Tashkent, Uzbekistan',
    domain: 'sodops.uz',
    email: 'me@sodops.uz',
    github: 'https://github.com/sodops',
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
  home: {
    greeting: "Hi, I'm Sodiq.",
    headline: 'I do DevOps in Tashkent.',
    bioLine1: 'DevOps-oriented developer and AI student based in Tashkent, Uzbekistan.',
    bioLine2:
      'I build and automate systems with Docker, Kubernetes (k3s), Prometheus, Grafana, Loki, Cloudflare, and DigitalOcean.',
    bioLine3:
      'Passionate about minimal, fast web architecture, edge compute, and reliable observability.',
    nowTeaser: 'Improving delivery automation, observability, and this site.',
    nowLinkText: 'See what I am doing now',
    latestPosts: 'Latest from the blog',
    allPosts: 'All posts',
    featuredProjects: 'Featured Projects',
    allProjects: 'All projects',
  },
  blog: {
    title: 'Writing',
    description: 'Notes on DevOps, infrastructure, edge architecture, and AI.',
    readingTime: 'min read',
    publishedOn: 'Published on',
    tags: 'Tags',
    tableOfContents: 'Table of Contents',
    sharePost: 'Share post',
    copiedLink: 'Link copied!',
    prevPost: 'Previous',
    nextPost: 'Next',
    backToBlog: '← Back to all posts',
    noPostsYet: 'No published posts yet. Check back soon!',
  },
  projects: {
    title: 'Projects',
    description: 'Websites, infrastructure services, and tools I maintain.',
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
    title: 'Uses',
    description: 'The tools and infrastructure behind my projects and experiments.',
  },
  now: {
    title: 'Now',
    description: 'What I am focused on right now.',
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
    backHome: '← Back to home',
  },
} as const;

export type Strings = typeof strings;
