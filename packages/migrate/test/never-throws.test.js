// One case per route by which a runner that looks total throws anyway.
//
// §7 of `spec/protocol/13-migrations.md` enumerates four: a record's transform raises,
// the record list has a gap, two records claim one revision, the declared revision is
// ahead of the target. None is a defect in the runner's own code, which is why writing
// careful code is not a substitute for a case per route — and why every case below
// asserts `not.toThrow` EXPLICITLY before it asserts anything about the returned shape.
// A test that only inspected the result would report the same failure for "the runner
// raised" and for "the runner returned the wrong thing", and those are different bugs
// with different fixes.
//
// Four more cases cover routes the specification does not enumerate because they are not
// conditions it describes: a config that is `undefined` or `null`, a config carrying
// values JSON cannot represent, a thrown value whose own accessors raise, and an endpoint
// that is not a revision at all. Each is an input a caller can hand this function, and
// MIGRATE-017 admits no input for which it raises.
//
// THE CROSS-CASE HELPER IS THE POINT OF `runChecked`, AND IT IS WHY NO CASE CALLS `run`
// DIRECTLY. MIGRATE-026 forbids a stack trace, an exception object, or a host path on
// any entry, and a prohibition asserted case by case is a prohibition the next case
// forgets. Routing every call through one function makes the check something a new case
// inherits rather than something its author has to remember. The final assertion in the
// file is the anti-vacuity guard on the helper itself: a helper that inspected nothing
// would have reported nothing wrong, forever.

import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { WARNING_KINDS } from '../src/record.js';
import { run } from '../src/run.js';
import {
  BASE_CONFIG,
  chainInDescendingOrder,
  chainProducingUnrepresentableValues,
  chainWithDuplicateVersion,
  chainWithHole,
  chainWithThrowingStep,
  chainWithUndescribableThrow,
  wellFormedChain,
} from './fixtures/records.js';

const HERE = dirname(fileURLToPath(import.meta.url));

/** The two host paths an entry could plausibly have picked up, spelled from disk. */
const REPO_ROOT = resolve(HERE, '../../..');
const PACKAGE_PATH = `${sep}packages${sep}migrate`;

/** Every `kind` this file observed, and every entry the helper looked at. */
const kindsSeen = new Set();
let entriesInspected = 0;

/**
 * Call the runner and assert, on every entry it returns, what MIGRATE-026 forbids.
 *
 * @param {Parameters<typeof run>} args
 * @returns {ReturnType<typeof run>}
 */
function runChecked(...args) {
  const result = run(...args);

  expect(result).toBeTypeOf('object');
  expect(Array.isArray(result.warnings)).toBe(true);

  for (const entry of result.warnings) {
    entriesInspected += 1;
    kindsSeen.add(entry.kind);

    for (const [key, value] of Object.entries(entry)) {
      // No member named for a stack, whatever else it holds.
      expect(key).not.toMatch(/stack/i);
      // No captured exception. An entry is a structured record of protocol facts.
      expect(value).not.toBeInstanceOf(Error);

      if (typeof value === 'string') {
        // No path describing the machine the studio runs on. An author has no
        // relationship with it and could not act on a frame in a vendor's bundle.
        expect(value).not.toContain(REPO_ROOT);
        expect(value).not.toContain(PACKAGE_PATH);
      }
    }
  }

  return result;
}

describe('the runner returns a verdict for every input', () => {
  it('converts a transform that raises into a failed step and stops the chain', () => {
    // MIGRATE-018, MIGRATE-024, MIGRATE-025 in one case, because they are one behaviour.
    expect(() => run(chainWithThrowingStep, BASE_CONFIG, 1, 4)).not.toThrow();

    const { config, warnings } = runChecked(chainWithThrowingStep, BASE_CONFIG, 1, 4);

    expect(warnings.map((entry) => entry.kind)).toEqual(['applied', 'failed']);
    expect(warnings[1]).toMatchObject({ kind: 'failed', fromVersion: 2, toVersion: 3 });
    expect(warnings[1].reason).toContain('TypeError');

    // The returned config is the output of the LAST SUCCESSFUL step, which is what makes
    // this assertion worth three separate comparisons. Step 2 ran, so it is not the
    // input. Step 3 raised, so nothing it began is present. Step 4 never ran, so the
    // chain did not skip past the failure and carry on — the outcome MIGRATE-025 calls
    // the worse one available, because a config with steps 2 and 4 applied but not 3 is
    // at no revision at all.
    expect(config.trail).toEqual([2]);
    expect(config).not.toEqual(BASE_CONFIG);
    expect(config.trail).not.toContain(3);
    expect(config.trail).not.toContain(4);
  });

  it('reports a gap and applies nothing', () => {
    // MIGRATE-029. The chain is resolved before any transform is called, so the step
    // ahead of the hole is not applied either: a prefix of a chain already known not to
    // complete leaves the document at a revision it neither started at nor can finish at.
    expect(() => run(chainWithHole, BASE_CONFIG, 1, 4)).not.toThrow();

    const { config, warnings } = runChecked(chainWithHole, BASE_CONFIG, 1, 4);

    expect(warnings).toEqual([{ kind: 'gap', fromVersion: 2, toVersion: 3 }]);
    expect(config).toBe(BASE_CONFIG);
  });

  it('reports two records at one revision and applies nothing', () => {
    // MIGRATE-030. No tie-break is defensible, so this is a reported condition rather
    // than a resolution rule.
    expect(() => run(chainWithDuplicateVersion, BASE_CONFIG, 1, 4)).not.toThrow();

    const { config, warnings } = runChecked(chainWithDuplicateVersion, BASE_CONFIG, 1, 4);

    expect(warnings).toEqual([{ kind: 'duplicate-version', fromVersion: 2, toVersion: 3 }]);
    expect(config).toBe(BASE_CONFIG);
  });

  it('reports a declared revision ahead of the target and returns the config untouched', () => {
    // MIGRATE-031. There is no such thing as a downgrade record, so leaving the document
    // exactly as it was found is the only action that cannot make it worse.
    expect(() => run(wellFormedChain, BASE_CONFIG, 6, 4)).not.toThrow();

    const { config, warnings } = runChecked(wellFormedChain, BASE_CONFIG, 6, 4);

    expect(warnings).toEqual([{ kind: 'ahead-of-schema', fromVersion: 6, toVersion: 4 }]);
    expect(config).toBe(BASE_CONFIG);
  });

  it('returns a result for a config that is undefined and for one that is null', () => {
    expect(() => run(wellFormedChain, undefined, 1, 4)).not.toThrow();
    expect(() => run(wellFormedChain, null, 1, 4)).not.toThrow();

    const forUndefined = runChecked(wellFormedChain, undefined, 1, 4);
    const forNull = runChecked(wellFormedChain, null, 1, 4);

    for (const result of [forUndefined, forNull]) {
      expect(result).toHaveProperty('config');
      expect(result.warnings.map((entry) => entry.kind)).toEqual(['applied', 'applied', 'applied']);
    }
  });

  it('reports nothing at all when the declared revision equals the target', () => {
    // MIGRATE-028, and the empty record list is the same case: the window selects
    // nothing, so there is nothing to apply and nothing to report. Reporting a step here
    // would make an unedited document look edited, and a migration notice on a document
    // that did not migrate is what teaches an author to dismiss the next one.
    expect(() => run([], BASE_CONFIG, 4, 4)).not.toThrow();

    const { config, warnings } = runChecked([], BASE_CONFIG, 4, 4);

    expect(warnings).toEqual([]);
    expect(config).toBe(BASE_CONFIG);
  });

  it('applies exactly one step for a single-record window', () => {
    // MIGRATE-015's window has both bounds, and both mistakes are quiet. Including the
    // record whose version equals the declared revision re-applies a step the content
    // has already been through; excluding the one whose version equals the target leaves
    // the content a revision short of the schema it is about to be edited against.
    expect(() => run(wellFormedChain, BASE_CONFIG, 2, 3)).not.toThrow();

    const { config, warnings } = runChecked(wellFormedChain, BASE_CONFIG, 2, 3);

    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatchObject({ kind: 'applied', fromVersion: 2, toVersion: 3 });
    expect(config.trail).toEqual([3]);
  });

  it('applies records supplied newest first in ascending order', () => {
    // MIGRATE-016, asserted on the ORDERED SEQUENCE OF SOURCE REVISIONS in the returned
    // chain rather than on the final config. These three transforms append, so they do
    // not commute and the config would catch it — but a commutative pair would not, and
    // the property is about the order steps ran in, not about what they produced. The
    // chain log is where that order is observable whatever the transforms do.
    expect(() => run(chainInDescendingOrder, BASE_CONFIG, 1, 4)).not.toThrow();

    const { warnings } = runChecked(chainInDescendingOrder, BASE_CONFIG, 1, 4);

    expect(warnings.map((entry) => entry.fromVersion)).toEqual([1, 2, 3]);
    expect(warnings.map((entry) => entry.toVersion)).toEqual([2, 3, 4]);
  });

  it('carries values JSON cannot represent through untouched', () => {
    // The absence is the assertion. Nothing here clones, normalises, or rounds the
    // config through JSON: a value a transform returned is what the next transform must
    // receive, and a runner that repaired one on the way would make its own output
    // depend on what it thought the value ought to be.
    expect(() => run(chainProducingUnrepresentableValues, BASE_CONFIG, 1, 4)).not.toThrow();

    const { config, warnings } = runChecked(chainProducingUnrepresentableValues, BASE_CONFIG, 1, 4);

    expect(warnings.map((entry) => entry.kind)).toEqual(['applied', 'applied', 'applied']);
    expect(config.token).toBe(Symbol.for('webnubs.fixture'));
    expect(config.size).toBe(10n);
    expect(config.render).toBeTypeOf('function');
    expect(Object.hasOwn(config, 'cleared')).toBe(true);
    expect(config.cleared).toBeUndefined();
  });

  it('describes a thrown value whose own accessors raise', () => {
    // The guard around the transform is not the whole of totality. Deriving the reason
    // string is a second call into vendor code, made while handling the first one's
    // failure, and a runner that guarded one and not the other raises from inside its own
    // error path — where nothing is left to catch it.
    expect(() => run(chainWithUndescribableThrow, BASE_CONFIG, 1, 4)).not.toThrow();

    const { config, warnings } = runChecked(chainWithUndescribableThrow, BASE_CONFIG, 1, 4);

    expect(warnings.map((entry) => entry.kind)).toEqual(['applied', 'failed']);
    expect(warnings[1].reason).toBeTypeOf('string');
    expect(warnings[1].reason.length).toBeGreaterThan(0);
    expect(config.trail).toEqual([2]);
  });

  it('returns a verdict when an endpoint is not a revision at all', () => {
    // An interpretation, and it is recorded here rather than left to be inferred. A
    // declared or target revision that is not an integer leaves no window to resolve.
    // MIGRATE-023 forbids inventing a sixth `kind` for it, and `ahead-of-schema` is the
    // one whose defined behaviour — report, apply no record, return the config unchanged
    // — is exactly correct. MIGRATE-020 still requires two integers, and MIGRATE-027
    // still requires the offending value to travel unrepaired, so the entry does both:
    // the integers report 0, which no legitimate revision can be, and the values that
    // actually arrived are carried beside them.
    expect(() => run(wellFormedChain, BASE_CONFIG, undefined, 4)).not.toThrow();

    const { config, warnings } = runChecked(wellFormedChain, BASE_CONFIG, undefined, 4);

    expect(warnings).toEqual([
      {
        kind: 'ahead-of-schema',
        fromVersion: 0,
        toVersion: 4,
        declaredValue: undefined,
        targetValue: 4,
      },
    ]);
    expect(config).toBe(BASE_CONFIG);
  });

  it('refuses a record version that would otherwise reach an index operation', () => {
    // observed rather than argued. A record list arrives inside a widget
    // distribution, so a `version` is data somebody else wrote, and a string like
    // `__proto__` or `constructor` used as an index resolves to something callable on
    // almost any object. `resolveChain` drives its loop from the revisions the window
    // requires — integers it computed from its own arguments — so such a string is only
    // ever compared to one of them and never becomes an index at all.
    //
    // What this case can observe is the outcome: nothing is polluted, nothing is
    // applied, and the runner reports the `gap` that a revision nobody legitimately
    // supplied actually is. The mechanism itself is a property of the source, which is
    // why the comment in `record.js` carries the reasoning the way `buildGrant`'s does.
    const hostile = [
      { version: '__proto__', changelog: 'x', lossy: false, migrate: (config) => config },
      { version: 'constructor', changelog: 'x', lossy: false, migrate: (config) => config },
    ];

    expect(() => run(hostile, BASE_CONFIG, 1, 2)).not.toThrow();

    const { config, warnings } = runChecked(hostile, BASE_CONFIG, 1, 2);

    expect(warnings).toEqual([{ kind: 'gap', fromVersion: 1, toVersion: 2 }]);
    expect(config).toBe(BASE_CONFIG);
    expect(Object.hasOwn(Object.prototype, 'version')).toBe(false);
    expect({}.changelog).toBeUndefined();
  });

  it('inspected every entry this file produced, and produced every kind', () => {
    // Anti-vacuity on the cross-case helper, asserted last because it is a claim about
    // what the cases above did. A helper that iterated an empty array in every case
    // would have found no stack, no exception, and no host path — and would have proved
    // nothing at all. The twelve cases above produce twenty-two entries between them;
    // twelve is the floor rather than the exact count so that adding or reshaping a case
    // is not a failing test, while a helper that stopped looking is.
    expect(entriesInspected).toBeGreaterThanOrEqual(12);

    // And every kind the suite produced is one the specification closed the set at.
    // `WARNING_KINDS` is the closed five; a producer that invented a sixth would produce
    // entries every conformant consumer falls through.
    expect([...kindsSeen].filter((kind) => !WARNING_KINDS.includes(kind))).toEqual([]);
    expect([...kindsSeen].sort()).toEqual(
      ['applied', 'ahead-of-schema', 'duplicate-version', 'failed', 'gap'].sort(),
    );
  });
});
