import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import { clip, mount, one, recordingHost, settle } from './fixture.js';

let host;
const mounted = [];
const track = (element) => {
  mounted.push(element);
  return element;
};

beforeEach(() => {
  host = recordingHost();
});

afterEach(() => {
  for (const element of mounted.splice(0)) element.parentElement.remove();
  host.detach();
});

describe('the audio widget by keyboard', () => {
  it('reaches every control in reading order', async () => {
    const element = track(await mount(clip()));
    element.player.ready(60);
    await settle(element);

    one(element, 'button.play').focus();
    const order = [element.renderRoot.activeElement.className.split(' ')[0]];
    for (let i = 0; i < 3; i += 1) {
      await userEvent.tab();
      order.push(element.renderRoot.activeElement.className.split(' ')[0]);
    }
    expect(order).toEqual(['play', 'scrubber', 'rate', 'transcript-toggle']);
  });

  it('plays with Enter and with Space', async () => {
    const element = track(await mount(clip()));
    element.player.ready(60);
    one(element, 'button.play').focus();
    await userEvent.keyboard('{Enter}');
    await settle(element);
    expect(element.player.calls).toEqual(['play']);

    element.player.state('playing');
    await settle(element);
    await userEvent.keyboard(' ');
    await settle(element);
    expect(element.player.calls).toEqual(['play', 'pause']);
  });

  it('moves the position with the arrow keys, and says the new time', async () => {
    const element = track(await mount(clip()));
    element.player.ready(60);
    await settle(element);
    one(element, 'input.scrubber').focus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    await settle(element);

    expect(element.player.calls).toContainEqual(['seek', 2]);
    expect(one(element, 'input.scrubber').getAttribute('aria-valuetext')).toBe('0:02 of 1:00');
    expect(element.renderRoot.activeElement).toBe(one(element, 'input.scrubber'));
  });

  it('opens the transcript with Enter and keeps focus on its button', async () => {
    const element = track(await mount(clip()));
    one(element, 'button.transcript-toggle').focus();
    await userEvent.keyboard('{Enter}');
    await settle(element);

    expect(one(element, '.transcript').hidden).toBe(false);
    expect(element.renderRoot.activeElement).toBe(one(element, 'button.transcript-toggle'));
  });

  it('meets the minimum target size on every control', async () => {
    const element = track(await mount(clip(), { width: 320 }));
    element.player.ready(60);
    await settle(element);

    for (const selector of ['button.play', 'select.rate', 'button.transcript-toggle']) {
      const box = one(element, selector).getBoundingClientRect();
      expect(box.height, selector).toBeGreaterThanOrEqual(44);
      expect(box.width, selector).toBeGreaterThanOrEqual(44);
    }
    expect(element.getBoundingClientRect().width).toBeLessThanOrEqual(320);
    expect(element.scrollWidth).toBeLessThanOrEqual(320);
  });
});
