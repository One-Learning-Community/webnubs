// What the build leaves in dist/, read as files: the Vue-free entries import nothing bare, so a
// host that has only dist/ (grout-host's server runner, under Node's permission model) can load
// them, and the output carries only the files the build means to publish.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const read = (name) => readFileSync(`${DIST}${name}`, 'utf8');
const BARE_IMPORT = /\b(?:from|import)\s*\(?\s*["']([^"'./][^"']*)["']/g;

describe('the built entries', () => {
  it('open.js and seam.js import nothing bare', () => {
    for (const name of ['open.js', 'seam.js', ...readdirSync(DIST).filter((f) => /^shared-.*\.js$/.test(f))]) {
      const bare = [...read(name).matchAll(BARE_IMPORT)].map((m) => m[1]);
      expect(bare, name).toEqual([]);
    }
  });

  it('open.js runs under node with only dist readable', () => {
    const out = execFileSync(
      process.execPath,
      [
        '--permission',
        `--allow-fs-read=${DIST}`,
        '--input-type=module',
        '-e',
        `const m = await import(${JSON.stringify(`${DIST}open.js`)}); console.log([typeof m.openEntry, typeof m.recordsFrom, typeof m.resolveBundle, typeof m.loadInputs].join(','));`,
      ],
      { encoding: 'utf8' },
    );
    expect(out.trim()).toBe('function,function,function,function');
  });

  it('no entry writes a style element, and the stylesheet carries every rule', () => {
    // A host whose content security policy has no `unsafe-inline` refuses a style element
    // a script creates (README: "No `unsafe-eval` and no `unsafe-inline` are needed"). A
    // dependency that injects its CSS from JavaScript would break that promise, so every
    // rule has to arrive in editor.css instead. The sortable list is the case that did.
    for (const name of readdirSync(DIST).filter((f) => f.endsWith('.js'))) {
      const js = read(name);
      expect(js, name).not.toContain('css-injected-by-js');
      expect(js, name).not.toMatch(/createElement\(\s*["']style["']\s*\)/);
    }
    // Compiled from the list's source, its rules are scoped: the scope in the stylesheet
    // must be the one the script stamps on the list's elements, or no rule matches.
    const scope = read('editor.css').match(/\.rozie-sortable-aria-live\[(data-v-[0-9a-f]+)\]/)?.[1];
    expect(scope).toBeDefined();
    expect(read('editor.js')).toContain(scope);
  });

  it('editor.js keeps vue external and bundles no viewer', () => {
    const js = read('editor.js');
    expect(js).toMatch(/\bfrom\s*["']vue["']/);
    expect(js).not.toContain('viewer-preview-no-adapter');
    expect(js).not.toMatch(/import\(\s*["']@webnubs\/viewer["']\s*\)/);
    expect(js).toContain('@webnubs');
  });

  it('a host bundler leaves the viewer to the import map', async () => {
    // A bare project with Vue and the editor's dist, and no viewer anywhere to resolve: a host
    // app's Vite bundling the editor must neither fail nor inline a viewer.
    const { build } = await import('vite');
    const project = mkdtempSync(join(tmpdir(), 'editor-host-build-'));
    writeFileSync(join(project, 'entry.js'), `import WebNubsEditor from ${JSON.stringify(`${DIST}editor.js`)};\nexport default WebNubsEditor;\n`);
    const out = await build({
      root: project,
      logLevel: 'silent',
      configFile: false,
      build: {
        write: false,
        lib: { entry: join(project, 'entry.js'), formats: ['es'] },
        rollupOptions: { external: ['vue'] },
      },
    });
    const code = (Array.isArray(out) ? out : [out]).flatMap((o) => o.output).map((c) => c.code ?? '').join('\n');
    expect(code).not.toContain('viewer-preview-no-adapter');
    expect(code.length).toBeGreaterThan(1000);
  });

  it('editor.css exists and carries the form tokens', () => {
    expect(read('editor.css')).toMatch(/--wn-/);
  });

  it('the output is named as configured', () => {
    const unexpected = readdirSync(DIST).filter(
      (f) => !/^(?:open|seam|editor|shared-[\w-]+)\.js(?:\.map)?$/.test(f) && f !== 'editor.css',
    );
    expect(unexpected).toEqual([]);
  });
});
