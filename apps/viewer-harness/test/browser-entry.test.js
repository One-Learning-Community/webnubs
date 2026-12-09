// scripts/browser-entry.mjs: the harness's vendor build resolves Lit's parts the way a browser
// does. createRequire(lit).resolve applied Node's `node` condition, so public/vendor shipped
// @lit/reactive-element's node build and @lit-labs/ssr-dom-shim with it (F-93).
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

import { browserEntry } from '../scripts/browser-entry.mjs';

const LIT = createRequire(import.meta.url).resolve('lit');

describe('browserEntry', () => {
  for (const specifier of ['lit-html', 'lit-element', '@lit/reactive-element']) {
    it(`resolves ${specifier} to its browser production build`, () => {
      const file = browserEntry(specifier, LIT);
      expect(file).not.toMatch(/[/\\]node[/\\]/);
      expect(file).not.toMatch(/[/\\]development[/\\]/);
    });
  }

  it('picks a reactive-element that does not load the server-side DOM shim', () => {
    const source = readFileSync(browserEntry('@lit/reactive-element', LIT), 'utf8');
    expect(source).not.toContain('ssr-dom-shim');
  });

  it('names the specifier when a package has no browser entry', () => {
    expect(() => browserEntry('lit/no-such-subpath', LIT)).toThrow(/lit\/no-such-subpath/);
  });
});

describe('the vendor build', () => {
  // The fix for F-93 is in prepare-artifacts.mjs's wiring, not only in browserEntry: a build that
  // resolved Lit's parts with Node's require again would pass every case above and ship the shim.
  it('resolves the rows it takes through Lit with browserEntry, never with Node’s require', () => {
    const script = readFileSync(new URL('../scripts/prepare-artifacts.mjs', import.meta.url), 'utf8');
    expect(script).toMatch(/resolvedFrom === 'lit'\s*\?\s*browserEntry\(module\.specifier, litEntry\)/);
    expect(script).not.toMatch(/createRequire\(/);
  });
});
