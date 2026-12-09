// F-87 and F-86 in webnubs-matching: a move during the first read still restores, a read issued
// for the previous activity lands nowhere, and a host that throws from recordEvent or announce
// costs a warning, never the learner's work.

import { afterEach, describe, expect, test, vi } from 'vitest';
import { suggestedTagName } from '../../src/index.js';
import {
  DISCARD_EVENT,
  PAIRS,
  check,
  entryOf,
  mount,
  pick,
  recordingHost,
  settle,
  slots,
  teardown,
} from './fixture.js';

afterEach(teardown);

/** PAIRS with one answer changed: a different activity key. */
const CHANGED = structuredClone(PAIRS);
CHANGED.pairs[2].answer = 'Barcelona';

/** A record of PAIRS with "Paris" in the first slot. */
async function storedWork() {
  const first = recordingHost();
  const before = await mount(PAIRS);
  await pick(before, 0, entryOf(before, 'Paris'));
  const stored = first.stored;
  teardown();
  return stored;
}

describe('F-87', () => {
  test('a nub moved while its first read was pending restores', async () => {
    const stored = await storedWork();
    const options = { read: 'never', stored };
    const host = recordingHost(options);
    const element = await mount(PAIRS, {}, { deadlineMs: 60_000 });
    expect(host.reads).toHaveLength(1);

    options.read = undefined;
    document.body.append(element);
    await settle(element);

    expect(host.reads).toHaveLength(2);
    expect(slots(element)[0].value).toBe(String(entryOf(element, 'Paris')));
  });
});

describe('a read from before an activity change', () => {
  test('lands nowhere: the old record is reported discarded once, not once per read', async () => {
    const stored = await storedWork();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const reported = [];
    const listener = (event) => reported.push(event.detail.reason);
    document.addEventListener(DISCARD_EVENT, listener);
    try {
      const options = { read: 'held', stored };
      const host = recordingHost(options);
      const element = await mount(PAIRS, {}, { deadlineMs: 60_000 });
      options.read = 'answer';
      element.config = CHANGED;
      await settle(element);
      // The new activity's own read found the old record and discarded it.
      expect(host.reads).toHaveLength(2);
      expect(reported).toHaveLength(1);

      // The first read, issued for the old activity, lands now.
      host.release();
      await settle(element);
      expect(reported).toHaveLength(1);
      expect(slots(element).every((select) => select.value === '')).toBe(true);
    } finally {
      document.removeEventListener(DISCARD_EVENT, listener);
    }
  });
});

describe('F-86', () => {
  test('choosing and checking survive a host whose recordEvent and announce throw, and save', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const host = recordingHost({ recordEventThrows: true, announceThrows: true });
    const element = await mount(PAIRS);

    await pick(element, 0, entryOf(element, 'Paris'));
    await check(element);

    expect(host.stored.payload.checked).toBe(true);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(`[${suggestedTagName}] The host recordEvent service threw`),
    );
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(`[${suggestedTagName}] The host announce service threw`),
    );
  });
});
