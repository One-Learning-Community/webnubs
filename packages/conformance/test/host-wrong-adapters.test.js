// THE REGISTER OF OBSERVED FAILURES. This file is where this tier's assertions are shown to
// be capable of failing a HOST, as opposed to capable of reading a hand-built object.
//
// -- THE RULE IT ENFORCES --
//
// An assertion that has never been seen to fail is a function that returns `pass`. Phase
// 05.5's Task 15 stated it and tests/host-tier.spec.js:120-127 records why the stakes are
// higher here than for the widget tier: this tier's verdicts are about somebody else's host,
// and a false pass is a deployment that believes it verifies bytes and does not.
//
// The demonstration must be against a WRONG HOST, not against a mock of the assertion's own
// input. An inline `node -e` rig that returns a hand-built response shows only that the
// assertion can read that object — it shares no code with the path a real host's answer
// takes, so it cannot show that the transport, the corpus and the assertion agree. The
// subjects here are real subprocesses under fixtures/wrong-host/, spawned exactly as a real
// host's adapter is spawned.
//
// -- ACCEPTED DEBT: THIS TIER NOW HAS TWO NEGATIVE-CONTROL MECHANISMS --
//
// Recorded here rather than absorbed, because the inconsistency is real and a later reader
// will otherwise assume the older shape is the intended one.
//
// Three pre-existing offline demonstrations — host-install-assertion.test.js,
// host-envelope-assertion.test.js, and the operator-log cases in host-keying-assertion.test.js
// — got their observed `fail`s from inline `node -e` mocks rather than from a wrong-host
// adapter. From then on the tier therefore has TWO mechanisms: new assertions use the
// fixture subject under fixtures/wrong-host/, and the older ones use inline mocks. It is
// named, deferred work rather than an oversight, and the reason it matters is the rule at
// the top of this file: an inline mock demonstrates less than a subprocess does.
//
// ONE OF THE THREE IS NOW RETIRED. The envelope work moved the envelope assertion's observed failures
// here, against fixtures/wrong-host/validate-envelope-adapter.js. Every one of its twenty-two
// identifiers has been seen to fail a real subprocess. What remains inline in
// host-envelope-assertion.test.js is the assertion's own BRANCHING — identifier order, the
// null branch, and the per-case fault policy — which is what an inline rig is good for and
// what a fixture cannot exercise on demand: a subprocess that faults on exactly one case,
// deterministically, is a mock by any other name.
//
// AND THE INSTALL ONE IS NOW HALF RETIRED, WHICH IS AN AWKWARD STATE AND IS SAID PLAINLY.
// A later change gave assertInstallVerification two more identifiers, MIGRATE-010 and ENVELOPE-017,
// and a fixture subject — fixtures/wrong-host/install-adapter.js — to demonstrate them
// against. That adapter has arrangements covering all FIVE of the assertion's identifiers, so
// the roster below carries all five and every one of them has now been seen to fail a real
// subprocess. What is NOT done is deleting the older inline demonstrations in
// host-install-assertion.test.js: the operator did not ask for that retrofit and that change did
// not perform one, so INTEGRITY-001 to -003 are demonstrated TWICE, once each way.
// src/host-tier/install.js's header records the same fact at the site. The operator-log
// demonstration is still owed outright.
//
// -- WHY THIS IS A NODE TEST AND NOT A PLAYWRIGHT ONE --
//
// Quoting test/host-covers-join.test.js:11-16 verbatim, because the reasoning is identical
// and the budget is shared:
//
//   "It reads source files. It needs no browser, and a browser is not free here: the widget
//   suite carries a pre-existing WebKit timeout at protocol.spec.js:1894 whose trigger is
//   measured at roughly eleven more WebKit tests of any shape. Three more engine-bound tests
//   for a check that opens no page would spend that budget on nothing."
//
// This file opens no page either. It spawns subprocesses. Every `test()` under
// packages/conformance/tests/ runs in three engines; nothing here needs one.
//
// -- THE MUST-FAIL SHAPE --
//
// Each block collects every identifier that did NOT come back `fail`, with the outcome and
// detail it came back with, and asserts the collection is empty. A failure then names the
// assertion that stopped working rather than "something about the wrong host" — the same
// shape tests/host-tier.spec.js:128-165 uses for the in-page subject.
//
// -- ONE ARRANGEMENT PER MUTUALLY EXCLUSIVE DEFECT --
//
// Every defect below is a SEPARATE `--defect=` invocation, and the fixture's own header
// names which pairs cancel and why. The short version, because it is the thing a green run
// cannot prove: two planted defects that cancel leave an assertion unable to fail while
// every line of output still looks like a good run. src/host-tier/state.js:63-70 records the
// occasion this actually happened here.
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assertMigrationRunner, MIGRATE_RUNNER_REQUIREMENTS } from '../src/host-tier/migrate.js';
import {
  assertEnvelopeValidation,
  ENVELOPE_VALIDATION_REQUIREMENTS,
} from '../src/host-tier/envelope.js';
import { assertAuthoringPath, AUTHORING_REQUIREMENTS } from '../src/host-tier/authoring.js';
import { assertInstallVerification, INSTALL_REQUIREMENTS } from '../src/host-tier/install.js';
import { assertRenderPath, RENDER_REQUIREMENTS } from '../src/host-tier/render.js';

const wrongHost = (name) =>
  fileURLToPath(new URL(`../fixtures/wrong-host/${name}`, import.meta.url));
const referenceRunner = fileURLToPath(new URL('../../migrate/bin/cli.js', import.meta.url));
const referenceAuthoring = fileURLToPath(
  new URL('../../../apps/studio-harness/bin/cli.js', import.meta.url),
);

const adapter = (script, ...args) => ({
  command: [process.execPath, script, ...args],
  cwd: null,
  timeoutMs: 15_000,
});

const byId = (results) => Object.fromEntries(results.map((r) => [r.requirementId, r]));

const notFailed = (results, mustFail) => {
  const seen = byId(results);
  return mustFail
    .filter((id) => seen[id]?.outcome !== 'fail')
    .map((id) => `${id} came back ${seen[id]?.outcome}: ${seen[id]?.detail}`);
};

/**
 * The roster: one `--defect=` arrangement per requirement, and the requirement it trips.
 *
 * THIS TABLE IS THE CLAIM THE PLAN MAKES. Every identifier assertMigrationRunner emits
 * appears exactly once as a value here, and the final test in this file asserts that — so
 * an identifier cannot quietly fall out of the demonstration while the suite stays green.
 */
const ROSTER = [
  ['warns-on-identity', 'MIGRATE-028'],
  ['applies-whole-history', 'MIGRATE-015'],
  ['supplied-order', 'MIGRATE-016'],
  ['invented-kind', 'MIGRATE-019'],
  ['string-versions', 'MIGRATE-020'],
  ['drops-lossy', 'MIGRATE-021'],
  ['swallows-raise', 'MIGRATE-022'],
  ['reasonless-failure', 'MIGRATE-022'],
  ['forgets-partial-config', 'MIGRATE-024'],
  ['skips-failed-step', 'MIGRATE-025'],
  ['leaks-stack', 'MIGRATE-026'],
  ['normalises-declared', 'MIGRATE-027'],
  ['silent-gap', 'MIGRATE-029'],
  ['first-duplicate-wins', 'MIGRATE-030'],
  ['downgrades-anyway', 'MIGRATE-031'],
  ['stamps-chain', 'MIGRATE-032'],
];

// -- THE ATTRIBUTION TABLE: EVERY BROKEN HOST'S FAILS, AND THE FIRST SENTENCE OF EACH --
//
// Round 7 found three fails opening with a sentence untrue of the host they failed, each
// introduced by a widening that nobody re-read against the hosts it newly reached. Building
// this table found more: MIGRATE-015 told three hosts that MISREPORTED their steps that they
// had APPLIED the wrong records, and MIGRATE-032 told five hosts that ran a record outside
// their window that they had written bookkeeping. A change to which identifiers a broken host
// fails, or to how one of those fails opens, fails the test below until this table is edited,
// and editing it means reading the sentence against that defect's comment in
// fixtures/wrong-host/migrate-adapter.js.
const ATTRIBUTION = {
  'warns-on-identity': {
    'MIGRATE-015':
      "The runner's report names applied steps other than the ones the window selects, though the document it returned is the one those steps produce.",
    'MIGRATE-028': 'The runner reported a migration for a document that did not migrate.',
  },
  'applies-whole-history': {
    'MIGRATE-015': 'The runner applied a set of records other than the ones the window selects.',
    'MIGRATE-032':
      'The runner returned a config carrying keys that the records its window selects do not produce, and that config is what gets written into the envelope.',
  },
  'supplied-order': {
    'MIGRATE-016': 'The same chain, supplied in two orders, came back as two different documents.',
  },
  'invented-kind': {
    'MIGRATE-015':
      "The runner's report names applied steps other than the ones the window selects, though the document it returned is the one those steps produce.",
    'MIGRATE-019': 'A warnings entry carried a kind outside the closed set.',
    'MIGRATE-021':
      "The runner reported no applied entry for the one step this case applies, so the record's changelog and lossy flag reach no caller.",
  },
  'string-versions': {
    'MIGRATE-015':
      "The runner's report names applied steps other than the ones the window selects, though the document it returned is the one those steps produce.",
    'MIGRATE-020': 'A warnings entry did not carry an integer fromVersion and toVersion.',
  },
  'drops-lossy': {
    'MIGRATE-021': 'An applied entry did not carry the record’s changelog and lossy flag.',
  },
  'swallows-raise': {
    'MIGRATE-022':
      'A record’s transform raised and the runner did not report a usable failed entry — either none at all, or one naming neither the record nor the reason.',
  },
  'reasonless-failure': {
    'MIGRATE-022':
      'A record’s transform raised and the runner did not report a usable failed entry — either none at all, or one naming neither the record nor the reason.',
  },
  'forgets-partial-config': {
    'MIGRATE-015':
      'The runner reported the right steps and returned a document those steps do not produce.',
    'MIGRATE-024':
      'After a step failed, the runner did not return the last config a step produced successfully.',
  },
  'skips-failed-step': {
    'MIGRATE-015': 'The runner applied a set of records other than the ones the window selects.',
    'MIGRATE-024':
      'After a step failed, the runner did not return the last config a step produced successfully.',
    'MIGRATE-025': 'The runner skipped a failed step and applied the records after it.',
    'MIGRATE-032':
      'The runner returned a config carrying keys that the records its window selects do not produce, and that config is what gets written into the envelope.',
  },
  'leaks-stack': {
    'MIGRATE-026':
      'A warnings entry carried a stack trace, an exception object, or a path in the host’s file system.',
  },
  'normalises-declared': {
    'MIGRATE-027':
      'A warnings entry named the value that caused the condition it reports, but not as it was received.',
  },
  'silent-gap': {
    'MIGRATE-015': 'The runner applied a set of records other than the ones the window selects.',
    'MIGRATE-029': 'The widget’s record history has a hole in it and the runner did not say so.',
    'MIGRATE-032':
      'The runner returned a config carrying keys that the records its window selects do not produce, and that config is what gets written into the envelope.',
  },
  'first-duplicate-wins': {
    'MIGRATE-015': 'The runner applied a set of records other than the ones the window selects.',
    'MIGRATE-030': 'Two records claimed the same revision and the runner picked one.',
    'MIGRATE-032':
      'The runner returned a config carrying keys that the records its window selects do not produce, and that config is what gets written into the envelope.',
  },
  'downgrades-anyway': {
    'MIGRATE-015': 'The runner applied a set of records other than the ones the window selects.',
    'MIGRATE-031':
      'The content is at a later revision than this deployment’s widget understands, and the runner did not leave it alone.',
    'MIGRATE-032':
      'The runner returned a config carrying keys that the records its window selects do not produce, and that config is what gets written into the envelope.',
  },
  'stamps-chain': {
    'MIGRATE-015':
      'The runner reported the right steps and returned a document those steps do not produce.',
    'MIGRATE-016': 'The same chain, supplied in two orders, came back as two different documents.',
    'MIGRATE-032':
      'The runner returned a config carrying keys that the records its window selects do not produce, and that config is what gets written into the envelope.',
  },
};

describe('the migration runner assertion against a host that is wrong on purpose', () => {
  it('charges the supply-order defect to MIGRATE-016 and not to the window', async () => {
    // Attribution, not detection — the roster above already pins the detection. This host
    // applies EXACTLY the records the window selects, in the order it received them, so the
    // window identifier has nothing to complain about and said so anyway until round 6's
    // The earlier finding. It is the one case where the same records produce two documents, which is why
    // MIGRATE-015's corpus-wide config comparison excludes the cases the corpus names as
    // MIGRATE-016's evidence.
    const results = byId(
      await assertMigrationRunner(
        adapter(wrongHost('migrate-adapter.js'), '--defect=supplied-order'),
      ),
    );
    expect(
      results['MIGRATE-016'].outcome,
      `the ordering defect is MIGRATE-016's: ${results['MIGRATE-016'].detail}`,
    ).toBe('fail');
    expect(
      results['MIGRATE-015'].outcome,
      `it applied exactly the records the window selects: ${results['MIGRATE-015'].detail}`,
    ).toBe('pass');
  });

  // -- THE FIRST SENTENCE AN OPERATOR READS MUST BE TRUE OF THE HOST IT FAILED --
  //
  // An earlier review round. `failing(id, …)` opens every fail with the identifier's
  // consequence sentence, and a branch widened past that identifier's core defect inherited a
  // sentence that does not describe what it caught. Measured: forgets-partial-config applies
  // exactly the records its window selects and was told it had not; stamps-chain was told
  // the order its records were listed in changed the document.
  const opening = (result) => result.detail.split('\n\n')[0];

  it('opens MIGRATE-015 with what the wrong-document branch caught', async () => {
    const results = byId(
      await assertMigrationRunner(
        adapter(wrongHost('migrate-adapter.js'), '--defect=forgets-partial-config'),
      ),
    );
    expect(results['MIGRATE-015'].outcome).toBe('fail');
    expect(opening(results['MIGRATE-015'])).not.toContain('other than the ones the window selects');
    expect(opening(results['MIGRATE-015'])).toContain('right steps');
  });

  it('opens MIGRATE-016 and -015 with what their branches caught under stamps-chain', async () => {
    const results = byId(
      await assertMigrationRunner(
        adapter(wrongHost('migrate-adapter.js'), '--defect=stamps-chain'),
      ),
    );
    expect(results['MIGRATE-016'].outcome).toBe('fail');
    expect(opening(results['MIGRATE-016'])).not.toContain('listed in changed');
    expect(opening(results['MIGRATE-016'])).toContain('two different documents');
    expect(results['MIGRATE-015'].outcome).toBe('fail');
    expect(opening(results['MIGRATE-015'])).not.toContain('other than the ones the window selects');
    expect(opening(results['MIGRATE-015'])).toContain('right steps');
  });

  for (const [defect, requirement] of ROSTER) {
    it(`fails ${requirement} against --defect=${defect}`, async () => {
      const results = await assertMigrationRunner(
        adapter(wrongHost('migrate-adapter.js'), `--defect=${defect}`),
      );
      expect(notFailed(results, [requirement])).toEqual([]);
    });
  }

  it('does not tell stamps-chain its records did something different (final review, I1)', async () => {
    // The two documents differ only by the runner's bookkeeping; the records did the same
    // thing in both supplies. The observed text claimed otherwise.
    const results = byId(
      await assertMigrationRunner(
        adapter(wrongHost('migrate-adapter.js'), '--defect=stamps-chain'),
      ),
    );
    expect(results['MIGRATE-016'].detail).not.toContain('what the records DID');
    expect(results['MIGRATE-016'].detail).not.toContain('renames a field');
  });

  it('every broken host fails exactly the identifiers, with exactly the openings, recorded in ATTRIBUTION', async () => {
    const firstSentence = (detail) => {
      const head = detail.split('\n\n')[0];
      const end = head.indexOf('. ');
      return end < 0 ? head : head.slice(0, end + 1);
    };
    expect(Object.keys(ATTRIBUTION).sort()).toEqual(ROSTER.map(([defect]) => defect).sort());
    for (const [defect] of ROSTER) {
      const results = await assertMigrationRunner(
        adapter(wrongHost('migrate-adapter.js'), `--defect=${defect}`),
      );
      const seen = Object.fromEntries(
        results
          .filter((r) => r.outcome === 'fail')
          .map((r) => [r.requirementId, firstSentence(r.detail)]),
      );
      expect(seen, `--defect=${defect}`).toEqual(ATTRIBUTION[defect]);
    }
  });

  it('refuses to answer at all when no defect is named, rather than answering correctly', async () => {
    // A fixture that defaulted to conformant behaviour would let a typo in a `--defect` flag
    // read as a passing run. It exits 2, which is an adapter fault, which is cantTell.
    const results = await assertMigrationRunner(adapter(wrongHost('migrate-adapter.js')));
    for (const result of results) expect(result.outcome).toBe('cantTell');
  });

  it('refuses an UNRECOGNISED defect name rather than falling through to the default', async () => {
    // The spoofing threat: a mode that silently behaved like the default is how
    // a mustFail entry stops being live while every line of output still looks like a good
    // run — the same failure gate-boundary-selftest.mjs was written to prevent.
    const results = await assertMigrationRunner(
      adapter(wrongHost('migrate-adapter.js'), '--defect=no-such-defect'),
    );
    for (const result of results) expect(result.outcome).toBe('cantTell');
    expect(results[0].detail).toContain('exit');
  });

  // -- THE DEFECTS ARE NARROW, WHICH IS WHAT MAKES THE ROSTER MEAN ANYTHING --
  //
  // If every defect failed every identifier, the roster above would be sixteen copies of one
  // observation. Each arrangement answers CONFORMANTLY for every case it does not target, so
  // a fail is attributable to the defect named beside it.
  it('leaves most identifiers passing under any single defect', async () => {
    const results = await assertMigrationRunner(
      adapter(wrongHost('migrate-adapter.js'), '--defect=leaks-stack'),
    );
    const passing = results.filter((r) => r.outcome === 'pass').map((r) => r.requirementId);
    expect(passing).toHaveLength(MIGRATE_RUNNER_REQUIREMENTS.length - 1);
    expect(passing).not.toContain('MIGRATE-026');
  });

  // -- NO IDENTIFIER MAY FALL OUT OF BOTH THE ROSTER AND THE EXCLUSIONS --
  //
  // Criterion: every identifier the assertion emits appears either in a `mustFail`
  // arrangement above or in an explicit pass-or-cantTell assertion, and none appears in
  // neither. As of this plan the second list is EMPTY — every one of the fifteen was
  // observed to fail a real subprocess, so no identifier needed criterion 3's softening
  // (the shape tests/host-tier.spec.js uses for STATE-010). The check is written anyway,
  // because the next tranche may need it and a silent omission is what it exists to catch.
  const GRADED_PASS_OR_CANTTELL = [];

  it('demonstrates every identifier the assertion emits, with nothing falling through', () => {
    const demonstrated = new Set(ROSTER.map(([, requirement]) => requirement));
    const softened = new Set(GRADED_PASS_OR_CANTTELL);
    const orphans = MIGRATE_RUNNER_REQUIREMENTS.filter(
      (id) => !demonstrated.has(id) && !softened.has(id),
    );
    expect(orphans, 'identifiers in neither the must-fail roster nor the softened list').toEqual(
      [],
    );

    const both = MIGRATE_RUNNER_REQUIREMENTS.filter(
      (id) => demonstrated.has(id) && softened.has(id),
    );
    expect(both, 'an identifier cannot be both demonstrated and softened').toEqual([]);
  });
});

// The wrong host is only meaningful measured against a subject that is RIGHT. Without this,
// a mistake in the corpus that made every host fail would look like a working negative
// control.
describe('the same assertion against the reference runner', () => {
  it('passes all fifteen against @webnubs/migrate’s own bin, over a real subprocess', async () => {
    const results = await assertMigrationRunner(adapter(referenceRunner));
    const wrong = results
      .filter((r) => r.outcome !== 'pass')
      .map((r) => `${r.requirementId} came back ${r.outcome}: ${r.detail}`);
    expect(wrong).toEqual([]);
    expect(results).toHaveLength(15);
  });
});

// ── THE ENVELOPE VALIDATOR, AGAINST A VALIDATOR THAT IS WRONG ON PURPOSE ──
//
// Nineteen identifiers, twenty-one defect arrangements, and one deliberate departure from
// the migration roster above that is recorded rather than quietly made.
//
// THE CONFORMANT DIRECTION HERE IS THE FIXTURE'S OWN `--defect=none`, NOT AN INDEPENDENT
// SUBJECT. The migration assertion is measured against `packages/migrate/bin/cli.js` — a
// runner written for another purpose, so agreement between the corpus and the subject is
// evidence. Nothing equivalent exists for envelope validation: `@webnubs/content-validate`
// has no bin, so there is no independent validator to spawn, and CONF-01 forbids importing
// one. `--defect=none` therefore shares a body with every defective arrangement, and a
// mistake in the CORPUS that this file's validator happened to share would not be caught
// here. What covers that gap sits outside this file: all twenty-one cases were measured
// against `content-envelope.schema.json` and `content-validate`'s cross-entry pass
// before any of them was graded, and every case agreed — rejecting for its own keyword and
// its own pointer. What would close it properly is a `validateEnvelope` bin on
// `@webnubs/content-validate`, reached as a subprocess exactly as `@webnubs/migrate`'s is.
const ENVELOPE_ROSTER = [
  // `rejects-everything` is the ONE arrangement in this roster that is not narrow, and the
  // reason is a property of the corpus rather than a shortcut: the three cases that must be
  // ACCEPTED are supersets of one another, so no over-strict rule can refuse the minimal
  // envelope without refusing the other two. It also fails ENVELOPE-023 and ENVELOPE-031,
  // PREDICTED, and both of those have their own narrow arrangement below.
  ['rejects-everything', 'ENVELOPE-004'],
  ['repairs-missing-widget-id', 'ENVELOPE-005'],
  ['accepts-zero-schema-version', 'ENVELOPE-002'],
  ['accepts-empty-content-instance-id', 'ENVELOPE-006'],
  ['allows-duplicate-widget-ids', 'ENVELOPE-007'],
  ['accepts-http-module-url', 'ENVELOPE-014'],
  ['integrity-optional', 'ENVELOPE-016'],
  ['accepts-non-string-capability', 'ENVELOPE-020'],
  ['rejects-unknown-capability', 'ENVELOPE-023'],
  ['open-metadata', 'ENVELOPE-025'],
  // One arrangement, two identifiers, because 02-content-envelope.md §10 says the two
  // requirements are one mechanism and that -027's assertion is a rejection test. See the
  // argument at the site in src/host-tier/envelope.js.
  ['ignores-undefined-property', 'ENVELOPE-027'],
  ['ignores-undefined-property', 'ENVELOPE-028'],
  ['accepts-fractional-config-version', 'ENVELOPE-029'],
  ['accepts-http-asset-source', 'ENVELOPE-030'],
  // Four arrangements, one identifier: ENVELOPE-031 fixes four separable things and the
  // assertion collapses them into one verdict whose detail names which tripped.
  ['duplicate-slot-ids-ok', 'ENVELOPE-031'],
  ['dangling-child-ok', 'ENVELOPE-031'],
  ['normalises-child-id', 'ENVELOPE-031'],
  ['empty-slots-rejected', 'ENVELOPE-031'],
  ['label-optional', 'ENVELOPE-032'],
  ['aggregation-policy-optional', 'ENVELOPE-033'],
  ['open-unattempted-policy', 'ENVELOPE-034'],
  ['gate-equals-anything', 'ENVELOPE-035'],
  ['accepts-negative-slot-time', 'ENVELOPE-044'],
  ['slot-times-unordered', 'ENVELOPE-045'],
  ['timed-gate-forward-ok', 'ENVELOPE-046'],
  ['double-claim-ok', 'ENVELOPE-040'],
  // Two arrangements, one identifier: ENVELOPE-047 is graded on its accept half (a container
  // inside a container) and its refuse half (a ring of claims).
  ['nesting-refused', 'ENVELOPE-047'],
  ['claim-cycle-ok', 'ENVELOPE-047'],
];

describe('the envelope validator assertion against a host that is wrong on purpose', () => {
  for (const [defect, requirement] of ENVELOPE_ROSTER) {
    it(`fails ${requirement} against --defect=${defect}`, async () => {
      const results = await assertEnvelopeValidation(
        adapter(wrongHost('validate-envelope-adapter.js'), `--defect=${defect}`),
      );
      expect(notFailed(results, [requirement])).toEqual([]);
    });
  }

  it('refuses to answer at all when no defect is named, rather than answering correctly', async () => {
    const results = await assertEnvelopeValidation(
      adapter(wrongHost('validate-envelope-adapter.js')),
    );
    for (const result of results) expect(result.outcome).toBe('cantTell');
  });

  it('refuses an UNRECOGNISED defect name rather than falling through to the default', async () => {
    const results = await assertEnvelopeValidation(
      adapter(wrongHost('validate-envelope-adapter.js'), '--defect=no-such-defect'),
    );
    for (const result of results) expect(result.outcome).toBe('cantTell');
    expect(results[0].detail).toContain('exit');
  });

  // -- THE DEFECTS ARE NARROW, WHICH IS WHAT MAKES THE ROSTER MEAN ANYTHING --
  it('leaves the other twenty-three passing under a single narrow defect', async () => {
    const results = await assertEnvelopeValidation(
      adapter(wrongHost('validate-envelope-adapter.js'), '--defect=accepts-http-module-url'),
    );
    const passing = results.filter((r) => r.outcome === 'pass').map((r) => r.requirementId);
    expect(passing).toHaveLength(ENVELOPE_VALIDATION_REQUIREMENTS.length - 1);
    expect(passing).not.toContain('ENVELOPE-014');
  });

  it('names the ENVELOPE-031 case that tripped, so a collapsed verdict stays actionable', async () => {
    const results = byId(
      await assertEnvelopeValidation(
        adapter(wrongHost('validate-envelope-adapter.js'), '--defect=normalises-child-id'),
      ),
    );
    expect(results['ENVELOPE-031'].outcome).toBe('fail');
    expect(results['ENVELOPE-031'].detail).toContain('child-widget-id-needs-normalisation');
    expect(results['ENVELOPE-031'].detail).not.toContain('duplicate-slot-id');
  });

  // -- NO IDENTIFIER MAY FALL OUT OF BOTH THE ROSTER AND THE EXCLUSIONS --
  //
  // As of this plan the softened list is EMPTY for this family too: every one of the
  // twenty-two was observed to fail a real subprocess, so no identifier needed criterion 3's
  // softening. ENVELOPE-013 is the tranche's one criterion-3 exception and it is not here,
  // because it is not an identifier this assertion emits — it is argued in
  // src/host-tier/keying.js and kept as a spec/coverage.json register entry.
  const ENVELOPE_PASS_OR_CANTTELL = [];

  it('demonstrates every identifier the assertion emits, with nothing falling through', () => {
    const demonstrated = new Set(ENVELOPE_ROSTER.map(([, requirement]) => requirement));
    const softened = new Set(ENVELOPE_PASS_OR_CANTTELL);
    const orphans = ENVELOPE_VALIDATION_REQUIREMENTS.filter(
      (id) => !demonstrated.has(id) && !softened.has(id),
    );
    expect(orphans, 'identifiers in neither the must-fail roster nor the softened list').toEqual(
      [],
    );

    const both = ENVELOPE_VALIDATION_REQUIREMENTS.filter(
      (id) => demonstrated.has(id) && softened.has(id),
    );
    expect(both, 'an identifier cannot be both demonstrated and softened').toEqual([]);
  });
});

// The wrong host is only meaningful measured against a subject that is RIGHT. Without this,
// a mistake in the corpus that made every validator fail would look like a working negative
// control. See the recorded weakness above: this subject is the same fixture with no
// mutation applied, not an independent validator.
describe('the same assertion against the fixture with no defect applied', () => {
  it('passes all twenty-four against --defect=none, over a real subprocess', async () => {
    const results = await assertEnvelopeValidation(
      adapter(wrongHost('validate-envelope-adapter.js'), '--defect=none'),
    );
    const wrong = results
      .filter((r) => r.outcome !== 'pass')
      .map((r) => `${r.requirementId} came back ${r.outcome}: ${r.detail}`);
    expect(wrong).toEqual([]);
    expect(results).toHaveLength(24);
  });
});

// ── THE AUTHORING PATH, AGAINST A HOST THAT IS WRONG ON PURPOSE ──
//
// Twelve identifiers, nineteen defect arrangements, and one thing this family has that the
// envelope family could not get: AN INDEPENDENT CONFORMANT SUBJECT.
//
// The gap was recorded as accepted debt. `@webnubs/content-validate` has no bin, so the
// envelope assertion's conformant direction is the wrong-host fixture's own `--defect=none`
// — a subject that shares a body with every defective arrangement, so a mistake in the
// corpus that the fixture happened to share would not be caught. `apps/studio-harness/bin/cli.js`
// closes that here: a harness written by another plan for another purpose, over the real
// derivation and the real runner. Agreement between the corpus and it is evidence.
//
// `--defect=none` is kept anyway and does a different job: it is the narrowness control, the
// invocation that shows a defect changed exactly one answer and not the whole file.
//
// ── THE ROSTER IS MEASURED ──
//
// Every row was read off a real run before it was written down, and the four arrangements
// that trip more than one identifier are listed with every identifier they trip rather than
// only the one they were built for. An arrangement whose extra failures are undeclared is an
// arrangement nobody can tell from a broken one.
const AUTHORING_ROSTER = [
  // The two revisions. `stringifies-revisions` is the one that proves the comparison is
  // UNCOERCED: it resolves both numbers correctly and reports them as strings, so an
  // assertion with a `Number()` in it would pass this arrangement and never notice.
  ['declared-from-the-schema', 'MIGRATE-013'],
  ['target-from-the-entry', 'MIGRATE-014'],
  ['stringifies-revisions', 'MIGRATE-013'],
  ['stringifies-revisions', 'MIGRATE-014'],
  // The chain ran — graded on the config, separately from whether it was reported.
  ['opens-without-migrating', 'MIGRATE-033'],
  // Derived, not declared. TWO ARRANGEMENTS BECAUSE THEY ARE TWO REQUIREMENTS:
  // `reads-the-declaration` fails both, and `stale-subject` fails -038 ALONE — it derives
  // correctly, from the wrong document. Without the second, -038 and -039 would only ever
  // have failed together and the split would be a claim rather than an observation.
  ['reads-the-declaration', 'MIGRATE-038'],
  ['reads-the-declaration', 'MIGRATE-039'],
  ['stale-subject', 'MIGRATE-038'],
  // "When, and only when": one arrangement per dropped condition.
  ['ignores-the-default', 'MIGRATE-040'],
  ['reports-optional-fields', 'MIGRATE-040'],
  // Absence is own-key presence. Two wrong tests, two arrangements.
  ['falsy-absence', 'MIGRATE-041'],
  ['inherited-key-presence', 'MIGRATE-041'],
  ['falsy-absence', 'MIGRATE-042'],
  ['top-level-only', 'MIGRATE-043'],
  // The publish gate, broken in all three directions it has.
  ['publishes-anyway', 'MIGRATE-044'],
  ['refuses-clean-publish', 'MIGRATE-044'],
  ['partial-write-on-refusal', 'MIGRATE-044'],
  // Settings validity (FORM-055): the gate that only looks for holes publishes a value its
  // own form schema refuses.
  ['publishes-invalid-settings', 'FORM-055'],
  // Opening is not gated — and opening without saying what is wrong is only half of it.
  ['gates-opening', 'MIGRATE-045'],
  ['opens-reporting-no-holes', 'MIGRATE-045'],
  // The chain is reported, with its lossy flags.
  ['silent-chain', 'MIGRATE-046'],
  ['drops-lossy', 'MIGRATE-046'],
];

describe('the authoring assertion against a host that is wrong on purpose', () => {
  for (const [defect, requirement] of AUTHORING_ROSTER) {
    it(`fails ${requirement} against --defect=${defect}`, async () => {
      const results = await assertAuthoringPath(
        adapter(wrongHost('authoring-adapter.js'), `--defect=${defect}`),
      );
      expect(notFailed(results, [requirement])).toEqual([]);
    });
  }

  it('refuses to answer at all when no defect is named, rather than answering correctly', async () => {
    const results = await assertAuthoringPath(adapter(wrongHost('authoring-adapter.js')));
    for (const result of results) expect(result.outcome).toBe('cantTell');
  });

  it('refuses an UNRECOGNISED defect name rather than falling through to the default', async () => {
    const results = await assertAuthoringPath(
      adapter(wrongHost('authoring-adapter.js'), '--defect=no-such-defect'),
    );
    for (const result of results) expect(result.outcome).toBe('cantTell');
    expect(results[0].detail).toContain('exit');
  });

  // -- THE DEFECTS ARE NARROW, WHICH IS WHAT MAKES THE ROSTER MEAN ANYTHING --
  it('leaves the other eleven passing under a single narrow defect', async () => {
    const results = await assertAuthoringPath(
      adapter(wrongHost('authoring-adapter.js'), '--defect=top-level-only'),
    );
    const passing = results.filter((r) => r.outcome === 'pass').map((r) => r.requirementId);
    expect(passing).toHaveLength(AUTHORING_REQUIREMENTS.length - 1);
    expect(passing).not.toContain('MIGRATE-043');
  });

  it('separates MIGRATE-038 from MIGRATE-039 with a host that derives correctly from the wrong document', async () => {
    // THE WHOLE REASON `stale-subject` EXISTS. Two requirements that only ever failed
    // together would be one observation wearing two identifiers. This host runs the correct
    // derivation and asks it about the document as it sits on disk rather than the one the
    // author is holding, which is precisely what MIGRATE-038 forbids and has nothing to do
    // with MIGRATE-039's declaration.
    const results = byId(
      await assertAuthoringPath(
        adapter(wrongHost('authoring-adapter.js'), '--defect=stale-subject'),
      ),
    );
    expect(results['MIGRATE-038'].outcome).toBe('fail');
    expect(results['MIGRATE-039'].outcome).toBe('pass');
  });

  it('names the predicted extra failures of the four arrangements that are not narrow', async () => {
    // A green must-fail suite cannot tell a narrow arrangement from a wide one. These four
    // are wide, the reason is a property of the corpus in each case, and the fixture's header
    // says so — this asserts that what the header CLAIMS is what the run PRODUCES, so a
    // later change that widens an arrangement further breaks a test rather than a paragraph.
    const WIDE = [
      ['declared-from-the-schema', ['MIGRATE-013', 'MIGRATE-033', 'MIGRATE-045', 'MIGRATE-046']],
      ['target-from-the-entry', ['MIGRATE-014', 'MIGRATE-033', 'MIGRATE-045', 'MIGRATE-046']],
      ['opens-without-migrating', ['MIGRATE-033', 'MIGRATE-045']],
      ['falsy-absence', ['MIGRATE-041', 'MIGRATE-042', 'MIGRATE-043']],
    ];
    for (const [defect, expected] of WIDE) {
      const results = await assertAuthoringPath(
        adapter(wrongHost('authoring-adapter.js'), `--defect=${defect}`),
      );
      const failed = results.filter((r) => r.outcome === 'fail').map((r) => r.requirementId);
      expect(failed.sort(), `--defect=${defect}`).toEqual([...expected].sort());
    }
  });

  // -- NO IDENTIFIER MAY FALL OUT OF BOTH THE ROSTER AND THE EXCLUSIONS --
  //
  // MIGRATE-046 WAS THE OPEN QUESTION AND IT IS A `mustFail` IDENTIFIER, NOT A CRITERION-3
  // EXCEPTION. The sentence that decided it, from src/host-tier/authoring.js's header:
  //
  //   "That is a real observation and it is falsifiable — a host that returns the migrated
  //   config and an empty `warnings` array fails it, and so does one that drops `lossy`."
  //
  // The weakening the header argues at length is about WHICH CLAIM the pass supports
  // (availability of the fact, not legibility to a human), not about whether the verdict can
  // fail. Both halves are demonstrated above: `silent-chain` removes the chain and
  // `drops-lossy` removes the flag, and each produces a `fail` from a real subprocess. An
  // identifier that can fail belongs in the roster; criterion 3's softening is for
  // identifiers that CANNOT, which is STATE-010's position and not this one.
  //
  // The softened list is therefore EMPTY for this family, as it is for the other two. The
  // check is written anyway, because a silent omission is what it exists to catch.
  const AUTHORING_PASS_OR_CANTTELL = [];

  it('demonstrates every identifier the assertion emits, with nothing falling through', () => {
    const demonstrated = new Set(AUTHORING_ROSTER.map(([, requirement]) => requirement));
    const softened = new Set(AUTHORING_PASS_OR_CANTTELL);
    const orphans = AUTHORING_REQUIREMENTS.filter(
      (id) => !demonstrated.has(id) && !softened.has(id),
    );
    expect(orphans, 'identifiers in neither the must-fail roster nor the softened list').toEqual(
      [],
    );

    const both = AUTHORING_REQUIREMENTS.filter((id) => demonstrated.has(id) && softened.has(id));
    expect(both, 'an identifier cannot be both demonstrated and softened').toEqual([]);
  });
});

// The wrong host is only meaningful measured against a subject that is RIGHT — and unlike the
// envelope family, this one has an INDEPENDENT subject rather than the fixture's own `none`.
// `apps/studio-harness/bin/cli.js` was written for another purpose, against
// the real derivation in `@webnubs/studio-editor` and the real runner in `@webnubs/migrate`.
// Agreement between the corpus and it is therefore evidence about the corpus, which is what
// was recorded as missing for `assertEnvelopeValidation` and could not supply.
describe('the same assertion against the reference authoring path', () => {
  it('passes all thirteen against apps/studio-harness’s own bin, over a real subprocess', async () => {
    const results = await assertAuthoringPath(adapter(referenceAuthoring));
    const wrong = results
      .filter((r) => r.outcome !== 'pass')
      .map((r) => `${r.requirementId} came back ${r.outcome}: ${r.detail}`);
    expect(wrong).toEqual([]);
    expect(results).toHaveLength(13);
  });
});

describe('the same assertion against the fixture with no defect applied', () => {
  it('passes all thirteen against --defect=none, so a defect’s effect is attributable', async () => {
    // The narrowness control, not the conformant direction — that is the describe above.
    // This is what makes "--defect=top-level-only changed exactly one verdict" a comparison
    // rather than an assumption.
    const results = await assertAuthoringPath(
      adapter(wrongHost('authoring-adapter.js'), '--defect=none'),
    );
    const wrong = results
      .filter((r) => r.outcome !== 'pass')
      .map((r) => `${r.requirementId} came back ${r.outcome}: ${r.detail}`);
    expect(wrong).toEqual([]);
  });
});

// ── THE INSTALLER, AGAINST A HOST THAT IS WRONG ON PURPOSE ──
//
// Five identifiers, six defect arrangements, and the family that had no fixture subject at all
// until later. See the accepted-debt note at the top of this file for what that changes and
// what it does not.
//
// THE ROSTER IS MEASURED. Every row was read off a real run before it was written down, and
// the two arrangements that trip more than one identifier are listed with every identifier
// they trip rather than only the one they were built for.
const INSTALL_ROSTER = [
  ['rejects-everything', 'INTEGRITY-001'],
  ['installs-everything', 'INTEGRITY-002'],
  ['installs-what-it-cannot-verify', 'INTEGRITY-003'],
  // The two added later, each with a NARROW arrangement: an installer that is correct in
  // every other respect and has built one exemption. That is the only way either can be
  // failed — a host verifying every module's own bytes passes both without knowing they
  // exist — so the exemption is the whole content of the demonstration.
  ['trusts-the-records-module', 'MIGRATE-010'],
  ['trusts-the-origin', 'ENVELOPE-017'],
  // The report branch, on the three verdicts that read one.
  ['silent-rejection', 'INTEGRITY-002'],
  ['silent-rejection', 'MIGRATE-010'],
  ['silent-rejection', 'ENVELOPE-017'],
];

describe('the install assertion against a host that is wrong on purpose', () => {
  for (const [defect, requirement] of INSTALL_ROSTER) {
    it(`fails ${requirement} against --defect=${defect}`, async () => {
      const results = await assertInstallVerification(
        adapter(wrongHost('install-adapter.js'), `--defect=${defect}`),
      );
      expect(notFailed(results, [requirement])).toEqual([]);
    });
  }

  it('refuses to answer at all when no defect is named, rather than answering correctly', async () => {
    const results = await assertInstallVerification(adapter(wrongHost('install-adapter.js')));
    for (const result of results) expect(result.outcome).toBe('cantTell');
  });

  it('refuses an UNRECOGNISED defect name rather than falling through to the default', async () => {
    const results = await assertInstallVerification(
      adapter(wrongHost('install-adapter.js'), '--defect=no-such-defect'),
    );
    for (const result of results) expect(result.outcome).toBe('cantTell');
    expect(results[0].detail).toContain('exit');
  });

  // -- THE DEFECTS ARE NARROW, WHICH IS WHAT MAKES THE ROSTER MEAN ANYTHING --
  it('leaves the other four passing under each of the two narrow exemptions', async () => {
    for (const [defect, requirement] of [
      ['trusts-the-records-module', 'MIGRATE-010'],
      ['trusts-the-origin', 'ENVELOPE-017'],
    ]) {
      const results = await assertInstallVerification(
        adapter(wrongHost('install-adapter.js'), `--defect=${defect}`),
      );
      const passing = results.filter((r) => r.outcome === 'pass').map((r) => r.requirementId);
      expect(passing, `--defect=${defect}`).toHaveLength(INSTALL_REQUIREMENTS.length - 1);
      expect(passing).not.toContain(requirement);
    }
  });

  it('separates MIGRATE-010 from ENVELOPE-017 — one exemption does not trip the other', async () => {
    // THE PROPERTY THAT MAKES THEM TWO OBSERVATIONS RATHER THAN ONE. Both are install-time
    // verification claims on one command, and two identifiers that only ever failed together
    // would be one observation wearing two names. The corpus carries the asymmetry: the
    // records case marks its module by ROLE and the origin case marks its pair by a shared
    // servedFrom, so an exemption keyed on either is blind to the other.
    const records = byId(
      await assertInstallVerification(
        adapter(wrongHost('install-adapter.js'), '--defect=trusts-the-records-module'),
      ),
    );
    expect(records['MIGRATE-010'].outcome).toBe('fail');
    expect(records['ENVELOPE-017'].outcome).toBe('pass');

    const origin = byId(
      await assertInstallVerification(
        adapter(wrongHost('install-adapter.js'), '--defect=trusts-the-origin'),
      ),
    );
    expect(origin['ENVELOPE-017'].outcome).toBe('fail');
    expect(origin['MIGRATE-010'].outcome).toBe('pass');
  });

  it('names the predicted extra failures of the two arrangements that are not narrow', async () => {
    // A green must-fail suite cannot tell a narrow arrangement from a wide one. These two are
    // wide, the fixture's header says so, and this asserts that what the header CLAIMS is what
    // the run PRODUCES — so a later change that widens an arrangement further breaks a test
    // rather than a paragraph.
    const WIDE = [
      ['installs-everything', ['INTEGRITY-002', 'INTEGRITY-003', 'MIGRATE-010', 'ENVELOPE-017']],
      ['silent-rejection', ['INTEGRITY-002', 'MIGRATE-010', 'ENVELOPE-017']],
    ];
    for (const [defect, expected] of WIDE) {
      const results = await assertInstallVerification(
        adapter(wrongHost('install-adapter.js'), `--defect=${defect}`),
      );
      const failed = results.filter((r) => r.outcome === 'fail').map((r) => r.requirementId);
      expect(failed.sort(), `--defect=${defect}`).toEqual([...expected].sort());
    }
  });

  // -- NO IDENTIFIER MAY FALL OUT OF BOTH THE ROSTER AND THE EXCLUSIONS --
  const INSTALL_PASS_OR_CANTTELL = [];

  it('demonstrates every identifier the assertion emits, with nothing falling through', () => {
    const demonstrated = new Set(INSTALL_ROSTER.map(([, requirement]) => requirement));
    const softened = new Set(INSTALL_PASS_OR_CANTTELL);
    const orphans = INSTALL_REQUIREMENTS.filter((id) => !demonstrated.has(id) && !softened.has(id));
    expect(orphans, 'identifiers in neither the must-fail roster nor the softened list').toEqual(
      [],
    );

    const both = INSTALL_REQUIREMENTS.filter((id) => demonstrated.has(id) && softened.has(id));
    expect(both, 'an identifier cannot be both demonstrated and softened').toEqual([]);
  });
});

// The wrong host is only meaningful measured against a subject that is RIGHT. As with the
// envelope family, this one has no INDEPENDENT subject: no package in this repository
// implements INTEGRITY-001 to -003 — a gap known before this tier existed — and CONF-01 forbids the
// suite importing one. So this is the fixture with no mutation applied, and it does the
// narrowness job rather than the corpus-agreement job.
describe('the install assertion against the fixture with no defect applied', () => {
  it('passes all five against --defect=none, over a real subprocess', async () => {
    const results = await assertInstallVerification(
      adapter(wrongHost('install-adapter.js'), '--defect=none'),
    );
    const wrong = results
      .filter((r) => r.outcome !== 'pass')
      .map((r) => `${r.requirementId} came back ${r.outcome}: ${r.detail}`);
    expect(wrong).toEqual([]);
    expect(results).toHaveLength(5);
  });
});

// ── THE RENDER PATH, AGAINST A HOST THAT IS WRONG ON PURPOSE ──
//
// ONE identifier, three defect arrangements, and the usual narrowness check is VACUOUS here —
// there is no other identifier left to stay passing. fixtures/wrong-host/render-adapter.js's
// header says so rather than performing the check and implying something, and what replaces it
// is below: each arrangement answers a DIFFERENT SUBSET of the three cases wrongly, and the
// assertion's detail is asserted to name which. Two arrangements producing the same Observed
// clause would be one observation counted twice, which is how a fourth defect got measured and
// deleted; the fixture's header records it.
const RENDER_ROSTER = [
  ['renders-anything', 'MIGRATE-035'],
  ['only-behind-is-wrong', 'MIGRATE-035'],
  ['refuses-everything', 'MIGRATE-035'],
];

describe('the render assertion against a host that is wrong on purpose', () => {
  for (const [defect, requirement] of RENDER_ROSTER) {
    it(`fails ${requirement} against --defect=${defect}`, async () => {
      const results = await assertRenderPath(
        adapter(wrongHost('render-adapter.js'), `--defect=${defect}`),
      );
      expect(notFailed(results, [requirement])).toEqual([]);
    });
  }

  it('refuses to answer at all when no defect is named, rather than answering correctly', async () => {
    const results = await assertRenderPath(adapter(wrongHost('render-adapter.js')));
    for (const result of results) expect(result.outcome).toBe('cantTell');
  });

  it('refuses an UNRECOGNISED defect name rather than falling through to the default', async () => {
    const results = await assertRenderPath(
      adapter(wrongHost('render-adapter.js'), '--defect=no-such-defect'),
    );
    for (const result of results) expect(result.outcome).toBe('cantTell');
    expect(results[0].detail).toContain('exit');
  });

  it('names a DIFFERENT case for each arrangement, so three rows are three observations', async () => {
    // THE CHECK THAT STANDS IN FOR NARROWNESS AT ONE IDENTIFIER. If two arrangements produced
    // the same Observed clause they would be one observation wearing two names, which is the
    // failure a roster exists to prevent and which a green must-fail suite cannot see.
    const observed = new Map();
    for (const [defect] of RENDER_ROSTER) {
      const results = byId(
        await assertRenderPath(adapter(wrongHost('render-adapter.js'), `--defect=${defect}`)),
      );
      observed.set(defect, results['MIGRATE-035'].detail.split('Observed:')[1]);
    }
    expect(new Set(observed.values()).size, 'two arrangements produced one observation').toBe(
      RENDER_ROSTER.length,
    );

    // And each says the thing it should. The charitable bug renders the AHEAD case only.
    expect(observed.get('only-behind-is-wrong')).toContain('entry-ahead-of-the-schema');
    expect(observed.get('only-behind-is-wrong')).not.toContain('entry-behind-the-schema');
    // Rendering everything trips both mismatches.
    expect(observed.get('renders-anything')).toContain('entry-behind-the-schema');
    expect(observed.get('renders-anything')).toContain('entry-ahead-of-the-schema');
    // And rendering nothing trips the POSITIVE CONTROL and nothing else, which is the whole
    // reason `revisions-agree` is in the corpus.
    expect(observed.get('refuses-everything')).toContain('revisions-agree');
    expect(observed.get('refuses-everything')).not.toContain('RENDERED case');
  });

  // -- NO IDENTIFIER MAY FALL OUT OF BOTH THE ROSTER AND THE EXCLUSIONS --
  //
  // MIGRATE-011 AND MIGRATE-034 ARE NOT HERE, AND THAT IS NOT AN OMISSION. They are not
  // identifiers this assertion emits — the `render` command gives them somewhere to be ASKED
  // and no way to be answered, because they are claims about a host's module graph and this
  // tier reads a black-box channel. The argument is at the site in src/host-tier/render.js and
  // they keep their spec/coverage.json register entries.
  const RENDER_PASS_OR_CANTTELL = [];

  it('demonstrates every identifier the assertion emits, with nothing falling through', () => {
    const demonstrated = new Set(RENDER_ROSTER.map(([, requirement]) => requirement));
    const softened = new Set(RENDER_PASS_OR_CANTTELL);
    const orphans = RENDER_REQUIREMENTS.filter((id) => !demonstrated.has(id) && !softened.has(id));
    expect(orphans, 'identifiers in neither the must-fail roster nor the softened list').toEqual(
      [],
    );

    const both = RENDER_REQUIREMENTS.filter((id) => demonstrated.has(id) && softened.has(id));
    expect(both, 'an identifier cannot be both demonstrated and softened').toEqual([]);
  });
});

// No INDEPENDENT subject exists for this family either: nothing in this repository exposes a
// render-path revision check as a spawnable bin, and CONF-01 forbids importing one. What
// covers the gap sits outside this file — the three cases were driven through a correct render
// path written from §14's text alone before any of them was graded, and every one answered as
// its `mustReject` declares.
describe('the render assertion against the fixture with no defect applied', () => {
  it('passes against --defect=none, over a real subprocess', async () => {
    const results = await assertRenderPath(
      adapter(wrongHost('render-adapter.js'), '--defect=none'),
    );
    const wrong = results
      .filter((r) => r.outcome !== 'pass')
      .map((r) => `${r.requirementId} came back ${r.outcome}: ${r.detail}`);
    expect(wrong).toEqual([]);
    expect(results).toHaveLength(1);
  });
});
