import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getPublicRepositories } from './github';

const profileUrl = 'https://github.com/sodops';

function repository(id: number, name: string) {
  return {
    id,
    name,
    html_url: `https://github.com/sodops/${name}`,
    description: `${name} description`,
    language: 'TypeScript',
    topics: ['astro'],
    stargazers_count: 2,
    fork: false,
    archived: false,
  };
}

describe('GitHub public repository listing', () => {
  it('fetches every repository page from the linked profile', async () => {
    const requestedUrls: string[] = [];
    const fetchMock: typeof fetch = async (input) => {
      const url = new URL(String(input));
      requestedUrls.push(url.toString());

      if (url.searchParams.get('page') === '1') {
        return new Response(JSON.stringify([repository(1, 'first')]), {
          headers: {
            Link: '<https://api.github.com/users/sodops/repos?type=owner&sort=updated&per_page=100&page=2>; rel="next"',
          },
        });
      }

      return new Response(JSON.stringify([repository(2, 'second')]));
    };

    const repositories = await getPublicRepositories(profileUrl, { fetchFn: fetchMock });

    assert.deepEqual(
      repositories.map((repo) => repo.name),
      ['first', 'second']
    );
    assert.equal(requestedUrls.length, 2);
    assert.equal(new URL(requestedUrls[0]).searchParams.get('per_page'), '100');
  });

  it('rejects invalid profile URLs, API errors, and unsafe repository links', async () => {
    await assert.rejects(
      getPublicRepositories('https://github.com/sodops/other'),
      /profile URL/
    );

    const errorResponse: typeof fetch = async () => new Response(null, { status: 403 });
    await assert.rejects(
      getPublicRepositories(profileUrl, { fetchFn: errorResponse }),
      /HTTP 403/
    );

    const unsafeRepoResponse: typeof fetch = async () =>
      new Response(
        JSON.stringify([{ ...repository(1, 'bad-link'), html_url: 'https://evil.example' }])
      );
    await assert.rejects(
      getPublicRepositories(profileUrl, { fetchFn: unsafeRepoResponse }),
      /invalid repository/
    );
  });
});
