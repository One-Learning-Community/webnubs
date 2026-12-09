// The `./slots` subpath: the seeded shuffle a bank is ordered by, move-on-choose, and the select
// sync a slot-and-bank nub runs after each render. Pure functions and a duck-typed root, so this
// is a node test.

import { describe, expect, it } from 'vitest';
import { placeEntry, seededShuffle, syncSlotSelects } from '../src/slots.js';

// Recorded from widgets/fill-blanks/src/blanks.js at c823726, before the shuffle moved here.
// A different order would reshuffle every word bank and discard every stored record.
const RECORDED = {
  items: ['Paris', 'Seine', 'Eiffel Tower', 'Loire', 'Lyon'],
  seed: 'The capital of France is {{Paris|paris}}.',
  order: ['Loire', 'Seine', 'Lyon', 'Paris', 'Eiffel Tower'],
};

describe('seededShuffle', () => {
  it('is fixed by its seed and never mutates its input', () => {
    const items = ['Paris', 'Seine', 'Eiffel Tower', 'Loire', 'Lyon'];
    const once = seededShuffle(items, 'seed');
    expect(seededShuffle(items, 'seed')).toEqual(once);
    expect([...once].sort()).toEqual([...items].sort());
    expect(items).toEqual(['Paris', 'Seine', 'Eiffel Tower', 'Loire', 'Lyon']);
  });

  it("reproduces fill-blanks' bank order byte for byte (moved, not rewritten)", () => {
    expect(seededShuffle(RECORDED.items, RECORDED.seed)).toEqual(RECORDED.order);
  });

  it('handles zero and one items', () => {
    expect(seededShuffle([], 'x')).toEqual([]);
    expect(seededShuffle(['a'], 'x')).toEqual(['a']);
  });
});

describe('placeEntry', () => {
  it('places into an empty slot and reports no origin', () => {
    expect(placeEntry([null, null], 1, 0)).toEqual({ responses: [null, 0], from: -1 });
  });

  it('moves an entry already in another slot', () => {
    expect(placeEntry([2, null, null], 2, 2)).toEqual({ responses: [null, null, 2], from: 0 });
  });

  it('re-placing into the same slot is not a move', () => {
    expect(placeEntry([2, null], 0, 2)).toEqual({ responses: [2, null], from: -1 });
  });

  it('null clears the slot', () => {
    expect(placeEntry([2, 1], 0, null)).toEqual({ responses: [null, 1], from: -1 });
  });

  it('returns a new array', () => {
    const before = [null];
    expect(placeEntry(before, 0, 0).responses).not.toBe(before);
    expect(before).toEqual([null]);
  });
});

describe('syncSlotSelects', () => {
  it('tolerates a missing root', () => {
    expect(() => syncSlotSelects(undefined, 'select', [])).not.toThrow();
  });

  it('sets .value from data-slot, else data-blank, only when it differs', () => {
    const writes = [];
    const select = (data) => ({
      dataset: data,
      current: '',
      get value() {
        return this.current;
      },
      set value(next) {
        writes.push(next);
        this.current = next;
      },
    });
    const a = select({ slot: '0' });
    const b = select({ blank: '1' });
    const seen = [];
    const root = {
      querySelectorAll: (selector) => {
        seen.push(selector);
        return [a, b];
      },
    };
    syncSlotSelects(root, 'select.x', [3, null]);
    expect(seen).toEqual(['select.x']);
    expect([a.value, b.value]).toEqual(['3', '']);
    expect(writes).toEqual(['3']);
  });
});
