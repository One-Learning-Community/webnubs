// The studio's runtime host, which exists because the preview mounts a widget.
//
// D-19 IS THE WHOLE OF THIS MODULE'S JUSTIFICATION: a surface that mounts a real element
// is a host, bound by LIFECYCLE-023 and by CHANNEL-008's closed four, whether or not it
// calls itself one. The same reasoning was already applied one host over, when it
// amended STANDALONE-005 on the grounds that the default host is a host. The preview is
// the second place the same argument lands.
//
// THE DEFAULT HOST FACTORY IN `packages/widget-base/src/default-host.js` IS DELIBERATELY
// NOT IMPORTED — its name is not written anywhere in this package, so that the prohibition
// is checkable by a grep that cannot be satisfied by a comment — AND THE THREE SERVICE
// SHAPES BELOW ARE COPIED WITH THEIR REASONING INSTEAD. This is the one decision in the file that
// looks like duplication and is not. D-01 refuses a shared preference module across the
// three hosts, and the reason generalises: a studio that imported the default host would
// be a BARE PAGE WEARING A HOST'S CLOTHES — its conformance would be `widget-base`'s
// conformance, restated, and the claim this unit actually makes (that the studio is a
// host in its own right) would be unfalsifiable because there would be nothing of the
// studio's to falsify. The same argument `packages/conformance/src/host/` makes about not
// importing the reference client, and the same one `authoring/host.js:19-28` makes about
// re-writing an attenuation over a different service set.
//
// `buildGrant` IS IMPORTED, AND THAT ASYMMETRY IS NOT AN INCONSISTENCY. `authoring/host.js`
// records at `:19-28` when re-writing a grant is correct: when the service set differs, so
// that `DECLARABLE`'s closed four would have to be widened to accommodate it. That reason
// does not apply here — these ARE the runtime four, in `DECLARABLE`'s own vocabulary — so
// re-writing the attenuation would be a second implementation of the same rule, which is
// the thing that can drift. The edge is already taken by `authoring/host.js:53`.
//
// THE DISCOVERY SHAPE IS COPIED FROM THE CONFORMANCE SUITE'S MINIMAL HOST — the module
// under `packages/conformance/src/host/`, at its attach member — AND NOT IMPORTED. That
// file is on the wrong side of two dependency-cruiser rules in both directions,
// deliberately, and its module name is left unwritten here for the same reason the default
// host factory's is: a prohibition checked by grep must not be satisfiable by prose. Its
// shape — attach a listener, answer during dispatch, return
// a detach — is chosen over the viewer's because Vue owns the mount lifecycle here and a
// composable that returns its own teardown is what `onBeforeUnmount` expects.
//
// This module imports `@webnubs/widget-base` and nothing else.

// THE REVISION IS IMPORTED RATHER THAN WRITTEN. D-26 forbids bumping it in this phase,
// and a literal copied into a host is a copy that goes stale without a failing test — the
// widget would refuse a host announcing a revision the widget was not written against,
// which is CHANNEL-005 working correctly against a defect nobody introduced deliberately.
import { buildGrant, HOST_EVENT_TYPE, PROTOCOL_REVISION } from '@webnubs/widget-base';

/**
 * The studio's four host services, its grant builder, and its discovery attach.
 *
 * ALL FOUR RESOLVE AND NONE REJECTS (D-20). STANDALONE-007 requires a host to resolve
 * every service call and CHANNEL-015 forbids one rejecting or throwing at all, and D5-5 is
 * this project's own measured proof of the cost: a host that failed a service call broke
 * widgets outright. A rejecting preview would be a non-conformant host demonstrating the
 * protocol, which is worse than no preview.
 *
 * @param {{announce: (text: unknown) => void}} editor The editor context. Only `announce`
 *   is read: the other three services have nothing to reach for, which is the point.
 * @returns {Readonly<{services: Readonly<Record<string, Function>>,
 *   grantFor: (declared?: readonly string[], widgetName?: string) => Readonly<Record<string, Function>>,
 *   attach: (root: EventTarget) => () => void}>}
 */
export function createPreviewHost(editor) {
  // Built per host rather than shared at module scope, which is `default-host.js`'s
  // judgement and its reason: nothing here holds state, so sharing would be safe today
  // and would quietly stop being safe the first time one of these grew a counter.
  const services = {
    /**
     * Read state. Always reports absence.
     *
     * A PREVIEW MUST NOT RESURRECT A PREVIOUS SESSION'S LEARNER STATE, which is the
     * studio's own reason on top of the default host's. An author opening a deck they
     * previewed last week would otherwise see somebody's answers — their own, from a
     * different context, presented as the state a learner starts in. Reporting absence is
     * the only answer that is true of a preview.
     *
     * A FRESH OBJECT PER CALL rather than one frozen constant, copied from
     * `default-host.js:139-160` with its argument: a widget owns a value this host handed
     * it and may do what it likes with it, and a shared frozen response would turn a
     * harmless assignment into a TypeError thrown out of a host whose entire contract is
     * that it does not throw.
     *
     * Parameters are accepted and ignored. There is no store to key, so a scope cannot
     * change the answer, and there is no deadline to honour — the call has already settled
     * by the time any caller's signal could fire.
     *
     * @returns {Promise<{ok: true, found: false, value: undefined}>}
     */
    async readState() {
      return { ok: true, found: false, value: undefined };
    },

    /**
     * Write state. The write is not performed and the response says it succeeded.
     *
     * NOTHING AN AUTHOR DOES IN A PREVIEW IS SAVED, and the standing note in the panel
     * says so in the author's own words — this service is the clause that makes it true.
     *
     * The honest-looking alternative is worse. `{ok: false}` would put every widget on
     * this stage down its failure branch permanently, which is precisely the branching
     * `spec/protocol/04-standalone.md` §1 exists to eliminate; and CHANNEL-012's
     * ceiling-not-floor rule is what makes reporting success correct rather than
     * dishonest, at its extreme. Copied from `default-host.js:162-176`.
     *
     * @returns {Promise<{ok: true}>}
     */
    async writeState() {
      return { ok: true };
    },

    /**
     * Record a telemetry event. The event goes nowhere.
     *
     * AN AUTHOR IS NOT A LEARNER (D-20). Authoring activity must never enter the learner
     * event stream: an author flipping a card twenty times while writing it would
     * otherwise appear in the record as twenty learner interactions, against a deck nobody
     * has been assigned yet, and no downstream consumer of that stream has any way to tell
     * those events from real ones. That is a repudiation defect rather than a noisy
     * metric — and the studio therefore exposes no sink at all, which is a stronger
     * statement than a sink that discards.
     *
     * NO `return` STATEMENT AT ALL, AND NOT `async`, copied from `default-host.js:178-199`
     * with its argument. CHANNEL-017 requires `undefined` and LIFECYCLE-021 forbids a
     * widget depending on a response; a resolved promise returned here for symmetry would
     * be an invitation to await one, and a widget that awaited telemetry would have made
     * it a blocking step of its own rendering while satisfying the letter of both. Writing
     * no return at all — as against returning `undefined` — is what stops a later edit
     * acquiring a promise because it looked harmless.
     *
     * The parameter list is empty for the same reason it is empty there: a named-but-unused
     * parameter is what the shared lint config reports, and that config is published for
     * third parties to install. TELEMETRY-002's one-argument contract lives in
     * `packages/protocol-types/src/channel.ts`, where a source-level test asserts it.
     *
     * @returns {void}
     */
    recordEvent() {},

    /**
     * Announce through the studio's live region.
     *
     * THE ONE SERVICE THAT ROUTES, AND THE PANEL'S WHOLE PURPOSE FOR AN AUTHOR CHECKING
     * WHAT A SCREEN READER WOULD HEAR. It reaches `editor.announce`, which enqueues into
     * `announce.js`'s single-consumer queue, which writes `LiveRegion.vue`.
     *
     * THIS PREVIEW OWNS NO PART OF THAT QUEUE, and the sentence is a prohibition rather
     * than a description. A11Y-006 (one at a time, in order) and A11Y-007 (never two
     * writes in one task) are already implemented and already tested one layer down. The
     * preview enqueues; it does not write, does not reorder, does not coalesce, and does
     * NOT drop an announcement because it matches the previous one — `announce.js`'s
     * header records at length why an equality check here would be the bug arriving one
     * layer up from where it can be seen.
     *
     * Returns nothing, under LIFECYCLE-022, for `default-host.js:210-218`'s reason.
     *
     * @param {unknown} text
     * @returns {void}
     */
    announce(text) {
      editor.announce(text);
    },
  };

  return Object.freeze({
    services: Object.freeze(services),

    /**
     * The object a widget calls host services through, attenuated to what it declared.
     *
     * An absent declaration is an EMPTY declaration and never a full grant — `buildGrant`'s
     * own rule, restated here because the default argument below is what makes it true at
     * this call site.
     *
     * @param {readonly string[]} [declared] The widget's frozen `capabilities` export.
     * @param {string} [widgetName] For the refusal message, so an undeclared call names
     *   the widget rather than the studio.
     * @returns {Readonly<Record<string, Function>>}
     */
    grantFor(declared, widgetName = 'This widget') {
      return buildGrant(services, declared, widgetName);
    },

    /**
     * Answer the discovery event, on the root the element will be inserted into.
     *
     * THE LISTENER MUST BE ATTACHED BEFORE THE ELEMENT IS INSERTED (V-10). The event is
     * dispatched from `connectedCallback` and expects a SYNCHRONOUS answer during
     * dispatch: the widget reads `detail.version` and `detail.connect` the instant the
     * dispatch returns, and no fields means no host. A listener attached in `onMounted` is
     * attached after the child is already in the document, so the dispatch has already
     * been and gone — and the failure is SILENT in the way V-9 describes, because the
     * widget falls back to `widget-base`'s default host, which reads the media features
     * itself and delivers the studio machine's preferences while the studio believes it
     * delivered its own. A wrong preview that looks right is the failure this phase exists
     * to prevent.
     *
     * TWO FIELDS ON THE EVENT AND NOT ONE, copied from the conformance suite's host: the
     * revision goes on first so host absence and host incompatibility are both decidable
     * before the dispatch returns, and only the connection itself is allowed to take time,
     * which is why the second field is a function rather than a grant.
     *
     * THE STOP IS LOAD-BEARING RATHER THAN TIDINESS. The event is composed and bubbling,
     * so without it an outer host on the same page also runs its listener and overwrites
     * this one's answer. Nearest host wins is what allows two hosts on one page at all —
     * and a studio embedded inside a viewer is exactly that page, with a widget in the
     * preview silently reading and writing learner state in the viewer's store and nothing
     * anywhere reporting an error.
     *
     * @param {EventTarget} root The stage. The host is outside the widget's shadow root by
     *   construction, which is why the event is composed and bubbling.
     * @returns {() => void} Detach.
     */
    attach(root) {
      const listener = (event) => {
        // THE GUARD IS THE VIEWER'S, COPIED RATHER THAN INVENTED (`viewer/src/index.js:531`).
        // `webnubs:host` is a PUBLIC, composed, bubbling event type, so anything under this
        // root can dispatch one — with `detail: null`, with no detail at all, or with a
        // primitive — and every one of those made this listener throw a `TypeError` that
        // reached `window.onerror`. Modules are strict, so there is no silent-failure
        // variant to fall back on.
        //
        // AND IT RETURNS WITHOUT `stopPropagation()`, WHICH IS THE LOAD-BEARING HALF. An
        // event this host cannot answer must be left for a host further out to answer;
        // halting it here would be the nearest-host-wins rule failing in the other
        // direction, which is `viewer/src/index.js:517-519`'s reasoning.
        const detail = event.detail;
        if (detail === null || typeof detail !== 'object') return;

        detail.version = PROTOCOL_REVISION;
        // AN ABSENT DECLARATION IS AN EMPTY ONE, which is `buildGrant`'s own rule and is
        // preserved here by passing the request's `capabilities` through UNCHANGED. A
        // default of the closed four written at this call site would read as a
        // convenience and would be a full grant handed to a widget that declared
        // nothing — the exact inversion CHANNEL-007 exists to prevent, made invisible by
        // living in a default argument.
        detail.connect = (request) =>
          buildGrant(services, request?.capabilities, request?.widgetName ?? 'This widget');
        event.stopPropagation();
      };
      root.addEventListener(HOST_EVENT_TYPE, listener);
      return () => root.removeEventListener(HOST_EVENT_TYPE, listener);
    },
  });
}
