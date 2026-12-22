import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderAndSanitizeMarkdown } from './markdown';

// The function the editor runs in the browser, taken from its file.
const source = readFileSync(new URL('../../public/admin.js', import.meta.url), 'utf8').match(
  /^( *)function slugify[\s\S]*?^\1}$/m
)![0];
const slugify = new Function(`${source}; return slugify;`)() as (input: string) => string;

describe('Admin Post Lifecycle: Slug Generation & Uzbek/Cyrillic Transliteration', () => {
  it('correctly transliterates Uzbek words with o‘ and g‘ apostrophes', () => {
    assert.equal(slugify('O‘zbekiston tarixi'), 'ozbekiston-tarixi');
    assert.equal(slugify('G‘alaba va o‘sish sari'), 'galaba-va-osish-sari');
    assert.equal(slugify("Ko'chmas mulk va yo'l"), 'kochmas-mulk-va-yol');
    assert.equal(slugify('G’ildirak va o’rmon'), 'gildirak-va-ormon');
  });

  it('correctly transliterates Cyrillic text to Latin slugs', () => {
    assert.equal(slugify('Ўзбекистон Республикаси'), 'ozbekiston-respublikasi');
    assert.equal(slugify('Тошкент шаҳри инфратузилмаси'), 'toshkent-shahri-infratuzilmasi');
    assert.equal(slugify('Булутли технологиялар ва дастурлаш'), 'bulutli-texnologiyalar-va-dasturlash');
  });

  it('handles mixed alphanumeric, punctuation, and whitespace', () => {
    assert.equal(slugify('  Deploying Astro on Cloudflare Workers (v2.0)!  '), 'deploying-astro-on-cloudflare-workers-v20');
    assert.equal(slugify('k3s & docker --- a complete guide'), 'k3s-docker-a-complete-guide');
  });
});

describe('Admin Post Lifecycle: Long Post Benchmark & CPU Budget', () => {
  it('benchmarks rendering a 10,000-word technical post', async () => {
    const codeSnippet = '```typescript\nconst x: number = 42;\nconsole.log(x);\n```\n';
    const paragraphs = Array.from({ length: 100 }, (_, i) =>
      `## Section ${i + 1}\nThis is a long technical paragraph discussing distributed databases, edge compute, SQLite replication, and high throughput streaming systems. `.repeat(10) +
      '\n\n' + codeSnippet
    ).join('\n\n');

    const totalWords = paragraphs.split(/\s+/).length;
    assert.ok(totalWords >= 10000, `Expected >= 10,000 words, got ${totalWords}`);

    const startTime = performance.now();
    const html = await renderAndSanitizeMarkdown(paragraphs);
    const durationMs = performance.now() - startTime;

    assert.ok(html.length > 50000);
    assert.ok(html.includes('<h2 id="section-1">Section 1</h2>'));
    assert.ok(html.includes('class="language-typescript"'));
    assert.ok(html.includes('class="hljs-keyword"'));

    // Even in local Node testing, unified AST rendering of 10k words with 100 highlighted snippets is fast
    console.log(`[Benchmark] 10,000-word post markdown render duration: ${durationMs.toFixed(2)}ms`);
    // CI wall-clock timings vary under parallel load; prevent only gross regressions.
    // This is not a measurement of Cloudflare Worker CPU time.
    assert.ok(durationMs < 2000, `Markdown rendering regression: ${durationMs}ms`);
  });
});
