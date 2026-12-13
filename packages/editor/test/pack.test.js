// What a host actually installs: the tarball `pnpm pack` makes, which is what Dan's platform
// installs locally before anything is published. It must carry dist/, declare nothing but the
// Vue peer, and work in a project that has Vue and nothing else from this repository.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

describe('the packed tarball', () => {
  const out = mkdtempSync(join(tmpdir(), 'editor-pack-'));
  execFileSync('pnpm', ['pack', '--pack-destination', out], { cwd: ROOT, stdio: 'pipe' });
  const [tarball] = readdirSync(out).filter((name) => name.endsWith('.tgz'));
  const listed = execFileSync('tar', ['-tzf', join(out, tarball)], { encoding: 'utf8' }).split('\n');
  const manifest = JSON.parse(
    execFileSync('tar', ['-xzOf', join(out, tarball), 'package/package.json'], { encoding: 'utf8' }),
  );

  it('carries dist and no workspace: or catalog: specifier', () => {
    expect(listed).toContain('package/dist/open.js');
    expect(listed).toContain('package/dist/seam.js');
    expect(JSON.stringify(manifest)).not.toMatch(/"(workspace|catalog):/);
    expect(listed.some((name) => name.startsWith('package/src/') || name.startsWith('package/test/'))).toBe(false);
  });

  it('has no dependencies, only the vue peer', () => {
    expect(manifest.dependencies ?? {}).toEqual({});
    expect(Object.keys(manifest.peerDependencies ?? {})).toEqual(['vue']);
  });

  // An empty project with the tarball unpacked as node_modules/@webnubs/editor and Vue beside it,
  // and nothing else: no workspace, no other @webnubs package. Laid out by hand rather than by
  // `npm install` so the test needs no network.
  it('installs into an empty project with vue only and imports ./open', () => {
    const project = mkdtempSync(join(tmpdir(), 'editor-host-'));
    writeFileSync(join(project, 'package.json'), '{"type":"module","private":true}');
    const scope = join(project, 'node_modules', '@webnubs');
    mkdirSync(join(scope, 'editor'), { recursive: true });
    execFileSync('tar', ['-xzf', join(out, tarball), '-C', join(scope, 'editor'), '--strip-components=1']);
    symlinkSync(realpathSync(join(ROOT, 'node_modules', 'vue')), join(project, 'node_modules', 'vue'));
    expect(readdirSync(scope)).toEqual(['editor']);

    const result = execFileSync(
      process.execPath,
      ['--input-type=module', '-e', "const m = await import('@webnubs/editor/open'); console.log(typeof m.openEntry);"],
      { cwd: project, encoding: 'utf8' },
    );
    expect(result.trim()).toBe('function');
  });
});
