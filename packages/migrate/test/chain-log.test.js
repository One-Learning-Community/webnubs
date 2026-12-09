// The reporting half of MIG-03: what an applied chain says about itself.
//
// MIGRATE-046 requires a host to put the applied chain in front of the person editing
// the content, with each step's changelog and lossy flag. This file asserts the runner
// produces something that can be — three entries in application order, each carrying the
// two revisions the step moved between and the two facts its record declared.
//
// The support sentence MIGRATE-046's rationale gives is the specification of this file:
// "Declared revision 3, applied 4 through 7, step 5 failed" resolves a ticket in a
// minute and is unreconstructable after the fact from anything else in the system,
// because the content that arrived at revision 3 no longer exists and the records that
// transformed it report nothing on their own. Every assertion below is one word of that
// sentence.

import { describe, expect, it } from 'vitest';
import { WARNING_KINDS } from '../src/record.js';
import { run } from '../src/run.js';
import {
  BASE_CONFIG,
  CHANGELOG_FOUR,
  CHANGELOG_THREE,
  CHANGELOG_TWO,
  wellFormedChain,
} from './fixtures/records.js';

describe('the warnings vocabulary', () => {
  it('is closed at five, in the specification order', () => {
    // MIGRATE-019 and MIGRATE-023. Order is significant and is that requirement's own
    // reading order, so a reordering in `record.js` is a failing test here rather than a
    // surprise in a debugger, and a sixth member is a specification minor rather than an
    // edit to a constant.
    expect([...WARNING_KINDS]).toEqual([
      'applied',
      'failed',
      'gap',
      'duplicate-version',
      'ahead-of-schema',
    ]);
    expect(Object.isFrozen(WARNING_KINDS)).toBe(true);
  });
});

describe('the chain a clean run reports', () => {
  const { config, warnings } = run(wellFormedChain, BASE_CONFIG, 1, 4);

  it('reports one applied entry per step, in application order', () => {
    expect(warnings).toHaveLength(3);
    expect(warnings.map((entry) => entry.kind)).toEqual(['applied', 'applied', 'applied']);

    // Read as a sequence of events rather than as a set of steps in no particular
    // relation to each other, which is the second thing ascending order buys
    // (MIGRATE-016). Each entry's `fromVersion` is the previous entry's `toVersion`.
    expect(warnings.map((entry) => [entry.fromVersion, entry.toVersion])).toEqual([
      [1, 2],
      [2, 3],
      [3, 4],
    ]);
  });

  it('carries each record changelog verbatim', () => {
    // MIGRATE-021, and the comparison is against the value the record itself carries
    // rather than against a second copy of the sentence. A test that retyped the string
    // would pass while the runner trimmed it, retitled it, or truncated it for a notice
    // that has not been designed yet — and the changelog is the only text in the entire
    // system that explains to an author why their document changed. Everything else
    // available at that moment is a pair of integers.
    expect(warnings.map((entry) => entry.changelog)).toEqual([
      CHANGELOG_TWO,
      CHANGELOG_THREE,
      CHANGELOG_FOUR,
    ]);

    for (const entry of warnings) {
      expect(entry.changelog).toBeTypeOf('string');
      expect(entry.changelog.length).toBeGreaterThan(0);
    }
  });

  it('carries each lossy flag verbatim rather than deriving it from the run', () => {
    // MIGRATE-005 and MIGRATE-021 together, and this is the assertion the fixture was
    // built for. Step 3 declares itself lossy and, on THIS document, loses nothing — the
    // config that came out of it carries every key that went in. A runner deriving the
    // flag by comparing before against after would therefore report `false`, which is
    // the silent data loss this specification refuses everywhere else, arriving on the
    // one document where it happens not to matter.
    expect(warnings.map((entry) => entry.lossy)).toEqual([false, true, false]);

    const beforeStepThree = run(wellFormedChain, BASE_CONFIG, 1, 2).config;
    const afterStepThree = run(wellFormedChain, BASE_CONFIG, 1, 3).config;

    for (const key of Object.keys(beforeStepThree)) {
      expect(Object.hasOwn(afterStepThree, key)).toBe(true);
    }
    expect(afterStepThree.heading).toBe(beforeStepThree.heading);
    expect(afterStepThree.body).toBe(beforeStepThree.body);

    // Nothing was lost, and the step still reports that it could have been.
    const stepThreeEntry = run(wellFormedChain, BASE_CONFIG, 2, 3).warnings[0];
    expect(stepThreeEntry.lossy).toBe(true);
  });

  it('applied every step to the config it reported applying', () => {
    // The chain log and the config are two accounts of one run, and a log that agreed
    // with itself while disagreeing with the document would be worse than no log. The
    // trail is the document's own record of which transforms touched it.
    expect(config.trail).toEqual([2, 3, 4]);
    expect(config.trail).toEqual(warnings.map((entry) => entry.toVersion));
  });

  it('reports a kind from the closed set on every entry, and two integers', () => {
    // MIGRATE-019 and MIGRATE-020. Required on every kind rather than on some, so that a
    // consumer rendering the chain has one shape to render and a support conversation has
    // one thing to ask for.
    for (const entry of warnings) {
      expect(WARNING_KINDS).toContain(entry.kind);
      expect(Number.isInteger(entry.fromVersion)).toBe(true);
      expect(Number.isInteger(entry.toVersion)).toBe(true);
    }
  });
});
