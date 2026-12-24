// The suite's own host. Not the reference implementation's.
//
// CONF-01 is the promise that a widget passing this suite passed the
// specification and not one implementation of it. A suite that imported the real
// viewer would be unable to fail that viewer, and the failure would be invisible:
// every test would still be green. So the harness ships a host of its own, and
// this is it.
//
// It answers the six services of the element contract's §3 surface — read state,
// write state, record event, announce, push language and preferences, and call
// focus — as recording no-ops. Every interaction is readable back, because several
// assertions are about what a widget *did* rather than about what it rendered, and
// "the widget did not record an event while disconnected" (LIFECYCLE-013) is only
// checkable against a host that kept the list.
//
// WHAT THIS HOST NOW DOES, AND WHAT IT STILL DELIBERATELY DOES NOT. It speaks the
// versioned handshake of CHANNEL-001 through CHANNEL-003, hands a widget the
// attenuated capability grant of CHANNEL-010, and refuses a call naming an
// undeclared service on the wire under CHANNEL-011. It still has no scheduling, no
// retries, no batching, and no deadline of its own — and the last of those is a
// requirement rather than an omission. The deadline is the caller's under
// CHANNEL-014, because a host that never resolves is also a host that never fires
// its own timeout, so a deadline enforced here would be exactly the deadline that
// is absent when it is needed. A harness that modelled one would be testing its own
// guess, and a widget could then fail this suite for disagreeing with it.
//
// The capability attenuation below is written from the published specification text
// rather than imported from the reference client, which implements the same rule.
// CONF-01's promise is that a widget passing this suite passed the specification and
// not one implementation of it, and a suite that imported the reference grant
// builder could not fail a reference grant builder that was wrong — every test would
// still be green while the guarantee had quietly stopped existing. `register.js` set
// the precedent in Phase 1: two copies of forty lines is a cheaper price than a
// conformance suite that cannot fail its own implementation. The rule is enforced
// rather than remembered, by `conformance-suite-must-not-import-widget-base` in
// `.dependency-cruiser.cjs`, and this file sits inside that rule's scope.
//
// ONE THROW IN THE WHOLE SERVICE SURFACE, AND ONLY ONE. Every service below
// resolves; none reports a failure by throwing, because CHANNEL-015 makes every
// genuine failure a resolved `{ok: false, code}` and a harness host that threw at a
// service call would push widgets into the standalone branch that §1 of
// `04-standalone.md` exists to eliminate. The single exception is CHANNEL-010's
// thrower, bound to a declarable name the widget did not declare: that is a
// programming mistake in the widget, discoverable before the widget is ever
// installed, and it should be loud during development.
//
// LIFECYCLE-024 and CHANNEL-020 are why the shape below is plain calls: the same
// semantics have to hold whether the host reaches the widget in one document or
// across a message port, so nothing here may be read as fixing a transport. The
// port framing that carries these calls under isolation lives in `port-host.js`,
// which wraps this object rather than changing it.

/**
 * The discovery event type, fixed normatively by CHANNEL-001.
 *
 * STANDALONE-003 requires the event to be composed and bubbling and says nothing
 * about its name, which was enough to write a widget and a host that both conform
 * and cannot talk to each other. `spec/protocol/10-host-channel.md` closed that:
 * the type is `webnubs:host`, and the colon is a namespace rather than decoration —
 * it leaves room for further protocol events under one prefix without any of them
 * being mistaken for an element name, because the reserved element tag prefix of
 * MODULE-013 uses a hyphen and cannot collide with a colon.
 *
 * Assertions now depend on this value. A widget that dispatches anything else is
 * not discoverable by any conformant host, so a divergence here is a fail rather
 * than a harness-local disagreement — which is the opposite of what this constant's
 * comment said before the specification named the event.
 */
export const DISCOVERY_EVENT_TYPE = 'webnubs:host';

/**
 * The specification revision this host implements and announces (CHANNEL-003).
 *
 * ONE VERSION LINE, AND IT IS THE SPECIFICATION'S OWN. A separate channel version
 * would be a number with no published meaning, joinable to nothing, and it would
 * immediately raise the question of which of the two a conformance claim was made
 * against. This string moves when `spec/protocol/10-host-channel.md`'s revision
 * moves and with nothing else — not with this package's semver and not with a fix
 * to this file. CHANNEL-004 is what a widget does with it: equal majors, and this
 * host's minor at least the widget's.
 *
 * That last clause is why this constant is not decoration. A host announcing a
 * minor BELOW the widget's is incompatible, and the widget refuses it under
 * CHANNEL-005 — so a suite whose host lags the specification refuses every widget
 * written against the current revision and reports it as a conformance failure of
 * the widget. The drift is silent while the fixtures lag too, and becomes a wall
 * of red the first time somebody builds a widget against the current substrate.
 *
 * The fixtures under `fixtures/` deliberately do NOT move with this. There the
 * literal records the revision a widget was written against — a fact about the
 * past, and the input that makes the newer-host-runs-older-widget path testable
 * at all.
 */
export const HOST_REVISION = '0.10.0-draft';

/**
 * The four services a widget may declare, and therefore may call (CHANNEL-008).
 *
 * Declared here rather than imported from the reference client, for the reason the
 * header states: a suite that imported the implementation it grades could not fail
 * that implementation. Frozen, and closed — a fifth member is a specification minor
 * and not an edit to this file.
 *
 * Four rather than six, and the two absences are the interesting part. The closed
 * service surface has six members; preferences are pushed to the widget under
 * LIFECYCLE-023 and `focus` is mandatory on every widget under FOCUS-001, so
 * neither is declinable by a widget or refusable by a host, and listing them would
 * suggest otherwise.
 *
 * This is also the set every name arriving from the wire is checked against before
 * it is used to index anything. See `invoke` below.
 */
export const DECLARABLE_SERVICES = Object.freeze([
  'readState',
  'writeState',
  'recordEvent',
  'announce',
]);

/**
 * The preference set the host pushes. Fixed rather than read from the environment:
 * a test that asserted a widget honoured `prefers-reduced-motion` while reading
 * that preference from the browser would pass or fail according to the machine it
 * ran on. LIFECYCLE-023 makes these pushed values in any case — the host is the
 * only party that knows the embedding's answer.
 *
 * TWO MEMBERS, AND THE SET IS CLOSED BY THE SPECIFICATION RATHER THAN BY TASTE.
 * A11Y-011 names exactly two user preference media features and gives each one a
 * property: `reducedMotion`, a boolean, and `contrast`, a string over
 * `no-preference`, `more`, `less` and `custom` — `prefers-contrast`'s own four
 * states. A third member here would be a preference the suite grades against and
 * no specification requires, which is the same failure as an assertion with no
 * requirement behind it: it makes a widget non-conformant for disagreeing with us.
 *
 * `no-preference` rather than `more`, because the fixed value has to be the one a
 * learner who asked for nothing would get. Grading every widget as though raised
 * contrast were requested would leave the ordinary path untested.
 */
export const DEFAULT_PREFERENCES = Object.freeze({
  reducedMotion: false,
  contrast: 'no-preference',
});

/**
 * The default content language pushed to widgets, as a BCP-47 tag (A11Y-010).
 *
 * It lands on `contentLanguage` and deliberately not on `lang`. `lang` is a real
 * property of every HTML element and carries an inherited value whether or not any
 * host supplied one, so a widget reading it cannot distinguish the embedding's
 * answer from the document's — which makes it useless as evidence for an assertion
 * about what a host delivered.
 */
export const DEFAULT_LANGUAGE = 'en';

/**
 * Compose the state key.
 *
 * The key is the tuple (contentInstanceId, widgetId), never the widget identifier
 * alone. Two copies of one widget on a page are two content instances, and a key
 * that omitted the instance would let them read and overwrite each other's answers
 * — a cross-contamination bug that only appears in the duplicated-content case
 * nobody tests by hand.
 *
 * @param {{contentInstanceId: string, widgetId: string}} scope
 * @returns {string}
 */
function stateKey({ contentInstanceId, widgetId }) {
  return JSON.stringify([contentInstanceId, widgetId]);
}

/**
 * Build the function CHANNEL-010 requires to be bound to a declarable name the
 * widget did not declare.
 *
 * IT IS CONSTRUCTED IN THE CALLER'S REALM AND NEVER MARSHALLED BACK FROM ANYWHERE,
 * AND THAT IS FORCED RATHER THAN CHOSEN. Structured clone preserves only `name`,
 * `message` and an implementation-defined `stack` on an error; it drops every own
 * property of a subclass and rebuilds the value with a built-in prototype. A
 * refusal that crossed a transport as an error would therefore arrive with no
 * `code`, the wrong prototype, and a stack from the wrong realm — defeating the one
 * legibility requirement it exists to serve, and doing so only under isolation, so
 * a widget developed against a same-realm host would never see it.
 *
 * A function declaration rather than an arrow, because the name is the point: the
 * stack frame a widget author reads says `refused` rather than `<anonymous>`.
 *
 * @param {string} service The declarable service the widget did not declare.
 * @param {string} widgetName Diagnostic text for the message, and nothing else.
 * @returns {() => never}
 */
function refuse(service, widgetName) {
  return function refused() {
    throw new Error(
      `${widgetName} called the host service "${service}", which it did not declare. ` +
        `Add "${service}" to the module's \`capabilities\` export and reinstall the widget:\n` +
        `  export const capabilities = Object.freeze([..., '${service}']);`,
    );
  };
}

/**
 * @typedef {object} MinimalHostRecords
 * @property {Array<{scope: object, found: boolean}>} stateReads
 * @property {Array<{scope: object, value: unknown}>} stateWrites
 * @property {Array<{type: string, payload: unknown}>} events
 * @property {string[]} announcements
 * @property {Array<{element: Element, contentLanguage: string, reducedMotion: boolean, contrast: string}>} preferencePushes
 * @property {Array<{element: Element, moved: boolean}>} focusCalls
 * @property {Array<{target: EventTarget, answered: boolean}>} discoveries
 * @property {Array<{widgetName: string, declared: string[]}>} connects
 * @property {Array<{service: string, declared: string[], reason: string}>} refusals
 */

/**
 * Build a recording no-op host.
 *
 * @param {object} [options]
 * @param {string} [options.language] A BCP-47 tag, pushed as `contentLanguage`.
 * @param {{reducedMotion?: boolean, contrast?: string}|null} [options.preferences]
 *   The two user preference states A11Y-011 names. Supplied as one object because
 *   they travel together, and delivered to the element as separate properties
 *   because that is the contract the specification states. Both members are
 *   optional and each is MERGED OVER {@link DEFAULT_PREFERENCES} rather than
 *   replacing the whole set — see `resolvedPreferences` below.
 * @returns {object}
 */
export function createMinimalHost({ language = DEFAULT_LANGUAGE, preferences } = {}) {
  /**
   * The preference set this host will push, MERGED OVER THE DEFAULTS RATHER THAN
   * SUBSTITUTED FOR THEM.
   *
   * A whole-object default fires only for `undefined`, so `{reducedMotion: true}` — which
   * the option's own type above documents as legal, both members optional — used to
   * deliver `contrast: undefined`. `'contrast' in element` was still `true`, so the
   * presence check this file's header leans on passed while the value sat outside
   * A11Y-011's four states, in the host the suite grades third-party widgets with. That is
   * `pushPreferences`'s "EVERY BRANCH SETS BOTH PREFERENCES" being false for a documented
   * input.
   *
   * `?? {}` rather than a truthiness test, so `preferences: null` fills from the defaults
   * instead of throwing a `TypeError` out of a destructure — in a host whose whole
   * contract is that it does not throw at the widget.
   *
   * Frozen for the same reason DEFAULT_PREFERENCES is: a caller that mutated the object it
   * passed would change what the host pushes halfway through a graded run.
   */
  const resolvedPreferences = Object.freeze({ ...DEFAULT_PREFERENCES, ...(preferences ?? {}) });

  /** In-memory state. A read returns whatever was last written, and nothing else. */
  const store = new Map();

  /** @type {MinimalHostRecords} */
  const records = {
    stateReads: [],
    stateWrites: [],
    events: [],
    announcements: [],
    preferencePushes: [],
    focusCalls: [],
    discoveries: [],
    connects: [],
    refusals: [],
  };

  const services = {
    /**
     * Read state. Request/response, and it can fail — LIFECYCLE-019 requires a
     * widget to treat an unsuccessful or absent response as meaning no prior state
     * exists, so the shape reports absence explicitly rather than by returning
     * undefined and hoping the widget guesses the same way.
     *
     * @param {{contentInstanceId: string, widgetId: string}} scope
     * @returns {Promise<{ok: true, found: boolean, value: unknown}>}
     */
    async readState(scope) {
      const key = stateKey(scope);
      const found = store.has(key);
      records.stateReads.push({ scope, found });
      return { ok: true, found, value: found ? store.get(key) : undefined };
    },

    /**
     * Write state. Request/response, and it can fail — LIFECYCLE-020 forbids a
     * widget treating a write as having succeeded before the response says so, so
     * the response is explicit rather than implied by the absence of a throw.
     *
     * @param {{contentInstanceId: string, widgetId: string}} scope
     * @param {unknown} value
     * @returns {Promise<{ok: true}>}
     */
    async writeState(scope, value) {
      store.set(stateKey(scope), value);
      records.stateWrites.push({ scope, value });
      return { ok: true };
    },

    /**
     * Record an event. Fire and forget — LIFECYCLE-021 forbids a widget depending
     * on a response, so this returns nothing at all rather than a resolved promise
     * a widget could be tempted to await.
     *
     * ONE PARAMETER, AND IT IS THE WHOLE EVENT. TELEMETRY-002 requires the
     * recording operation to accept the discriminated union of the four event
     * shapes, discriminated on `verb` — not a verb string with a payload beside it.
     * A string parameter is how verb coinage destroys a telemetry dashboard: two
     * widgets spell the same act differently and no report can join them. The
     * absence of a second parameter is the other half of it: TELEMETRY-020 and
     * TELEMETRY-021 make the host derive an event's context from its origin, so
     * there is nowhere for a widget to assert a container, a position, or an
     * ordering of its own.
     *
     * THE WHOLE EVENT IS RECORDED, NOT A PROJECTION OF IT. Storing the object as
     * handed over is what makes this log answer the origin-attribution question a
     * later plan asks of it — which widget emitted which event, with what
     * extensions — rather than only "something happened". This host judges nothing
     * about what it is handed, because judging it here would make the harness the
     * authority on a vocabulary it does not own; a suite that graded the event
     * would be grading the widget against the harness rather than the
     * specification.
     *
     * @param {object} event The telemetry event, discriminated on `verb`.
     * @returns {void}
     */
    recordEvent(event) {
      records.events.push(event);
    },

    /**
     * Announce. Fire and forget, queued by the host — LIFECYCLE-022 forbids a
     * widget depending on whether or when delivery happens, so nothing is returned
     * and the queue is never drained. The live region is host-owned and lives
     * outside the widget's shadow root; a harness that rendered one would be
     * asserting an accessibility behaviour that belongs to a later phase.
     *
     * @param {string} message
     * @returns {void}
     */
    announce(message) {
      records.announcements.push(message);
    },
  };

  /**
   * The second half of the split handshake: the function this host sets on the
   * discovery event, called by a widget that has decided this host is compatible.
   *
   * Set synchronously during the dispatch (CHANNEL-002), called asynchronously.
   * Everything that has to be decidable without a timer — host presence, host
   * compatibility — is settled by the time the dispatch returns; only the grant is
   * allowed to take time, because on an isolated transport it is where the port
   * exchange happens.
   *
   * The grant is assembled by PICKING FROM THE COMPLETE SERVICE MAP, which is
   * CHANNEL-010's structural enforcement rather than a procedural one: there is no
   * code path by which an undeclared call reaches a service, so there is no check
   * an implementer can forget to write at the top of each service and no second
   * host that will forget it. Every declarable name is present — the undeclared
   * ones bound to throwers rather than omitted — because a missing property gives
   * the widget author a `TypeError` about calling `undefined` instead of a message
   * naming the one line that fixes it.
   *
   * Freezing is an HONESTY BOUNDARY AND NOT A SECURITY BOUNDARY, and this comment
   * says which rather than letting a reader infer the stronger claim from the word
   * "frozen" (INTEGRITY-011). The widget and this object share a realm and the same
   * privileges; a widget determined to reconstruct a service it did not declare can
   * do so. What the freeze prevents is a widget quietly patching a thrower out of
   * its own grant and then claiming conformance. The enforcement that holds against
   * a hostile widget is `invoke` below, on the wire, plus the deliberate audited
   * decision to install those exact bytes.
   *
   * @param {{capabilities?: readonly string[], widgetName?: string}} [request]
   * @returns {Promise<Readonly<Record<string, Function>>>}
   */
  async function connect({ capabilities, widgetName = 'the widget' } = {}) {
    // An absent declaration is an EMPTY declaration and never a full grant. The
    // permissive reading is the one worth guarding against because it is the one a
    // host implementer reaches for when a widget sends nothing: treating the empty
    // case as "no restriction" inverts CHANNEL-009 exactly, and it does so silently
    // — every widget on the page keeps working while enforcement stops happening.
    const declared = capabilities ?? [];

    // Validated BEFORE any of it is used to index `services`, for the reason
    // shouted in `invoke`. A declaration arrives with the widget, so it is data
    // from somewhere else even when it never crossed a transport.
    for (const name of declared) {
      if (!DECLARABLE_SERVICES.includes(name)) {
        throw new Error(
          `${widgetName} declared the host service "${String(name)}", which does not exist. ` +
            `The declarable services are: ${DECLARABLE_SERVICES.join(', ')}. CHANNEL-008 closes ` +
            'that set, so this is a defect in the widget’s manifest rather than a runtime ' +
            'condition — refused here rather than ignored, because a declaration nobody reads ' +
            'is an audit record that lies.',
        );
      }
    }

    const granted = new Set(declared);

    /** @type {Record<string, Function>} */
    const grant = {};
    for (const name of DECLARABLE_SERVICES) {
      grant[name] = granted.has(name) ? services[name] : refuse(name, widgetName);
    }

    records.connects.push({ widgetName, declared: [...declared] });

    return Object.freeze(grant);
  }

  /**
   * The wire-level refusal: the entry point a transport calls with a service name
   * that arrived from somewhere else (CHANNEL-011).
   *
   * This exists because the grant above is CLIENT-SIDE, and a hand-rolled widget —
   * the widget this project exists to make possible — may never construct one at
   * all. A host that enforced capabilities only through the object it handed out
   * would therefore enforce nothing against precisely the implementer whose
   * independence is the point. The two are one guarantee written at both ends, and
   * this end does not consult the other: no grant object is read here, and none is
   * needed.
   *
   * The refusal is a plain object carrying `ok` and `code`, and NEVER a marshalled
   * error. Structured clone preserves only `name`, `message` and `stack` on an
   * error and drops every own property of a subclass, including a `code`, so a
   * refusal that crossed a transport as an error would arrive with no code and the
   * wrong prototype. CHANNEL-016's shape is therefore a correctness requirement and
   * not only an ergonomic one. A fresh object per refusal rather than one shared
   * frozen constant, so a caller that annotates what it was handed does not get a
   * `TypeError` out of a host whose contract is that it does not throw at callers.
   *
   * @param {string} serviceName A name from the wire. Untrusted by construction.
   * @param {unknown[]} [args]
   * @param {{declared?: readonly string[]}} [session] The declaration this
   *   connection supplied at connect time.
   * @returns {unknown} The service's own return value, or `{ok: false, code}`.
   */
  function invoke(serviceName, args = [], { declared } = {}) {
    const declaration = declared ?? [];

    // NEVER INDEX A SERVICES OBJECT WITH A NAME THAT HAS NOT BEEN VALIDATED. The
    // membership check comes FIRST, and the ordering is the security property
    // rather than a stylistic preference: `services['constructor']` and
    // `services['__proto__']` both resolve to something callable on almost any
    // object, so a name checked after it has been used as an index is a name that
    // has already become a function. Checked against the frozen closed set first,
    // `__proto__` is an ordinary miss and reaches nothing.
    if (!DECLARABLE_SERVICES.includes(serviceName)) {
      records.refusals.push({
        service: String(serviceName),
        declared: [...declaration],
        reason: 'not-a-declarable-service',
      });
      return { ok: false, code: 'refused' };
    }

    if (!declaration.includes(serviceName)) {
      records.refusals.push({
        service: serviceName,
        declared: [...declaration],
        reason: 'not-declared-by-this-widget',
      });
      return { ok: false, code: 'refused' };
    }

    // Spread of a list rather than of whatever arrived: a non-array `args` would
    // otherwise throw out of the call site instead of reaching the service.
    return services[serviceName](...(Array.isArray(args) ? args : []));
  }

  const host = {
    services,
    records,
    language,
    // THE RESOLVED SET, NOT THE ARGUMENT. `host.preferences` is what this host will
    // actually push, so exposing the raw option would let a caller read `undefined` for a
    // member the host is going to deliver a default for.
    preferences: resolvedPreferences,
    connect,
    invoke,

    /**
     * Answer discovery synchronously, during the dispatch of the event
     * (STANDALONE-004, CHANNEL-002). Synchronously is the requirement: a widget
     * that had to wait could not tell "there is no host" from "the host has not
     * answered yet", and would have to guess with a timeout that is wrong on
     * somebody's machine.
     *
     * Two fields on the event, not one, and the split is the whole design. The
     * revision goes on first so host absence and host incompatibility are both
     * decidable before the dispatch returns — no fields means no host and the
     * default host of STANDALONE-005 applies; an unusable revision means the fields
     * are present and the widget refuses under CHANNEL-005. Only the connection
     * itself is allowed to take time, which is why the second field is a function
     * rather than a grant.
     *
     * @param {EventTarget} root Where to listen. The host is outside the widget's
     *   shadow root by construction, which is why the event is composed and bubbling.
     * @returns {() => void} Detach.
     */
    attach(root) {
      const listener = (event) => {
        // THE GUARD IS THE VIEWER'S, COPIED RATHER THAN INVENTED (`viewer/src/index.js:531`).
        // `webnubs:host` is a PUBLIC, composed, bubbling event type, so anything under this
        // root — including the harness page's own subtree — can dispatch one — with `detail: null`, with no detail at all, or with a
        // primitive — and every one of those made this listener throw a `TypeError` that
        // reached `window.onerror`. Modules are strict, so there is no silent-failure
        // variant to fall back on.
        //
        // AND IT RETURNS WITHOUT `stopPropagation()`, WHICH IS THE LOAD-BEARING HALF. An
        // event this host cannot answer must be left for a host further out to answer;
        // halting it here would be the nearest-host-wins rule failing in the other
        // direction, which is `viewer/src/index.js:517-519`'s reasoning.
        const detail = event.detail;
        if (detail === null || typeof detail !== 'object') {
          // RECORDED AS UNANSWERED RATHER THAN NOT RECORDED. `answered` had no `false`
          // writer before this line, which made it a field that could only ever say one
          // thing. A discovery this host saw and could not answer is exactly what it is
          // for, and a diagnostic that omitted the event entirely would leave "the widget
          // never dispatched" and "the dispatch carried no detail" looking identical.
          records.discoveries.push({ target: event.target, answered: false });
          return;
        }

        records.discoveries.push({ target: event.target, answered: true });
        detail.version = HOST_REVISION;
        detail.connect = connect;

        // THE STOP IS LOAD-BEARING RATHER THAN TIDINESS. The event is composed and
        // bubbling, so without it the outermost host on the page also runs this
        // listener and overwrites the nearest one's answer with its own. Nearest
        // host wins is what allows two hosts on one page at all — STANDALONE-003's
        // rationale already claims it — and a widget nested inside one host's
        // subtree that silently got the other host's connect function would read
        // and write learner state in the wrong store, with nothing anywhere
        // reporting an error.
        event.stopPropagation();
      };
      root.addEventListener(DISCOVERY_EVENT_TYPE, listener);
      return () => root.removeEventListener(DISCOVERY_EVENT_TYPE, listener);
    },

    /**
     * Deliver configuration by setting a property to a JSON value (LIFECYCLE-008).
     * A property rather than an attribute, because an attribute is a string and
     * every parse is a place the data/code boundary can be argued about.
     *
     * @param {Element & {config?: unknown}} element
     * @param {unknown} config
     * @returns {void}
     */
    configure(element, config) {
      element.config = config;
    },

    /**
     * Push the content language and the user preferences, before the widget first
     * renders (LIFECYCLE-023). Pushed, not pulled: a widget reading these from its
     * own environment gets the browser's answer rather than the embedding's, and
     * the embedding is the one that knows.
     *
     * THREE SEPARATE PROPERTIES, NOT ONE OBJECT, AND THAT IS THE WHOLE POINT OF THIS
     * FUNCTION'S SHAPE. LIFECYCLE-023 names `contentLanguage`, `reducedMotion` and
     * `contrast`; A11Y-010 and A11Y-011 define them. A host that instead assigned a
     * container of its own naming would be grading widgets against a contract no
     * specification states — so a widget that honoured the published contract
     * perfectly and one that ignored the push entirely would receive the same
     * verdict, which is a suite that grades nothing.
     *
     * IT ALSO WROTE OVER A NAME THE WIDGET OWNS, AND THAT WAS MEASURED RATHER THAN
     * FEARED. An unnamespaced property assignment onto a graded element collides
     * with any ordinary member name. The MCQ declared `preferences()` as a method
     * and called it during render; the old assignment replaced that method with a
     * plain object, the widget threw on first render, and the automated tier could
     * not mount its own subject — reporting nine requirements as "cannot tell" for
     * a widget that works. The named properties do not remove the class of defect
     * (any assignment can collide) but they remove the arbitrariness: every name
     * written here is a name the specification told the widget to expect.
     *
     * NOTHING IS WRITTEN TO `lang`. See DEFAULT_LANGUAGE — an inherited value is
     * not evidence of delivery.
     *
     * EVERY BRANCH SETS BOTH PREFERENCES, INCLUDING THE NOT-PREFERRED ONE. A
     * property left undefined is a property the widget's own default answers, in
     * either direction and with no error anywhere.
     *
     * The record below is kept for diagnostics and is not evidence: it proves this
     * code path ran, which is a fact about the host and not about what arrived on
     * the element. Assertions read the element.
     *
     * @param {Element & {contentLanguage?: string, reducedMotion?: boolean, contrast?: string}} element
     * @returns {void}
     */
    pushPreferences(element) {
      const { reducedMotion, contrast } = resolvedPreferences;

      element.contentLanguage = language;
      element.reducedMotion = reducedMotion;
      element.contrast = contrast;

      records.preferencePushes.push({
        element,
        contentLanguage: language,
        reducedMotion,
        contrast,
      });
    },

    /**
     * Create a widget element under a resolved tag name, deliver what a host owes
     * it, and put it in the document.
     *
     * The order is the contract: the language and preferences are pushed before the
     * element is connected, because LIFECYCLE-023 requires them to arrive before the
     * widget first renders, and a widget appended first may render inside the same
     * task. Configuration, when there is any, follows for the same reason —
     * LIFECYCLE-010 forbids presenting interactive content before it arrives.
     *
     * Nothing here calls focus. FOCUS-006 forbids a widget moving focus as a side
     * effect of receiving a configuration or a preference, and a host that focused
     * during mount would make that requirement unobservable.
     *
     * @param {string} tagName A host-resolved tag name (see resolveElement).
     * @param {Element} container
     * @param {unknown} [config]
     * @returns {Element}
     */
    mount(tagName, container, config) {
      const element = document.createElement(tagName);
      host.pushPreferences(element);
      if (config !== undefined) host.configure(element, config);
      container.appendChild(element);
      return element;
    },

    /**
     * Call focus and record the answer.
     *
     * FOCUS-003 is the caller's obligation and it is implemented here rather than
     * described: a `false` answer means move on to the next candidate. FOCUS-004
     * is the other half — no retry, ever. The four cases in FOCUS-002 are all
     * states a widget cannot leave inside the same task, so a retry cannot succeed
     * and a retry loop cannot terminate.
     *
     * @param {Element & {focus?: () => boolean}} element
     * @returns {boolean}
     */
    focus(element) {
      const moved = element.focus() === true;
      records.focusCalls.push({ element, moved });
      return moved;
    },

    /** Discard every recorded interaction. Nothing else is reset. */
    reset() {
      store.clear();
      for (const list of Object.values(records)) list.length = 0;
    },
  };

  return host;
}
