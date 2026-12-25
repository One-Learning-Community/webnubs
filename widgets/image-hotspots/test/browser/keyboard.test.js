// The keyboard: Escape, focus, and two regions in the same place.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  boatConfig,
  mount,
  one,
  open,
  popover,
  press,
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

describe('the keyboard', () => {
  it('closes on Escape from the region’s button and keeps focus there', async () => {
    const element = track(await mount(boatConfig()));
    const button = regionButtons(element)[0];
    button.focus();
    await open(element, 0);
    await press(element, button, 'Escape');
    expect(popover(element)).toBeNull();
    expect(element.renderRoot.activeElement).toBe(regionButtons(element)[0]);
  });

  it('closes on Escape from inside what opened and returns focus to the region', async () => {
    const element = track(await mount(boatConfig()));
    await open(element, 1);
    const close = one(element, '[part~="popover"] button');
    close.focus();
    await press(element, close, 'Escape');
    expect(popover(element)).toBeNull();
    expect(element.renderRoot.activeElement).toBe(regionButtons(element)[1]);
  });

  it('keeps focus in what opened when it moves from beside its region to below the image', async () => {
    const element = track(await mount(boatConfig()));
    await open(element, 0);
    popover(element).querySelector('button').focus();
    expect(popover(element).contains(element.renderRoot.activeElement)).toBe(true);
    // Narrow the box it sits in, as a zoom or a turned phone would.
    element.parentElement.style.inlineSize = '320px';
    for (let turn = 0; turn < 3; turn += 1) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      await settle(element);
    }
    expect(popover(element).classList.contains('popover--panel')).toBe(true);
    expect(popover(element).contains(element.renderRoot.activeElement)).toBe(true);
  });

  it('does nothing on Escape when nothing is open', async () => {
    const element = track(await mount(boatConfig()));
    const button = regionButtons(element)[0];
    button.focus();
    await press(element, button, 'Escape');
    expect(popover(element)).toBeNull();
  });

  it('reaches two regions drawn in the same place', async () => {
    const config = boatConfig();
    config.regions[1].placement = { ...config.regions[0].placement };
    const element = track(await mount(config));
    const [first, second] = regionButtons(element);
    expect(first.tabIndex).toBe(0);
    expect(second.tabIndex).toBe(0);
    second.focus();
    expect(element.renderRoot.activeElement).toBe(second);
  });

  it('focuses the first region when the host calls focus()', async () => {
    const element = track(await mount(boatConfig()));
    element.focus();
    expect(element.renderRoot.activeElement).toBe(regionButtons(element)[0]);
  });

  it('focuses the open region when the host calls focus()', async () => {
    const element = track(await mount(boatConfig()));
    await open(element, 2);
    regionButtons(element)[2].blur();
    element.focus();
    expect(element.renderRoot.activeElement).toBe(regionButtons(element)[2]);
  });
});
