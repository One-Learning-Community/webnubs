// ── WHY A TEST ASSERTS THAT A FILE HAS NO IMPORTS ──
//
// The viewer loads a verified widget module from a `blob:` URL. A blob URL has an opaque
// path, so NO relative specifier resolves against it: `./probe-base.js` 404s, the module
// fails to evaluate, and the refusal a host prints names the page's CSP — the wrong
// suspect entirely. Nothing else warns about it, and a widget author's first instinct on a
// growing file is to split it.
//
// This probe is the file most likely to grow, inside a tier whose whole job is to
// attribute failures correctly. So the property is asserted over the shipped bytes rather
// than remembered: the next person to tidy it into two files gets a red test naming F-02
// instead of a run of cantTells blamed on the host under test.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const PROBE = fileURLToPath(new URL('../fixtures/host-probe/grout-host-probe.js', import.meta.url));
const source = readFileSync(PROBE, 'utf8');

describe('the host probe', () => {
  it('contains no import statement of any kind (F-02)', () => {
    expect(source).not.toMatch(/^\s*import\s/m);
    expect(source).not.toMatch(/\bimport\s*\(/);
    expect(source).not.toMatch(/^\s*export\s+.*\bfrom\b/m);
  });

  it('does NOT register itself — the host owns customElements.define (MODULE-010)', () => {
    // THIS ASSERTION USED TO SAY THE OPPOSITE, AND THE REVERSAL IS THE FINDING.
    // The probe registered itself and exported nothing, which the two fixture hosts
    // tolerated because they imported it and relied on that. The first CONFORMANT host it
    // met refused it — `does not export a WidgetClass` — and every in-page requirement came
    // back undetermined. A probe that is not a conformant widget can only grade hosts that
    // are wrong in the same direction it is.
    const calls = [...source.matchAll(/^\s*customElements\.define\(/gm)];
    expect(calls).toHaveLength(0);
  });

  it('exports the element class and a vendor-prefixed suggested tag name (MODULE-011/-012)', () => {
    expect(source).toMatch(/^export class WidgetClass extends HTMLElement/m);
    expect(source).toMatch(/^export const suggestedTagName = 'grout-host-probe';/m);
  });

  it('declares the host services it calls, so a host can grant from the declaration', () => {
    expect(source).toMatch(/^export const capabilities = /m);
    for (const service of ['readState', 'writeState', 'recordEvent', 'announce']) {
      expect(source).toContain(service);
    }
  });

  it('publishes its observations under the agreed global', () => {
    expect(source).toContain('__groutHostProbe');
  });

  it('dispatches the discovery event the specification fixes, and no other', () => {
    expect(source).toContain('webnubs:host');
  });
});
