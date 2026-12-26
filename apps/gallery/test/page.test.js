// The page shell: the import map it carries, and the content security policy that admits it.
//
// THE POLICY ALLOWS THE INLINE IMPORT MAP BY ITS HASH, so any edit to the map's text, even
// whitespace, changes the hash and the browser refuses the map: every bare specifier then
// fails inside the first widget module. This test recomputes the hash from the map's exact
// text and fails, printing the right value, before that can reach a page.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { importMapFor } from '@webnubs/demo-host';

import { EDITOR_POLICY, GALLERY_POLICY } from '../src/modules.js';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

function importMapText(html) {
  const match = /<script type="importmap">([\s\S]*?)<\/script>/.exec(html);
  expect(match, 'the page carries no inline import map').not.toBeNull();
  return /** @type {RegExpExecArray} */ (match)[1];
}

function policies(html) {
  return [
    ...html.matchAll(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"/g),
  ].map((m) => m[1]);
}

function expectedPolicy(html) {
  const hash = createHash('sha256').update(importMapText(html)).digest('base64');
  return GALLERY_POLICY.replace('{{IMPORTMAP_HASH}}', `sha256-${hash}`);
}

describe('the gallery page', () => {
  const html = read('index.html');

  it('carries the import map the shared install step builds for', () => {
    expect(JSON.parse(importMapText(html))).toEqual(importMapFor());
  });

  it('carries exactly one content policy, admitting the import map by its hash', () => {
    const found = policies(html);
    expect(found).toHaveLength(1);
    expect(found[0], 'update the meta tag to this policy').toBe(expectedPolicy(html));
  });

  it('never allows an unsafe script source', () => {
    const scriptSrc = GALLERY_POLICY.split('; ').find((d) => d.startsWith('script-src '));
    expect(scriptSrc).not.toMatch(/unsafe-/);
    expect(GALLERY_POLICY).not.toMatch(/unsafe-eval/);
    expect(GALLERY_POLICY).toMatch(/script-src 'self' blob: /);
  });

  it('allows no inline style on either page', () => {
    for (const policy of [GALLERY_POLICY, EDITOR_POLICY]) {
      expect(policy.split('; ')).toContain("style-src 'self'");
      expect(policy).not.toMatch(/unsafe-inline/);
    }
    expect(html).not.toMatch(/unsafe-inline/);
    expect(read('editor.html')).not.toMatch(/unsafe-inline/);
  });

  it('relaxes the style policy for the dev server only', () => {
    const config = read('vite.config.js');
    expect(config).toMatch(/apply: 'serve'/);
    expect(config).toMatch(/style-src 'self' 'unsafe-inline'/);
  });

  it('builds relocatably, so it serves from a sub-path', () => {
    expect(read('vite.config.js')).toMatch(/base: '\.\/'/);
  });

  it.runIf(existsSync(new URL('../dist/index.html', import.meta.url)))(
    'keeps the import map and its policy intact through the build',
    () => {
      const built = read('dist/index.html');
      expect(importMapText(built)).toBe(importMapText(html));
      expect(policies(built)).toEqual([expectedPolicy(html)]);
    },
  );
});

describe('the editor page', () => {
  const html = read('editor.html');

  it('carries exactly the editor policy, with no inline script to admit', () => {
    expect(policies(html)).toEqual([EDITOR_POLICY]);
    expect(EDITOR_POLICY).toBe(
      "default-src 'none'; script-src 'self'; style-src 'self'; " +
        "img-src 'self' data:; media-src 'self'; connect-src 'self'; font-src 'self'; " +
        "base-uri 'none'; form-action 'none'; object-src 'none'",
    );
    expect(html).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>\s*\S/);
  });

  it('is a build input beside the gallery', () => {
    expect(read('vite.config.js')).toMatch(/editor: 'editor\.html'/);
  });
});

/**
 * Every source module behind a built page's scripts, read from the source maps of the
 * page's entry and everything it imports, statically or dynamically.
 *
 * @param {string} page
 * @returns {string[]}
 */
function sourcesBehind(page) {
  const dist = new URL('../dist/', import.meta.url);
  const entries = [...read(`dist/${page}`).matchAll(/<script[^>]*src="\.\/([^"]+)"/g)].map(
    (m) => new URL(m[1], dist),
  );
  const seen = new Set();
  const sources = [];
  const queue = [...entries];
  while (queue.length > 0) {
    const file = /** @type {URL} */ (queue.pop());
    if (seen.has(file.href)) continue;
    seen.add(file.href);
    const code = readFileSync(file, 'utf8');
    for (const m of code.matchAll(/(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+\.js)["']/g)) {
      queue.push(new URL(m[1], file));
    }
    const map = new URL(`${file.href}.map`);
    if (existsSync(map)) sources.push(...JSON.parse(readFileSync(map, 'utf8')).sources);
  }
  return sources;
}

describe.runIf(existsSync(new URL('../dist/editor.html', import.meta.url)))(
  'the built pages',
  () => {
    it('keep Vue and the studio editor out of the gallery page', () => {
      const gallery = sourcesBehind('index.html');
      expect(gallery.length).toBeGreaterThan(0);
      expect(
        gallery.filter((source) => /\/vue\/|@vue\/|studio-editor|@formkit/.test(source)),
      ).toEqual([]);
    });

    it('do put them behind the editor page, so the check above can fail', () => {
      const editor = sourcesBehind('editor.html');
      expect(editor.some((source) => /@vue\//.test(source))).toBe(true);
      expect(editor.some((source) => /studio-editor/.test(source))).toBe(true);
    });
  },
);
