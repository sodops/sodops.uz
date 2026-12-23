import { strings } from './strings';
import { SITE_COPY } from './site-content';
import { projectPath, repoUrl, type OpenSourceProject } from './open-source-projects';

const SITE = 'https://sodops.uz';
const PERSON_ID = `${SITE}/#person`;
const url = (path: string) => new URL(path, SITE).toString();

const author = { '@type': 'Person', '@id': PERSON_ID, name: strings.site.author, url: url('/') };

// Tags also name frameworks and tools; only these are programming languages.
const LANGUAGES = new Set(['Bash', 'JavaScript', 'Nix', 'Python', 'TypeScript']);

/** JSON for a script element: `<` is escaped so that no text can close the element. */
function jsonLd(...graph: object[]): string {
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

function breadcrumbs(...trail: { name: string; path: string }[]) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: trail.map(({ name, path }, i) => ({ '@type': 'ListItem', position: i + 1, name, item: url(path) })),
  };
}

export function homeJsonLd(): string {
  return jsonLd(
    {
      '@type': 'WebSite',
      '@id': `${SITE}/#website`,
      name: strings.site.name,
      alternateName: 'sodops',
      url: url('/'),
      inLanguage: 'en',
      publisher: { '@id': PERSON_ID },
    },
    {
      ...author,
      alternateName: 'sodops',
      jobTitle: 'DevOps developer',
      description: 'DevOps developer and AI student in Tashkent.',
      sameAs: [strings.site.github, strings.site.telegram, strings.site.linkedin],
      address: { '@type': 'PostalAddress', addressLocality: 'Tashkent', addressCountry: 'UZ' },
    }
  );
}

/** The edit date as ISO 8601, or undefined when the post has not changed since it was published. */
export function modifiedTime(updatedAt: string | null | undefined, published: Date): string | undefined {
  const updated = new Date(updatedAt || NaN);
  return updated > published ? updated.toISOString() : undefined;
}

export function postJsonLd(post: {
  slug: string;
  title: string;
  excerpt: string;
  publishedTime: string;
  modifiedTime?: string;
  tags: string[];
}): string {
  const path = `/blog/${post.slug}`;
  return jsonLd(
    {
      '@type': 'BlogPosting',
      headline: post.title,
      description: post.excerpt,
      url: url(path),
      mainEntityOfPage: url(path),
      image: url('/og.png'),
      datePublished: post.publishedTime,
      dateModified: post.modifiedTime,
      inLanguage: 'en',
      author,
      keywords: post.tags.join(', '),
    },
    breadcrumbs({ name: SITE_COPY['blog.title'], path: '/blog' }, { name: post.title, path })
  );
}

export function projectJsonLd(project: OpenSourceProject, image: string): string {
  const path = projectPath(project);
  const languages = project.tags.filter((tag) => LANGUAGES.has(tag));
  return jsonLd(
    {
      '@type': 'SoftwareSourceCode',
      name: project.name,
      description: project.description,
      url: url(path),
      image: url(image),
      codeRepository: repoUrl(project),
      programmingLanguage: languages.length ? languages : undefined,
      author,
    },
    breadcrumbs({ name: SITE_COPY['projects.title'], path: '/projects' }, { name: project.name, path })
  );
}
