import { afterEach, describe, expect, it } from 'vitest';
import { mountVideo, settle } from './fixture.js';

/** @type {Array<() => void>} */
const cleanups = [];
afterEach(() => cleanups.splice(0).forEach((cleanup) => cleanup()));

async function playing(pushed) {
  const mounted = await mountVideo(pushed);
  cleanups.push(() => mounted.cleanup());
  /** @type {HTMLButtonElement} */ (mounted.root.querySelector('button.play')).click();
  mounted.player.state('playing');
  mounted.player.time(80);
  await settle(mounted.element);
  return mounted;
}

const openPanel = (root) => root.querySelector('.panel.is-current');

describe('an intermission', () => {
  it('pauses, shows only its own slot, takes focus and is announced once', async () => {
    const { root, player, element, host } = await playing();
    player.time(91);
    await settle(element);

    expect(player.calls.at(-1)).toBe('pause');
    const panel = openPanel(root);
    expect(panel?.querySelector('slot')?.getAttribute('name')).toBe('check');
    expect(root.querySelectorAll('.panel.is-current')).toHaveLength(1);
    expect(root.activeElement?.classList.contains('panel-heading')).toBe(true);
    expect(root.activeElement?.textContent?.trim()).toBe('Check-in');
    expect(host.announcements).toEqual(['Intermission: Check-in']);
  });

  it('resumes from its own time on Continue, and gives focus back to the player', async () => {
    const { root, player, element } = await playing();
    player.time(91);
    await settle(element);

    /** @type {HTMLButtonElement} */ (
      root.querySelector('.panel.is-current button.continue')
    ).click();
    await settle(element);
    expect(player.calls.slice(-2)).toEqual([['seek', 90], 'play']);
    expect(openPanel(root)).toBe(null);
    expect(root.activeElement?.classList.contains('play')).toBe(true);
  });

  it('opens two at one moment in order, and Continue on the first opens the second', async () => {
    const twins = [
      { slotId: 'check', label: 'Check-in', at: 90 },
      { slotId: 'terms', label: 'Key terms', at: 90 },
    ];
    const { root, player, element, host } = await playing({ slots: twins });
    player.time(91);
    await settle(element);
    expect(openPanel(root)?.querySelector('slot')?.getAttribute('name')).toBe('check');

    const calls = player.calls.length;
    /** @type {HTMLButtonElement} */ (
      root.querySelector('.panel.is-current button.continue')
    ).click();
    await settle(element);
    expect(openPanel(root)?.querySelector('slot')?.getAttribute('name')).toBe('terms');
    expect(player.calls.slice(calls)).not.toContain('play');
    expect(host.announcements).toEqual(['Intermission: Check-in', 'Intermission: Key terms']);
  });

  it('does not pause again when playback passes one already shown', async () => {
    const { root, player, element } = await playing();
    player.time(91);
    await settle(element);
    /** @type {HTMLButtonElement} */ (
      root.querySelector('.panel.is-current button.continue')
    ).click();
    await settle(element);

    /** @type {HTMLInputElement} */
    const scrubber = root.querySelector('input.scrubber');
    scrubber.value = '30';
    scrubber.dispatchEvent(new Event('input', { bubbles: true }));
    player.time(30);
    player.time(95);
    await settle(element);
    expect(openPanel(root)).toBe(null);
  });

  it('is not opened by a seek that jumps over it', async () => {
    const { root, player, element } = await playing();
    /** @type {HTMLInputElement} */
    const scrubber = root.querySelector('input.scrubber');
    scrubber.value = '200';
    scrubber.dispatchEvent(new Event('input', { bubbles: true }));
    await settle(element);
    expect(player.calls).toContainEqual(['seek', 200]);
    player.time(200);
    player.time(201);
    await settle(element);
    expect(openPanel(root)).toBe(null);
  });

  it('still opens when the video ends before its time', async () => {
    const late = [{ slotId: 'check', label: 'Check-in', at: 999 }];
    const { root, player, element } = await playing({ slots: late });
    player.time(369);
    player.state('ended');
    await settle(element);
    expect(openPanel(root)?.querySelector('slot')?.getAttribute('name')).toBe('check');
  });

  it('opens from its button at any time, and Continue then leaves playback where it was', async () => {
    const mounted = await mountVideo();
    cleanups.push(() => mounted.cleanup());
    const { root, player, element } = mounted;
    /** @type {HTMLButtonElement} */ (root.querySelectorAll('.intermissions button')[1]).click();
    await settle(element);
    expect(openPanel(root)?.querySelector('slot')?.getAttribute('name')).toBe('terms');

    const calls = player.calls.length;
    /** @type {HTMLButtonElement} */ (
      root.querySelector('.panel.is-current button.continue')
    ).click();
    await settle(element);
    expect(openPanel(root)).toBe(null);
    expect(player.calls.slice(calls)).toEqual([]);
  });
});
