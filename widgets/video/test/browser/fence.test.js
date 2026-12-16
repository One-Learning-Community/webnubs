import { afterEach, describe, expect, it } from 'vitest';
import { mountVideo, settle } from './fixture.js';

/** @type {Array<() => void>} */
const cleanups = [];
afterEach(() => cleanups.splice(0).forEach((cleanup) => cleanup()));

async function mount(pushed) {
  const mounted = await mountVideo(pushed);
  cleanups.push(() => mounted.cleanup());
  return mounted;
}

const LOCKED = Object.freeze({ check: true, terms: false });

describe('the fence at the first locked slot', () => {
  it('caps the scrubber and holds a seek at the locked slot’s time', async () => {
    const { root, player, element } = await mount({ slotAvailability: LOCKED });
    player.time(0, 370);
    await settle(element);
    /** @type {HTMLInputElement} */
    const scrubber = root.querySelector('input.scrubber');
    expect(scrubber.max).toBe('250');

    scrubber.value = '300';
    scrubber.dispatchEvent(new Event('input', { bubbles: true }));
    await settle(element);
    expect(player.calls).toContainEqual(['seek', 250]);
    expect(player.calls).not.toContainEqual(['seek', 300]);
  });

  it('names a locked slot locked and leaves its button reachable, never disabled', async () => {
    const { root, element } = await mount({ slotAvailability: LOCKED });
    const buttons = [...root.querySelectorAll('.intermissions button')];
    expect(buttons.map((b) => /** @type {HTMLButtonElement} */ (b).disabled)).toEqual([
      false,
      false,
    ]);
    expect(buttons[1].getAttribute('aria-label')).toBe('4:10, Key terms, locked');

    /** @type {HTMLButtonElement} */ (buttons[1]).click();
    await settle(element);
    const panel = root.querySelector('.panel.is-current');
    expect(panel?.textContent).toContain('Locked');
    expect(panel?.querySelector('button.continue')).toBe(null);
  });

  it('stops playback at the locked slot and shows it without a Continue', async () => {
    const { root, player, element } = await mount({
      slotAvailability: { check: true, terms: false },
    });
    player.time(240);
    /** @type {HTMLButtonElement} */ (root.querySelector('button.play')).click();
    player.state('playing');
    player.time(251);
    await settle(element);
    expect(player.calls).toContain('pause');
    const panel = root.querySelector('.panel.is-current');
    expect(panel?.querySelector('slot')?.getAttribute('name')).toBe('terms');
    expect(panel?.querySelector('button.continue')).toBe(null);
    expect(panel?.textContent).toContain('Locked');
  });

  it('lifts when the host unlocks the slot, with no reload', async () => {
    const { root, player, element } = await mount({ slotAvailability: LOCKED });
    player.time(0, 370);
    element.slotAvailability = { check: true, terms: true };
    await settle(element);
    expect(/** @type {HTMLInputElement} */ (root.querySelector('input.scrubber')).max).toBe('370');
    expect(root.querySelectorAll('.intermissions button')[1].getAttribute('aria-label')).toBe(
      '4:10, Key terms',
    );
  });

  it('pulls playback back to the fence when it drops behind the current time', async () => {
    const { root, player, element } = await mount();
    player.time(300, 370);
    await settle(element);
    element.slotAvailability = { check: true, terms: false };
    await settle(element);

    /** @type {HTMLButtonElement} */ (root.querySelector('button.play')).click();
    await settle(element);
    expect(player.calls).toContainEqual(['seek', 250]);
    expect(player.calls.at(-1)).not.toBe('play');
    expect(root.querySelector('.panel.is-current slot')?.getAttribute('name')).toBe('terms');
  });
});
