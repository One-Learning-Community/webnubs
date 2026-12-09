// What a child carries, what the container never touched, and where the heading gets its name.
//
// ── THE CENTRAL ASSERTION IS AN ENUMERATION, AND THAT IS THE WHOLE POINT ──
//
// `CONTAINER-024` forbids a container passing a reference to itself, its own identity, or a
// child's position into that child. A test that checked "the container did not set
// `parentWidgetId`" would prove only that the container did not set THE ONE NAME THE TEST
// HAPPENED TO THINK OF — and the names an implementer reaches for are `parent`, `container`,
// `index`, `position`, `stepIndex`, `isCurrent` and a dozen more, each of which needs its own
// line in a list somebody has to remember to extend. The enumeration proves the complement:
// every own property on the child is compared against the set the HOST is known to write, and
// anything else is named by the failure.
//
// ── THE EXPECTED SET IS DERIVED THREE WAYS, AND THE STRONGEST OF THEM IS A DIFFERENTIAL ──
//
// 1. A CONTROL WIDGET OF THE SAME CLASS IS MOUNTED TOP-LEVEL IN THE SAME ENVELOPE, by the
//    same viewer, in the same boot. Whatever the host writes onto a widget it writes onto
//    that one too, so the expected set is OBSERVED rather than transcribed. A viewer that
//    adds a fourth preference property, a fifth state-key half, or anything else adds it to
//    both sides of the subtraction and this test keeps passing WITHOUT AN EDIT — which is the
//    correct outcome, because a new host-set property is not a container reaching into a
//    child and a test that failed on one would be a test somebody eventually deletes.
// 2. THE DIFFERENCE IS THEN CHECKED AGAINST `CHILD_AVAILABILITY_PROPERTY`, imported from
//    `packages/viewer/src/container-push.js`. A container child gets exactly one thing a
//    top-level widget does not — `CONTAINER-021`'s availability flag — and the name comes from
//    the exported constant rather than from this file, so a rename moves both together.
// 3. AND THE PREFERENCE NAMES ARE CHECKED AGAINST `readPreferences`'s OWN KEYS, imported from
//    `packages/viewer/src/chrome/preferences.js`. That is the one the plan asked after by
//    name: a fourth preference property appears in those keys the moment it exists, so the
//    positive half of this test grows with the viewer instead of going quietly stale.
//
// The imports are BY RELATIVE PATH and create no package edge, on the precedent `./fixture.js`
// states and `packages/viewer/test/browser/end-to-end.test.js` set in the other direction.
//
// ── AND THE BEHAVIOURAL HALF IS THE WEAKER HALF, WHICH IS SAID HERE RATHER THAN DISCOVERED ──
//
// A recorder can only show the container did not reach ON THE INPUTS THIS FILE SUPPLIED. It
// cannot show there is no branch that would. `widgets/container/test/no-child-reach.test.js`
// asserts the same facts FROM SOURCE, and that is the stronger half; this one
// is what catches a reach that a source scan reads as innocent.

import { afterEach, describe, expect, it } from 'vitest';

import { readPreferences } from '../../../../packages/viewer/src/chrome/preferences.js';
import { CHILD_AVAILABILITY_PROPERTY } from '../../../../packages/viewer/src/container-push.js';
import { WidgetClass } from '../../src/index.js';
import {
  boot,
  containerElement,
  inside,
  moduleSeam,
  settle,
  teardown,
  widgetEntry,
} from './fixture.js';

afterEach(teardown);

/** The event a widget dispatches to find a host (CHANNEL-001, STANDALONE-003). */
const HOST_EVENT_TYPE = 'webnubs:host';

/**
 * A leaf that writes exactly ONE property on itself, so the enumeration has one known term.
 *
 * `services` and nothing else. A leaf that set three fields of its own would make every
 * difference below need a subtraction the reader has to trust; one makes the arithmetic
 * visible. `data-upgraded` is an ATTRIBUTE rather than a property and is how `./fixture.js`
 * finds leaves, so it is on the attribute side of the same accounting.
 */
class PlainLeaf extends HTMLElement {
  connectedCallback() {
    this.dataset.upgraded = 'leaf';

    if (this.shadowRoot === null) {
      const root = this.attachShadow({ mode: 'open' });
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = `answer for ${this.widgetId}`;
      root.append(button);
    }

    const detail = { version: null, connect: null };
    this.dispatchEvent(new CustomEvent(HOST_EVENT_TYPE, { detail, bubbles: true, composed: true }));
    if (typeof detail.connect === 'function') {
      this.services = detail.connect({ capabilities: ['recordEvent'], widgetName: 'plain-leaf' });
    }
  }

  /** `FOCUS-001`. Declines, so no case here depends on where focus went. */
  focus() {
    return false;
  }
}

const CONTAINER_PATH = './container.js';
const LEAF_PATH = './plain-leaf.js';

const seam = () =>
  moduleSeam(
    new Map([
      [CONTAINER_PATH.slice(1), WidgetClass],
      [LEAF_PATH.slice(1), PlainLeaf],
    ]),
  );

/**
 * A container with two labelled steps, and a CONTROL widget of the same class beside it.
 *
 * THE CONTROL IS TOP-LEVEL AND IN NO CONTAINER, which is what makes the subtraction below a
 * measurement of containment rather than of mounting.
 *
 * @param {ReadonlyArray<object>} slots
 * @returns {object}
 */
function envelope(slots) {
  return {
    schemaVersion: 1,
    contentInstanceId: 'element-instance',
    widgets: [
      widgetEntry(
        { widgetId: 'assembly', path: CONTAINER_PATH },
        {
          slots,
          aggregationPolicy: 'mean',
          unattemptedChildPolicy: 'exclude-from-denominator',
        },
      ),
      ...slots.map((slot) => widgetEntry({ widgetId: slot.childWidgetId, path: LEAF_PATH })),
      widgetEntry({ widgetId: 'unclaimed-control', path: LEAF_PATH }),
    ],
  };
}

const LABELLED = [
  { slotId: 'intro', childWidgetId: 'child-alpha', label: 'Warm up' },
  { slotId: 'finale', childWidgetId: 'child-beta', label: 'The real question' },
];

const UNLABELLED = [
  { slotId: 'intro', childWidgetId: 'child-alpha', label: null },
  { slotId: 'finale', childWidgetId: 'child-beta', label: null },
];

/**
 * Boot and hand back the container, its children, and the top-level control.
 *
 * @param {ReadonlyArray<object>} [slots]
 */
async function scenario(slots = LABELLED) {
  const booted = await boot(envelope(slots), { resolveModule: seam() });
  const container = containerElement(booted.root);
  const leaves = [...booted.root.querySelectorAll('[data-upgraded="leaf"]')];
  return {
    ...booted,
    container,
    first: leaves.find((leaf) => leaf.widgetId === 'child-alpha'),
    second: leaves.find((leaf) => leaf.widgetId === 'child-beta'),
    control: leaves.find((leaf) => leaf.widgetId === 'unclaimed-control'),
    next: inside(container, '[part="next"]'),
    previous: inside(container, '[part="previous"]'),
    heading: inside(container, '[part="step-heading"]'),
  };
}

/** Own property names, sorted, so two sets compare as sets rather than as insertion orders. */
const ownProps = (element) => Object.getOwnPropertyNames(element).sort();

/** Attribute names, sorted. */
const attrs = (element) => [...element.attributes].map((a) => a.name).sort();

/** Walk every step forward and back, which is the whole of what a learner can do here. */
async function traverse({ next, previous }) {
  next.click();
  await settle(2);
  next.click();
  await settle(2);
  previous.click();
  await settle(2);
  previous.click();
  await settle(2);
}

/**
 * Shadow every reachable property of one element with a recorder, and answer with the log.
 *
 * ── THE NAME LIST IS ENUMERATED FROM THE PLATFORM RATHER THAN WRITTEN DOWN ──
 *
 * The element's own properties plus every name on its prototype chain up to and including
 * `EventTarget.prototype`. That is `title`, `hidden`, `id`, `className`, `slot`, `dataset`,
 * `tagName`, `innerHTML`, `children`, `shadowRoot`, `assignedSlot`, `getAttribute`,
 * `querySelector`, `attachShadow` and every other member of the surface a container could
 * reach for — derived, so a name nobody thought of is covered by the same line as the ones
 * that were. This is the difference between a recorder and a list of suspicions.
 *
 * Each shadow DELEGATES to the original descriptor with the correct receiver, so the element
 * keeps working while it is watched. Methods are recorded as CALLS and everything else as
 * READS, because those are two different accusations: reading `child.title` to build a nicer
 * heading is `CONTAINER-017`'s privilege leak, and calling anything but `focus` is CS-3's.
 *
 * ── READS ARE SPLIT BY WHETHER A RECORDED CALL WAS ON THE STACK, AND THE SPLIT IS THE POINT ──
 *
 * `reads` holds what the CALLER touched of its own accord. `nested` holds what happened while
 * one of this element's own recorded methods was executing — which on the mount box is the
 * host's `focus` delegation reading its own `firstElementChild`, an act of the host on the
 * host's own node and nothing to do with the container. Folding the two together would make
 * `reads` non-empty for a container that read nothing, and the obvious repair — relaxing the
 * expectation to allow that one name — would then also allow a container that read it.
 *
 * @param {Element} element
 * @returns {{reads: string[], nested: string[], calls: string[], release: () => void}}
 */
function record(element) {
  /** @type {string[]} */
  const reads = [];
  /** @type {string[]} */
  const nested = [];
  /** @type {string[]} */
  const calls = [];
  let depth = 0;

  /** @type {Array<{name: string, descriptor: PropertyDescriptor} | {name: string}>} */
  const installed = [];

  /** @type {Map<string, {descriptor: PropertyDescriptor, owner: object}>} */
  const found = new Map();
  for (const name of Object.getOwnPropertyNames(element)) {
    found.set(name, {
      descriptor: Object.getOwnPropertyDescriptor(element, name),
      owner: element,
    });
  }
  for (let proto = Object.getPrototypeOf(element); proto !== null; proto = Object.getPrototypeOf(proto)) {
    for (const name of Object.getOwnPropertyNames(proto)) {
      if (!found.has(name)) {
        found.set(name, { descriptor: Object.getOwnPropertyDescriptor(proto, name), owner: proto });
      }
    }
    if (proto === EventTarget.prototype) break;
  }

  for (const [name, { descriptor }] of found) {
    if (name === 'constructor' || descriptor.configurable !== true) continue;

    const isMethod = typeof descriptor.value === 'function';
    const previous = Object.getOwnPropertyDescriptor(element, name);
    installed.push(previous === undefined ? { name } : { name, descriptor: previous });

    if (isMethod) {
      const original = descriptor.value;
      Object.defineProperty(element, name, {
        configurable: true,
        enumerable: false,
        writable: true,
        value: function recorded(...args) {
          calls.push(name);
          depth += 1;
          try {
            return original.apply(this, args);
          } finally {
            depth -= 1;
          }
        },
      });
      continue;
    }

    Object.defineProperty(element, name, {
      configurable: true,
      enumerable: descriptor.enumerable === true,
      get() {
        (depth === 0 ? reads : nested).push(name);
        return descriptor.get === undefined ? descriptor.value : descriptor.get.call(this);
      },
      set(value) {
        if (descriptor.set !== undefined) descriptor.set.call(this, value);
      },
    });
  }

  return {
    reads,
    nested,
    calls,
    release() {
      for (const entry of installed) {
        if ('descriptor' in entry) Object.defineProperty(element, entry.name, entry.descriptor);
        else delete element[entry.name];
      }
    },
  };
}

describe('container-child-properties-only-host-set', () => {
  it('container-child-properties-only-host-set carries the host set and nothing the container put there', async () => {
    const scene = await scenario();
    const { first, second, control, container } = scene;

    // ── THE PREFERENCE NAMES, DERIVED FROM THE VIEWER'S OWN READER. A fourth one lands here
    // the moment it exists. ──
    const preferenceNames = Object.keys(readPreferences(window, document)).sort();
    expect(preferenceNames.length).toBeGreaterThan(0);
    for (const name of preferenceNames) {
      expect(ownProps(first)).toContain(name);
      expect(ownProps(control)).toContain(name);
    }

    // ── THE DIFFERENTIAL, AT MOUNT, AND IT IS EMPTY IN BOTH DIRECTIONS. A widget inside a
    // container carries EXACTLY what a widget outside one carries — not "the same plus a
    // container's bookkeeping", not "the same minus something". The set is the host's, whole,
    // and containment is invisible in it.
    //
    // THE AVAILABILITY FLAG IS ON BOTH SIDES AND THAT IS DELIBERATE RATHER THAN A HOLE IN THIS
    // SUBTRACTION. `packages/viewer/src/index.js` tells a widget no container claimed that it
    // is available, on `applyPreferences`'s argument carried one step further: a property left
    // undefined is a property the widget's own default answers, so the host writes it in every
    // branch. So the flag differs in VALUE between the two and not in PRESENCE — which is
    // asserted just below, because a differential that came out empty for the wrong reason
    // (the property missing from both) would read identically here. ──
    const atMount = ownProps(first).filter((name) => !ownProps(control).includes(name));
    expect(atMount).toEqual([]);
    expect(ownProps(control).filter((name) => !ownProps(first).includes(name))).toEqual([]);

    expect(ownProps(first)).toContain(CHILD_AVAILABILITY_PROPERTY);
    expect(ownProps(control)).toContain(CHILD_AVAILABILITY_PROPERTY);
    expect(control[CHILD_AVAILABILITY_PROPERTY]).toBe(true);

    // ── AND AFTER A FULL TRAVERSAL, because a container that stamped a child on a step change
    // would pass an assertion taken at mount and fail a learner on their second step. ──
    await traverse(scene);
    expect(ownProps(second).filter((name) => !ownProps(control).includes(name))).toEqual([]);
    expect(ownProps(control).filter((name) => !ownProps(second).includes(name))).toEqual([]);

    // ── ATTRIBUTES, THE SAME WAY. `data-upgraded` is the leaf's own; there is nothing else,
    // and in particular no `slot`, no `hidden`, no `style` and no `class` (CS-2). The slot
    // assignment lives on the HOST's mount box, which is where CONTAINER-004 puts it. ──
    expect(attrs(second)).toEqual(attrs(control));
    expect(attrs(second)).toEqual(['data-upgraded']);
    expect(second.parentElement.getAttribute('slot')).toBe('finale');

    // ── `child.hidden` IS THE ONE AN IMPLEMENTER ACTUALLY REACHES FOR, and it is on none of
    // CONTAINER-017's three enumerated lists. Named here as well as covered by the
    // enumeration, because a named absence is the one a reader checks. ──
    expect(second.hidden).toBe(false);
    expect(second.hasAttribute('hidden')).toBe(false);
    expect(container.contains(second)).toBe(true);
  });

  it('container-child-properties-only-host-set records focus as the container’s entire method surface', async () => {
    const scene = await scenario();
    const assigned = scene.first.parentElement;

    // ── THE RECORDER GOES ON THE ELEMENT THE CONTAINER CAN ACTUALLY REACH, WHICH ON THIS
    // VIEWER IS THE MOUNT BOX, AND ON THE CHILD BEHIND IT. Both, because they answer different
    // questions. The container names the element in its slot; this host puts a box there; the
    // box delegates `FOCUS-001` to the widget. So the box's log is what the CONTAINER did, and
    // the child's log is what reached the WIDGET. A test that watched only one of the two
    // would be silent about half the boundary. ──
    const box = record(assigned);
    const child = record(scene.first);
    const farBox = record(scene.second.parentElement);
    const farChild = record(scene.second);

    await traverse(scene);

    box.release();
    child.release();
    farBox.release();
    farChild.release();

    // ── THE CONTAINER CALLED `focus` AND NOTHING ELSE, AND READ NOTHING AT ALL. ──
    expect([...new Set(box.calls)]).toEqual(['focus']);
    expect([...new Set(farBox.calls)]).toEqual(['focus']);
    expect(box.reads).toEqual([]);
    expect(farBox.reads).toEqual([]);
    expect(farChild.reads).toEqual([]);

    // ── WHAT THE HOST DID INSIDE ITS OWN `focus` IS SEPARATE AND IS NAMED. One
    // `firstElementChild` per offer: the mount box delegating `FOCUS-001` to the widget it
    // holds, which is the host acting on the host's own node. Asserted rather than allowed
    // through, so a container that started reading this member would land in `reads` above
    // instead of being absorbed by a relaxed expectation here. ──
    expect([...new Set(box.nested)]).toEqual(['firstElementChild']);

    // ── AND WHAT REACHED THE WIDGET IS THE SAME ONE METHOD. No property of the child was read
    // by anybody on the path — not by the container, not by the box the host interposed. ──
    expect([...new Set(child.calls)]).toEqual(['focus']);
    expect(child.reads).toEqual([]);
    expect(child.nested).toEqual([]);

    // ── FOUR ACTIVATIONS, TWO MOVES, TWO OFFERS — ONE PER CHILD, AND NOT ONE MORE. The
    // traversal presses `Next step` at the end of the sequence and `Previous step` at the
    // start of it, and both are REFUSED (SQ-3, SQ-4): the refusal is announced and the step
    // does not change, so there is nothing to move focus into and nothing is offered. A
    // container that offered focus on a refused move would take a learner's caret off the
    // control they just pressed to tell them the press did nothing. ──
    expect(box.calls).toEqual(['focus']);
    expect(child.calls).toEqual(['focus']);
    expect(farBox.calls).toEqual(['focus']);
    expect(farChild.calls).toEqual(['focus']);
    expect(box.nested).toEqual(['firstElementChild']);
  });

  it('container-child-properties-only-host-set proves the recorder records, by making the container read one property', async () => {
    const scene = await scenario();
    const assigned = scene.first.parentElement;

    // ── THE ANTI-VACUITY CONTROL. A recorder that logs nothing when nothing happened and also
    // logs nothing when something DID happen is not a recorder, and every assertion above
    // would be green against a broken instrument. So one property read is performed against
    // the element the container reaches, through the same path the container would use, and
    // the log is required to name it.
    //
    // IT IS DONE HERE RATHER THAN BY EDITING `src/index.js` BECAUSE A SOURCE EDIT CANNOT BE
    // COMMITTED, and a control that has to be re-applied by hand to be believed is a control
    // that stops being run. What is exercised is identical: the container's chain reaches the
    // assigned element and calls a member on it, and this reads a member of the same element
    // through the same recorder. ──
    const box = record(assigned);
    void assigned.title;
    assigned.getAttribute('slot');
    box.release();

    expect(box.reads).toContain('title');
    expect(box.calls).toContain('getAttribute');

    // And the message a real violation would produce, so its shape is on the record.
    expect(() => expect(box.reads).toEqual([])).toThrowError(/title/);
  });

  it('container-child-properties-only-host-set instantiates nothing over a whole traversal', async () => {
    const scene = await scenario();

    const created = [];
    const defined = [];
    const realCreate = Document.prototype.createElement;
    const realDefine = CustomElementRegistry.prototype.define;
    Document.prototype.createElement = function instrumented(tagName, ...rest) {
      created.push(String(tagName).toLowerCase());
      return realCreate.call(this, tagName, ...rest);
    };
    CustomElementRegistry.prototype.define = function instrumented(name, ...rest) {
      defined.push(String(name));
      return realDefine.call(this, name, ...rest);
    };

    try {
      await traverse(scene);
    } finally {
      Document.prototype.createElement = realCreate;
      CustomElementRegistry.prototype.define = realDefine;
    }

    // ── `CONTAINER-005`: A CONTAINER MUST NOT CONSTRUCT, DEFINE, IMPORT OR INSTANTIATE A
    // CHILD. Zero definitions over a full traversal, and no created element carrying a custom
    // element's name — a hyphen in a tag name is the platform's own test for one, so this
    // catches a container instantiating ANY widget rather than only the ones this file knows
    // about. The total is asserted too: a container that created a plain `div` per step would
    // be building chrome outside its own template, which is a different defect and would
    // otherwise pass. ──
    expect(defined).toEqual([]);
    expect(created.filter((tag) => tag.includes('-'))).toEqual([]);
    expect(created).toEqual([]);
  });
});

describe('container-step-heading', () => {
  it('container-step-heading renders the authored label, and the position when there is none', async () => {
    const labelled = await scenario(LABELLED);
    expect(labelled.heading.textContent.trim()).toBe('Warm up');

    labelled.next.click();
    await settle(2);
    expect(inside(labelled.container, '[part="step-heading"]').textContent.trim()).toBe(
      'The real question',
    );
    teardown();

    // ── CW-2: NO AUTHORED LABEL RENDERS THE POSITION AND STOPS. Never blank, never a label
    // read off the child, and never the child's resolved tag name. ──
    const unlabelled = await scenario(UNLABELLED);
    const text = unlabelled.heading.textContent.trim();
    expect(text).toBe('Step 1 of 2');

    // ── AND IT IS EXPLICITLY NOT THE TAG NAME. `MODULE-019` makes the resolved tag name
    // host-determined and non-contractual — this fixture's is `webnubs-container-case-N`,
    // which changes on every mount in this process — and it names nothing a learner would
    // recognise. Asserted rather than reasoned about, because a heading built from a child is
    // the CONTAINER-017 violation that looks most like helpfulness. ──
    const childTag = unlabelled.first.tagName.toLowerCase();
    expect(childTag).toContain('-');
    expect(text).not.toBe(childTag);
    expect(text.toLowerCase()).not.toContain(childTag);
    expect(text.toLowerCase()).not.toContain('webnubs');

    unlabelled.next.click();
    await settle(2);
    expect(inside(unlabelled.container, '[part="step-heading"]').textContent.trim()).toBe(
      'Step 2 of 2',
    );
  });

  it('container-step-heading is a paragraph that names the step region and takes focus only programmatically', async () => {
    const { container, heading } = await scenario();

    // A `<p>` and not an `<h1>`..`<h6>`: a widget cannot know its level in the host document's
    // heading outline, and a wrong `aria-level` silently reports a structure the page does not
    // have.
    expect(heading.tagName).toBe('P');
    expect(heading.hasAttribute('aria-level')).toBe(false);
    expect(heading.getAttribute('tabindex')).toBe('-1');

    // The `aria-labelledby` association is INSIDE the container's own root, which resolves
    // normally — `A11Y-001` bans an IDREF crossing a shadow root, not one within one.
    const region = inside(container, '[part="slot"]');
    expect(region.getAttribute('aria-labelledby')).toBe(heading.id);
    expect(container.renderRoot.getElementById(heading.id)).toBe(heading);
  });
});
