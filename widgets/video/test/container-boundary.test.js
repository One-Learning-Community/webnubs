// Source scans for the three lines a container must not cross, over the code with its comments
// stripped (the comments here name what they forbid).
//
//   It reaches into no child (CONTAINER-017): no `assignedElements`, `assignedNodes`,
//   `slotchange`, `.children` or `querySelector` aimed at the light DOM. The one call it makes on
//   anything slotted is none at all: focus goes to its own panel heading.
//
//   It owns no live region (A11Y-005): no `aria-live`, no live role, no `<output>`. The host's
//   region speaks, through `announce`.
//
//   It shows no score (CONTAINER-010 and this widget's own choice): `aggregate` is declared and
//   assigned in the constructor and read nowhere else.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { stripComments } from './strip-comments.js';

const SOURCES = ['index.js', 'timeline.js', 'providers/youtube.js'].map((name) => ({
  name,
  code: stripComments(readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8')),
}));
const INDEX = /** @type {{code: string}} */ (SOURCES.find((s) => s.name === 'index.js')).code;

describe('the video container stays on its side of its boundaries', () => {
  for (const { name, code } of SOURCES) {
    it(`reaches into no child in ${name}`, () => {
      for (const reach of [
        /assignedElements/,
        /assignedNodes/,
        /slotchange/,
        /this\.children\b/,
        /this\.querySelector/,
        /this\.firstElementChild/,
      ]) {
        expect(code).not.toMatch(reach);
      }
    });

    it(`owns no live region in ${name}`, () => {
      expect(code).not.toMatch(/aria-live/);
      expect(code).not.toMatch(/role=["'`]?(?:alert|status|log|marquee|timer|alertdialog)\b/);
      expect(code).not.toMatch(/<output/);
    });
  }

  it('reads the pushed aggregate nowhere but its own initialisation', () => {
    const reads = INDEX.match(/this\.aggregate\b/g) ?? [];
    expect(reads).toHaveLength(1);
    expect(INDEX).toMatch(/this\.aggregate = null;/);
  });

  it('loads no script and names no YouTube host but the nocookie origin', () => {
    for (const { code } of SOURCES) {
      expect(code).not.toMatch(/createElement\(\s*['"]script/);
      expect(code).not.toMatch(/iframe_api/);
      expect(code).not.toMatch(/www\.youtube\.com/);
    }
  });
});
