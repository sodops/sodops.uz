export interface PublicRepository {
  id: number;
  name: string;
  html_url: string;
  description: string | null;
  language: string | null;
  topics: string[];
  stargazers_count: number;
  fork: boolean;
  archived: boolean;
}

const API_ORIGIN = 'https://api.github.com';

export interface GitHubFetchOptions {
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}

function getProfileLogin(profileUrl: string): string {
  const url = new URL(profileUrl);
  const match = url.pathname.match(/^\/([A-Za-z0-9-]+)\/?$/);

  if (url.origin !== 'https://github.com' || !match || url.search || url.hash) {
    throw new Error('GitHub profile URL must point to a public user profile.');
  }

  return match[1];
}

function parseRepository(value: unknown): PublicRepository {
  if (!value || typeof value !== 'object') {
    throw new Error('GitHub API returned an invalid repository.');
  }

  const repo = value as Record<string, unknown>;
  const url = typeof repo.html_url === 'string' ? new URL(repo.html_url) : null;

  if (
    !Number.isInteger(repo.id) ||
    typeof repo.name !== 'string' ||
    !url ||
    url.origin !== 'https://github.com' ||
    typeof repo.stargazers_count !== 'number' ||
    typeof repo.fork !== 'boolean' ||
    typeof repo.archived !== 'boolean' ||
    !(repo.description === null || typeof repo.description === 'string') ||
    !(repo.language === null || typeof repo.language === 'string') ||
    !Array.isArray(repo.topics) ||
    !repo.topics.every((topic) => typeof topic === 'string')
  ) {
    throw new Error('GitHub API returned an invalid repository.');
  }

  return {
    id: repo.id as number,
    name: repo.name,
    html_url: url.toString(),
    description: repo.description,
    language: repo.language,
    topics: repo.topics,
    stargazers_count: repo.stargazers_count,
    fork: repo.fork,
    archived: repo.archived,
  };
}

export async function getPublicRepositories(
  profileUrl: string,
  { fetchFn = fetch, timeoutMs = 8000 }: GitHubFetchOptions = {}
): Promise<PublicRepository[]> {
  const login = getProfileLogin(profileUrl);
  const repositories: PublicRepository[] = [];

  for (let page = 1; ; page += 1) {
    const url = new URL(`/users/${login}/repos`, API_ORIGIN);
    url.searchParams.set('type', 'owner');
    url.searchParams.set('sort', 'updated');
    url.searchParams.set('per_page', '100');
    url.searchParams.set('page', String(page));

    const response = await fetchFn(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        // GitHub rejects API requests without a User-Agent; Workers fetch sends none.
        'User-Agent': 'sodops.uz',
      },
      signal: AbortSignal.timeout(timeoutMs),
      // Cloudflare edge cache: one GitHub call per hour per colo keeps us far
      // below the 60 requests/hour unauthenticated limit. Ignored outside Workers.
      // Errors are not cached, or one rate-limited reply would hide GitHub data for an hour.
      cf: { cacheTtlByStatus: { '200-299': 3600, '300-599': -1 }, cacheEverything: true },
    } as RequestInit);

    if (!response.ok) {
      throw new Error(`GitHub API request failed with HTTP ${response.status}.`);
    }

    const body: unknown = await response.json();
    if (!Array.isArray(body)) {
      throw new Error('GitHub API returned an invalid repository list.');
    }

    repositories.push(...body.map(parseRepository));

    const nextLink = response.headers
      .get('Link')
      ?.match(/<([^>]+)>;\s*rel="next"/)?.[1];

    if (!nextLink) return repositories;

    const nextUrl = new URL(nextLink);
    const nextPage = Number(nextUrl.searchParams.get('page'));
    if (
      nextUrl.origin !== API_ORIGIN ||
      nextUrl.pathname !== `/users/${login}/repos` ||
      nextPage !== page + 1
    ) {
      throw new Error('GitHub API returned an invalid pagination link.');
    }
  }
}
