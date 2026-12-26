// What the widget does with a stored record. Each good record is built with the encoder in
// `src/state.js`, seeded into the recording host, and the visible state is read off the mounted
// element: which options are chosen, whether the verdict is showing, which attempt the counter
// names, and whether the options still answer.
//
// THE RECORD IS `{stateVersion: 1, payload: {s?, a, d?, h?}}`: the chosen ids, the attempt
// number, a `1` once the attempt was committed, and the retained score under the keep-the-best
// policy only. The flat `{v: 1, s?, a, d?, h?}` record an earlier version wrote is not read any
// more: it is discarded whole and the learner starts clean.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeState } from '../../src/state.js';
import {
  DISCARD_EVENT,
  all,
  chosenIndexes,
  mount,
  multipleAnswerConfig,
  one,
  recordingHost,
  singleAnswerConfig,
} from './fixture.js';

let host = null;
const mounted = [];
const discards = [];
const onDiscard = (event) => discards.push(event.detail.reason);
document.addEventListener(DISCARD_EVENT, onDiscard);

beforeEach(() => {
  host = recordingHost();
});

afterEach(() => {
  host?.detach();
  host = null;
  discards.length = 0;
  vi.restoreAllMocks();
  while (mounted.length > 0) mounted.pop().remove();
});

const track = (element) => {
  mounted.push(element);
  return element;
};

const ariaDisabled = (element) =>
  all(element, '.option').map((option) => option.getAttribute('aria-disabled'));

describe('records the widget has saved', () => {
  it('restores a multiple-answer selection that was not committed, silently', async () => {
    const config = multipleAnswerConfig({ maxAttempts: 3 });
    host.stored = encodeState({ selectedIds: ['a', 'c'], attempt: 1 }, 'highest');
    expect(host.stored).toEqual({ stateVersion: 1, payload: { s: ['a', 'c'], a: 1 } });

    const element = track(await mount(config));

    expect(chosenIndexes(element)).toEqual([0, 2]);
    expect(one(element, '.feedback')).toBeNull();
    expect(one(element, '.submit')).not.toBeNull();
    expect(ariaDisabled(element)).toEqual(['false', 'false', 'false', 'false']);
    expect(one(element, '.meta').textContent).toContain('Attempt 1 of 3');
    expect(host.events).toEqual([]);
    expect(host.announcements).toEqual([]);
    expect(host.writes).toEqual([]);
    expect(discards).toEqual([]);
  });

  it('restores a committed multiple-answer attempt with its verdict and a closed group', async () => {
    const config = multipleAnswerConfig({ passThreshold: 0.5, maxAttempts: 3 });
    host.stored = encodeState(
      { selectedIds: ['a', 'b'], attempt: 1, scored: true, retainedScore: 1 },
      'highest',
    );
    expect(host.stored).toEqual({ stateVersion: 1, payload: { s: ['a', 'b'], a: 1, d: 1, h: 1 } });

    const element = track(await mount(config));

    expect(chosenIndexes(element)).toEqual([0, 1]);
    expect(one(element, '.verdict').textContent.trim()).toBe('Passed');
    expect(one(element, '.score-line').textContent.trim()).toBe('2 of 2 correct');
    expect(ariaDisabled(element)).toEqual(['true', 'true', 'true', 'true']);
    expect(one(element, '.retry')).not.toBeNull();
    expect(one(element, '.meta').textContent).toContain('Attempt 1 of 3');
    expect(host.events).toEqual([]);
    expect(host.announcements).toEqual([]);
    expect(discards).toEqual([]);
  });

  it('restores a checked single-answer attempt that failed', async () => {
    const config = singleAnswerConfig({ passThreshold: 1, maxAttempts: 2 });
    host.stored = encodeState(
      { selectedIds: ['b'], attempt: 2, scored: true, retainedScore: 0 },
      'highest',
    );
    expect(host.stored).toEqual({ stateVersion: 1, payload: { s: ['b'], a: 2, d: 1, h: 0 } });

    const element = track(await mount(config));

    expect(chosenIndexes(element)).toEqual([1]);
    expect(one(element, '.verdict').textContent.trim()).toBe('Not passed');
    expect(one(element, '.score-line').textContent.trim()).toBe('0 of 1 correct');
    expect(ariaDisabled(element)).toEqual(['true', 'true', 'true']);
    expect(one(element, '.meta').textContent).toContain('Attempt 2 of 2');
    // The last attempt is spent: no retry control is left.
    expect(one(element, '.retry')).toBeNull();
    expect(discards).toEqual([]);
  });

  it('restores a checked single-answer attempt written under the keep-the-latest policy', async () => {
    // Under `latest` the record carries no retained score; the verdict is recomputed.
    const config = singleAnswerConfig({ scorePolicy: 'latest', passThreshold: 1 });
    host.stored = encodeState(
      { selectedIds: ['a'], attempt: 1, scored: true, retainedScore: 1 },
      'latest',
    );
    expect(host.stored).toEqual({ stateVersion: 1, payload: { s: ['a'], a: 1, d: 1 } });

    const element = track(await mount(config));

    expect(chosenIndexes(element)).toEqual([0]);
    expect(one(element, '.verdict').textContent.trim()).toBe('Passed');
    expect(one(element, '.retry')).not.toBeNull();
    expect(discards).toEqual([]);
  });

  it('restores a retry that the learner has not acted in yet, as a fresh attempt', async () => {
    const config = singleAnswerConfig({ maxAttempts: 3 });
    host.stored = encodeState({ selectedIds: [], attempt: 2, retainedScore: 0.5 }, 'highest');
    expect(host.stored).toEqual({ stateVersion: 1, payload: { a: 2, h: 0.5 } });

    const element = track(await mount(config));

    expect(chosenIndexes(element)).toEqual([]);
    expect(one(element, '.feedback')).toBeNull();
    expect(one(element, '.meta').textContent).toContain('Attempt 2 of 3');
    expect(discards).toEqual([]);
  });

  it('shows a clean question when nothing was saved', async () => {
    const element = track(await mount(multipleAnswerConfig({ maxAttempts: 3 })));
    expect(chosenIndexes(element)).toEqual([]);
    expect(one(element, '.meta').textContent).toContain('Attempt 1 of 3');
    expect(discards).toEqual([]);
  });

  const stored = (payload, stateVersion = 1) => ({ stateVersion, payload });
  const discarded = [
    ['an option the content does not have', stored({ s: ['a', 'gone'], a: 1 }), 'unknown-option'],
    ['a version this widget does not know', stored({ s: ['a'], a: 1 }, 999), 'unknown-version'],
    ['a key it never wrote', stored({ s: ['a'], a: 1, extra: true }), 'uninterpretable'],
    ['a commit flag that is not 1', stored({ s: ['a'], a: 1, d: 0 }), 'uninterpretable'],
    ['an attempt number below 1', stored({ s: ['a'], a: 0 }), 'uninterpretable'],
    ['a selection naming one option twice', stored({ s: ['a', 'a'], a: 1 }), 'uninterpretable'],
    ['a retained score above 1', stored({ a: 1, h: 2 }), 'uninterpretable'],
    ['a record that is not an object', 'a b c', 'uninterpretable'],
    // The flat record of an earlier version: every field valid then, discarded whole now.
    ['the earlier flat record, uncommitted', { v: 1, s: ['a', 'c'], a: 1 }, 'uninterpretable'],
    [
      'the earlier flat record, committed',
      { v: 1, s: ['a', 'b'], a: 1, d: 1, h: 1 },
      'uninterpretable',
    ],
    ['the earlier flat record with no selection', { v: 1, a: 2, h: 0.5 }, 'uninterpretable'],
  ];
  for (const [name, record, reason] of discarded) {
    it(`discards ${name} and starts clean`, async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      host.stored = record;
      const element = track(await mount(multipleAnswerConfig({ maxAttempts: 3 })));

      expect(chosenIndexes(element)).toEqual([]);
      expect(one(element, '.feedback')).toBeNull();
      expect(one(element, '.meta').textContent).toContain('Attempt 1 of 3');
      expect(discards).toEqual([reason]);
      expect(warn).toHaveBeenCalledOnce();
      expect(String(warn.mock.calls[0][0])).toContain(`(${reason})`);
    });
  }
});
