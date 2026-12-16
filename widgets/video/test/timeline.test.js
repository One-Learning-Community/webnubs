import { describe, expect, it } from 'vitest';
import { clampSeek, crossed, fenceAt, formatTime, readTimedSlots } from '../src/timeline.js';

const places = Object.freeze([
  { slotId: 's1', label: 'Check-in', at: 90 },
  { slotId: 's2', label: 'Key terms', at: 250 },
]);

describe('readTimedSlots', () => {
  it('reads a pushed slot list whose every slot carries a time, in order', () => {
    expect(
      readTimedSlots([
        { slotId: 's1', label: 'Check-in', at: 90 },
        { slotId: 's2', label: 'Key terms', at: 250 },
      ]),
    ).toEqual(places);
  });

  it('answers null for something that is not a slot list', () => {
    expect(readTimedSlots(undefined)).toBe(null);
    expect(readTimedSlots([{ label: 'no id', at: 1 }])).toBe(null);
  });

  it('answers untimed when a slot has no time or the times run backwards', () => {
    expect(
      readTimedSlots([
        { slotId: 'a', label: 'A', at: 5 },
        { slotId: 'b', label: 'B' },
      ]),
    ).toBe('untimed');
    expect(
      readTimedSlots([
        { slotId: 'a', label: 'A', at: 90 },
        { slotId: 'b', label: 'B', at: 30 },
      ]),
    ).toBe('untimed');
  });
});

describe('crossed', () => {
  it('names the intermission playback ran over', () => {
    expect(crossed(80, 95, places, new Set(), false)).toEqual(['s1']);
  });

  it('names two intermissions at one moment, in slot order', () => {
    const twins = [
      { slotId: 'a', label: 'A', at: 90 },
      { slotId: 'b', label: 'B', at: 90 },
    ];
    expect(crossed(89, 91, twins, new Set(), false)).toEqual(['a', 'b']);
  });

  it('skips an intermission already shown this session', () => {
    expect(crossed(10, 300, places, new Set(['s1']), false)).toEqual(['s2']);
  });

  it('counts every remaining intermission as crossed when the video ends short of it', () => {
    const late = [{ slotId: 'late', label: 'Late', at: 999 }];
    expect(crossed(290, 300, late, new Set(), true)).toEqual(['late']);
  });

  it('does not count the moment playback started from', () => {
    expect(crossed(90, 95, places, new Set(), false)).toEqual([]);
  });
});

describe('fenceAt', () => {
  it('is the time of the first locked slot', () => {
    expect(fenceAt(places, { s1: true, s2: false })).toBe(250);
  });

  it('is unbounded when nothing is locked, and a slot the map leaves out is open', () => {
    expect(fenceAt(places, {})).toBe(Infinity);
    expect(fenceAt(places, null)).toBe(Infinity);
  });
});

describe('clampSeek', () => {
  it('holds a seek at the fence', () => {
    expect(clampSeek(500, 250)).toBe(250);
    expect(clampSeek(100, 250)).toBe(100);
    expect(clampSeek(-3, 250)).toBe(0);
  });
});

describe('formatTime', () => {
  it('writes seconds as m:ss, and as h:mm:ss from an hour', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(90)).toBe('1:30');
    expect(formatTime(250.9)).toBe('4:10');
    expect(formatTime(3725)).toBe('1:02:05');
  });

  it('writes an unknown or impossible time as 0:00', () => {
    expect(formatTime(null)).toBe('0:00');
    expect(formatTime(Number.NaN)).toBe('0:00');
    expect(formatTime(-4)).toBe('0:00');
  });
});
