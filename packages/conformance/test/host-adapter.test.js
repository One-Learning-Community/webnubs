// THE PROPERTY THIS FILE EXISTS FOR: a broken adapter and a refusing host are different
// answers and must never collapse into one. INTEGRITY-002 and INTEGRITY-003 are both
// graded by watching a host refuse. An adapter that crashed, timed out, or printed
// nonsense has told the tier NOTHING about the host — and scoring that as the refusal
// those requirements ask for would hand a clean pass to exactly the deployments whose
// install path is broken.
//
// Every case below spawns a real subprocess. `process.execPath` is used rather than a
// shell so the tests run identically wherever the suite is run, which is the same
// promise the tier makes to a third party.
import { describe, expect, it } from 'vitest';
import { callAdapter } from '../src/host-tier/adapter.js';

const node = (script, timeoutMs = 10_000) => ({
  command: [process.execPath, '-e', script],
  cwd: null,
  timeoutMs,
});

describe('callAdapter', () => {
  it('returns the host answer when the adapter prints JSON and exits 0', async () => {
    const result = await callAdapter(
      node('process.stdin.resume(); process.stdout.write(JSON.stringify({outcome:"installed"}))'),
      { case: 'matching-hash' },
    );
    expect(result).toEqual({ ok: true, response: { outcome: 'installed' } });
  });

  it('delivers the request as JSON on stdin', async () => {
    const script =
      'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>' +
      'process.stdout.write(JSON.stringify({outcome:"rejected",report:JSON.parse(s).case})))';
    const result = await callAdapter(node(script), { case: 'planted-mismatch' });
    expect(result.ok).toBe(true);
    expect(result.response.report).toBe('planted-mismatch');
  });

  it('treats a REFUSAL as a host answer, not a fault', async () => {
    const result = await callAdapter(
      node(
        'process.stdin.resume(); process.stdout.write(JSON.stringify(' +
          '{outcome:"rejected",report:"digest mismatch for widget.js"}))',
      ),
      {},
    );
    expect(result.ok).toBe(true);
    expect(result.response.outcome).toBe('rejected');
  });

  it('treats a NON-ZERO EXIT as a fault, not as a refusal', async () => {
    const result = await callAdapter(
      node(
        'process.stdin.resume(); process.stdout.write(\'{"outcome":"rejected"}\'); process.exit(3)',
      ),
      {},
    );
    expect(result.ok).toBe(false);
    expect(result.fault).toBe('exit');
    expect(result.detail).toContain('3');
  });

  it('treats UNPARSEABLE OUTPUT as a fault, not as a refusal', async () => {
    const result = await callAdapter(
      node('process.stdin.resume(); process.stdout.write("Fatal error: uncaught TypeError")'),
      {},
    );
    expect(result.ok).toBe(false);
    expect(result.fault).toBe('json');
    expect(result.detail).toContain('Fatal error');
  });

  it('treats JSON WITHOUT A KNOWN OUTCOME as a fault, not as a refusal', async () => {
    const result = await callAdapter(
      node('process.stdin.resume(); process.stdout.write(\'{"status":"ok"}\')'),
      {},
    );
    expect(result.ok).toBe(false);
    expect(result.fault).toBe('shape');
  });

  // -- THE OUTCOME SET WIDENED BY SIX, AND THE BOUNDARY IS ASSERTED IN BOTH DIRECTIONS --
  //
  // `migrated` was added so the `migrate` command can answer at all; later `opened`,
  // `needsAttention`, `published` and `refused` so the `authoring` command can were added; and
  // `rendered` was added for `render`. `raised` was proposed as a shared residual for EVERY
  // command and deliberately REFUSED, because it would have changed the answer space of
  // commands that already existed.
  //
  // The rule the six share and `raised` fails: an outcome may join the set when it is
  // reachable only through a command no pre-existing descriptor declares, so no answer an
  // existing adapter already gives is reinterpreted. Both directions are pinned here so that
  // a later widening has to edit a test that says why.
  it('accepts "migrated" as a host answer', async () => {
    const result = await callAdapter(
      node(
        'process.stdin.resume(); process.stdout.write(JSON.stringify(' +
          '{outcome:"migrated",config:{},warnings:[]}))',
      ),
      {},
    );
    expect(result.ok).toBe(true);
    expect(result.response.outcome).toBe('migrated');
  });

  // The four the `authoring` command needs. Each is asserted separately rather than in a
  // loop: a loop over an array is one edit away from an array that lost a member, and this
  // is the file whose job is to notice that.
  it('accepts "opened" as a host answer', async () => {
    const result = await callAdapter(
      node(
        'process.stdin.resume(); process.stdout.write(JSON.stringify(' +
          '{outcome:"opened",config:{},warnings:[],needsAttention:[]}))',
      ),
      {},
    );
    expect(result.ok).toBe(true);
    expect(result.response.outcome).toBe('opened');
  });

  it('accepts "needsAttention" as a host answer', async () => {
    const result = await callAdapter(
      node(
        'process.stdin.resume(); process.stdout.write(JSON.stringify(' +
          '{outcome:"needsAttention",fields:[]}))',
      ),
      {},
    );
    expect(result.ok).toBe(true);
    expect(result.response.outcome).toBe('needsAttention');
  });

  it('accepts "published" as a host answer', async () => {
    const result = await callAdapter(
      node(
        'process.stdin.resume(); process.stdout.write(JSON.stringify(' +
          '{outcome:"published",envelope:{}}))',
      ),
      {},
    );
    expect(result.ok).toBe(true);
    expect(result.response.outcome).toBe('published');
  });

  it('accepts "refused" as a host answer, and it is NOT the same word as "rejected"', async () => {
    // `rejected` is an INSTALL refusing bytes whose digest did not match. `refused` is a
    // PUBLISH declining to commit a document while a field needs attention (MIGRATE-044).
    // One is about provenance and one about completeness, and the set is shared across
    // commands, so the two names have to stay distinct even though the commands do not mix.
    const result = await callAdapter(
      node(
        'process.stdin.resume(); process.stdout.write(JSON.stringify(' +
          '{outcome:"refused",envelope:null,needsAttention:[{pointer:"/audience"}]}))',
      ),
      {},
    );
    expect(result.ok).toBe(true);
    expect(result.response.outcome).toBe('refused');
    expect(result.response.outcome).not.toBe('rejected');
  });

  it('accepts "rendered" as a host answer', async () => {
    // A later addition, for the `render` command. Admitted on the same test the other five
    // passed: it is reachable only through a command no pre-tranche descriptor declares.
    const result = await callAdapter(
      node('process.stdin.resume(); process.stdout.write(\'{"outcome":"rendered"}\')'),
      {},
    );
    expect(result.ok).toBe(true);
    expect(result.response.outcome).toBe('rendered');
  });

  it('gives the render path NO refusal word of its own — it answers "invalid"', async () => {
    // MIGRATE-035 obliges a host to "treat the content as invalid and reject it under
    // ENVELOPE-005". The specification names the verdict and `validateEnvelope` already
    // answers with it, so a seventh name would be a second vocabulary for one condition.
    // Pinned here so a later widening has to edit a test that says why.
    const result = await callAdapter(
      node('process.stdin.resume(); process.stdout.write(\'{"outcome":"unrenderable"}\')'),
      {},
    );
    expect(result.ok).toBe(false);
    expect(result.fault).toBe('shape');
  });

  it('REJECTS "raised" as a shape fault — it is deliberately not in the vocabulary', async () => {
    const result = await callAdapter(
      node('process.stdin.resume(); process.stdout.write(\'{"outcome":"raised"}\')'),
      {},
    );
    expect(result.ok).toBe(false);
    expect(result.fault).toBe('shape');
  });

  it('REJECTS a plausible near-miss, so the set is closed rather than merely longer', async () => {
    // `opening` is one letter from `opened` and is the shape of mistake a host implementer
    // actually makes. A set that grew by five without this would have demonstrated that it
    // accepts more, not that it is still closed.
    const result = await callAdapter(
      node('process.stdin.resume(); process.stdout.write(\'{"outcome":"opening"}\')'),
      {},
    );
    expect(result.ok).toBe(false);
    expect(result.fault).toBe('shape');
  });

  it('treats an adapter that DIES mid-answer as a fault, never as a host answer', async () => {
    const result = await callAdapter(
      node('process.stdin.resume(); process.stdout.write(\'{"outcome":"mig\'); process.exit(1)'),
      {},
    );
    expect(result.ok).toBe(false);
    expect(['exit', 'json']).toContain(result.fault);
  });

  it('treats a HANG as a fault and kills the process', async () => {
    const result = await callAdapter(node('setInterval(()=>{},1000)', 300), {});
    expect(result.ok).toBe(false);
    expect(result.fault).toBe('timeout');
  });

  it('treats an EXECUTABLE THAT DOES NOT EXIST as a fault naming it', async () => {
    const result = await callAdapter(
      { command: ['definitely-not-a-real-binary-9f3a'], cwd: null, timeoutMs: 5000 },
      {},
    );
    expect(result.ok).toBe(false);
    expect(result.fault).toBe('spawn');
    expect(result.detail).toContain('definitely-not-a-real-binary-9f3a');
  });

  it('keeps stderr in the fault detail, because that is where the host printed why', async () => {
    const result = await callAdapter(
      node('process.stderr.write("PHP Fatal error: class not found"); process.exit(255)'),
      {},
    );
    expect(result.ok).toBe(false);
    expect(result.detail).toContain('class not found');
  });

  // THE CASE THIS FILE HAD NO WAY TO NOTICE. Every answer above fits inside one pipe
  // chunk, so no multi-byte sequence ever straddled a boundary and the decode defect
  // What the earlier finding measured was invisible here: 97 U+FFFD substitutions in a 200 001-character
  // report, still valid JSON, so `JSON.parse` succeeded and the corrupted value reached
  // a comparison. A host whose content carries non-ASCII text — which is most learning
  // content — was therefore FAILED for a value it sent correctly.
  //
  // The payload is built inside the child rather than passed through argv, and the
  // escape is written `é` so the command line stays pure ASCII wherever the suite
  // is run — the same promise the tier makes to a third party.
  it('delivers a MULTI-BYTE answer larger than one pipe chunk character-identical', async () => {
    const script =
      'process.stdin.resume(); process.stdout.write(JSON.stringify(' +
      '{outcome:"rejected",report:"x"+"\\u00e9".repeat(200000)}))';
    const result = await callAdapter(node(script), {});
    expect(result.ok, 'a 400 001-byte answer is a host answer, not a fault').toBe(true);
    expect(
      result.response.report.length,
      'the report must arrive whole — the undecoded transport measured 200049 for this payload',
    ).toBe(200001);
    const replacements = [...result.response.report].filter((ch) => ch === '�').length;
    expect(
      replacements,
      "a U+FFFD here is this tier corrupting the host's own value — the undecoded transport measured 97",
    ).toBe(0);
  });

  // THE SUBJECT IS A COMMAND SOMEBODY ELSE WROTE, and the tier spawns more than forty of
  // them per run. Before the cap, the accumulators grew for as long as the adapter kept
  // printing: the timeout killed the child, but only after the memory had been taken.
  //
  // The payload here is a repeated string rather than a loop so the case stays inside the
  // 5.6 s feedback loop, and the document closes properly — so against the uncapped
  // transport this case was `ok: true` with a recognised outcome, which is exactly the
  // wrong answer. An answer the transport could not hold whole is an answer the tier does
  // not have, and the only honest report is a fault reaching the operator as cantTell.
  it('CUTS OFF an adapter that prints past the cap and calls it a shape fault', async () => {
    const script =
      'process.stdin.resume(); process.stdout.write(' +
      '\'{"outcome":"installed","report":"\'+"y".repeat(9*1024*1024)+\'"}\')';
    const result = await callAdapter(node(script), {});
    expect(result.ok, 'an answer held only as a prefix is not an answer the tier has').toBe(false);
    expect(
      result.fault,
      'shape is the existing kind for output the tier cannot read as an answer — the set stays closed at five',
    ).toBe('shape');
    expect(result.detail).toContain('8388608');
  });
});
