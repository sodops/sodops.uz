import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

// The commit each code window was copied from. A window copied from a newer commit changes its line here.
const COPIED_FROM: Record<string, string> = {
  'sodops.uz': 'eaf49f3130a709fa183605a14115e7e3dcdd6d4f',
  'AI-Home': 'df01585f35766e5e06bf75320bef0ba5e08deb6a',
  'wallctl': 'abe4dc1079033f5dcf35e5654c407e553cc2258d',
  'anki-formatter': 'fc4810b82ef50251dad65f094993488d8166781a',
  'nix-flake-gnome': '3c82ff82063ad55f12916a735b2d055f80786d0a',
  'wpe': 'c8296f68454241d50723377ede510700a35d7b07',
  'talim': '75b2dd5dabbfb72b0f09cbc0f8c1c53c08df2669',
  'nm2vbot': 'bc2736963f40cd4ddafa28ed75cdb7cc4e8dba23',
};

it('links with line numbers name the commit their window was copied from', () => {
  const html = readdirSync('src/work', { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.html'))
    .map((f) => readFileSync(`src/work/${f}`, 'utf8'))
    .join('');
  const links = [...html.matchAll(/https:\/\/github\.com\/sodops\/([^/"]+)\/blob\/([^/"]+)\/[^"]*#L\d+/g)];
  assert.ok(links.length > 0);
  for (const [url, repo, ref] of links) assert.equal(ref, COPIED_FROM[repo], url);
});
