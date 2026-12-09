// F-87 and F-86 in the MCQ: a move during the first read still restores, and a host that
// throws from recordEvent or announce costs a warning, never the learner's answer.

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  all,
  chosenIndexes,
  mount,
  one,
  recordingHost,
  settle,
  singleAnswerConfig,
} from './fixture.js';

let host = null;
const mounted = [];
afterEach(() => {
  vi.restoreAllMocks();
  while (mounted.length > 0) mounted.pop().remove();
  host?.detach();
  host = null;
});

/** @param {HTMLElement} element */
function track(element) {
  mounted.push(element);
  return element;
}

describe('F-87', () => {
  it('restores after being moved while its first read was pending', async () => {
    const config = singleAnswerConfig();
    host = recordingHost();
    const first = track(await mount(config));
    all(first, '.option')[1].click();
    await settle(first);
    const stored = host.stored;
    first.remove();
    mounted.pop();
    host.detach();

    const options = { read: 'never', stored };
    host = recordingHost(options);
    const element = track(await mount(config, {}, { deadlineMs: 60_000 }));
    expect(host.reads.length).toBe(1);

    options.read = undefined;
    document.body.append(element);
    await settle(element);

    expect(host.reads.length).toBe(2);
    expect(chosenIndexes(element)).toEqual([1]);
  });
});

describe('F-86', () => {
  it('a choice and a submission survive a host whose recordEvent and announce throw', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    host = recordingHost({ recordEventThrows: true, announceThrows: true });
    const element = track(await mount(singleAnswerConfig()));

    all(element, '.option')[0].click();
    await settle(element);
    one(element, '.submit').click();
    await settle(element);

    expect(chosenIndexes(element)).toEqual([0]);
    expect(one(element, '.feedback')).not.toBeNull();
    expect(host.writes.length).toBeGreaterThan(0);
    expect(
      warn.mock.calls.some(([line]) => String(line).startsWith('[webnubs-mcq] The host')),
    ).toBe(true);
  });
});
