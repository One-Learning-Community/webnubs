// The `./drag` subpath's pure parts. Its DOM behaviour (pointer capture, hit-testing in a shadow
// root, the select writes) needs a real engine, and is tested in the adopting nubs' browser
// suites: widgets/fill-blanks/test/browser/drag.test.js and widgets/matching's.

import { describe, expect, it } from 'vitest';
import { DRAG_THRESHOLD_PX, edgeScrollStep, pastThreshold, resolveDrop } from '../src/drag.js';

describe('pastThreshold', () => {
  it('is 4 px', () => {
    expect(DRAG_THRESHOLD_PX).toBe(4);
  });

  it('measures distance, not either axis alone', () => {
    expect(pastThreshold({ x: 0, y: 0 }, { x: 3, y: 0 })).toBe(false);
    expect(pastThreshold({ x: 0, y: 0 }, { x: 3, y: 3 })).toBe(true);
    expect(pastThreshold({ x: 10, y: 10 }, { x: 10, y: 6 })).toBe(true);
  });

  it('takes another threshold', () => {
    expect(pastThreshold({ x: 0, y: 0 }, { x: 5, y: 0 }, 10)).toBe(false);
  });
});

describe('edgeScrollStep', () => {
  it('is zero away from the edges', () => {
    expect(edgeScrollStep(400, 800)).toBe(0);
    expect(edgeScrollStep(41, 800)).toBe(0);
    expect(edgeScrollStep(759, 800)).toBe(0);
  });

  it('scrolls up near the top and down near the bottom, faster nearer the edge', () => {
    expect(edgeScrollStep(20, 800)).toBeLessThan(0);
    expect(edgeScrollStep(780, 800)).toBeGreaterThan(0);
    expect(edgeScrollStep(795, 800)).toBeGreaterThan(edgeScrollStep(770, 800));
  });

  it('never exceeds its maximum step, even past the edge', () => {
    expect(edgeScrollStep(900, 800)).toBe(12);
    expect(edgeScrollStep(-50, 800)).toBe(-12);
  });
});

describe('resolveDrop', () => {
  const selectors = { slots: '.slot', bank: '.bank' };
  const select = (disabled = false) => ({ disabled });
  const slotWith = (inner) => ({
    matches: (selector) => selector === '.slot',
    querySelector: () => inner,
  });
  const bank = { matches: (selector) => selector === '.bank', querySelector: () => null };

  it('places on an open slot other than the one the entry came from', () => {
    const target = select();
    expect(resolveDrop(slotWith(target), { entry: 2, fromSelect: null }, selectors)).toEqual({
      kind: 'place',
      select: target,
      value: '2',
    });
  });

  it('cancels on its own slot, a disabled slot, nothing, or a slot with no select', () => {
    const own = select();
    for (const [over, fromSelect] of [
      [slotWith(own), own],
      [slotWith(select(true)), null],
      [null, null],
      [slotWith(null), null],
    ]) {
      expect(resolveDrop(over, { entry: 0, fromSelect }, selectors)).toEqual({ kind: 'cancel' });
    }
  });

  it('clears the source slot when a placed entry is dropped on the bank', () => {
    const from = select();
    expect(resolveDrop(bank, { entry: 1, fromSelect: from }, selectors)).toEqual({
      kind: 'clear',
      select: from,
    });
  });

  it('cancels a bank entry dropped back on the bank, or a disabled source dropped there', () => {
    expect(resolveDrop(bank, { entry: 1, fromSelect: null }, selectors)).toEqual({
      kind: 'cancel',
    });
    expect(resolveDrop(bank, { entry: 1, fromSelect: select(true) }, selectors)).toEqual({
      kind: 'cancel',
    });
  });
});
