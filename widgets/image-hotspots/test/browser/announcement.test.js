// What is announced through the host's live region.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { boatConfig, mount, open, recordingHost } from './fixture.js';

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

describe('announcements', () => {
  it('announces a region when it opens, with its title, its number and the total', async () => {
    const element = track(await mount(boatConfig()));
    await open(element, 1);
    expect(host.announcements).toEqual(['Opened Jib, 2 of 3']);
  });

  it('announces nothing when a region closes', async () => {
    const element = track(await mount(boatConfig()));
    await open(element, 1);
    await open(element, 1);
    expect(host.announcements).toHaveLength(1);
  });

  it('announces each open, including a region opened before', async () => {
    const element = track(await mount(boatConfig()));
    await open(element, 0);
    await open(element, 1);
    await open(element, 0);
    expect(host.announcements).toEqual([
      'Opened Mainsail, 1 of 3',
      'Opened Jib, 2 of 3',
      'Opened Mainsail, 1 of 3',
    ]);
  });

  it('has no live region of its own', async () => {
    const element = track(await mount(boatConfig()));
    await open(element, 0);
    expect(
      element.renderRoot.querySelector(
        '[aria-live], [role="status"], [role="alert"], [role="log"]',
      ),
    ).toBeNull();
  });
});
