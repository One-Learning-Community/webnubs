// The viewer's preference path, in a real engine, starting with the engine itself.
//
// WHY THIS IS A BROWSER TEST, AND BOTH REASONS ARE LOAD-BEARING. FIRST, A MEDIA FEATURE
// HAS NO MEANING OUTSIDE AN ENGINE THAT HAS ONE. `prefers-reduced-motion` and
// `prefers-contrast` are answered by the browser, not by the code that asks; the only
// node test available would assign over `window.matchMedia` and then assert the stub
// answered the way the test wrote it — a test that passes identically against a viewer
// which reads the environment and against one which reads nothing at all.
// `packages/widget-base/vitest.config.ts` records that rejection at length and this file
// inherits it. SECOND, THE MOUNT PATH IS A DOCUMENT OPERATION. What the later cases in
// this file assert is a preference reaching an element the viewer mounted, and mounting
// is `createElement`, `append`, and `connectedCallback` — real DOM, in real order, with
// a real shadow root on the other side. JSDOM approximates shadow DOM and cannot do
// colour contrast at all, and this repository's accessibility claims are gated on
// real-browser behaviour.
//
// THE FEATURE IS VARIED THROUGH THE ENGINE RATHER THAN THROUGH THE CODE. Playwright's
// `emulateMedia` moves Chromium's own answer; it is reached from here through the custom
// command declared in `packages/viewer/vitest.config.ts`, because Playwright lives on the
// Node side of Browser Mode and a test cannot call it directly.
//
// "BEFORE FIRST RENDER" IS ASSERTED AS A MOMENT, NOT AS AN EVENTUAL VALUE. LIFECYCLE-023
// requires the push to land before the widget first renders, and a preference that
// arrives after the first paint is a preference the first paint ignored — which is
// exactly the failure a test that mounted, awaited, and then read the property would
// fail to notice. The recorder below snapshots its three properties from a microtask
// queued during its own `connectedCallback`, which is where `ReactiveElement` schedules
// its first update, so the snapshot is taken at the earliest tick any render could read
// them. Nothing in this file asserts that a push function RAN; every assertion is about
// a value the fixture observed on itself.
//
// THIS FILE HOLDS THREE SUBJECTS. It was opened with the engine case at the bottom, the
// delivery cases were filled in next, and the change cases came last —
// re-delivery in both mount orders, and release. All three subjects live here because
// they are one claim about one path and splitting them would let one of them be deleted
// without the other two noticing.

import { afterEach, describe, expect, it } from 'vitest';
// `vitest/browser` rather than `@vitest/browser/context`: the latter is deprecated in 4.1
// and is removed in the next major. Same object, current specifier.
import { commands } from 'vitest/browser';

import { createMountPoint } from '../../src/chrome/mount.js';
import { createViewer } from '../../src/index.js';

/**
 * The viewer's stack inside a root it was handed: the wrapper in its shadow root, where
 * every box, refusal, banner and widget lives. The live region stays in `root`.
 *
 * @param {Element} root
 * @returns {Element}
 */
function stackOf(root) {
  const wrapper = root.querySelector(':scope > [data-webnubs-viewer]')?.shadowRoot?.querySelector('.wn-stack');
  if (!wrapper) throw new Error('no viewer stack in this root');
  return wrapper;
}

/** `Element.prototype.shadowRoot`'s own getter. */
const shadowRootOf = /** @type {() => ShadowRoot | null} */ (
  Object.getOwnPropertyDescriptor(Element.prototype, 'shadowRoot')?.get
);

/**
 * Every element in a tree, through every open shadow root.
 *
 * @param {Document | ShadowRoot | Element} node
 * @returns {Element[]}
 */
function deepElements(node) {
  const out = [];
  for (const element of node.querySelectorAll('*')) {
    out.push(element);
    // Through the prototype's getter, so a test that records reads on an element's own
    // properties does not see this walk as one.
    const shadowRoot = shadowRootOf.call(element);
    if (shadowRoot) out.push(...deepElements(shadowRoot));
  }
  return out;
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const RAISED_CONTRAST = '(prefers-contrast: more)';

/** The three properties LIFECYCLE-023 obliges a host to deliver, and no fourth. */
const PUSHED = ['contentLanguage', 'reducedMotion', 'contrast'];

/**
 * The engine's `matchMedia`, captured before any case can replace it.
 *
 * One case below wraps `window.matchMedia` to count the subscriptions the VIEWER opens.
 * This file's own reads and its own probe listeners must not be counted as the viewer's,
 * and a test whose measurement included its own instrument would report a number nobody
 * could interpret. Holding the engine's function from module load is what keeps the two
 * apart.
 */
const engineMatchMedia = window.matchMedia.bind(window);

/** The engine's own answer to both features, read through the platform and nothing else. */
function readEngine() {
  return {
    reducedMotion: engineMatchMedia(REDUCED_MOTION).matches,
    contrast: engineMatchMedia(RAISED_CONTRAST).matches,
  };
}

/** Distinct per fixture, so no case can register a tag name another case took. */
let fixtureCounter = 0;

/** Everything appended to the document, so a case cannot leak an element into the next. */
const mounted = [];

/** Viewers this file built, destroyed after each case. */
const built = [];

/** Platform state a case replaced, put back after it, whatever the case did. */
const restores = [];

afterEach(async () => {
  while (built.length > 0) built.pop().destroy();
  while (mounted.length > 0) mounted.pop().remove();
  while (restores.length > 0) restores.pop()();

  // Emulation is per page and outlives a test, so a case that left the engine reporting a
  // preference would hand the next case an environment it did not ask for — and the next
  // case would pass or fail according to its position in the file.
  await commands.emulateMedia({ reducedMotion: 'no-preference', contrast: 'no-preference' });
});

/**
 * The three properties, read off an element.
 *
 * `in` AS WELL AS THE VALUE, because the failure being closed is a property left
 * UNDEFINED — a property the widget's own default answers. `false` and absent are the
 * same to a widget that initialises its own field to `false`, and they are not the same
 * fact: one is the environment's answer and the other is nobody's.
 *
 * `ownNames` is the element's own enumerable keys at the instant of the snapshot, which
 * is what turns "no fourth property was pushed" into an assertion rather than a hope.
 *
 * @param {Element} element
 * @returns {object}
 */
function snapshot(element) {
  return {
    contentLanguage: element.contentLanguage,
    reducedMotion: element.reducedMotion,
    contrast: element.contrast,
    pushed: PUSHED.every((name) => name in element),
    ownNames: Object.keys(element),
  };
}

/**
 * The delivered half of a snapshot: the three values and their presence, without the
 * key list.
 *
 * @param {object} taken
 * @returns {object}
 */
function delivered({ contentLanguage, reducedMotion, contrast, pushed }) {
  return { contentLanguage, reducedMotion, contrast, pushed };
}

/** A container the mount point owns, inside the real document. */
function box() {
  const element = document.createElement('div');
  document.body.append(element);
  mounted.push(element);
  return element;
}

/**
 * A widget reference in the content envelope's own shape (ENVELOPE-007, ENVELOPE-014,
 * ENVELOPE-029) rather than in a shape invented for this file.
 */
const widgetRef = (overrides = {}) => ({
  widgetId: `w-${(fixtureCounter += 1)}`,
  module: {
    url: 'https://cdn.example.test/widgets/thing/1.0.0/index.js',
    integrity: `sha256-${'0'.repeat(64)}`,
  },
  config: { stem: 'anything' },
  configVersion: 1,
  ...overrides,
});

/**
 * Define a fresh recorder element.
 *
 * A REAL REGISTRATION AND A PLAIN `HTMLElement`. Reaching for a Lit base class would test
 * the convenience rather than the substrate, and the substrate's whole claim is that a
 * vanilla implementer gets this without inheriting a framework — if the push only reached
 * Lit subclasses, this file would still be green. Registrations are permanent, so every
 * mount gets its own tag.
 *
 * @returns {string}
 */
function defineRecorder() {
  const tagName = `vendor-preference-recorder-${(fixtureCounter += 1)}`;
  customElements.define(
    tagName,
    class extends HTMLElement {
      connectedCallback() {
        // ── TWO OBSERVATIONS, AND THE SYNCHRONOUS ONE IS WHY CONTROL A HAS TEETH ──
        //
        // `packages/widget-base`'s recorder takes one snapshot, from a microtask, and
        // that is sufficient THERE: the default host pushes from inside `connectHost`
        // before its first `await`, so moving the push later moves it across a real
        // suspension and the microtask observes the difference.
        //
        // THE VIEWER'S WINDOW IS NOT THAT WINDOW. `container.append(element)` runs
        // `connectedCallback` SYNCHRONOUSLY and returns, so a push written on the very
        // next line still lands before any microtask drains — and a microtask-only
        // recorder is green against a host that pushed after connection. That is a
        // vacuous test of a requirement whose whole content is a moment, and the
        // executed control for this file is what surfaced it.
        //
        // So the first read is taken here, synchronously, at the top of the callback.
        // It is also the honest one: `LIFECYCLE-023` says before the widget first
        // renders, and a widget is entitled to read these properties synchronously
        // during its own connection — which is exactly the argument `chrome/mount.js`
        // already makes about the state key.
        if (this.atConnection === undefined) this.atConnection = snapshot(this);

        // The second read is the tick `ReactiveElement` schedules its first update in,
        // kept because a Lit widget's first render happens there rather than here.
        // Guarded against a second connection, because a moved element reconnects and
        // the FIRST render is the one under test.
        queueMicrotask(() => {
          if (this.atFirstRender === undefined) this.atFirstRender = snapshot(this);
        });
      }
    },
  );
  return tagName;
}

/**
 * Drive the viewer's real mount path with no network, and hand back the element it
 * mounted.
 *
 * `resolve` is a constructor parameter whose DEFAULT is the real registry; supplying one
 * here replaces the module fetch and nothing else. Everything downstream — `createElement`,
 * the property window, `append`, the upgrade — is the shipped code path.
 *
 * @param {{ref?: object}} [options]
 * @returns {Promise<Element>}
 */
async function mountRecorder({ ref = widgetRef() } = {}) {
  const container = box();
  const tagName = defineRecorder();

  const point = createMountPoint({ container, ref, resolve: async () => tagName });
  expect(await point.mount()).toBe('ready');

  // The snapshot was taken during connection, which has already happened; this only
  // yields the turn in which the recorder's microtask ran.
  await Promise.resolve();

  return container.querySelector(tagName);
}

/**
 * A document with no browsing context, and therefore no `defaultView` to query.
 *
 * THIS IS A REAL PLATFORM STATE RATHER THAN A STUB. `createHTMLDocument` returns a
 * document whose `defaultView` is `null`, which is the same shape a host meets under Node,
 * inside a `DOMParser` result, and in any embedding that hands the viewer a node belonging
 * to a document it did not display. Nothing is monkey-patched to produce it.
 *
 * @param {string} [language]
 * @returns {Document}
 */
function viewlessDocument(language) {
  const doc = document.implementation.createHTMLDocument('');
  if (language !== undefined) doc.documentElement.setAttribute('lang', language);
  return doc;
}

describe('preferences reach a widget the viewer mounted', () => {
  it('delivers all three before the widget connects, in the raised environment', async () => {
    await commands.emulateMedia({ reducedMotion: 'reduce', contrast: 'more' });

    // ── ANTI-VACUITY FIRST. An engine that ignored the command would make every
    // assertion below true of a host that hardcoded the same answers. ──
    expect(readEngine()).toEqual({ reducedMotion: true, contrast: true });

    const element = await mountRecorder();

    // THE ASSERTION IS THE FIXTURE'S OWN SNAPSHOT, taken by the element from itself. Not
    // a spy, not a call count, and not a read performed by this file after the fact.
    //
    // `atConnection` FIRST, BECAUSE IT IS THE ONE THAT CARRIES THE MOMENT. It is read
    // synchronously at the top of `connectedCallback`, so it is true only of a host that
    // assigned before `append`. `atFirstRender` is asserted too, because a Lit widget
    // renders in that tick and the values must survive to it.
    expect(element.atConnection.pushed).toBe(true);
    expect(element.atConnection.reducedMotion).toBe(true);
    expect(element.atConnection.contrast).toBe('more');
    expect(element.atConnection.contentLanguage).toBe(
      document.documentElement.getAttribute('lang') ?? '',
    );

    // The values survive to the tick a Lit widget renders in. Compared field by field
    // rather than whole, because the later snapshot's `ownNames` legitimately includes
    // the earlier snapshot the fixture stored on itself between the two reads.
    expect(delivered(element.atFirstRender)).toEqual(delivered(element.atConnection));
  });

  it('follows the engine in both directions, which one direction alone cannot show', async () => {
    await commands.emulateMedia({ reducedMotion: 'reduce', contrast: 'more' });
    const raised = await mountRecorder();

    await commands.emulateMedia({ reducedMotion: 'no-preference', contrast: 'no-preference' });
    const plain = await mountRecorder();

    // BOTH DIRECTIONS, BECAUSE ONE IS NOT EVIDENCE. A host that answered `true` and
    // `'more'` unconditionally passes the raised case and nothing else; a host that
    // answered the not-preferred values unconditionally passes the plain case and nothing
    // else. Only the pair distinguishes a host that READ from a host that DECIDED.
    expect([raised.atConnection.reducedMotion, plain.atConnection.reducedMotion]).toEqual([
      true,
      false,
    ]);
    expect([raised.atConnection.contrast, plain.atConnection.contrast]).toEqual([
      'more',
      'no-preference',
    ]);

    expect(raised.atConnection.pushed).toBe(true);
    expect(plain.atConnection.pushed).toBe(true);
  });

  it('pushes exactly three properties, and a fourth would be a red test', async () => {
    // A ref carrying none of the envelope-derived properties the mount path also assigns
    // — no `widgetId`, no `config`, no `contentInstanceId` — so the element's own keys at
    // the moment of the snapshot are the push and nothing else.
    const element = await mountRecorder({
      ref: { module: widgetRef().module, configVersion: 1 },
    });

    // The push is host-initiated and stays OUTSIDE every capability grant: CHANNEL-008
    // closes the declarable set at four, and a preference member arriving on an element
    // through some other door would widen the contract by accident. Naming the set here
    // makes that widening a failing test rather than a silent change.
    expect(element.atConnection.ownNames.sort()).toEqual([...PUSHED].sort());
  });

  it('reports the not-preferred values in a document with no view, and does not throw', async () => {
    // The engine is told to prefer BOTH, so an implementation that reached for the global
    // `matchMedia` instead of the element's own view would answer `true` and `'more'` here
    // and fail. That is the point of setting them: the assertion is not only "it did not
    // throw", it is "it did not report a preference it had no way to observe". This case
    // is therefore the control for a global read and needs no separate inversion.
    await commands.emulateMedia({ reducedMotion: 'reduce', contrast: 'more' });
    expect(readEngine()).toEqual({ reducedMotion: true, contrast: true });

    const doc = viewlessDocument('fr');
    const container = doc.createElement('div');
    doc.body.append(container);

    const tagName = `vendor-preference-viewless-${(fixtureCounter += 1)}`;

    // Through the mount point's DEFAULT `preferences` provider — the shipped one, which
    // reads the element's own `ownerDocument.defaultView`. Nothing is injected here but
    // the module resolution.
    const point = createMountPoint({ container, ref: widgetRef(), resolve: async () => tagName });
    expect(await point.mount()).toBe('ready');

    // A document with no browsing context has no custom element registry, so this element
    // never upgrades and never runs a `connectedCallback`. The properties are read off the
    // element directly for that reason, which is the same evidence: a value the host wrote
    // onto the element, not a function this file watched.
    const element = container.querySelector(tagName);
    expect(PUSHED.every((name) => name in element)).toBe(true);
    expect(element.reducedMotion).toBe(false);
    expect(element.contrast).toBe('no-preference');

    // The document still STATES a language without having a window to render in, so the
    // language is delivered while both preferences are not-preferred. The two reads are
    // independent and this is what says so.
    expect(element.contentLanguage).toBe('fr');
  });

  it('boots a whole viewer in a document with no view and delivers the same values', async () => {
    // THE MOUNT-POINT DEFAULT IS ONLY HALF THE CLAIM. `createViewer` supplies its own
    // provider from a reading it holds, so a viewer that took that reading from a global
    // would deliver a preference here that the mount-point case above already rules out
    // one layer down. This is the shipped path; the case above is the unit beneath it.
    await commands.emulateMedia({ reducedMotion: 'reduce', contrast: 'more' });
    expect(readEngine()).toEqual({ reducedMotion: true, contrast: true });

    const doc = viewlessDocument();
    const root = doc.createElement('div');
    doc.body.append(root);

    const tagName = `vendor-preference-viewless-viewer-${(fixtureCounter += 1)}`;

    const viewer = createViewer({
      root,
      origins: { primary: 'https://cdn.example.test/' },
      content: {
        schemaVersion: 1,
        contentInstanceId: `instance-${(fixtureCounter += 1)}`,
        widgets: [
          {
            widgetId: 'w0',
            module: {
              origin: 'primary',
              path: 'widgets/thing/1.0.0/index.js',
              integrity: `sha256-${'0'.repeat(64)}`,
            },
            config: { stem: 'anything' },
            configVersion: 1,
          },
        ],
      },
      probe: async () => true,
      resolveModule: async () => tagName,
    });
    built.push(viewer);

    await viewer.boot();

    const element = stackOf(root).querySelector(tagName);
    expect(element).not.toBeNull();
    expect(PUSHED.every((name) => name in element)).toBe(true);
    expect(element.reducedMotion).toBe(false);
    expect(element.contrast).toBe('no-preference');
    // A11Y-010's ABSENT CASE, and the requirement now names it: a BCP-47 tag where a
    // language has been declared to the host, the empty string where none has, and never
    // a tag the host inferred. `viewlessDocument()` declares no `lang`, so the empty
    // string here is the viewer reporting that the document said nothing — the value the
    // amendment permits rather than the violation it used to be. `en` would pass every
    // other assertion in this file.
    expect(element.contentLanguage).toBe('');
  });
});

/** One turn of the task queue. */
const nextTask = () => new Promise((settle) => setTimeout(settle, 0));

/**
 * Move the engine, and wait for the ENGINE to say it moved.
 *
 * ── A MEASURED FACT ABOUT CHROMIUM, NOT A PRECAUTION ──
 *
 * `page.emulateMedia` updates what a `MediaQueryList` REPORTS immediately: the moment the
 * command resolves, `matches` already carries the new answer. The `change` event is a
 * separate thing on a separate schedule, and it is not delivered within the next task —
 * this was found by a probe listener counting ZERO dispatches at a point where `matches`
 * had already flipped, and it made two cases in this block fail while passing in isolation,
 * which is the worst shape a test can have.
 *
 * So the emulation is followed by an actual wait for an actual `change`, on the test's own
 * probe lists, with a deadline. THE DEADLINE FAILS RATHER THAN CONTINUING. A helper that
 * gave up quietly would convert "the engine never announced the change" into "the host did
 * not re-deliver", which is a real defect being reported as a different real defect, or —
 * worse, in the release case — into an absence that was never given the chance to be
 * present.
 *
 * Use this ONLY for a transition that genuinely changes at least one feature. Emulating a
 * state the engine is already in dispatches nothing, and this would then wait out its
 * deadline and fail.
 *
 * @param {{reducedMotion?: string, contrast?: string}} options
 * @returns {Promise<void>}
 */
async function changeMedia(options) {
  const lists = [engineMatchMedia(REDUCED_MOTION), engineMatchMedia(RAISED_CONTRAST)];

  let announce;
  const heard = new Promise((settle) => {
    announce = settle;
  });
  const onChange = () => announce(true);
  for (const list of lists) list.addEventListener('change', onChange);

  try {
    await commands.emulateMedia(options);
    const gaveUp = new Promise((settle) => setTimeout(() => settle(false), 5000));
    expect(
      await Promise.race([heard, gaveUp]),
      'the engine never announced the media change this case depends on',
    ).toBe(true);
  } finally {
    for (const list of lists) list.removeEventListener('change', onChange);
  }

  // The host's listener is on the same dispatch as the probe above and may run after it.
  // One turn puts this file behind both.
  await nextTask();
}

/**
 * Define a fresh recorder that ALSO discovers its host.
 *
 * THE HANDSHAKE IS NOT DECORATION HERE, IT IS THE PRECONDITION. The re-push walks the
 * viewer's context table, and an element enters that table at exactly one moment: when it
 * dispatches the discovery event and the host answers. A recorder that only recorded would
 * be mounted, connected, visible on the page and absent from the register — so every case
 * below would be green against a viewer that re-pushed to nothing at all. `discovered` is
 * asserted for that reason rather than as a courtesy.
 *
 * `latest` is a GETTER rather than a stored snapshot: it reads the element's own three
 * properties at the instant it is asked, which is the same evidence `atConnection` is,
 * taken later. Nothing here counts calls or watches functions.
 *
 * @returns {string}
 */
function defineChangeRecorder() {
  const tagName = `vendor-preference-change-recorder-${(fixtureCounter += 1)}`;
  customElements.define(
    tagName,
    class extends HTMLElement {
      get latest() {
        return snapshot(this);
      }

      connectedCallback() {
        const detail = { version: null, connect: null };
        this.dispatchEvent(
          new CustomEvent('webnubs:host', { detail, bubbles: true, composed: true }),
        );
        this.discovered = typeof detail.connect === 'function';

        // The same two observations the earlier change's recorder takes, for the same reason:
        // `append` runs this callback synchronously, so only the synchronous read carries
        // the moment. Both are guarded, so a reconnection cannot rewrite them — which is
        // what lets a case assert that a re-push did NOT move `atFirstRender`.
        if (this.atConnection === undefined) this.atConnection = snapshot(this);
        queueMicrotask(() => {
          if (this.atFirstRender === undefined) this.atFirstRender = snapshot(this);
        });
      }
    },
  );
  return tagName;
}

/**
 * A whole viewer over one recorder widget, CONSTRUCTED BUT NOT BOOTED.
 *
 * Construction and boot are separated because the separation is one of the two cases: a
 * viewer takes its reading and opens its subscription when it is constructed, and mounts
 * when it is booted, so the window between them is exactly "a media feature changed before
 * this element existed".
 *
 * @returns {{viewer: object, root: Element, tagName: string}}
 */
function recorderViewer() {
  const root = box();
  const tagName = defineChangeRecorder();

  const viewer = createViewer({
    root,
    origins: { primary: 'https://cdn.example.test/' },
    content: {
      schemaVersion: 1,
      contentInstanceId: `instance-${(fixtureCounter += 1)}`,
      widgets: [
        {
          widgetId: 'w0',
          module: {
            origin: 'primary',
            path: 'widgets/thing/1.0.0/index.js',
            integrity: `sha256-${'0'.repeat(64)}`,
          },
          config: { stem: 'anything' },
          configVersion: 1,
        },
      ],
    },
    probe: async () => true,
    resolveModule: async () => tagName,
  });

  built.push(viewer);
  return { viewer, root, tagName };
}

/**
 * Count the `change` subscriptions this page's media query lists are actually carrying.
 *
 * ── WHY THIS EXISTS, MEASURED RATHER THAN ARGUED ──
 *
 * The release case below asserts an ABSENCE: no further property write after `destroy()`.
 * That absence is real and it is worth asserting, and on its own it CANNOT FAIL — which
 * was found by running the control rather than by reasoning about it. `destroy()` also
 * empties the context table, and the context table is the register the re-push walks, so a
 * viewer that kept a live subscription would wake up, re-read the environment, and find
 * nothing to write to. The element's properties stand still either way.
 *
 * So the release is observed where it is observable: at the platform. This wrapper is a
 * PASS-THROUGH and not a fake — it calls the real `matchMedia`, hands back the real
 * `MediaQueryList`, and the viewer subscribes to real change events from the real engine.
 * It counts, and counting is the whole of what it adds. This is evidence about a
 * SUBSCRIPTION, which has no other observable; every claim in this file about a preference
 * being DELIVERED is still a value read off an element.
 *
 * @returns {() => number}
 */
function countLiveSubscriptions() {
  const descriptor = Object.getOwnPropertyDescriptor(window, 'matchMedia');
  const real = window.matchMedia.bind(window);
  let live = 0;

  restores.push(() => {
    if (descriptor === undefined) delete window.matchMedia;
    else Object.defineProperty(window, 'matchMedia', descriptor);
  });

  window.matchMedia = (query) => {
    const list = real(query);
    const add = list.addEventListener.bind(list);
    const remove = list.removeEventListener.bind(list);

    list.addEventListener = (type, listener, options) => {
      if (type === 'change') live += 1;
      return add(type, listener, options);
    };
    list.removeEventListener = (type, listener, options) => {
      if (type === 'change') live -= 1;
      return remove(type, listener, options);
    };

    return list;
  };

  return () => live;
}

describe('a media change reaches an element the viewer already mounted', () => {
  it('re-delivers to an element mounted before the change, without rewriting first render', async () => {
    await commands.emulateMedia({ reducedMotion: 'no-preference', contrast: 'no-preference' });
    expect(readEngine()).toEqual({ reducedMotion: false, contrast: false });

    const { viewer, root, tagName } = recorderViewer();
    await viewer.boot();

    const element = stackOf(root).querySelector(tagName);
    expect(element).not.toBeNull();
    expect(element.discovered).toBe(true);

    const atBoot = delivered(element.atConnection);
    expect(atBoot).toEqual({
      contentLanguage: document.documentElement.getAttribute('lang') ?? '',
      reducedMotion: false,
      contrast: 'no-preference',
      pushed: true,
    });

    await changeMedia({ reducedMotion: 'reduce', contrast: 'more' });

    // ANTI-VACUITY. Without this, a case where the command silently did nothing would
    // assert that unchanged values are unchanged and report it as re-delivery.
    expect(readEngine()).toEqual({ reducedMotion: true, contrast: true });

    // THE EVIDENCE IS THE ELEMENT'S OWN PROPERTIES, READ AGAIN. Not a push count, and not
    // a function this file watched: `latest` is the recorder reading itself.
    expect(delivered(element.latest)).toEqual({
      ...atBoot,
      reducedMotion: true,
      contrast: 'more',
    });

    // AND THE FIRST-RENDER OBSERVATION IS A HISTORICAL FACT. A re-push must deliver to the
    // element without editing what the element saw when it first rendered — an implementation
    // that rewrote the earlier snapshot would destroy the evidence the earlier change's cases rest on,
    // and it would do it silently.
    expect(delivered(element.atFirstRender)).toEqual(atBoot);
  });

  it('mounts an element after a change with the current values, not the boot-time ones', async () => {
    await commands.emulateMedia({ reducedMotion: 'no-preference', contrast: 'no-preference' });
    expect(readEngine()).toEqual({ reducedMotion: false, contrast: false });

    // CONSTRUCTED, NOT BOOTED. The viewer has taken its reading and opened its
    // subscription; no element exists yet.
    const { viewer, root, tagName } = recorderViewer();

    await changeMedia({ reducedMotion: 'reduce', contrast: 'more' });
    expect(readEngine()).toEqual({ reducedMotion: true, contrast: true });

    await viewer.boot();

    // THIS IS THE CASE THE OTHER MOUNT ORDER CANNOT MAKE. A host whose change listener
    // pushed straight at the elements it already had, instead of writing the variable the
    // mount path reads, is green above and red here: this element was never in the register
    // when the change arrived, so the only thing that can carry the new values to it is the
    // held reading being current.
    const element = stackOf(root).querySelector(tagName);
    expect(element).not.toBeNull();
    expect(element.atConnection.pushed).toBe(true);
    expect(element.atConnection.reducedMotion).toBe(true);
    expect(element.atConnection.contrast).toBe('more');
  });

  it('writes nothing more, and holds no subscription, once the viewer is destroyed', async () => {
    await commands.emulateMedia({ reducedMotion: 'no-preference', contrast: 'no-preference' });

    // Installed before the viewer is constructed, so the lists it subscribes to are the
    // counted ones.
    const liveSubscriptions = countLiveSubscriptions();

    const { viewer, root, tagName } = recorderViewer();
    await viewer.boot();

    const element = stackOf(root).querySelector(tagName);
    expect(element.discovered).toBe(true);
    expect(liveSubscriptions()).toBeGreaterThan(0);

    // THE SUBSCRIPTION IS SHOWN TO BE LIVE FIRST. An absence asserted against a viewer that
    // never listened is an absence about nothing.
    await changeMedia({ reducedMotion: 'reduce', contrast: 'more' });
    expect(delivered(element.latest).reducedMotion).toBe(true);

    await changeMedia({ reducedMotion: 'no-preference', contrast: 'no-preference' });
    const atDestroy = delivered(element.latest);
    expect(atDestroy.reducedMotion).toBe(false);

    viewer.destroy();

    // The release, at the platform. See `countLiveSubscriptions` for why the absence of a
    // property write below cannot carry this on its own.
    expect(liveSubscriptions()).toBe(0);

    await changeMedia({ reducedMotion: 'reduce', contrast: 'more' });
    expect(readEngine()).toEqual({ reducedMotion: true, contrast: true });

    // AND THE ABSENCE ITSELF: the element is still on the page and still referenced, the
    // engine moved, and nothing wrote to it.
    expect(delivered(element.latest)).toEqual(atDestroy);
  });
});

describe('the viewer project can vary a media feature', () => {
  it('the engine answers a varied media feature', async () => {
    // THREE READS PER FEATURE, AND THE ASSERTION IS THAT THE ANSWER MOVED BETWEEN THEM.
    // A case that emulated once and asserted the emulated state would be green on a
    // machine whose real preference already matched, and green against a command that
    // silently did nothing — which is the failure everything downstream of this file
    // depends on not having. Movement in both directions cannot be produced by an
    // absent command.
    const before = readEngine();

    await commands.emulateMedia({ reducedMotion: 'reduce', contrast: 'more' });
    const during = readEngine();

    await commands.emulateMedia({ reducedMotion: 'no-preference', contrast: 'no-preference' });
    const after = readEngine();

    expect([before.reducedMotion, during.reducedMotion, after.reducedMotion]).toEqual([
      false,
      true,
      false,
    ]);
    expect([before.contrast, during.contrast, after.contrast]).toEqual([false, true, false]);
  });
});
