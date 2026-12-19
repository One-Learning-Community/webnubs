// The allocation ledger: what each widget is actually storing, and whether the next write
// fits.
//
// STATE-012 makes the learner-state budget a whole-attempt total shared by every widget
// together with the host's own bookkeeping, and its rationale names the consequence in
// one sentence: the host "is the only participant that knows how many widgets are on the
// page, how much each is currently storing, and how much of the total its own bookkeeping
// consumes." That makes the host the ALLOCATOR. A viewer that keeps no ledger is not a
// conformant one, and it is also the viewer that can only ever name the widget that
// happened to write last — which is exactly why `04-UI-SPEC.md` recorded the attribution
// question as unresolved. The question dissolves the moment the ledger exists.
//
// THE CAPACITY ARRIVES FROM THE ADAPTER AND THIS FILE HOLDS NO NUMBER OF ITS OWN. That is
// the first half of the design and it is what makes STATE-011 compliance
// structural rather than remembered: STATE-011 forbids refusing a payload solely for
// exceeding 4,096 encoded bytes where the store it writes to accepts more, and a viewer
// with a constant to clamp to is one line away from doing precisely that. There is no
// constant here to clamp to. The number is a construction argument, its provenance
// travels beside it, and both come from whichever adapter this page is running.
//
// THE PROVENANCE IS NOT DECORATION. STATE-018 requires an operator to be able to observe
// a failed write, and an operator reading a refusal needs to know whether the capacity it
// was measured against is a verified figure or a conservative default nobody has checked
// against a real platform. Those two refusals call for opposite responses — one is a real
// limit and the other is a configuration somebody should raise — and a report that cannot
// tell them apart routes half its support tickets to the wrong place.
//
// THIS FILE DOES NOT ENUMERATE THE PROVENANCE VALUES, AND THAT IS DELIBERATE. The strings
// belong to the adapter that declared the capacity. Listing them here would mean the
// viewer knew which adapters exist, which is the coupling every construction-argument
// seam in this package is built to avoid; the viewer carries the value through to the
// report without reading it.
//
// THERE IS NO PATH HERE THAT SHORTENS A PAYLOAD. STATE-016 forbids trimming to fit and
// STATE-017 forbids committing part of a write; the two are the same data loss wearing
// different clothes. `measureStateBytes` reports numbers and booleans and deliberately
// exposes no string field so that the "make it fit" helper does not exist to be reached
// for, and this module must not become one. Refusal is the only outcome of a write that
// does not fit, and a refused write never enters the ledger — because a write that cannot
// be committed in full has not been committed at all.
//
// THE HOST'S OWN BOOKKEEPING ARRIVES THE SAME WAY, AND IT IS A CALLABLE RATHER THAN A
// VALUE. STATE-012 puts the host's own framing inside the same whole-attempt total as the
// widgets' payloads, so an allocator that ignores it admits writes the store will then
// refuse — which is not a theoretical gap: it is the condition `host.js`'s store-refusal
// branch exists to put in front of a learner, and until the seam below was wired no
// application supplied the number at all.
//
// The number cannot be a constant, and that is the whole reason for the shape. An adapter's
// framing is a function of WHICH widgets are present and HOW LONG their identifiers are —
// a quoted key and a separator per entry, for the store this repository ships — and
// ENVELOPE-007 bounds no widgetId length. Any constant is therefore wrong for some
// conformant attempt, and wrong in the direction that admits a write the store refuses. So
// the adapter is asked, per decision, about the entries the record would actually hold.
//
// A NUMBER IS STILL ACCEPTED, AND STILL DEFAULTS TO ZERO. A host that stores nothing of its
// own has nothing to declare, every call site that predates this seam keeps working
// unchanged, and the admit-then-refuse window stays open for an adapter that declares
// nothing — which is correct, because for that adapter the viewer genuinely does not know.
//
// AND THIS FILE STILL INTERPRETS NOTHING. It calls what the adapter supplied and carries
// the answer to the ledger and to the report, exactly as it already does for the capacity
// and the capacity's provenance. It does not know what the number is made of, it does not
// know which adapters exist, and it must not learn: `packages/viewer/test/
// host-state-bytes.test.js` scans this file's code for identifier shapes that would mean it
// had started modelling a store's encoding, and that scan is the mechanism rather than this
// paragraph.
//
// This module imports `measureStateBytes` from the shared protocol types and nothing
// else. It counts no bytes of its own: a widget author, an adapter author and this
// allocator all have to get the same number for a budget to mean anything, and one
// implementation is how that is guaranteed rather than hoped for.

import { measureStateBytes } from '@webnubs/protocol-types/state';

/**
 * An admission decision.
 *
 * Every field is a number, a boolean or a provenance string. There is no payload field
 * and no shortened-payload field, for the reason {@link measureStateBytes}'s own result
 * type gives: a decision that could hand back a smaller payload would be a trimming
 * affordance, and the requirement is that no such affordance exists anywhere in the path.
 *
 * @typedef {object} AdmissionDecision
 * @property {boolean} admitted Whether the write may be committed in full.
 * @property {string} widgetId Which widget asked.
 * @property {number} bytes The candidate payload's own size, in encoded UTF-8 bytes
 *   (STATE-008), never characters (STATE-009).
 * @property {number} otherCommittedBytes What every OTHER widget is currently storing.
 *   The candidate's own previous entry is excluded, because a second write replaces a
 *   widget's stored value rather than adding to it.
 * @property {number} hostBookkeepingBytes The host's own bookkeeping within the same total,
 *   as the adapter declared it for the record this write would produce.
 * @property {number} attemptTotalBytes What the whole attempt would measure if this write
 *   were committed. This is the number compared against the capacity, because STATE-012
 *   makes the budget a whole-attempt total rather than a per-widget allowance.
 * @property {number} capacityBytes The capacity, exactly as the adapter declared it.
 * @property {string} capacityProvenance Where that capacity came from (STATE-018).
 * @property {number} shortfallBytes How many encoded bytes over the capacity the attempt
 *   would be; `0` when the write is admitted. It is what the write was short by — not an
 *   instruction for how much to cut, which is why nothing consumes it as one.
 */

/**
 * Build an allocator over one attempt.
 *
 * @param {object} options
 * @param {number} options.capacityBytes The store's capacity in encoded bytes, declared
 *   by the adapter. Passed through untouched: see this file's header.
 * @param {string} options.capacityProvenance Where the capacity came from, as the adapter
 *   labelled it. Carried, never interpreted.
 * @param {number | ((entries: ReadonlyArray<{widgetId: string, bytes: number}>) => number)}
 *   [options.hostBookkeepingBytes] What the host's own framing costs within the same total
 *   (STATE-012). Defaults to `0` for a host that stores nothing of its own; a host that does
 *   must declare it, or its ledger's arithmetic will not add up to what the store actually
 *   holds. A FUNCTION is the shape an adapter should supply: it is handed the entries the
 *   record would hold if the write under consideration were committed — the candidate
 *   included, the candidate's own previous entry replaced rather than added, a released
 *   widget absent — and returns a whole number of encoded bytes. A plain number is still
 *   accepted for a host whose framing genuinely is constant. See this file's header.
 * @returns {Readonly<{
 *   admit: (widgetId: string, serialised: string) => AdmissionDecision,
 *   commit: (widgetId: string, decision: AdmissionDecision, title?: string | null) => void,
 *   release: (widgetId: string) => boolean,
 *   ledger: () => ReadonlyArray<{widgetId: string, title: string | null, bytes: number}>,
 *   committedBytes: () => number,
 *   report: (rejection?: AdmissionDecision) => object,
 * }>}
 */
export function createAllocator({ capacityBytes, capacityProvenance, hostBookkeepingBytes = 0 }) {
  if (!Number.isInteger(capacityBytes) || capacityBytes <= 0) {
    throw new TypeError(
      'The allocator needs a positive integer capacity in encoded bytes, declared by the ' +
        'adapter. There is no default here on purpose: a viewer with a capacity of its ' +
        'own would be clamping the store to a number the store never agreed to ' +
        '(STATE-011).',
    );
  }
  if (typeof capacityProvenance !== 'string' || capacityProvenance.length === 0) {
    throw new TypeError(
      'The allocator needs the capacity’s provenance beside it (STATE-018). Without ' +
        'it an administrator reading a refusal cannot tell a conservative default from a ' +
        'verified limit, and those two call for opposite responses.',
    );
  }
  const bookkeepingIsCallable = typeof hostBookkeepingBytes === 'function';
  if (!bookkeepingIsCallable && (!Number.isInteger(hostBookkeepingBytes) || hostBookkeepingBytes < 0)) {
    throw new TypeError(
      'Host bookkeeping must be a whole number of encoded bytes, or zero, or a function ' +
        'the adapter supplies that returns one. It cannot be a constant this file holds: ' +
        'the framing a store adds depends on which widgets are present and how long their ' +
        'identifiers are, and ENVELOPE-007 bounds neither.',
    );
  }

  /**
   * Ask the adapter what its framing costs for a given set of entries, and check the answer.
   *
   * THE ANSWER IS GUARDED AND THE CONSTRUCTION IS NOT, because a callable cannot be checked
   * before it is called. A fractional or negative figure would make this ledger's arithmetic
   * disagree with the store's without anything saying so — and the disagreement is silent in
   * the direction that admits a write the store then refuses, which is a learner losing work.
   * It throws rather than resolving, on the same distinction `commit` draws: a viewer wired
   * to an adapter that answers nonsense is a programming mistake, discoverable before a
   * learner ever sees it, and one that resolved quietly would be one nobody found.
   *
   * @param {ReadonlyArray<{widgetId: string, bytes: number}>} entries
   * @returns {number}
   */
  function bookkeepingFor(entries, hostRecord) {
    if (!bookkeepingIsCallable) return hostBookkeepingBytes;

    // CARRIED, NEVER INTERPRETED. What the number is made of is the adapter's business; this
    // file only checks that it is a number of bytes at all.
    //
    // THE HOST RECORD IS A FLAG AND NEVER AN ENTRY. It has no widgetId, and an adapter that
    // framed it as one would key it in the store under a name some widget could also carry.
    const declared = hostBookkeepingBytes(entries, Object.freeze({ hostRecord }));
    if (!Number.isInteger(declared) || declared < 0) {
      throw new TypeError(
        `The adapter declared its host bookkeeping as ${String(declared)}, which is not a ` +
          'whole number of encoded bytes. The allocator admits writes against this figure, ' +
          'so a number it cannot add would make every later decision wrong without saying so.',
      );
    }
    return declared;
  }

  /**
   * Widget identifier to what that widget has COMMITTED.
   *
   * A `Map` rather than an object: the key is a `widgetId`, which arrives in the content
   * envelope and is therefore data from outside this process. `channel.js` lines 66-74
   * give the rule and the reason — a lookup for `__proto__` on a `Map` is a miss, on an
   * object it is a hit.
   *
   * COMMITTED ONLY. A rejected write never appears here. That is not a convention this
   * file keeps by remembering: `commit` refuses a decision that was not admitted, so the
   * ledger has no entry point a refused write could arrive through.
   *
   * @type {Map<string, {title: string | null, bytes: number}>}
   */
  const committed = new Map();

  /**
   * The host's own record (the container-result design): what the viewer observed, kept so a
   * reload rebuilds aggregates and gates. Measured against the same whole-attempt total as
   * every widget's state (STATE-012 counts "the host's own bookkeeping"), held apart from
   * `committed` because it belongs to no widget and must never appear in the per-widget
   * ledger an operator reads. `null` while the store holds none.
   *
   * @type {number | null}
   */
  let hostRecordBytes = null;

  /**
   * What every widget except one is currently storing.
   *
   * The exclusion is the replace-not-accumulate rule made arithmetic. A widget writing a
   * second time is replacing its stored value, so its old bytes are about to stop
   * existing and must not be counted against the new write. Counting them would refuse
   * writes that fit, and would do it more the longer a learner worked.
   *
   * @param {string} exceptWidgetId
   * @returns {number}
   */
  function committedExcept(exceptWidgetId) {
    let total = 0;
    for (const [widgetId, entry] of committed) {
      if (widgetId !== exceptWidgetId) total += entry.bytes;
    }
    return total + (hostRecordBytes ?? 0);
  }

  /**
   * Decide whether a serialised payload may be committed in full.
   *
   * The measurement is the shared one, handed the ADAPTER's declared capacity — that call
   * is the whole of Resolution 1 part 1, and `measureStateBytes`'s own docstring already
   * anticipates it. The admission arithmetic is then this module's own job and is
   * separate on purpose: byte counting is a thing every participant must do identically,
   * and allocation is a thing only the host does at all.
   *
   * Nothing is written, nothing is stored, and nothing is shortened. A caller that wants
   * the write recorded calls {@link commit} with the decision.
   *
   * @param {string} widgetId
   * @param {string} serialised The payload exactly as the adapter will transmit it, so
   *   that the thing measured is the thing stored (STATE-008).
   * @returns {AdmissionDecision}
   */
  function admit(widgetId, serialised) {
    if (typeof widgetId !== 'string' || widgetId.length === 0) {
      throw new TypeError('An admission needs the widget identifier it is being made for.');
    }
    if (typeof serialised !== 'string') {
      throw new TypeError(
        'An admission measures the serialised payload as a string, because that is what ' +
          'reaches the store. Measuring anything earlier measures a different thing ' +
          '(STATE-008).',
      );
    }

    const measurement = measureStateBytes(serialised, capacityBytes);
    const otherCommittedBytes = committedExcept(widgetId);

    // THE RECORD THAT WOULD EXIST, NOT THE ONE THAT DOES. The adapter is asked about the set
    // including this candidate, because the framing this write adds is the framing of the
    // entry it is about to create — an adapter asked about the current set would omit exactly
    // that, and the allocator would admit a write short by one key's worth. The candidate's
    // own previous entry is replaced rather than added, for the same reason
    // `committedExcept` exists: the store replaces, so a record carrying both never exists.
    const wouldHold = [
      ...[...committed]
        .filter(([otherId]) => otherId !== widgetId)
        .map(([otherId, entry]) => Object.freeze({ widgetId: otherId, bytes: entry.bytes })),
      Object.freeze({ widgetId, bytes: measurement.bytes }),
    ];
    const declaredBookkeepingBytes = bookkeepingFor(Object.freeze(wouldHold), hostRecordBytes !== null);

    const attemptTotalBytes = measurement.bytes + otherCommittedBytes + declaredBookkeepingBytes;
    const admitted = attemptTotalBytes <= capacityBytes;

    return Object.freeze({
      admitted,
      widgetId,
      bytes: measurement.bytes,
      otherCommittedBytes,
      hostBookkeepingBytes: declaredBookkeepingBytes,
      attemptTotalBytes,
      capacityBytes,
      capacityProvenance,
      shortfallBytes: admitted ? 0 : attemptTotalBytes - capacityBytes,
    });
  }

  /**
   * Record a committed write in the ledger.
   *
   * REFUSES A DECISION THAT WAS NOT ADMITTED, AND THROWS RATHER THAN RETURNING. This is
   * the same distinction `grant.js` draws: a genuine runtime condition resolves with a
   * typed failure a caller is expected to handle, but committing a write the allocator
   * refused is a programming mistake in the viewer, discoverable before a learner ever
   * sees it, and one that resolved quietly would be one nobody found. It is also what
   * makes "a rejected write never enters the ledger" a property of the code rather than a
   * rule somebody has to keep.
   *
   * Recording REPLACES rather than accumulates, matching what the store does.
   *
   * @param {string} widgetId
   * @param {AdmissionDecision} decision The decision {@link admit} returned for this
   *   write. Passed back rather than re-measured, so the number in the ledger is the same
   *   number the admission was made on and the two cannot drift.
   * @param {string | null} [title] The widget's authored title, for the operator report.
   *   `null` when the content envelope declared none — never the resolved tag name, which
   *   MODULE-019 makes non-contractual and which names nothing an operator would
   *   recognise.
   * @returns {void}
   */
  function commit(widgetId, decision, title = null) {
    if (decision?.admitted !== true) {
      throw new Error(
        `A write for "${String(widgetId)}" was passed to the ledger without having been ` +
          'admitted. STATE-017 makes a write that cannot be committed in full not ' +
          'committed at all, so there is no ledger entry for it to have — and a ledger ' +
          'that recorded one would report storage the store does not hold.',
      );
    }
    if (decision.widgetId !== widgetId) {
      throw new Error(
        `A decision made for "${decision.widgetId}" was committed against ` +
          `"${String(widgetId)}". The ledger would then attribute one widget’s bytes ` +
          'to another, which is the attribution failure this whole module exists to make ' +
          'impossible.',
      );
    }

    committed.set(widgetId, {
      title: typeof title === 'string' && title.length > 0 ? title : null,
      bytes: decision.bytes,
    });
  }

  /**
   * Forget a widget's committed bytes, on teardown.
   *
   * A torn-down widget is no longer storing anything for this attempt, and a ledger that
   * kept its entry would refuse later writes against space that is free. The other half
   * of the same rule as replace-not-accumulate.
   *
   * @param {string} widgetId
   * @returns {boolean} Whether there was an entry to forget.
   */
  function release(widgetId) {
    return committed.delete(widgetId);
  }

  /**
   * The whole ledger, largest consumer first.
   *
   * Sorted descending by bytes because the first row is the answer to the question an
   * operator is actually asking — which widget is using the space — and a table they have
   * to scan is a table they read the top of and stop. Ties break on the widget identifier
   * so the order is stable across reads rather than dependent on insertion.
   *
   * @returns {ReadonlyArray<{widgetId: string, title: string | null, bytes: number}>}
   */
  function ledger() {
    const rows = [...committed].map(([widgetId, entry]) =>
      Object.freeze({ widgetId, title: entry.title, bytes: entry.bytes }),
    );
    rows.sort((a, b) => b.bytes - a.bytes || (a.widgetId < b.widgetId ? -1 : 1));
    return Object.freeze(rows);
  }

  /**
   * Admit the host's own record, on {@link admit}'s terms: the candidate replaces any record
   * already committed, so the previous one is not counted beside it.
   *
   * @param {string} serialised The record exactly as it will reach the store.
   * @returns {Readonly<object>} A decision of `admit`'s shape whose `widgetId` is `null`.
   */
  function admitHostRecord(serialised) {
    if (typeof serialised !== 'string') {
      throw new TypeError('The host record is measured as the string that reaches the store (STATE-008).');
    }
    const measurement = measureStateBytes(serialised, capacityBytes);
    let otherCommittedBytes = 0;
    for (const entry of committed.values()) otherCommittedBytes += entry.bytes;
    const entries = [...committed].map(([widgetId, entry]) =>
      Object.freeze({ widgetId, bytes: entry.bytes }),
    );
    const declaredBookkeepingBytes = bookkeepingFor(Object.freeze(entries), true);
    const attemptTotalBytes = measurement.bytes + otherCommittedBytes + declaredBookkeepingBytes;
    const admitted = attemptTotalBytes <= capacityBytes;
    return Object.freeze({
      admitted,
      widgetId: null,
      hostRecord: true,
      bytes: measurement.bytes,
      otherCommittedBytes,
      hostBookkeepingBytes: declaredBookkeepingBytes,
      attemptTotalBytes,
      capacityBytes,
      capacityProvenance,
      shortfallBytes: admitted ? 0 : attemptTotalBytes - capacityBytes,
    });
  }

  /**
   * Record that the store accepted the host record a decision admitted.
   *
   * @param {Readonly<object>} decision From {@link admitHostRecord}.
   * @returns {void}
   */
  function commitHostRecord(decision) {
    if (decision?.admitted !== true || decision.hostRecord !== true) {
      throw new Error(
        'The host record was committed without an admission made for it. A ledger that ' +
          'recorded it would report storage the store does not hold (STATE-017).',
      );
    }
    hostRecordBytes = decision.bytes;
  }

  /** @returns {number} Everything committed (every widget's state and the host's record), excluding framing. */
  function committedBytes() {
    let total = 0;
    for (const entry of committed.values()) total += entry.bytes;
    return total + (hostRecordBytes ?? 0);
  }

  /**
   * The operator diagnostic (STATE-018).
   *
   * Structured rather than pre-formatted, so the numbers can be asserted exactly rather
   * than matched out of a sentence, and so the caller decides how a console renders it.
   *
   * NOTHING HERE IS LEARNER-FACING AND NOTHING HERE REACHES A WIDGET. C-2 puts the
   * numbers in the console because a learner cannot act on a byte count, and STATE-013
   * forbids a widget assuming a share of the budget — handing a widget the totals is an
   * invitation to compute one.
   *
   * @param {AdmissionDecision} [rejection] The refused write this report is about. Absent
   *   when the report is being read for its own sake rather than after a refusal.
   * @returns {object}
   */
  function report(rejection) {
    return Object.freeze({
      capacityBytes,
      // Beside the number, always. See the header.
      capacityProvenance,
      // THE CURRENTLY COMMITTED SET, WITH NO CANDIDATE. This report is the operator's view of
      // what the store holds right now, so `committedBytes + hostBookkeepingBytes` can be
      // checked directly against the store. Asking about a hypothetical entry here would make
      // the report describe a record nobody wrote, at the one moment somebody believes it.
      hostBookkeepingBytes: bookkeepingFor(
        Object.freeze(
          [...committed].map(([widgetId, entry]) =>
            Object.freeze({ widgetId, bytes: entry.bytes }),
          ),
        ),
        hostRecordBytes !== null,
      ),
      committedBytes: committedBytes(),
      hostRecordBytes,
      ledger: ledger(),
      rejectedWrite:
        rejection === undefined
          ? null
          : Object.freeze({
              widgetId: rejection.widgetId,
              ...(rejection.hostRecord === true ? { hostRecord: true } : {}),
              bytes: rejection.bytes,
              attemptTotalBytes: rejection.attemptTotalBytes,
              shortfallBytes: rejection.shortfallBytes,
            }),
    });
  }

  return Object.freeze({
    admit,
    commit,
    release,
    ledger,
    committedBytes,
    report,
    admitHostRecord,
    commitHostRecord,
  });
}
