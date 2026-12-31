// Put the built gallery under the built docs, so one upload publishes both: the docs at
// `/webnubs/`, the gallery and its editor at `/webnubs/gallery/`.
import { cpSync, existsSync, rmSync } from 'node:fs';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const SITE = at('../.vitepress/dist');
const GALLERY = at('../../apps/gallery/dist');

for (const [folder, command] of [
  [SITE, 'pnpm --filter @webnubs/docs site:build'],
  [GALLERY, 'pnpm turbo run build --filter=@webnubs/gallery...'],
]) {
  if (existsSync(`${folder}/index.html`)) continue;
  process.stderr.write(`There is no build at ${folder}. Run \`${command}\` first.\n`);
  process.exit(1);
}

rmSync(`${SITE}/gallery`, { recursive: true, force: true });
cpSync(GALLERY, `${SITE}/gallery`, { recursive: true });
process.stdout.write(`assembled: ${SITE}, with the gallery at gallery/\n`);
