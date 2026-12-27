// Shared by the placement control's tests: mount it the way an editor would (define the class
// under a tag, push properties, listen for the one event), and drive a pointer over it.
import { readPlacement } from '../../src/geometry.js';
import { customFields } from '../../src/authoring/index.js';
import { imageOf, rest } from './fixture.js';

export const TAG = 'webnubs-image-hotspots-placement';
const PlacementField = customFields[TAG];
let defined = 0;

export const box = (overrides = {}) => ({
  x: 20,
  y: 20,
  width: 30,
  height: 40,
  rounding: 0,
  ...overrides,
});

export function configWith(regions, overrides = {}) {
  return {
    image: imageOf(overrides, 'A sailing boat'),
    look: 'targets',
    regions: regions.map((placement, index) => ({ title: `Region ${index + 1}`, placement })),
    ...rest(overrides),
  };
}

export const frames = async (count = 2) => {
  for (let turn = 0; turn < count; turn += 1) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
};

/**
 * @param {{value?: unknown, config?: unknown, path?: string, label?: string, echo?: boolean}} [options]
 *   `echo: false` leaves the reported value unapplied, as a host that refused it would.
 */
export async function mountField(options = {}) {
  defined += 1;
  const tag = `${TAG}-case-${defined}`;
  customElements.define(tag, class extends PlacementField {});
  const frame = document.createElement('div');
  frame.style.cssText = 'inline-size:400px;margin:0;padding:0';
  const field = document.createElement(tag);
  const reported = [];
  const others = [];
  field.addEventListener('webnubs:field-change', (event) => {
    reported.push(event.detail.value);
    if (options.echo !== false) field.value = event.detail.value;
  });
  for (const type of ['input', 'change', 'click', 'keydown', 'pointerdown', 'pointerup']) {
    frame.addEventListener(type, (event) => others.push(event.type));
  }
  field.label = options.label ?? 'Where it is on the image';
  field.path = options.path ?? '/regions/0/placement';
  field.config = 'config' in options ? options.config : configWith([options.value]);
  field.value = options.value;
  frame.append(field);
  document.body.append(frame);
  const image = field.shadowRoot.querySelector('img');
  if (image !== null && image.getAttribute('src') && !image.complete) {
    await new Promise((resolve) => {
      image.addEventListener('load', resolve, { once: true });
      image.addEventListener('error', resolve, { once: true });
    });
  }
  await frames();
  return { field, frame, reported, others, root: field.shadowRoot };
}

export const input = (root, name) => root.querySelector(`input[name="${name}"]`);

export async function type(root, name, text) {
  const node = input(root, name);
  node.focus();
  node.value = text;
  node.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  await frames(1);
  return node;
}

/** A point on the image, given in percent of it, as client coordinates. */
export function at(root, x, y) {
  const rect = root.querySelector('.canvas').getBoundingClientRect();
  return {
    clientX: rect.left + (rect.width * x) / 100,
    clientY: rect.top + (rect.height * y) / 100,
  };
}

export function fire(target, type, point, pointerId = 7) {
  target.dispatchEvent(
    new PointerEvent(type, {
      ...point,
      pointerId,
      button: 0,
      isPrimary: true,
      bubbles: true,
      composed: true,
    }),
  );
}

/** Press on `target` at `from`, move through `to`, and release there. Points are in percent. */
export async function drag(root, target, from, to, end = 'pointerup') {
  const canvas = root.querySelector('.canvas');
  fire(target, 'pointerdown', at(root, ...from));
  fire(canvas, 'pointermove', at(root, (from[0] + to[0]) / 2, (from[1] + to[1]) / 2));
  fire(canvas, 'pointermove', at(root, ...to));
  fire(canvas, end, at(root, ...to));
  await frames(1);
}

export async function key(root, name, modifiers = {}) {
  const target = root.querySelector('.box');
  const event = new KeyboardEvent('keydown', {
    key: name,
    bubbles: true,
    composed: true,
    cancelable: true,
    ...modifiers,
  });
  target.dispatchEvent(event);
  await frames(1);
  return event;
}

export const legal = (value) => readPlacement(value) !== null;
