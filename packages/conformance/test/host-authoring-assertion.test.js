// Thirteen identifiers over one command with three asks, and the branches a fixture cannot
// reach on demand. See the header of src/host-tier/authoring.js.
//
// THE INLINE ADAPTERS HERE ARE THE RIGHT TOOL FOR EXACTLY ONE JOB, and the rule they are an
// exception to is stated in test/host-wrong-adapters.test.js: an inline `node -e` rig shares
// no code with the path a real host's answer takes, so it cannot demonstrate that the
// transport, the corpus and the assertion agree. The observed `fail`s that carry this plan's
// claim come from a SUBPROCESS under fixtures/wrong-host/. What this file tests is the
// assertion's own BRANCHING — identifier order, the null branch, the per-case fault policy —
// which is what a fixture cannot exercise: a subprocess that faults on exactly one case,
// deterministically, is a mock by any other name.
import { describe, expect, it } from 'vitest';
import { AUTHORING_REQUIREMENTS, assertAuthoringPath } from '../src/host-tier/authoring.js';
import { AUTHORING_CASES } from '../src/host-tier/cases.js';

const script = (body) => ({
  command: [process.execPath, '-e', body],
  cwd: null,
  timeoutMs: 15_000,
});

/**
 * A host that answers every case the way the corpus says a conformant one must.
 *
 * It reads the corpus's OWN `expect` by matching the request it was sent, which is a
 * legitimate shortcut for a branching test and an illegitimate one for a negative control —
 * it cannot demonstrate that the corpus and a real authoring path agree, because it IS the
 * corpus. `apps/studio-harness/bin/cli.js` is the subject that can, and
 * `host-wrong-adapters.test.js` drives it.
 */
const CORPUS = JSON.stringify(
  AUTHORING_CASES.map((entry) => ({
    request: entry.request,
    ask: entry.ask,
    expect: entry.expect,
    name: entry.name,
  })),
);

/** The answer a conformant host gives for one case, built from the case's own `expect`. */
const ANSWER_BODY = `
  const answerFor = (found) => {
    const e = found.expect;
    if (found.ask === 'open') {
      return {
        outcome: 'opened',
        config: e.config,
        warnings: e.appliedPairs.map((pair) => {
          const [from, to] = pair.split('\\u2192').map(Number);
          return {
            kind: 'applied',
            fromVersion: from,
            toVersion: to,
            changelog: 'a step ran',
            lossy: e.lossyByPair ? e.lossyByPair[pair] : false,
          };
        }),
        declaredVersion: e.revisions.fromTheEntry,
        targetVersion: e.revisions.fromTheSchema,
        needsAttention: e.needsAttentionPointers.map((pointer) => ({ pointer })),
      };
    }
    if (found.ask === 'needsAttention') {
      return { outcome: 'needsAttention', fields: e.pointers.map((pointer) => ({ pointer })) };
    }
    if (e.outcome === 'refused') {
      return {
        outcome: 'refused',
        envelope: null,
        needsAttention: e.pointers.map((pointer) => ({ pointer })),
      };
    }
    const envelope = JSON.parse(JSON.stringify(found.request.envelope));
    envelope.widgets = envelope.widgets.map((entry) =>
      entry.widgetId === found.request.widgetId
        ? { ...entry, config: e.config, configVersion: e.configVersion }
        : entry,
    );
    return { outcome: 'published', envelope };
  };
`;

const driver = (extra) =>
  script(
    `const corpus=${JSON.stringify(CORPUS)};${ANSWER_BODY}let s="";` +
      'process.stdin.on("data",c=>s+=c).on("end",()=>{' +
      'const sent=JSON.parse(s);' +
      'const found=JSON.parse(corpus).find(e=>JSON.stringify(e.request)===JSON.stringify(sent));' +
      `${extra}` +
      'process.stdout.write(JSON.stringify(answerFor(found)))})',
  );

/** Answers every case correctly. */
const conformant = driver('');

/** Answers every case correctly EXCEPT one, which it kills the process on. */
const faultingOn = (caseName) =>
  driver(
    `if(found.name===${JSON.stringify(caseName)}){` +
      'process.stderr.write("the authoring path fell over");process.exit(3)}',
  );

/** A host that answers one shape whatever it is asked. */
const always = (response) =>
  script(
    'process.stdin.resume();process.stdin.on("end",()=>process.stdout.write(' +
      `${JSON.stringify(JSON.stringify(response))}))`,
  );

const byId = (results) => Object.fromEntries(results.map((r) => [r.requirementId, r]));
const idsFor = (caseName) =>
  [].concat(AUTHORING_CASES.find((c) => c.name === caseName).evidenceFor);

describe('assertAuthoringPath', () => {
  it('returns exactly the thirteen identifiers in order', async () => {
    const results = await assertAuthoringPath(null);
    expect(results.map((r) => r.requirementId)).toEqual([...AUTHORING_REQUIREMENTS]);
    expect(results).toHaveLength(13);
  });

  it('lists its identifiers in ascending order, so a gap is visible rather than hidden', () => {
    expect([...AUTHORING_REQUIREMENTS]).toEqual([...AUTHORING_REQUIREMENTS].sort());
  });

  it('reports cantTell for ALL thirteen when the host declares no authoring command', async () => {
    const results = await assertAuthoringPath(null);
    for (const result of results) expect(result.outcome).toBe('cantTell');
    expect(results).toHaveLength(13);
  });

  it('says in the null branch that MIGRATE-013 and -014 are authoring-path obligations', async () => {
    // The sentence matters: a reader who sees twelve cantTells has to be able to tell "the
    // host has no authoring path" from "the tier could not decide", and the second reading
    // is the one that turns an ungraded host into a passing one in somebody's summary.
    const results = byId(await assertAuthoringPath(null));
    expect(results['MIGRATE-013'].detail).toContain('AUTHORING');
    expect(results['MIGRATE-013'].detail).toContain('NOT A PASS');
  });

  it('passes all thirteen against a host that answers the corpus correctly', async () => {
    const results = byId(await assertAuthoringPath(conformant));
    for (const id of AUTHORING_REQUIREMENTS) {
      expect(results[id].outcome, `${id}: ${results[id].detail}`).toBe('pass');
    }
  });

  // ── THE DEGENERATE DIRECTIONS ──

  it('fails the open family against a host that gates opening on a hole', async () => {
    // The MIGRATE-045 failure, in the shape a real product ships it: the host answers the
    // open request with the publish answer.
    const results = byId(
      await assertAuthoringPath(
        always({ outcome: 'refused', envelope: null, needsAttention: [{ pointer: '/audience' }] }),
      ),
    );
    expect(results['MIGRATE-045'].outcome).toBe('fail');
    expect(results['MIGRATE-045'].detail).toContain('Opening is how the hole gets filled');
  });

  it('fails MIGRATE-013 and -014 against a host that echoes one number twice', async () => {
    const results = byId(
      await assertAuthoringPath(
        always({
          outcome: 'opened',
          config: {},
          warnings: [],
          declaredVersion: 1,
          targetVersion: 1,
          needsAttention: [],
        }),
      ),
    );
    expect(results['MIGRATE-013'].outcome).toBe('fail');
    expect(results['MIGRATE-014'].outcome).toBe('fail');
  });

  it('fails MIGRATE-013 on a STRING revision, and says so in the detail', async () => {
    // The whole point of comparing as received. A host that resolved the right number and
    // then stringified it has not read the entry's value; it has read it and done something
    // to it, and a `Number()` in the assertion would have repaired the defect silently.
    const results = byId(
      await assertAuthoringPath(
        always({
          outcome: 'opened',
          config: {},
          warnings: [],
          declaredVersion: '3',
          targetVersion: '5',
          needsAttention: [],
        }),
      ),
    );
    expect(results['MIGRATE-013'].outcome).toBe('fail');
    expect(results['MIGRATE-013'].detail).toContain('type string');
    expect(results['MIGRATE-014'].outcome).toBe('fail');
  });

  it('fails MIGRATE-044 against a host that publishes whatever it is handed', async () => {
    const results = byId(
      await assertAuthoringPath(always({ outcome: 'published', envelope: { widgets: [] } })),
    );
    expect(results['MIGRATE-044'].outcome).toBe('fail');
    expect(results['MIGRATE-044'].detail).toContain('rather than "refused"');
  });

  it('fails MIGRATE-044 against a host that refuses EVERYTHING, including a clean publish', async () => {
    // The positive control doing its job. Without `publishes-when-clean` this host would
    // have collected a pass for refusing the planted case.
    const results = byId(
      await assertAuthoringPath(always({ outcome: 'refused', envelope: null, needsAttention: [] })),
    );
    expect(results['MIGRATE-044'].outcome).toBe('fail');
    expect(results['MIGRATE-044'].detail).toContain('not gating, it is broken');
  });

  it('fails the needs-attention family against a host that reports nothing', async () => {
    const results = byId(
      await assertAuthoringPath(always({ outcome: 'needsAttention', fields: [] })),
    );
    expect(results['MIGRATE-038'].outcome).toBe('fail');
    expect(results['MIGRATE-040'].outcome).toBe('fail');
    expect(results['MIGRATE-041'].outcome).toBe('fail');
    expect(results['MIGRATE-043'].outcome).toBe('fail');
    // -042 is about NOT reporting falsy-valued keys. A host that reports nothing reports no
    // falsy key either, so it passes here and fails -041 and -043 instead. That is the split
    // working: the two identifiers ask different questions and a host can fail one alone.
    expect(results['MIGRATE-042'].outcome).toBe('pass');
  });

  it('fails MIGRATE-046 against a host that migrates and reports no chain', async () => {
    const results = byId(
      await assertAuthoringPath(
        always({
          outcome: 'opened',
          config: {},
          warnings: [],
          declaredVersion: 1,
          targetVersion: 3,
          needsAttention: [],
        }),
      ),
    );
    expect(results['MIGRATE-046'].outcome).toBe('fail');
    expect(results['MIGRATE-046'].detail).toContain('owed the account of what changed');
  });

  it('records MIGRATE-046 as availability rather than legibility, in the passing verdict', async () => {
    // Criterion 3: a `pass` that quietly means something weaker than the requirement is the
    // defect this is written to prevent. The weakening travels WITH the verdict, so an
    // operator reading a results file meets it without opening the source.
    const results = byId(await assertAuthoringPath(conformant));
    expect(results['MIGRATE-046'].outcome).toBe('pass');
    expect(results['MIGRATE-046'].detail).toContain('AVAILABILITY OF THE FACT ONLY');
    expect(results['MIGRATE-046'].detail).toContain('authoring.js');
  });

  // ── THE PER-CASE FAULT POLICY, WHICH IS OTHERWISE A CLAIM ──

  it('blanks ONLY the identifiers a faulting case is evidence for', async () => {
    const results = byId(await assertAuthoringPath(faultingOn('group-item')));
    for (const id of idsFor('group-item')) {
      expect(results[id].outcome, id).toBe('cantTell');
      expect(results[id].detail).toContain('group-item');
    }
    // MIGRATE-042 is evidence-dependent on `group-item` too, so it blanks with -043. Every
    // identifier that is not is untouched.
    const blanked = new Set(idsFor('group-item'));
    for (const id of AUTHORING_REQUIREMENTS.filter((entry) => !blanked.has(entry))) {
      expect(results[id].outcome, `${id}: ${results[id].detail}`).toBe('pass');
    }
  });

  it('blanks all three of a shared case’s identifiers, and nothing else', async () => {
    const results = byId(await assertAuthoringPath(faultingOn('two-revisions')));
    for (const id of ['MIGRATE-013', 'MIGRATE-014', 'MIGRATE-033']) {
      expect(results[id].outcome, id).toBe('cantTell');
    }
    const others = AUTHORING_REQUIREMENTS.filter(
      (id) => !['MIGRATE-013', 'MIGRATE-014', 'MIGRATE-033'].includes(id),
    );
    for (const id of others) {
      expect(results[id].outcome, `${id}: ${results[id].detail}`).toBe('pass');
    }
  });

  it('blanks MIGRATE-044 when either of its two cases faults, and FORM-055 when the shared control does', async () => {
    // The gate and its positive control are one verdict, so a fault in either has to blank
    // it — a run that lost the control and kept the refusal would report a pass that means
    // "this host refuses things". `publishes-when-clean` is the positive control for FORM-055
    // as well, for the same reason, so losing it blanks both and nothing else.
    const blankedBy = {
      'refuses-with-a-hole': ['MIGRATE-044'],
      'publishes-when-clean': ['FORM-055', 'MIGRATE-044'],
      'refuses-invalid-settings': ['FORM-055'],
    };
    for (const [name, blanked] of Object.entries(blankedBy)) {
      const results = byId(await assertAuthoringPath(faultingOn(name)));
      for (const id of blanked) {
        expect(results[id].outcome, `${name} / ${id}`).toBe('cantTell');
        expect(results[id].detail).toContain(name);
      }
      for (const id of AUTHORING_REQUIREMENTS.filter((entry) => !blanked.includes(entry))) {
        expect(results[id].outcome, `${name} / ${id}: ${results[id].detail}`).toBe('pass');
      }
    }
  });

  it('fails FORM-055 against a host that publishes settings its form schema refuses', async () => {
    // The host that gates only on holes: every field is present, one breaks the schema, and
    // it publishes. MIGRATE-044 stays green, because there is no hole to gate on.
    const results = byId(
      await assertAuthoringPath(
        driver(
          'if(found.name==="refuses-invalid-settings"){' +
            'const env=JSON.parse(JSON.stringify(found.request.envelope));' +
            'env.widgets=env.widgets.map(w=>({...w,config:found.request.config,configVersion:2}));' +
            'process.stdout.write(JSON.stringify({outcome:"published",envelope:env}));return}',
        ),
      ),
    );
    expect(results['FORM-055'].outcome).toBe('fail');
    expect(results['FORM-055'].detail).toContain('rather than "refused"');
    expect(results['MIGRATE-044'].outcome).toBe('pass');
  });

  it('fails FORM-055 against a host that refuses EVERYTHING, including a clean publish', async () => {
    const results = byId(
      await assertAuthoringPath(always({ outcome: 'refused', envelope: null, needsAttention: [] })),
    );
    expect(results['FORM-055'].outcome).toBe('fail');
    expect(results['FORM-055'].detail).toContain('not checking, it is broken');
  });

  it('fails FORM-055 against a host that refuses invalid settings but still writes them', async () => {
    const results = byId(
      await assertAuthoringPath(
        driver(
          'if(found.name==="refuses-invalid-settings"){' +
            'process.stdout.write(JSON.stringify({outcome:"refused",envelope:found.request.envelope,needsAttention:[]}));return}',
        ),
      ),
    );
    expect(results['FORM-055'].outcome).toBe('fail');
    expect(results['FORM-055'].detail).toContain('STILL RETURNED AN ENVELOPE');
  });

  // ── THE SORTED-KEY SUBJECT, WHICH IS GO'S BEHAVIOUR AND USED TO BE FAILED FOR IT ──
  //
  // This subject is the conformant one and NOTHING ELSE, re-serialised with every object's
  // keys SORTED. `encoding/json` sorts map keys, so this is what a conformant Go host
  // returns, and the review reproduced it at `passes: 10 / 12` — failing MIGRATE-033 and
  // MIGRATE-044 — because both config verdicts were `quote(got) !== quote(want)`.
  //
  // JSON object key order is not semantically significant. Every verdict here must equal the
  // conformant subject's. It is a TEST subject rather than a fixtures/wrong-host/ member for
  // the reason stated in the migrate file: a correct answer does not belong in a defect
  // roster.
  const reordering = (dir) =>
    script(
      `const corpus=${JSON.stringify(CORPUS)};${ANSWER_BODY}` +
        'const R=v=>Array.isArray(v)?v.map(R):(v!==null&&typeof v==="object"?' +
        `Object.fromEntries(Object.keys(v).${dir}().map(k=>[k,R(v[k])])):v);let s="";` +
        'process.stdin.on("data",c=>s+=c).on("end",()=>{' +
        'const sent=JSON.parse(s);' +
        'const found=JSON.parse(corpus).find(e=>JSON.stringify(e.request)===JSON.stringify(sent));' +
        'process.stdout.write(JSON.stringify(R(answerFor(found))))})',
    );

  it('passes all thirteen for a subject that answers correctly with sorted key order', async () => {
    const results = await assertAuthoringPath(reordering('sort'));
    const failed = results
      .filter((r) => r.outcome === 'fail')
      .map((r) => `${r.requirementId}: ${r.detail}`);
    expect(
      failed,
      "a correct answer with sorted object key order — Go's encoding/json behaviour — must " +
        'receive no fail verdict; the review measured MIGRATE-033 and MIGRATE-044 failing ' +
        'here at 10 / 12',
    ).toEqual([]);
    const byRequirement = byId(results);
    for (const id of ['MIGRATE-033', 'MIGRATE-044']) {
      expect(byRequirement[id].outcome, `${id}: ${byRequirement[id].detail}`).toBe('pass');
    }
  });

  // The paired positive control: the loosening must not be satisfiable by a comparison that
  // stopped comparing.
  it('still FAILS a subject whose config values are genuinely wrong', async () => {
    const results = byId(
      await assertAuthoringPath(
        driver(
          'if(found.expect&&found.expect.config)found.expect.config=' +
            'Object.fromEntries(Object.keys(found.expect.config).map(k=>[k,"WRONG"]));',
        ),
      ),
    );
    expect(results['MIGRATE-033'].outcome, results['MIGRATE-033'].detail).toBe('fail');
    expect(results['MIGRATE-044'].outcome, results['MIGRATE-044'].detail).toBe('fail');
  });

  // ── THE PER-COMMAND VOCABULARY, WHICH NOTHING HERE CHECKED ──
  //
  // Review finding CR-03. `callAdapter` accepts any of the eleven shared `OUTCOMES` and
  // nothing in this file checked WHICH COMMAND the answer belonged to, so a host whose
  // dispatch is wired to the wrong handler was graded as an authoring path anyway.
  // `install.js`, `envelope.js` and `render.js` each closed this earlier; this file
  // and `migrate.js` were left out, and they hold twenty-seven identifiers between them.
  it('reports cantTell for all thirteen when the host answers outside the authoring vocabulary', async () => {
    const results = await assertAuthoringPath(always({ outcome: 'installed' }));
    const tally = results.reduce(
      (acc, r) => ({ ...acc, [r.outcome]: (acc[r.outcome] ?? 0) + 1 }),
      {},
    );
    expect(
      tally,
      'review finding CR-03 measured this exact subject — a subprocess answering ' +
        '{"outcome":"installed"}, the `install` command\'s word, to every authoring ' +
        'request — at { fail: 12 }. Twelve requirement defects charged to an authoring ' +
        'path the tier never observed, for one dispatch bug',
    ).toEqual({ cantTell: 13 });

    // The detail has to send the implementer to their dispatch, which means naming the word
    // they sent and the case that produced it.
    const answeredCase = AUTHORING_CASES.find((entry) =>
      [].concat(entry.evidenceFor).includes(results[0].requirementId),
    ).name;
    expect(results[0].detail).toContain('installed');
    expect(results[0].detail).toContain(answeredCase);
  });

  // THE IN-VOCABULARY CONTROL, on host-render-assertion.test.js's shipped model and with
  // both of its halves. The second half is the one that matters most here: this file's
  // graders already make PER-ASK outcome checks, and a vocabulary guard that absorbed them
  // would turn every wrong-word-for-the-ask finding into a cantTell.
  it('keeps grading a host that answers IN vocabulary, in both directions', async () => {
    const graded = byId(await assertAuthoringPath(conformant));
    for (const id of AUTHORING_REQUIREMENTS) {
      expect(graded[id].outcome, `${id}: ${graded[id].detail}`).toBe('pass');
    }

    // `published` is in this command's vocabulary and is the WRONG ANSWER FOR THIS ASK: the
    // publish-gate case carries a hole and must be refused. That is a fail, not a fault.
    const publishing = byId(
      await assertAuthoringPath(
        driver("if(found.name==='refuses-with-a-hole')found.expect.outcome='published';"),
      ),
    );
    expect(publishing['MIGRATE-044'].outcome, publishing['MIGRATE-044'].detail).toBe('fail');
  });
});

describe('the authoring corpus', () => {
  it('hands the host no revision it is being graded on resolving', () => {
    // The prohibition, asserted over the REQUEST rather than over the whole case. A case may
    // not carry `declaredVersion` on the way OUT and must be able to say what the right
    // answer is on the way BACK — see the note at AUTHORING_CASES.
    for (const entry of AUTHORING_CASES) {
      const request = JSON.stringify(entry.request);
      expect(request, `${entry.name} pre-resolves a revision`).not.toMatch(
        /"(declaredVersion|targetVersion)"\s*:/,
      );
    }
  });

  it('gives every one of the thirteen identifiers a case that is evidence for it', () => {
    const named = new Set(AUTHORING_CASES.flatMap((entry) => [].concat(entry.evidenceFor)));
    expect(AUTHORING_REQUIREMENTS.filter((id) => !named.has(id))).toEqual([]);
  });

  it('names no identifier the assertion does not emit', () => {
    const emitted = new Set(AUTHORING_REQUIREMENTS);
    const stray = [...new Set(AUTHORING_CASES.flatMap((entry) => [].concat(entry.evidenceFor)))]
      .filter((id) => !emitted.has(id))
      .sort();
    expect(stray, 'a case claims evidence for an identifier no branch returns').toEqual([]);
  });

  it('carries a positive control on the publish gate and on the needs-attention set', () => {
    // Two directions, asserted rather than remembered. `publishes-when-clean` must SUCCEED
    // and `absence-by-key` must report an empty-ish set that is not empty, so a host that
    // refuses everything and a host that reports nothing are both caught.
    expect(AUTHORING_CASES.find((c) => c.name === 'publishes-when-clean').expect.outcome).toBe(
      'published',
    );
    expect(
      AUTHORING_CASES.find((c) => c.name === 'absence-by-key').expect.pointers.length,
    ).toBeGreaterThan(0);
  });
});
