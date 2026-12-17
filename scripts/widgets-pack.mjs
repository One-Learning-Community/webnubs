// Pack every public widget into a tarball for a server install, and write their pins.
//
//   pnpm widgets:pack                    every public widget under widgets/
//   pnpm widgets:pack flashcard mcq      only these (folder names under widgets/)
//
// Output goes to widget-packs/ (gitignored), emptied first so no stale tarball rides
// along: one .tgz per widget plus manifest.json, which records each tarball's sha512
// integrity value as npm writes it. The same table and the install commands are printed.
//
// It builds first, because `pnpm pack` does not build: a widget packed before its first
// build has no dist/ and installs as nothing. It packs with pnpm, never npm, because only
// pnpm rewrites `workspace:*` and `catalog:` specifiers into real versions.
//
// The integrity is computed here, on the machine that built the tarball. Pasting it into
// `webnubs:install --integrity` on the server is what proves the bytes arrived unchanged;
// running `webnubs:integrity` on the server instead only proves they install.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const WIDGETS = join(ROOT, 'widgets');
const OUT = join(ROOT, 'widget-packs');

function run(cmd, args, opts = {}) {
  return execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8', ...opts });
}

/** Widget folders that are packable: a package.json that is not private, and a grout.json. */
function findWidgets() {
  const found = [];
  const skipped = [];
  for (const dir of readdirSync(WIDGETS, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    const folder = join(WIDGETS, dir.name);
    const pkgPath = join(folder, 'package.json');
    if (!existsSync(pkgPath)) continue;
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
    if (pkg.private) skipped.push([dir.name, 'private']);
    else if (!existsSync(join(folder, 'grout.json'))) skipped.push([dir.name, 'no grout.json']);
    else found.push({ folder: dir.name, name: pkg.name, version: pkg.version });
  }
  return { found, skipped };
}

function integrityOf(file) {
  return `sha512-${createHash('sha512').update(readFileSync(file)).digest('base64')}`;
}

/** The commit packed from, and whether the packed widgets or the shared packages differ from it. */
function gitState(folders) {
  try {
    const commit = run('git', ['rev-parse', '--short', 'HEAD']).trim();
    const paths = ['packages', ...folders.map((f) => `widgets/${f}`)];
    const dirty = run('git', ['status', '--porcelain', '--', ...paths]).trim() !== '';
    return { commit, dirty };
  } catch {
    return { commit: null, dirty: null };
  }
}

const asked = process.argv.slice(2);
const { found, skipped } = findWidgets();
let widgets = found;
if (asked.length > 0) {
  const unknown = asked.filter((a) => !found.some((w) => w.folder === a));
  if (unknown.length > 0) {
    console.error(`widgets:pack: no public widget folder named ${unknown.join(', ')}.`);
    console.error(`Packable: ${found.map((w) => w.folder).join(', ')}`);
    process.exit(1);
  }
  widgets = found.filter((w) => asked.includes(w.folder));
}

console.log(`widgets:pack: building ${widgets.length} widget(s) and what they depend on`);
run('pnpm', ['exec', 'turbo', 'run', 'build', ...widgets.map((w) => `--filter=${w.name}`)], {
  stdio: 'inherit',
});

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const packed = [];
for (const w of widgets) {
  if (!existsSync(join(WIDGETS, w.folder, 'dist'))) {
    console.error(`widgets:pack: ${w.name} has no dist/ after the build; refusing to pack it.`);
    process.exit(1);
  }
  const out = run('pnpm', ['--filter', w.name, 'pack', '--json', '--pack-destination', OUT]);
  const { filename } = JSON.parse(out);
  packed.push({
    name: w.name,
    version: w.version,
    file: basename(filename),
    integrity: integrityOf(filename),
  });
}

const { commit, dirty } = gitState(widgets.map((w) => w.folder));
const manifest = {
  source: { commit, uncommittedChanges: dirty },
  widgets: packed,
};
const manifestPath = join(OUT, 'manifest.json');
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

// ── Screen ──
const w1 = Math.max(...packed.map((p) => p.name.length), 'widget'.length);
const w2 = Math.max(...packed.map((p) => p.version.length), 'version'.length);
console.log('');
console.log(`${'widget'.padEnd(w1)}  ${'version'.padEnd(w2)}  integrity`);
console.log(`${'-'.repeat(w1)}  ${'-'.repeat(w2)}  ${'-'.repeat(9)}`);
for (const p of packed) console.log(`${p.name.padEnd(w1)}  ${p.version.padEnd(w2)}  ${p.integrity}`);
if (skipped.length > 0 && asked.length === 0) {
  console.log(`\nSkipped: ${skipped.map(([f, why]) => `${f} (${why})`).join(', ')}`);
}
console.log(`\nFrom ${commit ?? 'an unknown commit'}${dirty ? ', with uncommitted changes in these widgets or packages/' : ''}.`);
console.log(`Wrote ${packed.length} tarball(s) and ${relative(ROOT, manifestPath)}.`);
console.log('\nOn the server, from the folder you uploaded them to:\n');
for (const p of packed) {
  console.log(`php artisan webnubs:install --archive=${p.file} --integrity=${p.integrity}`);
}
