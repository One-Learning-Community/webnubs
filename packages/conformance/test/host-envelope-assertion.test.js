// Nineteen identifiers over one command, the pair that pulls in opposite directions, and
// the per-case fault branch. See the header of src/host-tier/envelope.js.
//
// THE INLINE ADAPTERS HERE ARE A KNOWN, RECORDED WEAKNESS. `test/host-wrong-adapters.test.js`
// states the rule this file predates: an inline `node -e` rig shares no code with the path a
// real host's answer takes. The observed `fail`s that carry this plan's claim come from a
// SUBPROCESS under `fixtures/wrong-host/`; what this file tests is the assertion's own
// branching — identifier order, the null branch, the per-case fault policy — which is
// exactly what an inline rig is good for and what a fixture cannot exercise on demand.
import { describe, expect, it } from 'vitest';
import {
  ENVELOPE_VALIDATION_REQUIREMENTS,
  assertEnvelopeValidation,
} from '../src/host-tier/envelope.js';
import { ENVELOPE_CASES, RENDER_CASES } from '../src/host-tier/cases.js';
// The whole module, for the freeze walk at the foot of this file: the immutability guarantee
// belongs to every corpus `cases.js` exports, not to the two this file grades against.
import * as corpora from '../src/host-tier/cases.js';

const script = (body) => ({
  command: [process.execPath, '-e', body],
  cwd: null,
  timeoutMs: 10_000,
});
const always = (outcome) =>
  script(
    'process.stdin.resume();process.stdin.on("end",()=>process.stdout.write(' +
      `JSON.stringify({outcome:${JSON.stringify(outcome)},report:"x"})))`,
  );

/**
 * A validator that answers every case the way the corpus says a conformant host must.
 *
 * It reads the corpus's OWN `mustReject` by matching the envelope it was sent, which is a
 * legitimate shortcut for a branching test and an illegitimate one for a negative control —
 * it cannot demonstrate that the corpus and a real validator agree, because it IS the
 * corpus. `fixtures/wrong-host/validate-envelope-adapter.js` is the subject that can.
 */
const CORPUS_ANSWERS = JSON.stringify(
  ENVELOPE_CASES.map((c) => ({ envelope: c.envelope, mustReject: c.mustReject })),
);
const conformant = script(
  `const corpus=${JSON.stringify(CORPUS_ANSWERS)};let s="";` +
    'process.stdin.on("data",c=>s+=c).on("end",()=>{' +
    'const want=JSON.parse(corpus).find(e=>JSON.stringify(e.envelope)===JSON.stringify(JSON.parse(s).envelope));' +
    'process.stdout.write(JSON.stringify(want&&want.mustReject?{outcome:"invalid",report:"no"}:{outcome:"valid"}))})',
);

/**
 * A validator that answers every case correctly EXCEPT one, which it kills the process on.
 *
 * This is the per-case policy's only proof. The named case faults; every other case answers
 * conformantly; the assertion must return cantTell for exactly the identifiers that case is
 * evidence for and real verdicts for the rest.
 */
const faultingOn = (caseName) => {
  const target = JSON.stringify(ENVELOPE_CASES.find((c) => c.name === caseName).envelope);
  return script(
    `const corpus=${JSON.stringify(CORPUS_ANSWERS)};const target=${JSON.stringify(target)};` +
      'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{' +
      'const sent=JSON.stringify(JSON.parse(s).envelope);' +
      'if(sent===target){process.stderr.write("the validator fell over");process.exit(3)}' +
      'const want=JSON.parse(corpus).find(e=>JSON.stringify(e.envelope)===sent);' +
      'process.stdout.write(JSON.stringify(want&&want.mustReject?{outcome:"invalid",report:"no"}:{outcome:"valid"}))})',
  );
};

/**
 * A validator that answers every case correctly EXCEPT one, which it answers OUT OF
 * VOCABULARY — a name from `OUTCOMES` that no `validateEnvelope` request asked for.
 *
 * Shaped after `faultingOn` deliberately: the per-identifier policy is the same policy, so
 * an answer to a question nobody asked must blank exactly the identifiers that case is
 * evidence for and leave every other verdict standing. `records` is a real member of
 * `OUTCOMES` — it is the `migrate` command's answer — so `callAdapter` accepts it and the
 * assertion is the only thing that can notice it does not belong here.
 */
const wrongVocabularyOn = (caseName) => {
  const target = JSON.stringify(ENVELOPE_CASES.find((c) => c.name === caseName).envelope);
  return script(
    `const corpus=${JSON.stringify(CORPUS_ANSWERS)};const target=${JSON.stringify(target)};` +
      'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{' +
      'const sent=JSON.stringify(JSON.parse(s).envelope);' +
      'if(sent===target){process.stdout.write(JSON.stringify({outcome:"records",report:"x"}));return}' +
      'const want=JSON.parse(corpus).find(e=>JSON.stringify(e.envelope)===sent);' +
      'process.stdout.write(JSON.stringify(want&&want.mustReject?{outcome:"invalid",report:"no"}:{outcome:"valid"}))})',
  );
};

const byId = (results) => Object.fromEntries(results.map((r) => [r.requirementId, r]));
const idsFor = (caseName) => [].concat(ENVELOPE_CASES.find((c) => c.name === caseName).evidenceFor);

describe('assertEnvelopeValidation', () => {
  it('returns exactly the twenty-four identifiers in order', async () => {
    const results = await assertEnvelopeValidation(null);
    expect(results.map((r) => r.requirementId)).toEqual([...ENVELOPE_VALIDATION_REQUIREMENTS]);
    expect(results).toHaveLength(24);
  });

  it('lists its identifiers in ascending order, so a gap is visible rather than hidden', () => {
    const sorted = [...ENVELOPE_VALIDATION_REQUIREMENTS].sort();
    expect([...ENVELOPE_VALIDATION_REQUIREMENTS]).toEqual(sorted);
  });

  it('reports cantTell for ALL twenty-four when the host declares no validator', async () => {
    const results = await assertEnvelopeValidation(null);
    for (const result of results) expect(result.outcome).toBe('cantTell');
    expect(results).toHaveLength(24);
  });

  it('fails a validator that accepts everything', async () => {
    const results = byId(await assertEnvelopeValidation(always('valid')));
    // Every identifier graded by a reject-case fails; the three accept-cases pass, because
    // accepting them is what the requirement asks for.
    expect(results['ENVELOPE-005'].outcome).toBe('fail');
    expect(results['ENVELOPE-027'].outcome).toBe('fail');
    expect(results['ENVELOPE-028'].outcome).toBe('fail');
    expect(results['ENVELOPE-031'].outcome).toBe('fail');
    expect(results['ENVELOPE-035'].outcome).toBe('fail');
    expect(results['ENVELOPE-004'].outcome).toBe('pass');
    expect(results['ENVELOPE-023'].outcome).toBe('pass');
  });

  it('fails a validator that rejects everything — including ENVELOPE-023 separately', async () => {
    const results = byId(await assertEnvelopeValidation(always('invalid')));
    expect(results['ENVELOPE-004'].outcome).toBe('fail');
    expect(results['ENVELOPE-023'].outcome).toBe('fail');
    expect(results['ENVELOPE-023'].detail).toContain('requiredCapabilities');
    // ENVELOPE-031 fails on its ACCEPT case: a present, empty slots array is a container
    // with no children, and refusing it collapses that into "not a container".
    expect(results['ENVELOPE-031'].outcome).toBe('fail');
    expect(results['ENVELOPE-031'].detail).toContain('empty-slots-container');
  });

  it('passes all twenty-four against a validator that answers the corpus correctly', async () => {
    const results = byId(await assertEnvelopeValidation(conformant));
    for (const id of ENVELOPE_VALIDATION_REQUIREMENTS) {
      expect(results[id].outcome, `${id}: ${results[id].detail}`).toBe('pass');
    }
  });

  it('names WHICH of ENVELOPE-031’s four constraints tripped, not just the family', async () => {
    // install.js:100-114's collapse. A verdict that reported "the container structure is
    // wrong" would send nobody anywhere.
    const results = byId(await assertEnvelopeValidation(always('valid')));
    expect(results['ENVELOPE-031'].detail).toContain('child-widget-id-needs-normalisation');
    expect(results['ENVELOPE-031'].detail).toContain('duplicate-slot-id');
    expect(results['ENVELOPE-031'].detail).toContain('dangling-child-widget-id');
  });

  it('grades ENVELOPE-047 on both halves: a nested container accepted, a cycle refused', async () => {
    expect(idsFor('container-in-container')).toEqual(['ENVELOPE-047']);
    expect(idsFor('claim-cycle')).toEqual(['ENVELOPE-047']);
    expect(idsFor('double-claim')).toEqual(['ENVELOPE-040']);
    const accepting = byId(await assertEnvelopeValidation(always('valid')));
    expect(accepting['ENVELOPE-047'].outcome).toBe('fail');
    expect(accepting['ENVELOPE-047'].detail).toContain('claim-cycle');
    expect(accepting['ENVELOPE-040'].outcome).toBe('fail');
    const refusing = byId(await assertEnvelopeValidation(always('invalid')));
    expect(refusing['ENVELOPE-047'].outcome).toBe('fail');
    expect(refusing['ENVELOPE-047'].detail).toContain('container-in-container');
  });

  it('grades ENVELOPE-027 and -028 from the one undefined-property case', async () => {
    // The specification prescribes this — 02-content-envelope.md §10 — and the corpus and
    // the assertion have to agree about it or one of them is double-counting.
    expect(idsFor('undefined-property').sort()).toEqual(['ENVELOPE-027', 'ENVELOPE-028']);
    const results = byId(await assertEnvelopeValidation(always('valid')));
    expect(results['ENVELOPE-027'].outcome).toBe('fail');
    expect(results['ENVELOPE-028'].outcome).toBe('fail');
  });

  // ── THE PER-CASE FAULT POLICY, WHICH IS OTHERWISE A CLAIM ──
  //
  // At four identifiers this assertion blanked the whole family when any case faulted. At
  // twenty-four that hides twenty-one answers the run actually obtained. These two cases are the
  // only thing standing between that policy and a paragraph in a header.
  it('blanks ONLY the identifiers a faulting case is evidence for', async () => {
    const results = byId(await assertEnvelopeValidation(faultingOn('insecure-module-url')));
    expect(results['ENVELOPE-014'].outcome).toBe('cantTell');
    expect(results['ENVELOPE-014'].detail).toContain('insecure-module-url');
    const others = ENVELOPE_VALIDATION_REQUIREMENTS.filter((id) => id !== 'ENVELOPE-014');
    for (const id of others) {
      expect(results[id].outcome, `${id}: ${results[id].detail}`).toBe('pass');
    }
  });

  it('blanks BOTH identifiers when the case they share faults, and nothing else', async () => {
    const results = byId(await assertEnvelopeValidation(faultingOn('undefined-property')));
    expect(results['ENVELOPE-027'].outcome).toBe('cantTell');
    expect(results['ENVELOPE-028'].outcome).toBe('cantTell');
    const others = ENVELOPE_VALIDATION_REQUIREMENTS.filter(
      (id) => id !== 'ENVELOPE-027' && id !== 'ENVELOPE-028',
    );
    for (const id of others) {
      expect(results[id].outcome, `${id}: ${results[id].detail}`).toBe('pass');
    }
  });

  it('blanks ENVELOPE-031 when any ONE of its four cases faults, and only it', async () => {
    const results = byId(await assertEnvelopeValidation(faultingOn('duplicate-slot-id')));
    expect(results['ENVELOPE-031'].outcome).toBe('cantTell');
    const others = ENVELOPE_VALIDATION_REQUIREMENTS.filter((id) => id !== 'ENVELOPE-031');
    for (const id of others) {
      expect(results[id].outcome, `${id}: ${results[id].detail}`).toBe('pass');
    }
  });

  // ── THE PER-COMMAND VOCABULARY, WHICH WAS READ AS A REFUSAL ──
  //
  // Review finding WR-02. `accepted` defined `valid` and read everything else as the
  // refusal, so a host answering `records` — the `migrate` command's word — to a
  // `validateEnvelope` request was graded as having rejected the envelope. It is the same
  // hazard as a fault and it takes the same route out: an answer to a question nobody asked
  // is not a refusal, and cantTell is how this tier says it does not have an answer.
  it('reports cantTell for ALL twenty-four when every answer is out of vocabulary', async () => {
    const results = await assertEnvelopeValidation(always('records'));
    for (const result of results) {
      expect(result.outcome, `${result.requirementId}: ${result.detail}`).toBe('cantTell');
    }
    expect(results).toHaveLength(24);
  });

  it('blanks ONLY the identifiers a wrong-vocabulary case is evidence for', async () => {
    // The per-identifier policy, on the vocabulary branch rather than the transport one. An
    // all-or-nothing collapse here would throw away eighteen answers the run obtained.
    const results = byId(await assertEnvelopeValidation(wrongVocabularyOn('insecure-module-url')));
    expect(results['ENVELOPE-014'].outcome, results['ENVELOPE-014'].detail).toBe('cantTell');
    expect(results['ENVELOPE-014'].detail).toContain('insecure-module-url');
    expect(results['ENVELOPE-014'].detail).toContain('records');
    const others = ENVELOPE_VALIDATION_REQUIREMENTS.filter((id) => id !== 'ENVELOPE-014');
    for (const id of others) {
      expect(results[id].outcome, `${id}: ${results[id].detail}`).toBe('pass');
    }
  });

  it('blanks BOTH shared identifiers when the case they share answers out of vocabulary', async () => {
    const results = byId(await assertEnvelopeValidation(wrongVocabularyOn('undefined-property')));
    expect(results['ENVELOPE-027'].outcome).toBe('cantTell');
    expect(results['ENVELOPE-028'].outcome).toBe('cantTell');
    const others = ENVELOPE_VALIDATION_REQUIREMENTS.filter(
      (id) => id !== 'ENVELOPE-027' && id !== 'ENVELOPE-028',
    );
    for (const id of others) {
      expect(results[id].outcome, `${id}: ${results[id].detail}`).toBe('pass');
    }
  });

  it('keeps grading a host that answers IN vocabulary, in both directions', async () => {
    // THE IN-VOCABULARY CONTROL. `valid` and `invalid` are what this command may answer, and
    // tightening the vocabulary must not turn either into a fault — a host that accepts what
    // it must reject still FAILS, and one that answers the corpus correctly still PASSES.
    const accepting = byId(await assertEnvelopeValidation(always('valid')));
    expect(accepting['ENVELOPE-005'].outcome, accepting['ENVELOPE-005'].detail).toBe('fail');
    const refusing = byId(await assertEnvelopeValidation(always('invalid')));
    expect(refusing['ENVELOPE-004'].outcome, refusing['ENVELOPE-004'].detail).toBe('fail');
  });
});

// ── NO PASS WITHOUT EVIDENCE ──
//
// Review finding WR-08. `casesFor(id)` returning `[]` made `wrong.length === 0` true, so an
// identifier with no case at all was reported as `pass(id, WHEN_HELD[id])` — an observed pass
// about somebody else's host, and with `detail: undefined`, because an identifier with no case
// has no WHEN_HELD entry either.
//
// The guard in `envelope.js` turns that into a cantTell. These two cases are what keep the
// guard DORMANT rather than load-bearing: the first asserts no such identifier exists today,
// and the second proves the first can actually fail — a coverage assertion that cannot be seen
// to fail is a green light with no bulb in it.
describe('the ENVELOPE corpus backs every identifier the assertion emits', () => {
  /** The identifiers a list would report with no case naming them as evidence. */
  const unbacked = (identifiers, cases) => {
    const covered = new Set(cases.flatMap((entry) => [].concat(entry.evidenceFor)));
    return identifiers.filter((id) => !covered.has(id));
  };

  it('names an identifier for every one it can emit', () => {
    const bare = unbacked(ENVELOPE_VALIDATION_REQUIREMENTS, ENVELOPE_CASES);
    expect(
      bare,
      `these identifiers are in ENVELOPE_VALIDATION_REQUIREMENTS but no case in ` +
        `ENVELOPE_CASES names them in its evidenceFor, so nothing is asked about them and ` +
        `they would be reported on zero evidence: ${bare.join(', ')}`,
    ).toEqual([]);
    expect(ENVELOPE_VALIDATION_REQUIREMENTS).toHaveLength(24);
  });

  it('would NAME the gap if one existed, which is what makes the check actionable', () => {
    // A LOCAL copy of the list with a deliberately unbacked identifier added. The real list
    // is untouched — the point is to prove the check above fires and reports the identifier,
    // not to plant a gap in the corpus.
    const planted = [...ENVELOPE_VALIDATION_REQUIREMENTS, 'ENVELOPE-099'];
    expect(unbacked(planted, ENVELOPE_CASES)).toEqual(['ENVELOPE-099']);
  });
});

// ── THE CORPUS FREEZE MEANS WHAT THE SURROUNDING CALLS IMPLY ──
//
// Review finding IN-02. `cases.js` calls `Object.freeze` 219 times and every one of them is
// SHALLOW, so a case's `envelope`, its `widgets[0]`, a render request's `formSchemas` and
// everything under them were writable while the density of freeze calls read as a
// whole-corpus immutability guarantee.
//
// WHY IT MATTERS HERE RATHER THAN AS A STYLE NOTE. The corpora are module-level constants
// shared across every assertion in the tier, and each assertion sends a case's data to a
// subprocess. One assertion that mutated a request would silently change what every LATER
// verdict was about — a verdict rewriting the evidence for the next one, with nothing in the
// results file saying so. These cases are the guarantee being watched rather than claimed.
describe('the corpus freeze', () => {
  it('refuses a nested write into a case envelope two levels down', () => {
    const entry = ENVELOPE_CASES.find(
      (c) => c.envelope && Array.isArray(c.envelope.widgets) && c.envelope.widgets.length > 0,
    );
    expect(entry, 'no ENVELOPE case carries a widgets array to write into').toBeTruthy();
    expect(() => {
      entry.envelope.widgets[0].config = { tampered: true };
    }, 'a write into case.envelope.widgets[0].config succeeded — the freeze is shallow').toThrow(
      TypeError,
    );
  });

  it('refuses a nested write into a render request’s formSchemas', () => {
    // The site the review names. `renderRequest` froze the outer object only, so `formSchemas`
    // and the schema objects inside it were writable.
    const entry = RENDER_CASES[0];
    const widgetId = Object.keys(entry.request.formSchemas)[0];
    expect(() => {
      entry.request.formSchemas[widgetId].configVersion = 999;
    }, 'a write into request.formSchemas[id].configVersion succeeded').toThrow(TypeError);
    expect(() => {
      entry.request.envelope.widgets[0].configVersion = 999;
    }, 'a write into request.envelope.widgets[0].configVersion succeeded').toThrow(TypeError);
  });

  it('freezes every exported corpus to the leaves, not just its top level', () => {
    // Structural rather than spot-checked: walk each corpus and assert nothing reachable is
    // unfrozen. A spot check passes as soon as the one path it names is covered.
    const unfrozen = [];
    const walk = (value, path, seen) => {
      if (value === null || typeof value !== 'object' || seen.has(value)) return;
      seen.add(value);
      if (!Object.isFrozen(value)) unfrozen.push(path);
      for (const key of Object.keys(value)) walk(value[key], `${path}.${key}`, seen);
    };
    // EVERY array export, not the two this file otherwise uses. The guarantee is a property
    // of the module, and a walk over a subset lets the next corpus added to `cases.js` ship
    // shallow-frozen with a green suite.
    for (const [name, corpus] of Object.entries(corpora).sort(([a], [b]) => a.localeCompare(b))) {
      if (Array.isArray(corpus)) walk(corpus, name, new WeakSet());
    }
    expect(unfrozen, `these paths are reachable from an export and writable`).toEqual([]);
  });

  it('covers every array the module exports, so a new corpus cannot slip through', () => {
    // The walk above is only as good as the set it is handed. `import *` is what keeps that
    // set complete without a list anybody has to remember to extend.
    const arrays = Object.keys(corpora)
      .filter((key) => Array.isArray(corpora[key]))
      .sort();
    expect(arrays).toEqual([
      'AUTHORING_CASES',
      'ENVELOPE_CASES',
      'INSTALL_CASES',
      'MIGRATE_RUNNER_CASES',
      'RENDER_CASES',
    ]);
  });
});
