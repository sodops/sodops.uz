import test from 'node:test';
import assert from 'node:assert/strict';
import { OPEN_SOURCE_PROJECTS } from './open-source-projects';
import { homeJsonLd, modifiedTime, postJsonLd, projectJsonLd } from './structured-data';

const graph = (json: string) => JSON.parse(json)['@graph'];
const post = { slug: 'a', title: 'A', excerpt: 'B', publishedTime: '2026-10-02T14:30:00.000Z', tags: ['d1', 'r2'] };

test('home: the site is published by the person, who is no engineer', () => {
  const [site, person] = graph(homeJsonLd());
  assert.equal(site.publisher['@id'], person['@id']);
  assert.equal(person['@id'], 'https://sodops.uz/#person');
  assert.equal(person.address.addressCountry, 'UZ');
  assert.doesNotMatch(homeJsonLd(), /engineer/i);
});

test('post: text cannot close the script element and survives unchanged', () => {
  const title = '</script><script>alert(1)</script>';
  const json = postJsonLd({ ...post, title });
  assert.ok(!json.includes('<'));
  const [article, trail] = graph(json);
  assert.equal(article.headline, title);
  assert.equal(article.image, 'https://sodops.uz/og.png');
  assert.equal(article.author['@id'], 'https://sodops.uz/#person');
  assert.ok(!('dateModified' in article));
  assert.deepEqual(trail.itemListElement.map((i: { item: string }) => i.item), ['https://sodops.uz/blog', 'https://sodops.uz/blog/a']);
  assert.equal(trail.itemListElement[0].name, 'Writing');
});

test('modifiedTime: only a valid date later than the publication counts', () => {
  const published = new Date(post.publishedTime);
  assert.equal(modifiedTime('2026-11-01T00:00:00.000Z', published), '2026-11-01T00:00:00.000Z');
  for (const value of [post.publishedTime, '2026-01-01T00:00:00.000Z', 'nonsense', '', null, undefined]) {
    assert.equal(modifiedTime(value, published), undefined);
  }
});

test('project: only real languages are named', () => {
  const code = (repo: string) => graph(projectJsonLd(OPEN_SOURCE_PROJECTS.find((p) => p.repo === repo)!, '/og/x.png'))[0];
  assert.deepEqual(code('AI-Home').programmingLanguage, ['Python']);
  assert.ok(!('programmingLanguage' in code('talim')));
  assert.equal(code('AI-Home').codeRepository, 'https://github.com/sodops/AI-Home');
  assert.equal(code('AI-Home').image, 'https://sodops.uz/og/x.png');
});
