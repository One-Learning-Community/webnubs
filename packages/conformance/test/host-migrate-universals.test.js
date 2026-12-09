// Every MIGRATE identifier stated as a universal, checked OUTSIDE its own evidence list.
//
// ── WHY THIS FILE EXISTS, AND WHY IT IS GENERIC RATHER THAN A LIST OF CASES ──
//
// Three consecutive review rounds found the same defect class in `migrate.js`, each time in a
// different identifier, because each round fixed the identifier that was reported and nothing
// asked which OTHER identifiers shared its shape:
//
//   round 2 -> the four union graders read a corpus-wide set for readiness as well as
//              detection, so MIGRATE-026 passed a host silent on the one case it grades.
//   round 3 -> both were narrowed to `casesFor(id)`. Readiness was fixed; DETECTION broke,
//              and a host leaking a path in thirteen of fourteen cases scored 15/15.
//   round 4 -> readiness and detection were separated for the four identifiers named in the
//              report. MIGRATE-022 and MIGRATE-032, which have the same shape, were not in
//              the report and were still evidence-scoped.
//
// THE REASON NO EXISTING TEST COULD SEE ANY OF IT. `fixtures/wrong-host/` and
// `MIGRATE_RUNNER_CASES` plant each identifier's defect in exactly the case that identifier is
// evidence for. That is the right way to build a corpus — it makes a failure attributable —
// but it means every rostered test passes whether a grader reads its own evidence or the whole
// corpus. The two implementations are indistinguishable to the entire suite, which is why the
// defect survived three rounds of tests that all stayed green.
//
// So this file plants each violation in a case the identifier is NOT evidence for. That is the
// one measurement that separates an evidence-scoped grader from a corpus-wide one, and it is
// generic: adding a universal to the table below tests it.
//
// THE TABLE TRACKS RULES, NOT IDENTIFIERS, and the difference is not pedantic. Round 6's CR-03
// found MIGRATE-022's swallow rule reading two of the four corpus cases that hand the runner a
// raising transform, while this file stayed green — because MIGRATE-022's row exercises its
// OTHER rule, the shape of a failed entry. One identifier carrying two rules needs two rows. A
// rule that is missing from the table is how this goes stale, and an identifier already having
// a row is no evidence that it is not.
//
// ── WHAT IS A UNIVERSAL AND WHAT IS NOT ──
//
// A universal is a requirement stated over what the runner REPORTS — "every warnings entry
// …", "no warnings entry …", "the applied chain MUST NOT be written …". A violation of it is a
// violation wherever it appears, so the grader must range over every case that answered.
//
// A case-specific requirement is stated over what the runner DID with one particular input —
// "given a chain supplied out of order, the runner applies it in ascending order". Those are
// correctly read from their own case and are not in the table: reading them corpus-wide would
// be meaningless, since no other case sets up the condition.
//
// MIGRATE-022 is BOTH, and it is the reason this distinction is written out rather than
// assumed. "The two cases that hand the runner a raising transform must each produce a failed
// entry" is case-specific. "A failed entry must carry the record's changelog and a reason" is
// universal. One identifier, two rules, two scopes — see its entry below.

import { describe, expect, it } from 'vitest';
import { assertMigrationRunner } from '../src/host-tier/migrate.js';
import { MIGRATE_RUNNER_CASES } from '../src/host-tier/cases.js';
import { caseNamed, requireAddressable } from './support/migrate-rigs.js';

const script = (body) => ({
  command: [process.execPath, '-e', body],
  cwd: null,
  timeoutMs: 10_000,
});

/** The cases an identifier is evidence-dependent on, read from the corpus rather than restated. */
const evidenceFor = (id) =>
  MIGRATE_RUNNER_CASES.filter((c) => [].concat(c.evidenceFor).includes(id)).map((c) => c.name);

/**
 * The corpus's own answers, with one named case's answer rewritten by `mutation`.
 *
 * Keyed on the case NAME, resolved inside the rig after matching the request — and it asserts
 * the name is reachable, because `ascending-order` and `chain-not-written-back` send
 * byte-identical requests and a request-keyed rig silently targets whichever it finds first.
 */
const mutating = (name, mutation) => {
  requireAddressable(name, 'mutating');
  return script(
    'const C=' +
      JSON.stringify(
        MIGRATE_RUNNER_CASES.map((c) => ({
          module: c.request.recordsModule,
          declared: c.request.declaredVersion,
          target: c.request.targetVersion,
          name: c.name,
          expect: c.expect,
        })),
      ) +
      `;const N=${JSON.stringify(name)};` +
      'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{const r=JSON.parse(s);' +
      'const m=C.find(c=>c.module===r.recordsModule&&c.declared===r.declaredVersion&&c.target===r.targetVersion);' +
      'const a=JSON.parse(JSON.stringify(m.expect));' +
      'if(m.name===N){' +
      mutation +
      '}' +
      'process.stdout.write(JSON.stringify({outcome:"migrated",config:a.config,warnings:a.warnings}))})',
  );
};

/**
 * One row per universal: the identifier, a case it is NOT evidence for, and a mutation that
 * violates it in that case.
 *
 * `outside` is asserted against the corpus below rather than trusted, so a corpus change that
 * makes a target case part of an identifier's evidence turns this table red instead of
 * quietly making its row vacuous.
 */
const UNIVERSALS = [
  {
    id: 'MIGRATE-019',
    rule: 'every warnings entry carries a kind from the closed set',
    outside: 'identity',
    mutation: 'a.warnings=[{kind:"invented",fromVersion:1,toVersion:2}];',
  },
  {
    id: 'MIGRATE-020',
    rule: 'every warnings entry carries an integer fromVersion and toVersion',
    outside: 'identity',
    mutation:
      'a.warnings=[{kind:"applied",fromVersion:"1",toVersion:2,changelog:"c",lossy:false}];',
  },
  {
    id: 'MIGRATE-021',
    rule: 'every applied entry carries the record’s changelog and its lossy flag',
    outside: 'stop-at-failure',
    mutation:
      'a.warnings=a.warnings.map(w=>{if(w.kind!=="applied")return w;' +
      'const{changelog,lossy,...rest}=w;return rest;});',
  },
  {
    id: 'MIGRATE-022',
    rule: 'every failed entry names the record and says why',
    outside: 'no-leakage',
    mutation: 'a.warnings=a.warnings.map(w=>w.kind==="failed"?{...w,reason:""}:w);',
  },
  {
    // MIGRATE-022's SECOND rule, and the one round 6's CR-03 found unguarded. The module
    // header names the host this catches — "The host that SWALLOWED … the missing `failed`
    // entry is the observable signature" — and the branch read a written list of two case
    // names while four cases raise. Swallowing in either of the other two scored fourteen
    // passes and no fail at all.
    id: 'MIGRATE-022',
    rule: 'a raise that produced no failed entry was swallowed',
    outside: 'no-leakage',
    mutation: 'a.warnings=a.warnings.filter(w=>w.kind!=="failed");',
  },
  {
    id: 'MIGRATE-015',
    rule: 'only the records the window selects are applied',
    outside: 'identity',
    mutation:
      'a.warnings=[{kind:"applied",fromVersion:1,toVersion:2,changelog:"c",lossy:false},' +
      '{kind:"applied",fromVersion:2,toVersion:3,changelog:"d",lossy:false}];',
  },
  {
    id: 'MIGRATE-024',
    rule: 'a stopped chain returns the last config a step produced successfully',
    outside: 'raising-record',
    mutation: 'a.config={score:999};',
  },
  {
    id: 'MIGRATE-027',
    rule: 'an entry naming the value that caused it carries that value as received',
    outside: 'ahead-of-schema',
    mutation: 'a.warnings=a.warnings.map(w=>({...w,declaredValue:"5"}));',
  },
  {
    id: 'MIGRATE-026',
    rule: 'no warnings entry discloses a stack frame or a file system path',
    outside: 'applied-entry',
    mutation: 'a.warnings=a.warnings.map(w=>({...w,detail:"/var/lib/grout/private/records.js"}));',
  },
  {
    id: 'MIGRATE-032',
    rule: 'the runner’s own bookkeeping is not written into the returned config',
    outside: 'window',
    mutation: 'a.config={...a.config,migratedFrom:1,appliedChain:[2]};',
  },
];

describe('MIGRATE universals range over the corpus, not over their own evidence', () => {
  it('names only identifiers whose target case is genuinely outside their evidence', () => {
    // Guards the table itself. A row whose `outside` case IS evidence for its identifier
    // proves nothing — it would pass against an evidence-scoped grader — and would make this
    // whole file quietly decorative.
    for (const { id, outside } of UNIVERSALS) {
      const evidence = evidenceFor(id);
      expect(
        evidence.length,
        `${id} has no evidence cases; the corpus has changed`,
      ).toBeGreaterThan(0);
      expect(
        evidence,
        `${id}'s target case "${outside}" is in its own evidence list, so this row cannot ` +
          'distinguish a corpus-wide grader from an evidence-scoped one',
      ).not.toContain(outside);
      expect(caseNamed(outside), `no case named "${outside}"`).toBeDefined();
    }
  });

  it('passes every identifier against the unmutated corpus', async () => {
    // The shared control. Without it, every `fail` below is also satisfied by a rig that is
    // simply broken, and the file would report a defect that is its own.
    const results = await assertMigrationRunner(mutating('identity', ''));
    const wrong = results
      .filter((r) => r.outcome !== 'pass')
      .map((r) => `${r.requirementId}: ${r.outcome} — ${r.detail}`);
    expect(wrong).toEqual([]);
  });

  for (const { id, rule, outside, mutation } of UNIVERSALS) {
    it(`${id} catches "${rule}" broken in "${outside}"`, async () => {
      const results = await assertMigrationRunner(mutating(outside, mutation));
      const result = results.find((r) => r.requirementId === id);
      expect(
        result.outcome,
        `${id} is a universal over what the runner reports, so a violation in "${outside}" ` +
          `is a violation of it even though "${outside}" is not in its evidence list ` +
          `(${evidenceFor(id).join(', ')}). Reading only its own evidence is how a host that ` +
          `breaks this rule everywhere except the one case we look at scores a pass. ` +
          `Detail: ${result.detail}`,
      ).toBe('fail');
    });
  }
});
