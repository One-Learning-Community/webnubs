// The branches of assertMigrationRunner. See the header of src/host-tier/migrate.js for the
// policies this module settles — per-case undetermined, the two residuals, and the four
// MIGRATE identifiers it argues rather than grades.
//
// The inline `node -e` rigs below are UNIT tests of the assertion's own branches, and that
// is all they are. They are NOT the observed-`fail` demonstration: a mock of the assertion's
// own input cannot show that the assertion can fail a host. That demonstration is
// test/host-wrong-adapters.test.js, against a real subprocess.
import { describe, expect, it } from 'vitest';
import { MIGRATE_RUNNER_REQUIREMENTS, assertMigrationRunner } from '../src/host-tier/migrate.js';
import { disclosureIn } from '../src/host-tier/migrate-disclosure.js';
import { MIGRATE_RUNNER_CASES } from '../src/host-tier/cases.js';
import { isCaseExpression, requireAddressable } from './support/migrate-rigs.js';

const script = (body) => ({
  command: [process.execPath, '-e', body],
  cwd: null,
  timeoutMs: 10_000,
});

/** Answers with whatever `warnings` expression is handed in, echoing the config back. */
const answering = (warnings) =>
  script(
    'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{const r=JSON.parse(s);' +
      `process.stdout.write(JSON.stringify({outcome:"migrated",config:r.config,warnings:${warnings}}))})`,
  );

/**
 * A host that replies with the corpus's own published answer for whatever case it is sent,
 * matched on the request it received. This is the CONFORMANT direction for the unit tests:
 * every identifier should pass, which is what makes a single planted mutation below
 * attributable to the mutation rather than to the rig.
 */
const conformant = (mutation = '') =>
  script(
    'const C=' +
      JSON.stringify(
        MIGRATE_RUNNER_CASES.map((c) => ({
          module: c.request.recordsModule,
          declared: c.request.declaredVersion,
          target: c.request.targetVersion,
          expect: c.expect,
        })),
      ) +
      ';let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{const r=JSON.parse(s);' +
      'const m=C.find(c=>c.module===r.recordsModule&&c.declared===r.declaredVersion&&c.target===r.targetVersion);' +
      'const a=JSON.parse(JSON.stringify(m.expect));' +
      mutation +
      'process.stdout.write(JSON.stringify({outcome:"migrated",config:a.config,warnings:a.warnings}))})',
  );

const byId = (results) => Object.fromEntries(results.map((r) => [r.requirementId, r]));

const isCase = (name) => isCaseExpression(name, 'isCase');

/**
 * The corpus's own answers everywhere, except one named case that answers with ANOTHER
 * command's outcome word and whatever warnings are handed in.
 *
 * THE NAME IS RESOLVED INSIDE THE RIG, AND THAT IS NOT IMMUNITY (review round 4, WR-04).
 * This claimed to be unaffected by the identical-request collision because it compares names
 * rather than requests — but the rig still has to FIND the case by request first, so for
 * `ascending-order` and `chain-not-written-back` it finds whichever the corpus lists first.
 * Targeting one of them is silently inert and targeting the other silently double-fires.
 * Refused outright, for the same reason `isCase` refuses it.
 */
const foreignAt = (name, warnings) => {
  requireAddressable(name, 'foreignAt');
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
      `;const N=${JSON.stringify(name)};const W=${JSON.stringify(warnings)};` +
      'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{const r=JSON.parse(s);' +
      'const m=C.find(c=>c.module===r.recordsModule&&c.declared===r.declaredVersion&&c.target===r.targetVersion);' +
      'if(m.name===N){process.stdout.write(JSON.stringify({outcome:"installed",config:m.expect.config,warnings:W}));return}' +
      'process.stdout.write(JSON.stringify({outcome:"migrated",config:m.expect.config,warnings:m.expect.warnings}))})',
  );
};

/**
 * Reports NOTHING everywhere — except `identity`, which it answers with another command's
 * outcome word carrying one well-formed entry. `identity` is evidence for MIGRATE-028 alone,
 * so this is the subject that distinguishes "the union of the corpus" from "the union this
 * identifier grades": the only entry in the whole run belongs to a case that MIGRATE-019,
 * -020 and -026 do not read.
 */
const foreignIdentityOnly = script(
  'const C=' +
    JSON.stringify(
      MIGRATE_RUNNER_CASES.map((c) => ({
        module: c.request.recordsModule,
        declared: c.request.declaredVersion,
        target: c.request.targetVersion,
        name: c.name,
        config: c.expect.config,
      })),
    ) +
    ';let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{const r=JSON.parse(s);' +
    'const m=C.find(c=>c.module===r.recordsModule&&c.declared===r.declaredVersion&&c.target===r.targetVersion);' +
    'if(m.name==="identity"){process.stdout.write(JSON.stringify({outcome:"installed",config:m.config,' +
    'warnings:[{kind:"applied",fromVersion:1,toVersion:2,changelog:"x",lossy:false}]}));return}' +
    'process.stdout.write(JSON.stringify({outcome:"migrated",config:m.config,warnings:[]}))})',
);

describe('assertMigrationRunner', () => {
  it('returns exactly its identifier list, in order, on the null branch', async () => {
    const results = await assertMigrationRunner(null);
    expect(results.map((r) => r.requirementId)).toEqual([...MIGRATE_RUNNER_REQUIREMENTS]);
  });

  it('emits fifteen identifiers in ascending order', () => {
    expect(MIGRATE_RUNNER_REQUIREMENTS).toHaveLength(15);
    expect([...MIGRATE_RUNNER_REQUIREMENTS]).toEqual([...MIGRATE_RUNNER_REQUIREMENTS].sort());
  });

  it('never returns MIGRATE-017 or MIGRATE-018, on any branch', async () => {
    // The two the version-1 decision put out of reach. They are argued in migrate.js's
    // header rather than graded; a permanent cantTell would look like coverage.
    const branches = [
      await assertMigrationRunner(null),
      await assertMigrationRunner(conformant()),
      await assertMigrationRunner(script('process.exit(3)')),
    ];
    for (const results of branches) {
      const ids = results.map((r) => r.requirementId);
      expect(ids).not.toContain('MIGRATE-017');
      expect(ids).not.toContain('MIGRATE-018');
      expect(ids).not.toContain('MIGRATE-023');
      expect(ids).toHaveLength(15);
    }
  });

  it('reports cantTell for all fifteen when the host declares no runner', async () => {
    const results = await assertMigrationRunner(null);
    expect(results).toHaveLength(15);
    for (const result of results) {
      expect(result.outcome).toBe('cantTell');
      expect(result.detail).toContain('migrate');
    }
  });

  it('passes all fifteen against a host answering the corpus correctly', async () => {
    const results = await assertMigrationRunner(conformant());
    const wrong = results
      .filter((r) => r.outcome !== 'pass')
      .map((r) => `${r.requirementId}: ${r.outcome} — ${r.detail}`);
    expect(wrong).toEqual([]);
  });

  it('reports cantTell — not fail — when the adapter is broken rather than wrong', async () => {
    const results = await assertMigrationRunner(script('process.exit(3)'));
    expect(results).toHaveLength(15);
    for (const result of results) {
      expect(result.outcome).toBe('cantTell');
      expect(result.detail).toContain('exit');
    }
  });

  // -- PER-CASE UNDETERMINED, WHICH HAS NO PRECEDENT IN THIS TIER AND THEREFORE NEEDS A TEST --
  //
  // envelope.js blanks every identifier as soon as any case faults. This module blanks only
  // the identifiers the faulting case is evidence for. The distinction is invisible until
  // exactly one case faults, so that is what this constructs.
  it('blanks ONLY the identifiers a faulting case is evidence for', async () => {
    // Fault on the `no-leakage` case alone — evidence for -019, -020 and -026 — by exiting
    // non-zero for its records module and answering correctly for every other case.
    const leaky = MIGRATE_RUNNER_CASES.find((c) => c.name === 'no-leakage');
    const results = byId(
      await assertMigrationRunner(
        conformant(
          `if(r.recordsModule===${JSON.stringify(leaky.request.recordsModule)})process.exit(4);`,
        ),
      ),
    );
    // The three that case is evidence for.
    expect(results['MIGRATE-026'].outcome).toBe('cantTell');
    expect(results['MIGRATE-026'].detail).toContain('no-leakage');
    expect(results['MIGRATE-019'].outcome).toBe('cantTell');
    expect(results['MIGRATE-020'].outcome).toBe('cantTell');
    // Everything whose own cases answered keeps its verdict. This is the half that would
    // be lost under envelope.js's all-or-nothing rule.
    for (const id of ['MIGRATE-015', 'MIGRATE-016', 'MIGRATE-028', 'MIGRATE-029', 'MIGRATE-032']) {
      expect(results[id].outcome, `${id}: ${results[id].detail}`).toBe('pass');
    }
  });

  // -- THE SWALLOW BRANCH, WHICH IS WHAT MAKES MIGRATE-022 REACHABLE AT ALL --
  it('FAILS MIGRATE-022 for a host that swallows the raise and reports an empty array', async () => {
    const results = byId(await assertMigrationRunner(conformant('a.warnings=[];')));
    expect(results['MIGRATE-022'].outcome).toBe('fail');
    expect(results['MIGRATE-022'].detail).toContain('raises');
  });

  it('FAILS MIGRATE-022 for a host whose failed entry names neither record nor reason', async () => {
    const results = byId(
      await assertMigrationRunner(
        conformant('a.warnings=a.warnings.map(w=>w.kind==="failed"?{...w,reason:""}:w);'),
      ),
    );
    expect(results['MIGRATE-022'].outcome).toBe('fail');
    expect(results['MIGRATE-022'].detail).toContain('why');
  });

  it('does NOT fail MIGRATE-022 for a host that reports one redacted reason everywhere', async () => {
    // The paired negative control, and the reason round 6's WR-03 is a finding. MIGRATE-022
    // obliges "a `reason` string describing the failure"; it does not oblige two failures to
    // produce two different strings. MIGRATE-026 forbids carrying a stack trace, an exception
    // object or a path, and the cheapest way for a host to guarantee that is not to propagate
    // the raised object's message at all — so a check on reason DISTINCTNESS fails a host for
    // satisfying the requirement next door. Measured at {pass:14, fail:1} before this.
    const results = byId(
      await assertMigrationRunner(
        conformant(
          'a.warnings=a.warnings.map(w=>w.kind==="failed"' +
            '?{...w,reason:"A migration record raised an error."}:w);',
        ),
      ),
    );
    expect(
      results['MIGRATE-022'].outcome,
      `a redacted reason is still a reason: ${results['MIGRATE-022'].detail}`,
    ).toBe('pass');
    expect(
      results['MIGRATE-026'].outcome,
      'and the requirement it was redacted for must still pass',
    ).toBe('pass');
    expect(
      results['MIGRATE-022'].detail,
      'the pass sentence must say the reasons were not read for content, rather than ' +
        'claiming two different messages it never compared',
    ).toContain('WHAT THIS DOES NOT CLAIM');
  });

  it('FAILS MIGRATE-028 for a runner that reports a no-op step', async () => {
    const results = byId(
      await assertMigrationRunner(answering('[{kind:"applied",fromVersion:1,toVersion:1}]')),
    );
    expect(results['MIGRATE-028'].outcome).toBe('fail');
    expect(results['MIGRATE-028'].detail).toContain('selected');
  });

  it('FAILS MIGRATE-028 for a runner that omits the warnings array rather than emptying it', async () => {
    const results = byId(await assertMigrationRunner(answering('undefined')));
    expect(results['MIGRATE-028'].outcome).toBe('fail');
    expect(results['MIGRATE-028'].detail).toContain('warnings array');
  });

  it('FAILS MIGRATE-027 for a runner that normalises the received value', async () => {
    const results = byId(
      await assertMigrationRunner(
        conformant('a.warnings=a.warnings.map(w=>"declaredValue" in w?{...w,declaredValue:1}:w);'),
      ),
    );
    expect(results['MIGRATE-027'].outcome).toBe('fail');
    expect(results['MIGRATE-027'].detail).toContain('unrepaired');
  });

  it('FAILS MIGRATE-032 for a runner that stamps its chain into the config', async () => {
    const results = byId(
      await assertMigrationRunner(conformant('a.config={...a.config,migratedFrom:1};')),
    );
    expect(results['MIGRATE-032'].outcome).toBe('fail');
    expect(results['MIGRATE-032'].detail).toContain('migratedFrom');
  });

  it('FAILS MIGRATE-026 for a runner that copies the stack into the entry', async () => {
    const results = byId(
      await assertMigrationRunner(
        conformant(
          'a.warnings=a.warnings.map(w=>w.kind==="failed"?' +
            '{...w,stack:"Error: x\\n    at migrate (/var/lib/grout/private/records.js:12:9)"}:w);',
        ),
      ),
    );
    expect(results['MIGRATE-026'].outcome).toBe('fail');
  });

  // ── CR-02: A DETECTION READS THE WHOLE VALUE, NOT A 600-CHARACTER CLIP ──
  //
  // The pair is the point: the two subjects differ in NOTHING but where the planted path
  // sits in one string. `quote` clips at QUOTE_CAP = 600, so searching its output hid any
  // disclosure past character 600 — the review measured this same marker as `pass` at
  // offset 700 and `fail` at offset 0, which made the character position of a leaked
  // server path decide whether the host was told about it.
  //
  // The mutation is keyed on the no-leakage case's own PUBLISHED reason rather than on the
  // entry kind, because `failed` entries also appear in `stop-at-failure` and this pair's
  // whole subject is one entry's offset. Only MIGRATE-026 is asserted: a 700-character
  // reason moves other identifiers' inputs, and they are not what is being measured.
  const PUBLISHED_REASON = 'Error: The media references could not be normalised.';
  const PLANTED = ' at /var/lib/grout/private/records.js:12:9';
  const plantLeak = (reasonExpr) =>
    `a.warnings=a.warnings.map(w=>w.reason===${JSON.stringify(PUBLISHED_REASON)}?` +
    `{...w,reason:${reasonExpr}}:w);`;

  it('FAILS MIGRATE-026 for a disclosure sitting 700 characters into the reason', async () => {
    const results = byId(
      await assertMigrationRunner(
        conformant(plantLeak(`"X".repeat(700)+${JSON.stringify(PLANTED)}`)),
      ),
    );
    expect(
      results['MIGRATE-026'].outcome,
      'the review measured this exact subject at MIGRATE-026: pass, against fail for the ' +
        `identical marker at offset 0 — a detection reading a display clip: ${results['MIGRATE-026'].detail}`,
    ).toBe('fail');
    expect(results['MIGRATE-026'].detail).toContain('no-leakage');
  });

  it('FAILS MIGRATE-026 for the identical disclosure at offset 0 — the control', async () => {
    const results = byId(
      await assertMigrationRunner(
        conformant(plantLeak(`${JSON.stringify(`${PLANTED} `)}+"X".repeat(700)`)),
      ),
    );
    expect(
      results['MIGRATE-026'].outcome,
      'the review measured this half at MIGRATE-026: fail; it is the control that makes ' +
        `the offset the only variable in the pair: ${results['MIGRATE-026'].detail}`,
    ).toBe('fail');
    expect(results['MIGRATE-026'].detail).toContain('no-leakage');
  });

  it('FAILS MIGRATE-019 for a kind outside the closed set', async () => {
    const results = byId(
      await assertMigrationRunner(
        conformant('a.warnings=a.warnings.map(w=>({...w,kind:"noted"}));'),
      ),
    );
    expect(results['MIGRATE-019'].outcome).toBe('fail');
    expect(results['MIGRATE-019'].detail).toContain('closed');
  });

  it('FAILS MIGRATE-020 for a version pair that is not integers', async () => {
    const results = byId(
      await assertMigrationRunner(
        conformant('a.warnings=a.warnings.map(w=>({...w,fromVersion:String(w.fromVersion)}));'),
      ),
    );
    expect(results['MIGRATE-020'].outcome).toBe('fail');
  });

  // ── THE CONFIG IS READ FOR EVERY CASE, NOT FOR THE NINE THAT HAD AN OWNER ──
  //
  // Round 6's WR-06: MIGRATE-032 compared key SETS corpus-wide and values for one case;
  // -024, -028 and `findingVerdict` covered nine more between them. `window`,
  // `ascending-order`, `out-of-order`, `applied-entry` and `non-integer-declared` had no value
  // comparison anywhere, so a runner could report the right steps and return a document no
  // transform produces. Both subjects below were measured at {pass:15}.
  it.each([
    ['a config no transform could produce', '{a:"ZAP",shuffle:"ZAP"}'],
    [
      'bookkeeping hidden under a key the expectation contains',
      '{...a.config,shuffle:{appliedChain:[2,3]}}',
    ],
  ])('FAILS MIGRATE-015 for case "window" returning %s', async (_label, config) => {
    const results = byId(
      await assertMigrationRunner(conformant(`if(${isCase('window')}){a.config=${config};}`)),
    );
    expect(
      results['MIGRATE-015'].outcome,
      `the entries a runner reports are its account of what it did; the config is what it ` +
        `did: ${results['MIGRATE-015'].detail}`,
    ).toBe('fail');
  });

  it('FAILS MIGRATE-015 for a case whose window applies nothing and whose config changed', async () => {
    // `non-integer-declared` resolves no window, so the document that comes back must be the
    // one that arrived. Nothing compared it before.
    const results = byId(
      await assertMigrationRunner(
        conformant(`if(${isCase('non-integer-declared')}){a.config={prompt:"ZAP"};}`),
      ),
    );
    expect(results['MIGRATE-015'].outcome, results['MIGRATE-015'].detail).toBe('fail');
  });

  it('treats a null-valued stamp the same way at every config comparison', async () => {
    // WR-04. `sameConfig`'s null exemption was applied at two of the six config comparison
    // sites, so `appliedChain: null` passed MIGRATE-024 and -032 and FAILED -028, -029, -030
    // and -031 — under prose accusing the host of a duplicate revision and an ahead-of-schema
    // rewrite it had not committed. Measured at {pass:11, fail:4}. The exemption's cost is a
    // hole, and a hole is a thing to state once, not to charge to four identifiers whose
    // sentences describe something else.
    const results = await assertMigrationRunner(
      conformant('a.config={...a.config,appliedChain:null};'),
    );
    const failed = results
      .filter((r) => r.outcome === 'fail')
      .map((r) => `${r.requirementId}: ${r.detail}`);
    expect(
      failed,
      'either every config comparison exempts a null-valued key or none does; a split ' +
        'exemption charges the hole to whichever identifiers were written with `same`',
    ).toEqual([]);
  });

  // ── THE REORDERING SUBJECT, WHICH IS CORRECT AND USED TO BE FAILED FOR IT ──
  //
  // This subject is the conformant one and NOTHING ELSE, re-serialised with every object's
  // keys in reversed order. That is what a host whose serialiser does not preserve insertion
  // order returns — Go's `encoding/json` sorts map keys, and several serialisers reorder —
  // and JSON object key order is not semantically significant, so every verdict must be the
  // same as for the conformant subject.
  //
  // The review measured this arrangement at `passes: 13 / 15`, failing MIGRATE-024 and
  // MIGRATE-032, because every config verdict was `quote(got) !== quote(want)` — string
  // equality on `JSON.stringify` output. The two identifiers are named below so a regression
  // names the same ones the review did.
  //
  // It is a TEST subject rather than a member of fixtures/wrong-host/: a host that answers
  // correctly with reordered keys is not a wrong host, and filing it there would put a
  // correct answer in the defect roster.
  const REORDER = (dir) =>
    'const R=v=>Array.isArray(v)?v.map(R):(v!==null&&typeof v==="object"?' +
    `Object.fromEntries(Object.keys(v).${dir}().map(k=>[k,R(v[k])])):v);`;

  it('passes all fifteen for a subject that answers correctly with reversed key order', async () => {
    const results = await assertMigrationRunner(
      conformant(`${REORDER('reverse')}a.config=R(a.config);a.warnings=R(a.warnings);`),
    );
    const failed = results
      .filter((r) => r.outcome === 'fail')
      .map((r) => `${r.requirementId}: ${r.detail}`);
    expect(
      failed,
      'a correct answer with reversed object key order must receive no fail verdict; the ' +
        'review measured MIGRATE-024 and MIGRATE-032 failing here at 13 / 15',
    ).toEqual([]);
    const byRequirement = byId(results);
    for (const id of ['MIGRATE-024', 'MIGRATE-032']) {
      expect(byRequirement[id].outcome, `${id}: ${byRequirement[id].detail}`).toBe('pass');
    }
  });

  // ── THE RE-LISTING SUBJECTS, WHICH ARE CORRECT AND USED TO BE FAILED FOR IT ──
  //
  // The same argument as the reversed-key subject above, one container out. Nothing in
  // `13-migrations.md` constrains the order of the `warnings` array: §17 is MIGRATE-046 and
  // is silent on ordering, and §6's ordering prose at 338-340 is marked non-normative
  // rationale. A runner that surfaces its latest step first has made a presentation choice.
  //
  // Round 6's CR-02 measured both of these at `{fail: 2, pass: 13}` — MIGRATE-015 and
  // MIGRATE-016 — because the corpus-wide check compared JOINED strings, so array order
  // decided the verdict. The two identifiers are named below so a regression names the same
  // ones the review did.

  it('passes all fifteen for a subject that lists its warnings in another order', async () => {
    const results = await assertMigrationRunner(
      conformant('a.warnings=[...a.warnings].reverse();'),
    );
    const failed = results
      .filter((r) => r.outcome === 'fail')
      .map((r) => `${r.requirementId}: ${r.detail}`);
    expect(
      failed,
      'the applied SET is what MIGRATE-015 binds; the order the entries were listed in is a ' +
        'serialisation choice the specification leaves free',
    ).toEqual([]);
    const byRequirement = byId(results);
    for (const id of ['MIGRATE-015', 'MIGRATE-016']) {
      expect(byRequirement[id].outcome, `${id}: ${byRequirement[id].detail}`).toBe('pass');
    }
  });

  it('passes MIGRATE-016 when only one of the ordering pair re-lists its warnings', async () => {
    // A host whose two code paths serialise differently. They applied the same records and
    // returned the same document; only the listing differs, and MIGRATE-016 is a claim about
    // what the document became. `out-of-order` is the addressable half of the pair —
    // `ascending-order` shares a request with `chain-not-written-back`, which `isCase` refuses.
    const results = await assertMigrationRunner(
      conformant(`if(${isCase('out-of-order')}){a.warnings=[...a.warnings].reverse();}`),
    );
    const byRequirement = byId(results);
    for (const id of ['MIGRATE-015', 'MIGRATE-016']) {
      expect(byRequirement[id].outcome, `${id}: ${byRequirement[id].detail}`).toBe('pass');
    }
  });

  it('fails MIGRATE-016 when the two supplies return different documents', async () => {
    // The direction that must still work. The corpus's ordering pair is deliberately
    // non-commutative — revision 3 reads the `question` revision 2 writes — so a runner that
    // honours the supplied order returns `shuffle: false` for the reversed supply and
    // `shuffle: true` for the ascending one. That difference is the observable; the order the
    // entries were listed in is not.
    const results = await assertMigrationRunner(
      conformant(`if(${isCase('out-of-order')}){a.config={...a.config,shuffle:false};}`),
    );
    const verdict = byId(results)['MIGRATE-016'];
    expect(verdict.outcome, verdict.detail).toBe('fail');
    expect(verdict.detail).toContain('returned different documents');
  });

  // ── MIGRATE-027, GRADED AS 13-migrations.md:525 STATES IT ──
  //
  // The obligation is CONDITIONAL: "Where a `warnings` entry NAMES a value that caused the
  // condition it reports, the entry MUST carry that value as it was received". So the tier
  // grades the carrying, not the naming. `grep -rn declaredValue spec/` returns nothing —
  // the key is this suite's wire format — and a host that reports the condition without
  // naming a value violates nothing.
  //
  // Four directions, because a loosening with no negative control is a function that
  // returns `pass`.
  it('PASSES MIGRATE-027 for an entry that reports the condition and names no value', async () => {
    // The review reproduced this as a fail against the reference runner with only
    // `declaredValue` stripped: `passes: 14 / 15`.
    const results = byId(
      await assertMigrationRunner(
        conformant('a.warnings=a.warnings.map(w=>{const {declaredValue,...rest}=w;return rest});'),
      ),
    );
    expect(
      results['MIGRATE-027'].outcome,
      `MIGRATE-027 must not fail a host over declaredValue, a name absent from spec/: ` +
        results['MIGRATE-027'].detail,
    ).toBe('pass');
  });

  it('still FAILS MIGRATE-027 for an entry that names the value and repairs it', async () => {
    // The `normalises-declared` defect's shape, and the negative control that keeps the
    // identifier falsifiable after the loosening.
    const results = byId(
      await assertMigrationRunner(
        conformant('a.warnings=a.warnings.map(w=>"declaredValue" in w?{...w,declaredValue:1}:w);'),
      ),
    );
    expect(results['MIGRATE-027'].outcome).toBe('fail');
    expect(results['MIGRATE-027'].detail).toContain('unrepaired');
  });

  it('PASSES MIGRATE-027 when the host emits the finding second in its array', async () => {
    // Reading `entriesOf(name)[0]` failed a conformant host for ordering.
    const results = byId(
      await assertMigrationRunner(
        conformant(
          'if(a.warnings.length===1&&a.warnings[0].kind==="ahead-of-schema")' +
            'a.warnings=[{kind:"applied",fromVersion:0,toVersion:2,changelog:"a step ran",lossy:false},...a.warnings];',
        ),
      ),
    );
    expect(
      results['MIGRATE-027'].outcome,
      `a host that emits the finding second must not be failed for ordering: ` +
        results['MIGRATE-027'].detail,
    ).toBe('pass');
  });

  it('still FAILS MIGRATE-027 for a host that reports nothing at all', async () => {
    const results = byId(await assertMigrationRunner(conformant('a.warnings=[];')));
    expect(results['MIGRATE-027'].outcome).toBe('fail');
    // The detail names the kind it scanned for, because the grader now finds the condition
    // by kind rather than by reading index zero.
    expect(results['MIGRATE-027'].detail).toContain('ahead-of-schema');
    expect(results['MIGRATE-027'].detail).toContain('at all');
  });

  // ── IN-05: A UNION VERDICT MUST NOT DESCRIBE A CORPUS IT DID NOT READ ──
  it('names the contributing cases in MIGRATE-019, -020 and -026’s pass details', async () => {
    const results = byId(await assertMigrationRunner(conformant()));
    // "Cases read" names the DETECTION set — every case that answered in vocabulary and
    // contributed an entry — because that is what the filters above the sentence ranged
    // over. It is derived at verdict time rather than written as a literal, so the sentence
    // and the search cannot disagree.
    //
    // THIS ASSERTION HAS NOW BEEN WRONG IN BOTH DIRECTIONS, which is why the rule is stated
    // rather than just the expectation. It first required all three identifiers to name
    // `non-integer-declared`, pinning the corpus-wide READINESS defect in place. It was then
    // rewritten to require MIGRATE-026 to name `no-leakage` and NOTHING else, which pinned
    // the opposite defect: an evidence-scoped DETECTION that could not see a leak in any
    // other case. Detection is corpus-wide; readiness is evidence-scoped; this sentence
    // describes detection.
    for (const id of ['MIGRATE-019', 'MIGRATE-020', 'MIGRATE-026']) {
      expect(results[id].outcome, results[id].detail).toBe('pass');
      expect(
        results[id].detail,
        `${id} must name the cases whose entries it searched rather than claiming the corpus`,
      ).toContain('non-integer-declared');
    }
    // `identity` contributes no entry by construction, so no verdict may claim to have read
    // it — the original IN-05 point, and the one thing this sentence must still exclude.
    // A third assertion here checked the detail against the phrase IN-05 replaced; that
    // string is absent from `src/`, so it could not fail, and it was removed (round 4, IN-02).
    for (const id of ['MIGRATE-019', 'MIGRATE-020', 'MIGRATE-026']) {
      expect(
        results[id].detail,
        `${id} must not name a case that contributed no entry`,
      ).not.toContain('identity');
    }
  });

  // ── CR-01: A UNION VERDICT MAY NOT BE REPORTED ON AN EMPTY UNION ──
  //
  // The subject answers every request with the correct command word and NOTHING else — no
  // `config`, no `warnings`. Every case therefore contributes zero entries, the union the
  // three union identifiers quantify over is empty, and a universal quantification over
  // nothing is vacuously true. The review measured `{ fail: 12, pass: 3 }` here, with
  // MIGRATE-026 — the disclosure requirement — among the three, so the grader awarded it
  // most reliably to the host that disclosed least.
  //
  // MIGRATE-025 JOINED THEM at round 6's CR-03, for a different reason and with the same
  // direction. It asks whether a record was applied AFTER the one that raised, and "after" is
  // a relation to the failed step's revision — with no failed entry there is no revision to be
  // after, so the question has no answer rather than a negative one. The missing entry is
  // MIGRATE-022's to charge. Four cantTell, still no pass, which is the property.
  it('reports cantTell, not pass, for a host that answers the command word and nothing else', async () => {
    const silent = script(
      'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{' +
        'process.stdout.write(JSON.stringify({outcome:"migrated"}))})',
    );
    const results = await assertMigrationRunner(silent);
    const tally = results.reduce(
      (acc, r) => ({ ...acc, [r.outcome]: (acc[r.outcome] ?? 0) + 1 }),
      {},
    );
    expect(
      tally,
      'a host that reports nothing must not be told it passed anything; the review measured ' +
        'this subject at { fail: 12, pass: 3 } with MIGRATE-019, -020 and -026 passing',
    ).toEqual({ fail: 11, cantTell: 4 });
    expect(tally.pass, 'a silent host passes nothing').toBeUndefined();

    const undecided = results.filter((r) => r.outcome === 'cantTell').map((r) => r.requirementId);
    expect(
      undecided,
      'the three union identifiers have no union to read, and MIGRATE-025 has no failed step ' +
        'to relate an applied one to; those four, and only those four, are undecided',
    ).toEqual(['MIGRATE-019', 'MIGRATE-020', 'MIGRATE-025', 'MIGRATE-026']);

    const selfRefuting = results
      .filter((r) => r.detail.includes('Cases read: none'))
      .map((r) => `${r.requirementId}: ${r.detail}`);
    expect(
      selfRefuting,
      'no verdict may state it read no cases; the review quoted "Cases read: none. Kinds ' +
        'observed: none." from a MIGRATE-019 PASS detail',
    ).toEqual([]);

    const byRequirement = byId(results);
    for (const id of ['MIGRATE-019', 'MIGRATE-020', 'MIGRATE-026']) {
      // The count is of the cases THIS identifier reads, not of the corpus. It was the
      // corpus-wide count until CR-01/CR-02: a number that could not distinguish "nothing
      // answered" from "nothing I grade answered" is the same conflation the union itself had.
      expect(
        byRequirement[id].detail,
        `${id} must say how many of the cases it reads answered, derived at verdict time`,
      ).toMatch(new RegExp(`Cases ${id} reads that answered: \\d+`));
    }
    // MIGRATE-026 reads one case; MIGRATE-019 reads thirteen. A single shared number here
    // would mean the detail was still counting the corpus.
    expect(byRequirement['MIGRATE-026'].detail).toContain(
      'Cases MIGRATE-026 reads that answered: 1',
    );
    expect(byRequirement['MIGRATE-019'].detail).toContain(
      'Cases MIGRATE-019 reads that answered: 13',
    );
  });

  // ── THE PER-COMMAND VOCABULARY, WHICH NOTHING HERE CHECKED ──
  //
  // Review finding CR-03. `callAdapter` accepts any of the eleven shared `OUTCOMES` and
  // nothing in this file checked WHICH COMMAND the answer belonged to, so a host whose
  // adapter dispatch is wired to the wrong handler was graded as a migration runner anyway.
  // `install.js`, `envelope.js` and `render.js` each closed this earlier; this file
  // and `authoring.js` were left out, and they hold twenty-seven of the tier's identifiers.
  it('reports cantTell for all fifteen when the host answers outside the migrate vocabulary', async () => {
    const foreign = script(
      'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{' +
        'process.stdout.write(JSON.stringify({outcome:"installed"}))})',
    );
    const results = await assertMigrationRunner(foreign);
    const tally = results.reduce(
      (acc, r) => ({ ...acc, [r.outcome]: (acc[r.outcome] ?? 0) + 1 }),
      {},
    );
    expect(
      tally,
      'review finding CR-03 measured this exact subject — a subprocess answering ' +
        '{"outcome":"installed"}, the `install` command\'s word, to every migrate request — ' +
        "at { fail: 12, pass: 3 }. Twenty-four of the tier's verdicts about migration and " +
        'authoring behaviour it never observed, for one dispatch bug',
    ).toEqual({ cantTell: 15 });

    // The detail has to send the implementer to their dispatch, which means naming the word
    // they sent, the case that produced it, and the word this command is answered with.
    const answeredCase = MIGRATE_RUNNER_CASES.find((entry) =>
      [].concat(entry.evidenceFor).includes(results[0].requirementId),
    ).name;
    expect(results[0].detail).toContain('installed');
    expect(results[0].detail).toContain(answeredCase);
    expect(results[0].detail).toContain('migrated');
  });

  // THE IN-VOCABULARY CONTROL, on host-install-assertion.test.js's shipped model. Without
  // it, "the foreign subject receives no fail" is equally satisfied by a guard that fires on
  // everything — which would report a clean host and a broken one identically.
  it('keeps grading a host that answers IN vocabulary, in both directions', async () => {
    const graded = byId(await assertMigrationRunner(conformant()));
    for (const id of MIGRATE_RUNNER_REQUIREMENTS) {
      expect(graded[id].outcome, `${id}: ${graded[id].detail}`).toBe('pass');
    }

    // And the other direction: `migrated` with genuinely wrong config values is still a
    // FAIL rather than a fault. The vocabulary check must not swallow a real finding.
    const wrong = byId(
      await assertMigrationRunner(
        conformant('a.config=Object.fromEntries(Object.keys(a.config).map(k=>[k,"WRONG"]));'),
      ),
    );
    expect(wrong['MIGRATE-024'].outcome, wrong['MIGRATE-024'].detail).toBe('fail');
    expect(wrong['MIGRATE-032'].outcome, wrong['MIGRATE-032'].detail).toBe('fail');
  });

  // ── WR-08's MIRROR: A MISSING GRADER IS ONE CANTTELL, NOT FIFTEEN LOST VERDICTS ──
  //
  // WHAT THIS ASSERTS AND WHAT IT CANNOT. `GRADE` is module-private, so a missing entry
  // cannot be injected from here; the guard itself is asserted at the SOURCE by this plan's
  // acceptance criterion (`typeof GRADE[id] !== 'function'` must appear in both files). What
  // this case asserts is the property the guard exists to protect: every emitted identifier
  // comes back with one of the three outcomes, on a real run, rather than the whole run
  // being rejected by a TypeError. It goes red if an identifier is added to the exported
  // list and the array stops matching it.
  it('gives every emitted identifier a verdict rather than rejecting the whole run', async () => {
    const results = await assertMigrationRunner(conformant());
    expect(results.map((r) => r.requirementId)).toEqual([...MIGRATE_RUNNER_REQUIREMENTS]);
    for (const result of results) {
      expect(['pass', 'fail', 'cantTell']).toContain(result.outcome);
    }
  });

  // The paired positive control. Without it, "the reordering subject receives no fail" is
  // also satisfied by a comparison that stopped comparing.
  it('does NOT fail MIGRATE-032 for a serialiser that writes a deleted key as null', async () => {
    // The paired negative control for MIGRATE-032's extra-key universal (round 5, WR-07).
    // The corpus's records end with `{...config, question: config.prompt, prompt: undefined}`,
    // and a host whose encoder emits that as `"prompt": null` produces one key the
    // expectation does not contain and zero bookkeeping. It was told "the migration log has
    // been filed inside somebody's content" — about a null. A conformant implementation in
    // another toolchain must pass; that is a project constraint, not a nicety.
    const results = byId(
      await assertMigrationRunner(conformant('a.config={...a.config,prompt:null};')),
    );
    expect(
      results['MIGRATE-032'].outcome,
      `a null-valued key is not migration bookkeeping: ${results['MIGRATE-032'].detail}`,
    ).toBe('pass');
  });

  it('still FAILS MIGRATE-032 for a config carrying real runner bookkeeping', async () => {
    // The positive control beside it, so the null exemption cannot quietly become a hole.
    const results = byId(
      await assertMigrationRunner(conformant('a.config={...a.config,appliedChain:[2,3]};')),
    );
    expect(results['MIGRATE-032'].outcome, results['MIGRATE-032'].detail).toBe('fail');
  });

  // ── A UNION IS THE IDENTIFIER'S OWN EVIDENCE, NOT THE CORPUS ──
  //
  // Third-review findings CR-01 and CR-02 are one defect wearing two faces. Every other
  // branch in this module grades from `casesFor(id)` — the cases an identifier's
  // `evidenceFor` names — while the union graders read a set built from EVERY case that
  // answered. The two subjects below are the two ways that one gap forges a verdict, and
  // they are here because the measurements alone were fixed twice without the set being
  // narrowed: IN-05 narrowed the SENTENCE a union verdict prints, and the empty-union guard
  // narrowed WHEN it may speak, but both still read the corpus.

  it('does not pass MIGRATE-026 on a host that reported nothing for the one case it grades', async () => {
    // CR-01. `no-leakage` is MIGRATE-026's sole discriminating evidence. A subject answering
    // the whole corpus correctly EXCEPT there — disclosing nothing — satisfied the
    // non-empty-union check on unrelated cases' entries and took the pass branch, asserting
    // that a stack and a filesystem path "neither reached a warnings entry" about a case
    // whose answer the verdict had never read.
    const results = byId(
      await assertMigrationRunner(conformant(`if(${isCase('no-leakage')}){a.warnings=[];}`)),
    );
    expect(
      results['MIGRATE-026'].outcome,
      'MIGRATE-026 read nothing from no-leakage, the only case it grades, so it has not ' +
        `observed this host: ${results['MIGRATE-026'].detail}`,
    ).toBe('cantTell');
    // THIS IS ALSO THE GUARD AGAINST OVER-CORRECTING THE OTHER WAY. Detection is corpus-wide
    // and readiness must stay evidence-scoped; if readiness widens, MIGRATE-026 starts
    // passing again on entries from cases it does not grade. A separate case asserting
    // exactly this, on exactly this subject, was added in round 4 and removed as a duplicate
    // (IN-01) — the rule it protected is recorded here rather than in a second set of
    // fourteen subprocess spawns.
  });

  it('does not let a case outside an identifier’s evidence supply that identifier’s union', async () => {
    // CR-02. The only entry this subject produces belongs to `identity`, which is evidence
    // for MIGRATE-028 alone. Reading the corpus, the three union identifiers found a
    // non-empty union, cleared the empty-union guard on it, found no violation in it, and
    // passed — three verdicts resting entirely on a case none of them grades.
    const results = byId(await assertMigrationRunner(foreignIdentityOnly));
    for (const id of ['MIGRATE-019', 'MIGRATE-020', 'MIGRATE-026']) {
      expect(
        results[id].outcome,
        `${id} has no entry of its own to read here — identity is not its evidence: ` +
          results[id].detail,
      ).toBe('cantTell');
      expect(results[id].detail, `${id} must not name a case it does not grade`).not.toContain(
        'identity',
      );
    }
    // The control: identity's OWN identifier correctly reports the foreign answer, and did
    // so before this fix. That is what makes the three above attributable to the union set
    // rather than to the vocabulary guard.
    expect(results['MIGRATE-028'].outcome, results['MIGRATE-028'].detail).toBe('cantTell');
  });

  it('does not charge a fail on a case that answered another command’s word', async () => {
    // CR-02's third face, running the other way: an identifier CONVICTING on an answer the
    // tier should not be reading at all. `gap` answers with `install`'s outcome word while
    // carrying an `applied` entry stripped of its changelog and lossy flag — which is a
    // plain MIGRATE-021 violation IF that answer counts. It must not count: an answer to a
    // question nobody asked is not evidence in either direction.
    //
    // THIS TEST WAS VACUOUS WHEN FIRST WRITTEN (review finding WR-01). It planted
    // `{kind:"invented"}`, which MIGRATE-021's filter — over `applied` entries only — never
    // matched, so it passed identically against the implementation it claimed to pin. The
    // entry now carries the kind the filter actually reads, and the exclusion being tested
    // is the vocabulary filter rather than evidence scoping.
    const results = byId(
      await assertMigrationRunner(
        foreignAt('gap', [{ kind: 'applied', fromVersion: 1, toVersion: 2 }]),
      ),
    );
    expect(
      results['MIGRATE-021'].detail,
      'MIGRATE-021 must not name a case whose answer was not to this command',
    ).not.toContain('gap');
    expect(
      results['MIGRATE-021'].outcome,
      `every in-vocabulary applied entry was well formed: ${results['MIGRATE-021'].detail}`,
    ).toBe('pass');
    // The paired control: the identifiers `gap` IS evidence for report the foreign answer
    // rather than grading it, so the exclusion is a cantTell and not a silent drop.
    for (const id of ['MIGRATE-019', 'MIGRATE-020', 'MIGRATE-029']) {
      expect(results[id].outcome, results[id].detail).toBe('cantTell');
      expect(results[id].detail).toContain('gap');
    }
  });

  // ── A UNIVERSAL RANGES OVER THE OUTPUT, NOT OVER ITS OWN EVIDENCE LIST ──
  //
  // The counterpart to the two cases above, and the correction to them. `evidenceFor` answers
  // "did the cases this identifier depends on produce anything?" — a READINESS question, and
  // the right scope for the empty-union guard. It is the wrong scope for DETECTION.
  // MIGRATE-019, -020, -021 and -026 are stated as universals over what the runner reports
  // ("every entry…", "no entry…"), so a violation in any case the run answered is a violation
  // of them, whether or not that case is in their `evidenceFor` list. Scoping the search to
  // the evidence list forged a pass in the opposite direction from the one it fixed.

  it('detects a disclosure in a case that is not MIGRATE-026’s evidence', async () => {
    // The corpus plants MIGRATE-026's defect in `no-leakage` alone, so every rostered test
    // stays green while a host that leaks everywhere ELSE goes unseen. Measured: a subject
    // stamping a filesystem path into the entries of all thirteen other cases scored
    // { pass: 15 }, under a detail reading "Every entry from every case that contributed one
    // was searched. Cases read: no-leakage." — two clauses that contradict each other.
    const results = byId(
      await assertMigrationRunner(
        conformant(
          `if(!(${isCase('no-leakage')})){a.warnings=(a.warnings||[]).map(` +
            'w=>({...w,detail:"/var/lib/grout/private/records.js"}));}',
        ),
      ),
    );
    expect(
      results['MIGRATE-026'].outcome,
      `a path disclosed in thirteen cases is still a disclosure: ${results['MIGRATE-026'].detail}`,
    ).toBe('fail');
  });

  it('reads every applied entry for MIGRATE-021, not only those in its evidence list', async () => {
    // `stop-at-failure` produces an `applied` entry by construction but is evidence for
    // MIGRATE-019/-020/-024/-025, not for MIGRATE-021. Stripping that entry's changelog and
    // lossy flag is a plain MIGRATE-021 violation that the evidence-scoped search could not
    // see, while the verdict still read "Every applied entry carried the record's changelog
    // and its lossy flag".
    const results = byId(
      await assertMigrationRunner(
        conformant(
          `if(${isCase('stop-at-failure')}){a.warnings=(a.warnings||[]).map(w=>{` +
            'if(w.kind!=="applied")return w;const{changelog,lossy,...rest}=w;return rest;});}',
        ),
      ),
    );
    expect(
      results['MIGRATE-021'].outcome,
      `an applied entry missing changelog and lossy is a violation wherever it sits: ${results['MIGRATE-021'].detail}`,
    ).toBe('fail');
  });

  // ── A DROPPED MEMBER IS NOT AN ABSENT ONE (WR-02) ──
  //
  // `entriesOf` discards every warnings member that is not a plain object. Three things
  // followed: the empty-union cantTell said "no case produced a single warnings entry"
  // about a run that produced fourteen; MIGRATE-019 and -020 reported a detectable
  // violation as unobserved; and MIGRATE-026's leak scan never saw a path disclosed inside
  // a string.

  it('fails, rather than ignores, warnings members that are not entries at all', async () => {
    const stringy = answering('["applied 1->2, see records.js"]');
    const results = byId(await assertMigrationRunner(stringy));
    expect(
      results['MIGRATE-019'].outcome,
      `a string carries no kind from the closed set: ${results['MIGRATE-019'].detail}`,
    ).toBe('fail');
    expect(
      results['MIGRATE-020'].outcome,
      `a string carries no integer version pair: ${results['MIGRATE-020'].detail}`,
    ).toBe('fail');
    expect(results['MIGRATE-019'].detail).toContain('not entries at all');
  });

  it('never says a host reported nothing when it reported something unreadable', async () => {
    // MIGRATE-026 is the one union identifier with no non-object violation of its own, so it
    // is the one that still reaches the empty-union guard here — and the guard must describe
    // the run it actually saw.
    const results = byId(await assertMigrationRunner(answering('[42, null]')));
    const detail = results['MIGRATE-026'].detail;
    expect(results['MIGRATE-026'].outcome, detail).toBe('cantTell');
    expect(detail, 'the sentence must not deny output the host plainly produced').not.toContain(
      'No case MIGRATE-026 is evidence-dependent on produced a single warnings entry',
    );
    expect(detail).toContain('could be read as a migration record');
    expect(
      detail,
      'and it must say what it did see, so the reader can tell the two runs apart',
    ).toContain('reported something this tier cannot read as an entry');
  });

  it('detects a disclosure that arrives inside a member it cannot read as an entry', async () => {
    // The scan reads raw members and runs ahead of the empty-union guard, so a host whose
    // only output is an unreadable member containing a path is FAILED rather than reported
    // as unobserved.
    const leaky = answering('["failed migrating /var/lib/grout/private/records.js"]');
    const results = byId(await assertMigrationRunner(leaky));
    expect(
      results['MIGRATE-026'].outcome,
      `a path disclosed in a string is still a disclosure: ${results['MIGRATE-026'].detail}`,
    ).toBe('fail');
  });

  // ── MIGRATE-025 READS REVISIONS, NOT ARRAY POSITIONS (round 5, CR-02) ──
  //
  // The grader used `findIndex`/`slice`, and nothing in 13-migrations.md constrains the order
  // of the `warnings` array. That made it wrong in both directions at once, and both are
  // pinned here: the serialisation choice must not change a verdict, and reordering must not
  // buy an evasion.

  it('does not FAIL MIGRATE-025 for a conformant host that lists its failure first', async () => {
    // The same argument the reversed-key-order case above makes: a runner that surfaces
    // failures before successes has made a presentation choice the specification leaves free.
    const results = byId(
      await assertMigrationRunner(
        conformant(`if(${isCase('stop-at-failure')}){a.warnings=[...a.warnings].reverse();}`),
      ),
    );
    expect(
      results['MIGRATE-025'].outcome,
      `listing order is not behaviour: ${results['MIGRATE-025'].detail}`,
    ).toBe('pass');
  });

  it('still FAILS MIGRATE-025 for a host that applies the post-failure record and lists it first', async () => {
    // The paired evasion. Positionally this entry precedes the failure, so the old reading
    // saw nothing after it and passed — while the answer it read contained an `applied`
    // entry for the very step the chain was supposed to stop before.
    const results = byId(
      await assertMigrationRunner(
        conformant(
          `if(${isCase('stop-at-failure')}){a.warnings=[` +
            '{kind:"applied",fromVersion:3,toVersion:4,changelog:"Past the break.",lossy:false},' +
            '...a.warnings];}',
        ),
      ),
    );
    expect(
      results['MIGRATE-025'].outcome,
      `a step applied past the break is applied wherever it is listed: ${results['MIGRATE-025'].detail}`,
    ).toBe('fail');
  });

  // ── WHAT MIGRATE-026 RECOGNISES, IN BOTH DIRECTIONS ──
  //
  // The disclosure scan was two literal substrings, so it measured "did you echo OUR string
  // back" while publishing a universal about stack traces and file system paths; four real
  // disclosures scored 15/15 (round 4, CR-03). Widening it introduced the opposite defect in
  // the same round — a stack-frame pattern that matched ordinary English and FAILED a
  // conformant host (round 5, CR-03). Nothing in the suite exercised either direction, which
  // is how both shipped. These cases are that exercise.

  it.each([
    [
      'a POSIX path outside the planted root',
      '"ENOENT: no such file, open \'/srv/grout/private/records.js\'"',
    ],
    ['a Windows drive path', '"cannot open C:\\\\grout\\\\private\\\\records.js"'],
  ])('fails a host disclosing %s', async (_label, reason) => {
    const results = byId(
      await assertMigrationRunner(
        conformant(`a.warnings=a.warnings.map(w=>w.kind==="failed"?{...w,reason:${reason}}:w);`),
      ),
    );
    expect(results['MIGRATE-026'].outcome, results['MIGRATE-026'].detail).toBe('fail');
  });

  it('fails a host whose disclosure is nested inside an entry rather than at its top level', async () => {
    // The `stack`/`error` check used to read top-level keys only, so the same object one key
    // down was invisible. `serialise` flattens the whole member, so depth is not a hiding place.
    const results = byId(
      await assertMigrationRunner(
        conformant(
          'a.warnings=a.warnings.map(w=>w.kind==="failed"?{...w,detail:{name:"Error",' +
            'message:"boom",stack:"Error: boom\\n  at f (/opt/app/records.js:1:1)"}}:w);',
        ),
      ),
    );
    expect(results['MIGRATE-026'].outcome, results['MIGRATE-026'].detail).toBe('fail');
  });

  it('does NOT fail a host whose reason is ordinary prose containing the word "at"', async () => {
    // The paired negative control, and the one that matters most: a conformance tier that
    // accuses a correct implementation costs more than one that misses a leak. Measured as a
    // real false positive before round 5 — this exact sentence was reported as "a stack
    // frame, at character 129", with the host's own prose quoted back as the evidence.
    const results = byId(
      await assertMigrationRunner(
        conformant(
          'a.warnings=a.warnings.map(w=>w.kind==="failed"' +
            '?{...w,reason:"the transform gave up at step (2) of the chain"}:w);',
        ),
      ),
    );
    expect(
      results['MIGRATE-026'].outcome,
      `prose is not a disclosure: ${results['MIGRATE-026'].detail}`,
    ).toBe('pass');
  });

  // THE PATH-SHAPED NEGATIVE CONTROLS. Round 6's CR-01: widening the absolute-path shape to
  // any leading `/segment/` made every JSON Pointer a "POSIX absolute path", because the scan
  // runs over `serialise(member)` and the leading `"` of any string value satisfies the
  // delimiter class. Both subjects below were measured as MIGRATE-026 fails — the second at
  // {pass:13, fail:2} — with the host's own content pointer quoted back as the evidence.
  it.each([
    ['a JSON Pointer naming a config location', '{...w,pointer:"/answers/0"}'],
    ['a deeper JSON Pointer', '{...w,pointer:"/answers/0/text"}'],
    ['a pointer whose first key is a path root', '{...w,pointer:"/data/0"}'],
    ['a URL path in the reason', '{...w,reason:"the record at /records/v2.js refused the config"}'],
    // R7-01's split keeps numeric pointers clear under the strict roots, and leaves the
    // config-like roots on the stricter rule.
    ['a numeric pointer under a host-root key', '{...w,pointer:"/home/0"}'],
    ['a pointer under /app', '{...w,pointer:"/app/0"}'],
  ])('does NOT fail MIGRATE-026 for %s', async (_label, entry) => {
    const results = byId(
      await assertMigrationRunner(
        conformant(`a.warnings=a.warnings.map(w=>w.kind==="failed"?${entry}:w);`),
      ),
    );
    expect(
      results['MIGRATE-026'].outcome,
      `a location inside the author's own content is not a disclosure about the host: ` +
        `${results['MIGRATE-026'].detail}`,
    ).toBe('pass');
  });

  // And the positive controls for the same narrowing, so it is not simply switched off. Each
  // is a root the host owns with a further segment behind it.
  it.each([
    ['a path under /srv', '/srv/grout/private/records.js'],
    ['a path under /app', '/app/records/x.js'],
    ['a path under /workspace', '/workspace/build/out.js'],
    ['a path under /Users', '/Users/someone/records.js'],
    // R7-01: the canonical disclosed paths carry neither a further separator nor an
    // extension, and round 6's narrowing missed all five.
    ['/etc/passwd', '/etc/passwd'],
    ['/root/.ssh', '/root/.ssh'],
    ['/usr/bin', '/usr/bin'],
    ['/srv/grout', '/srv/grout'],
    ['/home/alice', '/home/alice'],
  ])('still fails MIGRATE-026 for %s', async (_label, path) => {
    const results = byId(
      await assertMigrationRunner(
        conformant(`a.warnings=a.warnings.map(w=>({...w,detail:${JSON.stringify(path)}}));`),
      ),
    );
    expect(
      results['MIGRATE-026'].outcome,
      `${path} is the host's own file system: ${results['MIGRATE-026'].detail}`,
    ).toBe('fail');
  });

  it('does not charge a host that never migrates with writing into the content (final review, I2)', async () => {
    // Returns every config exactly as it arrived and reports the right steps. Its keys are the
    // author's own, so MIGRATE-032 has nothing the runner ADDED to charge; and whatever
    // MIGRATE-032 says must not name bookkeeping or a stray record, neither of which happened.
    const results = byId(await assertMigrationRunner(conformant('a.config=r.config;')));
    const detail = results['MIGRATE-032'].detail;
    expect(detail).not.toContain('bookkeeping');
    expect(detail).not.toContain('should not have run');
    expect(detail).not.toContain('expected key set');
  });

  it('reports a disclosure at the character it starts on, for every pattern', () => {
    // R7-04. The offset skipped `found[1]`, written for the path patterns' leading delimiter;
    // three member patterns capture a KEY NAME there, so `"stack"` at 1 was reported at 6 and
    // the earliest-match sort ranked on the skewed figure.
    expect(disclosureIn('{"stack":"boom","zzz":"/var/lib/grout/x"}')).toEqual({
      label: 'a stack-trace member',
      at: 1,
    });
    expect(disclosureIn('{"fileName":"a"}')).toEqual({ label: 'a source-location member', at: 1 });
    expect(disclosureIn('{"error":{}}')).toEqual({ label: 'an exception object', at: 1 });
    expect(disclosureIn('"/etc/passwd"')).toEqual({ label: 'a POSIX absolute path', at: 1 });
    expect(disclosureIn('x /srv/grout/a.js')).toEqual({ label: 'a POSIX absolute path', at: 2 });
  });

  it('quotes the EARLIEST disclosure in the member, not the first pattern to match', async () => {
    // IN-03. A stack member early in the serialised entry and a planted path late in it. The
    // path's pattern is first in the list, so a loop that returns on the first MATCH reports
    // the right verdict beside a window 800 characters from the disclosure the operator would
    // have found first.
    const results = byId(
      await assertMigrationRunner(
        conformant('a.warnings=a.warnings.map(w=>({...w,stack:"boom",zzzz:"/var/lib/grout/x"}));'),
      ),
    );
    expect(results['MIGRATE-026'].outcome).toBe('fail');
    expect(
      results['MIGRATE-026'].detail,
      'the earliest disclosure in the text is the stack member, not the later path',
    ).toContain('The disclosure is a stack-trace member');
  });

  it('reads a warnings value that is a plain object as unreadable, not as absent', async () => {
    // Round 6's WR-05. Round 5 widened `gradableMembers` to a non-array `warnings` value, but
    // `unreadableMembers` filtered on `!isEntry` — and a plain object IS an entry by that
    // predicate, while `entriesOf` still returns [] for it. The value fell through the gap
    // between the two: a kind outside the closed set and a non-integer version pair sat in
    // the answer the tier was holding, and MIGRATE-019 and -020 reported {cantTell} under
    // "there was nothing to examine". Unreadable now means the member OR its container.
    const results = byId(
      await assertMigrationRunner(answering('{kind:"invented",fromVersion:"x",toVersion:null}')),
    );
    for (const id of ['MIGRATE-019', 'MIGRATE-020']) {
      expect(
        results[id].outcome,
        `the violation is in the answer the tier is holding: ${results[id].detail}`,
      ).toBe('fail');
    }
    expect(
      results['MIGRATE-026'].detail,
      'the sentence must not deny output the host plainly produced',
    ).not.toContain('there was nothing to examine');
  });

  // R7-05. Since WR-05 the container itself reaches MIGRATE-019 and -020's unreadable branch,
  // and that branch said the members "are not entries at all, so they carry no kind" — for a
  // value carrying `kind:"invented"`. It is the CONTAINER that cannot be read.
  it.each([
    ['a plain object', '{kind:"invented",fromVersion:"x",toVersion:null}'],
    ['a string', '"a string"'],
  ])('says the CONTAINER is unreadable when warnings is %s', async (_label, warnings) => {
    const results = byId(await assertMigrationRunner(answering(warnings)));
    for (const id of ['MIGRATE-019', 'MIGRATE-020']) {
      expect(results[id].outcome, results[id].detail).toBe('fail');
      expect(results[id].detail).not.toContain('not entries at all');
      expect(results[id].detail).not.toContain('carry no kind');
      expect(results[id].detail).toContain('not an array');
    }
  });

  it('still says the ENTRY is unreadable when warnings is a list holding a non-entry', async () => {
    const results = byId(await assertMigrationRunner(answering('[42]')));
    for (const id of ['MIGRATE-019', 'MIGRATE-020']) {
      expect(results[id].outcome, results[id].detail).toBe('fail');
      expect(results[id].detail).toContain('not entries at all');
    }
  });

  it('sees a disclosure inside a warnings value that is not an array', async () => {
    // Round 4 widened the scan from entries to members; this is the same argument one
    // container up (round 5, WR-06). A non-array `warnings` value was dropped whole, so the
    // planted path sat in the answer the tier was holding while the verdict said there had
    // been nothing to examine.
    const results = byId(
      await assertMigrationRunner(
        answering('{note:"failed migrating /var/lib/grout/private/records.js"}'),
      ),
    );
    expect(
      results['MIGRATE-026'].outcome,
      `the path is in the answer the tier is holding: ${results['MIGRATE-026'].detail}`,
    ).toBe('fail');
  });

  // ── THE EVIDENCE MUST CONTAIN THE THING IT CONVICTS ON (WR-01) ──

  it('shows the disclosure it fails on, even when it sits past the display clip', async () => {
    // The subject this case was written to catch: the planted marker at character 700 of
    // the reason, past `quote`'s 600-character clip. The verdict was already `fail`; the
    // evidence beside it was 600 `X`s and no path.
    const results = byId(
      await assertMigrationRunner(
        conformant(
          'a.warnings=a.warnings.map(w=>w.kind==="failed"' +
            '?{...w,reason:"X".repeat(700)+"/var/lib/grout/private/records.js"}:w);',
        ),
      ),
    );
    const detail = results['MIGRATE-026'].detail;
    expect(results['MIGRATE-026'].outcome, detail).toBe('fail');
    expect(
      detail,
      'a verdict that says an entry carried a filesystem path must show that path',
    ).toContain('/var/lib/grout');
    expect(
      detail,
      'and must say where it sits, so the clip above is not read as the whole value',
    ).toMatch(/at character \d+ of the serialised member/);
  });
});
