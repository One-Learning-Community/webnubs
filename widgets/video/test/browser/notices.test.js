import { afterEach, describe, expect, it, vi } from 'vitest';
import { WidgetClass } from '../../src/index.js';
import { CONFIG, mountVideo, settle } from './fixture.js';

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

describe('what the video says when it cannot play', () => {
  it('refuses slots without times, or out of order, and frames nothing', async () => {
    const { root } = await mount({
      slots: [
        { slotId: 'check', label: 'Check-in', at: 90 },
        { slotId: 'terms', label: 'Key terms' },
      ],
    });
    expect(root.querySelector('iframe')).toBe(null);
    expect(root.textContent).toContain(
      'Its intermissions are missing times, or their times are out of order.',
    );
  });

  it('refuses a video id that is not one, through its own check', async () => {
    const problems = WidgetClass.checkConfig({ ...CONFIG, videoId: '../x/abcdef' });
    expect(problems.map((p) => p.pointer)).toEqual(['/videoId']);
    expect(WidgetClass.checkConfig(CONFIG)).toEqual([]);

    const { root } = await mount({ config: { ...CONFIG, videoId: '../x/abcdef' } });
    expect(root.querySelector('iframe')).toBe(null);
  });

  it('says the player did not start when the player reports an error', async () => {
    const { root, player, element } = await mount();
    player.fail(150);
    await settle(element);
    expect(root.querySelector('iframe')).toBe(null);
    expect(root.textContent).toContain("The video player didn't start.");
  });

  it('says the player did not start when it never answers', async () => {
    const mounted = await mountVideo();
    cleanups.push(() => mounted.cleanup());
    // The fixture made that player ready. Mount another of the same class whose player stays
    // silent, with the clock under the test's control from before it is made.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const silent = document.createElement(mounted.element.localName);
    Object.assign(silent, { config: CONFIG, slots: mounted.element.slots });
    document.body.append(silent);
    cleanups.push(() => silent.remove());
    await silent.updateComplete;
    await vi.advanceTimersByTimeAsync(14_000);
    expect(silent.renderRoot.querySelector('iframe')).not.toBe(null);
    await vi.advanceTimersByTimeAsync(1_001);
    await silent.updateComplete;
    expect(silent.renderRoot.textContent).toContain("The video player didn't start.");
  });
});
