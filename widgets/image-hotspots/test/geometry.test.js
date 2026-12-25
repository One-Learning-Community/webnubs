// Placement geometry: reading a stored box, keeping one inside the image, and the numbers the
// looks are drawn from.
import { describe, expect, it } from 'vitest';

import {
  MIN_SIZE,
  centreOf,
  clampPlacement,
  popoverSide,
  readPlacement,
  spotlightBackground,
  trimPlacement,
} from '../src/geometry.js';

const box = (overrides = {}) => ({
  x: 10,
  y: 20,
  width: 30,
  height: 40,
  rounding: 5,
  ...overrides,
});

describe('readPlacement', () => {
  it('returns the five numbers of a stored box', () => {
    expect(readPlacement(box())).toEqual(box());
  });

  it('copies, so the caller cannot change the stored value', () => {
    const stored = box();
    expect(readPlacement(stored)).not.toBe(stored);
  });

  it('accepts a box that fills the image', () => {
    expect(
      readPlacement(box({ x: 0, y: 0, width: 100, height: 100, rounding: 50 })),
    ).not.toBeNull();
  });

  const refused = {
    nothing: undefined,
    null: null,
    'a string': '10,20,30,40',
    'a list': [10, 20, 30, 40, 0],
    'a missing number': { x: 10, y: 20, width: 30, height: 40 },
    'a number written as text': box({ x: '10' }),
    'not a number': box({ y: Number.NaN }),
    infinity: box({ width: Infinity }),
    'no width': box({ width: 0 }),
    'a negative height': box({ height: -5 }),
    'a corner outside the image': box({ x: 101 }),
    'a negative corner': box({ y: -1 }),
    'a size past the image': box({ width: 101 }),
    'rounding past a circle': box({ rounding: 51 }),
    'negative rounding': box({ rounding: -1 }),
  };
  for (const [name, value] of Object.entries(refused)) {
    it(`refuses ${name}`, () => {
      expect(readPlacement(value)).toBeNull();
    });
  }

  it('ignores inherited numbers', () => {
    expect(readPlacement(Object.create(box()))).toBeNull();
  });
});

describe('clampPlacement', () => {
  it('leaves a box inside the image alone', () => {
    expect(clampPlacement(box())).toEqual(box());
  });

  it('pulls a box back when it runs off the right and bottom', () => {
    expect(clampPlacement(box({ x: 90, y: 95 }))).toEqual(box({ x: 70, y: 60 }));
  });

  it('pulls a negative corner to the edge', () => {
    expect(clampPlacement(box({ x: -5, y: -1 }))).toMatchObject({ x: 0, y: 0 });
  });

  it('never makes a box smaller than the minimum or larger than the image', () => {
    expect(clampPlacement(box({ width: 0, height: -3 }))).toMatchObject({
      width: MIN_SIZE,
      height: MIN_SIZE,
    });
    expect(clampPlacement(box({ x: 0, y: 0, width: 250, height: 100.5 }))).toMatchObject({
      width: 100,
      height: 100,
    });
  });

  it('keeps rounding between none and a circle', () => {
    expect(clampPlacement(box({ rounding: 80 })).rounding).toBe(50);
    expect(clampPlacement(box({ rounding: -2 })).rounding).toBe(0);
  });

  it('rounds to two decimals', () => {
    expect(clampPlacement(box({ x: 10.123456, width: 33.335 }))).toMatchObject({
      x: 10.12,
      width: 33.34,
    });
  });

  it('turns anything that is not a number into the nearest legal value', () => {
    const result = clampPlacement({
      x: 'a',
      y: undefined,
      width: Number.NaN,
      height: null,
      rounding: Infinity,
    });
    expect(readPlacement(result)).toEqual(result);
  });

  it('always returns a box readPlacement accepts', () => {
    for (const odd of [box({ x: 100, width: 100 }), box({ y: 99.999, height: 0.001 }), {}]) {
      const result = clampPlacement(odd);
      expect(readPlacement(result), JSON.stringify(odd)).toEqual(result);
    }
  });
});

describe('centreOf', () => {
  it('is the middle of the box', () => {
    expect(centreOf(box())).toEqual({ x: 25, y: 40 });
  });
});

describe('spotlightBackground', () => {
  it('sizes the background so the whole image is as large as the image', () => {
    // A box a quarter of the image wide needs a background four times its own width.
    expect(spotlightBackground(box({ width: 25, height: 50 }))).toMatchObject({
      sizeX: 400,
      sizeY: 200,
    });
  });

  it('positions the background so the part under the box shows', () => {
    // CSS percentage positions: offset = (container - image) * p. For x=10, width=30: 10/70.
    const result = spotlightBackground(box());
    expect(result.posX).toBeCloseTo((10 / 70) * 100, 6);
    expect(result.posY).toBeCloseTo((20 / 60) * 100, 6);
  });

  it('does not divide by nothing when the box fills the image', () => {
    expect(spotlightBackground(box({ x: 0, y: 0, width: 100, height: 100 }))).toEqual({
      sizeX: 100,
      sizeY: 100,
      posX: 0,
      posY: 0,
    });
  });
});

describe('popoverSide', () => {
  it('opens below a region in the top half and above one in the bottom half', () => {
    expect(popoverSide(10, 30)).toBe('below');
    expect(popoverSide(70, 90)).toBe('above');
  });

  it('opens below when both sides have the same room', () => {
    expect(popoverSide(50, 50)).toBe('below');
  });

  it('gives up on the image when there is too little room on either side', () => {
    expect(popoverSide(5, 95)).toBe('panel');
    expect(popoverSide(29, 71)).toBe('panel');
    expect(popoverSide(30, 71)).toBe('above');
  });
});

describe('trimPlacement', () => {
  it('leaves a box that fits alone', () => {
    const box = { x: 10, y: 20, width: 30, height: 40, rounding: 5 };
    expect(trimPlacement(box)).toEqual(box);
  });

  it('cuts a box that runs past the image at the edge, without moving it', () => {
    expect(trimPlacement({ x: 90, y: 80, width: 50, height: 60, rounding: 0 })).toEqual({
      x: 90,
      y: 80,
      width: 10,
      height: 20,
      rounding: 0,
    });
  });

  it('keeps a box that starts on the far edge at the smallest size', () => {
    const trimmed = trimPlacement({ x: 100, y: 100, width: 10, height: 10, rounding: 0 });
    expect(trimmed).toEqual({ x: 99, y: 99, width: MIN_SIZE, height: MIN_SIZE, rounding: 0 });
  });
});
