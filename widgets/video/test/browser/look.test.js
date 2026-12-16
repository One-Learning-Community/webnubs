import { afterEach, describe, expect, it } from 'vitest';
import { mountVideo, settle } from './fixture.js';

/** @type {Array<() => void>} */
const cleanups = [];
afterEach(() => cleanups.splice(0).forEach((cleanup) => cleanup()));

describe('how the video looks', () => {
  it('hides a closed intermission completely, slotted nub included', async () => {
    const mounted = await mountVideo();
    cleanups.push(() => mounted.cleanup());
    const panels = [...mounted.root.querySelectorAll('.panel')];
    expect(panels.every((panel) => getComputedStyle(panel).display === 'none')).toBe(true);
    const child = mounted.element.querySelector('[slot="check"]');
    expect(child.checkVisibility()).toBe(false);
  });

  it('keeps the frame alive, not display none, while an intermission covers it', async () => {
    const mounted = await mountVideo();
    cleanups.push(() => mounted.cleanup());
    const { root, element } = mounted;
    /** @type {HTMLButtonElement} */ (root.querySelectorAll('.intermissions button')[0]).click();
    await settle(element);
    const frame = /** @type {HTMLIFrameElement} */ (root.querySelector('iframe'));
    expect(getComputedStyle(frame).display).not.toBe('none');
    expect(frame.getAttribute('aria-hidden')).toBe('true');
    expect(frame.getBoundingClientRect().height).toBeLessThanOrEqual(1);
    expect(element.querySelector('[slot="check"]').checkVisibility()).toBe(true);
  });

  it('fills the play button with the accent and leaves the rest outlined', async () => {
    const mounted = await mountVideo();
    cleanups.push(() => mounted.cleanup());
    const { root } = mounted;
    expect(root.querySelector('button.play')?.classList.contains('wn-btn--primary')).toBe(true);
    for (const button of root.querySelectorAll('button.captions, .intermissions button')) {
      expect(button.classList.contains('wn-btn--secondary')).toBe(true);
    }
  });
});
