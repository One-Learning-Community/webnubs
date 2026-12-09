// Two source-level facts about `packages/protocol-types/src/channel.ts`, read as text.
//
// The first is the one this file is named for: one closed vocabulary, written down twice,
// checked to be one vocabulary. The second is the shape of the recording operation, which
// is guarded here rather than in a file of its own because it is the same technique
// applied to the same source file for the same reason — a fact that must hold in
// `channel.ts` and that no consumer of this package can assert by importing anything.
//
// `FAILURE_CODES` in `src/codes.js` is what this package produces at runtime. The
// `FailureCode` union in `packages/protocol-types/src/channel.ts` is what a widget
// author and a host author read as the contract. Both implement CHANNEL-016, and
// CHANNEL-016's whole value is that the set is closed — a code is a value a consumer
// branches on, and a vocabulary that two files spell differently is a vocabulary no
// consumer can exhaustively handle.
//
// THE DIVERGENCE THIS CATCHES IS SILENT IN BOTH DIRECTIONS, WHICH IS WHY IT NEEDS A
// TEST RATHER THAN A CONVENTION. A code added to the runtime set and not to the union
// travels to a widget whose types say it cannot exist, so the widget's exhaustive switch
// has no case for it and its `default` branch — written for the impossible — is what
// runs. A code added to the union and not to the runtime set is worse: it is a case
// every consumer now writes and nothing ever produces, so it is dead code that reads as
// live and is never exercised by any test anywhere.
//
// THE TYPESCRIPT IS READ AS TEXT AND NOT IMPORTED, AND THAT IS THE POINT OF THE FILE
// RATHER THAN A LIMITATION OF IT. A type-only import would create a dependency edge from
// `@webnubs/widget-base` to `@webnubs/protocol-types` — an edge this package's defining
// property is not having, and one `no-lit-in-main.test.js` exists to forbid. It would
// also need `protocol-types` built before this test could run, putting a build ordering
// between two packages that have none. Reading the file is what keeps both true.
//
// Anti-vacuity again: the extraction is asserted to have found six members before the
// comparison happens. A regular expression that stopped matching would produce an empty
// list, and an empty list compared against a six-member list fails loudly — but an
// empty list compared against an empty list, which is what a future refactor of
// `codes.js` could produce, would pass. Proving the scan found something is cheaper than
// reasoning about which failure modes cancel out.
//
// THE PARITY ASSERTION IS OVER THE SET, AND IT IS WRITTEN AS TWO DIRECTED DIFFERENCES
// RATHER THAN ONE EQUALITY. A single `toEqual` does fail in both directions, but it fails
// with a diff of two sorted lists and leaves the reader to work out which side gained a
// member. The two differences name the direction in the test's own title, so the failure
// message says which file was edited and which was forgotten — which is the entire
// question a person has when this test goes red.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { FAILURE_CODES } from '../src/codes.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const CHANNEL_TYPES = resolve(HERE, '../../protocol-types/src/channel.ts');

/**
 * The `FailureCode` union declaration, up to its terminating semicolon.
 *
 * Anchored on the declaration rather than matched loosely across the file, because
 * `channel.ts` names every one of these five strings again in the prose above the
 * declaration and in `FailureResponse` below it. A pattern that swept the whole file
 * would pass while reading a paragraph, which would make the test agree with the
 * documentation instead of with the type.
 */
const UNION_DECLARATION = /export type FailureCode\s*=([^;]+);/;

/** Every single-quoted string literal inside the union body. */
const MEMBER = /'([^']+)'/g;

describe('the failure vocabulary is one vocabulary', () => {
  const source = readFileSync(CHANNEL_TYPES, 'utf8');
  const declaration = UNION_DECLARATION.exec(source);

  it('found the FailureCode union declaration in channel.ts', () => {
    // If this fails, the declaration was renamed or reformatted and the two assertions
    // below are reading nothing. That has to be a failure rather than an empty pass.
    expect(declaration).not.toBeNull();
  });

  const members = [...(declaration?.[1] ?? '').matchAll(MEMBER)].map(([, member]) => member);

  it('extracted six members from the union', () => {
    // The count is written out rather than compared against `FAILURE_CODES.length`,
    // because comparing the extraction against the thing it is checking is how a test
    // agrees with itself. Six is CHANNEL-016's number and it changes only by a
    // specification minor.
    expect(members).toHaveLength(6);
  });

  it('has no member in the type union that FAILURE_CODES is missing', () => {
    // The worse of the two directions. A code the union names and the runtime set does
    // not is a case every consumer writes an arm for and nothing ever produces — dead
    // code that reads as live and that no test anywhere exercises.
    const missingFromRuntime = members.filter((member) => !FAILURE_CODES.includes(member));
    expect(missingFromRuntime).toEqual([]);
  });

  it('has no member in FAILURE_CODES that the type union is missing', () => {
    // The other direction. A code the runtime set produces and the union does not name
    // travels to a widget whose types say it cannot exist, so the exhaustive switch has
    // no arm for it and the `default` written for the impossible is what runs.
    const missingFromUnion = FAILURE_CODES.filter((code) => !members.includes(code));
    expect(missingFromUnion).toEqual([]);
  });

  it('names the identical six values as FAILURE_CODES', () => {
    // The equality both differences imply, kept because it is the assertion a reader
    // scans for. Sorted on both sides: order is significant in `DECLARABLE`, where a
    // grant's own key order follows it and a test asserts that; it is not significant
    // here, and asserting it would make a harmless reordering of a union in a
    // documentation edit into a failing build.
    expect([...members].sort()).toEqual([...FAILURE_CODES].sort());
  });
});

/**
 * The recording operation's parameter list on the host-services contract.
 *
 * Anchored on the declaration inside `DeclarableServiceCalls`, up to the closing
 * parenthesis. `channel.ts` names `recordEvent` several times outside it — in
 * `DeclarableService`, in the docstring on `announce`, and in prose — so a pattern
 * swept across the file would happily match a sentence.
 */
const RECORD_EVENT_DECLARATION = /\n {2}recordEvent\(([^)]*)\)/;

describe('the recording operation has exactly one parameter', () => {
  // VIEW-03's guarantee is structural and not procedural: the reason a widget cannot
  // spoof an event's container, position, ordering, or learner is that there is no
  // parameter to put one in. TELEMETRY-020 and TELEMETRY-021 make the host derive all
  // of that from the event's origin, and the second parameter that used to sit here —
  // a free `payload` beside a free `type` — is exactly where a context field would ride
  // back in. A rule against spoofing is a thing a reviewer has to notice; no parameter
  // is a thing the compiler enforces.
  //
  // Read as text, like the vocabulary above, and for the same two reasons: a type-only
  // import would put an edge from `@webnubs/widget-base` to `@webnubs/protocol-types`
  // that this package's defining property is not having, and it would put a build
  // ordering between two packages that have none.

  const source = readFileSync(CHANNEL_TYPES, 'utf8');
  const declaration = RECORD_EVENT_DECLARATION.exec(source);

  it('found the recordEvent declaration in channel.ts', () => {
    // Anti-vacuity. A renamed or reformatted declaration makes every assertion below
    // read nothing, and an empty parameter list extracted from nothing would pass the
    // "not two parameters" check while proving nothing at all.
    expect(declaration).not.toBeNull();
  });

  const parameters = (declaration?.[1] ?? '')
    .split(',')
    .map((parameter) => parameter.trim())
    .filter((parameter) => parameter.length > 0);

  it('declares one parameter and not two', () => {
    expect(parameters).toHaveLength(1);
  });

  it('types that parameter as the telemetry union rather than a string', () => {
    // The count alone is not the guarantee. `recordEvent(type: string)` has one
    // parameter too, and it is the anti-pattern TELEMETRY-002's rationale names.
    expect(parameters[0]).toMatch(/:\s*TelemetryEvent$/);
  });

  it('keeps channel.ts free of imports while doing so', () => {
    // The union is a structural duplicate of `./telemetry.ts` precisely so that this
    // stays true. The conformance suite depends on `protocol-types`, so an edge added
    // here crosses the CONF-01 boundary with it — which is the constraint that made the
    // duplication the design rather than the shortcut.
    expect(source).not.toMatch(/^import\s/m);
    expect(source).not.toMatch(/from '\.\/telemetry/);
  });

  it('carries extensions on the duplicated event shape', () => {
    // TELEMETRY-032 and TELEMETRY-033 need somewhere to travel. Their absence from the
    // duplicated shape would be a silent half-correction: the signature would look
    // right and namespaced data would have nowhere to go.
    expect(source).toMatch(/extensions\?: TelemetryExtensions;/);
  });
});
