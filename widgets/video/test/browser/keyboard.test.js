import { userEvent } from 'vitest/browser';
import { afterEach, describe, expect, it } from 'vitest';
import { mountVideo, settle } from './fixture.js';

/** @type {Array<() => void>} */
const cleanups = [];
afterEach(() => cleanups.splice(0).forEach((cleanup) => cleanup()));

describe('the video by keyboard', () => {
  it('reaches every control in visual order, then opens an intermission with Enter', async () => {
    const mounted = await mountVideo();
    cleanups.push(() => mounted.cleanup());
    const { root, element } = mounted;

    /** @type {HTMLButtonElement} */ (root.querySelector('button.play')).focus();
    const order = [root.activeElement?.className];
    for (let i = 0; i < 5; i += 1) {
      await userEvent.tab();
      order.push(root.activeElement?.className ?? root.activeElement?.tagName);
    }
    expect(order.map((name) => String(name).split(' ')[0])).toEqual([
      'play',
      'scrubber',
      'rate',
      'captions',
      'intermission',
      'intermission',
    ]);

    await userEvent.keyboard('{Enter}');
    await settle(element);
    expect(root.querySelector('.panel.is-current slot')?.getAttribute('name')).toBe('terms');
  });
});
