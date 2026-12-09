// CHANNEL-014's widget-owned deadline and CHANNEL-013's lifetime, on the state calls (F-18).
//
// A HOST THAT NEVER ANSWERS IS THE CASE A DEADLINE EXISTS FOR: a host that never resolves is
// also a host that never fires a timeout of its own. `stateDeadlineMs` is shortened on the
// case class so the deadline arrives in milliseconds; three of them is the wait, so no
// assertion races the timer. The lifetime cases keep the default deadline, so only the
// element's removal can end the call.

import { afterEach, describe, expect, it, vi } from 'vitest';

import { all, mount, recordingHost, scaleConfig, settle } from './fixture.js';
import { encodeStateValue } from '../../src/state.js';

const DEADLINE_MS = 50;
const DISCARD_EVENT = 'webnubs-state-discarded';
const wait = (ms = DEADLINE_MS * 3) => new Promise((resolve) => setTimeout(resolve, ms));

let host = null;
const mounted = [];
const discards = [];
const onDiscard = (event) => discards.push(event.detail.reason);
document.addEventListener(DISCARD_EVENT, onDiscard);

/** @param {HTMLElement} element */
function track(element) {
  mounted.push(element);
  return element;
}

afterEach(() => {
  vi.restoreAllMocks();
  while (mounted.length > 0) mounted.pop().remove();
  host?.detach();
  host = null;
  discards.length = 0;
});

/**
 * The widget's "not saved" diagnostics for one failure code.
 *
 * @param {import('vitest').MockInstance} warn
 * @param {string} code
 * @returns {string[]}
 */
const notSaved = (warn, code) =>
  warn.mock.calls
    .map(([message]) => String(message))
    .filter((message) =>
      message.startsWith(`[webnubs-rating] Learner state was not saved (${code})`),
    );

/**
 * @param {HTMLElement} element
 * @param {number} index
 */
async function choose(element, index) {
  all(element, 'input[type="radio"]')[index].click();
  await settle(element);
}

describe('the widget-owned deadline (CHANNEL-014, F-18)', () => {
  it('settles a write the host never answers, once, and keeps the answer', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    host = recordingHost({ write: 'never' });
    const element = track(await mount(scaleConfig(), {}, { deadlineMs: DEADLINE_MS }));

    await choose(element, 1);
    expect(host.writes.length).toBe(1);
    const signal = host.writeSignals.at(-1);
    await wait();
    await settle(element);

    expect(signal?.aborted).toBe(true);
    expect(notSaved(warn, 'timeout')).toHaveLength(1);
    expect(element.selectedId).toBe(scaleConfig().points[1].id);
  });

  it('settles a read the host never answers, and the scale still takes an answer', async () => {
    host = recordingHost({ read: 'never' });
    const element = track(await mount(scaleConfig(), {}, { deadlineMs: DEADLINE_MS }));
    expect(host.reads.length).toBe(1);
    const signal = host.readSignals[0];
    await wait();
    await settle(element);

    expect(signal?.aborted).toBe(true);
    await choose(element, 2);
    expect(element.selectedId).toBe(scaleConfig().points[2].id);
    expect(discards).toEqual([]);
  });
});

describe('the widget lifetime (CHANNEL-013, LIFECYCLE-014)', () => {
  it('aborts a pending write when the element is removed, and says it was not saved', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    host = recordingHost({ write: 'never' });
    const element = await mount(scaleConfig());

    await choose(element, 1);
    const signal = host.writeSignals.at(-1);
    element.remove();
    await wait(0);

    expect(signal?.aborted).toBe(true);
    expect(notSaved(warn, 'aborted')).toHaveLength(1);
  });

  it('aborts a pending read when the element is removed, and discards nothing', async () => {
    host = recordingHost({ read: 'never' });
    const element = await mount(scaleConfig());
    const signal = host.readSignals[0];
    element.remove();
    await wait(0);

    expect(signal?.aborted).toBe(true);
    expect(discards).toEqual([]);
  });

  it('restores after being moved while its first read was pending (F-81, the read side)', async () => {
    // A MOVE IS A DISCONNECT AND A CONNECT. The disconnect aborts the pending read; the
    // reconnected element must read again, or the learner meets a blank activity and their
    // first action overwrites the record they came back for. The host answers from here on.
    const options = { read: 'never', stored: encodeStateValue(scaleConfig().points[1].id) };
    host = recordingHost(options);
    const element = track(await mount(scaleConfig()));
    expect(host.reads.length).toBe(1);

    options.read = undefined;
    document.body.append(element);
    await settle(element);

    expect(host.readSignals[0]?.aborted).toBe(true);
    expect(host.reads.length).toBe(2);
    expect(element.selectedId).toBe(scaleConfig().points[1].id);
  });
});
