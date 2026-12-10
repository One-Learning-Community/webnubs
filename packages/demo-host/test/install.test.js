import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { copyAsset, installWidget, writeInstallRecord } from '../src/index.js';

function scratch() {
  return mkdtempSync(join(tmpdir(), 'demo-host-'));
}

describe('installWidget', () => {
  it('copies the built module and keys it by the sha256 of its bytes', () => {
    const dir = scratch();
    const dist = join(dir, 'built.js');
    writeFileSync(dist, 'export default 1;\n');
    const publicRoot = join(dir, 'public');

    const entry = installWidget(
      { dist, path: 'widgets/w.js', title: 'W', packageName: '@x/w' },
      publicRoot,
    );

    const hex = createHash('sha256').update('export default 1;\n').digest('hex');
    expect(entry).toEqual({ path: 'widgets/w.js', integrity: `sha256-${hex}`, title: 'W' });
    expect(readFileSync(join(publicRoot, 'widgets/w.js'), 'utf8')).toBe('export default 1;\n');
  });

  it('names the build command when the module was never built', () => {
    const dir = scratch();
    expect(() =>
      installWidget(
        { dist: join(dir, 'missing.js'), path: 'widgets/w.js', title: 'W', packageName: '@x/w' },
        join(dir, 'public'),
      ),
    ).toThrow(/pnpm --filter @x\/w build/);
  });
});

describe('writeInstallRecord', () => {
  it('writes the modules under a comment naming the script that wrote it', () => {
    const dir = scratch();
    const modules = [{ path: 'widgets/w.js', integrity: 'sha256-00', title: 'W' }];
    writeInstallRecord(dir, 'install-record.json', modules, 'scripts/prepare-artifacts.mjs');
    const record = JSON.parse(readFileSync(join(dir, 'install-record.json'), 'utf8'));
    expect(record.modules).toEqual(modules);
    expect(record.$comment).toContain('Written by scripts/prepare-artifacts.mjs');
  });
});

describe('copyAsset', () => {
  it('copies a file under the public root', () => {
    const dir = scratch();
    writeFileSync(join(dir, 'a.svg'), '<svg/>');
    copyAsset(join(dir, 'a.svg'), join(dir, 'public'), 'media/a.svg');
    expect(readFileSync(join(dir, 'public/media/a.svg'), 'utf8')).toBe('<svg/>');
  });

  it('refuses a missing source, naming it', () => {
    const dir = scratch();
    expect(() => copyAsset(join(dir, 'gone.svg'), join(dir, 'public'), 'media/gone.svg')).toThrow(
      /gone\.svg/,
    );
  });
});
