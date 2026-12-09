// What `migrate.js` and its test rigs assume about the corpus, asserted rather than assumed.
//
// Two assumptions had no pin, and both fail in the same unhelpful way — an exception from deep
// inside a grader, or a test whose premise is quietly false.
//
//   IN-03: the identical-request collision refusal existed in three copies and nothing drove
//          any of them with the colliding pair, so deleting all three was green.
//   IN-04: the migrate graders name corpus cases as string literals. `caseNamed('out-of-order')
//          .expect` throws a TypeError if the corpus renames that case, and the modules guard a
//          missing GRADE entry precisely because an unguarded throw "rejects the whole run —
//          loud, but total". The same exposure existed for case names, unguarded.

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MIGRATE_RUNNER_CASES } from '../src/host-tier/cases.js';
import { caseNamed, createScope } from '../src/host-tier/migrate-scope.js';
import { casesSharingRequestWith, requireAddressable } from './support/migrate-rigs.js';

const CASE_NAMES = MIGRATE_RUNNER_CASES.map((entry) => entry.name);

const HOST_TIER = fileURLToPath(new URL('../src/host-tier', import.meta.url));

/**
 * The migrate tier's own sources, READ from the directory rather than listed.
 *
 * The graders live in `migrate-chain.js`, `migrate-entries.js`, `migrate-disclosure.js` and
 * `migrate-config.js`, and a hand-written list is one somebody can forget to extend — a
 * forgotten file is a set of hard-coded case names this join never sees, which is the exact
 * state it exists to rule out. `host-covers-join.test.js` reads the same directory the same
 * way and for the same reason.
 */
const migrateSources = () =>
  readdirSync(HOST_TIER)
    .filter((name) => /^migrate(-[a-z-]+)?\.js$/.test(name))
    .sort()
    .map((name) => ({ name, source: readFileSync(join(HOST_TIER, name), 'utf8') }));

describe('the migrate corpus contract', () => {
  it('refuses a case that a request-keyed rig cannot address', () => {
    // The guard round 4 asked for, now driven with the pair that motivated it. Without this
    // the refusal is three copies of unexercised code.
    const colliding = CASE_NAMES.filter((name) => casesSharingRequestWith(name).length > 1);
    expect(
      colliding.length,
      'no corpus cases share a request any more — if that is deliberate, this case and the ' +
        'three `requireAddressable` call sites can go; until then it must have a subject',
    ).toBeGreaterThan(0);
    for (const name of colliding) {
      expect(() => requireAddressable(name, 'mutating')).toThrow(/ambiguous/);
    }
    // And an addressable case is not refused, so the guard is not simply always-on.
    expect(() => requireAddressable('no-leakage', 'mutating')).not.toThrow();
  });

  it('refuses a corpus case name the corpus does not define, at every reader', () => {
    // ROUND 6, WR-01. The pin below greps a CALL SHAPE, and the graders do not all use one:
    // `gap`, `duplicate-version` and `ahead-of-schema` arrive as arguments to
    // `findingVerdict`, and `ascending-order` through a local helper. Measured against a copy
    // of src/ with one case renamed, the grep stayed green while the run did not:
    //
    //   rename `gap` -> `missing-record`     WHOLE RUN REJECTED: TypeError reading 'expect'
    //   rename `raising-record` -> `…`       {pass:14, fail:1} — a conformant host FAILED on
    //                                        MIGRATE-022, naming a case that no longer exists
    //
    // The second is the worse one, and neither is reachable now: every name-keyed reader
    // routes through `requireCase`, so a rename is one error that names the case and the file
    // to fix, rather than a TypeError or an invented verdict from an empty read.
    const scope = createScope(new Map(), ['migrated']);
    const readers = [
      ['caseNamed', (name) => caseNamed(name)],
      ['answerFor', (name) => scope.answerFor(name)],
      ['responseOf', (name) => scope.responseOf(name)],
      ['rawWarnings', (name) => scope.rawWarnings(name)],
      ['entriesOf', (name) => scope.entriesOf(name)],
      ['configOf', (name) => scope.configOf(name)],
      ['appliedIn', (name) => scope.appliedIn(name)],
      ['failedIn', (name) => scope.failedIn(name)],
    ];
    for (const [label, read] of readers) {
      expect(() => read('missing-record'), `${label} must refuse a name the corpus lacks`).toThrow(
        /corpus case "missing-record", which cases.js does not define/,
      );
    }
    // And a real name is not refused, so the guard is not simply always-on.
    for (const [label, read] of readers) {
      expect(
        () => read('no-leakage'),
        `${label} must accept a name the corpus defines`,
      ).not.toThrow();
    }
  });

  it('names only corpus cases that exist, everywhere the graders hard-code one', () => {
    // The static cross-check. `requireCase` above is what actually carries this property — it
    // sees every route to the corpus, and this grep sees whichever literals its pattern
    // covers. It is kept because it fails at TEST time rather than at grading time, and a
    // rename caught while reading the diff is cheaper than one caught by a red suite.
    const sources = migrateSources();
    expect(
      sources.map((entry) => entry.name),
      'the migrate tier reads as a single file — the module pattern above has drifted',
    ).toContain('migrate.js');
    const referenced = sources.flatMap(({ name, source }) =>
      [
        ...source.matchAll(
          /(?:caseNamed|appliedIn|failedIn|entriesOf|configOf|rawWarnings)\('([^']+)'\)/g,
        ),
      ].map((match) => ({ file: name, cse: match[1] })),
    );
    expect(
      referenced.length,
      'no hard-coded case names found — the pattern above has drifted from the source',
    ).toBeGreaterThan(0);
    const missing = referenced.filter((entry) => !CASE_NAMES.includes(entry.cse));
    expect(
      missing.map((entry) => `${entry.file}: ${entry.cse}`),
      'a migrate source names corpus case(s) that do not exist. Every one is a TypeError at ' +
        'grading time, which rejects the whole run rather than producing a verdict — the same ' +
        'failure mode the missing-GRADE-entry guard exists to prevent.',
    ).toEqual([]);
  });
});
