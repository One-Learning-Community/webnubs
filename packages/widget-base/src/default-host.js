// The host a widget gets when no host answered: every call resolves, and one of them
// does something.
//
// STANDALONE-005 requires a widget whose discovery event returns unanswered to use a
// default host implementing every service as a no-op — WITH ONE EXCEPTION, which that
// requirement now names. The language and user preferences service is performed rather
// than stubbed, because LIFECYCLE-023 is a MUST on a host to deliver those before the
// widget first renders and a default host is a host. The two requirements contradicted
// each other until `spec/protocol/04-standalone.md` resolved it, and its rationale under
// STANDALONE-005 records the finding and which way it went. STANDALONE-007 fixes what
// "no-op" means for the remaining five with more precision than the word carries on its
// own — resolve successfully, do not perform the effect, do not throw. This file is
// those two requirements and nothing else.
//
// READ THE SECOND OF THOSE TWICE, BECAUSE IT IS THE ONE THAT LOOKS WRONG. A host that
// cannot store anything answering `{ok: true}` to a write reads like a lie. It is not:
// CHANNEL-012 makes a capability declaration a ceiling rather than a floor, and
// CHANNEL-016 makes service *failure* the thing a widget handles while service
// *absence* is a combinatorial problem no widget should be made to solve. A deployment
// that cannot persist therefore expresses that as service behaviour — a read that finds
// nothing, a write that stores nothing — and this host is the extreme case of that,
// not an exception to it. LIFECYCLE-019 makes a widget's response to no prior state a
// clean start, so a bare page renders the same widget the same way with no branch in it.
//
// THIS HOST SHIPS IN THE WIDGET BASE PACKAGE AND NOWHERE ELSE. STANDALONE-006 makes
// that normative rather than a packaging preference, and the failure it prevents is
// circular: if the default host lived in a viewer or a host implementation, then
// obtaining a default host would require loading one — and standalone mode would
// require exactly the thing it exists to do without. A widget dropped on a bare HTML
// page with an import map and nothing else has to work, and this file is why it can.
//
// This module imports `./codes.js` and `./grant.js`.

import { PROTOCOL_REVISION } from './codes.js';
import { buildGrant } from './grant.js';

/**
 * The name used in a refusal message when the connect request did not supply one.
 *
 * `ConnectRequest.widgetName` is optional in the published types and is diagnostic
 * text only. A missing name must not read as a defect in the message a developer
 * sees — `undefined called the host service "writeState"` teaches nothing and looks
 * like a second bug on top of the first.
 */
const UNNAMED_WIDGET = 'This widget';

/**
 * The reduced-motion user preference media feature (A11Y-011).
 *
 * Written as a query string in the host rather than as a rule in a stylesheet, and the
 * difference is the whole of why this is legitimate: a media query inside a WIDGET'S
 * stylesheet is a conformance violation under A11Y-012, and the same query performed by
 * a host is that requirement's other half being satisfied.
 */
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

/**
 * The raised-contrast user preference media feature (A11Y-011).
 *
 * `contrast` is a string over `prefers-contrast`'s own four states — `'no-preference'`,
 * `'more'`, `'less'` and `'custom'` — so the property means what the platform means and
 * a host has nothing to translate.
 *
 * THIS HOST DETECTS ONE OF THE FOUR AND REPORTS THE REST AS NOT PREFERRED, WHICH IS A
 * STATED SUBSET RATHER THAN A SILENT ONE. A11Y-011's rationale permits a host to report
 * only the states it can detect, and this query is the one state a bare page can answer
 * cheaply and unambiguously. Detecting `less` or `custom` later is this constant and its
 * branch growing, not a change to the specification — which is the whole reason the
 * vocabulary was taken from the media feature instead of invented here.
 */
const RAISED_CONTRAST = '(prefers-contrast: more)';

/**
 * Ask an environment about a media feature, and answer `false` where there is nothing to
 * ask.
 *
 * THE VIEW IS THE ELEMENT'S OWN AND IS NEVER THE GLOBAL, WHICH IS THE SAME DISCIPLINE
 * `discovery.js` APPLIES TO `ownerDocument`. This package's main entry reaches for no
 * global at all, and `test/no-lit-in-main.test.js` walks its graph to keep that true; a
 * global reached from here would be the first exception, added quietly, for a
 * convenience. It is also the answer that is CORRECT rather than merely disciplined:
 * inside a frame, the element's `defaultView` is the FRAME's window, which is the
 * environment the element was actually rendered into, and a global read would answer for
 * whichever document this module's realm happened to belong to.
 *
 * AN UNOBSERVABLE PREFERENCE IS REPORTED AS NOT PREFERRED, AND THIS IS THE DEFINED
 * BRANCH RATHER THAN A FALLBACK NOBODY THOUGHT ABOUT. A document with no browsing
 * context has a `null` `defaultView` — a `DOMParser` result, a `createHTMLDocument`, an
 * element built before it was displayed — and under Node there is no `matchMedia` at
 * all. Throwing there would make a default host fail to connect because it could not
 * determine a preference, which is a worse outcome than the one this function returns.
 * Reporting the not-preferred value is the honest answer for a further reason: a widget
 * cannot act on an absence. It has one motion path and one reduced-motion path, and
 * telling it "unknown" only moves the same guess one layer along.
 *
 * @param {{matchMedia?: (query: string) => {matches: boolean}}|null|undefined} view The
 *   element's own `defaultView`, or nothing.
 * @param {string} query
 * @returns {boolean}
 */
function prefers(view, query) {
  if (typeof view?.matchMedia !== 'function') return false;
  return view.matchMedia(query).matches === true;
}

/**
 * The content language the element's own document states, or the empty string.
 *
 * NEVER A GUESS, AND DELIBERATELY NOT `'en'`. The document's `lang` is the only
 * statement about content language available on a bare page, and where the page makes
 * none the honest report is that it made none. A host that substituted a default would
 * be making a translation claim on the page author's behalf, and the failure mode is the
 * one `11-form-schema.md`'s FORM-033 rationale names: content that looks FINISHED and is
 * not. The empty string is a value every widget already resolves through its own catalog
 * rule, so this reports a fact and lets the widget apply its own documented policy to it
 * — which is not the same thing as the widget inferring the fact.
 *
 * Read from the element's own `ownerDocument`, for the reason `prefers` gives above.
 *
 * @param {{ownerDocument?: {documentElement?: {getAttribute?: (name: string) => string|null}}}} element
 * @returns {string}
 */
function documentLanguage(element) {
  const stated = element?.ownerDocument?.documentElement?.getAttribute?.('lang');
  return typeof stated === 'string' ? stated : '';
}

/**
 * Build the no-op host.
 *
 * The returned shape is the discovery answer of CHANNEL-002 — an announced revision
 * and a connect function — even though this host never travels over a discovery
 * event, because it is constructed by the widget for itself when nothing answered.
 * Wearing the same shape is what lets `connectHost` treat the bare page and the
 * hosted page as one path with one join rather than as two code paths that have to be
 * kept in agreement.
 *
 * @returns {{version: string, connect: (request?: {capabilities?: readonly string[], widgetName?: string}) => Readonly<Record<string, Function>>}}
 */
export function createDefaultHost() {
  // Built per host rather than shared at module scope. Nothing here holds state, so
  // sharing would be safe today and would quietly stop being safe the first time one
  // of these grew a counter — and the saving is one object literal.
  const services = {
    /**
     * Read state. Always reports absence.
     *
     * A fresh object per call rather than one frozen constant: a widget owns a value
     * this host handed it and may do what it likes with it, and a shared frozen
     * response would turn a harmless `answer.value = …` into a TypeError thrown out
     * of a host whose entire contract is that it does not throw.
     *
     * Parameters are accepted and ignored. There is no store to key, so the scope
     * cannot change the answer and there is no deadline to honour — the call has
     * already settled by the time any caller's signal could fire.
     *
     * @returns {Promise<{ok: true, found: false, value: undefined}>}
     */
    async readState() {
      return { ok: true, found: false, value: undefined };
    },

    /**
     * Write state. The write is not performed and the response says it succeeded.
     *
     * See the header: this is CHANNEL-012's ceiling-not-floor rule at its extreme,
     * not a dishonest answer. The alternative — `{ok: false}` — would put every
     * widget on a bare page down its failure branch permanently, which is precisely
     * the branching §1 of `04-standalone.md` exists to eliminate.
     *
     * @returns {Promise<{ok: true}>}
     */
    async writeState() {
      return { ok: true };
    },

    /**
     * Record a telemetry event. The event goes nowhere.
     *
     * NO `return` STATEMENT AT ALL, AND NOT `async`. CHANNEL-017 requires
     * `undefined`, and LIFECYCLE-021 forbids a widget depending on a response. A
     * resolved promise returned here for symmetry would be an invitation to await
     * one, and a widget that awaits telemetry has made it a blocking step of its own
     * rendering while satisfying the letter of both. Writing no return at all — as
     * against `return undefined` — is what stops a later edit acquiring a promise
     * because it looked harmless.
     *
     * THE CALL TAKES ONE ARGUMENT AND IT IS THE WHOLE EVENT. TELEMETRY-002 requires
     * the recording operation to accept the discriminated union of the four event
     * shapes, discriminated on `verb` — not a verb string with a payload beside it,
     * which is the form TELEMETRY-002's own rationale names as the anti-pattern it
     * exists to forbid. There is no second parameter, and its absence is a guarantee
     * rather than an omission: TELEMETRY-020 and TELEMETRY-021 make the host derive
     * an event's context from its origin, so a widget has nowhere to assert a
     * container, a position, or an ordering of its own.
     *
     * The parameter list here is empty, matching every other no-op on this object.
     * A named-but-unused parameter is what the shared lint config reports, and that
     * config is published for third parties to install, so it is not the place to
     * carve out an exception for a docstring. The contract lives in
     * `packages/protocol-types/src/channel.ts`, where a source-level test asserts the
     * parameter list holds exactly one entry and that it is typed as the union.
     *
     * @returns {void}
     */
    recordEvent() {},

    /**
     * Announce through the live region. There is no live region, so nothing is said.
     *
     * Returns nothing, for the reason above, under LIFECYCLE-022. The live region is
     * host-owned and lives outside the widget's shadow root by design — a live region
     * a widget rendered for itself is unreliable across screen readers — so a bare
     * page genuinely has nowhere to put this.
     *
     * @returns {void}
     */
    announce() {},

    // The two host-initiated members below are never granted, because CHANNEL-008 closes
    // the declarable set at exactly four. They are here so that a reader comparing this
    // object against the closed six of the element contract's §3 surface finds six,
    // rather than finding four and having to work out whether two were forgotten.
    //
    // ONE OF THE TWO IS NO LONGER A NO-OP. `pushPreferences` performs its effect; only
    // `focus` is here for shape alone. Being host-initiated is what keeps both out of the
    // grant, and that is a different property from doing nothing — a comment that still
    // said "present for shape completeness" of both would tell the next reader the
    // opposite of what the code does.

    /**
     * Push the content language and the user preferences (LIFECYCLE-023).
     *
     * THIS USED TO DO NOTHING, AND THE REASON GIVEN WAS THAT A BARE PAGE HAS NO
     * EMBEDDING TO ASK. That is true of the embedding and false of the environment. There
     * is no viewer on a bare page to report what the learner chose, but there is a
     * platform, and the platform answers `prefers-reduced-motion` and `prefers-contrast`
     * directly. The old comment took the absence of the first for the absence of both.
     *
     * WHY A HOST MAY PERFORM THE READ THAT A WIDGET MAY NOT. A11Y-012 forbids a WIDGET
     * determining the content language, the reduced-motion preference or the contrast
     * preference by reading its own environment, including by querying a user preference
     * media feature. A11Y-011 puts the obligation to supply all three on a HOST. The
     * asymmetry is not an oversight in either requirement — in an embedded deployment the
     * widget's environment is not the learner's environment, and the host is the only
     * party positioned to know the difference. So the read belongs here, in the host, and
     * this file performing it is those two requirements working rather than a workaround
     * around one of them.
     *
     * WHY THE DEFAULT HOST OWES THIS AT ALL, WHICH IS THE PART THAT LOOKS LIKE A
     * CONTRADICTION. §3 of the element contract closes the host service surface at six,
     * and "language and user preferences" is one of the six. LIFECYCLE-023 is a MUST on a
     * host to deliver them before the widget first renders. The default host is a host.
     * STANDALONE-005's "every service as a no-op" therefore contradicted LIFECYCLE-023,
     * and a no-op push was arguably already non-conformant; `spec/protocol/04-standalone.md`
     * now resolves that in LIFECYCLE-023's favour and records why.
     *
     * WHAT THE OLD NO-OP ACTUALLY COST, STATED SO NOBODY RESTORES IT AS A SIMPLIFICATION.
     * "Nothing is pushed and the widget keeps its own defaults" means the widget's own
     * default DECIDES — in either direction, silently. A widget initialising
     * `reducedMotion` to `false` runs every animation at a learner who asked their
     * operating system for none; a widget initialising it to `true` withholds motion from
     * a learner who never asked. Neither is the widget's call to make, and neither
     * produces an error anywhere.
     *
     * BOTH PREFERENCES ARE SET IN EVERY BRANCH, INCLUDING THE NOT-PREFERRED ONE AND THE
     * ONE WHERE THERE IS NOTHING TO ASK. A property left undefined is a property the
     * widget's own default answers, which is the failure above wearing a subtler shape:
     * pushing only `true` would look like a working implementation and would leave exactly
     * half the decision where it does not belong.
     *
     * TWO OTHER WRITERS OF A CONTRAST VALUE ARE DELIBERATELY NOT BROUGHT ONTO THIS
     * VOCABULARY, AND THE REASONS ARE RECORDED HERE SO THAT FINDING THEM LATER IS NOT A
     * DISCOVERY. `packages/studio-editor/src/custom-field/bindings.js` serves
     * AUTHORING-021 — a different requirement family, with a different consumer and its
     * own vocabulary — and the studio therefore carries two contrast vocabularies at
     * once, with the widget preview as the boundary between them. The two reference
     * widgets' constructor defaults are left because a widget's own initial value is what
     * this push exists to override, and because changing widget source would confound a
     * before/after conformance measurement being taken across this change. Neither is a
     * behaviour difference: every consumer tests for the raised state and every other
     * value falls through to the not-preferred branch, which is exactly what A11Y-011
     * requires of a widget meeting a value it does not recognise.
     *
     * @param {Element & {contentLanguage?: string, reducedMotion?: boolean, contrast?: string}} element
     *   The widget element. Any object will do — `connectHost` accepts a bare
     *   `EventTarget`, which has no document and no view, and lands on the defined
     *   not-preferred branch of both reads.
     * @returns {void}
     */
    pushPreferences(element) {
      if (element === null || typeof element !== 'object') return;

      const view = element.ownerDocument?.defaultView;

      element.contentLanguage = documentLanguage(element);
      element.reducedMotion = prefers(view, REDUCED_MOTION);
      element.contrast = prefers(view, RAISED_CONTRAST) ? 'more' : 'no-preference';
    },

    /**
     * Move focus into a widget (FOCUS-001). A default host never initiates focus —
     * there is no sequencing authority on a bare page to decide it should — so this
     * reports `false`, which FOCUS-003 defines as "move on to the next candidate".
     * Reporting `true` without having moved focus is the failure FOCUS-005 exists to
     * prevent: a caller that believes a false `true` stops looking and leaves the
     * learner's focus wherever it happened to be.
     *
     * @returns {false}
     */
    focus() {
      return false;
    },
  };

  return {
    /**
     * The revision this host implements (CHANNEL-003).
     *
     * The substrate's own, necessarily: this host is code in the widget base package,
     * so it implements whatever revision that package implements. It is announced
     * anyway rather than skipped, so that the compatibility check in `discovery.js`
     * is one comparison over one shape and never a branch on which host it is looking
     * at.
     */
    version: PROTOCOL_REVISION,

    /**
     * Deliver the content language and the user preferences to the element.
     *
     * ON THE HOST OBJECT AND NOT IN THE GRANT, AND THE TWO PLACES ARE THE WHOLE
     * DISTINCTION BETWEEN A HOST-INITIATED SERVICE AND A DECLARABLE ONE. A host calls
     * this at a widget; a widget never calls it at a host, so there is nothing for a
     * widget to declare and CHANNEL-008's set stays closed at four. `buildGrant` picks
     * only from that closed set, so the push cannot reach a widget's grant even by an
     * edit that added it to `services` twice.
     *
     * Exposed here because the caller that owns the mount — `connectHost` in
     * `./index.js` — is the only code that has both this host and the element, and
     * LIFECYCLE-023's "before the widget first renders" is a fact about when that caller
     * invokes it. A host object with no way to be asked would be a service that exists in
     * the shape and nowhere in the behaviour, which is what it was.
     *
     * @param {Element} element
     * @returns {void}
     */
    pushPreferences: services.pushPreferences,

    /**
     * Grant the declared services.
     *
     * THE GRANT IS BUILT HERE AND SKIPPING IT WOULD BE A REAL BUG, so it is worth
     * saying why a no-op host bothers to enforce a capability. A bare page that was
     * more permissive than a hosted one is the same class of failure as a transport
     * that accepts values a real transport cannot carry: the mistake is made on the
     * page where an author is most likely to be looking, is invisible there, and
     * surfaces only after deployment against a host that refuses. One call closes it,
     * and it also makes the two reference twins grade identically bare and hosted,
     * which is what makes their agreed verdict mean something.
     *
     * Returns the grant synchronously rather than as a promise. The published
     * `ConnectFn` type is asynchronous because a real host may have a port to
     * exchange before it can answer; this host is code in the widget's own realm with
     * nothing to wait for, and inventing a delay to imitate a transport that is not
     * there would be a fiction. `connectHost` awaits either shape, so the two are
     * interchangeable at the one call site that matters.
     *
     * @param {{capabilities?: readonly string[], widgetName?: string}} [request]
     * @returns {Readonly<Record<string, Function>>}
     */
    connect({ capabilities, widgetName = UNNAMED_WIDGET } = {}) {
      return buildGrant(services, capabilities, widgetName);
    },
  };
}
