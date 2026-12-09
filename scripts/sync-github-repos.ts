import { writeFile } from 'node:fs/promises';
import { getPublicRepositories } from '../src/lib/github';
import { strings } from '../src/lib/strings';

const repositories = await getPublicRepositories(strings.site.github);
const outputPath = new URL('../src/data/github-repos.json', import.meta.url);

await writeFile(outputPath, `${JSON.stringify(repositories, null, 2)}\n`);
console.log(`Saved ${repositories.length} repositories to ${outputPath.pathname}`);
