// The host-call guards (F-86): a host that throws from recordEvent or announce is defective
// (CHANNEL-015), and a widget survives it with a warning rather than an exception out of a
// learner's handler.

import { afterEach, describe, expect, it, vi } from 'vitest';

import { recordScoredAttempt } from '../src/attempts.js';
import { announceOrWarn, beginAttempt, recordEventOrWarn } from '../src/state.js';

afterEach(() => vi.restoreAllMocks());

const boom = () => {
  throw new Error('boom');
};

describe('recordEventOrWarn and announceOrWarn', () => {
  it('hand the call to the host and warn nothing when it returns', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const recordEvent = vi.fn();
    const announce = vi.fn();
    recordEventOrWarn({ recordEvent }, { verb: 'progress.changed', payload: {} }, '[x]');
    announceOrWarn({ announce }, 'Done.', '[x]');
    expect(recordEvent).toHaveBeenCalledWith({ verb: 'progress.changed', payload: {} });
    expect(announce).toHaveBeenCalledWith('Done.');
    expect(warn).not.toHaveBeenCalled();
  });

  it('turn a throw into one warning with the exact sentence', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(() =>
      recordEventOrWarn({ recordEvent: boom }, { verb: 'item.responded', payload: {} }, '[x]'),
    ).not.toThrow();
    expect(() => announceOrWarn({ announce: boom }, 'Done.', '[x]')).not.toThrow();
    expect(warn.mock.calls.map(([line]) => line)).toEqual([
      '[x] The host recordEvent service threw rather than returning; the interaction completed and the "item.responded" event was dropped. This is a host defect (CHANNEL-015): Error: boom',
      '[x] The host announce service threw rather than returning; the interaction completed and the announcement was dropped. This is a host defect (CHANNEL-015): Error: boom',
    ]);
  });

  it('default the prefix, and do nothing without services', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    recordEventOrWarn({ recordEvent: boom }, { verb: 'v', payload: {} });
    expect(warn.mock.calls[0][0].startsWith('[@webnubs/widget-base] ')).toBe(true);
    expect(() => recordEventOrWarn(undefined, { verb: 'v', payload: {} })).not.toThrow();
    expect(() => announceOrWarn(undefined, 'x')).not.toThrow();
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe('beginAttempt survives a throwing host', () => {
  it('sets the flag first, calls once, warns once, and never calls again', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const recordEvent = vi.fn(boom);
    const target = { attemptUnderway: false };
    expect(beginAttempt(target, { recordEvent }, '[x]')).toBe(true);
    expect(beginAttempt(target, { recordEvent }, '[x]')).toBe(false);
    expect(target.attemptUnderway).toBe(true);
    expect(recordEvent).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('"attempt.started" event was dropped');
  });
});

describe('recordScoredAttempt survives a throwing host', () => {
  it('attempts every event and the announcement, in order, whichever throws', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const calls = [];
    const services = {
      recordEvent(event) {
        calls.push(event.verb);
        throw new Error('boom');
      },
      announce(text) {
        calls.push(`announce:${text}`);
        throw new Error('boom');
      },
    };
    const item = (itemId) => ({ itemId, itemKind: 'choice', response: 'a', judgement: 'correct' });
    expect(() =>
      recordScoredAttempt(
        services,
        [item('a'), item('b')],
        { score: 1, complete: true, summary: 'All right.' },
        '[x]',
      ),
    ).not.toThrow();
    expect(calls).toEqual([
      'item.responded',
      'item.responded',
      'result.scored',
      'announce:All right.',
    ]);
    expect(warn).toHaveBeenCalledTimes(4);
  });
});
