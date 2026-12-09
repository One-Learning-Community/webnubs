// The commit policy as a stated decision with a counter behind it.
//
// Commit is documented as OPTIONAL in this target — a platform may persist on every write —
// so an adapter's commit behaviour is not derivable from the specification and will
// otherwise settle into a habit. Two habits are available and both are wrong. Committing
// nowhere loses the learner's score on an unexpected unload, which several platforms will do
// because they do not persist per write. Committing everywhere costs a synchronous round
// trip per click on a long question, and that one is visible to the learner as input lag.
//
// So the policy is written down and asserted here: commit after the score, after every state
// write, and before the end — and NOT after an item response.

import { describe, expect, it } from 'vitest';

import { createFakeScorm12Api } from './fake-api.js';
import { createScorm12Adapter } from '../src/index.js';

const CONTENT_INSTANCE = 'instance-1';
const SCOPE = { widgetId: 'mcq-1' };

function build() {
  const api = createFakeScorm12Api();
  const adapter = createScorm12Adapter({
    startWindow: { API: api },
    contentInstanceId: CONTENT_INSTANCE,
    passThreshold: 0.6,
    logger: { error: () => {}, warn: () => {}, info: () => {} },
  });
  return { api, adapter };
}

const responded = (itemId) => ({
  verb: 'item.responded',
  payload: { itemId, itemKind: 'choice', response: ['a'], judgement: 'correct' },
});

describe('the commit policy', () => {
  it('commits after the score write', () => {
    const { api, adapter } = build();
    const before = api.commits();

    adapter.recordEvent({ verb: 'result.scored', payload: { score: 0.75, complete: true } });

    expect(api.commits()).toBe(before + 1);
  });

  it('commits AFTER the score, not before it — order, not merely presence', () => {
    const { api, adapter } = build();

    adapter.recordEvent({ verb: 'result.scored', payload: { score: 0.75, complete: true } });

    const kinds = api.calls.map(([kind, element]) => `${kind}:${element ?? ''}`);
    const scoreWrite = kinds.indexOf('set:cmi.core.score.raw');
    const commit = kinds.lastIndexOf('commit:');
    expect(scoreWrite).toBeGreaterThanOrEqual(0);
    expect(commit).toBeGreaterThan(scoreWrite);
  });

  it('commits after every state write', () => {
    const { api, adapter } = build();
    const before = api.commits();

    expect(adapter.writeState(SCOPE, { chosen: ['a'] })).toEqual({ ok: true });
    expect(api.commits()).toBe(before + 1);

    expect(adapter.writeState(SCOPE, { chosen: ['b'] })).toEqual({ ok: true });
    expect(api.commits()).toBe(before + 2);
  });

  it('does NOT commit after item responses, however many arrive', () => {
    // The counter is the assertion because the cost is invisible in the output: an adapter
    // that committed per response produces identical stored data and a different feel.
    const { api, adapter } = build();
    const before = api.commits();

    for (let n = 0; n < 40; n += 1) adapter.recordEvent(responded(`q${n}`));

    expect(api.commits()).toBe(before);
  });

  it('did write those responses, so the case above is about commits and not about doing nothing', () => {
    // Anti-vacuity. An adapter that ignored `item.responded` entirely would also commit
    // zero times.
    const { api, adapter } = build();

    for (let n = 0; n < 40; n += 1) adapter.recordEvent(responded(`q${n}`));

    const written = api.calls.filter(
      ([kind, element]) => kind === 'set' && String(element).startsWith('cmi.interactions.'),
    );
    expect(written.length).toBeGreaterThanOrEqual(40);
  });

  it('commits before the terminating call', () => {
    const { api, adapter } = build();
    adapter.writeState(SCOPE, { chosen: ['a'] });
    const before = api.commits();

    adapter.finish();

    expect(api.commits()).toBe(before + 1);

    const kinds = api.calls.map(([kind]) => kind);
    expect(kinds.lastIndexOf('commit')).toBeLessThan(kinds.lastIndexOf('finish'));
  });

  it('writes the exit value before the terminating call when state was stored', () => {
    // Several platforms treat the next launch as a new attempt and discard the suspend data
    // without this, so its absence silently throws away the learner's resumable work at the
    // moment they come back to it.
    const { api, adapter } = build();
    adapter.writeState(SCOPE, { chosen: ['a'] });

    adapter.finish();

    const kinds = api.calls.map(([kind, element]) => `${kind}:${element ?? ''}`);
    const exitWrite = kinds.indexOf('set:cmi.core.exit');
    expect(exitWrite).toBeGreaterThanOrEqual(0);
    expect(exitWrite).toBeLessThan(kinds.lastIndexOf('finish:'));
    expect(api.store.get('cmi.core.exit')).toBe('suspend');
  });

  it('does not write the exit value when no state was stored', () => {
    const { api, adapter } = build();

    adapter.finish();

    expect(api.store.has('cmi.core.exit')).toBe(false);
  });

  it('terminates once, however many times it is asked to', () => {
    // An unload path can fire more than once, and a second terminating call is an error on
    // every platform.
    const { api, adapter } = build();

    adapter.finish();
    adapter.finish();
    adapter.finish();

    expect(api.calls.filter(([kind]) => kind === 'finish')).toHaveLength(1);
  });

  it('adds up across a whole session, so the parts cannot pass while the total is wrong', () => {
    const { api, adapter } = build();

    adapter.recordEvent({ verb: 'attempt.started', payload: {} }); // no commit
    for (let n = 0; n < 5; n += 1) adapter.recordEvent(responded(`q${n}`)); // no commit
    adapter.writeState(SCOPE, { chosen: ['a'] }); // 1
    adapter.recordEvent({ verb: 'result.scored', payload: { score: 1, complete: true } }); // 2
    adapter.writeState(SCOPE, { chosen: ['a', 'b'] }); // 3
    adapter.finish(); // 4

    expect(api.commits()).toBe(4);
  });
});
