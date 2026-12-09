// ENVELOPE-011 keys learner state by the TUPLE (contentInstanceId, widgetId). ENVELOPE-012
// forbids keying by widgetId alone. The two are one observation: mount the same widgetId
// under two different content instances, write distinct values, and read them back.
//
// A host that gets this wrong shows a learner the answers they gave in a different piece of
// content. It is silent, it is attributed to "the quiz being weird", and it is exactly the
// class of host defect this phase exists to make visible.
import { describe, expect, it } from 'vitest';
import {
  KEYING_REQUIREMENTS,
  OPERATOR_REQUIREMENTS,
  assertHostStateKeying,
  assertOperatorRecord,
} from '../src/host-tier/keying.js';

const record = (instance, priorRead, readBack = { marker: instance }) => ({
  done: true,
  observations: [
    {
      id: 'ENVELOPE-KEYING-READBACK',
      ok: null,
      detail: JSON.stringify({ written: { marker: instance }, priorRead, readBack }),
    },
  ],
});

const byId = (results) => Object.fromEntries(results.map((r) => [r.requirementId, r]));

describe('assertHostStateKeying', () => {
  it('returns exactly the two identifiers in order', () => {
    const results = assertHostStateKeying(record('a', null), record('b', null));
    expect(results.map((r) => r.requirementId)).toEqual([...KEYING_REQUIREMENTS]);
  });

  it('passes when the second instance saw nothing of the first before writing', () => {
    const results = byId(assertHostStateKeying(record('alpha', null), record('beta', null)));
    expect(results['ENVELOPE-011'].outcome).toBe('pass');
    expect(results['ENVELOPE-012'].outcome).toBe('pass');
  });

  it('fails both when the second instance saw the first instance value before writing', () => {
    const results = byId(
      assertHostStateKeying(record('alpha', null), record('beta', { marker: 'alpha' })),
    );
    expect(results['ENVELOPE-012'].outcome).toBe('fail');
    expect(results['ENVELOPE-012'].detail).toContain('alpha');
    expect(results['ENVELOPE-011'].outcome).toBe('fail');
  });

  it('reports cantTell when either page never reached the probe', () => {
    const results = assertHostStateKeying({ done: false, observations: [] }, record('b', null));
    expect(results.every((r) => r.outcome === 'cantTell')).toBe(true);
  });
});

describe('assertOperatorRecord', () => {
  const script = (body) => ({
    command: [process.execPath, '-e', body],
    cwd: null,
    timeoutMs: 10_000,
  });

  // THIS CASE PINS THE REDUCTION, so that restoring the dropped identifier has to be
  // deliberate. It was in this list while `runHostSuite` supplied `discardReported: false` as
  // a literal, which made it a permanent cantTell the coverage gate counted as asserted; see
  // STATE-007's argument in `keying.js`, above `OPERATOR_REQUIREMENTS`, for what would bring
  // it back. Written as an equality rather than a length, because a list that stayed at one
  // member and changed WHICH member would pass a length check without anybody noticing.
  it('grades exactly one identifier, and it is STATE-018', () => {
    expect([...OPERATOR_REQUIREMENTS]).toEqual(['STATE-018']);
  });

  it('reports cantTell when the host exposes no operator log', async () => {
    const results = await assertOperatorRecord(null, { writeFailed: true });
    expect(results.map((r) => r.requirementId)).toEqual([...OPERATOR_REQUIREMENTS]);
    for (const result of results) expect(result.outcome).toBe('cantTell');
  });

  // The log also holds a `state-discard` record here, and nothing grades it. That is the
  // point: the request still asks for the kind, so a host writing it needs no change on the
  // day a probe makes a discard observable, and an ungraded kind in the answer must not
  // disturb the verdict that is graded.
  it('passes when the log holds a record of the failed write', async () => {
    const adapter = script(
      'process.stdin.resume();process.stdin.on("end",()=>process.stdout.write(JSON.stringify(' +
        '{outcome:"records",records:[{kind:"state-discard",detail:"x"},' +
        '{kind:"state-write-failed",detail:"y"}]})))',
    );
    const results = byId(await assertOperatorRecord(adapter, { writeFailed: true }));
    expect(results['STATE-018'].outcome).toBe('pass');
    expect(Object.keys(results)).toEqual(['STATE-018']);
  });

  it('fails when the run produced a failed write the log does not hold', async () => {
    const adapter = script(
      'process.stdin.resume();process.stdin.on("end",()=>process.stdout.write(' +
        'JSON.stringify({outcome:"records",records:[]})))',
    );
    const results = byId(await assertOperatorRecord(adapter, { writeFailed: true }));
    expect(results['STATE-018'].outcome).toBe('fail');
  });

  it('reports cantTell when the run produced no failed write for the log to hold', async () => {
    const adapter = script(
      'process.stdin.resume();process.stdin.on("end",()=>process.stdout.write(' +
        'JSON.stringify({outcome:"records",records:[]})))',
    );
    const results = byId(await assertOperatorRecord(adapter, { writeFailed: false }));
    expect(results['STATE-018'].outcome).toBe('cantTell');
  });

  it('reports cantTell — not fail — when the operator-log adapter crashes', async () => {
    const results = await assertOperatorRecord(script('process.exit(4)'), { writeFailed: true });
    for (const result of results) expect(result.outcome).toBe('cantTell');
  });
});
