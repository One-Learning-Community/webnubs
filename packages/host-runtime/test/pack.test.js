// What a host actually installs: the tarball `pnpm pack` makes, which is what a host installs
// locally before anything is published. It must carry dist/ and runtime.json, and pnpm
// must have rewritten every workspace: and catalog: specifier into a real version.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

describe('the packed tarball', () => {
  const out = mkdtempSync(join(tmpdir(), 'host-runtime-pack-'));
  execFileSync('pnpm', ['pack', '--pack-destination', out], { cwd: ROOT, stdio: 'pipe' });
  const [tarball] = readdirSync(out).filter((name) => name.endsWith('.tgz'));
  const listed = execFileSync('tar', ['-tzf', join(out, tarball)], { encoding: 'utf8' }).split('\n');

  it('carries runtime.json and every file it lists', () => {
    const manifest = JSON.parse(readFileSync(join(ROOT, 'dist/runtime.json'), 'utf8'));
    expect(listed).toContain('package/dist/runtime.json');
    for (const file of Object.keys(manifest.files)) expect(listed, file).toContain(`package/dist/${file}`);
  });

  it('carries no workspace: or catalog: specifier', () => {
    const json = execFileSync('tar', ['-xzOf', join(out, tarball), 'package/package.json'], { encoding: 'utf8' });
    expect(json).not.toMatch(/"(workspace|catalog):/);
  });

  // Everything is bundled into dist/, so installing the package needs nothing else. A runtime
  // dependency here would make a host's install fetch packages it never loads, and fail outright
  // on a local tarball while the @webnubs packages are unpublished.
  it('declares no runtime dependencies', () => {
    const manifest = JSON.parse(
      execFileSync('tar', ['-xzOf', join(out, tarball), 'package/package.json'], { encoding: 'utf8' }),
    );
    expect(manifest.dependencies ?? {}).toEqual({});
  });

  it('leaves the build-time scripts and tests out', () => {
    expect(listed.some((name) => name.startsWith('package/build/') || name.startsWith('package/test/'))).toBe(false);
  });
});
