// The image did not load: the learner still gets every region.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  MISSING_IMAGE,
  boatConfig,
  mount,
  one,
  open,
  popover,
  recordingHost,
  regionButtons,
} from './fixture.js';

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

describe('an image that fails to load', () => {
  for (const look of ['targets', 'boxes', 'spotlight']) {
    it(`says so and lists the regions in order (${look})`, async () => {
      const element = track(await mount(boatConfig({ image: MISSING_IMAGE, look })));
      expect(one(element, 'img')).toBeNull();
      const line = one(element, '[part~="image-unavailable"]');
      expect(line.textContent).toContain('A sailing boat seen from the side');
      const buttons = regionButtons(element);
      expect(buttons.map((button) => button.textContent.replace(/\s+/g, ' ').trim())).toEqual([
        '1. Mainsail',
        '2. Jib',
        '3. Hull',
      ]);
      // In the list the title is visible, not only its number.
      const title = buttons[0].querySelector('.region-title');
      expect(title.getBoundingClientRect().width).toBeGreaterThan(20);
    });
  }

  it('still opens a region, and reports it', async () => {
    const element = track(await mount(boatConfig({ image: MISSING_IMAGE })));
    await open(element, 1);
    expect(one(element, '[part~="popover-title"]').textContent.trim()).toBe('Jib');
    expect(regionButtons(element)[1].nextElementSibling).toBe(popover(element));
    expect(host.events.map((event) => event.verb)).toContain('progress.changed');
  });
});
