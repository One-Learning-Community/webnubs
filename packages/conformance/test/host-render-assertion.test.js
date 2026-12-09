// One identifier over one command, and the three branches that make it a comparison rather
// than a refusal. See the header of src/host-tier/render.js — in particular the argument for
// why MIGRATE-011 and MIGRATE-034 are absent from this assertion despite a `render` command
// now existing.
//
// THE INLINE ADAPTERS HERE ARE THE ASSERTION'S OWN BRANCHING, NOT THE NEGATIVE CONTROL.
// host-wrong-adapters.test.js states the rule: an inline `node -e` rig shares no code with
// the path a real host's answer takes, so it can show that the assertion reads an object and
// nothing more. The observed `fail` that carries this plan's claim comes from a SUBPROCESS
// under fixtures/wrong-host/render-adapter.js. What lives here is identifier order, the null
// branch, the per-case fault policy, and the two DIRECTIONS of failure — which is what an
// inline rig is good for and what a fixture cannot exercise on demand.
import { describe, expect, it } from 'vitest';
import { RENDER_REQUIREMENTS, assertRenderPath } from '../src/host-tier/render.js';
import { RENDER_CASES } from '../src/host-tier/cases.js';

const script = (body) => ({
  command: [process.execPath, '-e', body],
  cwd: null,
  timeoutMs: 10_000,
});

/** An adapter that answers `outcome` for every case. */
const always = (outcome) =>
  script(
    'process.stdin.resume();process.stdin.on("end",()=>process.stdout.write(' +
      `JSON.stringify({outcome:${JSON.stringify(outcome)},report:"x"})))`,
  );

/**
 * A render path that genuinely COMPARES, rather than pattern-matching the corpus.
 *
 * It has to be real, for the reason host-install-assertion.test.js gives about its own
 * conformant adapter: a stub that recognised the planted cases by their shape would pass this
 * assertion while proving nothing about whether the assertion can tell a comparison from a
 * refusal — and the assertion is the thing under test here, not the stub.
 *
 * It reads the entry's configVersion off the ENTRY and the target off the SCHEMA, which is
 * the only route the corpus leaves open: neither number appears anywhere else in the request.
 */
const conformant = script(
  'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{' +
    'const r=JSON.parse(s),e=r.envelope.widgets[0],f=r.formSchemas[e.widgetId];' +
    'process.stdout.write(JSON.stringify(e.configVersion===f.configVersion?{outcome:"rendered"}:' +
    '{outcome:"invalid",report:"configVersion disagreement"}))})',
);

/**
 * THE REVIEW'S SUBJECT, REPRODUCED. Review finding WR-02 measured `MIGRATE-035: pass`
 * against a host answering `{"outcome":"installed"}` to both render mismatches, and this is
 * that host: `installed` where the revisions disagree, `rendered` where they agree.
 *
 * It is kept separate from `always('installed')` because the two produce DIFFERENT wrong
 * verdicts and only this one produces the review's. Answering `installed` to every case
 * trips the refused-an-agreement branch and lands on `fail`; answering it only on the
 * mismatches was read as two correct refusals and scored the pass. Both are verdicts about
 * a render path this tier never observed, and the graded one is the worse of them.
 */
const reviewSubject = script(
  'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{' +
    'const r=JSON.parse(s),e=r.envelope.widgets[0],f=r.formSchemas[e.widgetId];' +
    'process.stdout.write(JSON.stringify(e.configVersion===f.configVersion?{outcome:"rendered"}:' +
    '{outcome:"installed",report:"x"}))})',
);

/** A render path that rejects only the direction a charitable host expects to see. */
const onlyBehindIsWrong = script(
  'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{' +
    'const r=JSON.parse(s),e=r.envelope.widgets[0],f=r.formSchemas[e.widgetId];' +
    'process.stdout.write(JSON.stringify(e.configVersion<f.configVersion?' +
    '{outcome:"invalid",report:"stale content"}:{outcome:"rendered"}))})',
);

const byId = (results) => Object.fromEntries(results.map((r) => [r.requirementId, r]));

describe('assertRenderPath', () => {
  it('returns exactly the one identifier, in order, whatever happens', async () => {
    const results = await assertRenderPath(null);
    expect(results.map((r) => r.requirementId)).toEqual([...RENDER_REQUIREMENTS]);
    expect(results).toHaveLength(1);
  });

  it('reports cantTell — never pass — when the host declares no render adapter', async () => {
    const results = await assertRenderPath(null);
    for (const result of results) {
      expect(result.outcome).toBe('cantTell');
      expect(result.detail).toContain('render');
    }
  });

  it('reports cantTell — never pass — when the adapter crashes', async () => {
    const results = byId(await assertRenderPath(script('process.exit(7)')));
    expect(results['MIGRATE-035'].outcome).toBe('cantTell');
    // The case NAME is in the detail, because a fault that does not say which request
    // produced it sends a host implementer to read their whole adapter.
    expect(results['MIGRATE-035'].detail).toContain('revisions-agree');
  });

  it('passes a host that compares, and names both directions in the detail', async () => {
    const results = byId(await assertRenderPath(conformant));
    expect(results['MIGRATE-035'].outcome, results['MIGRATE-035'].detail).toBe('pass');
    expect(results['MIGRATE-035'].detail).toContain('BOTH directions');
  });

  it('fails a host that renders the mismatch', async () => {
    const results = byId(await assertRenderPath(always('rendered')));
    expect(results['MIGRATE-035'].outcome).toBe('fail');
    expect(results['MIGRATE-035'].detail).toContain('entry-behind-the-schema');
    expect(results['MIGRATE-035'].detail).toContain('entry-ahead-of-the-schema');
  });

  it('fails — rather than passes — a host that refuses to render ANYTHING', async () => {
    // THE POSITIVE CONTROL'S WHOLE REASON. Without `revisions-agree` this host would score a
    // clean pass for refusing both planted mismatches while being incapable of rendering a
    // conformant document. install.js records the same lesson for INTEGRITY-001 and
    // envelope.js for ENVELOPE-004; this is it arriving on a third command.
    const results = byId(await assertRenderPath(always('invalid')));
    expect(results['MIGRATE-035'].outcome).toBe('fail');
    expect(results['MIGRATE-035'].detail).toContain('revisions-agree');
    expect(results['MIGRATE-035'].detail).toContain('SAME revision');
  });

  it('fails a host that only rejects the direction it expected, which is the charitable bug', async () => {
    // `entry < schema ? reject : render` reads content BEHIND its schema as stale and content
    // AHEAD of it as fine. §14 says "differs", not "is behind". One mismatch case could not
    // tell this host from a correct one; two, planted in opposite directions, can.
    const results = byId(await assertRenderPath(onlyBehindIsWrong));
    expect(results['MIGRATE-035'].outcome, results['MIGRATE-035'].detail).toBe('fail');
    expect(results['MIGRATE-035'].detail).toContain('entry-ahead-of-the-schema');
    expect(results['MIGRATE-035'].detail).not.toContain('entry-behind-the-schema');
  });

  // ── THE PER-COMMAND VOCABULARY, WHICH THE REVIEW MEASURED AS A PASS ──
  //
  // `OUTCOMES` is shared across all six commands so that a name means one thing, and until
  // review finding WR-02 no assertion enforced which command may answer with which name.
  // The reproduction is the whole reason these three cases exist: a host answering
  // `installed` to a render request was read as having refused to render, and scored
  // `MIGRATE-035: pass` while having no render path at all.
  it('reports cantTell where the review measured `MIGRATE-035: pass`', async () => {
    const results = byId(await assertRenderPath(reviewSubject));
    expect(
      results['MIGRATE-035'].outcome,
      'review finding WR-02 measured `MIGRATE-035: pass` against exactly this subject — a ' +
        'host answering {"outcome":"installed"} to both render mismatches, graded as having ' +
        'correctly rejected them while having no render path at all: ' +
        `${results['MIGRATE-035'].detail}`,
    ).toBe('cantTell');
    // The outcome the host actually said, and the case that produced it, both reach the
    // operator — a cantTell that does not name the answer sends nobody anywhere.
    expect(results['MIGRATE-035'].detail).toContain('installed');
    expect(results['MIGRATE-035'].detail).toContain('entry-behind-the-schema');
  });

  it('reports cantTell when EVERY answer is out of the render vocabulary', async () => {
    // The same defect answered uniformly lands on `fail` rather than `pass`, via the
    // refused-an-agreement branch — a different wrong verdict about the same unobserved
    // render path. Both routes out of the vocabulary go to the same place now.
    const results = byId(await assertRenderPath(always('installed')));
    expect(results['MIGRATE-035'].outcome, results['MIGRATE-035'].detail).toBe('cantTell');
    expect(results['MIGRATE-035'].detail).toContain('installed');
    expect(results['MIGRATE-035'].detail).toContain('revisions-agree');
  });

  it('keeps grading a host that answers IN vocabulary — `invalid` is the refusal word', async () => {
    // THE IN-VOCABULARY CONTROL. Tightening the vocabulary must not turn a real finding into
    // a cantTell. `invalid` is the render path's refusal by decision — adapter.js's header
    // records why it reuses ENVELOPE-005's word rather than adding a seventh name — so a
    // host that answers `invalid` on the mismatches and `rendered` on the agreement is still
    // graded, and still passes.
    const graded = byId(await assertRenderPath(conformant));
    expect(graded['MIGRATE-035'].outcome, graded['MIGRATE-035'].detail).toBe('pass');

    // And the other direction: `rendered` on a case that must reject is still a FAIL rather
    // than a fault. The vocabulary check must not swallow the finding MIGRATE-035 exists for.
    const rendering = byId(await assertRenderPath(always('rendered')));
    expect(rendering['MIGRATE-035'].outcome, rendering['MIGRATE-035'].detail).toBe('fail');
  });

  it('reports the mismatch before the refusal when a host does both', async () => {
    // A host that renders everything trips both branches. "Rendered content whose revisions
    // disagree" is the finding an operator has to act on; the ordering is asserted here so
    // that a later edit cannot reverse it silently.
    const results = byId(await assertRenderPath(always('rendered')));
    expect(results['MIGRATE-035'].detail).toContain('RENDERED case');
    expect(results['MIGRATE-035'].detail).not.toContain('REFUSED case');
  });
});

describe('the render corpus', () => {
  it('carries a case that must be ACCEPTED, so refusing everything cannot pass', () => {
    expect(RENDER_CASES.filter((entry) => entry.mustReject === false)).toHaveLength(1);
  });

  it('plants the mismatch in BOTH directions, which is what "differs" means', () => {
    const rejecting = RENDER_CASES.filter((entry) => entry.mustReject);
    const pairs = rejecting.map((entry) => {
      const widget = entry.request.envelope.widgets[0];
      return widget.configVersion - entry.request.formSchemas[widget.widgetId].configVersion;
    });
    expect(
      pairs.some((delta) => delta < 0),
      'no case has the entry BEHIND its schema',
    ).toBe(true);
    expect(
      pairs.some((delta) => delta > 0),
      'no case has the entry AHEAD of its schema',
    ).toBe(true);
  });

  it('writes each revision in exactly one document, so a host has to read both', () => {
    // The authoring corpus's discipline, on this command. MIGRATE-013 makes the declared
    // revision the ENTRY's and MIGRATE-014 makes the target the SCHEMA's, and a request that
    // carried either anywhere else would be the tier supplying the thing under test.
    for (const entry of RENDER_CASES) {
      const request = entry.request;
      expect(Object.keys(request).sort(), entry.name).toEqual(['ask', 'envelope', 'formSchemas']);
      const occurrences = JSON.stringify(request).split('"configVersion":').length - 1;
      expect(occurrences, `${entry.name} states a revision more than once per document`).toBe(2);
    }
  });

  it('names no identifier the assertion does not emit', () => {
    const emitted = new Set(RENDER_REQUIREMENTS);
    const stray = [...new Set(RENDER_CASES.flatMap((entry) => [].concat(entry.evidenceFor)))]
      .filter((id) => !emitted.has(id))
      .sort();
    expect(stray, 'a case claims evidence for an identifier no branch returns').toEqual([]);
  });
});
