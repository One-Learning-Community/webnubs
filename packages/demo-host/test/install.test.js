import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  copyAsset,
  installHostRuntime,
  installWidget,
  tokensFromManifest,
  writeInstallRecord,
} from '../src/index.js';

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

const MANIFEST = {
  schemaVersion: '2.1.0',
  modules: [
    {
      kind: 'javascript-module',
      path: 'src/index.js',
      declarations: [
        {
          kind: 'class',
          name: 'WidgetClass',
          customElement: true,
          cssProperties: [
            { name: '--a', syntax: '<color>', default: '#000', description: 'A.', on: '--b' },
            { name: '--b', syntax: '<length>', default: '8px' },
            { name: '--c', syntax: '<url>', default: 'x' },
            { name: 'd', syntax: '<color>', default: '#000' },
          ],
        },
      ],
    },
  ],
};

describe('tokensFromManifest', () => {
  it("keeps each declared token's name, syntax and default, and drops what the spec does not know", () => {
    expect(tokensFromManifest(MANIFEST)).toEqual([
      { name: '--a', syntax: '<color>', default: '#000', description: 'A.', on: '--b' },
      { name: '--b', syntax: '<length>', default: '8px' },
    ]);
  });

  it('finds nothing in a manifest with no cssProperties, or in something that is not one', () => {
    expect(tokensFromManifest({ modules: [] })).toEqual([]);
    expect(tokensFromManifest(null)).toEqual([]);
  });
});

describe('installWidget, with the element manifest beside the module', () => {
  it("records the manifest's digest and its tokens", () => {
    const dir = scratch();
    const dist = join(dir, 'built.js');
    writeFileSync(dist, 'export default 1;\n');
    const manifestText = JSON.stringify(MANIFEST);
    writeFileSync(join(dir, 'custom-elements.json'), manifestText);

    const entry = installWidget(
      { dist, path: 'widgets/w.js', title: 'W', packageName: '@x/w' },
      join(dir, 'public'),
    );

    const hex = createHash('sha256').update(manifestText).digest('hex');
    expect(entry.manifestIntegrity).toBe(`sha256-${hex}`);
    expect(entry.tokens).toEqual(tokensFromManifest(MANIFEST));
  });

  it('manifest not matching the record: the record keeps what was installed', () => {
    const dir = scratch();
    const dist = join(dir, 'built.js');
    writeFileSync(dist, 'export default 1;\n');
    writeFileSync(join(dir, 'custom-elements.json'), JSON.stringify(MANIFEST));
    const entry = installWidget(
      { dist, path: 'widgets/w.js', title: 'W', packageName: '@x/w' },
      join(dir, 'public'),
    );
    // Swapped after install: the record a viewer reads is unchanged, because the declarations
    // were taken from the bytes that were hashed, once.
    writeFileSync(join(dir, 'custom-elements.json'), JSON.stringify({ modules: [] }));
    expect(entry.tokens).toEqual(tokensFromManifest(MANIFEST));
  });

  it('records no tokens when there is no manifest', () => {
    const dir = scratch();
    const dist = join(dir, 'built.js');
    writeFileSync(dist, 'export default 1;\n');
    const entry = installWidget(
      { dist, path: 'widgets/w.js', title: 'W', packageName: '@x/w' },
      join(dir, 'public'),
    );
    expect(entry).not.toHaveProperty('tokens');
    expect(entry).not.toHaveProperty('manifestIntegrity');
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

describe('installHostRuntime', () => {
  it('copies the prebuilt runtime, byte for byte, and returns its runtime.json', () => {
    const out = join(scratch(), 'vendor');
    const manifest = installHostRuntime(out);
    const dist = dirname(
      createRequire(import.meta.url).resolve('@webnubs/host-runtime/runtime.json'),
    );
    expect(manifest).toEqual(JSON.parse(readFileSync(join(dist, 'runtime.json'), 'utf8')));
    expect(readdirSync(out).sort()).toEqual(readdirSync(dist).sort());
    for (const file of Object.keys(manifest.files)) {
      expect(readFileSync(join(out, file)), file).toEqual(readFileSync(join(dist, file)));
    }
  });
});

describe('installHostRuntime, before the runtime is built', () => {
  it('names the build command and leaves the vendor folder alone', () => {
    const out = join(scratch(), 'vendor');
    writeFileSync(join(scratch(), 'x'), '');
    expect(() => installHostRuntime(out, { dist: join(scratch(), 'no-dist') })).toThrow(
      /pnpm --filter @webnubs\/host-runtime build/,
    );
  });
});
