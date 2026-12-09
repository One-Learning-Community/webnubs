// The stability gate's baseline is the last SPEC release tag. Changesets tags every package
// release `@webnubs/<pkg>@<version>`, and a package release is not a spec release (the spec has
// its own version line), so the gate must not take one as its baseline.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const GATE = resolve(import.meta.dirname, '..', 'src', 'id-stability.js');
const dirs = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function repoWithTags(tags) {
  const dir = mkdtempSync(join(tmpdir(), 'id-stability-'));
  dirs.push(dir);
  const git = (...args) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
  git('init', '-q');
  writeFileSync(join(dir, 'README.md'), 'x\n');
  git('add', '.');
  git('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '-m', 'x');
  for (const tag of tags) git('tag', tag);
  return dir;
}

describe('id-stability: which tag is the baseline', () => {
  it('ignores a package release tag, so a repository with only those has no baseline', () => {
    const dir = repoWithTags(['@webnubs/viewer@0.1.0']);
    const run = spawnSync(process.execPath, [GATE], {
      encoding: 'utf8',
      env: { ...process.env, ID_STABILITY_ROOT: dir },
    });
    expect(run.status).toBe(0);
    expect(`${run.stdout}${run.stderr}`).toContain('No release tag exists');
  });
});
