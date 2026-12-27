// What a learner sees when the content cannot be shown.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { boatConfig, mount, one, recordingHost, regionButtons } from './fixture.js';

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

describe('notices', () => {
  it('renders nothing before a configuration arrives', async () => {
    const element = track(await mount(undefined));
    expect(one(element, '.notice')).toBeNull();
    expect(regionButtons(element)).toEqual([]);
  });

  it('says there is nothing to open when there are no regions', async () => {
    for (const regions of [[], undefined]) {
      const element = track(await mount(boatConfig({ regions })));
      expect(one(element, '.notice-heading').textContent.trim()).toBe(
        'This image has nothing to open',
      );
      expect(one(element, 'img')).toBeNull();
    }
  });

  it('shows the error notice when regions are not a list', async () => {
    const element = track(await mount(boatConfig({ regions: 'three' })));
    expect(one(element, '.notice-heading').textContent.trim()).toBe(
      'This activity could not be shown',
    );
  });

  it('shows the error notice, and no part of the image, when a region has no usable placement', async () => {
    const config = boatConfig();
    config.regions[1].placement = { x: 10, y: 10, width: 0, height: 10, rounding: 0 };
    const element = track(await mount(config));
    expect(one(element, '.notice-heading').textContent.trim()).toBe(
      'This activity could not be shown',
    );
    expect(regionButtons(element)).toEqual([]);
  });

  it('shows the error notice when a region has no title', async () => {
    const config = boatConfig();
    delete config.regions[0].title;
    const element = track(await mount(config));
    expect(one(element, '.notice')).not.toBeNull();
  });

  it('shows the error notice when there is no image or no description of it', async () => {
    for (const overrides of [
      { image: undefined },
      { alt: '' },
      { image: ['java', 'script:alert(1)'].join('') },
      { image: 'media/boat.svg' },
      { image: 'http://cdn.example.org/boat.svg' },
      // A bare address is what content held before an image became an asset.
      { asset: 'https://cdn.example.org/boat.svg' },
      { asset: undefined },
    ]) {
      const element = track(await mount(boatConfig(overrides)));
      expect(one(element, '.notice'), JSON.stringify(overrides)).not.toBeNull();
      expect(one(element, 'img')).toBeNull();
    }
  });

  it('draws content with no look as targets', async () => {
    const element = track(await mount(boatConfig({ look: undefined })));
    expect(one(element, '[data-look]').dataset.look).toBe('targets');
    expect(one(element, '.notice')).toBeNull();
    expect(regionButtons(element)).toHaveLength(3);
  });

  it('draws an unknown look as targets', async () => {
    const element = track(await mount(boatConfig({ look: 'glow' })));
    expect(one(element, '[data-look]').dataset.look).toBe('targets');
    expect(regionButtons(element)).toHaveLength(3);
  });
});
