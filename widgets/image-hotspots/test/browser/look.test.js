// The boxes and spotlight looks, a narrow widget, right-to-left, and the pushed preferences.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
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

const tiny = (look) =>
  boatConfig({
    look,
    regions: [{ title: 'A speck', placement: { x: 40, y: 40, width: 1, height: 1, rounding: 0 } }],
  });

const px = (value) => Number.parseFloat(value);

describe('the boxes look', () => {
  it('draws each region’s button as its box', async () => {
    const element = track(await mount(boatConfig({ look: 'boxes' })));
    expect(one(element, '[data-look]').dataset.look).toBe('boxes');
    const image = one(element, '[part~="image"]').getBoundingClientRect();
    const box = regionButtons(element)[0].getBoundingClientRect();
    expect(box.left).toBeCloseTo(image.left + image.width * 0.51, 0);
    expect(box.top).toBeCloseTo(image.top + image.height * 0.15, 0);
    expect(box.width).toBeCloseTo(image.width * 0.3, 0);
    expect(box.height).toBeCloseTo(image.height * 0.49, 0);
  });

  it('outlines the box', async () => {
    const element = track(await mount(boatConfig({ look: 'boxes' })));
    const style = getComputedStyle(regionButtons(element)[0]);
    expect(px(style.borderTopWidth)).toBeGreaterThanOrEqual(2);
    expect(style.borderTopStyle).toBe('solid');
  });

  it('rounds corners by the region’s rounding, so 50 is a circle or an oval', async () => {
    const config = boatConfig({ look: 'boxes' });
    config.regions[0].placement.rounding = 50;
    const element = track(await mount(config));
    const [round, square, some] = regionButtons(element).map((button) => getComputedStyle(button));
    expect(round.borderTopLeftRadius).toBe('50%');
    expect(square.borderTopLeftRadius).toBe('0%');
    expect(some.borderTopLeftRadius).toBe('20%');
  });

  it('makes the open region’s outline thicker, not only another colour', async () => {
    const element = track(await mount(boatConfig({ look: 'boxes' })));
    const closed = px(getComputedStyle(regionButtons(element)[0]).borderTopWidth);
    await open(element, 0);
    expect(px(getComputedStyle(regionButtons(element)[0]).borderTopWidth)).toBeGreaterThan(closed);
  });

  it('keeps a speck of a box at least 24 by 24 pixels', async () => {
    const element = track(await mount(tiny('boxes'), { width: 320 }));
    const box = regionButtons(element)[0].getBoundingClientRect();
    expect(box.width).toBeGreaterThanOrEqual(24);
    expect(box.height).toBeGreaterThanOrEqual(24);
  });
});

describe('the spotlight look', () => {
  it('dims the image', async () => {
    const element = track(await mount(boatConfig({ look: 'spotlight' })));
    const dim = one(element, '.dim');
    const image = one(element, '[part~="image"]').getBoundingClientRect();
    const box = dim.getBoundingClientRect();
    expect(box.width).toBeCloseTo(image.width, 0);
    expect(box.height).toBeCloseTo(image.height, 0);
    expect(getComputedStyle(dim).backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(dim).pointerEvents).toBe('none');
  });

  it('does not dim the other looks', async () => {
    for (const look of ['targets', 'boxes']) {
      const element = track(await mount(boatConfig({ look })));
      expect(one(element, '.dim')).toBeNull();
    }
  });

  for (const width of [800, 400]) {
    it(`shows the true image through each box at ${width} pixels wide`, async () => {
      const element = track(await mount(boatConfig({ look: 'spotlight' }), { width }));
      const image = one(element, '[part~="image"]').getBoundingClientRect();
      const windows = [...element.renderRoot.querySelectorAll('.layer > .window')];
      expect(windows).toHaveLength(3);
      for (const windowed of windows) {
        const style = getComputedStyle(windowed);
        const box = windowed.getBoundingClientRect();
        expect(style.backgroundImage).toContain('sailing-boat.svg');
        // The background is as large as the image, and offset so the image's own corner would
        // sit at the image's corner.
        const [sizeX, sizeY] = style.backgroundSize.split(' ').map((part) => px(part) / 100);
        expect(box.width * sizeX).toBeCloseTo(image.width, 0);
        expect(box.height * sizeY).toBeCloseTo(image.height, 0);
        const [posX, posY] = style.backgroundPosition.split(' ').map((part) => px(part) / 100);
        expect((box.width - image.width) * posX).toBeCloseTo(image.left - box.left, 0);
        expect((box.height - image.height) * posY).toBeCloseTo(image.top - box.top, 0);
      }
    });
  }

  it('shows the true image, unmagnified, through a speck of a box and one at the edge', async () => {
    const config = tiny('spotlight');
    config.regions.push({
      title: 'At the edge',
      placement: { x: 99, y: 99, width: 1, height: 1, rounding: 0 },
    });
    const element = track(await mount(config, { width: 400 }));
    const image = one(element, '[part~="image"]').getBoundingClientRect();
    const windows = [...element.renderRoot.querySelectorAll('.layer > .window')];
    const expected = [
      [0.4, 0.4],
      [0.99, 0.99],
    ];
    windows.forEach((windowed, index) => {
      const box = windowed.getBoundingClientRect();
      const style = getComputedStyle(windowed);
      // The window is the true box, not the enlarged button.
      expect(box.width).toBeCloseTo(image.width * 0.01, 0);
      expect(box.left).toBeCloseTo(image.left + image.width * expected[index][0], 0);
      expect(box.top).toBeCloseTo(image.top + image.height * expected[index][1], 0);
      const [sizeX] = style.backgroundSize.split(' ').map((part) => px(part) / 100);
      expect(box.width * sizeX).toBeCloseTo(image.width, 0);
      expect(style.pointerEvents).toBe('none');
    });
  });

  it('keeps a speck of a box at least 24 by 24 pixels', async () => {
    const element = track(await mount(tiny('spotlight'), { width: 320 }));
    const box = regionButtons(element)[0].getBoundingClientRect();
    expect(box.width).toBeGreaterThanOrEqual(24);
    expect(box.height).toBeGreaterThanOrEqual(24);
  });
});

describe('a narrow widget', () => {
  for (const look of ['targets', 'boxes', 'spotlight']) {
    it(`puts what opened below the image (${look})`, async () => {
      const element = track(await mount(boatConfig({ look }), { width: 320 }));
      await open(element, 0);
      const image = one(element, '[part~="image"]').getBoundingClientRect();
      const opened = popover(element).getBoundingClientRect();
      expect(opened.top).toBeGreaterThanOrEqual(image.bottom - 1);
      expect(inside(popover(element), element)).toBe(true);
      expect(opened.width).toBeGreaterThan(280);
    });
  }

  it('moves focus to what opened, since it is no longer next to its region', async () => {
    const element = track(await mount(boatConfig(), { width: 320 }));
    regionButtons(element)[0].focus();
    await open(element, 0);
    expect(element.renderRoot.activeElement).toBe(popover(element));
    expect(regionButtons(element)[0].getAttribute('aria-controls')).toBe(popover(element).id);
  });

  it('returns focus to the region when what opened below the image is closed', async () => {
    const element = track(await mount(boatConfig(), { width: 320 }));
    await open(element, 1);
    one(element, '[part~="popover"] button').click();
    await settle(element);
    expect(element.renderRoot.activeElement).toBe(regionButtons(element)[1]);
  });

  it('moves what opened when the widget becomes narrow', async () => {
    const element = track(await mount(boatConfig()));
    await open(element, 0);
    element.parentElement.style.inlineSize = '320px';
    await new Promise((resolve) => setTimeout(resolve, 50));
    await settle(element);
    const image = one(element, '[part~="image"]').getBoundingClientRect();
    expect(popover(element).getBoundingClientRect().top).toBeGreaterThanOrEqual(image.bottom - 1);
  });
});

describe('a region with no room beside it', () => {
  it('puts what opened below the image when the box fills the image’s height', async () => {
    const config = boatConfig({ look: 'boxes' });
    config.regions[0].placement = { x: 10, y: 5, width: 80, height: 90, rounding: 0 };
    const element = track(await mount(config));
    await open(element, 0);
    const image = one(element, '[part~="image"]').getBoundingClientRect();
    expect(popover(element).getBoundingClientRect().top).toBeGreaterThanOrEqual(image.bottom - 1);
  });
});

describe('right to left', () => {
  it('keeps every target on its region', async () => {
    const element = track(await mount(boatConfig(), { properties: { contentLanguage: 'ar' } }));
    const image = one(element, '[part~="image"]').getBoundingClientRect();
    const box = regionButtons(element)[0].getBoundingClientRect();
    expect(box.left + box.width / 2).toBeCloseTo(image.left + image.width * 0.66, 0);
  });

  it('keeps what opened inside the widget', async () => {
    const element = track(
      await mount(cornersConfig({ look: 'boxes' }), { properties: { contentLanguage: 'ar' } }),
    );
    for (let index = 0; index < 4; index += 1) {
      await open(element, index);
      expect(inside(popover(element), element)).toBe(true);
    }
  });
});

describe('pushed preferences', () => {
  it('changes with no transition when the host asks for reduced motion', async () => {
    const moving = track(await mount(boatConfig()));
    const still = track(await mount(boatConfig(), { properties: { reducedMotion: true } }));
    const duration = (element) =>
      px(getComputedStyle(one(element, '[part~="marker"]')).transitionDuration);
    // Not vacuous: the marker does have a transition until the host asks for none.
    expect(duration(moving)).toBeGreaterThan(0);
    expect(duration(still)).toBeLessThanOrEqual(0.001);
  });

  it('reads no preference from its environment', async () => {
    const source = await (await fetch('/widgets/image-hotspots/src/styles.css?raw')).text();
    expect(source).not.toMatch(/prefers-|forced-colors/);
  });
});
