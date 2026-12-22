import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  renderAndSanitizeMarkdown,
  calculateReadingTimeMinutes,
  extractHeadings,
} from './markdown';

describe('Markdown Processing & Sanitization', () => {
  it('strictly strips <script> tags and malicious payloads', async () => {
    const input = '# Title\n\n<script>alert("xss")</script>\n\nSafe paragraph.';
    const output = await renderAndSanitizeMarkdown(input);

    assert.ok(!output.includes('<script>'), 'Must not contain <script>');
    assert.ok(!output.includes('alert("xss")'), 'Must not contain script payload');
    assert.ok(output.includes('<p>Safe paragraph.</p>'), 'Must preserve safe paragraph');
  });

  it('strictly strips javascript: pseudo-protocols in links', async () => {
    const input = '[Click Here](javascript:alert("pwned"))';
    const output = await renderAndSanitizeMarkdown(input);

    assert.ok(!output.includes('javascript:'), 'Must not contain javascript: URL');
    assert.ok(
      !output.includes('href="javascript'),
      'Must strip javascript: href attribute'
    );
  });

  it('strictly strips inline event handlers (onerror, onload, onclick)', async () => {
    const input = '<img src="invalid.jpg" onerror="alert(1)" onload="alert(2)" />';
    const output = await renderAndSanitizeMarkdown(input);

    assert.ok(!output.includes('onerror='), 'Must not contain onerror handler');
    assert.ok(!output.includes('onload='), 'Must not contain onload handler');
  });

  it('safely renders code blocks with syntax highlighting classes', async () => {
    const input = '```typescript\nconst greeting: string = "hello";\n```';
    const output = await renderAndSanitizeMarkdown(input);

    assert.ok(
      output.includes('<code class="language-typescript">'),
      'Must contain language code class'
    );
    assert.ok(
      output.includes('<span class="hljs-keyword">const</span>'),
      'Must contain hljs syntax span'
    );
  });

  it('correctly calculates reading time', () => {
    const text = 'word '.repeat(500); // 500 words ~ 3 minutes
    const time = calculateReadingTimeMinutes(text);
    assert.equal(time, 3);
  });

  it('contents links use the ids the headings really have', async () => {
    const headings = extractHeadings(
      await renderAndSanitizeMarkdown(
        [
          '# H1', '## CI & CD', '### `a < b` in **bold**', '## Setup', '## Setup', '## Сервер ҳолати',
          '```bash', '## not a heading', '```', 'Note[^1]', '', '[^1]: a footnote',
        ].join('\n\n')
      )
    );
    assert.deepEqual(headings, [
      { depth: 2, text: 'CI & CD', slug: 'ci--cd' },
      { depth: 3, text: 'a < b in bold', slug: 'a--b-in-bold' },
      { depth: 2, text: 'Setup', slug: 'setup' },
      { depth: 2, text: 'Setup', slug: 'setup-1' },
      { depth: 2, text: 'Сервер ҳолати', slug: 'сервер-ҳолати' },
    ]);
  });

  it('renders heading ids matching TOC anchors without user-content- prefix', async () => {
    const markdown = '## Architecture Overview\n\n[Jump to Architecture](#architecture-overview)';
    const output = await renderAndSanitizeMarkdown(markdown);
    const headings = extractHeadings(output);

    // Verify heading id is clean and matches TOC slug
    assert.equal(headings[0].slug, 'architecture-overview');
    assert.ok(
      output.includes('<h2 id="architecture-overview">Architecture Overview</h2>'),
      'Heading id must match TOC anchor slug without user-content- prefix'
    );
    assert.ok(
      !output.includes('user-content-architecture-overview'),
      'Must not contain user-content- prefix'
    );
    assert.ok(
      output.includes('<a href="#architecture-overview">Jump to Architecture</a>'),
      'Anchor href must match heading id'
    );
  });
});
