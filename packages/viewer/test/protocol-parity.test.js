// The three protocol literals the viewer duplicates from the widget substrate are one
// value each.
//
// `packages/viewer/src/index.js` writes out the discovery event type, the announced
// protocol revision, and the four declarable service names rather than importing them.
// The argument for that is in `marker.js`'s header and it is the whole reason this
// package exists in the shape it does: a widget written by a third party, with no
// knowledge of this toolchain, reads these three facts from the specification, and a
// viewer that imported the reference client would make every widget's handshake depend
// on it.
//
// A DUPLICATION WITHOUT AN ASSERTION IS A TYPO WAITING FOR SOMEBODY, and one of the three
// fails in a particularly unhelpful direction. CHANNEL-004 has a widget compare its own
// revision against the host's and CHANNEL-005 has it REFUSE a host whose minor is below
// its own — so a viewer announcing a stale revision refuses every current widget on the
// page and reports it as a conformance failure of the widget. The failure lands as far as
// possible from its cause.
//
// ── READ AS TEXT, NOT IMPORTED, AND THAT IS THE POINT ──
//
// `packages/viewer/package.json` declares no dependency on `@webnubs/widget-base`, so
// under pnpm's strict layout the bare specifier does not resolve — and adding one would
// create exactly the edge the duplication exists to avoid, in the test whose entire job
// is to certify that the edge is unnecessary. `packages/viewer/test/marker.test.js` reads
// the same file the same way for the same reason, and `codes-parity.test.js` in the
// substrate reads `channel.ts` the same way again. This file is the third of that family
// and covers the three literals an earlier change added; the attribute name is marker.test.js's.
//
// EVERY SCAN IS GUARDED BY AN ANTI-VACUITY CASE. An anchored expression that stops
// matching returns `undefined` from both sides, and `undefined === undefined` is a
// passing test that read nothing.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const VIEWER_SOURCE = readFileSync(resolve(HERE, '../src/index.js'), 'utf8');
const SUBSTRATE_SOURCE = readFileSync(resolve(HERE, '../../widget-base/src/codes.js'), 'utf8');

/**
 * The single-quoted string a named `const` is declared with, in one source text.
 *
 * @param {string} source
 * @param {string} name
 * @returns {string | undefined}
 */
function declaredString(source, name) {
  return new RegExp(`\\bconst ${name} = '([^']*)';`).exec(source)?.[1];
}

/**
 * The members of a named frozen array declaration.
 *
 * @param {string} source
 * @param {string} name
 * @returns {string[] | undefined}
 */
function declaredList(source, name) {
  const body = new RegExp(`\\bconst ${name} = Object\\.freeze\\(\\[([^\\]]*)\\]\\)`).exec(
    source,
  )?.[1];
  if (body === undefined) return undefined;
  return [...body.matchAll(/'([^']*)'/g)].map((match) => match[1]);
}

describe('protocol-parity', () => {
  it('found both sources, and they are not empty', () => {
    // Without this every comparison below could be reading '' against ''.
    expect(VIEWER_SOURCE.length).toBeGreaterThan(0);
    expect(SUBSTRATE_SOURCE.length).toBeGreaterThan(0);
  });

  it('announces the discovery event type the substrate dispatches (CHANNEL-001)', () => {
    const substrate = declaredString(SUBSTRATE_SOURCE, 'HOST_EVENT_TYPE');
    const viewer = declaredString(VIEWER_SOURCE, 'HOST_EVENT_TYPE');

    expect(substrate, 'the substrate declaration was not found by this scan').toBeTypeOf('string');
    expect(viewer, 'the viewer declaration was not found by this scan').toBeTypeOf('string');
    expect(viewer).toBe(substrate);
  });

  it('announces the revision the substrate is written against (CHANNEL-003)', () => {
    const substrate = declaredString(SUBSTRATE_SOURCE, 'PROTOCOL_REVISION');
    const viewer = declaredString(VIEWER_SOURCE, 'VIEWER_PROTOCOL_REVISION');

    expect(substrate).toBeTypeOf('string');
    expect(viewer).toBeTypeOf('string');
    expect(
      viewer,
      'the viewer announces a different revision from the one the substrate is written ' +
        'against. CHANNEL-005 makes a widget REFUSE a host whose minor is below its own, ' +
        'so this drift refuses every current widget on the page and reports it as the ' +
        'widget’s fault.',
    ).toBe(substrate);
  });

  it('attenuates against the same four declarable services (CHANNEL-008)', () => {
    const substrate = declaredList(SUBSTRATE_SOURCE, 'DECLARABLE');
    const viewer = declaredList(VIEWER_SOURCE, 'DECLARABLE_SERVICES');

    expect(substrate, 'the substrate declaration was not found by this scan').toHaveLength(4);
    expect(viewer, 'the viewer declaration was not found by this scan').toHaveLength(4);

    // ORDER INCLUDED, DELIBERATELY. `buildGrant` and the viewer's own `grantFor` both
    // build the grant by walking their list, so the grant's own key order is this list's
    // order — and a widget-facing object whose keys came back in a different order from a
    // conformant host's is a difference a test somewhere will eventually pin.
    expect(viewer).toEqual(substrate);
  });

  it('the scans discriminate: a name neither source declares reads as absent', () => {
    // The teeth. Without this, a scan that returned `undefined` for everything would
    // satisfy the three comparisons above by reading nothing on either side — which is
    // the exact vacuity every checker in this repository owes evidence against.
    expect(declaredString(VIEWER_SOURCE, 'NO_SUCH_CONSTANT_XYZ')).toBeUndefined();
    expect(declaredList(SUBSTRATE_SOURCE, 'NO_SUCH_LIST_XYZ')).toBeUndefined();
  });
});
