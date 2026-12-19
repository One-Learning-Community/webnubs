import { describe, expect, it } from 'vitest';
import { clampSeek, crossed, fenceAt, formatTime, readTimedSlots } from '../src/timeline.js';

const places = Object.freeze([
  { slotId: 's1', label: 'Check-in', at: 90 },
  { slotId: 's2', label: 'Key terms', at: 250 },
]);

describe('readTimedSlots', () => {
  const pushed = [
    { slotId: 's1', label: 'Check-in' },
    { slotId: 's2', label: 'Key terms' },
  ];

  it('takes each slot\'s time from the settings and its label from the pushed slot', () => {
    expect(
      readTimedSlots(pushed, [
        { at: 90, slot: 's1' },
        { at: 250, slot: 's2' },
      ]),
    ).toEqual(places);
  });

  it('pauses by time even when the settings list another order', () => {
    expect(
      readTimedSlots(pushed, [
        { at: 250, slot: 's2' },
        { at: 90, slot: 's1' },
      ]),
    ).toEqual(places);
  });

  it('keeps slots at one moment in slot order', () => {
    const read = readTimedSlots(pushed, [
      { at: 45, slot: 's2' },
      { at: 45, slot: 's1' },
    ]);
    expect(Array.isArray(read) && read.map((place) => place.slotId)).toEqual(['s1', 's2']);
  });

  it('answers null for something that is not a slot list', () => {
    expect(readTimedSlots(undefined, [])).toBe(null);
    expect(readTimedSlots([{ label: 'no id' }], [])).toBe(null);
  });

  it('answers untimed when a pushed slot has no usable time in the settings', () => {
    expect(readTimedSlots(pushed, [{ at: 5, slot: 's1' }])).toBe('untimed');
    expect(readTimedSlots(pushed, [{ at: 5, slot: 's1' }, { at: -1, slot: 's2' }])).toBe('untimed');
    expect(readTimedSlots(pushed, 'nonsense')).toBe('untimed');
  });

  it('ignores a time for a slot the host did not push', () => {
    expect(readTimedSlots([pushed[0]], [{ at: 90, slot: 's1' }, { at: 10, slot: 'gone' }])).toEqual([places[0]]);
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
