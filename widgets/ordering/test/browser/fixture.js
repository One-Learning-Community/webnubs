// The recording host, the mount helper and the arranging helpers the Ordering's browser files
// share.
//
// THE HOST IS BUILT HERE RATHER THAN IMPORTED FROM THE CONFORMANCE SUITE, and that is a boundary
// rule rather than a preference. The conformance suite is the artifact a third party runs against
// a widget they wrote with no file of ours in their project; a widget test that reached into it
// would be asserting the widget against the grader's internals, and the grader would stop being
// independent of the thing it grades. What is needed here is small enough to say in one object:
// four services that record what they were given.
//
// THE HANDSHAKE IS THE SPECIFIED ONE AND NOT A STUB OF IT. The widget dispatches a composed,
// bubbling discovery event and a host answers it DURING THAT DISPATCH by writing a revision and a
// connect function onto the event's detail — everything after the dispatch returns is still
// synchronous, which is what lets a widget tell an absent host from a slow one with no timer.
// Halting the event is the host's own obligation, and it is done below for the reason the
// substrate's comment gives: without it an outer host would also answer and overwrite the nearest
// one's answer.
//
// This is `widgets/rating/test/browser/fixture.js` with the list's shapes in place of the scale's.
// The copy is deliberate on the same terms the mirror test's is.
//
// ── WHAT THIS FIXTURE ADDS THAT NO EARLIER WIDGET'S NEEDED ──
//
// AN ARRANGING HELPER, BECAUSE THIS IS THE FIRST WIDGET WHOSE ANSWER TAKES MORE THAN ONE ACTION
// TO GIVE. Every earlier widget in the line is answered in one click or one typed string. Reaching
// a named arrangement here takes up to n(n−1)/2 moves, and a test that spelled each one out would
// be a list of indices nobody could check against the order it claims to produce.
//
// SO THE HELPER WORKS ON WHAT IS ON SCREEN AND NEVER ON WHAT THE WIDGET THINKS. It reads the
// rendered labels, finds the one it wants, and clicks that row's own control until the label is
// where it should be. Nothing here reads `element.arrangement`, and that is the property that
// makes an assertion built on it worth having: a widget whose internal order and rendered order
// disagreed would drive this helper into an infinite walk rather than quietly agreeing with itself.

import { PROTOCOL_REVISION } from '@webnubs/widget-base';
import { WidgetClass } from '../../src/index.js';

/** The event a widget dispatches to find a host (CHANNEL-001, STANDALONE-003). */
const HOST_EVENT_TYPE = 'webnubs:host';

/** Registered element names are permanent, so every mount gets its own. */
let defined = 0;

/**
 * A host that records everything a widget hands it.
 *
 * `events` IS THE INSPECTABLE ARRAY THE TELEMETRY ASSERTIONS READ. It records what the widget
 * EMITTED, which is one half of this phase's claim and deliberately not the other: whether the
 * event reaches the SCORM adapter's `sequencing` branch is a question about the projection, and it
 * is answered in `../adapter-projection.test.js` against a platform double. D-09 is explicit that
 * a test stopping at the widget's emission does not discharge the requirement.
 *
 * `announcements` RECORDS THE WIDGET'S CALLS rather than a live region's contents. Those are two
 * different facts and only the first one is this widget's to keep: `A11Y-005` puts the region in
 * the host, and a test that asserted delivery would be asserting `packages/viewer`'s queue through
 * a widget. On this widget the array is longer than on any earlier one — one entry per move and
 * one per refusal — which is what makes "exactly one call per operation" assertable rather than
 * assumed.
 *
 * `announceThrows` AND `recordEventThrows` MAKE A SERVICE DEFECTIVE ON PURPOSE.
 * `01-element-contract.md` says a widget must not depend on announcement delivery, and
 * `CHANNEL-015` makes every genuine failure a resolved verdict — so a host that throws is
 * defective, and the only honest subject for a claim about surviving one is a host that fails.
 *
 * @param {{stored?: unknown, announceThrows?: boolean, recordEventThrows?: boolean, read?: 'never' | 'held', write?: 'never'}} [options]
 *   `stored` is the record the read reports; it is the JSON value a host round-trips, not a
 *   string, because the write operation takes a value and the host performs the only encoding on
 *   the path.
 *   `read: 'never'` and `write: 'never'` make that call return a promise that never settles:
 *   the host CHANNEL-014's widget-owned deadline exists to survive.
 * @returns {object}
 */
export function recordingHost(options = {}) {
  const host = {
    events: [],
    announcements: [],
    reads: [],
    writes: [],
    // The `signal` each write carried, in call order: a write under an aborted signal is one a
    // real host refuses, so a test can tell a live write from a dead one.
    writeSignals: [],
    // The `signal` each read carried, so a test can see the widget abort the one it handed over.
    readSignals: [],
    stored: options.stored,
    announceThrows: options.announceThrows === true,
    recordEventThrows: options.recordEventThrows === true,
    releaseRead: () => {},
    detach: () => {},
  };

  const never = () => new Promise(() => {});

  const services = {
    async readState(scope, callOptions) {
      host.reads.push(scope);
      host.readSignals.push(callOptions?.signal);
      if (options.read === 'never') return never();
      // `held`: the read stays open until the test calls `host.releaseRead()`, and then answers
      // with the record as it stood when the read was made, however stale that has become.
      if (options.read === 'held') {
        const asked = host.stored;
        return new Promise((resolve) => {
          host.releaseRead = () =>
            resolve(
              asked === undefined
                ? { ok: true, found: false }
                : { ok: true, found: true, value: asked },
            );
        });
      }
      if (host.stored === undefined) return { ok: true, found: false };
      return { ok: true, found: true, value: host.stored };
    },

    async writeState(scope, value, callOptions) {
      host.writes.push(value);
      host.writeSignals.push(callOptions?.signal);
      if (options.write === 'never') return never();
      host.stored = value;
      return { ok: true };
    },

    recordEvent(event) {
      // RECORDED BEFORE THE THROW, for the reason `announce` states below and for one more that
      // belongs to this service alone: a host that enqueues and THEN fails has already taken the
      // event, so a widget that retried on the next interaction would emit it twice. Modelling the
      // harder of the two shapes is what makes the widget's once-only decision assertable rather
      // than assumed.
      host.events.push(event);
      if (host.recordEventThrows) {
        throw new Error('recordingHost: the recordEvent service is defective on purpose');
      }
    },

    announce(message) {
      // RECORDED BEFORE THE THROW, AND THE ORDER IS THE POINT. A defective host that failed before
      // recording would make "the widget called announce" and "the announcement was delivered" the
      // same observation, which is exactly the conflation the throwing case exists to separate.
      host.announcements.push(message);
      if (host.announceThrows) {
        throw new Error('recordingHost: the announce service is defective on purpose');
      }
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

/**
 * Let the connection resolve and every render land.
 *
 * A fixed number of turns rather than a wait on one promise, because several asynchronous steps
 * have to complete in order — the connect promise and the render each of them schedules — and a
 * test that awaited only the last one it knows about would be a test that passes for a while.
 *
 * @param {HTMLElement} element
 * @returns {Promise<void>}
 */
export async function settle(element) {
  for (let turn = 0; turn < 8; turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (element?.updateComplete !== undefined) await element.updateComplete;
  }
}

/**
 * Mount one Ordering against a host, as a fresh element registration.
 *
 * `config` is passed through EXACTLY as given, including `undefined`. The no-configuration case is
 * a real state this widget renders and a helper that substituted a default for it would make that
 * state untestable.
 *
 * @param {object|undefined} config The authored configuration.
 * @param {object} [properties] Anything else the host pushes.
 * @param {{deadlineMs?: number}} [options] `deadlineMs` shortens the case class's
 *   `stateDeadlineMs`, the seam a test uses to reach CHANNEL-014's deadline in milliseconds.
 * @returns {Promise<HTMLElement>}
 */
export async function mount(config, properties = {}, options = {}) {
  defined += 1;
  const tag = `webnubs-ordering-case-${defined}`;
  const deadlineMs = options.deadlineMs;
  customElements.define(
    tag,
    deadlineMs === undefined
      ? class extends WidgetClass {}
      : class extends WidgetClass {
          static stateDeadlineMs = deadlineMs;
        },
  );

  const element = document.createElement(tag);
  element.config = config;
  element.contentInstanceId = 'instance-1';
  element.widgetId = 'ordering-1';
  Object.assign(element, properties);

  document.body.append(element);
  await settle(element);
  return element;
}

/**
 * @param {HTMLElement} element
 * @param {string} selector
 * @returns {HTMLElement|null}
 */
export const one = (element, selector) => element.renderRoot.querySelector(selector);

/**
 * @param {HTMLElement} element
 * @param {string} selector
 * @returns {HTMLElement[]}
 */
export const all = (element, selector) => [...element.renderRoot.querySelectorAll(selector)];

/**
 * The labels on screen, top to bottom.
 *
 * THE LABELS AND NOT THE IDENTIFIERS, because the identifiers are not on screen at all — which is
 * the whole point of the fixture below. A test that could read the arrangement's identifiers off
 * the DOM would be reading something a learner cannot see, and the claim being made is about what
 * a learner arranged.
 *
 * @param {HTMLElement} element
 * @returns {string[]}
 */
export const renderedLabels = (element) =>
  all(element, '.item-label').map((node) => node.textContent.trim());

/**
 * The two move controls on one row, in the order the element renders them.
 *
 * @param {HTMLElement} element
 * @param {number} index
 * @returns {{earlier: HTMLElement, later: HTMLElement}}
 */
export function controlsAt(element, index) {
  const row = all(element, 'li.item')[index];
  const [earlier, later] = [...row.querySelectorAll('button.move')];
  return { earlier, later };
}

/**
 * Move the item at one position one place earlier, as a learner does it.
 *
 * THROUGH THE CONTROL'S OWN CLICK, not by calling a method by name. The element routes its controls
 * and its keyboard through one operation, and a test that called the operation directly would prove
 * the operation and say nothing about whether a control is wired to it.
 *
 * @param {HTMLElement} element
 * @param {number} index
 * @returns {Promise<void>}
 */
export async function moveEarlier(element, index) {
  controlsAt(element, index).earlier.click();
  await settle(element);
}

/**
 * Move the item at one position one place later.
 *
 * @param {HTMLElement} element
 * @param {number} index
 * @returns {Promise<void>}
 */
export async function moveLater(element, index) {
  controlsAt(element, index).later.click();
  await settle(element);
}

/**
 * Rearrange the list until the labels on screen read as `wanted`, using only its own controls.
 *
 * A SELECTION WALK RATHER THAN A SCRIPT OF INDICES. Each wanted label in turn is found where it
 * currently is and walked up to where it belongs, one control press at a time. Written as a list of
 * literal indices instead, a test would be a sequence nobody could check against the order it
 * claims to produce — and the sequence would have to be rewritten every time the fixture's starting
 * order changed.
 *
 * IT REFUSES RATHER THAN LOOPING FOREVER IF A PRESS DOES NOT MOVE ANYTHING. A widget whose control
 * was wired to nothing, or whose rendered order disagreed with its own, would otherwise hang the
 * run — and a hang is a failure nobody can read. The guard makes it a message naming the label that
 * would not move.
 *
 * @param {HTMLElement} element
 * @param {string[]} wanted The labels, top to bottom.
 * @returns {Promise<void>}
 */
export async function arrangeTo(element, wanted) {
  for (let position = 0; position < wanted.length; position += 1) {
    let at = renderedLabels(element).indexOf(wanted[position]);
    if (at === -1) throw new Error(`arrangeTo: no row is labelled "${wanted[position]}"`);
    while (at > position) {
      await moveEarlier(element, at);
      const now = renderedLabels(element).indexOf(wanted[position]);
      if (now !== at - 1) {
        throw new Error(
          `arrangeTo: pressing the earlier control at ${at} left "${wanted[position]}" at ${now}`,
        );
      }
      at = now;
    }
  }
}

/**
 * A four-step sequence, which is the shape an ordering question usually has.
 *
 * THE ITEM IDENTIFIERS ARE DELIBERATELY NOT THE LABELS, AND NOT NUMBERS EITHER. `step-strain` is
 * neither `Strain into a cup` nor `3`, so an assertion that passes against this fixture cannot be
 * passing because the widget happened to emit the visible text or the array position. Both are the
 * mistakes the form schema's `id` comment argues against, and a fixture whose identifiers coincided
 * with either would make them untestable. On this widget that matters more than on any earlier one,
 * because what travels is a LIST of identifiers and a list of the wrong thing looks exactly as
 * plausible as a list of the right thing.
 *
 * FOUR ITEMS, AND THE NUMBER IS CHOSEN FOR THE ARITHMETIC. With four items the most pairs that can
 * be inverted is six, so a single adjacent swap away from perfect scores exactly five sixths — an
 * interior value with a small denominator, which is what makes a `partial` judgement come from a
 * real arrangement rather than a contrived one.
 *
 * @param {object} [overrides]
 * @returns {object}
 */
export function orderingConfig(overrides = {}) {
  return {
    itemId: 'brew-sequence',
    prompt: 'Put the steps for making **tea** in the order you would do them.',
    items: [
      { id: 'step-boil', label: 'Boil the water' },
      { id: 'step-pour', label: 'Pour it over the leaves' },
      { id: 'step-wait', label: 'Wait three minutes' },
      { id: 'step-strain', label: 'Strain into a cup' },
    ],
    ...overrides,
  };
}

/**
 * The author's own order, as identifiers. This is the target the score is measured against.
 *
 * @param {object} [config]
 * @returns {string[]}
 */
export const targetIds = (config = orderingConfig()) => config.items.map((item) => item.id);

/**
 * The author's own order, as labels.
 *
 * @param {object} [config]
 * @returns {string[]}
 */
export const targetLabels = (config = orderingConfig()) => config.items.map((item) => item.label);

/**
 * The smallest thing that is still an ordering.
 *
 * TWO ITEMS IS THE BOUNDARY THE SCHEMA DRAWS, so this fixture is what proves the boundary is
 * inclusive rather than exclusive — an off-by-one in either the schema's `minItems` or the
 * renderer's `MINIMUM_ITEMS` turns this valid question into the empty notice.
 *
 * @param {object} [overrides]
 * @returns {object}
 */
export function twoItemOrdering(overrides = {}) {
  return orderingConfig({
    itemId: 'kettle-first',
    prompt: 'Which comes first?',
    items: [
      { id: 'step-boil', label: 'Boil the water' },
      { id: 'step-pour', label: 'Pour it over the leaves' },
    ],
    ...overrides,
  });
}
