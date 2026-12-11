// The recording host and the mount helper the Rating's browser files share.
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
// This is `widgets/flashcard/test/browser/fixture.js` with the scale's shapes in place of the
// deck's. The copy is deliberate on the same terms the mirror test's is.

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
 * EMITTED, which is one half of this phase's claim and deliberately not the other: whether
 * the event reaches the SCORM adapter's `likert` branch is a question about the projection,
 * and it is answered in `test/adapter-projection.test.js` against a platform double. A test
 * that stopped here would be the test D-09 says does not discharge the requirement.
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
 * fails. Both flags are declared from this widget's first revision even though a later change
 * writes the cases that use them, because a fixture grown later tends to be grown to fit the
 * assertion somebody already wanted to write.
 *
 * @param {{stored?: unknown, announceThrows?: boolean, recordEventThrows?: boolean, read?: 'never', write?: 'never'}} [options]
 *   `stored` is the record the read reports; it is the JSON value a host round-trips, not a
 *   string, because the write operation takes a value and the host performs the only encoding
 *   on the path. `read: 'never'` and `write: 'never'` make that call return a promise that
 *   never settles: the host CHANNEL-014's widget-owned deadline exists to survive.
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
      // twice. Modelling the harder of the two shapes is what makes the widget's
      // once-only decision assertable rather than assumed.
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
 * Mount one Rating against a host, as a fresh element registration.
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
  const tag = `webnubs-rating-case-${defined}`;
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
  element.widgetId = 'rating-1';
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
 * A five-point agreement scale, which is the shape a rating question usually has.
 *
 * THE POINT IDENTIFIERS ARE DELIBERATELY NOT THE LABELS, AND NOT NUMBERS EITHER. `agree-2` is
 * neither `Agree` nor `4`, so an assertion that passes against this fixture cannot be passing
 * because the widget happened to emit the visible text or the array position. Both of those
 * are the mistakes the form schema's `id` comment argues against, and a fixture whose
 * identifiers coincided with either would make them untestable.
 *
 * `itemId` IS REQUIRED BY THE PUBLISHED SCHEMA AND IS NOT DECORATION. It is what the
 * telemetry payload's `itemId` is taken from, so a fixture without it is a question no author
 * could have published and every assertion built on it is an assertion about content that
 * cannot exist.
 *
 * @param {object} [overrides]
 * @returns {object}
 */
export function scaleConfig(overrides = {}) {
  return {
    itemId: 'course-satisfaction',
    prompt: 'How strongly do you **agree** that this course met your expectations?',
    points: [
      { id: 'disagree-strong', label: 'Strongly disagree' },
      { id: 'disagree', label: 'Disagree' },
      { id: 'neutral-point', label: 'Neither agree nor disagree' },
      { id: 'agree', label: 'Agree' },
      { id: 'agree-strong', label: 'Strongly agree' },
    ],
    ...overrides,
  };
}

/**
 * The smallest thing that is still a scale.
 *
 * TWO POINTS IS THE BOUNDARY THE SCHEMA DRAWS, so this fixture is what proves the boundary is
 * inclusive rather than exclusive — an off-by-one in either the schema's `minItems` or the
 * renderer's `MINIMUM_POINTS` turns this valid question into the empty notice.
 *
 * @param {object} [overrides]
 * @returns {object}
 */
export function twoPointScale(overrides = {}) {
  return scaleConfig({
    itemId: 'would-recommend',
    prompt: 'Would you recommend this course?',
    points: [
      { id: 'no', label: 'No' },
      { id: 'yes', label: 'Yes' },
    ],
    ...overrides,
  });
}
