import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { OPEN_SOURCE_PROJECTS, repoUrl } from './open-source-projects';

describe('open source projects list', () => {
  it('has unique repositories with complete entries', () => {
    const repos = OPEN_SOURCE_PROJECTS.map((p) => p.repo);
    assert.equal(new Set(repos).size, repos.length);
    for (const p of OPEN_SOURCE_PROJECTS) {
      assert.match(p.repo, /^[A-Za-z0-9._-]+$/);
      assert.ok(p.name.trim() && p.description.trim(), `${p.repo} needs a name and description`);
      assert.ok(p.tags.length > 0, `${p.repo} needs at least one tag`);
      assert.ok(!p.description.includes('TODO'), `${p.repo} has placeholder copy`);
    }
  });

  it('fits page titles and descriptions into a search result', () => {
    for (const p of OPEN_SOURCE_PROJECTS) {
      assert.ok(p.kind.trim(), `${p.repo} needs a kind`);
      const title = `${p.name}: ${p.kind} - sodops.uz`;
      assert.ok(title.length <= 60, `${title.length} characters: ${title}`);
      assert.ok(p.description.length <= 160, `${p.repo}: description has ${p.description.length} characters`);
    }
  });

  it('builds github.com/sodops repository URLs', () => {
    assert.equal(repoUrl({ repo: 'wallctl' }), 'https://github.com/sodops/wallctl');
  });
});

import { mergeWithGitHub } from './open-source-projects';

describe('mergeWithGitHub', () => {
  const curated = [
    { repo: 'wallctl', name: 'wallctl', kind: 'k', description: 'd', short: '', tags: ['Bash'] },
    { repo: 'AI-Home', name: 'AI HOME', kind: 'k', description: 'd', short: '', tags: ['Python'] },
  ];
  const repo = (name: string, extra: Partial<{ fork: boolean; stargazers_count: number }> = {}) => ({
    name,
    stargazers_count: 3,
    language: 'Python',
    archived: false,
    fork: false,
    ...extra,
  });

  it('keeps the curated list untouched when GitHub is unavailable', () => {
    const view = mergeWithGitHub(curated, null);
    assert.equal(view.projects.length, 2);
    assert.equal(view.projects[0].live, null);
    assert.equal(view.publicRepoCount, null);
  });

  it('adds live data, matches names case-insensitively and drops repos that are gone', () => {
    const view = mergeWithGitHub(curated, [repo('ai-home', { stargazers_count: 5 }), repo('fork', { fork: true }), repo('other')]);
    assert.deepEqual(view.projects.map((p) => p.repo), ['AI-Home']);
    assert.deepEqual(view.projects[0].live, { stars: 5, language: 'Python', archived: false });
    assert.equal(view.publicRepoCount, 3, 'matches the count GitHub shows on the profile');
  });
});

import { OPEN_SOURCE_PROJECTS as ALL, projectPath } from './open-source-projects';

describe('project pages', () => {
  it('gives every project its own address and a page', () => {
    const paths = ALL.map(projectPath);
    assert.equal(new Set(paths).size, paths.length);
    for (const p of ALL) {
      assert.match(projectPath(p), /^\/projects\/[a-z0-9-]+$/);
      const page = `src/work${projectPath(p)}.html`;
      assert.ok(existsSync(page), `${p.repo} needs ${page}`);
    }
  });
});
