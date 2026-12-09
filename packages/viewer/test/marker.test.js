// The writer's half of D-15's marker, and the joint between the two halves.
//
// The plant itself is four lines, so most of what is worth asserting about it is not what
// it does but what it must not do. It runs as the first statement of the viewer's boot,
// before anything that can throw and before the first dynamic import, which is the only
// position from which it can survive the failure it exists to describe. That position
// imposes three properties: it is synchronous, it cannot throw, and it touches nothing
// beyond the one attribute — because anything else it touched would be work happening
// before the viewer has decided it can run.
//
// The last block is the one that keeps the duplication honest. The attribute name is
// written twice on purpose, here and in `@webnubs/widget-base`, so that a third-party
// widget can read a page-level attribute without depending on this viewer. Two copies of
// a string with nothing joining them is a typo waiting to happen; the assertion is what
// turns it into a design.
//
// A recording stand-in rather than a real page, and not only because there is no DOM in
// this project's node tests. `plantHostExpectedMarker` takes the page as a parameter
// precisely so it reaches for no global, and a stand-in is what proves the parameter is
// the only thing it uses.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { HOST_EXPECTED_ATTRIBUTE, plantHostExpectedMarker } from '../src/marker.js';

const HERE = dirname(fileURLToPath(import.meta.url));

/**
 * The substrate's declaration, read as TEXT rather than imported.
 *
 * Importing it would create the very edge the duplication exists to avoid — this package
 * does not depend on `@webnubs/widget-base` and must not start depending on it to check
 * that it does not have to. `codes-parity.test.js` reads `channel.ts` the same way for the
 * same reason, and `no-lit-in-main.test.js` reads its whole graph as text rather than
 * loading it: what is under test is the source, and a module loader resolves past
 * exactly the mistakes worth catching.
 */
const SUBSTRATE_CODES = resolve(HERE, '../../widget-base/src/codes.js');

const DECLARATION = /export const HOST_EXPECTED_ATTRIBUTE\s*=\s*'([^']+)'/;

/**
 * A page whose root element records every call made against it.
 *
 * Every method the plant could plausibly reach for is present and recorded, rather than
 * only the one it is supposed to call. A stand-in that implemented `setAttribute` alone
 * would make "touches nothing else" untestable — an unexpected call would throw, which
 * reads as a broken test rather than as the violation it is.
 *
 * @returns {{documentElement: object, calls: Array<[string, ...unknown[]]>}}
 */
function pageStub() {
  /** @type {Array<[string, ...unknown[]]>} */
  const calls = [];
  const record =
    (/** @type {string} */ method) =>
    (/** @type {unknown[]} */ ...args) => {
      calls.push([method, ...args]);
      return undefined;
    };

  return {
    calls,
    documentElement: {
      setAttribute: record('setAttribute'),
      removeAttribute: record('removeAttribute'),
      hasAttribute: record('hasAttribute'),
      getAttribute: record('getAttribute'),
      appendChild: record('appendChild'),
      addEventListener: record('addEventListener'),
    },
  };
}

describe('planting the marker', () => {
  it('sets the attribute on the page root element', () => {
    const page = pageStub();

    plantHostExpectedMarker(page);

    expect(page.calls).toEqual([['setAttribute', HOST_EXPECTED_ATTRIBUTE, '']]);
  });

  it('returns nothing and returns it synchronously', () => {
    // Both halves matter and they are one assertion. `undefined` rather than a promise is
    // what makes the call orderable against the dynamic import that follows it: a plant
    // that returned a promise would be a plant a caller could forget to await, and an
    // awaited plant is a plant that happens after the first suspension point rather than
    // before it — which is the one case the marker exists for.
    expect(plantHostExpectedMarker(pageStub())).toBeUndefined();
  });

  it('touches nothing but that one attribute', () => {
    const page = pageStub();

    plantHostExpectedMarker(page);

    expect(page.calls.map(([method]) => method)).toEqual(['setAttribute']);
  });

  it('is idempotent, because a page with two viewers is not a page with a bug', () => {
    const page = pageStub();

    plantHostExpectedMarker(page);
    plantHostExpectedMarker(page);

    // Two identical writes and no accumulated state anywhere. The plant holds no record
    // of having run, deliberately: a guard would be state to get wrong, and setting an
    // attribute to the value it already has is what the platform is for.
    expect(page.calls).toEqual([
      ['setAttribute', HOST_EXPECTED_ATTRIBUTE, ''],
      ['setAttribute', HOST_EXPECTED_ATTRIBUTE, ''],
    ]);
  });
});

describe('the plant cannot be the thing that breaks the boot', () => {
  // It runs before the viewer has established that it can run at all. A diagnostic that
  // takes out the boot it was added to make debuggable is the worst outcome available,
  // so every one of these lands on a silent no-op — which puts the page in the bare-page
  // case: usable, quiet, and exactly where it was before this function existed.

  it('does nothing when handed nothing', () => {
    expect(() => plantHostExpectedMarker(undefined)).not.toThrow();
    expect(() => plantHostExpectedMarker(null)).not.toThrow();
  });

  it('does nothing when handed something that is not a page', () => {
    expect(() => plantHostExpectedMarker({})).not.toThrow();
    expect(() => plantHostExpectedMarker({ documentElement: null })).not.toThrow();
    expect(() => plantHostExpectedMarker('a string')).not.toThrow();
  });

  it('does nothing when the root element cannot carry an attribute', () => {
    expect(() =>
      plantHostExpectedMarker({ documentElement: { setAttribute: 'not a function' } }),
    ).not.toThrow();
  });
});

describe('the two copies of the attribute name are one name', () => {
  const match = DECLARATION.exec(readFileSync(SUBSTRATE_CODES, 'utf8'));

  it('found the substrate declaration to compare against', () => {
    // Anti-vacuity, first and not optional. A regular expression broken by a rename or a
    // formatting change would leave `match` null, and every comparison below would then
    // be a comparison against nothing — reporting success forever about a joint that had
    // come apart. Prove the scan found something before believing what it says.
    expect(match).not.toBeNull();
  });

  it('matches the substrate declaration character for character', () => {
    // THE ASSERTION THAT MAKES THE DUPLICATION A DESIGN. The string is written twice so
    // that a widget can read a page-level attribute without depending on this viewer —
    // the whole thesis is a third-party widget that knows nothing of this toolchain. Two
    // unjoined copies is a typo nobody notices until a diagnostic silently stops firing,
    // which is failure-to-warn: the quietest bug this repository can produce, because its
    // symptom is a page that looks fine.
    //
    // Deleting this case does not fail anything. It removes the only thing keeping the
    // copies together.
    expect(HOST_EXPECTED_ATTRIBUTE).toBe(match?.[1]);
  });

  it('is the published spelling rather than whatever the two happen to agree on', () => {
    // Anti-vacuity for the case above: two copies that had drifted to the same wrong
    // value would satisfy it. The literal is pinned once, here, so a rename has to be
    // deliberate in three places rather than accidental in one.
    expect(HOST_EXPECTED_ATTRIBUTE).toBe('data-webnubs-host-expected');
  });

  it('is a data attribute, so a page carrying it is readable in developer tools', () => {
    // Not decoration. This is a diagnostic whose entire job is to be findable by the
    // person looking for it, and `data-` is the prefix that makes it valid to author on
    // any element and obvious to everyone who inspects one.
    expect(HOST_EXPECTED_ATTRIBUTE.startsWith('data-')).toBe(true);
  });
});
