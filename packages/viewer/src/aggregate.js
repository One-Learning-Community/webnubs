// The host's aggregate ledger: the children's most recent scored results, per container,
// and the one number a container renders and did not compute.
//
// CONTAINER-009 and CONTAINER-010 put the arithmetic here and forbid a container
// performing it. That split is the whole reason this file exists as a module of its own
// rather than as a few lines inside the sink: the score model an institution has to audit
// should be readable in one place, and changing it must not mean republishing a widget.
//
// THIS MODULE HAS NO IMPORTS, NO DOM, AND NO CLOCK. Every input arrives as an argument,
// exactly as `context.js` and `host.js` argue for themselves, which is what lets it be
// driven under Node against plain objects while the browser tier drives it with a real
// viewer. It does not know what an element is and it never writes one.
//
// ── THE TRIGGER SET IS TWO VERBS, AND IT WIDENED BECAUSE THE SPECIFICATION DID ──
//
// CONTAINER-013 now reads: a host "MUST recompute a container's aggregate score on every
// `result.scored` and every `result.unscored` event emitted by one of that container's
// children". It named the scored event alone when this file was first written, and a later
// minor of `09-container.md` amended it — naming the change as an amendment rather than
// absorbing it, and stating the compatibility cost inside the record: "A host built to the
// original text recomputes on one verb where this text obliges two, so what a conformant host
// does has changed under an identifier that did not."
//
// The order is worth recording, because this file is where it would have been easy to get
// backwards. The one-verb implementation shipped first and REFUSED to widen; that refusal was
// the recorded gap; the minor read the gap and answered it; and only then did the second verb
// arrive here. Widening the switch first and writing the specification to match afterwards is
// the inversion RESEARCH.md's Pitfall 5 names, and it is the thing that did not happen.
//
// The widening is not cosmetic. A recompute triggered by `result.unscored` changes a number
// rather than repeating one, because §4.4's CONTAINER-031 removes a child the
// unattempted-child policy had been counting. The two are one answer written as two records.
//
// ── WHY AN ABSENT AGGREGATE CARRIES NO NUMERIC KEY AT ALL ──
//
// See {@link ABSENT}. This is the one place in the file where a departure from
// `context.js`'s `title: null` reasoning is deliberate rather than accidental, and it is
// argued there rather than here so that the argument sits on the constant it constrains.
//
// ── THIS LAYER PRODUCES A NUMBER AND NEVER A PRESENTATION OF ONE ──
//
// The scored arm carries exactly one numeric member and it is the unrounded aggregate.
// Turning 0.625 into `63%` is a decision about what a learner should READ, and UI-SPEC AG-4
// makes it one with a rule attached: a value strictly above 0 never renders `0%` and a value
// strictly below 1 never renders `100%`. That rule can only be obeyed by whoever still holds
// the unrounded value, so rounding here would destroy the input the rule needs — which is
// CONTAINER-015's own failure moved one layer up, a container with a real score telling a
// learner it has none. The rounding lives in the readout, in
// `widgets/container/src/index.js`, and this file has no rounding call in it at all.
//
// This is a reversal of what the first cut of this file shipped, and the reversal was a developer
// decision rather than an implementer's preference: that cut read CONTAINER-010 as putting
// every arithmetic operation over a container's children on the host, including the last
// one. CONTAINER-010 forbids a container computing an aggregate OF ITS CHILDREN; rounding a
// scalar the host already computed reaches for no child at all, and UI-SPEC AG-1's own
// prohibition is precisely "no `/`, no `reduce`, no accumulation over children", none of
// which a percent conversion performs.
//
// ── WHAT IS NOT HERE YET, AND WHERE IT COMES IN ──
//
//   gating (`CONTAINER-018`–`CONTAINER-022`)  a later change. The observable-aspect set is
//       closed at `attempted`, `responded` and `complete` (D-09) and nothing here reads it.

import { CONTAINER_STRUCTURE_NOTICE } from './container-plan.js';

/**
 * The absent arm of the aggregate, frozen once at module scope.
 *
 * ── IT CARRIES NO NUMERIC KEY UNDER ANY VALUE. NOT `score`, NOT `scaled`, NOT `percent`,
 * ── NOT `value`, AND NOT `null` IN ANY OF THEM ──
 *
 * D-06's whole point is that a reader which ignores the discriminant gets `undefined`
 * rather than `0`. A key present under ANY value is a key a downstream `?? 0` or `|| 0`
 * will find, and `null` is worse than most: it coerces to `0` under arithmetic and it
 * survives a JSON round trip into a typed layer, so the distinction would hold in the
 * viewer and quietly stop holding at the report.
 *
 * THIS IS A DELIBERATE DEPARTURE FROM `context.js`'s `title: null` REASONING, AND THE
 * DIFFERENCE IS WHAT THE VALUE IS FOR. A `title` is read and rendered; `null` there is a
 * value somebody wrote down, and it lets the over-budget notice choose a generic phrase
 * rather than draw a blank row. An aggregate is read and COMPUTED WITH, and every
 * arithmetic operator in JavaScript treats `null` as zero. CONTAINER-015 forbids
 * representing an absent aggregate as a score of zero; a `null` numeric key is that
 * representation with one coercion still to go.
 *
 * A frozen module constant rather than a literal per call site, on
 * `packages/content-validate/src/normalise.js`'s own `ABSENT` sentinel precedent — one
 * object, one identity, and nothing anywhere can mutate the absence into a score.
 *
 * @type {Readonly<{state: 'absent'}>}
 */
export const ABSENT = Object.freeze({ state: 'absent' });

/**
 * The verb that recomputes an aggregate and carries a number with it (CONTAINER-013).
 *
 * Named rather than written at the comparison site, so that a test and a reader can point
 * at the trigger set as a thing rather than at a string that happens to appear once.
 */
export const SCORED_VERB = 'result.scored';

/**
 * The verb that recomputes an aggregate by REMOVING a child from it (CONTAINER-013, CONTAINER-031).
 *
 * `05-telemetry.md` §3.5: an attempt that is over and for which no number is derivable.
 * TELEMETRY-001's closed enumeration names it separately from `result.scored`, and the two are
 * not two values of one thing — TELEMETRY-038's rationale says so in as many words: "A widget
 * either derived a score for this attempt or it did not, and that is a fact about the widget
 * rather than a state it passes through."
 */
export const UNSCORED_VERB = 'result.unscored';

/**
 * CONTAINER-013's trigger set, as a set.
 *
 * Written as one frozen collection rather than as two comparisons at the call site, because
 * the requirement is about a SET and an implementation that spelt it as a disjunction would
 * put the next member — if a later minor ever adds one — in a second place. A test can point
 * at this and assert both membership and non-membership, which is what stops the widening
 * degrading into a prefix match on `result.`.
 *
 * @type {ReadonlySet<string>}
 */
const RECOMPUTE_TRIGGER_VERBS = Object.freeze(new Set([SCORED_VERB, UNSCORED_VERB]));

/**
 * A refusal to compute an aggregate, or to record a score that could enter one.
 *
 * ── ONE CLASS, SEVERAL CODES, ON `integrity.js`'s SHAPE ──
 *
 * `WidgetIntegrityError` and `WidgetLoadError` are two classes because a CALLER has to tell
 * their outcomes apart — one is permanent and cacheable, the other is worth retrying. Every
 * refusal in this file has the same outcome: no number is produced and none is invented, so
 * a second class would be a distinction no caller could act on. The machine-readable `code`
 * carries the difference that matters for a report.
 *
 * `code` is the stable half and the message is not. Anything reading this programmatically
 * reads `code`; the message is prose for whoever is looking, and it carries no stack, no
 * path and no module internal (LIFECYCLE-026).
 */
export class AggregationError extends Error {
  /**
   * @param {string} code Stable, machine-readable reason.
   * @param {string} message
   * @param {{containerWidgetId?: string, childWidgetId?: string}} [detail]
   */
  constructor(code, message, detail = {}) {
    super(message);
    this.name = 'AggregationError';
    this.code = code;
    // A content fault in the container's own entry, so the structure notice, which sends the
    // reader to whoever published the content, not the delivery notice (UI-SPEC CW-8).
    this.noticeCopy = CONTAINER_STRUCTURE_NOTICE;
    this.containerWidgetId = detail.containerWidgetId;
    this.childWidgetId = detail.childWidgetId;
  }
}

/** The one policy CONTAINER-008 names that nothing in the specification says how to compute. */
const WEIGHTED = 'weighted';

/** CONTAINER-012's two unattempted-child policies. */
const COUNT_AS_ZERO = 'count-as-zero';
const EXCLUDE_FROM_DENOMINATOR = 'exclude-from-denominator';

/**
 * CONTAINER-008's closed set, in the order `content-envelope.schema.json` declares it.
 *
 * TRANSCRIBED FROM THE SCHEMA'S `aggregationPolicy` ENUM AND ASSERTED AGAINST IT BY EYE AT
 * EVERY CHANGE. The two must agree in both directions: a member here that the schema lacks
 * is a policy no content can declare, and a member the schema has and this list lacks is a
 * declaration no host can act on. Nothing on the runtime path validates the envelope today,
 * so this list is not defence in depth — it is the only defence a learner gets.
 */
const AGGREGATION_POLICIES = Object.freeze(['mean', WEIGHTED, 'all-or-nothing', 'best-of']);

/** CONTAINER-012's closed set, in the order the schema's `unattemptedChildPolicy` enum declares it. */
const UNATTEMPTED_CHILD_POLICIES = Object.freeze([EXCLUDE_FROM_DENOMINATOR, COUNT_AS_ZERO]);

/**
 * Whether a value is a score this ledger will hold.
 *
 * TELEMETRY-013 obliges a `result.scored` payload to carry a score on the unit interval, so
 * a value outside it is a widget defect rather than an input this host may interpret. The
 * direction is fail-loud on purpose. Clamping would hand a learner a grade the host
 * invented; dropping would change a denominator without telling anybody; recording would
 * make every later aggregate `NaN`, and a container rendering `NaN%` is a fact about a
 * learner that is not merely wrong but unreadable.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
const isScore = (value) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;

/**
 * The scored arm: exactly one numeric member, unrounded.
 *
 * @param {number} value On the unit interval.
 * @returns {Readonly<{state: 'scored', value: number}>}
 */
const scoredArm = (value) => Object.freeze({ state: 'scored', value });

/**
 * Build an empty ledger.
 *
 * Returned as a frozen object literal of closures rather than as a class instance or a bare
 * `Map`, following `context.js`: the map never leaves this scope, so there is no handle on
 * it for a caller to iterate, mutate, or key with a string of its own.
 *
 * KEYED BY `Map` AT BOTH LEVELS. A `widgetId` is authored data — it arrives in the content
 * envelope, which is exactly "from outside" — and `__proto__` and `constructor` resolve to
 * something on almost any object, so neither level may be a bare object indexed by one.
 * `channel.js` lines 66-74 give the rule and the reason.
 *
 * @returns {Readonly<{
 *   declare: (declaration: {containerWidgetId: string, childWidgetIds: readonly string[], aggregationPolicy: unknown, unattemptedChildPolicy: unknown}) => void,
 *   record: (observation: {containerWidgetId: unknown, childWidgetId: unknown, event: unknown}) => boolean,
 *   aggregate: (containerWidgetId: unknown) => Readonly<object>,
 *   resultOf: (containerWidgetId: unknown, childWidgetId: unknown) => Readonly<object> | undefined,
 *   knows: (containerWidgetId: unknown) => boolean,
 * }>}
 */
export function createAggregateLedger() {
  /**
   * One container's declaration, its children's most recent scored payloads, and the children
   * that reported they cannot be graded.
   *
   * ── `ungradable` IS A SECOND REGISTER RATHER THAN A SENTINEL INSIDE `scores`, AND THAT IS
   * ── WHAT KEEPS CONTAINER-014 ANSWERING WHAT §4.4 SAYS IT ANSWERS ──
   *
   * §4.4's closing paragraph: "A container all of whose children emitted `result.unscored` has
   * nothing left to aggregate. CONTAINER-014 answers that case as written: no child of that
   * container has emitted a scored event, so the aggregate is absent." CONTAINER-014's guard is
   * `scores.size === 0`, so an ungradable child parked in `scores` under any marker would make
   * that guard read `1` where the specification says it reads `0`, and the container would fall
   * through to arithmetic on an empty participant list. Two registers, two questions: `scores`
   * answers "has any child scored", `ungradable` answers "which children are out".
   *
   * @type {Map<string, {
   *   children: readonly string[],
   *   aggregationPolicy: string,
   *   unattemptedChildPolicy: string,
   *   scores: Map<string, Readonly<object>>,
   *   ungradable: Set<string>,
   * }>}
   */
  const containers = new Map();

  /**
   * Declare a container, its children, and the two policies its entry carries.
   *
   * IT REFUSES AT BOOT RATHER THAN AT THE FIRST SCORE. The viewer catches this and renders
   * the container's refusal surface at that container's own mount point, which is a visible
   * defect an operator can act on. The alternative — hold the scores and answer `ABSENT` —
   * is a container that has been scored telling a reporting layer it has not, which is
   * exactly the conflation CONTAINER-015 exists to make unreachable.
   *
   * ── AND `weighted` IS REFUSED RATHER THAN APPROXIMATED. THE GAP IS RECORDED, NOT GUESSED ──
   *
   * CONTAINER-008 obliges the closed set to include `weighted`, so a conformant host must
   * have an answer for a container that declares it. NOTHING IN THE SPECIFICATION SAYS WHERE
   * A CHILD'S WEIGHT COMES FROM. `09-container.md` §12's second open question — a container's
   * own score in its parent's aggregation — asks "what its weight is under the `weighted`
   * policy" as though a weight were already defined somewhere, and it is not: no
   * `CONTAINER` requirement declares one, `ENVELOPE-031`'s slot is closed over exactly
   * `slotId`, `childWidgetId` and `label`, and no telemetry payload carries one either.
   *
   * The three plausible sources — a per-slot authored weight, a child's own declaration, a
   * host default — produce different grades from identical content, so choosing one here
   * would answer a specification question by implementation. NOTHING IN THIS COMMENT PROPOSES
   * AN ANSWER, and a later reader must not read the enumeration above as a shortlist: it is
   * the evidence that the question is open, not a menu.
   *
   * ── THE QUESTION WAS PUT TO A MINOR, AND THE MINOR DECLINED TO ANSWER IT ──
   *
   * This refusal is no longer a placeholder waiting for a decision. It IS the decision, and it
   * is cited in §12 of `09-container.md` as the evidence: "The first implementation refused it
   * rather than approximating it … That refusal is the evidence that the question is open. The
   * enumeration is not a shortlist and no key has been reserved for any of the three, because
   * reserving one would answer the question by accident."
   *
   * So no weight key exists anywhere — not in the content envelope's slot entry, not in the
   * envelope type, not in a telemetry payload, and not here. Adding one would be the accident
   * that sentence names, and the fact that it is easy to add is the reason it is written down.
   * The minor that reached this question DID answer two others; both are implemented in this
   * file and are CONTAINER-013's amended trigger set and §4.4's CONTAINER-031.
   *
   * @param {{containerWidgetId: string, childWidgetIds: readonly string[], aggregationPolicy: unknown, unattemptedChildPolicy: unknown}} declaration
   * @returns {void}
   */
  function declare({
    containerWidgetId,
    childWidgetIds,
    aggregationPolicy,
    unattemptedChildPolicy,
  }) {
    if (typeof containerWidgetId !== 'string' || containerWidgetId.length === 0) {
      throw new AggregationError(
        'container-widget-id-missing',
        'A container is declared by its own non-empty widgetId. Nothing was declared and no aggregate will be computed.',
      );
    }

    // THE CHILD LIST IS VALIDATED BEFORE IT IS SPREAD, AND THE SPREAD IS WHY.
    //
    // `[...childWidgetIds]` accepts any iterable, and a STRING is one: a declaration whose
    // child list is `'abc'` produced a container whose children were `a`, `b` and `c`, with
    // no refusal and a denominator of three. A non-iterable value threw a bare `TypeError`
    // from the spread instead of an `AggregationError`, so the caller recorded an error with
    // no `code` on the structural-refusal channel that `chrome/mount.js` inspects for
    // `noticeCopy`, and the learner got a notice assembled from nothing.
    //
    // Today's only caller passes `placed.map(…)` and reaches neither. That is not a reason
    // to omit the check: this module's own header is an argument for it existing to be
    // driven from OUTSIDE against plain objects, which is exactly the case a guard is for,
    // and the other four refusals here are written against callers that do not exist either.
    if (
      !Array.isArray(childWidgetIds) ||
      childWidgetIds.some((id) => typeof id !== 'string' || id.length === 0)
    ) {
      throw new AggregationError(
        'child-widget-ids-not-a-list-of-identifiers',
        'A container is declared with the ordered list of its children’s widgetIds, as an ' +
          'array of non-empty strings. Nothing was declared and no aggregate will be ' +
          'computed. The list is the DENOMINATOR: a value that merely happens to be ' +
          'iterable would be counted child by child and the learner graded against the ' +
          'count, which is why this refuses rather than coercing.',
        { containerWidgetId },
      );
    }

    if (aggregationPolicy === WEIGHTED) {
      throw new AggregationError(
        'aggregation-policy-weighted-has-no-weight-source',
        'This activity declares the "weighted" aggregation policy. No aggregate was computed ' +
          'and no score was produced for it. CONTAINER-008 names "weighted" among the ' +
          'aggregation policies a host must handle, and no requirement states where a child’s ' +
          'weight comes from — §12 of the container specification refers to a weight as though ' +
          'it were already defined, and records the question as still open after a later minor ' +
          'considered it and deliberately left it so. Nothing anyone did has been graded under ' +
          'a policy that has not been specified.',
        { containerWidgetId },
      );
    }

    if (!AGGREGATION_POLICIES.includes(aggregationPolicy)) {
      throw new AggregationError(
        'aggregation-policy-not-in-the-closed-set',
        `The aggregation policy "${String(aggregationPolicy)}" is not one of the ` +
          `${AGGREGATION_POLICIES.length} CONTAINER-008 names: ` +
          `"${AGGREGATION_POLICIES.join('", "')}". No aggregate was computed. A policy the ` +
          'closed set cannot express is a request for a specification minor that adds a name, ' +
          'not a reason for a host to pick the nearest one it knows.',
        { containerWidgetId },
      );
    }

    if (!UNATTEMPTED_CHILD_POLICIES.includes(unattemptedChildPolicy)) {
      throw new AggregationError(
        'unattempted-child-policy-not-in-the-closed-set',
        `The unattempted-child policy "${String(unattemptedChildPolicy)}" is not one of the ` +
          `two CONTAINER-012 names: "${UNATTEMPTED_CHILD_POLICIES.join('" or "')}". It decides ` +
          'the DENOMINATOR, so there is no aggregate to compute without it and no default that ' +
          'is right for both a formative practice set and a summative exam.',
        { containerWidgetId },
      );
    }

    containers.set(containerWidgetId, {
      children: Object.freeze([...childWidgetIds]),
      aggregationPolicy,
      unattemptedChildPolicy,
      scores: new Map(),
      ungradable: new Set(),
    });
  }

  /**
   * Take one recorded event, and say whether it changed this container's aggregate.
   *
   * ── REPLACE, NEVER MERGE (TELEMETRY-026, TELEMETRY-027) ──
   *
   * The whole payload is stored, and a second scored event from the same child replaces it
   * outright. TELEMETRY-027's rationale: "The scored event describes the widget's whole
   * result, not a delta, so the most recent one is the answer and the earlier ones are
   * history." Carrying a `complete: true` forward from an earlier event into a later
   * payload that said `false` is the specific failure both requirements close, and a merge
   * is how it happens without anybody deciding to do it.
   *
   * ── AN UNSCOREABLE SCORE IS REFUSED, NOT SWALLOWED ──
   *
   * A `result.scored` from a claimed child of a declared container carrying a score that is
   * out of range, non-finite or not a number at all throws. Returning `false` would be
   * indistinguishable, at this function's boundary, from "that was not a scored event" —
   * so the denominator would move and nobody would be told, which is the silent drop the
   * VIEW-06 prohibition names. The caller decides what to do with the refusal; what it may
   * not do is receive a number that quietly excluded a child.
   *
   * ── THE IDENTIFIERS COME FROM THE DERIVED CONTEXT, NEVER FROM THE EVENT ──
   *
   * This function is handed a container identity and a child identity that the caller read
   * off the context the HOST derived (TELEMETRY-021). Nothing here reaches into
   * `event.payload` for a `widgetId`, a `parent` or a `position`, and TELEMETRY-020 forbids
   * a widget carrying any of the three in an event in the first place. The only thing read
   * from the event is its verb and its score.
   *
   * @param {{containerWidgetId: unknown, childWidgetId: unknown, event: unknown}} observation
   * @returns {boolean} Whether the ledger changed, which is whether a push is owed.
   */
  function record({ containerWidgetId, childWidgetId, event }) {
    // CONTAINER-013's trigger set, as amended. TWO VERBS, read off the one frozen set rather
    // than compared here, so that the set is a thing a test can point at. See this file's
    // header for the order in which the widening happened and why the order matters.
    const verb = /** @type {any} */ (event)?.verb;
    if (!RECOMPUTE_TRIGGER_VERBS.has(verb)) return false;

    if (typeof containerWidgetId !== 'string' || typeof childWidgetId !== 'string') return false;

    const container = containers.get(containerWidgetId);
    if (container === undefined) return false;

    // A child this container never claimed is not this container's business. The claim is
    // the envelope's, read once at declaration; membership is not inferred from the event.
    if (!container.children.includes(childWidgetId)) return false;

    if (verb === UNSCORED_VERB) {
      // ── CONTAINER-031, RECORDED AS A LATCH BECAUSE THE REQUIREMENT IS WRITTEN AGAINST
      // ── EMISSION AND NOT AGAINST RECENCY ──
      //
      // "A child that HAS EMITTED a `result.unscored` event **MUST** be excluded from its
      // container's aggregate score, under every aggregation policy and under both
      // unattempted-child policies." There is no recency qualifier in that sentence and this
      // implementation does not supply one, because supplying one would be arbitration the
      // specification declined to perform: TELEMETRY-026 makes the most recent `result.scored`
      // authoritative WITHIN its own kind, and TELEMETRY-038's rationale says it "deliberately
      // does not arbitrate across kinds".
      //
      // TELEMETRY-038 forbids a widget emitting both events within one attempt, so the only
      // way to reach a child that is both scored and latched is a defective widget. A latch
      // gives that widget one answer instead of two: the aggregate comes out the same whichever
      // order the two events arrived in, so a learner's grade cannot turn on the emission order
      // of an event pair that should not exist.
      //
      // NOTHING IS READ OUT OF THE PAYLOAD AND NOTHING ABOUT IT IS REFUSED. TELEMETRY-036
      // obliges an empty object and its target is the WIDGET. A bad score on a SCORED event
      // enters the arithmetic and is refused loudly below; a payload nothing reads cannot reach
      // any number, so refusing it here would be this host inventing an obligation against a
      // widget requirement it was not given to enforce.
      //
      // A REPEAT IS NOT A CHANGE, AND THE RETURN VALUE SAYS SO. The latch is idempotent: a
      // second `result.unscored` from a child already in the set moves nothing. This
      // function's documented answer is "whether the ledger changed, which is whether a push
      // is owed", so returning `true` here would owe a push for a recomputation that cannot
      // differ from the one already delivered — harmless arithmetic, and a contract that had
      // stopped describing what the caller was being told.
      if (container.ungradable.has(childWidgetId)) return false;
      container.ungradable.add(childWidgetId);
      return true;
    }

    const payload = /** @type {any} */ (event).payload;
    const score = payload === null || typeof payload !== 'object' ? undefined : payload.score;

    if (!isScore(score)) {
      throw new AggregationError(
        'child-score-out-of-range',
        `The child "${childWidgetId}" reported a scored result whose score is ` +
          `"${String(score)}". TELEMETRY-013 obliges a scored payload to carry a number ` +
          'between 0 and 1 inclusive. Nothing was recorded for that child and no aggregate ' +
          'was recomputed — the value was neither adjusted to fit the range nor discarded ' +
          'quietly, because both would report a grade nobody computed.',
        { containerWidgetId, childWidgetId },
      );
    }

    container.scores.set(childWidgetId, Object.freeze({ ...payload }));
    return true;
  }

  /**
   * The children whose scores are in this container's calculation, in the AUTHORED order.
   *
   * ── THE UNATTEMPTED-CHILD POLICY IS APPLIED HERE AND IN NO OTHER PLACE (CONTAINER-011) ──
   *
   * CONTAINER-011 gives it its own configuration key precisely so that it COMPOSES with each
   * aggregation policy rather than being folded into them. An implementation that branched on
   * it inside `mean` and again inside `best-of` would be two places one decision can drift,
   * and the drift would show up as a container whose grade changed when its author changed a
   * key that was supposed to be independent.
   *
   * ── THE SET IN SCOPE IS THE DECLARED SLOT LIST, NOT THE SET THAT HAS REPORTED ──
   *
   * That is what makes "unattempted" a fact about the LEARNER rather than a fact about which
   * widgets the host has heard from, and it is why D-15 instantiates every child up front.
   *
   * ── AND ITERATING THE DECLARED LIST IS WHAT MAKES THE ANSWER ORDER-INDEPENDENT ──
   *
   * Floating-point addition is not associative, so a sum accumulated in ARRIVAL order can
   * produce two different doubles from one set of scores — a learner's grade would then
   * depend on which widget answered first. The declared list is fixed at declaration, so the
   * summation order is too.
   *
   * @param {{children: readonly string[], unattemptedChildPolicy: string, scores: Map<string, any>, ungradable: Set<string>}} container
   * @returns {number[]}
   */
  function participatingScores(container) {
    /** @type {number[]} */
    const scores = [];

    for (const childWidgetId of container.children) {
      // ── CONTAINER-031 IS APPLIED HERE, BEFORE EITHER OTHER BRANCH, AND THAT POSITION IS
      // ── WHAT MAKES BOTH OF ITS QUANTIFIERS TRUE AT ONCE ──
      //
      // "…under every aggregation policy and under both unattempted-child policies." This
      // function is the single input to all three policy arms, so an exclusion written here is
      // an exclusion under every one of them; and this `continue` precedes the `count-as-zero`
      // push below, so the child never acquires the zero that policy would otherwise give it.
      // Written at the top of the loop rather than folded into either branch for CONTAINER-011's
      // own reason: one decision in one place cannot drift between two.
      //
      // THE ZERO IS THE WHOLE POINT. Routing an ungradable child through `count-as-zero` scores
      // a learner zero for work they did and no machine can grade — the conflation
      // TELEMETRY-037 already refuses one layer down, "an adapter projecting that zero against a
      // pass threshold writes a failure into a gradebook". §4.4: a container that reintroduces
      // the zero at the aggregation step "has undone that requirement rather than composed with
      // it".
      //
      // AND IT IS UNCONDITIONAL RATHER THAN A THIRD VALUE OF THE UNATTEMPTED-CHILD POLICY,
      // which is why it is not a branch on `container.unattemptedChildPolicy`. CONTAINER-012's
      // two values encode a pedagogical choice an author can see themselves making; neither
      // describes a learner who answered. "The author has not chosen between leniency and
      // strictness; the grader does not exist yet."
      if (container.ungradable.has(childWidgetId)) continue;

      const payload = container.scores.get(childWidgetId);

      // A CHILD THAT HAS SCORED IS NEVER UNATTEMPTED, INCLUDING WHEN ITS SCORE IS EXACTLY 0.
      // A scored zero and an untouched child are different facts and the whole encoding
      // exists to keep them apart; the presence of the entry is the test, never its value.
      if (payload !== undefined) {
        scores.push(payload.score);
        continue;
      }

      // The other policy removes the child from the calculation entirely, which is this
      // branch not running rather than a value being pushed.
      if (container.unattemptedChildPolicy === COUNT_AS_ZERO) scores.push(0);
    }

    return scores;
  }

  /**
   * One container's aggregate, as the discriminated value the host pushes.
   *
   * ABSENT UNTIL A CHILD HAS SCORED, WHATEVER THE UNATTEMPTED-CHILD POLICY SAYS
   * (CONTAINER-014). `count-as-zero` decides what an unattempted child contributes to a
   * denominator that already has a numerator; it does not turn a container nobody has
   * touched into a container that scored nothing. Reading it the other way is precisely the
   * "unattempted-child policy failure that presents as an arithmetic error" CONTAINER-015's
   * rationale names.
   *
   * That distinction is the whole of the difference between the two guards below.
   * `scores.size === 0` is CONTAINER-014: nobody has answered, so there is no aggregate and
   * `count-as-zero` has nothing to apply itself to. An empty participant list with at least
   * one score recorded was unreachable and is now reachable by one route only — a child that
   * scored and then reported it could not be graded, which is a widget TELEMETRY-038 forbids;
   * it is answered the same way, for the reasons enumerated at its own guard. A container
   * where at least one child has scored and the rest are counted as zero is a REAL number,
   * possibly 0 — and collapsing that honest zero into the absent arm, or the absent arm into
   * that zero, is CONTAINER-015's named failure in either direction.
   *
   * @param {unknown} containerWidgetId
   * @returns {Readonly<{state: 'absent'} | {state: 'scored', value: number}>}
   */
  function aggregate(containerWidgetId) {
    if (typeof containerWidgetId !== 'string') return ABSENT;

    const container = containers.get(containerWidgetId);
    if (container === undefined) return ABSENT;
    if (container.scores.size === 0) return ABSENT;

    const scores = participatingScores(container);

    // ── THE EMPTY PARTICIPANT LIST, AND THE THREE DIFFERENT QUESTIONS IT LOOKS LIKE ──
    //
    // This branch used to be unreachable, and CONTAINER-031 made it reachable by exactly one
    // route. The three cases are worth keeping apart, because only one of them is the open
    // question and it is not this one.
    //
    // 1. NOBODY HAS SCORED. Settled by CONTAINER-014, at the guard above. §4.4 says so
    //    explicitly for the ungradable case too: "A container all of whose children emitted
    //    `result.unscored` has nothing left to aggregate. CONTAINER-014 answers that case as
    //    written: no child of that container has emitted a scored event, so the aggregate is
    //    absent." Such a child is registered in `ungradable` and never in `scores`, which is
    //    what keeps that guard reading what the specification says it reads.
    //
    // 2. A CHILD SCORED AND WAS THEN LATCHED UNGRADABLE. Reachable now, and only through a
    //    widget TELEMETRY-038 forbids. `scores.size` is 1 and the participant list is empty,
    //    so the guard above does not catch it. ABSENT is the answer because there is no number
    //    to compute and CONTAINER-015 forbids spelling a missing number as a zero. That is a
    //    refusal to invent, not an answer to anything §12 asks.
    //
    // 3. THE END OF AN ATTEMPT IN WHICH NOTHING WAS ANSWERED. STILL OPEN, AND THIS CODE STILL
    //    DOES NOT ANSWER IT. A later minor of `09-container.md` reached this question and left
    //    it in §12's own words: whether the answer is "an absent score, a zero, or a distinct
    //    third state is not specified here". The minor added why it stays open rather than
    //    closing it — "the state is now reachable and the moment at which somebody would have
    //    to decide what it means still does not exist", because this specification has no
    //    container-owned notion of a finished attempt and the design contract declined to add
    //    a submit control "precisely so that a button would not answer this question by
    //    construction". §4.4 records that CONTAINER-031 deliberately does not reach it either.
    //    So no concept of a finished attempt is added to this module to reach for it, and
    //    returning ABSENT here is not this file voting on case 3.
    if (scores.length === 0) return ABSENT;

    switch (container.aggregationPolicy) {
      case 'mean': {
        let total = 0;
        for (const score of scores) total += score;
        return scoredArm(total / scores.length);
      }

      case 'all-or-nothing': {
        // Nearly-all is nothing, and that is the policy rather than a rounding of it: a
        // single child at 0.999 makes the whole container 0.
        for (const score of scores) if (score !== 1) return scoredArm(0);
        return scoredArm(1);
      }

      case 'best-of': {
        let best = scores[0];
        for (const score of scores) if (score > best) best = score;
        return scoredArm(best);
      }

      default:
        // UNREACHABLE, AND IT THROWS RATHER THAN ANSWERING `ABSENT`. `declare` refused
        // everything outside the switch, so arriving here means the two have drifted apart —
        // and a drift that answered absence would be a container with real scores telling a
        // reporting layer it has none, which is CONTAINER-015's failure arriving through the
        // back door at the one moment nobody is looking for it.
        throw new AggregationError(
          'aggregation-policy-not-in-the-closed-set',
          `The aggregation policy "${String(container.aggregationPolicy)}" was declared and ` +
            'cannot be computed. No aggregate was produced.',
          { containerWidgetId },
        );
    }
  }

  /**
   * One child's most recent scored payload, exactly as it arrived.
   *
   * NOTHING ON THE RUNTIME PATH CALLS THIS, AND THAT IS THE POINT OF IT RATHER THAN A SIGN
   * THAT IT DIED. Its callers are `packages/viewer/test/aggregate.test.js` and nowhere else.
   * Said here so a structural pass counting references reads it as the assertion surface it is
   * and not as reachable-from-nothing code to delete: deleting it would not simplify the
   * module, it would remove the only way to observe the paragraph below.
   *
   * A READ, NOT A CALCULATION, AND IT IS WHY TELEMETRY-027 IS ASSERTABLE AT ALL. The
   * aggregate is one number, so nothing about it can show whether a later payload replaced
   * an earlier one WHOLE or merely overwrote its `score`. The field a merge would carry
   * forward is invisible from the aggregate and visible from here.
   *
   * The stored object is frozen at record time and handed back as-is: a copy per call would
   * be a second object per read for no gain, and the caller cannot reassign a member of this
   * one.
   *
   * THE FREEZE IS AT THE TOP LEVEL ONLY, AND THAT IS A LIMIT RATHER THAN AN OVERSIGHT.
   * `Object.freeze({...payload})` copies the payload's own members and freezes the copy, so a
   * nested member is the SAME OBJECT the widget emitted and is writable through the reference
   * this function returns. Deep-freezing it is the obvious repair and it is the wrong one: the
   * nested members are not this host's objects. `host.js:376-386` passes a widget's event on
   * unchanged, so freezing what hangs off its payload would freeze structures the widget still
   * holds and still writes to — a host reaching into a widget's internals to make its own
   * bookkeeping tidier, and a silent no-op or a `TypeError` inside somebody else's code. A
   * deep COPY at record time would be sound, and it is not made because nothing reads past the
   * top level: `resultOf`'s one purpose is to show whether a later payload REPLACED an earlier
   * one, which is answered by which own members are present.
   *
   * IT IS A READ OF THE SCORED HISTORY AND NOT A READ OF WHETHER THE CHILD IS IN THE
   * AGGREGATE. A child that scored and then reported it could not be graded is excluded by
   * CONTAINER-031 and still answers here, because the scored payload is a thing that happened
   * and dropping it would destroy the only trace of a defective widget's first event. The
   * exclusion is a fact about the arithmetic and is observable from `aggregate`.
   *
   * @param {unknown} containerWidgetId
   * @param {unknown} childWidgetId
   * @returns {Readonly<object> | undefined}
   */
  function resultOf(containerWidgetId, childWidgetId) {
    if (typeof containerWidgetId !== 'string' || typeof childWidgetId !== 'string')
      return undefined;
    return containers.get(containerWidgetId)?.scores.get(childWidgetId);
  }

  /**
   * Whether this ledger holds a declaration for a container.
   *
   * @param {unknown} containerWidgetId
   * @returns {boolean}
   */
  const knows = (containerWidgetId) =>
    typeof containerWidgetId === 'string' && containers.has(containerWidgetId);

  /**
   * Record a child CONTAINER's aggregate as its score in its parent (CONTAINER-032).
   *
   * A container emits no `result.scored` of its own, so the host carries its aggregate up.
   * A scored aggregate becomes the child's score. An absent one removes any score the child
   * held: if a child of the child container reported `result.unscored`, the child container is
   * ungradable for the parent and leaves its aggregate (CONTAINER-031); otherwise it is
   * unattempted, and the parent's own unattempted-child policy decides what that means.
   *
   * @param {{containerWidgetId: string, childWidgetId: string, aggregate: Readonly<{state: string, value?: number}>}} input
   * @returns {boolean} Whether the parent's inputs changed.
   */
  function recordAggregate({ containerWidgetId, childWidgetId, aggregate: childAggregate }) {
    const container = containers.get(containerWidgetId);
    if (container === undefined || !container.children.includes(childWidgetId)) return false;

    const held = container.scores.get(childWidgetId);
    if (childAggregate?.state !== 'scored') {
      // No aggregate. If something under the child container finished and could not be graded,
      // it is an ungradable child of the parent (CONTAINER-031 one level up), never a zero;
      // otherwise nobody has attempted it.
      const ungradable = (containers.get(childWidgetId)?.ungradable.size ?? 0) > 0;
      const wasUngradable = container.ungradable.has(childWidgetId);
      const dropped = container.scores.delete(childWidgetId);
      if (ungradable) container.ungradable.add(childWidgetId);
      else container.ungradable.delete(childWidgetId);
      return dropped || ungradable !== wasUngradable;
    }
    const wasUngradable = container.ungradable.delete(childWidgetId);
    if (!wasUngradable && /** @type {any} */ (held)?.score === childAggregate.value) return false;
    container.scores.set(childWidgetId, Object.freeze({ score: childAggregate.value }));
    return true;
  }

  /**
   * How many of a container's children the ledger holds as ungradable (CONTAINER-031).
   *
   * Read by the viewer's report to the page, which says a container is ungradable only when its
   * aggregate is absent and this is non-zero. The set itself stays private: a caller learns how
   * many, never which, because nothing outside the arithmetic has a use for which.
   *
   * @param {unknown} containerWidgetId
   * @returns {number}
   */
  function ungradableCount(containerWidgetId) {
    if (typeof containerWidgetId !== 'string') return 0;
    return containers.get(containerWidgetId)?.ungradable.size ?? 0;
  }

  return Object.freeze({ declare, record, recordAggregate, aggregate, resultOf, knows, ungradableCount });
}
