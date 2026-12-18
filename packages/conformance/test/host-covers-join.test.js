// The host tier's half of the join tests/protocol.spec.js makes for the widget tier.
//
// -- WHAT THE JOIN IS FOR --
//
// Two things claim to know what an assertion reports: the `// Covers:` comment above it,
// which a reader believes, and HOST_EMITTABLE_REQUIREMENTS, which the coverage gate
// believes. Nothing makes them agree. When they drift, the register discharges a
// requirement no branch can return, spec/coverage.json reports coverage that does not
// exist, and the only symptom is a permanent cantTell in every results file.
//
// -- WHY THIS IS A NODE TEST AND NOT A PLAYWRIGHT ONE --
//
// It reads source files. It needs no browser, and a browser is not free here: the widget
// suite carries a pre-existing WebKit timeout at protocol.spec.js:1894 whose trigger is
// measured at roughly eleven more WebKit tests of any shape. Three more engine-bound tests
// for a check that opens no page would spend that budget on nothing.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { HOST_EMITTABLE_REQUIREMENTS } from '../src/host-tier/index.js';

const HOST_TIER = fileURLToPath(new URL('../src/host-tier', import.meta.url));
const REQUIREMENTS = fileURLToPath(new URL('../../../spec/requirements.json', import.meta.url));

/**
 * Every `// Covers:` comment in the host tier, mapped to the assertion it sits above.
 *
 * The directory is READ rather than enumerated, deliberately. A hand-written file list is
 * one somebody can forget to extend, and a forgotten file is an assertion this join never
 * sees — which is the exact state the join exists to rule out.
 */
function coversComments() {
  const covered = new Map();
  for (const name of readdirSync(HOST_TIER).filter((file) => file.endsWith('.js'))) {
    const source = readFileSync(join(HOST_TIER, name), 'utf8');
    const [, ...chunks] = source.split(/^(?=\/\/ Covers:)/m);
    for (const chunk of chunks) {
      const declared = chunk.match(/^export (?:async )?function (\w+)/m);
      if (!declared) continue;
      const comment = chunk.match(/^\/\/ Covers: (.+)$/m);
      covered.set(
        declared[1],
        comment[1].split(',').map((identifier) => identifier.trim()),
      );
    }
  }
  return covered;
}

describe('the host tier covers-comment join', () => {
  const covered = coversComments();
  const known = new Set(JSON.parse(readFileSync(REQUIREMENTS, 'utf8')).map((entry) => entry.id));

  it('extracted a covers comment for every assertion in the emittable map', () => {
    expect(
      [...covered.keys()].sort(),
      'the emittable map and the covers comments name different assertions',
    ).toEqual(Object.keys(HOST_EMITTABLE_REQUIREMENTS).sort());
  });

  it('every identifier the map claims is named by the assertion own covers comment', () => {
    const notCovered = [];
    for (const [assertion, identifiers] of Object.entries(HOST_EMITTABLE_REQUIREMENTS)) {
      for (const identifier of identifiers) {
        if (!covered.get(assertion)?.includes(identifier)) {
          notCovered.push(`${assertion}: ${identifier}`);
        }
      }
    }
    expect(notCovered).toEqual([]);
  });

  it('every identifier a covers comment names is one the map can emit', () => {
    const neverEmitted = [];
    for (const [assertion, identifiers] of covered) {
      const emittable = HOST_EMITTABLE_REQUIREMENTS[assertion] ?? [];
      for (const identifier of identifiers) {
        if (!emittable.includes(identifier)) neverEmitted.push(`${assertion}: ${identifier}`);
      }
    }
    expect(neverEmitted).toEqual([]);
  });

  it('every identifier is one the specification actually publishes', () => {
    const notInSpec = Object.values(HOST_EMITTABLE_REQUIREMENTS)
      .flat()
      .filter((identifier) => !known.has(identifier));
    expect(notInSpec).toEqual([]);
  });

  it('no identifier is claimed by two assertions', () => {
    const seen = new Map();
    const collisions = [];
    for (const [assertion, identifiers] of Object.entries(HOST_EMITTABLE_REQUIREMENTS)) {
      for (const identifier of identifiers) {
        if (seen.has(identifier))
          collisions.push(`${identifier}: ${seen.get(identifier)} and ${assertion}`);
        seen.set(identifier, assertion);
      }
    }
    expect(collisions).toEqual([]);
  });

  it('every emitted identifier targets a HOST, which is what this tier grades', () => {
    const records = new Map(
      JSON.parse(readFileSync(REQUIREMENTS, 'utf8')).map((entry) => [entry.id, entry]),
    );
    const wrongTarget = Object.values(HOST_EMITTABLE_REQUIREMENTS)
      .flat()
      .filter((identifier) => records.get(identifier)?.target !== 'host')
      .map((identifier) => `${identifier} targets ${records.get(identifier)?.target}`);
    expect(wrongTarget).toEqual([]);
  });
});
