// The compatibility rule of D-03, as a table.
//
// The table form is the point rather than a convenience. The rule has one
// adjacency a future editor is overwhelmingly likely to invert — a host minor
// exactly equal to the widget's is compatible, one below is not — and a table
// puts both sides of that boundary on adjacent lines where inverting one
// without noticing the other is hard. Cases written as separate `it` blocks
// drift apart in the file and the boundary stops being visible at all.
//
// Every case carries the reason it is in the table. A row whose expectation
// changes and whose reason no longer matches it is a row somebody has to
// explain rather than re-record.

import { describe, expect, it } from 'vitest';
import { PROTOCOL_REVISION } from '../src/codes.js';
import { isCompatible, parseRevision } from '../src/version.js';

/** @type {ReadonlyArray<[string, unknown, object|null]>} */
const PARSE_CASES = [
  [
    'a revision with a pre-release tag',
    '0.3.0-draft',
    { major: 0, minor: 3, patch: 0, pre: 'draft' },
  ],
  ['a plain three-part revision', '1.2.3', { major: 1, minor: 2, patch: 3, pre: null }],
  ['null', null, null],
  ['undefined', undefined, null],
  ['the empty string', '', null],
  ['a two-part version', '1.2', null],
  ['words where numbers belong', 'one.two.three', null],
  ['a number rather than a string', 3, null],
];

/**
 * `[host, widget, expected, why]`.
 *
 * The rule: the majors must be equal, and the host's minor must be greater than
 * or equal to the widget's. Nothing else is consulted.
 */
/** @type {ReadonlyArray<[unknown, unknown, boolean, string]>} */
const COMPATIBILITY_CASES = [
  ['0.3.0-draft', '0.3.0-draft', true, 'identical revisions'],
  ['0.4.0-draft', '0.3.0-draft', true, 'host minor greater — a newer host runs an older widget'],
  // THE BOUNDARY. The row above and the row below are the two sides of it, and
  // the equality row is three lines up. Inverting the comparison flips this row
  // and the first one together.
  [
    '0.3.0-draft',
    '0.4.0-draft',
    false,
    'widget minor greater — the widget wants a service this host may not have',
  ],
  ['0.3.9-draft', '0.3.0-draft', true, 'patch is not consulted'],
  ['0.3.0-draft', '0.3.7-draft', true, 'patch is not consulted in the other direction either'],
  ['1.0.0', '0.9.0', false, 'major mismatch, host newer'],
  ['0.9.0', '1.0.0', false, 'major mismatch, host older'],
  ['0.3.0', '0.3.0-draft', true, 'a pre-release tag on one side never affects the verdict'],
  ['0.3.0-draft', '0.3.0', true, 'nor on the other side'],
  [
    null,
    '0.3.0-draft',
    false,
    'an absent host revision is incompatible, never compatible by default',
  ],
  ['0.3.0-draft', null, false, 'an absent widget revision is incompatible for the same reason'],
  [
    'nonsense',
    '0.3.0-draft',
    false,
    'an unparseable host revision is a host defect, and the answer is a verdict',
  ],
];

describe('parseRevision', () => {
  it.each(PARSE_CASES)('parses %s', (_label, input, expected) => {
    expect(parseRevision(input)).toEqual(expected);
  });

  it('parses the revision this substrate announces', () => {
    // Not a tautology: it is the only thing that catches a typo in the constant
    // itself. An unparseable PROTOCOL_REVISION makes every widget built on this
    // substrate incompatible with every host, including a correct one.
    expect(parseRevision(PROTOCOL_REVISION)).not.toBeNull();
  });
});

describe('isCompatible', () => {
  it.each(COMPATIBILITY_CASES)('%s host with %s widget is %s (%s)', (host, widget, expected) => {
    expect(isCompatible(host, widget)).toBe(expected);
  });

  it('accepts a host announcing exactly this substrate revision', () => {
    expect(isCompatible(PROTOCOL_REVISION, PROTOCOL_REVISION)).toBe(true);
  });

  it('defaults the widget side to this substrate revision when it is omitted', () => {
    expect(isCompatible(PROTOCOL_REVISION)).toBe(true);
  });

  it('does not read an explicit null as a request for that default', () => {
    // The distinction the default parameter makes, asserted rather than assumed:
    // an omitted argument is "I am this substrate", a null one is "a revision was
    // supplied and could not be read", and the second is never compatible.
    expect(isCompatible(PROTOCOL_REVISION, null)).toBe(false);
  });
});
