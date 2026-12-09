// A11Y-010's published record, pinned — the spec half of a two-sided contract.
//
// WHY A TEST ABOUT ONE REQUIREMENT'S TEXT LIVES IN THE TOOLING PACKAGE. Its subject is
// `spec/requirements.json`, which is the artifact this package produces and the only
// machine-readable statement of what A11Y-010 requires. `coverage.test.js` already reads
// the published record set for the two cases whose subject is the real registry, and this
// is a third; nothing else in the repository may import `spec/` without opening an import
// edge that does not otherwise exist.
//
// THE DEFECT THIS CLOSES IS A DISAGREEMENT, NOT A BUG IN EITHER HALF. Before the
// amendment this file pins, A11Y-010 required a BCP-47 language tag and every host in this
// repository delivered the empty string where the content declared no language. RFC 5646
// gives every tag a primary language subtag, so the empty string is not one, and the two
// halves of the protocol said different things. Only the implementation half was checked —
// `packages/widget-base/test/default-host-preferences.test.js`,
// `packages/viewer/test/browser/preferences.test.js` and
// `packages/studio-editor/test/preview.test.js` all pin the empty string, and would have
// gone on passing while the specification forbade it. The spec half had nothing at all.
//
// SO THE TWO HALVES ARE PINNED SEPARATELY AND BOTH MUST HOLD. A host that starts guessing
// a language fails the three implementation tests. A specification edit that withdraws the
// absent case — a tidy-up that restores "carrying a BCP-47 language tag" and nothing more —
// fails this one. Neither can move without the other being told, which is the property that
// was missing rather than the value that was wrong.
//
// THE PHRASES ARE MATCHED AS SUBSTRINGS OF THE NORMATIVE TEXT, NOT AS THE WHOLE OF IT. The
// whole text would fail on a comma and would be re-pasted rather than read, which is a test
// that reports editing rather than meaning. Each expectation below names one obligation the
// requirement has to keep carrying, and a rewording that keeps the obligation is expected to
// keep the phrase — this document's own convention is to state a value and then name it,
// so the phrases are the requirement's load-bearing nouns rather than its prose.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { RFC2119 } from '../src/extract.js';

const REPO_ROOT = path.join(import.meta.dirname, '..', '..', '..');

/** The published record set — the artifact `pnpm gate:requirements` regenerates. */
const published = JSON.parse(
  readFileSync(path.join(REPO_ROOT, 'spec', 'requirements.json'), 'utf8'),
);

const a11y010 = published.find((record) => record.id === 'A11Y-010');

describe('A11Y-010 as published', () => {
  it('exists, and is a normative host obligation', () => {
    // ANTI-VACUITY, and the reason it is first. Every expectation below reads a field of
    // `a11y010`, so a record that had been renumbered away would make them all throw on
    // `undefined` rather than report which guarantee broke — and CONFORM-003 forbids the
    // renumbering that is the only way this can happen.
    expect(a11y010).toBeDefined();
    expect(a11y010.target).toBe('host');
    expect(a11y010.normative).toBe(true);
    expect(a11y010.source.file).toBe('spec/protocol/07-accessibility.md');
  });

  it('names the empty string as the value for content that declares no language', () => {
    // The amendment WR-07 asked for. Without this clause the requirement forbids the value
    // all three hosts deliver, and the three implementation tests that pin that value are
    // pinning a violation.
    expect(a11y010.text).toContain('the empty string where none has');
  });

  it('forbids a host guessing or defaulting a language it was not given', () => {
    // The other half, and the half that keeps the empty string from reading as a licence to
    // be vague: the absent case is permitted BECAUSE nothing may be invented in its place.
    // A requirement carrying only the first clause would let a host answer `en` and call the
    // empty string one of its options.
    expect(a11y010.text).toContain(
      'never a tag the host inferred, defaulted, or otherwise guessed from an absent declaration',
    );
  });

  it('still requires a BCP-47 tag where a language HAS been declared', () => {
    // The obligation the amendment must not have loosened. "Either a tag or the empty
    // string" with no rule about which is which would be satisfied by a host that always
    // answered the empty string, which is the failure mode of naming an absent case badly.
    expect(a11y010.text).toContain('a BCP-47 language tag where a language has been declared');
  });

  it('carries the prohibition under its single recorded keyword', () => {
    // THE EXTRACTION TRAP, ASSERTED RATHER THAN REMEMBERED. `extract` records the FIRST
    // bolded RFC 2119 keyword in a blockquote and silently ignores every later one, while
    // the later one's SENTENCE still flows into `text` — measured while building this gate, where a
    // second bolded `MAY` left `keyword` at `MUST` and `gate:spec` green throughout. A
    // prohibition written as a second bolded `MUST NOT` would therefore arrive here wearing
    // the force of the obligation beside it, indistinguishable to anything that branches on
    // `keyword`.
    //
    // So: exactly one RFC 2119 keyword may appear in the recorded text, and it is the one
    // `keyword` names. Counting over `text` is what makes this checkable — `keyword` alone
    // cannot report a second keyword, which is precisely the defect.
    expect(a11y010.keyword).toBe('MUST');

    const appearing = RFC2119.filter((word) => a11y010.text.includes(word));
    // `MUST NOT` contains `MUST`, so a text carrying only `MUST NOT` would match both. The
    // filter is therefore asserted against the exact pair this requirement is allowed to
    // produce rather than against a length.
    expect(appearing).toEqual(['MUST']);
  });
});
