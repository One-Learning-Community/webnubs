import { afterEach, describe, expect, it } from 'vitest';
import { capabilities, suggestedTagName } from '../../src/index.js';
import { FakePlayer, mountVideo, settle } from './fixture.js';

/** @type {Array<() => void>} */
const cleanups = [];
afterEach(() => cleanups.splice(0).forEach((cleanup) => cleanup()));

async function mount(pushed) {
  const mounted = await mountVideo(pushed);
  cleanups.push(() => mounted.cleanup());
  return mounted;
}

describe('the video element', () => {
  it('exports a suggested tag and declares the four services it calls', () => {
    expect(suggestedTagName).toBe('webnubs-video');
    expect(capabilities).toEqual(['readState', 'writeState', 'recordEvent', 'announce']);
    expect(Object.isFrozen(capabilities)).toBe(true);
  });

  it('frames the video under the authored title, with its own controls', async () => {
    const { root } = await mount();
    const frame = root.querySelector('iframe');
    expect(frame?.title).toBe('Photosynthesis in six minutes');
    expect(root.querySelector('button.play')?.textContent?.trim()).toBe('Play');
    expect(root.querySelector('input.scrubber')).not.toBe(null);
    expect(root.querySelector('button.captions')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('lists each intermission by time and label', async () => {
    const { root } = await mount();
    const names = [...root.querySelectorAll('.intermissions button')].map((b) =>
      b.getAttribute('aria-label'),
    );
    expect(names).toEqual(['1:30, Check-in', '4:10, Key terms']);
  });

  it('plays and pauses through the one toggle, and reads the time', async () => {
    const { root, player, element } = await mount();
    /** @type {HTMLButtonElement} */ (root.querySelector('button.play')).click();
    expect(player.calls).toContain('play');

    player.state('playing');
    player.time(42, 370);
    await settle(element);
    expect(root.querySelector('button.play')?.textContent?.trim()).toBe('Pause');
    expect(root.querySelector('.time')?.textContent?.trim()).toBe('0:42 of 6:10');
    expect(root.querySelector('input.scrubber')?.getAttribute('aria-valuetext')).toBe(
      '0:42 of 6:10',
    );

    /** @type {HTMLButtonElement} */ (root.querySelector('button.play')).click();
    expect(player.calls.at(-1)).toBe('pause');
  });

  it('turns captions off and on', async () => {
    const { root, player, element } = await mount();
    const toggle = /** @type {HTMLButtonElement} */ (root.querySelector('button.captions'));
    toggle.click();
    await settle(element);
    expect(player.calls).toContainEqual(['captions', false]);
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    toggle.click();
    await settle(element);
    expect(player.calls).toContainEqual(['captions', true]);
  });

  it('offers playback speeds, at normal speed, and sets the one chosen', async () => {
    const { root, player, element } = await mount();
    const speed = /** @type {HTMLSelectElement} */ (root.querySelector('select.rate'));
    expect(speed.getAttribute('aria-label')).toBe('Playback speed');
    expect(speed.value).toBe('1');
    expect([...speed.options].map((option) => option.textContent?.trim())).toEqual([
      '0.75×',
      '1×',
      '1.25×',
      '1.5×',
      '2×',
    ]);

    speed.value = '1.5';
    speed.dispatchEvent(new Event('change'));
    await settle(element);
    expect(player.calls).toContainEqual(['rate', 1.5]);
    expect(/** @type {HTMLSelectElement} */ (root.querySelector('select.rate')).value).toBe('1.5');
  });

  it('sets the chosen speed again each time playback starts', async () => {
    const { root, player, element } = await mount();
    const speed = /** @type {HTMLSelectElement} */ (root.querySelector('select.rate'));
    speed.value = '2';
    speed.dispatchEvent(new Event('change'));
    await settle(element);
    player.calls.length = 0;

    player.state('playing');
    await settle(element);
    expect(player.calls).toContainEqual(['rate', 2]);
  });

  it('draws no speed control for a player that cannot change speed', async () => {
    const original = FakePlayer.prototype.setRate;
    delete FakePlayer.prototype.setRate;
    try {
      const { root } = await mount();
      expect(root.querySelector('select.rate')).toBeNull();
      expect(root.querySelector('button.captions')).not.toBeNull();
    } finally {
      FakePlayer.prototype.setRate = original;
    }
  });

  it('accepts a pushed aggregate and shows no score', async () => {
    const { root, element } = await mount();
    element.aggregate = { state: 'scored', value: 0.5 };
    await settle(element);
    expect(root.textContent).not.toContain('50');
  });

  it('lets go of its player when it leaves the page', async () => {
    const mounted = await mountVideo();
    mounted.cleanup();
    expect(mounted.player.destroyed).toBe(true);
  });
});
