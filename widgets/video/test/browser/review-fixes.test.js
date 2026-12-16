// The final review's findings on the time loop, each pinned by the case that showed it.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountVideo, settle } from './fixture.js';

/** @type {Array<() => void>} */
const cleanups = [];
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  vi.useRealTimers();
});

async function mount(pushed) {
  const mounted = await mountVideo(pushed);
  cleanups.push(() => mounted.cleanup());
  return mounted;
}

const click = (root, selector) =>
  /** @type {HTMLButtonElement} */ (root.querySelector(selector)).click();
const openSlot = (root) =>
  root.querySelector('.panel.is-current slot')?.getAttribute('name') ?? null;

describe('the final review’s time-loop findings', () => {
  it('meets a slot it stopped at while locked, once the host unlocks it', async () => {
    const { root, player, element } = await mount({
      slotAvailability: { check: true, terms: false },
    });
    player.time(240);
    click(root, 'button.play');
    player.state('playing');
    player.time(251);
    await settle(element);
    expect(openSlot(root)).toBe('terms');

    // The learner goes back to the first one from the list, answers it, and continues.
    click(root, '.intermissions button');
    await settle(element);
    expect(openSlot(root)).toBe('check');
    element.slotAvailability = { check: true, terms: true };
    await settle(element);
    // Continue on that detour comes back to where the video stopped, and the slot there,
    // unlocked now, is met with a Continue of its own.
    click(root, '.panel.is-current button.continue');
    await settle(element);
    expect(openSlot(root)).toBe('terms');
    expect(root.querySelector('.panel.is-current button.continue')).not.toBe(null);
  });

  it('opens a slot authored at 0:00 when playback starts', async () => {
    const { root, player, element } = await mount({
      slots: [{ slotId: 'check', label: 'Check-in', at: 0 }],
    });
    click(root, 'button.play');
    await settle(element);
    expect(openSlot(root)).toBe('check');
    expect(player.calls).not.toContain('play');
  });

  it('treats Play on an open panel as leaving it, and never plays past the fence behind it', async () => {
    const { root, player, element } = await mount({
      slotAvailability: { check: true, terms: false },
    });
    click(root, '.intermissions button');
    await settle(element);
    expect(openSlot(root)).toBe('check');

    click(root, 'button.play');
    await settle(element);
    expect(openSlot(root)).toBe(null);
    expect(player.calls.at(-1)).toBe('play');

    player.state('playing');
    player.time(240);
    click(root, '.intermissions button');
    await settle(element);
    player.time(260);
    await settle(element);
    expect(player.calls).toContainEqual(['seek', 250]);
    expect(player.calls).toContain('pause');
  });

  it('does not restart the video on Continue after it ended short of a slot', async () => {
    const { root, player, element } = await mount({
      slots: [{ slotId: 'check', label: 'Check-in', at: 999 }],
    });
    click(root, 'button.play');
    player.state('playing');
    player.time(369);
    player.state('ended');
    await settle(element);
    expect(openSlot(root)).toBe('check');

    const calls = player.calls.length;
    click(root, '.panel.is-current button.continue');
    await settle(element);
    expect(openSlot(root)).toBe(null);
    expect(player.calls.slice(calls)).toEqual([]);
  });

  it('ignores a time report from before a seek, so the stretch it jumped over stays unopened', async () => {
    const { root, player, element } = await mount();
    click(root, 'button.play');
    player.state('playing');
    player.time(80);
    /** @type {HTMLInputElement} */
    const scrubber = root.querySelector('input.scrubber');
    scrubber.value = '200';
    scrubber.dispatchEvent(new Event('input', { bubbles: true }));
    player.time(81);
    player.time(201);
    await settle(element);
    expect(openSlot(root)).toBe(null);
  });
});
