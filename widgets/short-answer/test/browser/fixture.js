// The recording host and the mount helper the Short Answer's browser files share.
//
// THE HOST IS BUILT HERE RATHER THAN IMPORTED FROM THE CONFORMANCE SUITE, and that is a
// boundary rule rather than a preference. The conformance suite is the artifact a third
// party runs against a widget they wrote with no file of ours in their project; a widget
// test that reached into it would be asserting the widget against the grader's internals,
// and the grader would stop being independent of the thing it grades. What is needed here is
// small enough to say in one object: four services that record what they were given.
//
// THE HANDSHAKE IS THE SPECIFIED ONE AND NOT A STUB OF IT. The widget dispatches a composed,
// bubbling discovery event and a host answers it DURING THAT DISPATCH by writing a revision
// and a connect function onto the event's detail — everything after the dispatch returns is
// still synchronous, which is what lets a widget tell an absent host from a slow one with no
// timer. Halting the event is the host's own obligation, and it is done below for the reason
// the substrate's comment gives: without it an outer host would also answer and overwrite the
// nearest one's answer.
//
// This is `widgets/rating/test/browser/fixture.js` with the field's shapes in place of the
// scale's. The copy is deliberate on the same terms the mirror test's is.
//
// ── ONE HELPER EXISTS HERE THAT NO EARLIER WIDGET'S FIXTURE NEEDED ──
//
// `answer()` types a string and submits it. Every other widget in this repository is driven
// by a single `click()`, because on those widgets choosing IS answering. Here the interaction
// has two steps and the gap between them is where this widget's own behaviour lives — an
// attempt that has begun and not been submitted, and a submission with nothing in the field.
// So the two halves are also exported separately, and the tests that care about the gap drive
// them one at a time rather than through the convenience.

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
 * EMITTED, which is one half of this unit's claim and deliberately not the other: whether the
 * event reaches the SCORM adapter's `fill-in` branch is a question about the projection, and
 * it is answered in `test/adapter-projection.test.js` against a platform double .
 * A test that stopped here would not discharge the
 * requirement.
 *
 * `announcements` RECORDS THE WIDGET'S CALLS rather than a live region's contents. Those are
 * two different facts and only the first one is this widget's to keep: `A11Y-005` puts the
 * region in the host, and a test that asserted delivery would be asserting
 * `packages/viewer`'s queue through a widget.
 *
 * `announceThrows` AND `recordEventThrows` MAKE A SERVICE DEFECTIVE ON PURPOSE.
 * `01-element-contract.md` says a widget must not depend on announcement delivery, and
 * `CHANNEL-015` makes every genuine failure a resolved verdict — so a host that throws is
 * defective, and the only honest subject for a claim about surviving one is a host that
 * fails.
 *
 * `reads`, `writes` AND `stored` ARE NOW EXERCISED, AND THE NOTE THAT SAID THEY WERE NOT IS
 * REPLACED RATHER THAN DELETED. They were present and unused from this fixture's first
 * revision, on the reasoning the throwing flags are — a fixture grown later tends to be grown
 * to fit the assertion somebody already wanted to write. A later change brought the state codec
 * and `test/browser/state-roundtrip.test.js` reads all three, which is what that reasoning was
 * for: the shapes the assertions needed were already here, so no shape was chosen to suit an
 * assertion that had already been decided on.
 *
 * @param {{stored?: unknown, announceThrows?: boolean, recordEventThrows?: boolean, read?: 'never' | 'held', write?: 'never'}} [options]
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
      // RECORDED BEFORE THE THROW, for the reason `announce` states below and for one more
      // that belongs to this service alone: a host that enqueues and THEN fails has already
      // taken the event, so a widget that retried on the next interaction would emit it
      // twice. Modelling the harder of the two shapes is what makes the widget's once-only
      // decision assertable rather than assumed.
      host.events.push(event);
      if (host.recordEventThrows) {
        throw new Error('recordingHost: the recordEvent service is defective on purpose');
      }
    },

    announce(message) {
      // RECORDED BEFORE THE THROW, AND THE ORDER IS THE POINT. A defective host that failed
      // before recording would make "the widget called announce" and "the announcement was
      // delivered" the same observation, which is exactly the conflation the throwing case
      // exists to separate.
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
 * A fixed number of turns rather than a wait on one promise, because several asynchronous
 * steps have to complete in order — the connect promise and the render each of them
 * schedules — and a test that awaited only the last one it knows about would be a test that
 * passes for a while.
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
 * Mount one Short Answer against a host, as a fresh element registration.
 *
 * `config` is passed through EXACTLY as given, including `undefined`. The no-configuration
 * case is a real state this widget renders and a helper that substituted a default for it
 * would make that state untestable.
 *
 * @param {object|undefined} config The authored configuration.
 * @param {object} [properties] Anything else the host pushes.
 * @param {{deadlineMs?: number}} [options] `deadlineMs` shortens the case class's
 *   `stateDeadlineMs`, the seam a test uses to reach CHANNEL-014's deadline in milliseconds.
 * @returns {Promise<HTMLElement>}
 */
export async function mount(config, properties = {}, options = {}) {
  defined += 1;
  const tag = `webnubs-short-answer-case-${defined}`;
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
  element.widgetId = 'short-answer-1';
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
 * Put a string in the field, as typing puts it there.
 *
 * THE VALUE IS ASSIGNED AND THE PLATFORM'S OWN `input` EVENT IS DISPATCHED, which is the
 * signal a keystroke produces and the one the element listens for. Calling the handler by
 * name would assert the handler and say nothing about whether anything is wired to it.
 *
 * @param {HTMLElement} element
 * @param {string} text
 * @returns {Promise<void>}
 */
export async function type(element, text) {
  const field = one(element, 'input.field');
  field.value = text;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  await settle(element);
}

/**
 * Submit, the way a learner submits.
 *
 * `requestSubmit()` RATHER THAN A CLICK OR A SYNTHETIC EVENT. It is the platform's own
 * submission entry point: it fires a real, cancellable `submit` event through the form the
 * widget rendered, exactly as pressing the button or pressing Enter in the field does.
 * Dispatching a hand-made `submit` event instead would bypass the platform and prove only
 * that the element listens for events of that name.
 *
 * @param {HTMLElement} element
 * @returns {Promise<void>}
 */
export async function submit(element) {
  one(element, 'form.entry').requestSubmit();
  await settle(element);
}

/**
 * Type an answer and submit it.
 *
 * @param {HTMLElement} element
 * @param {string} text
 * @returns {Promise<void>}
 */
export async function answer(element, text) {
  await type(element, text);
  await submit(element);
}

/**
 * A question with a Markdown prompt, which is the shape a short-answer question usually has.
 *
 * THE PROMPT CARRIES EMPHASIS ON PURPOSE. It is the only Markdown on this widget's path, and
 * a fixture whose prompt were plain text would let a widget that rendered the source verbatim
 * pass every assertion in the suite — including, and this is the one that matters, the
 * assertions about the learner's answer NOT being parsed. The two paths are only
 * distinguishable if one of them visibly is a parser.
 *
 * `itemId` IS REQUIRED BY THE PUBLISHED SCHEMA AND IS NOT DECORATION. It is what the telemetry
 * payload's `itemId` is taken from, so a fixture without it is a question no author could have
 * published and every assertion built on it is an assertion about content that cannot exist.
 *
 * @param {object} [overrides]
 * @returns {object}
 */
export function questionConfig(overrides = {}) {
  return {
    itemId: 'water-boiling-point',
    prompt: 'In your own words, why does water boil at a **lower** temperature at altitude?',
    ...overrides,
  };
}
