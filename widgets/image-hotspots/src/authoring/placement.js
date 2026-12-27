// The placement control: the editor field an author uses to say where a region is on the image.
//
// It edits one value, `{ x, y, width, height, rounding }`, all percentages of the image (see
// `../geometry.js`). The author draws a box on the image, moves it, resizes it by a corner, or
// types the five numbers. The numbers are always there, so nothing needs a pointer.
//
// WHAT IT IS GIVEN AND WHAT IT GIVES BACK. The host sets properties on it: `value`, the whole
// `config` (AUTHORING-032, which is how it can show the image and the other regions), its own
// `path` in that config, and `label`. It answers with one event, `webnubs:field-change`, whose
// `detail.value` is always a placement the form schema accepts. It never changes `config` or the
// value object it was handed (AUTHORING-033), and lets no other event out of its shadow root.
//
// WHAT IT LEAVES ALONE. No label, description or error of the field: the host draws those around
// it (FORM-016). No preference read from the environment, no network call beyond showing the
// image the author chose, no registration, and no import of anything a host provides: this is a
// plain element, so it works in any editor without an import map.
//
// ITS OWN WORDS ARE ENGLISH IN THIS BUILD. The host hands a custom control a locale but no
// catalog, so translating the input names and the hint below would mean this module carrying its
// own word tables. It does not yet; the words are gathered in one object so that it can.

import { MIN_SIZE, clampPlacement, readPlacement, trimPlacement } from '../geometry.js';
import STYLES from './placement.css?inline';

const FIELD_CHANGE_EVENT = 'webnubs:field-change';
const MEMBERS = Object.freeze(['x', 'y', 'width', 'height', 'rounding']);
const CORNERS = Object.freeze(['nw', 'ne', 'sw', 'se']);

/** What a number the author has not given yet is taken to be, once they type another. */
const DEFAULTS = Object.freeze({ x: 0, y: 0, width: 20, height: 20, rounding: 0 });

/** A press and release closer together than this, in percent, is a click and not a drag. */
const CLICK = 1;

const WORDS = Object.freeze({
  x: 'Left %',
  y: 'Top %',
  width: 'Width %',
  height: 'Height %',
  rounding: 'Rounding %',
  box: 'Arrow keys move the box. Shift with the arrow keys resizes it.',
  noImage: 'Choose an image above to draw this region on it. Until then you can type the numbers.',
  failed:
    'The image could not be loaded, so the region cannot be drawn on it. You can still type the numbers.',
  draw: 'Drag on the image to draw this region, or click it to place one.',
  edit: 'Drag the box to move it, or a corner to resize it. With the box focused, the arrow keys move it and Shift with the arrow keys resizes it. Drag elsewhere on the image to draw it again.',
});

const PATH = /^\/regions\/(\d+)\/placement$/;

let sheet = null;
function styleSheet() {
  if (sheet === null) {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
  }
  return sheet;
}

const own = (object, key) =>
  object !== null && typeof object === 'object' && Object.hasOwn(object, key)
    ? object[key]
    : undefined;

/** The address when it is one this control will show: absolute, and http or https. */
function imageAddress(config) {
  // The image is an asset in the settings: `{src, alt}`.
  const address = own(own(config, 'image'), 'src');
  if (typeof address !== 'string' || address === '') return null;
  try {
    const parsed = new URL(address);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
  } catch {
    return null;
  }
}

function element(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function place(node, placement) {
  node.style.setProperty('left', `${placement.x}%`);
  node.style.setProperty('top', `${placement.y}%`);
  node.style.setProperty('width', `${placement.width}%`);
  node.style.setProperty('height', `${placement.height}%`);
  node.style.setProperty('border-radius', `${placement.rounding}%`);
}

const same = (a, b) =>
  a !== null && b !== null && MEMBERS.every((member) => a[member] === b[member]);

export class PlacementField extends HTMLElement {
  #value = undefined;
  #config = null;
  #path = '';
  #label = '';

  /** The five numbers as far as they are known: a finite number, or `null`. */
  #numbers = { x: null, y: null, width: null, height: null, rounding: null };

  /** `'none'`, `'loading'`, `'ready'` or `'failed'`, for the address in `#address`. */
  #image = 'none';
  #address = null;

  /** The gesture in progress, or `null`. */
  #drag = null;

  #canvas = element('div', 'canvas');
  #picture = element('img', 'picture');
  #others = element('div', 'others');
  #box = null;
  #hint = element('p', 'hint');
  #inputs = {};

  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open' });
    root.adoptedStyleSheets = [styleSheet()];

    this.#picture.alt = '';
    this.#picture.draggable = false;
    this.#picture.addEventListener('load', () => this.#loaded('ready'));
    this.#picture.addEventListener('error', () => this.#loaded('failed'));
    this.#canvas.hidden = true;
    this.#canvas.append(this.#picture, this.#others);
    this.#canvas.addEventListener('pointerdown', (event) => this.#onPointerDown(event));
    this.#canvas.addEventListener('pointermove', (event) => this.#onPointerMove(event));
    this.#canvas.addEventListener('pointerup', (event) => this.#onPointerUp(event));
    this.#canvas.addEventListener('pointercancel', () => this.#onPointerCancel());
    // Capture can be lost without a cancel (the image is hidden mid-drag, the window loses the
    // pointer). Without this the drag would stay live and follow a hovering mouse.
    this.#canvas.addEventListener('lostpointercapture', () => this.#onPointerCancel());

    const numbers = element('div', 'numbers');
    for (const member of MEMBERS) {
      const label = element('label', 'number');
      const name = element('span', 'number-name');
      name.textContent = WORDS[member];
      const input = element('input');
      input.type = 'number';
      input.name = member;
      input.min = member === 'width' || member === 'height' ? String(MIN_SIZE) : '0';
      input.max = member === 'rounding' ? '50' : '100';
      input.step = 'any';
      input.inputMode = 'decimal';
      input.addEventListener('input', () => this.#onNumber(member, input));
      input.addEventListener('blur', () => this.#showNumber(member, true));
      label.append(name, input);
      numbers.append(label);
      this.#inputs[member] = input;
    }

    // The inputs' own events are composed and would reach the page as if the host's form had
    // changed. This control speaks only through `webnubs:field-change`.
    for (const type of ['input', 'change']) {
      root.addEventListener(type, (event) => event.stopPropagation());
    }

    root.append(this.#canvas, this.#hint, numbers);
    this.#draw();
  }

  /**
   * A host may set properties on the element before it is defined. Those land as plain
   * properties of the object and would hide the accessors below, so each is taken off and put
   * back through its setter.
   */
  connectedCallback() {
    for (const name of ['value', 'config', 'path', 'label']) {
      if (!Object.hasOwn(this, name)) continue;
      const held = this[name];
      delete this[name];
      this[name] = held;
    }
  }

  // ── What the host sets ─────────────────────────────────────────────────────────────────

  set value(next) {
    this.#value = next;
    for (const member of MEMBERS) {
      const number = own(next, member);
      this.#numbers[member] = typeof number === 'number' && Number.isFinite(number) ? number : null;
    }
    this.#draw();
  }

  get value() {
    return this.#value;
  }

  set config(next) {
    this.#config = next !== null && typeof next === 'object' ? next : null;
    this.#draw();
  }

  get config() {
    return this.#config;
  }

  set path(next) {
    this.#path = typeof next === 'string' ? next : '';
    this.#draw();
  }

  get path() {
    return this.#path;
  }

  set label(next) {
    this.#label = typeof next === 'string' ? next : '';
    this.#draw();
  }

  get label() {
    return this.#label;
  }

  focus() {
    this.#inputs.x.focus();
    return this.shadowRoot.activeElement === this.#inputs.x;
  }

  // ── Reporting ──────────────────────────────────────────────────────────────────────────

  /** The stored value as a placement, or `null` when it is not one yet. */
  #current() {
    return readPlacement(this.#value);
  }

  #report(next) {
    this.dispatchEvent(new CustomEvent(FIELD_CHANGE_EVENT, { detail: { value: next } }));
  }

  // ── The numbers ────────────────────────────────────────────────────────────────────────

  #onNumber(member, input) {
    const number = input.valueAsNumber;
    if (!Number.isFinite(number)) return;
    const base = { ...DEFAULTS };
    for (const other of MEMBERS) {
      if (this.#numbers[other] !== null) base[other] = this.#numbers[other];
    }
    base[member] = number;
    const next = clampPlacement(base);
    this.#numbers = { ...next };
    this.#report(next);
  }

  /**
   * Show one number in its input. The input the author is typing in is left alone while it
   * already says the same number, so `2.` is not rewritten to `2` under their cursor.
   */
  #showNumber(member, force = false) {
    const input = this.#inputs[member];
    const shown = this.#drag?.draft ?? null;
    const number = shown === null ? this.#numbers[member] : shown[member];
    const text = number === null ? '' : String(number);
    const typing = this.shadowRoot.activeElement === input;
    if (!force && typing && input.valueAsNumber === number) return;
    if (input.value !== text) input.value = text;
  }

  // ── The pointer ────────────────────────────────────────────────────────────────────────

  /** A pointer position in percent of the image. */
  #point(event, clamp) {
    const rect = this.#canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    if (!clamp) return { x, y };
    return { x: Math.min(100, Math.max(0, x)), y: Math.min(100, Math.max(0, y)) };
  }

  #onPointerDown(event) {
    // One gesture at a time: a second finger does not take over the first one's drag.
    if (this.#drag !== null) return;
    if (event.button !== 0 || this.#image !== 'ready') return;
    const origin = this.#current();
    const target = event.target instanceof Element ? event.target : null;
    const handle = target?.closest('.handle') ?? null;
    const onBox = target?.closest('.box') ?? null;
    let mode = 'draw';
    if (origin !== null && handle !== null) mode = 'resize';
    else if (origin !== null && onBox !== null) mode = 'move';
    this.#drag = {
      mode,
      origin,
      corner: handle?.dataset.corner ?? null,
      start: this.#point(event, mode !== 'move'),
      draft: null,
      pointer: event.pointerId,
    };
    try {
      this.#canvas.setPointerCapture(event.pointerId);
    } catch {
      // A pointer the browser does not know cannot be captured; the drag still works inside
      // the image.
    }
  }

  /** The placement a gesture has reached with the pointer at `event`, or `null` for none yet. */
  #reached(event) {
    const { mode, origin, corner, start } = this.#drag;
    if (mode === 'move') {
      const point = this.#point(event, false);
      const next = clampPlacement({
        ...origin,
        x: origin.x + point.x - start.x,
        y: origin.y + point.y - start.y,
      });
      return same(next, origin) ? null : next;
    }
    const point = this.#point(event, true);
    if (mode === 'draw') {
      const width = Math.abs(point.x - start.x);
      const height = Math.abs(point.y - start.y);
      if (width < CLICK && height < CLICK) return null;
      return clampPlacement({
        x: Math.min(point.x, start.x),
        y: Math.min(point.y, start.y),
        width,
        height,
        rounding: origin?.rounding ?? 0,
      });
    }
    // Resize: the corner opposite the one held stays where it was.
    const fixed = {
      x: corner.endsWith('w') ? origin.x + origin.width : origin.x,
      y: corner.startsWith('n') ? origin.y + origin.height : origin.y,
    };
    return clampPlacement({
      x: Math.min(point.x, fixed.x),
      y: Math.min(point.y, fixed.y),
      width: Math.abs(point.x - fixed.x),
      height: Math.abs(point.y - fixed.y),
      rounding: origin.rounding,
    });
  }

  #onPointerMove(event) {
    if (this.#drag === null || event.pointerId !== this.#drag.pointer) return;
    // A mouse that moves with no button down has let go somewhere this element did not see.
    if (event.pointerType === 'mouse' && event.buttons === 0) {
      this.#onPointerCancel();
      return;
    }
    this.#drag.draft = this.#reached(event);
    this.#draw();
  }

  #onPointerUp(event) {
    if (this.#drag === null || event.pointerId !== this.#drag.pointer) return;
    const { mode, origin } = this.#drag;
    let next = this.#reached(event);
    if (next === null && mode === 'draw' && origin === null) {
      // A click on an image with no region yet: a box of the default size around the click.
      // With a region already drawn, a stray click must not throw it away.
      const point = this.#point(event, true);
      next = clampPlacement({
        ...DEFAULTS,
        x: point.x - DEFAULTS.width / 2,
        y: point.y - DEFAULTS.height / 2,
      });
    }
    this.#drag = null;
    this.#draw();
    if (next !== null) this.#report(next);
  }

  #onPointerCancel() {
    if (this.#drag === null) return;
    this.#drag = null;
    this.#draw();
  }

  // ── The keyboard ───────────────────────────────────────────────────────────────────────

  #onKeydown(event) {
    const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const move = moves[event.key];
    const current = this.#current();
    if (move === undefined || current === null) return;
    event.preventDefault();
    const step = event.altKey ? 0.1 : 1;
    const [dx, dy] = [move[0] * step, move[1] * step];
    const next = clampPlacement(
      event.shiftKey
        ? { ...current, width: current.width + dx, height: current.height + dy }
        : { ...current, x: current.x + dx, y: current.y + dy },
    );
    if (!same(next, current)) this.#report(next);
  }

  // ── Drawing ────────────────────────────────────────────────────────────────────────────

  #loaded(state) {
    this.#image = state;
    this.#draw();
  }

  #makeBox() {
    const box = element('button', 'box');
    box.type = 'button';
    for (const corner of CORNERS) {
      const handle = element('span', 'handle');
      handle.dataset.corner = corner;
      box.append(handle);
    }
    box.addEventListener('keydown', (event) => this.#onKeydown(event));
    return box;
  }

  #draw() {
    const address = imageAddress(this.#config);
    if (address !== this.#address) {
      this.#address = address;
      if (address === null) {
        this.#image = 'none';
        this.#picture.removeAttribute('src');
      } else {
        this.#image = 'loading';
        this.#picture.src = address;
      }
    }
    const ready = this.#image === 'ready';
    this.#canvas.hidden = !ready;

    // Until a drawn box takes shape, the one that is there stays: removing it for the length of
    // a click would flicker, and would drop keyboard focus from it.
    const current = this.#current();
    const shown = this.#drag?.draft ?? (current === null ? null : trimPlacement(current));
    if (ready && shown !== null) {
      if (this.#box === null) {
        this.#box = this.#makeBox();
        this.#canvas.append(this.#box);
      }
      place(this.#box, shown);
      this.#box.setAttribute(
        'aria-label',
        [this.#label.trim(), WORDS.box].filter((part) => part !== '').join('. '),
      );
    } else if (this.#box !== null) {
      this.#box.remove();
      this.#box = null;
    }

    // The other regions, faintly, so this one can be placed against them.
    const mine = PATH.exec(this.#path);
    const index = mine === null ? -1 : Number(mine[1]);
    const regions = own(this.#config, 'regions');
    const others = [];
    if (ready && Array.isArray(regions)) {
      regions.forEach((region, position) => {
        const placement = position === index ? null : readPlacement(own(region, 'placement'));
        if (placement === null) return;
        const other = element('div', 'other');
        place(other, trimPlacement(placement));
        other.textContent = String(position + 1);
        others.push(other);
      });
    }
    this.#others.replaceChildren(...others);

    let hint = '';
    if (this.#image === 'none') hint = WORDS.noImage;
    else if (this.#image === 'failed') hint = WORDS.failed;
    else if (ready) hint = this.#current() === null ? WORDS.draw : WORDS.edit;
    this.#hint.textContent = hint;

    for (const member of MEMBERS) this.#showNumber(member);
  }
}
