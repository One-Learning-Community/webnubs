// The learner's environment, read once by the host that mounts the widget.
//
// ── THIS MODULE IS INTERNAL TO THIS PACKAGE AND TO THIS HOST, AND THAT IS THE DESIGN ──
//
// It must never be imported from `packages/conformance` or from `packages/studio-editor`,
// and `pnpm gate:boundary-depcruise` is what keeps that true rather than this paragraph.
// The seven lines below are COPIED from the default host that ships with the widget
// substrate package, with their reasoning carried across, rather than imported from it.
// That package is named nowhere in this file, and not by accident. `packages/viewer` depends
// on `@webnubs/protocol-types` and on nothing else, and adding a dependency so that three
// hosts could share one media query is precisely the coupling the package boundary exists
// to prevent: it would make the conformance suite's independence from the reference
// implementation a matter of nobody having reached across yet.
//
// The duplication is deliberate and it is small. Three hosts agreeing on a media feature
// is not a shared abstraction waiting to be extracted — it is three hosts each satisfying
// the same requirement in the environment each of them actually has.

/**
 * The reduced-motion user preference media feature (A11Y-011).
 *
 * Written as a query string in the host rather than as a rule in a stylesheet, and the
 * difference is the whole of why this is legitimate: a media query inside a WIDGET's
 * stylesheet is a conformance violation under A11Y-012, and the same query performed by
 * a host is that requirement's other half being satisfied.
 */
export const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

/**
 * The raised-contrast user preference media feature (A11Y-011).
 *
 * `contrast` is a string over the media feature's own four states — no-preference, more,
 * less and custom — so the property means what the platform means and a host has nothing
 * to translate.
 *
 * THIS HOST DETECTS ONE OF THE FOUR AND REPORTS THE REST AS NOT PREFERRED, WHICH IS A
 * STATED SUBSET RATHER THAN A SILENT ONE. A11Y-011's rationale permits a host to report
 * only the states it can detect, and this query is the one state a page can answer
 * cheaply and unambiguously. Detecting less or custom later is this constant and its
 * branch growing, not a change to the specification.
 */
export const RAISED_CONTRAST = '(prefers-contrast: more)';

/** The value every unobservable and every unrecognised contrast state reports. */
const NO_PREFERENCE = 'no-preference';

/** The value the raised-contrast query reports when it matches. */
const RAISED = 'more';

/**
 * Ask an environment about a media feature, and answer `false` where there is nothing to
 * ask.
 *
 * THE VIEW IS THE ELEMENT'S OWN AND IS NEVER THE GLOBAL. This is the same discipline the
 * rest of this package applies to `ownerDocument`, and it is the answer that is CORRECT
 * rather than merely disciplined: inside a frame — which is how an LMS embeds this viewer
 * — the element's own `defaultView` is the FRAME's window, the environment the element
 * was actually rendered into, and a global read would answer for whichever document this
 * module's realm happened to belong to. The studio's authoring bindings read the global
 * for a different requirement family; that shape is the one this function is written
 * against, not the one it copies.
 *
 * AN UNOBSERVABLE PREFERENCE IS REPORTED AS NOT PREFERRED, AND THIS IS THE DEFINED BRANCH
 * RATHER THAN A FALLBACK NOBODY THOUGHT ABOUT. A document with no browsing context has a
 * `null` `defaultView` — a parser result, a `createHTMLDocument`, an element built before
 * it was displayed — and under Node there is no `matchMedia` at all. Throwing there would
 * make a viewer fail to mount a widget because it could not determine a preference, which
 * is a worse outcome than the one this function returns. Reporting the not-preferred
 * value is the honest answer for a further reason: a widget cannot act on an absence. It
 * has one motion path and one reduced-motion path, and telling it "unknown" only moves
 * the same guess one layer along.
 *
 * @param {{matchMedia?: (query: string) => {matches: boolean}}|null|undefined} view The
 *   element's own `defaultView`, or nothing.
 * @param {string} query
 * @returns {boolean}
 */
export function prefers(view, query) {
  if (typeof view?.matchMedia !== 'function') return false;
  return view.matchMedia(query).matches === true;
}

/**
 * The content language the document states, or the empty string.
 *
 * NEVER A GUESS, AND DELIBERATELY NOT `en`. The document's `lang` is the only statement
 * about content language available to any host today, and where the page makes none the
 * honest report is that it made none. A host that substituted a default would be making a
 * translation claim on the page author's behalf, and the failure mode is content that
 * looks FINISHED and is not.
 *
 * ── A LIMITATION EVERY HOST SHARES, RECORDED HERE SO IT IS NOT READ AS THIS HOST'S ──
 *
 * The content envelope carries no content-language field — no ENVELOPE requirement names
 * one — so the document's own statement is the whole of what is available, even though
 * the envelope is the thing that actually knows what language the content was authored
 * in. The default host and the conformance suite's minimal host are in the same position
 * for the same reason. A reader who finds this and concludes the viewer chose badly has
 * mistaken a gap in the protocol for a gap in this file; closing it is an envelope change
 * and a specification minor, not a change here.
 *
 * @param {{documentElement?: {getAttribute?: (name: string) => string|null}}|null|undefined} ownerDocument
 * @returns {string}
 */
function documentLanguage(ownerDocument) {
  const stated = ownerDocument?.documentElement?.getAttribute?.('lang');
  return typeof stated === 'string' ? stated : '';
}

/**
 * The three values LIFECYCLE-023 obliges a host to deliver, read from one environment.
 *
 * BOTH PREFERENCES ARE ANSWERED IN EVERY BRANCH, INCLUDING THE NOT-PREFERRED ONE AND THE
 * ONE WHERE THERE IS NOTHING TO ASK. A property left undefined is a property the widget's
 * own default answers, silently and in either direction: a widget initialising
 * `reducedMotion` to `false` runs every animation at a learner who asked their operating
 * system for none, and a widget initialising it to `true` withholds motion from a learner
 * who never asked. Neither is the widget's call to make and neither produces an error
 * anywhere. Reporting only the preferred state would look like a working implementation
 * and would leave exactly half of that decision where it does not belong.
 *
 * Frozen because these values are handed to a mount path that has no business editing
 * them, and because the change listener replaces the whole object on a media change rather than
 * mutating it in place.
 *
 * @param {{matchMedia?: (query: string) => {matches: boolean}}|null|undefined} view
 * @param {{documentElement?: {getAttribute?: (name: string) => string|null}}|null|undefined} ownerDocument
 * @returns {Readonly<{contentLanguage: string, reducedMotion: boolean, contrast: string}>}
 */
export function readPreferences(view, ownerDocument) {
  return Object.freeze({
    contentLanguage: documentLanguage(ownerDocument),
    reducedMotion: prefers(view, REDUCED_MOTION),
    contrast: prefers(view, RAISED_CONTRAST) ? RAISED : NO_PREFERENCE,
  });
}

/**
 * Assign the three flat properties onto a widget element.
 *
 * Flat properties rather than a nested object, because that is the shape A11Y-010 and
 * A11Y-011 name and the shape a vanilla implementer declares in `static properties`
 * without knowing anything about this host.
 *
 * All three are assigned unconditionally. A conditional assignment would reintroduce the
 * undefined property this whole module exists to close, and the fixture that proves
 * delivery tests for PRESENCE as well as value for that reason: `false` and absent look
 * alike to a widget that initialises its own field to `false`, and they are not the same
 * fact — one is the environment's answer and the other is nobody's.
 *
 * @param {Element & {contentLanguage?: string, reducedMotion?: boolean, contrast?: string}} element
 * @param {{contentLanguage: string, reducedMotion: boolean, contrast: string}} values
 * @returns {void}
 */
export function applyPreferences(element, values) {
  if (element === null || typeof element !== 'object') return;

  /** @type {any} */ (element).contentLanguage = values.contentLanguage;
  /** @type {any} */ (element).reducedMotion = values.reducedMotion;
  /** @type {any} */ (element).contrast = values.contrast;
}

/**
 * The default provider: read the environment the element itself belongs to, at push time.
 *
 * `defaultView` off the element's OWN document rather than off the viewer's, because an
 * element created into a document with no browsing context has no view to ask and must
 * land on the defined not-preferred branch rather than inherit an answer from a window it
 * was never in.
 *
 * @param {Element} element
 * @returns {Readonly<{contentLanguage: string, reducedMotion: boolean, contrast: string}>}
 */
export function preferencesForElement(element) {
  const ownerDocument = element?.ownerDocument;
  return readPreferences(ownerDocument?.defaultView, ownerDocument);
}

/**
 * Subscribe to both preference media features, and answer with the release.
 *
 * ── `addEventListener`, NEVER AN `onchange` ASSIGNMENT, AND THE REASON IS NOT STYLE ──
 *
 * A `MediaQueryList` carries exactly ONE `onchange` slot. A second consumer on the same
 * page — a second viewer, an authoring preview, an embedder's own listener — assigns over
 * whatever was there and the first consumer is never told: nothing throws and nothing is
 * logged, so the symptom is a host that quietly stopped answering media changes for a
 * reason no stack trace names. A listener list has no such ceiling. Nor can the slot be
 * released honestly — writing `null` back into it would clear whatever the OTHER consumer
 * put there, so a host built on the slot has nothing safe to call from its teardown.
 *
 * This is the first `MediaQueryList` subscription in this repository, so the argument is
 * written out here rather than assumed. It will be copied.
 *
 * ── THE RETURN VALUE IS THE RESOURCE, AND IT IS A FUNCTION IN EVERY BRANCH ──
 *
 * Including the branch where there was nothing to observe. A caller that had to test the
 * answer before releasing it would be a caller with two teardown paths, and the second one
 * is reachable only in a document with no browsing context — which is to say it is the one
 * nobody runs. One shape, always callable, is what lets a teardown release this
 * unconditionally.
 *
 * ── ONE LISTENER OVER BOTH LISTS ──
 *
 * Which feature moved does not change what happens next. The caller re-reads the whole
 * environment and re-delivers all three properties, because the three are one statement
 * about one learner rather than three independent facts, and because a host that trusted
 * an event's own account of what changed would act on half a batch the day a browser
 * coalesced two changes into one dispatch.
 *
 * @param {{matchMedia?: (query: string) => object}|null|undefined} view The environment to
 *   observe, or nothing.
 * @param {() => void} onChange Called after either feature changes, with no arguments.
 * @returns {() => void} The release. Calling it more than once is safe.
 */
export function observePreferences(view, onChange) {
  if (typeof view?.matchMedia !== 'function' || typeof onChange !== 'function') {
    return function releaseNothing() {};
  }

  const lists = [view.matchMedia(REDUCED_MOTION), view.matchMedia(RAISED_CONTRAST)].filter(
    (list) => typeof list?.addEventListener === 'function',
  );

  const listener = () => onChange();
  for (const list of lists) list.addEventListener('change', listener);

  return function releasePreferences() {
    for (const list of lists) list.removeEventListener('change', listener);
    // Emptied so a second call has nothing to remove. Teardown is called from a host's
    // `destroy`, which an embedder may reach twice — once itself and once from a page
    // teardown — and a release that is only correct the first time is a release nobody
    // can call defensively.
    lists.length = 0;
  };
}

/** The members an embedder may set, and the type each must have. */
const EMBEDDER_MEMBERS = Object.freeze({
  contentLanguage: 'string',
  reducedMotion: 'boolean',
  contrast: 'string',
});

/**
 * Check the preferences an embedder handed `createViewer`, and keep only its own members.
 *
 * AN EMBEDDER MAY KNOW SOMETHING THE PAGE DOES NOT. A host with its own setting — an in-app
 * "reduce motion" switch, a language picker, a developer's preview toolbar — has an answer the
 * media queries and the document's `lang` cannot give. Each member it supplies replaces the
 * value this module would have read; each member it leaves out is still read. Refused loudly
 * at construction rather than ignored, because a preference that silently fails to apply is
 * the learner's setting quietly not honoured.
 *
 * @param {unknown} value `undefined`, or an object of the three members.
 * @returns {Readonly<{contentLanguage?: string, reducedMotion?: boolean, contrast?: string}>}
 */
export function embedderPreferences(value) {
  if (value === undefined || value === null) return Object.freeze({});
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(
      'A viewer’s `preferences` option is an object of contentLanguage, reducedMotion and contrast.',
    );
  }
  /** @type {Record<string, unknown>} */
  const own = {};
  for (const [name, type] of Object.entries(EMBEDDER_MEMBERS)) {
    if (!Object.hasOwn(value, name)) continue;
    const member = /** @type {Record<string, unknown>} */ (value)[name];
    if (member === undefined) continue;
    if (typeof member !== type) {
      throw new TypeError(`A viewer’s \`preferences.${name}\` must be a ${type}.`);
    }
    own[name] = member;
  }
  return Object.freeze(own);
}

/**
 * Read the environment, then let the embedder's members win.
 *
 * @param {Parameters<typeof readPreferences>[0]} view
 * @param {Parameters<typeof readPreferences>[1]} ownerDocument
 * @param {ReturnType<typeof embedderPreferences>} embedder
 */
export function readPreferencesFor(view, ownerDocument, embedder) {
  return Object.freeze({ ...readPreferences(view, ownerDocument), ...embedder });
}
