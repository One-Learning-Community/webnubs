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

import { GALLERY_POLICY } from '../src/modules.js';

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
