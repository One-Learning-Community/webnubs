// The reference widgets record telemetry as one event object, never as a verb and a payload.
//
// TELEMETRY-002 makes `recordEvent` take the discriminated union, discriminated on `verb`:
// `recordEvent({ verb, payload })`. Both reference fixtures used to call
// `recordEvent('item.responded', { ... })`, and nothing noticed, because the suite's
// telemetry probe never drives either fixture's button. A cold implementer copying the
// vanilla twin, which presents itself as written from the specification alone, would have
// shipped telemetry no host can read (spec/questions/cold-run-1.md, C4).
//
// Read as source text for the reason the twin-import scan gives: what a stranger copies is
// the file, so the file is what is checked.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const FIXTURES = join(import.meta.dirname, '..', 'fixtures');
// Each twin's pinned build: the Lit one moved to 2.0.0 with the new base-class contract.
const TWINS = [
  ['reference-lit-widget', '2.0.0'],
  ['reference-vanilla-widget', '1.0.0'],
];

describe('reference widgets record telemetry as one event object', () => {
  for (const [twin, build] of TWINS) {
    const source = readFileSync(join(FIXTURES, twin, build, 'index.js'), 'utf8');

    it(`${twin} never passes a verb string as recordEvent's first argument`, () => {
      expect(source).not.toMatch(/recordEvent\(\s*['"`]/);
    });

    it(`${twin} passes an object carrying verb to recordEvent`, () => {
      expect(source).toMatch(/recordEvent\(\{\s*verb:\s*'item\.responded'/);
    });
  }
});
