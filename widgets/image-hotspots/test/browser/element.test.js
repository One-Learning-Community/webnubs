// The image, its regions and what opens: the targets look.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  all,
  boatConfig,
  cornersConfig,
  inside,
  mount,
  one,
  open,
  popover,
  recordingHost,
  regionButtons,
  settle,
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

describe('the image and its regions', () => {
  it('shows the image with the author’s description', async () => {
    const element = track(await mount(boatConfig()));
    const image = one(element, 'img[part~="image"]');
    expect(image.getAttribute('alt')).toBe('A sailing boat seen from the side');
    expect(image.naturalWidth).toBeGreaterThan(0);
  });

  it('draws one button per region, in order, each named by its number and title', async () => {
    const element = track(await mount(boatConfig()));
    const buttons = regionButtons(element);
    expect(buttons.map((button) => button.textContent.replace(/\s+/g, ' ').trim())).toEqual([
      '1. Mainsail',
      '2. Jib',
      '3. Hull',
    ]);
    for (const button of buttons) {
      expect(button.tagName).toBe('BUTTON');
      expect(button.getAttribute('type')).toBe('button');
      expect(button.getAttribute('aria-expanded')).toBe('false');
    }
  });

  it('shows each region’s number', async () => {
    const element = track(await mount(boatConfig()));
    expect(all(element, '[part~="marker"]').map((marker) => marker.textContent.trim())).toEqual([
      '1',
      '2',
      '3',
    ]);
  });

  it('puts each target at the middle of its region', async () => {
    const element = track(await mount(boatConfig()));
    const stage = one(element, '[part~="image"]').getBoundingClientRect();
    const [mainsail] = regionButtons(element);
    const box = mainsail.getBoundingClientRect();
    // Mainsail: x 51, width 30 -> centre 66%; y 15, height 49 -> centre 39.5%.
    expect(box.left + box.width / 2).toBeCloseTo(stage.left + stage.width * 0.66, 0);
    expect(box.top + box.height / 2).toBeCloseTo(stage.top + stage.height * 0.395, 0);
  });

  it('makes every target at least 24 by 24 pixels', async () => {
    const element = track(await mount(cornersConfig(), { width: 320 }));
    for (const button of regionButtons(element)) {
      const box = button.getBoundingClientRect();
      expect(box.width).toBeGreaterThanOrEqual(24);
      expect(box.height).toBeGreaterThanOrEqual(24);
    }
  });

  it('opens nothing to begin with', async () => {
    const element = track(await mount(boatConfig()));
    expect(popover(element)).toBeNull();
  });
});

describe('opening a region', () => {
  it('shows its title as a heading and its text as rendered Markdown', async () => {
    const element = track(await mount(boatConfig()));
    await open(element, 0);
    expect(one(element, '[part~="popover-title"]').textContent.trim()).toBe('Mainsail');
    const text = one(element, '[part~="popover-text"]');
    expect(text.querySelector('strong').textContent).toBe('largest');
    expect(text.textContent).not.toContain('**');
    expect(regionButtons(element)[0].getAttribute('aria-expanded')).toBe('true');
  });

  it('puts what opened straight after its button', async () => {
    const element = track(await mount(boatConfig()));
    await open(element, 1);
    expect(regionButtons(element)[1].nextElementSibling).toBe(popover(element));
  });

  it('opens a region that has a title and no text', async () => {
    const element = track(await mount(boatConfig()));
    await open(element, 2);
    expect(one(element, '[part~="popover-title"]').textContent.trim()).toBe('Hull');
    expect(one(element, '[part~="popover-text"]')).toBeNull();
  });

  it('never renders markup an author typed', async () => {
    const config = boatConfig();
    config.regions[0].text = 'Before <img src=x onerror=alert(1)> <b>bold</b> after';
    const element = track(await mount(config));
    await open(element, 0);
    const text = one(element, '[part~="popover-text"]');
    expect(text.querySelector('img, b')).toBeNull();
  });

  it('keeps one region open at a time', async () => {
    const element = track(await mount(boatConfig()));
    await open(element, 0);
    await open(element, 1);
    expect(all(element, '[part~="popover"]')).toHaveLength(1);
    expect(one(element, '[part~="popover-title"]').textContent.trim()).toBe('Jib');
    expect(regionButtons(element).map((button) => button.getAttribute('aria-expanded'))).toEqual([
      'false',
      'true',
      'false',
    ]);
  });

  it('closes when the same region is activated again', async () => {
    const element = track(await mount(boatConfig()));
    await open(element, 0);
    await open(element, 0);
    expect(popover(element)).toBeNull();
    expect(regionButtons(element)[0].getAttribute('aria-expanded')).toBe('false');
  });

  it('closes from its own close button and returns focus to the region', async () => {
    const element = track(await mount(boatConfig()));
    await open(element, 1);
    one(element, '[part~="popover"] button').click();
    await settle(element);
    expect(popover(element)).toBeNull();
    expect(element.renderRoot.activeElement).toBe(regionButtons(element)[1]);
  });
});

describe('where what opened sits', () => {
  it('stays inside the widget for a region in each corner', async () => {
    const element = track(await mount(cornersConfig()));
    for (let index = 0; index < 4; index += 1) {
      await open(element, index);
      expect(inside(popover(element), element), `region ${index + 1}`).toBe(true);
    }
  });

  it('keeps every target inside the widget for a region in each corner', async () => {
    const element = track(await mount(cornersConfig()));
    for (const button of regionButtons(element)) expect(inside(button, element)).toBe(true);
  });

  it('does not cover the region it belongs to', async () => {
    const element = track(await mount(boatConfig()));
    await open(element, 0);
    const button = regionButtons(element)[0].getBoundingClientRect();
    const opened = popover(element).getBoundingClientRect();
    const apart = opened.top >= button.bottom - 1 || opened.bottom <= button.top + 1;
    expect(apart).toBe(true);
  });
});
