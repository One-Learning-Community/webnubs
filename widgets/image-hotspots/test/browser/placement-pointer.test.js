// Drawing, moving and resizing a region with a pointer.
import { afterEach, describe, expect, it } from 'vitest';

import { at, box, drag, fire, frames, legal, mountField } from './placement-fixture.js';

const mounted = [];
const mount = async (options) => {
  const result = await mountField(options);
  mounted.push(result.frame);
  return result;
};

afterEach(() => {
  for (const frame of mounted.splice(0)) frame.remove();
});

const near = (actual, expected) => {
  for (const [name, number] of Object.entries(expected))
    expect(actual[name], name).toBeCloseTo(number, 0);
};

describe('drawing a region', () => {
  it('draws a box by dragging on the image, and reports it once on release', async () => {
    const { root, reported } = await mount({ value: undefined });
    await drag(root, root.querySelector('.canvas'), [10, 10], [50, 60]);
    expect(reported).toHaveLength(1);
    near(reported[0], { x: 10, y: 10, width: 40, height: 50, rounding: 0 });
    expect(root.querySelector('.box')).not.toBeNull();
  });

  it('draws the same box dragged from its other corner', async () => {
    const { root, reported } = await mount({ value: undefined });
    await drag(root, root.querySelector('.canvas'), [50, 60], [10, 10]);
    near(reported[0], { x: 10, y: 10, width: 40, height: 50 });
  });

  it('places a box around a click that was not a drag', async () => {
    const { root, reported } = await mount({ value: undefined });
    await drag(root, root.querySelector('.canvas'), [50, 50], [50.2, 50.2]);
    near(reported[0], { x: 40, y: 40, width: 20, height: 20 });
  });

  it('keeps a box clicked into a corner inside the image', async () => {
    const { root, reported } = await mount({ value: undefined });
    await drag(root, root.querySelector('.canvas'), [99, 1], [99, 1]);
    near(reported[0], { x: 80, y: 0, width: 20, height: 20 });
    expect(legal(reported[0])).toBe(true);
  });

  it('keeps a box dragged past the edge inside the image', async () => {
    const { root, reported } = await mount({ value: undefined });
    await drag(root, root.querySelector('.canvas'), [80, 80], [130, 140]);
    near(reported[0], { x: 80, y: 80, width: 20, height: 20 });
  });

  it('keeps the box that is there until a new one starts to take shape', async () => {
    const { root } = await mount({ value: box() });
    const before = root.querySelector('.box');
    fire(root.querySelector('.canvas'), 'pointerdown', at(root, 80, 80));
    fire(root.querySelector('.canvas'), 'pointermove', at(root, 80.2, 80.2));
    await frames(1);
    expect(root.querySelector('.box')).toBe(before);
    fire(root.querySelector('.canvas'), 'pointerup', at(root, 80, 80));
    await frames(1);
  });

  it('shows the box while it is being drawn, before anything is reported', async () => {
    const { root, reported } = await mount({ value: undefined });
    await drag(root, root.querySelector('.canvas'), [10, 10], [50, 60], 'pointermove');
    expect(reported).toEqual([]);
    expect(root.querySelector('.box')).not.toBeNull();
  });

  it('reports nothing when the drag is cancelled', async () => {
    const { root, reported } = await mount({ value: undefined });
    await drag(root, root.querySelector('.canvas'), [10, 10], [50, 60], 'pointercancel');
    expect(reported).toEqual([]);
    expect(root.querySelector('.box')).toBeNull();
  });

  it('starts a new box when the author drags on the image outside the one they have', async () => {
    const { root, reported } = await mount({ value: box({ rounding: 25 }) });
    await drag(root, root.querySelector('.canvas'), [60, 70], [90, 95]);
    near(reported[0], { x: 60, y: 70, width: 30, height: 25, rounding: 25 });
  });
});

describe('moving a region', () => {
  it('moves the box by the distance dragged, and reports once on release', async () => {
    const { root, reported } = await mount({ value: box({ rounding: 10 }) });
    await drag(root, root.querySelector('.box'), [30, 30], [40, 35]);
    expect(reported).toHaveLength(1);
    near(reported[0], { x: 30, y: 25, width: 30, height: 40, rounding: 10 });
  });

  it('stops at the image’s edge', async () => {
    const { root, reported } = await mount({ value: box() });
    await drag(root, root.querySelector('.box'), [30, 30], [120, -40]);
    near(reported[0], { x: 70, y: 0, width: 30, height: 40 });
    expect(legal(reported[0])).toBe(true);
  });

  it('puts the box back when the drag is cancelled', async () => {
    const { root, reported } = await mount({ value: box() });
    await drag(root, root.querySelector('.box'), [30, 30], [60, 60], 'pointercancel');
    await frames(1);
    expect(reported).toEqual([]);
    const canvas = root.querySelector('.canvas').getBoundingClientRect();
    expect(root.querySelector('.box').getBoundingClientRect().left - canvas.left).toBeCloseTo(
      canvas.width * 0.2,
      0,
    );
  });

  it('reports nothing for a press and release without movement', async () => {
    const { root, reported } = await mount({ value: box() });
    await drag(root, root.querySelector('.box'), [30, 30], [30, 30]);
    expect(reported).toEqual([]);
  });
});

describe('resizing a region', () => {
  it('has a handle on each corner', async () => {
    const { root } = await mount({ value: box() });
    expect(
      [...root.querySelectorAll('.handle')].map((handle) => handle.dataset.corner).sort(),
    ).toEqual(['ne', 'nw', 'se', 'sw']);
  });

  it('resizes from the bottom right, keeping the top left where it was', async () => {
    const { root, reported } = await mount({ value: box() });
    await drag(root, root.querySelector('.handle[data-corner="se"]'), [50, 60], [70, 80]);
    near(reported[0], { x: 20, y: 20, width: 50, height: 60 });
  });

  it('resizes from the top left, keeping the bottom right where it was', async () => {
    const { root, reported } = await mount({ value: box() });
    await drag(root, root.querySelector('.handle[data-corner="nw"]'), [20, 20], [10, 5]);
    near(reported[0], { x: 10, y: 5, width: 40, height: 55 });
  });

  it('turns the box inside out rather than vanishing when a corner is dragged past its opposite', async () => {
    const { root, reported } = await mount({ value: box() });
    await drag(root, root.querySelector('.handle[data-corner="se"]'), [50, 60], [5, 5]);
    near(reported[0], { x: 5, y: 5, width: 15, height: 15 });
    expect(legal(reported[0])).toBe(true);
  });

  it('never makes a box with no size', async () => {
    const { root, reported } = await mount({ value: box() });
    await drag(root, root.querySelector('.handle[data-corner="se"]'), [50, 60], [20, 20]);
    expect(legal(reported[0])).toBe(true);
    expect(reported[0].width).toBeGreaterThanOrEqual(1);
  });
});

describe('a gesture that is interrupted', () => {
  it('ends the drag when the pointer is taken away', async () => {
    const { root, reported } = await mount({ value: box() });
    const canvas = root.querySelector('.canvas');
    fire(root.querySelector('.box'), 'pointerdown', at(root, 30, 30));
    fire(canvas, 'pointermove', at(root, 50, 50));
    canvas.dispatchEvent(new PointerEvent('lostpointercapture', { pointerId: 7 }));
    fire(canvas, 'pointermove', at(root, 70, 70));
    fire(canvas, 'pointerup', at(root, 70, 70));
    await frames(1);
    expect(reported).toEqual([]);
    const frame = canvas.getBoundingClientRect();
    expect(root.querySelector('.box').getBoundingClientRect().left - frame.left).toBeCloseTo(
      frame.width * 0.2,
      0,
    );
  });

  it('ignores a second pointer while one is dragging', async () => {
    const { root, reported } = await mount({ value: box() });
    const canvas = root.querySelector('.canvas');
    fire(root.querySelector('.box'), 'pointerdown', at(root, 30, 30));
    fire(canvas, 'pointerdown', at(root, 80, 80), 9);
    fire(canvas, 'pointermove', at(root, 90, 90), 9);
    fire(canvas, 'pointerup', at(root, 90, 90), 9);
    fire(canvas, 'pointermove', at(root, 40, 35));
    fire(canvas, 'pointerup', at(root, 40, 35));
    await frames(1);
    expect(reported).toHaveLength(1);
    expect(reported[0].x).toBeCloseTo(30, 0);
    expect(reported[0].y).toBeCloseTo(25, 0);
  });
});
