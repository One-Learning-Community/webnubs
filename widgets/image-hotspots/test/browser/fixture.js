// Shared by the browser tests: a recording host, a mount helper, and configs.
//
// The recording host is `widgets/rating/test/browser/fixture.js`'s, unchanged in behaviour.
// The image is this package's own example drawing, served by the test server, so a test can
// measure real layout. It is an `http:` address on this machine, which the widget permits beside `https:`.
import { PROTOCOL_REVISION } from '@webnubs/widget-base';
import { WidgetClass } from '../../src/index.js';
import boatUrl from '../../examples/media/sailing-boat.svg?no-inline';

const HOST_EVENT_TYPE = 'webnubs:host';
let defined = 0;

export const IMAGE = new URL(boatUrl, location.href).href;
export const MISSING_IMAGE = new URL('/no-such-folder/no-such-image.png', location.href).href;

export function recordingHost(options = {}) {
  const host = {
    events: [],
    announcements: [],
    reads: [],
    writes: [],
    stored: options.stored,
    detach: () => {},
  };
  const services = {
    async readState(scope) {
      host.reads.push(scope);
      if (host.stored === undefined) return { ok: true, found: false };
      return { ok: true, found: true, value: host.stored };
    },
    async writeState(scope, value) {
      host.writes.push(value);
      host.stored = value;
      return { ok: true };
    },
    recordEvent(event) {
      host.events.push(event);
    },
    announce(message) {
      host.announcements.push(message);
    },
  };
  const listener = (event) => {
    event.detail.version = PROTOCOL_REVISION;
    event.detail.connect = () => services;
    event.stopPropagation();
  };
  document.addEventListener(HOST_EVENT_TYPE, listener);
  host.detach = () => document.removeEventListener(HOST_EVENT_TYPE, listener);
  return host;
}

export async function settle(element) {
  for (let turn = 0; turn < 8; turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (element?.updateComplete !== undefined) await element.updateComplete;
  }
}

/** Wait until the widget's image has loaded or failed, then for the render that follows. */
export async function imageSettled(element) {
  const image = element.renderRoot.querySelector('img');
  if (image !== null && !image.complete) {
    await new Promise((resolve) => {
      image.addEventListener('load', resolve, { once: true });
      image.addEventListener('error', resolve, { once: true });
    });
  }
  await settle(element);
}

/**
 * Mount the widget in a box of a known width.
 *
 * @param {unknown} config
 * @param {{width?: number, properties?: object}} [options]
 */
export async function mount(config, options = {}) {
  defined += 1;
  const tag = `webnubs-image-hotspots-case-${defined}`;
  customElements.define(tag, class extends WidgetClass {});
  const frame = document.createElement('div');
  frame.style.cssText = `inline-size:${options.width ?? 800}px;margin:0;padding:0`;
  const element = document.createElement(tag);
  element.config = config;
  element.contentInstanceId = 'instance-1';
  element.widgetId = 'hotspots-1';
  Object.assign(element, options.properties ?? {});
  frame.append(element);
  document.body.append(frame);
  await settle(element);
  await imageSettled(element);
  return element;
}

export const one = (element, selector) => element.renderRoot.querySelector(selector);
export const all = (element, selector) => [...element.renderRoot.querySelectorAll(selector)];
export const regionButtons = (element) => all(element, 'button[part~="region"]');
export const popover = (element) => one(element, '[part~="popover"]');
export const verbs = (host) => host.events.map((event) => event.verb);

export async function open(element, index) {
  regionButtons(element)[index].click();
  await settle(element);
}

export async function press(element, target, key) {
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true }));
  await settle(element);
}

const box = (x, y, width, height, rounding = 0) => ({ x, y, width, height, rounding });

/**
 * The image as the settings store it. Tests name the address (`image`) and the description
 * (`alt`) flat; a member given as `undefined` is left out. Pass `asset` to store something
 * else where the image goes.
 */
export function imageOf(overrides, alt) {
  if ('asset' in overrides) return overrides.asset;
  const stored = { src: IMAGE, alt };
  if ('image' in overrides) stored.src = overrides.image;
  if ('alt' in overrides) stored.alt = overrides.alt;
  for (const key of Object.keys(stored)) if (stored[key] === undefined) delete stored[key];
  return stored;
}

/** An override object without the three names {@link imageOf} reads. */
export const rest = (overrides) =>
  Object.fromEntries(
    Object.entries(overrides).filter(([key]) => !['image', 'alt', 'asset'].includes(key)),
  );

export function boatConfig(overrides = {}) {
  return {
    image: imageOf(overrides, 'A sailing boat seen from the side'),
    look: 'targets',
    regions: [
      {
        title: 'Mainsail',
        text: 'The **largest** sail. It is set behind the mast.',
        placement: box(51, 15, 30, 49),
      },
      {
        title: 'Jib',
        text: 'The smaller sail in front of the mast.',
        placement: box(27, 20, 22, 44),
      },
      { title: 'Hull', placement: box(21, 66, 61, 15, 20) },
    ],
    ...rest(overrides),
  };
}

/** One region in each corner of the image, and one that fills its middle. */
export function cornersConfig(overrides = {}) {
  return boatConfig({
    regions: [
      { title: 'Top left', text: 'In the corner.', placement: box(0, 0, 6, 6) },
      { title: 'Top right', text: 'In the corner.', placement: box(94, 0, 6, 6) },
      { title: 'Bottom left', text: 'In the corner.', placement: box(0, 94, 6, 6) },
      { title: 'Bottom right', text: 'In the corner.', placement: box(94, 94, 6, 6) },
    ],
    ...overrides,
  });
}

/** Whether `inner`'s box lies inside `outer`'s, to within a pixel. */
export function inside(inner, outer) {
  const a = inner.getBoundingClientRect();
  const b = outer.getBoundingClientRect();
  return (
    a.left >= b.left - 1 && a.top >= b.top - 1 && a.right <= b.right + 1 && a.bottom <= b.bottom + 1
  );
}
