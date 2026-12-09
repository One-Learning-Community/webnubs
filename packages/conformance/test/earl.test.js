// The standards-vocabulary wrapper, and the refusal that is its whole reason to exist.
//
// WHY A WRAPPER AT ALL, GIVEN THAT THE VOCABULARY IS PUBLISHED AND `createEarlReport`
// IS ONE CALL. Because the published signature says the page address is optional and
// it is not. Omitted, the library reads `window.location.href` — which in this process
// is a `ReferenceError` thrown from inside a dependency, and in the other realm is
// `about:blank`, because `AxeBuilder.finishRun` folds the analysis on a freshly created
// blank page. A wrapper whose only job were to forward its arguments would be worth
// nothing; a wrapper that refuses the argument the library is willing to guess at is
// the difference between a message naming what is missing and a stack trace pointing at
// somebody else's code.
//
// THE TWO REFUSAL CASES ARE THE ANTI-VACUITY PROOF. A wrapper that stopped refusing
// would keep passing every other case in this file — the report would still be produced,
// still carry a URL, still have one assertion per rule outcome — and the only thing lost
// would be the diagnostic. So the refusal is asserted from both sides (`undefined` and
// the empty string) and each asserts the MESSAGE and not merely that something threw.
//
// This spec lives in `test/` (singular). `packages/conformance/tests/` is the Playwright
// directory, and the root `vitest.config.ts` node project includes
// `packages/*/test/**/*.test.{js,ts}`. Nothing here needs a browser: the subject is a
// pure transformation over arrays of plain objects, and `test/merge-runs.test.js` is the
// precedent for grading one of those directly rather than through a real analysis.

import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

import { foldRawAnalyses, toEarl, writeEarlReport } from '../src/earl.js';

/** A page address that looks like the one a real run produces. */
const PAGE_URL = 'http://127.0.0.1:51234/harness.html';

/** Scratch directories this file made, removed once at the end. */
const scratchDirs = [];

afterAll(() => {
  for (const dir of scratchDirs) rmSync(dir, { recursive: true, force: true });
});

/**
 * A scratch directory that is cleaned up after the file finishes.
 *
 * @returns {string}
 */
function scratchDir() {
  const dir = mkdtempSync(join(tmpdir(), 'webnubs-earl-'));
  scratchDirs.push(dir);
  return dir;
}

/**
 * One raw node result, in the shape the raw reporter produces.
 *
 * THE SELECTOR IS A NESTED ARRAY AND THAT IS THE ORDINARY CASE, NOT AN EDGE ONE. Measurement
 * of `[["#question", ".options"]]` against the built MCQ: each segment names
 * one hop of a shadow-piercing path, and every widget in this project renders into a
 * shadow root. It is carried verbatim — joining the segments produces a selector that
 * matches nothing, because each segment crosses a shadow boundary.
 *
 * @param {string[][]|string[]} selector
 * @param {'passed'|'failed'|'inapplicable'|'incomplete'} result
 * @returns {object}
 */
function node(selector, result) {
  return { node: { selector }, result };
}

/**
 * One raw per-rule entry.
 *
 * @param {string} id
 * @param {object} [outcomes]
 * @returns {object}
 */
function rule(id, { violations = [], passes = [], incomplete = [] } = {}) {
  return {
    id,
    helpUrl: `https://dequeuniversity.com/rules/axe/4.13/${id}`,
    description: `The ${id} rule`,
    violations,
    passes,
    incomplete,
    inapplicable: [],
  };
}

/** A raw analysis carrying one rule of each of the three node kinds, plus a fourth with none. */
const THREE_KINDS = [
  rule('color-contrast', { violations: [node([['#card', '.face']], 'failed')] }),
  rule('region', { passes: [node([['#webnubs-mount']], 'passed')] }),
  rule('aria-hidden-focus', { incomplete: [node(['main'], 'incomplete')] }),
  rule('html-has-lang'),
];

describe('toEarl — the page address is not optional', () => {
  it('refuses an absent address before the library is reached, naming the argument', () => {
    let thrown;
    try {
      toEarl([], undefined);
    } catch (error) {
      thrown = error;
    }

    expect(
      thrown,
      'toEarl([], undefined) did not throw. The library it wraps would have read ' +
        'window.location.href, which does not exist in this process — so the failure would ' +
        'have been a ReferenceError from inside a dependency rather than a message naming ' +
        'the missing argument. That refusal is the whole reason this wrapper exists.',
    ).toBeInstanceOf(Error);
    expect(thrown.message).toMatch(/url|address/i);
    // The message must say what would otherwise have happened, not merely that something
    // is missing: a reader who is told "url is required" goes looking for a url, and a
    // reader who is told the library falls back to a browser global understands why no
    // default could be supplied for them.
    expect(thrown.message).toMatch(/window\.location\.href/);
  });

  it('refuses an empty-string address the same way', () => {
    // ASSERTED SEPARATELY FROM THE UNDEFINED CASE, AND NOT AS A PARAMETER OF IT. The
    // library's own guard is `url ? url : window.location.href`, so an empty string takes
    // the fallback exactly as `undefined` does — but a wrapper written with `url ===
    // undefined` would let it through, produce a report whose subject is the empty string,
    // and publish a machine-readable claim about no page at all.
    expect(() => toEarl([], '')).toThrow(/url|address/i);
  });

  it('refuses the aggregate analysis shape, saying why it is not merely the wrong type', () => {
    // The aggregate `AxeResults` shape carries the same words as the raw one and a
    // different structure. Passed through, `rawResults.reduce` throws from inside the
    // dependency; passed as one of its arms (`analyze().violations`), every rule comes out
    // `earl:inapplicable` and the report is silently empty of findings.
    expect(() => toEarl({ violations: [], passes: [] }, PAGE_URL)).toThrow(/raw/i);
  });
});

describe('toEarl — the document', () => {
  it('carries the page address it was given, not a derived one', () => {
    const report = toEarl(THREE_KINDS, PAGE_URL);
    expect(report.url).toBe(PAGE_URL);
    expect(report['@type']).toBe('WebPage');
    expect(report['@context']).toBeTypeOf('object');
  });

  it('carries one assertion per rule outcome', () => {
    const report = toEarl(THREE_KINDS, PAGE_URL);

    // Four rules, one node outcome each, and the fourth rule contributes an
    // `inapplicable` assertion because it produced no node at all.
    expect(report.assertions).toHaveLength(4);
    for (const assertion of report.assertions) {
      expect(assertion['@type']).toBe('Assertion');
      expect(assertion.mode).toBe('earl:automatic');
      // The assertor identity is one of the three things a hand-rolled rule-to-outcome
      // map would have lost, and the reason the vocabulary is not hand-rolled.
      expect(assertion.assertedBy['doap:name']).toBe('Axe');
      expect(assertion.test['@id']).toMatch(/^https:\/\//);
    }
  });

  it('carries all three outcome kinds plus not-applicable, from one analysis', () => {
    const outcomes = toEarl(THREE_KINDS, PAGE_URL).assertions.map(
      (assertion) => assertion.result.outcome,
    );

    expect(outcomes).toContain('earl:failed');
    expect(outcomes).toContain('earl:passed');
    expect(outcomes).toContain('earl:incomplete');
    // The not-applicable distinction. A bespoke map keyed on violations would have no way
    // to say this at all, and a rule that did not apply would be indistinguishable from a
    // rule that passed.
    expect(outcomes).toContain('earl:inapplicable');
  });

  it('points at the first segment of a shadow-piercing selector rather than a joined one', () => {
    const failed = toEarl(THREE_KINDS, PAGE_URL).assertions.find(
      (assertion) => assertion.result.outcome === 'earl:failed',
    );

    expect(failed.result.pointer).toBe('#card');
    expect(failed.result.pointer).not.toContain('.face');
  });
});

describe('foldRawAnalyses — several states, one subject', () => {
  it('unions the rules of several analyses into one per-rule array', () => {
    const initial = [rule('region', { passes: [node([['#a']], 'passed')] })];
    const afterFlip = [
      rule('region', { passes: [node([['#b']], 'passed')] }),
      rule('color-contrast', { violations: [node([['#c']], 'failed')] }),
    ];

    const folded = foldRawAnalyses([initial, afterFlip]);

    expect(folded.map((entry) => entry.id).sort()).toEqual(['color-contrast', 'region']);
    const region = folded.find((entry) => entry.id === 'region');
    expect(region.passes).toHaveLength(2);
  });

  it('counts a node that passed the same rule in two states once', () => {
    // The subject of the vocabulary is a WEB PAGE, and the same node passing the same
    // rule in the initial render and again after a flip is one fact about that page, not
    // two. Without this the reference twins' two states would publish 48 assertions for
    // 24 nodes, and a consumer counting them would read the state walk as page size.
    const same = [rule('region', { passes: [node([['#a']], 'passed')] })];
    const folded = foldRawAnalyses([same, same]);

    expect(folded.find((entry) => entry.id === 'region').passes).toHaveLength(1);
  });

  it('keeps a rule that produced no node at all, so it still reports as not applicable', () => {
    const folded = foldRawAnalyses([[rule('html-has-lang')]]);

    expect(folded).toHaveLength(1);
    expect(toEarl(folded, PAGE_URL).assertions[0].result.outcome).toBe('earl:inapplicable');
  });
});

describe('writeEarlReport', () => {
  it('writes a file whose parsed content round-trips to an equal object', () => {
    const report = toEarl(THREE_KINDS, PAGE_URL);
    const path = join(scratchDir(), 'chromium.earl.json');

    expect(writeEarlReport(report, path)).toBe(path);
    expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual(report);
  });

  it('writes the document whole rather than progressively', () => {
    // The results writer's own shape, and for its reason: a file appended to in pieces is
    // a partial claim whenever the run ends between two of them, and a truncated
    // machine-readable claim is worse than an absent one because a consumer will parse it.
    const source = readFileSync(new URL('../src/earl.js', import.meta.url), 'utf8');
    expect(source).not.toMatch(/appendFileSync|createWriteStream/);
  });
});
