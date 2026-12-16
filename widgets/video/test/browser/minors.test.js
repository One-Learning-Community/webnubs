// The final review's deferred minors, each pinned by the case that showed it.
import { afterEach, describe, expect, it } from 'vitest';
import { mountVideo, settle } from './fixture.js';

/** @type {Array<() => void>} */
const cleanups = [];
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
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
const listButton = (root, n) =>
  /** @type {HTMLButtonElement} */ (root.querySelectorAll('.intermissions button')[n]);

const THREE = [
  { slotId: 'a', label: 'First', at: 10 },
  { slotId: 'b', label: 'Second', at: 20 },
  { slotId: 'c', label: 'Third', at: 30 },
];

describe('the deferred minors', () => {
  it('shows a locked intermission as locked, not only to a screen reader', async () => {
    const { root } = await mount({ slotAvailability: { check: true, terms: false } });
    const [open, locked] = root.querySelectorAll('.intermissions button');
    expect(open.querySelector('.lock')).toBe(null);
    const mark = /** @type {HTMLElement} */ (locked.querySelector('.lock'));
    expect(mark).not.toBe(null);
    expect(mark.textContent?.trim()).toBe('Locked');
    expect(getComputedStyle(mark).display).not.toBe('none');
    expect(mark.getBoundingClientRect().width).toBeGreaterThan(0);
  });

  it('starts a new session when the video changes', async () => {
    const mounted = await mount();
    const { root, element } = mounted;
    const first = mounted.player;
    click(root, 'button.play');
    first.state('playing');
    first.time(91);
    await settle(element);
    expect(openSlot(root)).toBe('check');

    element.config = { ...element.config, videoId: 'abcdefghijk' };
    await settle(element);
    const second = mounted.player;
    expect(second).not.toBe(first);
    expect(first.destroyed).toBe(true);
    expect(openSlot(root)).toBe(null);
    expect(element.current).toBe(0);

    second.ready();
    click(root, 'button.play');
    second.state('playing');
    second.time(91);
    await settle(element);
    expect(openSlot(root)).toBe('check');
  });

  it('has a player again after it is taken off the page and put back', async () => {
    const mounted = await mount();
    const { element } = mounted;
    const first = mounted.player;
    const parent = /** @type {HTMLElement} */ (element.parentElement);
    element.remove();
    expect(first.destroyed).toBe(true);
    parent.append(element);
    await settle(element);
    expect(mounted.player).not.toBe(first);
    expect(mounted.player.destroyed).toBe(false);
  });

  it('keeps the intermissions still due when the learner opens another from the list', async () => {
    const { root, player, element } = await mount({ slots: THREE });
    player.time(5);
    click(root, 'button.play');
    player.state('playing');
    player.time(25);
    await settle(element);
    expect(openSlot(root)).toBe('a');

    listButton(root, 2).click();
    await settle(element);
    expect(openSlot(root)).toBe('c');

    click(root, '.panel.is-current button.continue');
    await settle(element);
    expect(openSlot(root)).toBe('b');

    player.calls.length = 0;
    click(root, '.panel.is-current button.continue');
    await settle(element);
    expect(openSlot(root)).toBe(null);
    expect(player.calls).toEqual([['seek', 20], 'play']);
  });

  it('opens the locked slot, not an earlier one at the same time, when Play meets the fence', async () => {
    const { root, player, element } = await mount({
      slots: [
        { slotId: 'check', label: 'Check-in', at: 90 },
        { slotId: 'terms', label: 'Key terms', at: 90 },
      ],
      slotAvailability: { check: true, terms: false },
    });
    player.time(80);
    click(root, 'button.play');
    player.state('playing');
    player.time(91);
    await settle(element);
    expect(openSlot(root)).toBe('check');
    click(root, '.panel.is-current button.continue');
    await settle(element);
    expect(openSlot(root)).toBe('terms');

    // Play on the locked panel leaves it and meets the fence again: the locked slot is the one
    // to show, not the answered one authored at the same moment.
    click(root, 'button.play');
    await settle(element);
    expect(openSlot(root)).toBe('terms');
  });
});
