/**
 * Types for the WebNubs telemetry vocabulary.
 *
 * The normative definition is `spec/protocol/05-telemetry.md`; the
 * machine-readable one is `schemas/telemetry-event.schema.json`. This file is
 * the third form of the same thing, and each declaration below names the
 * `TELEMETRY-NNN` requirement it implements so the join key is visible from the
 * source rather than inferred from the shape.
 *
 * This module has no imports, and it must keep having none — not even from its
 * sibling `envelope.ts`. The conformance suite depends on this package, so a
 * dependency added here crosses the conformance boundary with it, and the
 * package has no barrel file for one to hide in.
 */

/**
 * A JSON value: objects, arrays, strings, numbers, booleans, and null, and
 * nothing else.
 *
 * Declared here as well as in `envelope.ts` deliberately. The two declarations
 * are structurally identical, so a value of one is assignable to the other and
 * nothing downstream has to care which it holds; duplicating six lines is the
 * price of the no-imports rule, and it is cheaper than the import that would
 * make `./telemetry` drag `./envelope` into every consumer that only wanted
 * events.
 */
export type JsonValue =
  null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

/**
 * The shape of the interaction a response was given to — not a widget type, and
 * not a question type from any product's catalogue.
 *
 * `other` is a member on purpose. A closed set with no escape hatch turns every
 * unanticipated interaction into a request for a specification minor, and the
 * widget author who cannot wait ships `choice` for something that is not a
 * choice. An honest `other` is vague; a dishonest `choice` is wrong, and wrong
 * is worse — it is indistinguishable from a real choice in every report built
 * downstream. Do not remove `other` to tighten the set.
 *
 * Implements: TELEMETRY-009.
 */
export type ItemKind =
  'choice' | 'text-entry' | 'numeric' | 'matching' | 'ordering' | 'rating' | 'other';

/**
 * How a widget graded a response, where it graded one at all.
 *
 * `unjudged` exists so that "the learner answered and nothing graded it" is
 * representable without a null convention invented locally by each widget. It
 * is a different fact from `incorrect`, and a report that cannot tell them
 * apart marks every ungraded free-text answer wrong.
 *
 * Implements: TELEMETRY-010, TELEMETRY-011.
 */
export type Judgement = 'correct' | 'incorrect' | 'partial' | 'unjudged';

/**
 * The one place data this specification does not define is allowed to travel:
 * an object keyed by a namespace owned by whoever defined the data.
 *
 * An adapter drops an entry whose namespace has not been registered with it
 * (TELEMETRY-034) and may forward one that has (TELEMETRY-035). Keeping every
 * extension under a single named property is what makes dropping a cheap,
 * obviously-correct operation rather than a schema-aware rewrite of the event.
 *
 * Implements: TELEMETRY-032, TELEMETRY-033, TELEMETRY-034.
 */
export interface TelemetryExtensions {
  [namespace: string]: JsonValue;
}

/**
 * What every telemetry event carries regardless of its verb.
 *
 * Note what is absent: no timestamp, no learner identity, no sequence number,
 * no container, no position. Each absence is a requirement rather than an
 * oversight — see §10 of the specification — and the schema's
 * `additionalProperties: false` is what enforces them.
 *
 * Implements: TELEMETRY-020, TELEMETRY-022, TELEMETRY-032.
 */
interface TelemetryEventCommon {
  /** Implements: TELEMETRY-032, TELEMETRY-033. */
  extensions?: TelemetryExtensions;
}

/**
 * A new attempt at the widget's content has begun.
 *
 * The payload is empty, and `Record<string, never>` rather than `{}` because
 * `{}` in TypeScript means "anything but null or undefined" and would accept a
 * populated object — the opposite of what TELEMETRY-005 requires.
 *
 * Implements: TELEMETRY-005, TELEMETRY-006, TELEMETRY-007.
 */
export interface AttemptStartedEvent extends TelemetryEventCommon {
  verb: 'attempt.started';
  payload: Record<string, never>;
}

/**
 * The learner answered one item. This is where per-item detail lives.
 *
 * Implements: TELEMETRY-008, TELEMETRY-009, TELEMETRY-010, TELEMETRY-011,
 * TELEMETRY-012.
 */
export interface ItemRespondedEvent extends TelemetryEventCommon {
  verb: 'item.responded';
  payload: {
    /**
     * Identifies the item within the widget. Not globally unique, and not
     * meaningful outside the widget that emitted it — the host supplies the
     * rest of the context from the event's origin (TELEMETRY-021).
     *
     * Implements: TELEMETRY-008.
     */
    itemId: string;

    /** Implements: TELEMETRY-008, TELEMETRY-009. */
    itemKind: ItemKind;

    /**
     * What the learner did, in whatever shape the item's kind makes sense of.
     * Inert JSON, like everything else that crosses this boundary.
     *
     * Implements: TELEMETRY-008.
     */
    response: JsonValue;

    /** Implements: TELEMETRY-010, TELEMETRY-011. */
    judgement?: Judgement;

    /**
     * The item's relative contribution within the widget, for widgets whose
     * items do not count equally. Not a score and not a percentage: it has no
     * defined upper bound, because the only thing that gives a weight meaning
     * is the other weights in the same widget.
     *
     * Implements: TELEMETRY-012.
     */
    weight?: number;
  };
}

/**
 * The widget has a score, a completion state, or both.
 *
 * `score` and `complete` are independent dimensions and must stay that way
 * through the neutral stream (TELEMETRY-014, TELEMETRY-015). All four
 * combinations are real: incomplete-and-0.6 is a learner still working and
 * doing reasonably well, and no single status value can say that. An adapter
 * may project them onto one axis for the system it targets (TELEMETRY-016);
 * nothing before the adapter may.
 *
 * There is no raw, maximum, scaled, or success property, and adding one is a
 * requirement violation rather than a convenience (TELEMETRY-017).
 *
 * Implements: TELEMETRY-013, TELEMETRY-014, TELEMETRY-015, TELEMETRY-017,
 * TELEMETRY-026, TELEMETRY-028.
 */
export interface ResultScoredEvent extends TelemetryEventCommon {
  verb: 'result.scored';
  payload: {
    /**
     * Normalised to the closed interval 0 to 1. The bound is in the schema, not
     * only here: a number type cannot express it.
     *
     * Implements: TELEMETRY-013.
     */
    score: number;

    /** Implements: TELEMETRY-013, TELEMETRY-014. */
    complete: boolean;
  };
}

/**
 * The result of record is final, and no score for it is derivable.
 *
 * NOT a scored result with the number left out. `payload` is empty, and the
 * emptiness is the representation: there is no property to set to nothing, so
 * there is no null convention for a reader to interpret and no zero for an
 * adapter to mistake for a mark somebody earned. The verb is the whole message,
 * as it is for `attempt.started`.
 *
 * A `complete` boolean was the obvious alternative and is deliberately absent.
 * Its false value would say "there is a result of record, it has no score, and
 * the work is not finished" — which is what `progress.changed` already says
 * under TELEMETRY-019.
 *
 * TELEMETRY-037 and TELEMETRY-038 are rules about which event a widget emits
 * and about what it may not emit alongside this one. Neither is expressible in
 * a type over a single event, and both are graded by the conformance suite's
 * `assertUnscoredResult` instead.
 *
 * Implements: TELEMETRY-036, TELEMETRY-037, TELEMETRY-038.
 */
export interface ResultUnscoredEvent extends TelemetryEventCommon {
  verb: 'result.unscored';

  /** Implements: TELEMETRY-036. Empty, and empty is the whole of it. */
  payload: Record<string, never>;
}

/**
 * The learner advanced through content that has no score.
 *
 * Implements: TELEMETRY-018, TELEMETRY-019.
 */
export interface ProgressChangedEvent extends TelemetryEventCommon {
  verb: 'progress.changed';
  payload: {
    /**
     * Normalised to the closed interval 0 to 1.
     *
     * Implements: TELEMETRY-018.
     */
    progress: number;
  };
}

/**
 * The complete telemetry vocabulary: five events, discriminated on `verb`.
 *
 * The discriminant on each member is a string literal, never a bare `string`.
 * That is the whole point of the type and the reason the recording operation
 * takes this union rather than a name parameter (TELEMETRY-002): an
 * unenumerated verb does not typecheck, which a reviewer can see at a glance
 * from the five literals above. A `verb: string` here would compile, ship, and
 * be discovered by whoever owns the dashboard.
 *
 * Adding a member is a specification minor version (TELEMETRY-004), not a
 * convenience. §2.1 of the specification describes how to ask for one, and
 * `result.unscored` is what that route produced: §3.5, written
 * after three widgets — Flashcard from the progress side, Rating from the
 * no-correctness side, Short Answer from the unknown-score side — reached the
 * same missing concept independently. This file follows that text; it did not
 * lead it, and a sixth member added here ahead of a specification minor would
 * be the failure §2.1 exists to prevent.
 *
 * Implements: TELEMETRY-001, TELEMETRY-002, TELEMETRY-004.
 */
export type TelemetryEvent =
  | AttemptStartedEvent
  | ItemRespondedEvent
  | ResultScoredEvent
  | ResultUnscoredEvent
  | ProgressChangedEvent;

/**
 * The five verb literals, derived from the union so the two cannot drift apart.
 *
 * Implements: TELEMETRY-001.
 */
export type TelemetryVerb = TelemetryEvent['verb'];
