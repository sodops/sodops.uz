import fs from 'node:fs';
import path from 'node:path';

/**
 * Validates public content safety before production indexing is turned on.
 * RFC 9116 security.txt and public pages must NOT contain TODO(sodiq) placeholders
 * when SITE_INDEXING is 'on'.
 */
export function checkPublicSafetyGuards(
  rootDir: string = process.cwd(),
  siteIndexingEnv: string = process.env.SITE_INDEXING || 'off'
): { passed: boolean; violations: Array<{ file: string; line: number; text: string }> } {
  const isIndexingOn = siteIndexingEnv.toLowerCase() === 'on';
  const violations: Array<{ file: string; line: number; text: string }> = [];

  // Everything a visitor can read: pages, page texts and the strings behind them.
  const targets = [
    'public/.well-known/security.txt',
    'src/lib/site-content.ts',
    'src/lib/strings.ts',
    'src/lib/open-source-projects.ts',
    ...['src/pages', 'src/work', 'src/layouts', 'src/components'].flatMap((dir) =>
      fs.existsSync(path.join(rootDir, dir))
        ? fs.readdirSync(path.join(rootDir, dir), { recursive: true }).map((f) => path.join(dir, String(f)))
        : []
    ),
  ].map((file) => path.join(rootDir, file));

  for (const filePath of targets) {
    if (!fs.statSync(filePath, { throwIfNoEntry: false })?.isFile()) continue;
    const content = fs.readFileSync(filePath, 'utf-8');
    const lines = content.split('\n');

    lines.forEach((line, index) => {
      if (line.includes('TODO(sodiq)')) {
        violations.push({
          file: path.relative(rootDir, filePath),
          line: index + 1,
          text: line.trim(),
        });
      }
    });
  }

  const passed = !isIndexingOn || violations.length === 0;
  return { passed, violations };
}
