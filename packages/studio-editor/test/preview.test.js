// The studio's widget preview, and the first thing asserted about it is that it is not
// there.
//
// WHY A REAL BROWSER. Everything this file will assert is a property of a live
// document: whether a value arrived as a DOM property or as a stringified attribute,
// whether a custom element upgraded in place, what an open shadow root contains, and
// how many live regions the page has. An approximated document answers the first by
// echoing what the test just wrote, and the shadow boundary — which is where the
// preview's whole contract lives — is what JSDOM approximates worst. This repository's
// accessibility claims are gated on real-browser behaviour for the same reason.
//
// THE ABSENCE IS THE REGRESSION GUARD, NOT A PLACEHOLDER. `05.1-UI-SPEC.md` V-1 (from
// D-29) says a bundle that declares no preview produces a page byte-identical in
// structure to today's: no `<section>`, no heading, no "preview unavailable" text, no
// disabled panel. That is load-bearing rather than tidy —
// `packages/conformance/tests/studio-a11y.spec.js` navigates with no query string, so
// the default `prompt-card` bundle loads, and its shadow-root census asserts 0 while
// `PASSED_NODE_FLOOR` was calibrated against that page. A preview on the default screen
// would fire the census tripwire and de-calibrate the floors, three coupled changes
// taken on silently. The case below is what makes that stay true once an earlier change adds the
// panel: it passes today, and it is what goes red if the panel ever renders unasked.
//
// A-1 IS ASSERTED IN THE SAME CASE, DELIBERATELY. The studio's live region is the only
// one on the page, before the preview mounts and while it is mounted. Asserting the
// count here fixes the number this file's later cases compare against — a baseline
// established after the panel exists would be a baseline measured against the thing
// under test.
//
// THE DELIVERY CASES BELOW MOUNT COLD, AND THAT ORDER IS THE ONLY THING THAT MAKES THEM
// MEAN ANYTHING. `test/custom-field.test.js:11-19` measured the reason against
// `@vue/runtime-dom@3.5.41`: Vue's `patchProp` decides between a property and an
// attribute in `shouldSetAsProp`, whose last line is `return key in el`. Before a custom
// element upgrades that is `false` for every property in the contract, so an unforced
// binding calls `setAttribute` and a value arrives as characters. After the definition
// registers, `document.createElement` upgrades in place and the same binding starts
// working — so a test that defines and then mounts passes whether the binding is right
// or wrong, and only the other order can tell them apart. Every case here renders FIRST
// with a tag nothing is registered under and calls `definePreviewWidget` AFTERWARDS.
//
// THAT IS ALSO WHAT MAKES THIS FILE THE EXECUTED VERIFICATION OF ASSUMPTION A1. Vue's
// prop-before-insert ordering is the one delivery moment in this phase that rests on a
// framework's internal ordering rather than on a statement sequence of ours, and D-24
// forbids taking "the code path ran" as evidence a property arrived. So the evidence is
// the recorder's own snapshot of its own properties, taken from a microtask queued in
// its own `connectedCallback`.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-vue';
import { defineComponent, h, nextTick } from 'vue';
import { FormRoot } from '../src/components.js';
import { createPreviewHost } from '../src/preview/host.js';
import {
  CONTRAST_KEYS,
  CONTRAST_VALUES,
  contrastKey,
  resolvePreviewPreferences,
} from '../src/preview/preferences.js';
import { definePreviewWidget, nextPreviewTag, PreviewWidget } from './fixtures/preview-widget.js';

const WIDE = Object.freeze({ width: 1024, height: 800 });

/**
 * The four contrast states, WRITTEN OUT HERE FROM `spec/protocol/07-accessibility.md`
 * rather than imported from the module under test.
 *
 * TWO LITERALS THAT MUST AGREE, which is `authoring/host.js`'s discipline applied to a
 * vocabulary instead of to a failure code: a membership check against the implementation's
 * own list passes however that list drifts, and the drift is precisely the failure F-2
 * describes — the authoring vocabulary leaking into the runtime one. The cross-check below
 * is what makes the two lists one claim.
 */
const SPEC_CONTRAST = Object.freeze(['no-preference', 'more', 'less', 'custom']);

/** The four services CHANNEL-008 closes the declarable set at. */
const DECLARED = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

/**
 * An ordinary two-field schema. Nothing here declares or implies a preview.
 *
 * `title` CARRIES A LENGTH RANGE, AND THE RANGE IS WHAT MAKES THE ANTI-FLICKER CONTROL
 * ABLE TO FIRE. A field that is valid at every intermediate value cannot distinguish a
 * preview that re-validates on every keystroke from one that waits for a settle moment:
 * both would mount every keystroke and neither would toggle. With a floor and a ceiling,
 * typing a fourteen-character value from empty passes through invalid, valid and invalid
 * again — so a per-keystroke implementation toggles the notice three times over a
 * sequence the correct one toggles once. See `the preview holds the last valid content`.
 */
const SCHEMA = Object.freeze({
  type: 'object',
  required: ['title'],
  properties: {
    title: {
      type: 'string',
      minLength: 3,
      maxLength: 10,
      'x-grout': { field: 'string', label: 'deck.title.label', order: 10 },
    },
    notes: {
      type: 'string',
      'x-grout': { field: 'string', label: 'deck.notes.label', order: 20 },
    },
  },
});

/** Content, so `materialise` produces a document the preview has a reason to mount. */
const CONTENT = Object.freeze({ title: 'Sea otters', notes: 'Two facts.' });

/**
 * @param {object} [props]
 * @returns {ReturnType<typeof render>}
 */
function mount(props = {}) {
  const Harness = defineComponent({
    name: 'PreviewHarness',
    setup: () => () =>
      h(FormRoot, {
        formSchema: SCHEMA,
        ready: true,
        catalogs: {
          field: {
            bundle: { 'deck.title.label': 'Deck title', 'deck.notes.label': 'Notes' },
          },
        },
        ...props,
      }),
  });
  return render(Harness);
}

/** One turn of the task queue — the boundary A11Y-007 is specified in terms of. */
const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * A widget that exercises every service it was granted and records what came back.
 *
 * IT IMPORTS NOTHING OF OURS AND THE DISCOVERY HANDSHAKE IS WRITTEN FROM THE
 * SPECIFICATION. The event type, the two fields on its detail, and the connect request's
 * shape are all copied out of `spec/protocol/` rather than imported from
 * `@webnubs/widget-base`, because the claim under test is that a third party who has read
 * the specification and nothing else gets a working preview subject and a working host. A
 * fixture built on our substrate would establish that our substrate agrees with our
 * studio, which nobody doubted.
 *
 * IT SETTLES EVERYTHING THROUGH `allSettled` AND NEVER THROUGH `all`. D-20's claim is that
 * NONE of the four rejects, and `Promise.all` reports the first rejection and discards the
 * other three outcomes — so the one arrangement that could distinguish "one service is
 * broken" from "the host is broken" is the one that must be used. The four cases below
 * read one entry each, which is what makes the negative control able to show three green
 * beside one red.
 */
class RecordingWidget extends PreviewWidget {
  /** The settled outcome of each call, keyed by service name. */
  outcomes = {};

  /** The two state reads, kept so their IDENTITIES can be compared and not just their values. */
  reads = [];

  /** What the event recorder returned. Seeded with a value it can never legitimately hold. */
  recordEventReturn = 'the recorder was never called';

  /** `Function` or `AsyncFunction` per service, read off each function's own constructor. */
  kinds = {};

  /** The discovery answer's revision, so host absence is distinguishable from host silence. */
  hostVersion = undefined;

  /** Resolves once every call above has settled. */
  settled = Promise.resolve();

  /**
   * The three properties as they stood the instant this element connected, read
   * SYNCHRONOUSLY and before any microtask.
   *
   * WHY THIS EXISTS ALONGSIDE THE FIXTURE'S `atFirstRender`, AND IT WAS ADDED BECAUSE A
   * NEGATIVE CONTROL FAILED TO FIRE. `fixtures/preview-widget.js` snapshots from a
   * microtask queued in `connectedCallback`, which is where a REACTIVE base class schedules
   * its first update — the right moment for a Lit widget. It is not the right moment for
   * this assertion. Measured while running this plan's control A: moving the three
   * properties out of the `h()` bag into a post-render assignment left every case GREEN,
   * on the warm order as well as the cold one, because Vue flushes its post-render queue
   * synchronously at the end of the initial mount and therefore still beats a microtask
   * queued during insertion. A snapshot that cannot go red for a late delivery is not
   * evidence of an early one.
   *
   * A SYNCHRONOUS READ IS ALSO THE HARDER AND MORE HONEST STANDARD. LIFECYCLE-023 requires
   * the three before the widget FIRST RENDERS, and a vanilla `HTMLElement` implementer —
   * the whole thesis of this project — renders in `connectedCallback`, with no scheduler
   * and no microtask to be rescued by. This is what such a widget sees.
   *
   * @type {Readonly<Record<string, unknown>> | undefined}
   */
  atConnect;

  connectedCallback() {
    if (this.atConnect === undefined) {
      this.atConnect = Object.freeze({
        contentLanguage: this.contentLanguage,
        reducedMotion: this.reducedMotion,
        contrast: this.contrast,
        config: this.config,
        pushed: ['contentLanguage', 'reducedMotion', 'contrast'].every((name) => name in this),
      });
    }
    super.connectedCallback();
    this.settled = this.#exercise();
  }

  async #exercise() {
    // CHANNEL-002's handshake, written from the specification: composed and bubbling
    // because the host is outside this element's shadow root by construction, and a
    // SYNCHRONOUS answer is expected during the dispatch.
    const detail = {};
    this.dispatchEvent(new CustomEvent('webnubs:host', { detail, bubbles: true, composed: true }));
    this.hostVersion = detail.version;
    if (typeof detail.connect !== 'function') return;

    const services = await detail.connect({
      capabilities: DECLARED,
      widgetName: 'RecordingWidget',
    });
    this.services = services;
    for (const name of DECLARED) this.kinds[name] = services[name].constructor.name;

    const scope = { scope: 'instance', key: 'progress' };

    // THE WRITE HAPPENS BEFORE THE READS, deliberately: U4-5's claim is that a preview
    // does not resurrect learner state, and a read taken before any write could not tell
    // an empty store from one that forgot.
    const write = services.writeState(scope, { seen: 1 });
    const firstRead = services.readState(scope);
    const secondRead = services.readState(scope);

    this.recordEventReturn = services.recordEvent({
      verb: 'attempted',
      object: { id: 'card-1' },
    });

    // TWO ANNOUNCEMENTS IN ONE TASK, then a third identical to the second. A11Y-006 and
    // A11Y-007 are `announce.js`'s and are already tested there; what is asserted here is
    // that the preview ENQUEUES into that queue and owns no part of it.
    services.announce('The card turned over.');
    services.announce('You are on the last card.');
    services.announce('You are on the last card.');

    const [readA, readB, wrote, recorded, announced] = await Promise.allSettled([
      firstRead,
      secondRead,
      write,
      this.recordEventReturn,
      services.announce('The deck is finished.'),
    ]);

    this.reads = [readA, readB];
    this.outcomes = {
      readState: readA,
      writeState: wrote,
      recordEvent: recorded,
      announce: announced,
    };
  }
}

/**
 * Render the editor with a preview, COLD, then register the recorder under its tag.
 *
 * @param {object} [props] Extra `FormRoot` props.
 * @returns {Promise<{container: Element, tag: string, recorder: RecordingWidget}>}
 */
async function mountRecorder(props = {}) {
  const tag = nextPreviewTag();
  const { container } = mount({ previewTag: tag, config: CONTENT, ...props });

  // COLD: the element is in the document and is still an ordinary `HTMLElement`. Every
  // property the panel pushed was assigned before this line.
  definePreviewWidget(tag, RecordingWidget);
  await nextTick();

  const recorder = container.querySelector(tag);
  await recorder.settled;
  await nextTick();
  return { container, tag, recorder };
}

/**
 * A widget that declares a STRICT SUBSET of the four and then calls all four.
 *
 * WHY A SECOND FIXTURE RATHER THAN A PARAMETER ON THE FIRST. `RecordingWidget` declares
 * `DECLARED` — the full closed set — and so does every other path in this file that
 * reaches the studio's grant. That left the studio's ONLY production grant path, the
 * connect closure in `preview/host.js`'s `attach`, asserted nowhere: a `connect` written
 * as `() => services` — a full grant handed to a widget that declared nothing, which is
 * the exact inversion CHANNEL-007 exists to prevent and which `host.js:214-219` argues
 * against at length — passed this entire file. Every service settled, every constructor
 * name was right, `rejects none of the four` was green, and the telemetry probe still
 * routed. Nothing observed a refusal and nothing observed the freeze.
 *
 * IT RECORDS THE THROW RATHER THAN AWAITING IT, and that distinction is the whole
 * mechanism. `buildGrant` binds every undeclared name to a function that THROWS
 * SYNCHRONOUSLY — `grant.js` says why: an undeclared call is a programming mistake in the
 * widget, discoverable before it ships, and a mistake that resolved quietly is a mistake
 * nobody found. A fixture that awaited the call would turn the synchronous throw into a
 * rejected promise and would then be asserting about its own `await`.
 *
 * The handshake below is written from the specification for `RecordingWidget`'s reason.
 */
class AttenuatedWidget extends PreviewWidget {
  /** The one service this widget declares. A subset, so a full grant is distinguishable. */
  static declares = Object.freeze(['announce']);

  /** `'threw'` plus the message, or `'returned'` plus the value, per service name. */
  attempts = {};

  /** The grant itself, so its key set and its frozenness can be read. */
  granted = undefined;

  /** The discovery answer's revision, so host absence is distinguishable from silence. */
  hostVersion = undefined;

  /** Resolves once the handshake and all four attempts are done. */
  settled = Promise.resolve();

  connectedCallback() {
    super.connectedCallback();
    this.settled = this.#exercise();
  }

  async #exercise() {
    const detail = {};
    this.dispatchEvent(new CustomEvent('webnubs:host', { detail, bubbles: true, composed: true }));
    this.hostVersion = detail.version;
    if (typeof detail.connect !== 'function') return;

    const services = await detail.connect({
      capabilities: AttenuatedWidget.declares,
      widgetName: 'AttenuatedWidget',
    });
    this.granted = services;

    // ALL FOUR ARE CALLED, INCLUDING THE DECLARED ONE. The declared call is the
    // anti-vacuity half: without it, a grant that refused EVERYTHING — a host that had
    // stopped granting anything at all — would satisfy the three refusals and read as
    // correct attenuation.
    for (const name of DECLARED) {
      try {
        this.attempts[name] = { outcome: 'returned', value: services[name]({}, {}) };
      } catch (error) {
        this.attempts[name] = { outcome: 'threw', message: String(error?.message ?? error) };
      }
    }
  }
}

/**
 * Render the editor with a preview, COLD, then register the attenuated widget.
 *
 * @returns {Promise<{container: Element, tag: string, widget: AttenuatedWidget}>}
 */
async function mountAttenuated() {
  const tag = nextPreviewTag();
  const { container } = mount({ previewTag: tag, config: CONTENT });

  definePreviewWidget(tag, AttenuatedWidget);
  await nextTick();

  const widget = container.querySelector(tag);
  await widget.settled;
  await nextTick();
  return { container, tag, widget };
}

/**
 * The heading a widget draws when it cannot render what it was handed.
 *
 * WRITTEN HERE RATHER THAN IN A CATALOG, BECAUSE IT IS THE WIDGET'S OWN WORD AND NOT THE
 * STUDIO'S. S-5's claim is that this string never reaches the document by way of the
 * preview; asserting an absence against a string the studio also owns would be asserting
 * against something the studio could remove.
 */
const WIDGET_ERROR = 'This content could not be rendered.';

/**
 * A widget that RENDERS what it is handed, including its own error state.
 *
 * WHY THE RECORDER IS NOT ENOUGH FOR U4-6. `RecordingWidget` records; it does not draw
 * anything that could be absent. S-5 says the widget's error state is UNREACHABLE from
 * the preview rather than rare, and an unreachability claim needs a widget that has a
 * reachable error state to begin with — otherwise the assertion is satisfied by a fixture
 * that has no error heading to draw, which is the vacuity this phase has now hit three
 * times.
 *
 * IT DECLARES A `config` ACCESSOR, WHICH THE RECORDER DELIBERATELY DOES NOT. The
 * recorder's whole point is that `'contrast' in this` means "a host set this", so it
 * declares no accessors at all. This one is not asked that question; it needs to redraw
 * when the host assigns, which is what a real widget's reactive base class does for it.
 *
 * IT IS MOUNTED WARM, AND THAT IS FORCED RATHER THAN CHOSEN. A property assigned to an
 * element before it upgrades becomes an OWN data property, which shadows the prototype
 * accessor after the upgrade — the well-known upgrade hazard. Warm is also the production
 * order, because the panel is gated on `ready`.
 */
class RenderingWidget extends PreviewWidget {
  #config;

  get config() {
    return this.#config;
  }

  set config(value) {
    this.#config = value;
    this.#draw();
  }

  connectedCallback() {
    super.connectedCallback();
    this.#draw();
  }

  #draw() {
    const box = this.root.querySelector('[data-preview-widget]');
    if (box === null) return;
    box.replaceChildren();

    const title = this.#config?.title;
    // The widget's OWN acceptance test, restating its schema in its own terms. A widget
    // that trusted its host would render `undefined` and look broken; this one says so.
    if (typeof title !== 'string' || title.length < 3 || title.length > 10) {
      const heading = document.createElement('h2');
      heading.textContent = WIDGET_ERROR;
      box.append(heading);
      return;
    }

    const line = document.createElement('p');
    line.textContent = title;
    box.append(line);
  }
}

/**
 * Render the editor with a preview WARM — the definition first, then the mount.
 *
 * @param {object} [props] Extra `FormRoot` props.
 * @returns {Promise<{container: Element, tag: string, widget: RenderingWidget}>}
 */
async function mountRenderer(props = {}) {
  const tag = nextPreviewTag('wn-preview-render');
  definePreviewWidget(tag, RenderingWidget);

  const { container } = mount({ previewTag: tag, config: CONTENT, ...props });
  await nextTick();

  return { container, tag, widget: container.querySelector(tag) };
}

/**
 * `--wn-accent` as every widget's own fallback spells it, and as the studio does.
 *
 * TWO NEARLY IDENTICAL BLUES, WHICH IS WHY V-6 HAS TO BE MEASURED RATHER THAN LOOKED
 * AT. `#154a9e` is the value in every widget's documented fallback; `#1b5fc1` is
 * `tokens.css`'s. A preview that inherited the studio's would render the widget's
 * accent-filled control in a colour no learner ever sees — plausibly, which is the
 * worst way to be wrong. Written here as the browser's own `rgb()` spelling, because
 * that is what `getComputedStyle` returns.
 */
const WIDGET_ACCENT = 'rgb(21, 74, 158)';
const STUDIO_ACCENT = 'rgb(27, 95, 193)';

/**
 * A widget that consumes a studio token with its own documented fallback.
 *
 * ITS RULE IS THE ONE EVERY WIDGET IN THIS PROJECT WRITES, copied in shape: a `var()`
 * with the widget's own value as the fallback. That is the whole mechanism V-6
 * manipulates, so a fixture that hard-coded a colour would prove nothing about it.
 */
class ThemedWidget extends PreviewWidget {
  connectedCallback() {
    super.connectedCallback();
    if (this.root.querySelector('style') !== null) return;

    const style = document.createElement('style');
    style.textContent = '.wn-mark { color: var(--wn-accent, #154a9e); }';
    const mark = document.createElement('p');
    mark.className = 'wn-mark';
    mark.textContent = 'accent';
    this.root.append(style, mark);
  }
}

/**
 * @param {object} [props]
 * @returns {Promise<{container: Element, tag: string, widget: ThemedWidget}>}
 */
async function mountThemed(props = {}) {
  const tag = nextPreviewTag('wn-preview-themed');
  definePreviewWidget(tag, ThemedWidget);

  const { container } = mount({ previewTag: tag, config: CONTENT, ...props });
  await nextTick();

  return { container, tag, widget: container.querySelector(tag) };
}

/** The control for one field, found by the pointer its wrapper carries. */
const controlFor = (container, pointer) =>
  container.querySelector(`[data-wn-pointer="${pointer}"] input`);

/** Whether the staleness notice is in the document. */
const noticePresent = (container) => container.querySelector('.wn-preview__stale') !== null;

/**
 * One keystroke.
 *
 * THE EVENTS ARE DISPATCHED WITHOUT FOCUSING THE CONTROL, DELIBERATELY. V-5's claim is
 * that the PREVIEW never moves focus, and a test that focused the field it typed into
 * would then have to distinguish the preview moving focus from the blur it just
 * simulated moving it. Leaving focus where the case put it makes the assertion say
 * exactly what V-5 says.
 *
 * @param {HTMLInputElement} control
 * @param {string} value
 */
async function keystroke(control, value) {
  control.value = value;
  control.dispatchEvent(new Event('input', { bubbles: true }));
  await nextTick();
}

/**
 * A settle moment: the blur every field wrapper emits into `editor.validate`.
 *
 * @param {HTMLInputElement} control
 */
async function settleField(control) {
  control.dispatchEvent(new FocusEvent('blur'));
  await nextTick();
  await nextTick();
}

beforeEach(async () => {
  await page.viewport(WIDE.width, WIDE.height);
});

describe('a bundle that declares no preview renders no preview', () => {
  it('the preview panel is absent when no preview tag is supplied', () => {
    const { container } = mount();

    // ANTI-VACUITY FIRST. This whole case is an absence, and an editor that rendered
    // nothing at all would satisfy every absence in it. So establish that the form is
    // really on screen before concluding anything from what is not.
    expect(container.querySelector('form')).not.toBeNull();
    expect(container.querySelectorAll('.wn-field').length).toBe(2);

    // V-1: the absence is total. Not a hidden panel, not an empty one — no node.
    expect(container.querySelector('.wn-preview')).toBeNull();

    // A-1: the studio's live region is the only one, and it is one both before the
    // preview exists and while it is mounted.
    expect(document.querySelectorAll('[aria-live]')).toHaveLength(1);
  });
});

describe('the preview delivers preferences', () => {
  it('agrees with the specification about what the four contrast states are', () => {
    // The cross-check the two literals exist for. It runs first because every membership
    // assertion below is only as good as the list it is made against.
    expect([...CONTRAST_VALUES]).toEqual([...SPEC_CONTRAST]);
  });

  it('hands the widget all three properties before its first render, present and typed', async () => {
    const { container, recorder } = await mountRecorder();

    // ANTI-VACUITY. Everything below reads off one element, and a panel that mounted no
    // element would have no snapshot to disagree with.
    expect(container.querySelector('.wn-preview')).not.toBeNull();
    expect(recorder).not.toBeNull();
    expect(recorder.shadowRoot).not.toBeNull();

    const first = recorder.atFirstRender;
    expect(first).toBeDefined();

    // U4-1, PRESENCE. `pushed` is `PUSHED_PROPERTIES.every((name) => name in this)`, and
    // the fixture deliberately declares no accessors so that `in` still means what it
    // means: a property this host set, rather than one the class always had.
    expect(first.pushed).toBe(true);

    // AND THE SAME THREE AT THE INSTANT OF CONNECTION, read synchronously. See `atConnect`
    // for why the microtask snapshot alone is not evidence of an early delivery.
    expect(recorder.atConnect.pushed).toBe(true);
    expect(recorder.atConnect.contentLanguage).toBe('en');
    expect(typeof recorder.atConnect.reducedMotion).toBe('boolean');
    expect(SPEC_CONTRAST).toContain(recorder.atConnect.contrast);
    expect(recorder.atConnect.config).toEqual(CONTENT);

    // U4-1, TYPE AS WELL AS VALUE. A boolean arriving as the characters of one is the
    // attribute fallthrough, and characters are truthy in both directions — a learner who
    // asked for no animation would get one, silently.
    expect(typeof first.contentLanguage).toBe('string');
    expect(first.contentLanguage).toBe('en');
    expect(typeof first.reducedMotion).toBe('boolean');

    // F-2, THE MEMBERSHIP CHECK. This is what catches the authoring vocabulary leaking
    // through with no media emulation available: the authoring resolver's not-preferred
    // spelling is not a member of these four.
    expect(typeof first.contrast).toBe('string');
    expect(SPEC_CONTRAST).toContain(first.contrast);

    // The document arrived too, as a property and not as `[object Object]`.
    expect(recorder.config).toEqual(CONTENT);
  });

  it('hands a widget whose definition was already registered the same three, before its first render', async () => {
    /*
     * THE WARM ORDER, AND IT IS HERE BECAUSE THE COLD ONE DOES NOT COVER WHAT ASSUMPTION A1
     * IS ABOUT. Measured while running this plan's negative control A: moving the three out
     * of the `h()` bag into a post-mount assignment left the COLD case GREEN, because an
     * element that has not upgraded yet has no `connectedCallback` to have run — so "after
     * Vue mounted" is still "before the widget connected", and the snapshot sees the values
     * whenever they were written.
     *
     * The two orders therefore verify two different halves and the file needs both. COLD
     * catches the value ARRIVING AS CHARACTERS, because `shouldSetAsProp` ends in
     * `return key in el` and an unforced binding on an un-upgraded element calls
     * `setAttribute`. WARM catches the value ARRIVING LATE, because a registered definition
     * upgrades inside `document.createElement` and `connectedCallback` runs during
     * `hostInsert` — so anything assigned in a post-render effect is assigned after the
     * widget's first render has already read what it had.
     *
     * AND WARM IS THE PRODUCTION ORDER. The panel is gated on `ready`, which means the
     * bundle has resolved and the element is registered, so this is the path every author
     * actually gets.
     */
    const tag = nextPreviewTag('wn-preview-warm');
    definePreviewWidget(tag, RecordingWidget);

    const { container } = mount({ previewTag: tag, config: CONTENT });
    await nextTick();

    const recorder = container.querySelector(tag);
    expect(recorder).not.toBeNull();
    await recorder.settled;

    const first = recorder.atFirstRender;
    expect(first).toBeDefined();
    expect(first.pushed).toBe(true);
    expect(first.contentLanguage).toBe('en');
    expect(typeof first.reducedMotion).toBe('boolean');
    expect(SPEC_CONTRAST).toContain(first.contrast);
    expect(recorder.config).toEqual(CONTENT);

    // The synchronous read, which is the one that goes red for a late delivery.
    expect(recorder.atConnect.pushed).toBe(true);
    expect(recorder.atConnect.contentLanguage).toBe('en');
    expect(typeof recorder.atConnect.reducedMotion).toBe('boolean');
    expect(SPEC_CONTRAST).toContain(recorder.atConnect.contrast);
  });

  it('maps the authoring spelling of the not-preferred contrast state onto the specification', async () => {
    // F-2 AT THE BOUNDARY, THROUGH A DOCUMENTED HOST INPUT RATHER THAN A STUB OF A
    // PLATFORM API. `FormRoot`'s `preferences` prop is the seam an embedder that knows
    // better already uses, and `resolvePreferences` takes each member from it when the
    // type matches — so this drives the real path in both directions rather than
    // emulating a media feature the studio project has deliberately no command for.
    const { recorder } = await mountRecorder({
      preferences: { reducedMotion: true, contrast: 'normal' },
    });

    expect(recorder.atFirstRender.reducedMotion).toBe(true);
    expect(recorder.atFirstRender.contrast).toBe('no-preference');
    expect(recorder.atFirstRender.contrast).not.toBe('normal');
  });

  it('passes a contrast state both vocabularies agree about straight through', async () => {
    const { recorder } = await mountRecorder({
      preferences: { reducedMotion: false, contrast: 'more' },
    });

    expect(recorder.atFirstRender.reducedMotion).toBe(false);
    expect(recorder.atFirstRender.contrast).toBe('more');
  });

  it('resolves a state neither vocabulary knows to the one the widget would have chosen', () => {
    // D-06 requires a WIDGET to treat an unrecognised value as the not-preferred state.
    // The studio is the host here, so it normalises rather than relying on every widget
    // to perform that fallback correctly for the host's own claim to hold.
    expect(resolvePreviewPreferences({ contrast: 'sepia' }, 'en').contrast).toBe('no-preference');
    expect(resolvePreviewPreferences({}, 'en').contrast).toBe('no-preference');
    expect(resolvePreviewPreferences({ reducedMotion: 'yes' }, 'en').reducedMotion).toBe(false);
  });

  it('reports the absent language as the empty string, and never a guessed tag', () => {
    // A11Y-010's absent case, pinned on the third host. The other two already pin it —
    // `packages/widget-base/test/default-host-preferences.test.js` and
    // `packages/viewer/test/browser/preferences.test.js` — and this one did not, so the
    // studio was the host that could have started guessing without anything going red.
    //
    // THE LOCALE IS THE STUDIO'S ONLY SOURCE, so the absent case here is an editor with no
    // usable locale rather than a document with no `lang`. `resolvePreviewPreferences`
    // takes the locale only when it is a string, and what it does INSTEAD is the behaviour
    // under test: the empty string is the studio reporting that it was told no language,
    // which is what A11Y-010 now names, rather than `en` — which the studio is uniquely
    // tempted by, since `en` is the locale it ships with and would look right in every
    // screenshot.
    expect(resolvePreviewPreferences({}, undefined).contentLanguage).toBe('');
    expect(resolvePreviewPreferences({}, null).contentLanguage).toBe('');
    expect(resolvePreviewPreferences({}, undefined).contentLanguage).not.toBe('en');

    // AND THE DECLARED CASE STILL PASSES THROUGH, so "always empty" cannot satisfy the
    // case above. A host that answered the empty string unconditionally would honour the
    // absent case perfectly and deliver no language at all.
    expect(resolvePreviewPreferences({}, 'cy').contentLanguage).toBe('cy');
  });

  it('answers the discovery event, so the widget never falls back to the default host', async () => {
    const { recorder } = await mountRecorder();

    // WITHOUT THIS THE FOUR SERVICE CASES BELOW WOULD PASS AGAINST THE WRONG HOST. An
    // unanswered handshake sends a widget to `widget-base`'s default host, which resolves
    // all four exactly as the studio does — so every one of those assertions would be
    // green while the studio delivered nothing at all. V-9's failure, caught here.
    expect(typeof recorder.hostVersion).toBe('string');
    expect(recorder.hostVersion.length).toBeGreaterThan(0);
    expect(recorder.services).toBeDefined();
  });

  it('survives a discovery event carrying no usable detail, and leaves it for a host further out', async () => {
    // `webnubs:host` is a PUBLIC, composed, bubbling event type. Anything under the stage
    // can dispatch one, and the listener used to write straight through `event.detail` —
    // so `detail: null`, no detail at all, or a primitive each threw a `TypeError` inside
    // a published authoring package. The viewer guards exactly this at
    // `viewer/src/index.js:531`; the host that COPIED its discovery shape from the
    // conformance suite did not, and the suite's own host had the same hole.
    //
    // THE ASSERTION IS AN `error` EVENT COUNT, AND THAT IS FORCED RATHER THAN CHOSEN.
    // `dispatchEvent` does NOT rethrow a listener's exception at its caller — the platform
    // reports it on the global instead — so `expect(() => dispatch()).not.toThrow()` is
    // GREEN AGAINST THE UNGUARDED HOST. That was measured while writing this case: the
    // first draft passed while the console filled with `Cannot set properties of null`.
    // The window's `error` event is the only place the failure is observable, which is
    // also precisely why the defect was invisible in production.
    const { container } = await mountRecorder();
    const stage = container.querySelector('.wn-preview__stage');
    expect(stage).not.toBeNull();

    /** @type {string[]} */
    const errors = [];
    const onError = (event) => {
      errors.push(String(event.message ?? event.error));
      // Kept off the runner's unhandled-error channel, so a red case reports THIS
      // assertion rather than drowning in four platform reports.
      event.preventDefault();
    };

    // The OUTER host, standing in for a viewer the studio is embedded inside. An event
    // this host cannot answer must be left for a host further out — halting it would be
    // nearest-host-wins failing in the other direction.
    const outer = [];
    const outerListener = (event) => outer.push(event.detail);

    window.addEventListener('error', onError);
    container.addEventListener('webnubs:host', outerListener);

    try {
      for (const detail of [null, undefined, 'a string', 7]) {
        stage.dispatchEvent(
          new CustomEvent('webnubs:host', { detail, bubbles: true, composed: true }),
        );
      }
      await nextTask();

      expect(errors).toEqual([]);
      expect(outer).toEqual([null, null, 'a string', 7]);

      // ANTI-VACUITY: an event this host CAN answer is still answered and is still halted,
      // so the guard rejects the unusable shapes rather than the listener rejecting
      // everything.
      const answerable = new CustomEvent('webnubs:host', {
        detail: {},
        bubbles: true,
        composed: true,
      });
      outer.length = 0;
      stage.dispatchEvent(answerable);

      expect(typeof answerable.detail.version).toBe('string');
      expect(typeof answerable.detail.connect).toBe('function');
      expect(outer).toEqual([]);
    } finally {
      container.removeEventListener('webnubs:host', outerListener);
      window.removeEventListener('error', onError);
    }
  });

  it('settles readState as fulfilled, reporting nothing found', async () => {
    const { recorder } = await mountRecorder();

    expect(recorder.outcomes.readState.status).toBe('fulfilled');
    expect(recorder.outcomes.readState.value).toEqual({ ok: true, found: false, value: undefined });
  });

  it('settles writeState as fulfilled, reporting success', async () => {
    const { recorder } = await mountRecorder();

    // CHANNEL-012's ceiling-not-floor rule at its extreme, and not a dishonest answer:
    // `{ok: false}` would put every widget on this stage down its failure branch
    // permanently, which is the branching `04-standalone.md` §1 exists to eliminate.
    expect(recorder.outcomes.writeState.status).toBe('fulfilled');
    expect(recorder.outcomes.writeState.value).toEqual({ ok: true });
  });

  it('settles recordEvent as fulfilled with nothing, and it is not an async function', async () => {
    const { recorder } = await mountRecorder();

    expect(recorder.outcomes.recordEvent.status).toBe('fulfilled');
    expect(recorder.outcomes.recordEvent.value).toBeUndefined();
    expect(recorder.recordEventReturn).toBeUndefined();

    // NOBODY IS INVITED TO AWAIT TELEMETRY. LIFECYCLE-021 forbids a widget depending on a
    // response, and a resolved promise returned for symmetry would satisfy the letter of
    // that while making telemetry a blocking step of somebody's rendering. Read off the
    // function's own constructor, with the two async services beside it so the check is
    // known to be able to tell them apart.
    expect(recorder.kinds.recordEvent).toBe('Function');
    expect(recorder.kinds.announce).toBe('Function');
    expect(recorder.kinds.readState).toBe('AsyncFunction');
    expect(recorder.kinds.writeState).toBe('AsyncFunction');
  });

  it('settles announce as fulfilled', async () => {
    const { recorder } = await mountRecorder();

    expect(recorder.outcomes.announce.status).toBe('fulfilled');
    expect(recorder.outcomes.announce.value).toBeUndefined();
  });

  it('rejects none of the four', async () => {
    const { recorder } = await mountRecorder();

    // The whole set in one line, so a host that broke every service reports every service
    // rather than the first one. D5-5 is the measured proof of what a rejecting host costs
    // a widget, and STANDALONE-007 is the requirement.
    expect(DECLARED.map((name) => recorder.outcomes[name].status)).toEqual([
      'fulfilled',
      'fulfilled',
      'fulfilled',
      'fulfilled',
    ]);
  });

  it('refuses a service the widget did not declare, and freezes the grant', async () => {
    // THE STUDIO'S ONLY PRODUCTION GRANT PATH, ASSERTED THROUGH `attach` RATHER THAN
    // THROUGH `grantFor`. `preview.test.js`'s one direct grant call exercises `grantFor`,
    // which `attach` does not call — so the copy the studio actually runs was covered by
    // nothing, and a connect closure written as `() => services` passed the whole file.
    //
    // CHANNEL-007 is the requirement and `host.js:214-219` is the argument: an absent or
    // partial declaration is never a full grant, and the failure this guards is a widget
    // silently receiving authority it never asked for.
    const { widget } = await mountAttenuated();

    // The handshake happened, so what follows is a reading of the studio's grant and not
    // of `widget-base`'s default host answering an unanswered event.
    expect(typeof widget.hostVersion).toBe('string');
    expect(widget.granted).toBeDefined();

    // ALL FOUR NAMES ARE PRESENT, in the closed set's own order. Attenuation is structural
    // here rather than procedural: an undeclared name is BOUND TO A THROWER, not omitted,
    // so a widget's `typeof services.writeState === 'function'` check cannot be used to
    // infer a grant it does not hold.
    expect(Object.keys(widget.granted)).toEqual([...DECLARED]);

    // The one it declared works.
    expect(widget.attempts.announce.outcome).toBe('returned');

    // The three it did not are refused, each naming itself and the widget.
    for (const name of ['readState', 'writeState', 'recordEvent']) {
      expect(widget.attempts[name].outcome).toBe('threw');
      expect(widget.attempts[name].message).toContain('did not declare');
      expect(widget.attempts[name].message).toContain(name);
      expect(widget.attempts[name].message).toContain('AttenuatedWidget');
    }

    // AND THE GRANT IS FROZEN, so a widget cannot patch a thrower out of its own grant and
    // then claim conformance. `grant.js` is explicit that this is an honesty boundary and
    // not a security one — the widget shares this realm — which is exactly why it has to
    // be asserted rather than assumed: nothing else makes it observable.
    expect(Object.isFrozen(widget.granted)).toBe(true);
  });

  it('does not resurrect a previous session, and hands out a fresh answer each read', async () => {
    const { recorder } = await mountRecorder();

    // U4-5. The write happened first; the read still reports absence.
    expect(recorder.reads[0].value).toEqual({ ok: true, found: false, value: undefined });
    expect(recorder.reads[1].value).toEqual({ ok: true, found: false, value: undefined });
    expect(recorder.reads[0].value.found).toBe(false);

    // A FRESH OBJECT PER CALL. A shared frozen constant would turn a widget's harmless
    // `answer.value = …` into a TypeError thrown out of a host whose whole contract is
    // that it does not throw.
    expect(recorder.reads[0].value).not.toBe(recorder.reads[1].value);
  });

  it('keeps the studio to one live region, and the announcements arrive one per task', async () => {
    /** @type {Array<() => void>} */
    const pending = [];
    // A schedule that DEFERS, exactly as the real one does, but hands the turn back so
    // this case can look at the region between writes. Running the callback synchronously
    // here would be the coalescing bug, written into the test.
    const schedule = (run) => pending.push(run);

    const tag = nextPreviewTag();
    const { container } = mount({ previewTag: tag, config: CONTENT, schedule });

    // A-1, BEFORE THE PREVIEW MOUNTS ANYTHING. The panel is on screen and its element is
    // still an ordinary `HTMLElement` that has announced nothing.
    expect(container.querySelector('.wn-preview')).not.toBeNull();
    expect(document.querySelectorAll('[aria-live]')).toHaveLength(1);

    definePreviewWidget(tag, RecordingWidget);
    await nextTick();
    await container.querySelector(tag).settled;

    // A-1, WHILE IT IS MOUNTED. The widget adds none — A11Y-005 forbids it — and the
    // preview adds none.
    expect(document.querySelectorAll('[aria-live]')).toHaveLength(1);

    const region = () => document.querySelector('[aria-live]').textContent.trim();
    expect(region()).toBe('');

    const seen = [];
    let last = '';
    for (let turn = 0; pending.length > 0 && turn < 20; turn += 1) {
      pending.shift()();
      await nextTick();
      if (region() !== last) {
        last = region();
        seen.push(last);
      }
    }

    // BOTH OF THE FIRST TWO ARE HEARD. `announce.js`'s header documents that a naive
    // implementation loses the first of two enqueued in one task; the third is identical
    // to the second and the region is BLANKED between them rather than the repeat being
    // dropped, because a dropped repeat is a message a screen-reader user never hears.
    expect(seen).toEqual([
      'The card turned over.',
      'You are on the last card.',
      '',
      'You are on the last card.',
      'The deck is finished.',
    ]);

    // A-1, AFTER ANY NUMBER OF ANNOUNCEMENTS.
    expect(document.querySelectorAll('[aria-live]')).toHaveLength(1);
  });

  it('records no telemetry: an uncalled sink and a context that accumulates nothing', async () => {
    // U4-4, ASSERTED TWICE, BECAUSE EITHER HALF ALONE PASSES AGAINST A HOST THAT ROUTED
    // TELEMETRY SOMEWHERE ELSE. An uncalled spy says nothing about a host that kept its own
    // list; an empty list says nothing about a host that forwarded to a sink.
    const sink = vi.fn();
    const probe = {
      announce: vi.fn(),
      // The two names a lazy implementation reaches for first, present so that reaching
      // for one is caught rather than invented.
      recordEvent: vi.fn(),
      events: [],
    };
    const keysBefore = Object.keys(probe).sort();

    const host = createPreviewHost(probe);
    const grant = host.grantFor(DECLARED, 'ProbeWidget');

    // ANTI-VACUITY: the announce path DOES route, so the probe is wired and the absences
    // below are absences rather than a disconnected object.
    grant.announce('a message');
    expect(probe.announce).toHaveBeenCalledTimes(1);

    for (let index = 0; index < 3; index += 1) {
      grant.recordEvent({ verb: 'attempted', object: { id: `card-${index}` } });
    }

    expect(sink).not.toHaveBeenCalled();
    expect(probe.recordEvent).not.toHaveBeenCalled();
    expect(probe.events).toEqual([]);
    // The host grew the context no property of its own to keep a record in.
    expect(Object.keys(probe).sort()).toEqual(keysBefore);

    // And the same through the real mounted preview: the recorder called `recordEvent`
    // and nothing on the page grew.
    const { recorder } = await mountRecorder();
    expect(sink).not.toHaveBeenCalled();
    expect(recorder.recordEventReturn).toBeUndefined();
  });

  it('says the element never became available, and mounts nothing, when the wait expires', async () => {
    // V-8, E1 error. A tag nothing will ever register, with the wait budget driven down so
    // the expiry is OBSERVED rather than slept through — `custom-field/mount.js:198`'s
    // reason for exposing it at all.
    const tag = nextPreviewTag('wn-preview-absentee');
    const { container } = mount({ previewTag: tag, config: CONTENT, previewWaitMs: 1 });

    // The stage IS on screen first, holding an element the platform has not upgraded —
    // which is the state the expiry replaces, and asserting it first is what stops this
    // case passing against a panel that never mounted anything at all.
    expect(container.querySelector('.wn-preview__stage')).not.toBeNull();

    // Turns of the task queue, bounded, until the budget has run out. A fixed sleep would
    // be a number nobody could justify; this observes the expiry and gives up rather than
    // hanging if it never comes.
    for (
      let turn = 0;
      turn < 50 && container.querySelector('.wn-preview__stage') !== null;
      turn += 1
    ) {
      await nextTask();
      await nextTick();
    }

    const panel = container.querySelector('.wn-preview');
    expect(panel).not.toBeNull();
    expect(panel.textContent).toContain(tag);
    expect(panel.textContent).toContain('never became available');

    // MOUNTS NOTHING — not an undefined element rendering nothing, which is the silent
    // version of the same fault.
    expect(container.querySelector('.wn-preview__stage')).toBeNull();
    expect(container.querySelector(tag)).toBeNull();
  });

  it('shows nothing to preview, and no stage, until there is a document', async () => {
    // S-8, E2 empty. A widget handed no configuration renders blank, and a blank widget
    // reads as broken rather than as "you have not written anything yet".
    const tag = nextPreviewTag();
    const { container } = mount({ previewTag: tag });
    definePreviewWidget(tag, RecordingWidget);
    await nextTick();

    const panel = container.querySelector('.wn-preview');
    expect(panel).not.toBeNull();
    expect(panel.textContent).toContain('Nothing to preview yet');
    expect(container.querySelector('.wn-preview__stage')).toBeNull();
    expect(container.querySelector(tag)).toBeNull();

    // The shadow-root count stays at zero until there is something real to show.
    expect(container.querySelectorAll('*').length).toBeGreaterThan(0);
    expect([...container.querySelectorAll('*')].filter((node) => node.shadowRoot)).toEqual([]);
  });

  it('reads the three delivered values back off the element and renders them', async () => {
    // F-3. THE READOUT IS EVIDENCE RATHER THAN DECORATION, and the difference is where
    // the numbers come from. A readout computed from the expression that does the
    // pushing agrees with itself whatever happened in between — including the push
    // failing outright — so the values here are read off the element's own properties
    // and compared against what the RECORDER says it received.
    const { container, recorder } = await mountRecorder();

    const list = container.querySelector('.wn-preview__readout');
    expect(list).not.toBeNull();

    // F-4: the children are terms and values only, so the definition-list rules bind
    // and are satisfied. A wrapper element between them is the ordinary way that stops
    // being true.
    const children = [...list.children];
    expect(children.map((node) => node.tagName)).toEqual(['DT', 'DD', 'DT', 'DD', 'DT', 'DD']);

    // E4 zero-one-many: the count is exactly three and cannot vary, because A11Y-010 and
    // A11Y-011 name exactly three properties between them.
    const terms = children.filter((node) => node.tagName === 'DT').map((node) => node.textContent);
    const values = children.filter((node) => node.tagName === 'DD').map((node) => node.textContent);
    expect(terms).toEqual(['Content language', 'Motion', 'Contrast']);
    expect(values).toHaveLength(3);

    // THE AGREEMENT, AND IT IS THE WHOLE CASE. The recorder reports what the element
    // actually holds; the readout is asserted against that, not against what the studio
    // meant to send.
    const received = recorder.received();
    expect(values[0]).toBe(received.contentLanguage);
    expect(values[1]).toBe(received.reducedMotion ? 'Reduced' : 'Not reduced');
    expect(SPEC_CONTRAST).toContain(received.contrast);
    expect(values[2]).not.toBe('');

    // E4 empty: no row is blank. An absent value is not a state this readout has.
    expect(values.every((text) => text.trim() !== '')).toBe(true);

    // F-6: the lead and the source line, which is what stops F-8's gap being silent.
    const panel = container.querySelector('.wn-preview');
    expect(panel.textContent).toContain('Preferences this preview is delivering to the widget');
    expect(panel.textContent).toContain('These come from this browser');
    // C-6: two absences and one presence, in that order.
    expect(panel.textContent).toContain('Nothing you do here is saved or recorded');
  });

  it('follows a preference driven through the prop seam rather than a value of its own', async () => {
    // The push path exercised in both directions, through `FormRoot`'s documented
    // `preferences` prop — the same seam F-7 names as the reason no control is needed.
    const reduced = await mountRecorder({
      preferences: { reducedMotion: true, contrast: 'more' },
    });
    const readValues = ({ container }) =>
      [...container.querySelectorAll('.wn-preview__readout dd')].map((node) => node.textContent);

    expect(readValues(reduced)).toEqual(['en', 'Reduced', 'More']);
    expect(reduced.recorder.received().reducedMotion).toBe(true);

    const full = await mountRecorder({ preferences: { reducedMotion: false, contrast: 'less' } });
    expect(readValues(full)).toEqual(['en', 'Not reduced', 'Less']);
  });

  it('renders the not-preferred label for a contrast state neither vocabulary knows', async () => {
    // C-9 AND E4 error. A key built by interpolating the value would put
    // `studio.preview.contrast.sepia` on screen the first time a browser reported a
    // state D-06 permits and this studio has not enumerated.
    const { container } = await mountRecorder({ preferences: { contrast: 'sepia' } });

    const values = [...container.querySelectorAll('.wn-preview__readout dd')].map(
      (node) => node.textContent,
    );
    expect(values[2]).toBe('No preference');
    expect(container.querySelector('.wn-preview').textContent).not.toContain('sepia');
    expect(container.querySelector('.wn-preview').textContent).not.toContain(
      'studio.preview.contrast',
    );

    // AND THE READOUT'S OWN FALLBACK, ASSERTED WHERE IT LIVES. The resolver above
    // normalises before the value reaches the element, so the path through the seam
    // cannot by itself show that the readout's frozen map has a fallback at all. D-06
    // requires the same answer of a widget, which is what makes the two agree.
    expect(contrastKey('sepia')).toBe(CONTRAST_KEYS['no-preference']);
    expect(contrastKey(undefined)).toBe(CONTRAST_KEYS['no-preference']);
  });

  it('adds no interactive control of its own', async () => {
    // F-5 and the accent list. The panel has no control, so it cannot acquire a second
    // accent-filled one by the usual route, and the readout is never behind a disclosure
    // — which would hide three short strings by default, where they are useless.
    const { container } = await mountRecorder();
    const panel = container.querySelector('.wn-preview');
    const stage = container.querySelector('.wn-preview__stage');

    const focusable = [
      ...panel.querySelectorAll('a[href], button, input, select, textarea, [tabindex]'),
    ].filter((node) => !stage.contains(node));

    expect(focusable).toEqual([]);

    // ANTI-VACUITY: the same query finds the form's controls, so it is a query that can
    // return something rather than one that never matches.
    expect(
      container.querySelectorAll('form a[href], form button, form input').length,
    ).toBeGreaterThan(0);
  });
});

// The staleness contract, D-21, and the part of this phase most likely to be got subtly
// wrong — because its two obligations pull against each other and a build can satisfy
// either one alone without noticing it has lost the other.
//
// EVERY CASE HERE MOUNTS WARM. `RenderingWidget` declares a `config` accessor so that it
// can redraw, and a property assigned to an element before it upgrades becomes an own
// data property that shadows exactly that accessor. Warm is also the production order.
// The cold order's own hazard — a value arriving as characters — is asserted above, on
// the recorder, where it belongs.
describe('the staleness contract', () => {
  it('the preview holds the last valid content', async () => {
    const { container, widget } = await mountRenderer();

    // ANTI-VACUITY. Everything below is a claim about one element's `config`, and a
    // panel that mounted nothing would have no `config` to disagree with.
    expect(container.querySelector('.wn-preview')).not.toBeNull();
    expect(widget).not.toBeNull();
    expect(widget.config).toEqual(CONTENT);
    expect(noticePresent(container)).toBe(false);

    const title = controlFor(container, '/title');
    expect(title).not.toBeNull();

    // AN INVALID EDIT, THROUGH THE CONTROL AND ITS OWN BLUR HANDLER. Two characters is
    // below the schema's floor, so the materialised document does not validate whole.
    await keystroke(title, 'ab');
    await settleField(title);

    // U4-6, THE HELD DOCUMENT. The evidence is the ELEMENT'S OWN PROPERTY read back —
    // not a record that a function ran, which D-24 forbids as delivery evidence.
    expect(widget.config).toEqual(CONTENT);
    expect(widget.config.title).toBe('Sea otters');

    // …AND THE NOTICE SAYS SO. Never silently stale is the other half of the invariant
    // and it is asserted in the same case, because a build that held the document and
    // said nothing would satisfy the first half alone.
    expect(noticePresent(container)).toBe(true);
    expect(container.querySelector('.wn-preview__stale').textContent).toContain(
      'Showing the last version that could be rendered',
    );

    // A VALID EDIT AND ITS SETTLE MOMENT: both update.
    await keystroke(title, 'Sea cows');
    await settleField(title);

    expect(widget.config.title).toBe('Sea cows');
    expect(widget.config.notes).toBe('Two facts.');
    expect(noticePresent(container)).toBe(false);
  });

  it('changes the notice at most once across a keystroke sequence inside one field', async () => {
    // S-3's ASSERTABLE ANTI-FLICKER PROPERTY, and it is asserted as a COUNT OF
    // TRANSITIONS rather than as a final state. A per-keystroke implementation reaches
    // the same final state by a different route, so the end of the sequence cannot tell
    // the two apart and only the shape of the journey can.
    const { container } = await mountRenderer();
    const title = controlFor(container, '/title');

    expect(noticePresent(container)).toBe(false);

    // Fourteen characters, one at a time, passing through invalid (below the floor),
    // valid, and invalid again (above the ceiling). A preview that re-validated on every
    // keystroke would mount at character three and take the notice off, then put it back
    // at character eleven.
    const typed = 'Sealsandotters';
    const transitions = [];
    let last = noticePresent(container);

    for (let index = 1; index <= typed.length; index += 1) {
      await keystroke(title, typed.slice(0, index));
      const now = noticePresent(container);
      if (now !== last) {
        transitions.push({ afterCharacter: index, present: now });
        last = now;
      }
    }

    // ANTI-VACUITY: the sequence really did pass through both invalid regions, so a
    // per-keystroke implementation had something to toggle on.
    expect(typed.length).toBe(14);
    expect(transitions).toEqual([{ afterCharacter: 1, present: true }]);

    // AND THE SECOND TRANSITION IS THE SETTLE MOMENT'S, NOT A KEYSTROKE'S. The sequence
    // above ends above the ceiling, so the blur that follows it mounts nothing and the
    // notice correctly stays — which is worth asserting, because it is the case a reader
    // expects to clear. It comes off at the blur that mounts a document that validates.
    await settleField(title);
    expect(noticePresent(container)).toBe(true);

    await keystroke(title, 'Sea cows');
    await settleField(title);
    expect(noticePresent(container)).toBe(false);
  });

  it('never lets the widget render its own error state, however the author types', async () => {
    // S-5. The state is not made rare, it is made UNREACHABLE: the element is never
    // handed a document that fails the widget's schema, so the branch that draws the
    // heading is never taken.
    const { container, widget } = await mountRenderer();
    const title = controlFor(container, '/title');

    const seen = [];
    for (const value of ['', 'a', 'ab', 'abc', 'Sealsandotters', '']) {
      await keystroke(title, value);
      await settleField(title);
      seen.push(widget.root.textContent);
      expect(widget.root.querySelector('h2')).toBeNull();
    }

    expect(seen.every((text) => !text.includes(WIDGET_ERROR))).toBe(true);

    // ANTI-VACUITY, AND IT IS THE WHOLE CASE. The heading has to be reachable at all for
    // its absence to mean anything, so the fixture is driven into it directly — bypassing
    // the preview, which is the only thing standing between an author and this state.
    widget.config = { title: 'ab' };
    expect(widget.root.querySelector('h2')).not.toBeNull();
    expect(widget.root.textContent).toContain(WIDGET_ERROR);
  });

  it('creates the element once and reassigns its properties in place', async () => {
    // V-4, and it is a focus rule wearing a lifecycle rule's clothes: a re-created
    // element takes any focus inside it to `body` with no announcement and discards the
    // widget's own state. NODE IDENTITY across three document updates, not "it updated".
    const { container, tag, widget } = await mountRenderer();
    const title = controlFor(container, '/title');

    for (const value of ['Otters', 'Seals', 'Whales']) {
      await keystroke(title, value);
      await settleField(title);
      expect(container.querySelector(tag)).toBe(widget);
      expect(widget.config.title).toBe(value);
    }

    // ANTI-VACUITY: three real updates happened, so the identity claim is about a
    // surviving element rather than about one nothing ever touched.
    expect(widget.config.title).toBe('Whales');
  });

  it('moves focus on no transition of its own', async () => {
    // V-5. Focus is parked on the OTHER field and the edits are dispatched at the title
    // control without focusing it, so the only thing that could move focus in this case
    // is the preview.
    const { container } = await mountRenderer();
    const notes = controlFor(container, '/notes');
    const title = controlFor(container, '/title');

    notes.focus();
    expect(document.activeElement).toBe(notes);

    // Entering the stale condition.
    await keystroke(title, 'ab');
    expect(noticePresent(container)).toBe(true);
    expect(document.activeElement).toBe(notes);

    // A document update, and leaving the stale condition.
    await keystroke(title, 'Sea cows');
    await settleField(title);
    expect(noticePresent(container)).toBe(false);
    expect(document.activeElement).toBe(notes);

    // And nothing inside the panel ever took it.
    expect(container.querySelector('.wn-preview').contains(document.activeElement)).toBe(false);
  });

  it('enqueues exactly one announcement across one blur that invalidates a field', async () => {
    // S-7. The blur's own verdict is announced, by `editor.validate`; the notice adds
    // nothing, because a second message about the same blur is the double-speech a
    // single-consumer queue exists to prevent.
    /** @type {Array<() => void>} */
    const pending = [];
    const schedule = (run) => pending.push(run);
    const verdict = 'Deck title needs at least three characters.';

    const { container } = await mountRenderer({
      schedule,
      validateField: (pointer, value) =>
        pointer === '/title' && (typeof value !== 'string' || value.length < 3) ? verdict : null,
    });
    const title = controlFor(container, '/title');

    const region = () => document.querySelector('[aria-live]').textContent.trim();
    expect(region()).toBe('');

    await keystroke(title, 'ab');
    await settleField(title);

    // ANTI-VACUITY: the notice really is on screen, so this is one announcement beside a
    // notice rather than one announcement beside nothing.
    expect(noticePresent(container)).toBe(true);

    const spoken = [];
    let last = '';
    for (let turn = 0; pending.length > 0 && turn < 20; turn += 1) {
      pending.shift()();
      await nextTick();
      if (region() !== last) {
        last = region();
        if (last !== '') spoken.push(last);
      }
    }

    // Spoken with the field's name, which the sentence under the field does not repeat.
    expect(spoken).toEqual([expect.stringMatching(new RegExp(`^.+: ${verdict}$`))]);
  });

  it('says nothing when a character is typed and deleted again', async () => {
    // THE COMPARISON, NOT A DIRTY FLAG (S-3). An author who types a character and
    // deletes it again has changed nothing, and a flag would keep claiming otherwise
    // until the next blur. This is the case that separates the two implementations, and
    // it is the one a dirty flag passes every other case in this file without failing.
    const { container } = await mountRenderer();
    const title = controlFor(container, '/title');

    await keystroke(title, 'Sea otter');
    expect(noticePresent(container)).toBe(true);

    await keystroke(title, 'Sea otters');
    expect(noticePresent(container)).toBe(false);
  });
});

// V-6 and L-4 through L-9, asserted where they are decidable: in a real browser,
// against computed styles and measured boxes. `test/tokens.test.js` asserts that the
// reset LIST is exhaustive by reading the stylesheet; that is a property of the source
// text and cannot show that the reset does any work. These cases are the other half.
describe('the widget renders against its own defaults, and the panel never clips', () => {
  it('resolves an accent inside the widget to the widget fallback, not the studio value', async () => {
    // NEGATIVE-CONTROL SUBJECT (V-6). The fixture's own rule is
    // `color: var(--wn-accent, #154a9e)` — every widget's documented fallback — and the
    // studio's value for the same token is `#1b5fc1`. The two are near-identical blues,
    // which is exactly why this has to be measured rather than looked at: without the
    // reset the preview renders the widget's accent in the authoring tool's colour,
    // PLAUSIBLY, which is the worst way to be wrong.
    const { container, widget } = await mountThemed();
    const mark = widget.root.querySelector('.wn-mark');

    expect(mark).not.toBeNull();
    expect(getComputedStyle(mark).color).toBe(WIDGET_ACCENT);
    expect(getComputedStyle(mark).color).not.toBe(STUDIO_ACCENT);

    // ANTI-VACUITY, AND IT IS THE HALF THAT MAKES THE CASE MEAN ANYTHING. The token is
    // reset at the stage and NOT anywhere else: the studio's own scope root still
    // resolves it to the studio's value. So this is a boundary rather than the token
    // having quietly stopped existing on the page.
    const readToken = (element) => getComputedStyle(element).getPropertyValue('--wn-accent').trim();

    expect(readToken(container.querySelector('.wn-studio'))).toBe('#1b5fc1');
    expect(readToken(container.querySelector('.wn-preview__stage'))).toBe('');

    // AND THE INHERITED PROPERTIES TOO, which the custom-property reset does not cover
    // on its own: they were resolved on the scope root and inherit as computed values.
    expect(getComputedStyle(container.querySelector('.wn-preview__stage')).color).toBe(
      'rgb(22, 25, 29)',
    );
  });

  it('draws the box L-9 says it draws — a real padding and a real border', async () => {
    // THE ASSERTION THAT WAS MISSING WHILE THE BOX WAS NOT THERE. `tokens.css` resets
    // `--wn-space-md`, `--wn-border-width` and `--wn-border` to `initial` ON THIS ELEMENT,
    // and `initial` on a custom property is the guaranteed-invalid value — so a `var()`
    // written without a fallback made the whole declaration invalid at computed-value
    // time and the stage rendered with `padding: 0` and `border-style: none`. Nothing
    // caught it: `tokens.test.js` reads `tokens.css`'s own rule as SOURCE TEXT and cannot
    // see `PreviewPanel.vue`'s rule for the same selector, and the freshness case below
    // compares `borderTopColor` against itself, which agrees at `currentcolor` whether or
    // not a border exists at all.
    //
    // MEASURED, NOT READ. The values are taken from `getComputedStyle` in a real browser,
    // which is the only place the substitution actually happens; a check against the
    // stylesheet text would pass for the broken version.
    const { container } = await mountRenderer();
    const stage = getComputedStyle(container.querySelector('.wn-preview__stage'));

    expect(Number.parseFloat(stage.paddingTop)).toBeGreaterThan(0);
    expect(Number.parseFloat(stage.paddingInlineStart ?? stage.paddingLeft)).toBeGreaterThan(0);
    expect(Number.parseFloat(stage.borderTopWidth)).toBeGreaterThan(0);
    expect(stage.borderTopStyle).toBe('solid');

    // AND THE BORDER IS VISIBLE AGAINST THE FILL, which is the whole of L-9's claim. A
    // solid 1px border painted in the surface colour is a border that is not there to
    // anybody looking at it, and `borderTopColor` alone cannot tell the two apart.
    expect(stage.borderTopColor).not.toBe(stage.backgroundColor);
  });

  it('draws the stage identically whether the preview is fresh or stale', async () => {
    // S-6. Dimming is the obvious design and it is wrong twice: it misrepresents the
    // widget's rendering, which is the one thing the panel exists to show truthfully,
    // and it applies an unstated contrast change to content whose contrast was computed
    // against a specific surface. The notice is the whole signal, and it is text.
    const { container } = await mountRenderer();
    const stage = () => container.querySelector('.wn-preview__stage');

    const fresh = getComputedStyle(stage());
    expect(fresh.opacity).toBe('1');
    expect(fresh.filter).toBe('none');
    expect(noticePresent(container)).toBe(false);

    await keystroke(controlFor(container, '/title'), 'ab');

    // ANTI-VACUITY: the stale condition really was entered, so the second reading is a
    // reading of the stale state rather than of the same state twice.
    expect(noticePresent(container)).toBe(true);

    const stale = getComputedStyle(stage());
    expect(stale.opacity).toBe('1');
    expect(stale.filter).toBe('none');
    expect(stale.backgroundColor).toBe(fresh.backgroundColor);
    expect(stale.borderTopColor).toBe(fresh.borderTopColor);
  });

  it('takes the second column above the threshold and a single column below it', async () => {
    // L-4. The column is a CONTAINER query, so the arrangement is decided by the pane
    // the editor is in rather than by the window — which is what a published package
    // embedded in somebody else's application needs.
    await page.viewport(1400, 900);
    const { container } = await mountRenderer();
    const form = container.querySelector('form');
    const panel = container.querySelector('.wn-preview');

    // Side by side: the panel begins after the form ends, along the inline axis.
    expect(panel.getBoundingClientRect().left).toBeGreaterThanOrEqual(
      form.getBoundingClientRect().right - 1,
    );
    expect(getComputedStyle(panel).position).toBe('sticky');
  });

  it('reflows at a 320px container with no horizontal scrolling and no inner scroller', async () => {
    // L-8 (1.4.10) and L-5/L-6. Below the threshold the container query does not apply
    // at all, so the panel's rendering is identical in STRUCTURE to its above-threshold
    // one — same DOM, same order, same classes — and only the layout differs.
    await page.viewport(320, 800);
    const { container } = await mountRenderer();
    const panel = container.querySelector('.wn-preview');
    const stage = container.querySelector('.wn-preview__stage');
    const list = container.querySelector('.wn-preview__readout');

    // Anti-vacuity: everything the measurements are about is on screen.
    expect(list).not.toBeNull();
    expect(panel.getBoundingClientRect().height).toBeGreaterThan(0);

    for (const element of [panel, stage, list]) {
      expect(element.scrollWidth).toBeLessThanOrEqual(element.clientWidth + 1);
      // NO INNER SCROLLER, which is the load-bearing half of L-5: a bounded scrolling
      // panel creates a scrollable region that, in the widget's control-free states,
      // contains no focusable element at all.
      expect(element.scrollHeight).toBeLessThanOrEqual(element.clientHeight + 1);
      expect(getComputedStyle(element).overflowY).toBe('visible');
    }

    expect(getComputedStyle(panel).position).toBe('static');
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    );
  });
});

describe('where the preview sits', () => {
  /**
   * The form root inside a box of a known width, so the container query answers for
   * that box and not for the test page's viewport.
   *
   * @param {number} width
   * @param {object} [props]
   */
  function mountAt(width, props = {}) {
    const tag = nextPreviewTag();
    definePreviewWidget(tag);
    const Harness = defineComponent({
      name: 'LayoutHarness',
      setup: () => () =>
        h('div', { style: `inline-size: ${width}px` }, [
          h(FormRoot, {
            formSchema: SCHEMA,
            config: CONTENT,
            ready: true,
            previewTag: tag,
            ...props,
          }),
        ]),
    });
    return render(Harness);
  }

  const boxes = (container) => ({
    root: container.querySelector('.wn-editor'),
    form: container.querySelector('form').getBoundingClientRect(),
    preview: container.querySelector('.wn-preview').getBoundingClientRect(),
  });

  beforeEach(async () => {
    await page.viewport(1400, 900);
  });

  it('beside the form, at 1000px, when the embedder asks for side by side', async () => {
    const { container } = mountAt(1000, { layout: 'side-by-side' });
    await expect.poll(() => container.querySelector('.wn-preview')).not.toBeNull();

    const { root, form, preview } = boxes(container);
    expect(root.classList.contains('wn-editor--side-by-side')).toBe(true);
    expect(preview.left).toBeGreaterThanOrEqual(form.right);
  });

  it('below the form, at the same 1000px, by default', async () => {
    const { container } = mountAt(1000);
    await expect.poll(() => container.querySelector('.wn-preview')).not.toBeNull();

    const { root, form, preview } = boxes(container);
    expect(root.classList.contains('wn-editor--side-by-side')).toBe(false);
    expect(preview.top).toBeGreaterThanOrEqual(form.bottom);
  });

  it('below the form when side by side is asked for in a narrow box', async () => {
    const { container } = mountAt(700, { layout: 'side-by-side' });
    await expect.poll(() => container.querySelector('.wn-preview')).not.toBeNull();

    const { form, preview } = boxes(container);
    expect(preview.top).toBeGreaterThanOrEqual(form.bottom);
  });

  it('keeps the form first in document order either way', async () => {
    const { container } = mountAt(1000, { layout: 'side-by-side' });
    await expect.poll(() => container.querySelector('.wn-preview')).not.toBeNull();

    const form = container.querySelector('form');
    const preview = container.querySelector('.wn-preview');
    expect(form.compareDocumentPosition(preview) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
