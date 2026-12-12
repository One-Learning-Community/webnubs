/**
 * Types for the WebNubs content envelope.
 *
 * The normative definition is `spec/protocol/02-content-envelope.md`; the
 * machine-readable one is `schemas/content-envelope.schema.json`. This file is
 * the third form of the same thing, and each declaration below names the
 * `ENVELOPE-NNN` requirement it implements so the join key is visible from the
 * source rather than inferred from the shape.
 *
 * This module has no imports, and it must keep having none. The conformance
 * suite depends on this package, so a dependency added here crosses the
 * conformance boundary with it.
 */

/**
 * A JSON value: objects, arrays, strings, numbers, booleans, and null, and
 * nothing else.
 *
 * Declared locally rather than imported, both because this file takes no
 * dependencies and because the type is the point: `ENVELOPE-018` says widget
 * configuration is composed only of these, and `ENVELOPE-001` and
 * `ENVELOPE-019` say nothing may execute it. A function, a class instance, or a
 * `Date` cannot be assigned to this type, which is the compile-time shadow of
 * the runtime rule.
 *
 * Implements: ENVELOPE-018.
 */
export type JsonValue =
  null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

/**
 * The name of a capability a deployment either provides or does not, recorded
 * in the envelope at publish time.
 *
 * This is a bare `string` alias and **deliberately not a union of known
 * capability names**. An open set is the locked design: a closed union would
 * make every new capability a type-level breaking change for every consumer,
 * and — worse — would encourage the matching `enum` in the JSON Schema, which
 * would make today's validator reject tomorrow's content. An unrecognised name
 * is structurally valid and is refused by the host at render time, not by the
 * type system and not by the schema.
 *
 * Do not narrow this type. See `ENVELOPE-023` and `ENVELOPE-024`, and the note
 * in §8 of the specification that exists for exactly this temptation.
 *
 * Implements: ENVELOPE-020, ENVELOPE-023, ENVELOPE-024.
 */
export type CapabilityName = string;

/**
 * How a container's aggregate score is derived from the scores its children
 * reported.
 *
 * A closed union, and **deliberately the opposite answer to
 * {@link CapabilityName}** — the difference is who owns the set. A capability
 * name is open because a deployment may provide one this protocol has never
 * heard of, and closing it would make today's types reject tomorrow's content.
 * `CONTAINER-008` names this set in the specification itself, so a policy
 * outside it is not future content: it is a value no host can act on. Closing
 * the union is what makes a host's `switch` over it exhaustive at compile time
 * rather than at a learner's expense, and that is the whole reason to publish a
 * type beside a schema.
 *
 * The members are named values rather than an expression, because an evaluable
 * formula in content would make the envelope a code carrier. A policy this set
 * cannot express is a request for a specification minor that adds a name.
 *
 * Implements: ENVELOPE-033.
 */
export type AggregationPolicy = 'mean' | 'weighted' | 'all-or-nothing' | 'best-of';

/**
 * What a container does about a child the learner never touched.
 *
 * Its own type on its own key, separate from {@link AggregationPolicy}. Folding
 * the two together would multiply the aggregation set by two and lose the
 * ability to say `mean` without also having answered this question.
 *
 * Two named values rather than a boolean, because a boolean has to be called
 * something and every available name — `strict`, `lenient`, `countUnattempted`
 * — encodes a judgement about which value is normal. Neither is: a formative
 * practice set and a summative examination want opposite answers.
 *
 * Implements: ENVELOPE-034.
 */
export type UnattemptedChildPolicy = 'exclude-from-denominator' | 'count-as-zero';

/**
 * One place a container holds another widget, and the child that occupies it.
 *
 * Implements: ENVELOPE-031, ENVELOPE-032.
 */
export interface ContainerSlot {
  /**
   * The stable identifier this slot is known by, in the container's own
   * vocabulary — not the child's position in the rendered output.
   *
   * Unique within the container that declares it and not within the envelope: a
   * `slotId` means something only relative to its container, so two containers
   * may each have a slot called `first`.
   *
   * Implements: ENVELOPE-031.
   */
  slotId: string;

  /**
   * The {@link WidgetReferenceBase.widgetId} of exactly one other entry of the same
   * envelope's `widgets` array.
   *
   * Compared code unit by code unit: no Unicode normalisation, no case folding,
   * no trimming. Exact comparison is the rule that has one answer — `café`
   * composed and the same name decomposed are one name to a reader and two
   * strings to a comparison, and a host that normalised would resolve a slot
   * that a host that did not would report broken, with neither able to be told
   * it was wrong.
   *
   * Implements: ENVELOPE-031.
   */
  childWidgetId: string;

  /**
   * A plain-text name for the child this slot holds, for a reader.
   *
   * Required on every slot, on the {@link ModuleReference.integrity} precedent:
   * an optional label is omitted by exactly the tools and authors whose content
   * most needs one, and the ordinal fallback — "step two of five" — then
   * becomes the normal case rather than the degraded one. The name is
   * per-placement, and nothing else in this protocol carries a per-placement
   * name; an install record is keyed per module, so one module in three slots
   * would be named the same three times.
   *
   * Plain text, not Markdown. A label is announced and rendered as a name.
   *
   * Implements: ENVELOPE-032.
   */
  label: string;
}

/**
 * A condition making one child's availability depend on what a learner did in
 * another slot of the same container.
 *
 * One sibling, one aspect, one value, compared for equality — the smallest
 * grammar covering "the second question unlocks when the first is answered".
 * There are no operators, no negation, no nesting and no combinators, which is
 * what lets a validator check the whole grammar exhaustively. Anything larger
 * is a specification minor with a named use case behind it, not a field.
 *
 * Implements: ENVELOPE-035.
 */
export interface GatingCondition {
  /**
   * The slot of this same container whose child's availability the condition
   * governs.
   *
   * Implements: ENVELOPE-035.
   */
  slotId: string;

  /**
   * The slot of this same container whose state is observed.
   *
   * Both ends are named by `slotId` rather than by `widgetId`, which makes the
   * sibling relation structural: a `widgetId` at this position would let a gate
   * reach across the envelope to a widget in a different container, which is a
   * condition over something that is not a sibling.
   *
   * Implements: ENVELOPE-035.
   */
  observedSlotId: string;

  /**
   * The name of an aspect the **host** has published as observable.
   *
   * A bare `string` rather than a union, and — unlike
   * {@link AggregationPolicy} — that is not an oversight. `CONTAINER-019` makes
   * the observable set a thing a host publishes, so it is host surface rather
   * than envelope surface. A union here would be a second copy of a list that
   * lives in `09-container.md`, free to drift from it and wrong the moment a
   * host publishes one more aspect. Checking a name against what a host
   * actually publishes belongs to `packages/content-validate` at install time
   * and to the host at render time.
   *
   * Implements: ENVELOPE-035.
   */
  aspect: string;

  /**
   * The value the observed aspect must hold for the gated child to be
   * available.
   *
   * A scalar, never a structure: an object or an array here would be the first
   * step towards an expression in content. `null` is a value a condition may
   * compare against, so the property is present-and-null rather than omitted —
   * an omitted `equals` is a malformed condition, and the two are different
   * facts.
   *
   * Implements: ENVELOPE-035.
   */
  equals: string | number | boolean | null;
}

/**
 * Where a widget's code is pinned, and what it must hash to.
 *
 * Implements: ENVELOPE-014, ENVELOPE-015, ENVELOPE-016.
 */
export interface ModuleReference {
  /**
   * An absolute `https` URL whose bytes never change.
   *
   * Implements: ENVELOPE-014, ENVELOPE-015.
   */
  url: string;

  /**
   * A hash-algorithm-prefixed digest of the bytes at {@link ModuleReference.url}
   * — `sha384-…` and friends.
   *
   * Required, not optional. Optional integrity is no integrity: the content
   * that omits it is exactly the content nobody checked. The hash is pinned and
   * the origin is not, which is what makes a mirror verifiable rather than
   * trusted.
   *
   * Implements: ENVELOPE-016, ENVELOPE-017.
   */
  integrity: string;
}

/**
 * Everything every entry carries, container or not.
 *
 * SPLIT OUT OF {@link WidgetReference} SO THE SCHEMA'S `dependentRequired` CAN BE
 * SAID IN TYPESCRIPT. `content-envelope.schema.json` states
 * `"dependentRequired": {"slots": ["aggregationPolicy", "unattemptedChildPolicy"]}`
 * and argues for it at length. An earlier revision of this file made all three
 * members independently optional and said in a doc comment that TypeScript could
 * not express the conditional. TypeScript can: a union of two halves, intersected
 * with this base, says exactly it. What TypeScript could not do was express it on
 * ONE interface, which is a different claim.
 *
 * The cost of getting that wrong is not cosmetic. A literal carrying `slots` and
 * neither policy compiled against the published type, was invalid against the
 * published schema, and at runtime made `aggregate.js` throw
 * `unattempted-child-policy-not-in-the-closed-set`, which the viewer turns into a
 * structural refusal of the whole container. A type that admits content the schema
 * rejects is worse than no type at all here, because it is the only contract a
 * TypeScript author ever sees.
 *
 * Implements: ENVELOPE-007, ENVELOPE-008, ENVELOPE-018, ENVELOPE-029.
 */
export interface WidgetReferenceBase {
  /**
   * An opaque authoring-time identifier, unique within the envelope but not
   * globally. It survives reordering, and it encodes nothing about the entry's
   * position in the `widgets` array.
   *
   * Implements: ENVELOPE-007, ENVELOPE-008.
   */
  widgetId: string;

  /** Implements: ENVELOPE-014, ENVELOPE-015, ENVELOPE-016. */
  module: ModuleReference;

  /**
   * The widget's authored configuration: inert JSON, never a code carrier,
   * never a template, never markup.
   *
   * Implements: ENVELOPE-018, ENVELOPE-019.
   */
  config: JsonValue;

  /**
   * The revision of *this widget's own* config schema that {@link
   * WidgetReferenceBase.config} was authored against — the declared version a
   * migration chain resolves from.
   *
   * Not {@link ContentEnvelope.schemaVersion}, which is the revision of the
   * envelope format itself. The two names resemble each other and describe
   * unrelated facts, set by different parties and moving for different reasons.
   *
   * It sits here rather than inside `config` so that a host can read it without
   * parsing widget-owned data: the chain has to be selected before the widget's
   * module loads. A reserved key inside `config` would put a magic name in
   * somebody else's namespace, where any implementer could collide with it by
   * accident.
   *
   * Implements: ENVELOPE-029.
   */
  configVersion: number;

  /**
   * Conditions making a child's availability depend on observed sibling state.
   *
   * Optional and unconditioned on `slots`: a container with no gating carries
   * none, and the schema's `dependentRequired` does not name it. A gate on an
   * entry with no slots names slots that do not exist, which
   * `packages/content-validate` reports as the dangling reference it is, rather
   * than a shape rule reporting it as a missing key. It therefore sits on the
   * BASE rather than in either half below.
   *
   * Implements: ENVELOPE-035.
   */
  gates?: readonly GatingCondition[];

  /**
   * The author's theme values for the widget's declared tokens: custom-property
   * name to one value of that token's declared syntax. A host applies only
   * declared names whose values match (ENVELOPE-037), over its own values
   * (ENVELOPE-038).
   *
   * Implements: ENVELOPE-036.
   */
  tokens?: Readonly<Record<`--${string}`, string>>;
}

/**
 * The three members an entry carries if and only if it is a container.
 *
 * ALL THREE REQUIRED TOGETHER, which is `dependentRequired` stated as a type. The
 * schema's argument for the conditional is that a container with no stated
 * aggregation policy has no reading — there is no default, because a default
 * would be a pedagogical judgement made on the author's behalf and hidden from
 * them — and the same is true of what it does about a child nobody touched.
 *
 * Implements: ENVELOPE-031, ENVELOPE-032, ENVELOPE-033, ENVELOPE-034.
 */
export interface WidgetReferenceContainerHalf {
  /**
   * The ordered places this widget holds other widgets.
   *
   * Its ABSENCE is what {@link WidgetReferenceLeafHalf} says, and absence is not
   * emptiness. An entry with no `slots` at all is an ordinary widget — the
   * flashcard, the rating, the short-answer box, and by far the most common
   * entry in any envelope, which takes the other arm of the union. A `slots`
   * array that is
   * present and empty is an author's statement that this widget composes other
   * widgets and currently composes none, which is a legitimate intermediate
   * state in an authoring tool and a container with nothing to show at render
   * time. A host renders the two differently, so `slots === undefined` and
   * `slots.length === 0` must stay distinguishable: test for the property, not
   * for its length.
   *
   * An array rather than a record keyed by `slotId`, because the authored order
   * is a fact the container presents and no JSON parser guarantees
   * key-iteration order. Reordering slots reorders a presentation; it renames
   * nothing, so it moves no learner's state.
   *
   * These properties sit here, on the container's own entry, rather than inside
   * {@link WidgetReferenceBase.config}: the host reads the slot list to decide
   * which children's modules to load, and it does that before the container's
   * own module runs. Same argument as {@link WidgetReferenceBase.configVersion},
   * and
   * none of these is a property of any child.
   *
   * Implements: ENVELOPE-031, ENVELOPE-032.
   */
  slots: readonly ContainerSlot[];

  /**
   * How this container's aggregate score is derived. Required whenever
   * {@link WidgetReferenceContainerHalf.slots} is present, and absent
   * otherwise — the schema states that conditional with `dependentRequired`,
   * and this half is where it is said in TypeScript.
   *
   * There is no default. A default would be a pedagogical judgement made on the
   * author's behalf and hidden from them.
   *
   * Implements: ENVELOPE-033.
   */
  aggregationPolicy: AggregationPolicy;

  /**
   * What this container does about a child the learner never touched. Its own
   * key, required on the same condition as {@link
   * WidgetReferenceContainerHalf.aggregationPolicy} and independent of it —
   * neither key's presence implies the other's, and the schema names both in one
   * `dependentRequired` entry rather than chaining them.
   *
   * Implements: ENVELOPE-034.
   */
  unattemptedChildPolicy: UnattemptedChildPolicy;
}

/**
 * The same three members, on an entry that is NOT a container.
 *
 * `?: undefined` RATHER THAN OMITTED, and the difference is the whole point.
 * Written as three absent members, the union's two arms would be structurally
 * compatible and TypeScript would accept `{…, slots}` with no policies by
 * matching the leaf arm and treating `slots` as excess — which is exactly the
 * literal the schema rejects. Declaring each as `?: undefined` makes the leaf arm
 * say "these keys are absent" rather than "these keys are unmentioned", so a
 * literal carrying `slots` can only be checked against the container half, where
 * both policies are required.
 *
 * A four-key leaf entry — `widgetId`, `module`, `config`, `configVersion` — is
 * still assignable to {@link WidgetReference} through this arm, unchanged. That
 * is the regression case `test/envelope.test.ts` pins.
 */
export interface WidgetReferenceLeafHalf {
  slots?: undefined;
  aggregationPolicy?: undefined;
  unattemptedChildPolicy?: undefined;
}

/**
 * One widget in a piece of content: the base, plus one of the two halves.
 *
 * A TYPE RATHER THAN AN INTERFACE, because a union cannot be an interface. The
 * published NAME is unchanged and so is every leaf entry's type; what changed is
 * that a container literal missing a policy no longer compiles, which is what the
 * schema has said since it was written.
 *
 * Implements: ENVELOPE-007, ENVELOPE-008, ENVELOPE-018, ENVELOPE-029,
 * ENVELOPE-031, ENVELOPE-032, ENVELOPE-033, ENVELOPE-034, ENVELOPE-035.
 */
export type WidgetReference = WidgetReferenceBase &
  (WidgetReferenceContainerHalf | WidgetReferenceLeafHalf);

/**
 * Attribution for a single asset — an image, a clip — rather than for the
 * document as a whole, because a document usually has several with different
 * provenance.
 *
 * Only {@link AssetAttribution.source} is required. It is the binding between
 * the record and the asset it describes: an asset reference in a widget's
 * configuration carries an absolute `https` URL, and a validator checks that
 * some entry here attributes that URL. Without a property naming the asset,
 * the two sides share no join key and the check cannot be written at all.
 *
 * The rest of the model stays optional, and stays open. This is the minimum a
 * cross-check needs, not a complete attribution vocabulary, and further fields
 * can arrive later without invalidating a check written against `source` today.
 *
 * Implements: ENVELOPE-025, ENVELOPE-026, ENVELOPE-030.
 */
export interface AssetAttribution {
  title?: string;
  license?: string;
  author?: string;

  /**
   * The absolute `https` URL of the asset this record attributes.
   *
   * The scheme is pinned, matching the reference it is checked against: an
   * entry able to name a `javascript:` or `data:` asset could satisfy the
   * cross-check by matching a reference that should never have been in the
   * content.
   *
   * Implements: ENVELOPE-030.
   */
  source: string;
}

/**
 * The reserved metadata block.
 *
 * Every property is optional — early content populates little beyond `title`.
 * The block is reserved in full now anyway, because adding attribution later
 * must be a matter of filling fields in rather than a schema change made after
 * content has been published against the old shape.
 *
 * Implements: ENVELOPE-025, ENVELOPE-026.
 */
export interface ContentMetadata {
  title?: string;
  license?: string;
  author?: string;
  source?: string;
  assets?: AssetAttribution[];
}

/**
 * A content envelope: the JSON document that says which widgets a piece of
 * content is made of, where their code comes from, and how each is configured.
 *
 * Note what is absent. There is no `index`, no `order`, and no `position`, at
 * any level — not because none has been needed yet, but because `ENVELOPE-027`
 * forbids one and the schema's `additionalProperties: false` rejects one. A
 * container's structure is expressed as named slots on the container's own
 * entry ({@link WidgetReferenceContainerHalf.slots}), where a host can read it before the
 * container's module loads. `ENVELOPE-027`'s subject is the child being placed,
 * and it is unmoved by that: no property here encodes any widget's position.
 *
 * Implements: ENVELOPE-002, ENVELOPE-003, ENVELOPE-006, ENVELOPE-027.
 */
export interface ContentEnvelope {
  /**
   * The envelope format revision: a monotonic integer, assigned independently
   * of the version of any software package.
   *
   * Implements: ENVELOPE-002, ENVELOPE-003.
   */
  schemaVersion: number;

  /**
   * The authoring-time identity of this content instance. With
   * {@link WidgetReferenceBase.widgetId} it forms the learner-state key tuple —
   * and a host with an enclosing attempt or placement context of its own
   * supplies that component from the context instead, because two copies of one
   * piece of content carry the same authored value.
   *
   * Implements: ENVELOPE-006, ENVELOPE-011, ENVELOPE-012, ENVELOPE-013.
   */
  contentInstanceId: string;

  /** Implements: ENVELOPE-007. */
  widgets: WidgetReference[];

  /**
   * Capability names this content was published against. An open set: a host
   * that does not recognise a name treats it as unsatisfied and says so.
   *
   * Implements: ENVELOPE-020, ENVELOPE-021, ENVELOPE-022, ENVELOPE-024.
   */
  requiredCapabilities?: CapabilityName[];

  /** Implements: ENVELOPE-025, ENVELOPE-026. */
  metadata?: ContentMetadata;
}
