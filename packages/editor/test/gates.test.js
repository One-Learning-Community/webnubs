// The one gate pattern the editor writes: "Require answers to continue".
import { describe, expect, it } from 'vitest';
import { gatesMode, requireAnswersGates } from '../src/gates.js';

describe('require-answers gates', () => {
  it('gates each slot after the first on the one before it being complete', () => {
    expect(requireAnswersGates(['a', 'b', 'c'])).toEqual([
      { slotId: 'b', observedSlotId: 'a', aspect: 'complete', equals: true },
      { slotId: 'c', observedSlotId: 'b', aspect: 'complete', equals: true },
    ]);
    expect(requireAnswersGates(['a'])).toEqual([]);
  });

  it('classifies a gate list', () => {
    expect(gatesMode(undefined, ['a', 'b'])).toBe('none');
    expect(gatesMode([], ['a', 'b'])).toBe('none');
    expect(gatesMode(requireAnswersGates(['a', 'b']), ['a', 'b'])).toBe('require-answers');
    expect(gatesMode(requireAnswersGates(['b', 'a']), ['a', 'b'])).toBe('custom');
    expect(gatesMode([{ slotId: 'b', observedSlotId: 'a', aspect: 'attempted', equals: true }], ['a', 'b'])).toBe('custom');
  });

  it('keeps the switch on with one slot: an empty list that was written on purpose', () => {
    expect(gatesMode([], ['a'])).toBe('require-answers');
    expect(gatesMode(undefined, ['a'])).toBe('none');
  });
});
