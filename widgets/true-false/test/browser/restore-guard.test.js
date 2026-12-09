// F-87 and F-86 in webnubs-true-false: a move during the first read still restores, and a host
// that throws from recordEvent or announce costs a warning, never the learner's work.

import { afterEach, describe, expect, test, vi } from 'vitest';
import { suggestedTagName } from '../../src/index.js';
import {
  VALID,
  check,
  checkedStates,
  choose,
  mount,
  recordingHost,
  settle,
  teardown,
} from './fixture.js';

afterEach(teardown);

describe('F-87', () => {
  test('a nub moved while its first read was pending restores', async () => {
    const first = recordingHost();
    const before = await mount(VALID);
    await choose(before, 0);
    const stored = first.stored;
    teardown();

    const options = { read: 'never', stored };
    const host = recordingHost(options);
    const element = await mount(VALID, {}, { deadlineMs: 60_000 });
    expect(host.reads).toHaveLength(1);

    options.read = undefined;
    document.body.append(element);
    await settle(element);

    expect(host.reads).toHaveLength(2);
    expect(checkedStates(element)).toEqual(['true', 'false']);
  });
});

describe('F-86', () => {
  test('checking with no answer survives a throwing announce', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const host = recordingHost({ announceThrows: true });
    const element = await mount(VALID);

    await check(element);

    expect(host.announcements).toHaveLength(1);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(`[${suggestedTagName}] The host announce service threw`),
    );
  });

  test('choosing and checking survive a throwing recordEvent, and the work is saved', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const host = recordingHost({ recordEventThrows: true, announceThrows: true });
    const element = await mount(VALID);

    await choose(element, 0);
    await check(element);

    expect(host.writes.length).toBeGreaterThan(0);
    expect(host.stored.payload.checked).toBe(true);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(`[${suggestedTagName}] The host recordEvent service threw`),
    );
  });
});
