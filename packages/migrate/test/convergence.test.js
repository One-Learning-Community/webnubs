// MIG-02: content authored at every historical revision lands on the current one.
//
// THE NO-GAPS ASSERTION COMES FIRST AND IS NOT OPTIONAL. A matrix that silently
// iterated over two fixtures would report convergence and mean nothing — it would
// be green on the day somebody deleted `v2.json` while chasing an unrelated
// failure, and green forever after. This is the discipline
// `packages/widget-base/test/no-lit-in-main.test.js` states for its own graph
// walk, applied to a different shape: prove the corpus is complete before
// believing what the corpus does not report.
//
// The guard needs a guard, and that is why the block below asserts the scan found
// something before it asserts what the scan contains. `Math.max()` of an empty
// array is `-Infinity`, so a directory read that returned nothing would produce an
// empty required range, compare it against an empty found set, and pass. That is
// the same vacuity one layer down, and it is the failure mode this whole file is
// built to refuse.
//
// WHAT "STILL VALIDATES" HAS TO MEAN HERE, because the loose reading of it is
// wrong and the wrongness is not obvious. A converged config in this fixture
// carries needs-attention holes by construction: revision 3 makes `audience`
// required with no default and its record cannot invent one, and revision 4's
// items require a `weight` for the same reason. MIGRATE-045 requires such content
// to open and render; MIGRATE-044 refuses only to publish it. So demanding
// `valid: true` on the converged config would be demanding the specification be
// broken.
//
// What earns its keep instead is a three-link chain, and it is worth writing out
// because no one of the three says the thing on its own:
//
//   1. the converged config strictly equals the hand-authored expectation;
//   2. the hand-authored ATTENDED document, stripped of exactly the members the
//      holes stand for, strictly equals that same expectation — so it is the
//      expectation plus those members and nothing else;
//   3. the attended document validates CLEAN.
//
// Together those say what the loose assertion was reaching for: the chain
// converged on a shape the current schema still describes, and the only thing
// between it and validity is the author's attention. Link 1 alone cannot say it —
// a wrong expectation and a wrong chain agree with each other. Link 3 alone cannot
// say it either, because it is a claim about a document the chain never produced.
// It is the middle link that ties the two together, and it is the one an
// unthinking edit to `attended-v4.json` would break. See
// `fixtures/widget/README.md`.

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { validate } from '@webnubs/content-validate';
import { verifyFormSchema } from '@webnubs/form-schema';
import { run } from '../src/run.js';
import { migrations } from './fixtures/widget/migrations.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const WIDGET = resolve(HERE, 'fixtures/widget');
const SCHEMAS = join(WIDGET, 'schemas');
const CONTENT = join(WIDGET, 'content');

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

/**
 * The revisions a directory carries, read from filenames.
 *
 * Read from disk rather than written down, because a list written down is a list
 * that agrees with the directory only until somebody adds a file.
 *
 * @param {string} directory
 * @param {RegExp} pattern A pattern whose first capture group is the revision.
 * @returns {number[]} Ascending.
 */
function revisionsIn(directory, pattern) {
  return readdirSync(directory)
    .map((name) => pattern.exec(name))
    .filter((match) => match !== null)
    .map((match) => Number(match[1]))
    .sort((a, b) => a - b);
}

/** `[from, from+1, …, to]`. */
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, index) => from + index);

const schemaRevisions = revisionsIn(SCHEMAS, /^v(\d+)\.form-schema\.json$/);
const contentRevisions = revisionsIn(CONTENT, /^v(\d+)\.json$/);

/**
 * The revision the chain converges on — the highest schema on disk, not a
 * constant. A constant here would be a second place the current revision is
 * recorded, and a second place is where the two come to disagree.
 */
const CURRENT = schemaRevisions.length === 0 ? 0 : Math.max(...schemaRevisions);

const schemaAt = (revision) => readJson(join(SCHEMAS, `v${revision}.form-schema.json`));
const contentAt = (revision) => readJson(join(CONTENT, `v${revision}.json`));

const expectedCurrent = readJson(join(CONTENT, 'expected-v4.json'));
const attendedCurrent = readJson(join(CONTENT, 'attended-v4.json'));

/**
 * The content files that are not a per-revision document, enumerated.
 *
 * Enumerated rather than ignored, so that a stray file cannot sit in the corpus
 * unexamined — including one named `v5.json.bak` by somebody mid-edit, which the
 * revision pattern would skip and nothing else would notice.
 */
const SUPPORTING_CONTENT = Object.freeze([
  'attended-v4.json',
  'expected-v4.json',
  'lossless-v1.json',
]);

/**
 * The JSON pointer of every object that is missing a required member, when the
 * document authored at a revision is validated against that revision's own
 * schema.
 *
 * Hand-written, and it is the specification of the fixture rather than an
 * observation of it: revision 3 introduces `audience` and revisions 1 and 2 have
 * no hole at all, so a change that made revision 1 report one is a change to what
 * this fixture is for. The pointers name the OBJECT missing a member rather than
 * the missing member itself, because that is what the validator reports and
 * parsing a member name out of a human-readable message would make this assertion
 * a hostage to that message's wording.
 */
const ATTENTION_POINTERS = Object.freeze({
  1: Object.freeze([]),
  2: Object.freeze([]),
  3: Object.freeze(['']),
  4: Object.freeze(['', '/hints/0', '/hints/1']),
});

/** Every `required` failure in a verdict, as the pointer it was reported at. */
const requiredPointersOf = (verdict) =>
  verdict.errors.filter((error) => error.keyword === 'required').map((error) => error.instancePath);

/**
 * Remove exactly the members the fixture's needs-attention holes stand for.
 *
 * Deletion rather than insertion, deliberately. An `attend` helper that inserted
 * values would be a second place those values are written, and a mistake in it
 * would launder a converged config into validity — which is precisely the thing
 * the clean-verdict assertion is supposed to rule out. Stripping the hand-authored
 * attended document back down and comparing it to the expectation proves the
 * attended document is the expectation plus exactly these members and nothing
 * else, and that is a claim a mistake here cannot fake in the useful direction.
 *
 * @param {Record<string, unknown>} config
 */
function stripAttention(config) {
  const stripped = { ...config };
  delete stripped.audience;

  if (Array.isArray(stripped.hints)) {
    stripped.hints = stripped.hints.map((item) => {
      const copy = { ...item };
      delete copy.weight;
      return copy;
    });
  }

  return stripped;
}

/** How many matrix cases actually executed. Asserted at the end of the file. */
let casesExecuted = 0;

/**
 * The four assertions the matrix makes, in one helper both the matrix and its own
 * anti-vacuity guard route through.
 *
 * Every failure message names the revision. A matrix failure that said only "did
 * not converge" would leave a reader diffing four documents to find out which one
 * moved.
 *
 * @param {number} revision The revision the document is declared at.
 * @param {unknown} document The config as authored at that revision.
 */
function assertConverges(revision, document) {
  const { config, warnings } = run(migrations, document, revision, CURRENT);

  // 1. No failure entry — and stated as "every entry is `applied`" rather than as
  //    "no entry is `failed`", because the latter is satisfied by a `gap`, a
  //    `duplicate-version` and an `ahead-of-schema` alike, each of which applies
  //    nothing at all and would leave the config sitting at its declared revision
  //    while this assertion reported success.
  expect(
    warnings.map((entry) => entry.kind),
    `revision ${revision} produced a chain entry that is not an applied step`,
  ).toStrictEqual(Array.from({ length: CURRENT - revision }, () => 'applied'));

  // The steps ran in ascending order and covered the window exactly (MIGRATE-015,
  // MIGRATE-016). Asserted on the log rather than only on the config: two
  // transforms that happened to commute would give the right config from the
  // wrong order, and the log is where the order is observable.
  expect(
    warnings.map((entry) => entry.fromVersion),
    `revision ${revision} did not apply its steps in ascending order`,
  ).toStrictEqual(range(revision, CURRENT - 1));

  // 2. Deep equality against the hand-authored expectation. `toStrictEqual` rather
  //    than `toEqual`: the loose matcher treats a key holding `undefined` as an
  //    absent key, and absence versus a present falsy-or-undefined value is the
  //    exact distinction MIGRATE-041 and MIGRATE-042 turn on. A hand-written
  //    recursive compare would get that wrong quietly, which makes the suite
  //    weaker rather than louder.
  expect(
    config,
    `revision ${revision} did not converge on the expected revision-${CURRENT} config`,
  ).toStrictEqual(expectedCurrent);

  // 3. The absences the converged config carries are EXACTLY the specified ones:
  //    no fewer, which is a record that invented a value nobody chose, and no
  //    more, which is a record that dropped one somebody wrote. That is all this
  //    assertion claims — the wider claim, that nothing else about the shape is
  //    wrong, is the three-link chain in the header and lives in the third
  //    `describe` below. See there for why neither half stands alone.
  const atCurrent = validate(config, schemaAt(CURRENT));
  expect(
    requiredPointersOf(atCurrent),
    `revision ${revision} converged on a config whose absences are not the specified ones`,
  ).toStrictEqual([...ATTENTION_POINTERS[CURRENT]]);

  // 4. The document as authored also validates against its OWN revision's schema,
  //    apart from the holes that revision specifies. A fixture authored wrong then
  //    fails as a fixture problem, here, rather than surfacing three assertions
  //    later as a convergence problem it is not.
  const atOwn = validate(document, schemaAt(revision));
  expect(
    requiredPointersOf(atOwn),
    `the document authored at revision ${revision} has absences its own schema did not specify`,
  ).toStrictEqual([...ATTENTION_POINTERS[revision]]);
  expect(
    atOwn.valid,
    `the document authored at revision ${revision} is invalid for a reason other than a specified absence`,
  ).toBe(ATTENTION_POINTERS[revision].length === 0);

  casesExecuted += 1;
}

describe('the fixture corpus is complete before anything is concluded from it', () => {
  it('found schemas and documents at all', () => {
    // The guard on the guard. Every set-equality assertion below compares against
    // a range derived from what the scan found, so a scan that found nothing would
    // compare an empty set against an empty range and pass forever.
    expect(schemaRevisions.length).toBeGreaterThan(0);
    expect(contentRevisions.length).toBeGreaterThan(0);
    expect(Number.isInteger(CURRENT)).toBe(true);

    // A chain with no step is not a chain, and a fixture that had collapsed to one
    // revision would satisfy every convergence assertion in this file vacuously.
    expect(CURRENT).toBeGreaterThanOrEqual(2);
  });

  it('has no version gaps — a schema and a document at every revision from 1 to the current one', () => {
    // Set equality against the full integer range, not a count. A count is
    // satisfied by four documents at revisions 1, 2, 2 and 5.
    expect(schemaRevisions).toStrictEqual(range(1, CURRENT));
    expect(contentRevisions).toStrictEqual(range(1, CURRENT));
  });

  it('carries no unexamined file in the content directory', () => {
    const supporting = readdirSync(CONTENT)
      .filter((name) => !/^v\d+\.json$/.test(name))
      .sort();

    expect(supporting).toStrictEqual([...SUPPORTING_CONTENT]);
  });

  it('names its revision in each schema as well as in each filename', () => {
    // The filename and the document have to agree, or the matrix resolves a chain
    // against one number and validates against another.
    for (const revision of schemaRevisions) {
      expect(schemaAt(revision).configVersion).toBe(revision);
    }
  });

  it('publishes a record for every revision from 2 to the current one', () => {
    // MIGRATE-012: the history is complete. A build shipping only the newest step
    // passes every test its author is likely to write and cannot open anything
    // older than one revision back.
    expect([...migrations].map((record) => record.version).sort((a, b) => a - b)).toStrictEqual(
      range(2, CURRENT),
    );
  });

  it('passes the install gate at every revision', () => {
    // The four schemas are what a widget vendor would ship, so they are held to
    // what a vendor's schemas are held to. A fixture that could not be installed
    // would be proving convergence over a document nobody could ever author
    // against.
    for (const revision of schemaRevisions) {
      expect(verifyFormSchema(schemaAt(revision))).toStrictEqual({ ok: true });
    }
  });
});

describe('every revision converges on the current one', () => {
  for (const revision of contentRevisions) {
    it(`revision ${revision} converges, in order, on a shape the current schema describes`, () => {
      assertConverges(revision, contentAt(revision));
    });
  }

  it('would report which revision diverged — the comparison is not vacuous', () => {
    // The matrix's own anti-vacuity assertion, and it is the one the prior waves
    // of this project were burned by: a comparison that is structurally incapable
    // of reporting a difference passes on every fixture, including the broken one.
    // So the same helper the matrix routes through is driven with a document that
    // must NOT converge, and both halves are asserted — that it fails at all, and
    // that the failure names the revision rather than leaving a reader to diff
    // four documents.
    const diverged = { ...contentAt(1), heading: 'Respiration' };

    expect(() => assertConverges(1, diverged)).toThrowError(/revision 1 did not converge/);
  });

  it('ran one case per revision', () => {
    // The count is asserted after the fact rather than assumed from the loop. A
    // collection-time bug that registered no `it` at all — an empty
    // `contentRevisions`, a `describe` that returned early — would leave every
    // assertion above unrun and this file reporting success.
    //
    // The divergence guard routes through the same helper and does not contribute:
    // it throws at the convergence assertion, which is before the increment. So
    // the expected count is exactly the number of revisions in the corpus.
    expect(casesExecuted).toBe(CURRENT);
  });
});

describe('the converged shape is valid once its holes are attended to', () => {
  it('is refused as it stands, and the refusal is the publish gate rather than a defect', () => {
    // Anti-vacuity for the assertion below: if the expectation validated clean as
    // it stands, "filling the holes makes it valid" would be a statement about
    // nothing.
    const verdict = validate(expectedCurrent, schemaAt(CURRENT));

    expect(verdict.valid).toBe(false);
    expect(requiredPointersOf(verdict)).toStrictEqual([...ATTENTION_POINTERS[CURRENT]]);
  });

  it('differs from the attended document in exactly the members the holes stand for', () => {
    // Proves the attended document is the expectation plus `audience` and a
    // `weight` per hint, and nothing else — so the clean verdict below cannot have
    // been bought by some other edit smuggled into that file.
    expect(stripAttention(attendedCurrent)).toStrictEqual(expectedCurrent);
  });

  it('validates clean once they are supplied', () => {
    // THIS IS THE ASSERTION THAT EARNS ITS KEEP. A chain can converge on a shape
    // the schema no longer accepts — a renamed key the record forgot, a type the
    // collapse changed — and without this the suite passes green while the content
    // still will not open. Deep equality against the expectation cannot catch it,
    // because a wrong expectation and a wrong chain agree with each other.
    expect(validate(attendedCurrent, schemaAt(CURRENT)).valid).toBe(true);
  });
});

describe('the edges', () => {
  it('applies the same records in the same order however they were supplied', () => {
    const supplied = [...migrations].map((record) => record.version);
    const ascending = [...migrations].sort((a, b) => a.version - b.version);

    // Anti-vacuity. If the fixture happened to be exported in ascending order,
    // this test would compare a list against a copy of itself and MIGRATE-016
    // would go unchecked. The fixture is shuffled on purpose; this is what keeps
    // it that way.
    expect(supplied).not.toStrictEqual([...ascending].map((record) => record.version));

    const shuffledRun = run(migrations, contentAt(1), 1, CURRENT);
    const ascendingRun = run(ascending, contentAt(1), 1, CURRENT);

    expect(shuffledRun.config).toStrictEqual(ascendingRun.config);

    // Asserted on the log as well as on the config, because two transforms that
    // commuted would produce one config from either order and hide the bug the
    // requirement exists to prevent.
    const sources = (result) => result.warnings.map((entry) => entry.fromVersion);
    expect(sources(shuffledRun)).toStrictEqual(range(1, CURRENT - 1));
    expect(sources(ascendingRun)).toStrictEqual(range(1, CURRENT - 1));
  });

  it('returns the config untouched when the declared revision equals the target', () => {
    // MIGRATE-028. Reported as nothing at all rather than as a step that did no
    // work: a migration notice on a document that did not migrate is what teaches
    // an author to dismiss migration notices, and the next one will matter.
    const document = contentAt(CURRENT);
    const { config, warnings } = run(migrations, document, CURRENT, CURRENT);

    // Identity, not merely equality — nothing cloned it, normalised it, or rounded
    // it through JSON on the way out.
    expect(config).toBe(document);
    expect(warnings).toStrictEqual([]);
  });

  it('applies neither duplicate when two records claim one revision', () => {
    // MIGRATE-030. The duplicate is a record that stamps a sentinel, so "neither
    // was applied" is observable rather than inferred: were either applied, the
    // sentinel or the rename would be in the result.
    const duplicate = Object.freeze({
      version: 3,
      changelog: 'A second record claiming revision 3.',
      lossy: false,
      migrate: (config) => ({ ...config, duplicateWasApplied: true }),
    });

    const document = contentAt(1);
    const { config, warnings } = run([...migrations, duplicate], document, 1, CURRENT);

    expect(warnings).toStrictEqual([{ kind: 'duplicate-version', fromVersion: 2, toVersion: 3 }]);

    // The config is the document as it arrived. `heading` is still `heading`, so
    // revision 2 did not run either — resolution completes before any transform is
    // called, and a chain already known not to complete applies no record at all
    // rather than the ones ahead of the defect.
    expect(config).toStrictEqual(document);
    expect(Object.hasOwn(config, 'duplicateWasApplied')).toBe(false);
    expect(Object.hasOwn(config, 'heading')).toBe(true);
  });

  it('returns for an empty record list and for a null config', () => {
    const document = contentAt(CURRENT);

    // An empty list with declared equal to target is MIGRATE-028's second
    // paragraph: the window selects nothing, so there is nothing to apply and
    // nothing to report.
    const empty = run([], document, CURRENT, CURRENT);
    expect(empty.config).toBe(document);
    expect(empty.warnings).toStrictEqual([]);

    // A null config is a value a caller can hand the runner, so MIGRATE-017 admits
    // it. Every transform in the fixture is total over it — a vendor's records are
    // where this obligation actually lands — and the runner carries the result
    // through unrepaired.
    let nulled;
    expect(() => {
      nulled = run(migrations, null, 1, CURRENT);
    }).not.toThrow();
    expect(nulled.config).toBeNull();
  });

  it('reports the lossy flag on a document that lost nothing', () => {
    // MIGRATE-005's second paragraph, and the fixture is built for it: this
    // document has no `footnote`, so revision 4's collapse has no second slot to
    // flatten and nothing is dropped. The flag is still true, because it is the
    // record author's declaration about the transform rather than an observation
    // about this run. A runner deriving it per run would go quiet on exactly the
    // documents where the author got lucky, and stay quiet on the one where the
    // loss was real.
    const document = readJson(join(CONTENT, 'lossless-v1.json'));
    const { config, warnings } = run(migrations, document, 1, CURRENT);

    const lastStep = warnings.at(-1);
    expect(lastStep.toVersion).toBe(CURRENT);
    expect(lastStep.lossy).toBe(true);

    // And nothing was in fact dropped: every text the document carried is present
    // in the result, one hint per source, with nothing left behind. Without this
    // the test would prove the flag fires and not that this is the case where
    // firing is the interesting thing.
    expect(Object.hasOwn(document, 'footnote')).toBe(false);
    expect(config.hints).toStrictEqual([{ text: document.summary }]);
  });
});

describe('the records are published away from the render path', () => {
  it('offers two importable entry points whose targets differ', () => {
    const manifest = readJson(join(WIDGET, 'package.json'));
    const entries = Object.entries(manifest.exports).filter(([key]) => key !== './package.json');

    expect(entries).toHaveLength(2);
    expect(new Set(entries.map(([, target]) => target)).size).toBe(2);
  });

  it('carries the records on one of them and not on the other', async () => {
    // D-05 and MIGRATE-009, asserted rather than described. The two targets are
    // resolved from the export map itself, so renaming a file without updating the
    // map fails here rather than at the point a host cannot resolve it.
    const manifest = readJson(join(WIDGET, 'package.json'));
    const load = (target) => import(pathToFileURL(join(WIDGET, target)).href);
    const elementModule = await load(manifest.exports['.']);
    const migrationsModule = await load(manifest.exports['./migrations']);

    const carriesRecords = (module) =>
      Object.values(module).some(
        (value) =>
          Array.isArray(value) && value.some((item) => typeof item?.migrate === 'function'),
      );

    expect(carriesRecords(migrationsModule)).toBe(true);
    expect(carriesRecords(elementModule)).toBe(false);

    // The render entry is not empty either — a file that exported nothing would
    // satisfy the assertion above while being no evidence of a split at all.
    expect(Object.keys(elementModule).length).toBeGreaterThan(0);
  });
});
