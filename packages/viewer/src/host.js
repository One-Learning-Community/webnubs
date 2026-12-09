// The four host services, bound per widget.
//
// BINDING PER WIDGET IS THE WHOLE OF CRITERION 5'S GUARANTEE, and it is worth stating why
// this file is short. The context is looked up ONCE, at bind time, from an element the
// viewer itself created, and closed over. Every service the widget then holds already
// knows which widget it belongs to. There is no argument to supply an origin in, which
// means there is nothing to validate, which means there is nothing a validator can be
// mistaken about. TELEMETRY-020 forbids a widget carrying its parent, container, ancestry
// or position; TELEMETRY-021 makes the host derive them from the origin. A shared service
// object taking an origin parameter would satisfy the letter of both and would put the
// answer back in the widget's hands.
//
// THE RETURN CONTRACTS ARE PRESERVED EXACTLY, AND TWO OF THEM ARE ABSENCES.
// `packages/widget-base/src/default-host.js` lines 91-131 spell this out: the recording
// and announcement services have NO return statement at all and are not `async`.
// CHANNEL-017 requires `undefined` and LIFECYCLE-021 forbids a widget depending on a
// response — a resolved promise returned here for symmetry would satisfy both letters and
// would be an invitation to `await` one, and a widget that awaits telemetry has made it a
// blocking step of its own rendering. Writing no return at all, as against `return
// undefined`, is what stops a later edit acquiring a promise because it looked harmless.
// The two state services return the request-response results CHANNEL-013 defines.
//
// THE SCOPE ARGUMENT IS ACCEPTED AND IS NOT AUTHORITATIVE. `DeclarableServiceCalls` gives
// the state services a `scope` parameter, so it is kept — a widget written against the
// published contract passes one and its `value` must not land in the wrong position. But
// the scope the store is keyed by comes from the binding, never from the argument.
// ENVELOPE-013 already says the host supplies the instance component from its own
// placement context, and the same reasoning covers the other half: a widget whose
// `widgetId` were taken on trust could write into another widget's slot, which is a
// data-loss defect wearing the clothes of a parameter. A disagreement between the two is
// reported to the operator rather than swallowed, because a widget that believes it is
// somewhere else is a real fault whether it is hostile or merely stale.
//
// THIS FILE DOES NOT ATTENUATE THE SERVICES AGAINST A CAPABILITY DECLARATION AND MUST NOT
// LEARN TO. `packages/widget-base/src/grant.js` owns that, and CHANNEL-010's enforcement
// is structural there: the grant's own keys are the closed four, and every undeclared one
// is bound to a named thrower. A second implementation here would be a second thing to
// keep correct, and the one that drifted would be the one nobody was reading. The
// declaration itself arrives in the CONNECT REQUEST (CHANNEL-007), which happens when a
// widget asks — after this bind, which happens at mount — so there is nothing to
// attenuate against at the moment `bindFor` runs. An earlier change owns the discovery handshake and
// passes what `bindFor` returns straight to `buildGrant`.
//
// This module imports nothing. Every collaborator — the context table, the allocator, the
// announcer, the adapter, the recording sink, the logger — arrives as a construction
// argument, which is the same seam `origins.js`, `register.js` and `announce.js` all use
// and the reason none of them needs a global to be tested against.

/**
 * The failure code an over-budget write resolves with.
 *
 * Minted as CHANNEL-016's sixth member in an earlier change, by specification minor rather than
 * around one. It is emphatically not a reuse of `refused`, whose published meaning is
 * "the widget named a service it never declared" — permanent, and correctly answered by
 * never calling again. `budget` means the write was permitted, well-formed, and too
 * large, which a widget may reasonably answer by writing less. One code for both facts
 * forces a widget to retry a permanent refusal forever or abandon a write it could have
 * made fit, and STATE-014 exists to leave that decision with it.
 *
 * Written out rather than imported from `packages/widget-base/src/codes.js`. The viewer
 * does not depend on the widget substrate, and the value is one string pinned by the
 * parity test in that package against the specification text — an import would buy
 * agreement with the reference client where what is wanted is agreement with the
 * specification.
 */
const BUDGET_FAILURE = 'budget';

/**
 * Build the host services for one page.
 *
 * @param {object} options
 * @param {{lookup: (element: object) => object | undefined}} options.contextTable
 *   The origin-keyed table from `context.js`, already populated by the mount path.
 * @param {{admit: Function, commit: Function, report: Function}} options.allocator
 *   The ledger from `allocator.js`, constructed with the ADAPTER's declared capacity.
 * @param {{announce: (origin: unknown, text: unknown) => void}} options.announcer
 *   The single queue behind the page's one live region, from `announce.js`.
 * @param {object} [options.adapter] The telemetry and state adapter, when a platform was
 *   found. Its `recordEvent` takes exactly one argument — the event — because the context
 *   is not part of the vocabulary it projects onto, and its own content instance
 *   identifier came from the embedder at construction (ENVELOPE-013).
 * @param {(event: object, context: object) => void} options.sink The viewer's own
 *   attributed record: the event, and beside it the context this host derived.
 *
 *   REQUIRED, NOT OPTIONAL, AND THAT IS THE POINT. TELEMETRY-021 makes deriving the
 *   context the host's obligation; a host that derived it and had nowhere to put it would
 *   have computed the right answer and dropped it. The adapter cannot be that place — its
 *   recording call takes one argument by contract — so this is.
 * @param {(context: object) => void} [options.onOverBudget] Raise the learner-facing
 *   over-budget notice for one affected widget. An earlier change renders it; this file decides when.
 * @param {{error: Function}} [options.logger] Where the operator diagnostic goes.
 * @param {(value: unknown) => string} [options.serialise] How a state value becomes the
 *   payload the store will hold. The default is `JSON.stringify`, which is what makes the
 *   measured thing the transmitted thing (STATE-008).
 *
 *   THAT SENTENCE WAS ASPIRATIONAL UNTIL THE EARLIER CHANGE AND IS NOW TRUE, and what makes it true
 *   is that this is the ONLY encoding on the path. A widget hands `writeState` a JSON
 *   VALUE — which is what `DeclarableServiceCalls.writeState(scope, value: JsonValue)`
 *   always said — and this call turns it into the string that is measured, admitted and
 *   forwarded. Before that, `widgets/mcq` handed over a string it had already serialised,
 *   this call stringified it a second time, and the allocator therefore measured a
 *   doubly-escaped string roughly a third larger than the widget's own published table
 *   described. Three participants, three figures, none of them the stored bytes.
 *
 *   SO A WIDGET THAT SERIALISES BEFORE CALLING HAS BROKEN ITS OWN MEASUREMENTS, not this
 *   host's. Its string is measured here as a JSON string value — every `"` escaped, the
 *   whole thing quoted — so the bytes admitted against the budget are not the bytes any
 *   table it publishes describes. `packages/viewer/test/host-state-bytes.test.js` captures
 *   the string this produces at the real boundary and asserts it against
 *   `widgets/mcq/test/state-size.test.js`'s pinned figures, so the two cannot drift again
 *   without a test saying so.
 *
 *   This is still NOT the figure the store measures, and that gap is deliberate: the
 *   adapter frames the whole state map with its own braces and a quoted key per entry, and
 *   this host models none of it. See the store-refusal branch in `writeState` below and
 *   `allocator.js`'s header for why that coupling is refused rather than merely absent.
 * @returns {Readonly<{bindFor: (element: object) => Readonly<object>, affected: () => ReadonlyArray<string>}>}
 */
export function createHostServices({
  contextTable,
  allocator,
  announcer,
  adapter,
  sink,
  onOverBudget,
  logger = console,
  serialise = JSON.stringify,
}) {
  if (typeof sink !== 'function') {
    throw new TypeError(
      'The host services need a recording sink. The context this host derives per ' +
        'TELEMETRY-021 has to land somewhere, and the adapter cannot be it — its recording ' +
        'call takes the event alone. A host with nowhere to put the attribution has ' +
        'computed the right answer and thrown it away.',
    );
  }

  /**
   * The widgets currently over budget.
   *
   * A `Set` of identifiers rather than a boolean, because UI-SPEC V-1 makes the notice ONE
   * banner per page listing every affected widget rather than a stack of banners. It is
   * also what makes the notice raise once per CONDITION rather than once per rejected
   * write: a widget already in this set is already named on the banner, so a second
   * refusal from it changes nothing a learner would see, and re-raising would move focus
   * and re-announce for a fact already on screen.
   *
   * @type {Set<string>}
   */
  const overBudget = new Set();

  /**
   * Build the services one widget holds.
   *
   * @param {object} element The widget element, which is also the context table's key.
   * @returns {Readonly<object>} A frozen object literal of bound functions, in the shape
   *   `channel.js:279` establishes: the collaborators stay closed over and what leaves is
   *   a set of operations, never a handle on the seam.
   */
  function bindFor(element) {
    // ONCE, HERE, AND NEVER AGAIN. Looking the context up per call would mean every call
    // depended on the table still holding the entry, so a widget torn down mid-flight
    // would start recording events attributed to nowhere. Closing over it also means the
    // origin is not reachable from any argument.
    const context = contextTable.lookup(element);

    if (context === undefined) {
      throw new Error(
        'A widget was bound before its context was registered. The context is the ' +
          'origin every one of these services is attributed to (TELEMETRY-021), and a ' +
          'binding without one would record events belonging to no widget in particular ' +
          'for the rest of the page. Register at mount, then bind.',
      );
    }

    /** The scope the store is keyed by: the tuple, derived, never taken on trust. */
    const boundScope = Object.freeze({
      contentInstanceId: context.contentInstanceId,
      widgetId: context.widgetId,
    });

    /**
     * Report a widget asking for a scope that is not its own.
     *
     * Not refused, and not honoured either — the call proceeds against the bound scope.
     * Refusing would break a widget that passed a stale identifier through no fault of a
     * learner's; honouring would let one widget read or overwrite another's work. The
     * third option is the one taken: do the right thing and tell the operator, who is the
     * only party who can fix a widget that has the wrong idea about where it is.
     *
     * @param {unknown} scope
     * @param {string} operation
     */
    function reportScopeDisagreement(scope, operation) {
      const asked = scope === null || typeof scope !== 'object' ? undefined : scope.widgetId;
      if (asked === undefined || asked === context.widgetId) return;
      logger.error(
        `[viewer] widget "${context.widgetId}" called ${operation} for widget ` +
          `"${String(asked)}". The call was made against its own scope. A host that ` +
          'honoured the argument would let one widget read or overwrite another’s ' +
          'learner state (ENVELOPE-011, ENVELOPE-012).',
      );
    }

    return Object.freeze({
      /**
       * Read this widget's stored state.
       *
       * @param {unknown} [scope] Accepted for shape compatibility, reported when it
       *   disagrees with the binding, never authoritative. See this file's header.
       * @returns {Promise<object>}
       */
      async readState(scope) {
        reportScopeDisagreement(scope, 'readState');
        if (adapter === undefined) return { ok: true, found: false, value: undefined };
        return adapter.readState(boundScope);
      },

      /**
       * Write this widget's state, or refuse it whole.
       *
       * THE REFUSAL PATH SENDS THREE DIFFERENT FACTS TO THREE DIFFERENT AUDIENCES, and
       * getting any one of them the wrong way round is the failure this split
       * exists to prevent.
       *
       * ALL THREE ARE PRODUCED WHICHEVER PARTICIPANT DETECTED THE OVERAGE. There are two:
       * this host's own allocator, which refuses admission across the widgets on the page,
       * and the store, which refuses a write this host admitted because it measures its
       * own framing and its own per-entry key overhead. STATE-014's code is the same fact
       * either way, so the condition has one raise path rather than one per participant —
       * the operator diagnostic differs between them, and only so that a support ticket
       * can be routed to the participant that actually refused:
       *
       *   the widget    a typed failure carrying the `budget` code and NOTHING ELSE. Not
       *                 the ledger, not another widget's consumption, not even its own
       *                 share — STATE-013 forbids a widget assuming a share of the budget,
       *                 and handing it the totals is an invitation to compute one.
       *   the operator  the allocator's whole report on the console: every widget's
       *                 committed bytes largest first, the host's own bookkeeping, this
       *                 write's size, the declared capacity and where that capacity came
       *                 from (STATE-018). This is what routes the support ticket to the
       *                 widget that is actually consuming the space rather than to the one
       *                 that happened to write last.
       *   the learner   a request to render one sentence naming this widget by its
       *                 authored title, with no numbers in it at all (UI-SPEC C-2). A
       *                 learner cannot act on "4,312 of 4,096 bytes"; they can act on
       *                 knowing the answer they just gave is not saved.
       *
       * NOTHING IS SHORTENED ON ANY PATH. STATE-016 forbids trimming to fit and STATE-017
       * forbids a partial commit; the two are the same data loss in different clothes.
       * Refusal is the only outcome of a write that does not fit.
       *
       * @param {unknown} scope Accepted, reported on disagreement, not authoritative.
       * @param {unknown} value The learner state to store.
       * @returns {Promise<object>}
       */
      async writeState(scope, value) {
        reportScopeDisagreement(scope, 'writeState');

        /** @type {string} */
        let serialised;
        try {
          serialised = serialise(value);
        } catch (error) {
          // A value that cannot cross the transport is `payload`, not `budget`. The two
          // are different faults with different fixes and a widget branches on the code.
          logger.error(
            `[viewer] learner state for "${context.widgetId}" could not be serialised: ` +
              `${error instanceof Error ? error.message : 'unknown'}`,
          );
          return { ok: false, code: 'payload' };
        }

        const decision = allocator.admit(context.widgetId, serialised);

        if (!decision.admitted) {
          logger.error(
            `[viewer] learner state for "${context.widgetId}" was refused: the attempt ` +
              'would exceed the store’s declared capacity. Nothing was written and ' +
              'nothing was shortened (STATE-016, STATE-017).',
            allocator.report(decision),
          );

          // ONCE PER CONDITION, NOT ONCE PER REJECTED WRITE. A widget already named on the
          // banner gains nothing from being named again, and re-raising would take focus
          // and re-announce a fact already on the page (UI-SPEC Surface 1).
          if (!overBudget.has(context.widgetId)) {
            overBudget.add(context.widgetId);
            onOverBudget?.(context);
          }

          // The typed code, alone. No ledger, no totals, no share.
          return { ok: false, code: BUDGET_FAILURE };
        }

        if (adapter === undefined) {
          // No platform, so nothing was stored — and therefore nothing enters the ledger.
          // Reporting `ok` here would be STATE-015's forbidden success for an uncommitted
          // write; the honest answer is that the transport is not there.
          return { ok: false, code: 'transport' };
        }

        const result = await adapter.writeState(boundScope, value);

        // THE LEDGER RECORDS ONLY WHAT THE STORE ACCEPTED. The adapter enforces its own
        // limit after this one — the viewer allocates across widgets, the adapter answers
        // for the store — so an admission here is not a commitment there. Ledgering a
        // write the adapter refused is exactly the drift that makes the operator report
        // fiction at the one moment it is read.
        if (result?.ok === true) {
          allocator.commit(context.widgetId, decision, context.title);
          // The widget is storing again, so it comes off the banner's list. Leaving it on
          // would show a learner a warning about work that has since been saved.
          overBudget.delete(context.widgetId);
          return result;
        }

        // THE SECOND REFUSAL PATH, AND IT IS THE ONE THAT FIRES FIRST. The store measures
        // the whole serialised map — its own framing and a quoted key per entry — and this
        // host's ledger models neither, because modelling them would mean the viewer knew
        // the adapter's encoding, which is the coupling `allocator.js`'s header refuses.
        // The store's number is therefore the larger one for every non-empty map, so at
        // the capacity boundary the allocator admits and the store refuses. A condition
        // reachable only from the branch above is a condition a learner effectively never
        // sees, which is the whole of the defect this branch answers.
        //
        // KEYED ON THE CODE AND NOT ON `!ok`. `transport` and `payload` are different
        // faults with different fixes, and the over-budget sentence would actively
        // misdescribe either one to a learner.
        if (result?.code === BUDGET_FAILURE) {
          logger.error(
            `[viewer] the store refused learner state for "${context.widgetId}" after ` +
              'this host admitted it. The store measures its own framing and its own ' +
              'per-entry key overhead, which this host’s ledger does not model. Nothing ' +
              'was written and nothing was shortened (STATE-016, STATE-017).',
            // The same report the allocator branch emits, so an operator reads one format
            // on both paths. Its `rejectedWrite.shortfallBytes` is `0` here and that is
            // the fact rather than a defect: this host genuinely saw no shortfall, which
            // is what says the two participants disagreed.
            allocator.report(decision),
          );

          // ONCE PER CONDITION, NOT ONCE PER REJECTED WRITE. A widget already named on the
          // banner gains nothing from being named again, and re-raising would take focus
          // and re-announce a fact already on the page (UI-SPEC Surface 1).
          if (!overBudget.has(context.widgetId)) {
            overBudget.add(context.widgetId);
            onOverBudget?.(context);
          }
        }

        // NOTHING IS COMMITTED ON THIS PATH AND NOTHING IS ATTACHED TO THE ANSWER.
        // STATE-017 makes a write that cannot be committed in full not committed at all,
        // and the ledger is the operator report's only source — an entry with nothing
        // behind it makes the report fiction at the one moment somebody is reading it.
        // The widget receives the adapter's own typed failure, unchanged.
        return result;
      },

      /**
       * Record a telemetry event.
       *
       * ONE PARAMETER AND IT IS THE WHOLE EVENT. There is no second parameter and its
       * absence is the guarantee rather than an omission — see this file's header.
       *
       * THE EVENT IS PASSED ON UNCHANGED AND THE CONTEXT TRAVELS BESIDE IT. Merging the
       * two would produce a telemetry payload carrying a widget's position, assembled by
       * the host — the field TELEMETRY-020 forbids, arriving one layer later than every
       * check aimed at the widget is looking.
       *
       * NO RETURN STATEMENT, AND NOT `async`. CHANNEL-017 and LIFECYCLE-021; see the
       * header.
       *
       * @param {object} event
       */
      recordEvent(event) {
        // The viewer's own attributed record, always. This is where TELEMETRY-021's
        // derivation actually lands.
        sink(event, context);

        // REPEATED IDENTICAL EVENTS ARE PASSED THROUGH. TELEMETRY-024/025 make two
        // identical events two events; deciding they are duplicates is not the host's
        // call, and a host that de-duplicated would silently delete a learner answering
        // the same way twice.
        adapter?.recordEvent(event);
      },

      /**
       * Announce through the page's single live region.
       *
       * ONE PARAMETER. The origin the announcer's per-origin fairness rule works on is
       * the element, closed over — so a flooding widget loses its own oldest entries and
       * never another widget's, and it cannot claim to be another widget in order to
       * spend their share.
       *
       * NO RETURN STATEMENT, AND NOT `async`, under LIFECYCLE-022.
       *
       * @param {unknown} text
       */
      announce(text) {
        announcer.announce(element, text);
      },
    });
  }

  return Object.freeze({
    bindFor,

    /**
     * The widgets currently over budget, in the order they became so.
     *
     * UI-SPEC V-1's banner names every one of them in a single list. Exposed so that
     * An earlier change can render the list rather than accumulate its own copy of a set this file
     * already maintains — two copies of one fact is two things to keep in step.
     *
     * @returns {ReadonlyArray<string>}
     */
    affected: () => Object.freeze([...overBudget]),
  });
}
