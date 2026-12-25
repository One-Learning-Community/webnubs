// Moving and resizing a region from the keyboard.
import { afterEach, describe, expect, it } from 'vitest';

import { box, key, legal, mountField } from './placement-fixture.js';

const mounted = [];
const mount = async (options) => {
  const result = await mountField(options);
  mounted.push(result.frame);
  return result;
};

afterEach(() => {
  for (const frame of mounted.splice(0)) frame.remove();
});

describe('the keyboard', () => {
  it('can focus the box, which is named for the field', async () => {
    const { root } = await mount({ value: box(), label: 'Where it is' });
    const target = root.querySelector('.box');
    target.focus();
    expect(root.activeElement).toBe(target);
    expect(target.getAttribute('aria-label')).toContain('Where it is');
  });

  it('names the box without a stray full stop when the field has no label', async () => {
    const { root } = await mount({ value: box(), label: '' });
    expect(root.querySelector('.box').getAttribute('aria-label')).toMatch(/^[A-Z]/);
  });

  it('moves the box one step per arrow key, reporting each', async () => {
    const { root, reported } = await mount({ value: box() });
    await key(root, 'ArrowRight');
    await key(root, 'ArrowDown');
    await key(root, 'ArrowLeft');
    await key(root, 'ArrowUp');
    expect(reported).toEqual([box({ x: 21 }), box({ x: 21, y: 21 }), box({ x: 20, y: 21 }), box()]);
  });

  it('resizes with Shift and the arrow keys', async () => {
    const { root, reported } = await mount({ value: box() });
    await key(root, 'ArrowRight', { shiftKey: true });
    await key(root, 'ArrowDown', { shiftKey: true });
    await key(root, 'ArrowLeft', { shiftKey: true });
    await key(root, 'ArrowUp', { shiftKey: true });
    expect(reported).toEqual([
      box({ width: 31 }),
      box({ width: 31, height: 41 }),
      box({ height: 41 }),
      box(),
    ]);
  });

  it('takes finer steps with Alt', async () => {
    const { root, reported } = await mount({ value: box() });
    await key(root, 'ArrowRight', { altKey: true });
    await key(root, 'ArrowDown', { altKey: true, shiftKey: true });
    expect(reported).toEqual([box({ x: 20.1 }), box({ x: 20.1, height: 40.1 })]);
  });

  it('stops at the image’s edges and at the smallest box', async () => {
    const { root, reported } = await mount({ value: box({ x: 69.5, y: 0, width: 30, height: 1 }) });
    await key(root, 'ArrowRight');
    await key(root, 'ArrowUp');
    await key(root, 'ArrowUp', { shiftKey: true });
    expect(reported.every(legal)).toBe(true);
    expect(reported.at(-1)).toMatchObject({ x: 70, y: 0, height: 1 });
  });

  it('keeps the page from scrolling on an arrow key, and leaves other keys alone', async () => {
    const { root, reported } = await mount({ value: box() });
    expect((await key(root, 'ArrowDown')).defaultPrevented).toBe(true);
    expect((await key(root, 'Tab')).defaultPrevented).toBe(false);
    expect((await key(root, 'a')).defaultPrevented).toBe(false);
    expect(reported).toHaveLength(1);
  });

  it('keeps focus on the box after a move', async () => {
    const { root } = await mount({ value: box() });
    root.querySelector('.box').focus();
    await key(root, 'ArrowRight');
    expect(root.activeElement).toBe(root.querySelector('.box'));
  });
});
