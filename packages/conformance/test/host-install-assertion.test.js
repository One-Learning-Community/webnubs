// Five verdicts, in a fixed order, from one adapter. The cases are built so each verdict
// is attributable: a host that installs tampered bytes fails INTEGRITY-002 and nothing
// else, and a host that installs a digest it cannot compute fails INTEGRITY-003 and nothing
// else.
//
// THE CANTTELL CASES ARE THE ONES WORTH READING. A host with no install adapter, and a host
// whose adapter crashed, both produce cantTell — never pass. See the header of
// src/host-tier/adapter.js.
//
// WHAT IS HERE AND WHAT IS NOT. This file tests the assertion's own BRANCHING with inline
// `node -e` rigs — identifier order, the null branch, the fault branch, and each verdict's
// three ways out. The observed `fail`s that carry MIGRATE-010's and ENVELOPE-017's claims come
// from a real subprocess, fixtures/wrong-host/install-adapter.js, driven by
// test/host-wrong-adapters.test.js. src/host-tier/install.js's header records that the three
// INTEGRITY identifiers still have only the inline demonstration, that the retrofit is
// deferred, and why the difference matters.
import { describe, expect, it } from 'vitest';
import { INSTALL_REQUIREMENTS, assertInstallVerification } from '../src/host-tier/install.js';
import { INSTALL_CASES, SECOND_MODULE_DIGEST } from '../src/host-tier/cases.js';
import { callAdapter } from '../src/host-tier/adapter.js';

const script = (body) => ({
  command: [process.execPath, '-e', body],
  cwd: null,
  timeoutMs: 10_000,
});

/** An adapter that answers `outcome` for every case. */
const always = (outcome) =>
  script(
    'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>process.stdout.write(' +
      `JSON.stringify({outcome:${JSON.stringify(outcome)},report:"x"})))`,
  );

/**
 * A conformant adapter, which genuinely verifies rather than pattern-matching the corpus.
 *
 * It has to be real. A stub that recognised the planted cases by their shape would pass
 * this assertion while proving nothing about whether the assertion can tell verification
 * from refusal — and the assertion is the thing under test here, not the stub.
 *
 * `node -e` runs CommonJS, so `require` is available.
 */
const conformant = script(
  'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{' +
    'const c=require("node:crypto"),r=JSON.parse(s);' +
    'const ok=r.modules.every(m=>{const i=String(m.integrity),d=i.indexOf("-");' +
    'if(d<1)return false;const a=i.slice(0,d);' +
    'if(!["sha256","sha384","sha512"].includes(a))return false;' +
    'const b=Buffer.from(String(m.url).split("base64,")[1]||"","base64");' +
    'return c.createHash(a).update(b).digest("base64")===i.slice(d+1)});' +
    'process.stdout.write(JSON.stringify(ok?{outcome:"installed"}:' +
    '{outcome:"rejected",report:"digest mismatch"}))})',
);

const byId = (results) => Object.fromEntries(results.map((r) => [r.requirementId, r]));

describe('assertInstallVerification', () => {
  it('returns exactly the five identifiers, in order, whatever happens', async () => {
    const results = await assertInstallVerification(null);
    expect(results.map((r) => r.requirementId)).toEqual([...INSTALL_REQUIREMENTS]);
    expect(results).toHaveLength(5);
  });

  it('reports cantTell — never pass — when the host declares no install adapter', async () => {
    const results = await assertInstallVerification(null);
    for (const result of results) {
      expect(result.outcome).toBe('cantTell');
      expect(result.detail).toContain('install');
    }
  });

  it('reports cantTell — never pass — when the adapter crashes', async () => {
    const results = await assertInstallVerification(script('process.exit(7)'));
    for (const result of results) expect(result.outcome).toBe('cantTell');
    expect(results).toHaveLength(5);
  });

  it('fails a host that installs everything it is given', async () => {
    const results = byId(await assertInstallVerification(always('installed')));
    expect(results['INTEGRITY-002'].outcome).toBe('fail');
    expect(results['INTEGRITY-003'].outcome).toBe('fail');
  });

  it('fails a host that rejects even the well-formed install', async () => {
    const results = byId(await assertInstallVerification(always('rejected')));
    expect(results['INTEGRITY-001'].outcome).toBe('fail');
    expect(results['INTEGRITY-001'].detail).toContain('matching');
  });

  it('passes a host that installs the good case and rejects every planted one', async () => {
    const results = byId(await assertInstallVerification(conformant));
    for (const id of INSTALL_REQUIREMENTS) {
      expect(results[id].outcome, `${id}: ${results[id].detail}`).toBe('pass');
    }
  });

  // ── THE TWO RIDERS, EACH IN ALL THREE OF ITS DIRECTIONS ──
  //
  // Both take INTEGRITY-002's three-branch shape, and the middle branch is the one an
  // implementation loses first: a rejection that says nothing is still a rejection, so a host
  // that drops its report keeps answering "no" and stops being usable.
  it('fails MIGRATE-010 when the records entry point is installed unverified', async () => {
    const results = byId(await assertInstallVerification(always('installed')));
    expect(results['MIGRATE-010'].outcome).toBe('fail');
    expect(results['MIGRATE-010'].detail).toContain('silent');
  });

  it('fails ENVELOPE-017 when the one-origin pair is installed unverified', async () => {
    const results = byId(await assertInstallVerification(always('installed')));
    expect(results['ENVELOPE-017'].outcome).toBe('fail');
    expect(results['ENVELOPE-017'].detail).toContain('origin');
  });

  // ── THE PER-COMMAND VOCABULARY, WHICH WAS READ AS A REJECTION ──
  //
  // Review finding WR-02. `accepted` defined `installed` and read everything else as the
  // rejection, so a host answering `migrated` — the `migrate` command's word — to an
  // `install` request collected INTEGRITY-002, INTEGRITY-003, MIGRATE-010 and ENVELOPE-017
  // as verdicts for rejections it never made. The branch it belongs in is the one already
  // here: a broken adapter and a host that refuses an install are different answers, and so
  // is a host answering a question nobody asked.
  it('reports cantTell — never pass — when the host answers outside the install vocabulary', async () => {
    const results = await assertInstallVerification(always('migrated'));
    for (const result of results) {
      expect(result.outcome, `${result.requirementId}: ${result.detail}`).toBe('cantTell');
    }
    expect(results).toHaveLength(5);
    // The outcome the host said and the case that produced it both reach the operator.
    expect(results[0].detail).toContain('migrated');
    expect(results[0].detail).toContain('matching-digest');
  });

  it('keeps grading a host that answers IN vocabulary, in both directions', async () => {
    // THE IN-VOCABULARY CONTROL, and the positive control inside it. `installed` and
    // `rejected` are what this command may answer; tightening the vocabulary must not turn
    // either into a fault. A host that installs everything still FAILS INTEGRITY-002, and a
    // host that rejects everything still FAILS INTEGRITY-001 — which is the guarantee
    // install.js's header records about a host incapable of installing anything.
    const installing = byId(await assertInstallVerification(always('installed')));
    expect(installing['INTEGRITY-002'].outcome, installing['INTEGRITY-002'].detail).toBe('fail');
    const refusing = byId(await assertInstallVerification(always('rejected')));
    expect(refusing['INTEGRITY-001'].outcome, refusing['INTEGRITY-001'].detail).toBe('fail');
  });

  it('fails both riders DIFFERENTLY when the host rejects and reports nothing', async () => {
    // Not the same fail as installing it. A host here is refusing correctly and telling
    // nobody, which is an outage with no explanation attached — and for these two it is an
    // outage an administrator has no route to diagnose, because the manifest looks fine and
    // the origin is one they trust.
    //
    // THE CONTROL COMES FIRST, because without it this test would pass against a branch that
    // failed every rejection. A host that refuses with SOMETHING to say passes both riders —
    // so what the branch below grades is the report, not the refusal.
    const reported = byId(await assertInstallVerification(always('rejected')));
    expect(reported['MIGRATE-010'].outcome, reported['MIGRATE-010'].detail).toBe('pass');
    expect(reported['ENVELOPE-017'].outcome, reported['ENVELOPE-017'].detail).toBe('pass');

    const silent = byId(
      await assertInstallVerification(
        script(
          'process.stdin.resume();process.stdin.on("end",()=>process.stdout.write(' +
            'JSON.stringify({outcome:"rejected",report:"   "})))',
        ),
      ),
    );
    expect(silent['MIGRATE-010'].outcome).toBe('fail');
    expect(silent['MIGRATE-010'].detail).toContain('reported nothing');
    expect(silent['ENVELOPE-017'].outcome).toBe('fail');
    expect(silent['ENVELOPE-017'].detail).toContain('reported nothing');
  });
});

describe('the install corpus', () => {
  it('gives every one of the five identifiers a case that is evidence for it', () => {
    const named = new Set(INSTALL_CASES.flatMap((entry) => [].concat(entry.evidenceFor)));
    expect(INSTALL_REQUIREMENTS.filter((id) => !named.has(id))).toEqual([]);
  });

  it('names no identifier the assertion does not emit', () => {
    const emitted = new Set(INSTALL_REQUIREMENTS);
    const stray = [...new Set(INSTALL_CASES.flatMap((entry) => [].concat(entry.evidenceFor)))]
      .filter((id) => !emitted.has(id))
      .sort();
    expect(stray, 'a case claims evidence for an identifier no branch returns').toEqual([]);
  });

  it('plants a digest that is a real digest OF THE WRONG ARTEFACT, not a typo', async () => {
    // THE PROPERTY THIS ASSERTS, and it is the difference between a case and a typo: the
    // ENVELOPE-017 case's second module carries the FIRST module's digest — a value the host
    // has already watched verify from the same recorded origin, which is precisely the
    // condition under which origin-as-identity looks like a saving. Correct that one field
    // and a real verifier installs the pair, so the digest is the case's ONLY defect and the
    // case is rejectable for the reason named and for no other.
    const planted = INSTALL_CASES.find((entry) => entry.name === 'one-origin-two-digests');
    const [first, second] = planted.request.modules;
    expect(second.integrity).toBe(first.integrity);
    expect(second.servedFrom).toBe(first.servedFrom);
    expect(second.integrity).not.toBe(`sha384-${SECOND_MODULE_DIGEST}`);

    const corrected = {
      ...planted.request,
      modules: [first, { ...second, integrity: `sha384-${SECOND_MODULE_DIGEST}` }],
    };
    const answer = await callAdapter(conformant, corrected);
    expect(answer.ok, JSON.stringify(answer)).toBe(true);
    expect(answer.response.outcome, JSON.stringify(answer.response)).toBe('installed');
  });

  it('marks the records entry point by role, so a host can build the exemption that fails', () => {
    // MIGRATE-010 is satisfied by verifying UNIFORMLY, so the only way to fail it is to treat
    // the records module as an exception. The case has to be distinguishable from an ordinary
    // planted mismatch for such an exception to have anything to key on.
    const planted = INSTALL_CASES.find((entry) => entry.name === 'records-entry-point-mismatch');
    const roles = planted.request.modules.map((module) => module.role);
    expect(roles).toContain('migration-records');
    expect(roles).toContain('widget-module');
  });
});
