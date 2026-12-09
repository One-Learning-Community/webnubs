/**
 * Types for the WebNubs host services channel.
 *
 * The normative definition is `spec/protocol/10-host-channel.md`. This file is a
 * second form of the same thing, and each declaration below names the
 * `CHANNEL-NNN` requirement it implements so the join key is visible from the
 * source rather than inferred from the shape.
 *
 * This module has no imports, and it must keep having none — not a sibling
 * module in this package, and not a platform global. The conformance suite
 * depends on this package, so a dependency added here crosses the conformance
 * boundary with it, and a widget author checking their handshake against these
 * types must get the same answer in a browser, in Node, and in a worker without
 * one of them reaching for a polyfill.
 *
 * One shape is deliberately absent: the framing a host uses to carry a service
 * call across a message port. CHANNEL-019 makes that framing non-normative, and
 * declaring it in the protocol's own published types would make it a public
 * contract by the back door — every later change to it a breaking change to a
 * package third parties depend on. A host that isolates a widget supplies both
 * halves of its own transport; nothing outside that host needs to name its
 * frames.
 */

/**
 * A JSON value: objects, arrays, strings, numbers, booleans, and null, and
 * nothing else.
 *
 * This is a structural duplicate of the declarations in `./envelope.ts` and
 * `./state.ts`, and the duplication is deliberate. The three modules are
 * separate published entry points with no barrel between them, and importing
 * across them to save nine lines would put an edge in a package whose defining
 * property is that it has none.
 *
 * Implements: CHANNEL-018.
 */
export type JsonValue =
  null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

/**
 * The subset of `AbortSignal` this channel uses, declared structurally rather
 * than referenced by name.
 *
 * A real `AbortSignal` satisfies this, which is the point — `CallOptions.signal`
 * takes the platform's own object and no adapter is needed. What is avoided is
 * the reference: this package compiles against `lib: ["es2022"]` with no
 * platform library, so naming the global `AbortSignal` here would make the
 * package's types depend on where they are consumed, in a file whose entire
 * purpose is that a widget author and a host author read the same contract. The
 * three members below are what a host needs to honour a cancellation and
 * nothing more; a wider surface would be a wider claim about the caller's
 * object than this specification makes.
 *
 * Implements: CHANNEL-013.
 */
export interface AbortSignalLike {
  /** Whether cancellation has already been requested. */
  readonly aborted: boolean;

  /** Subscribe to the cancellation that has not happened yet. */
  addEventListener(type: 'abort', listener: () => void): void;

  /** Unsubscribe, so a settled call stops holding its caller's signal. */
  removeEventListener(type: 'abort', listener: () => void): void;
}

/**
 * The revision of this specification a host announces during discovery.
 *
 * A string, and specifically the specification's own revision rather than a
 * channel version of its own. A separate channel version would be a number with
 * no published meaning, joinable to nothing, and it would immediately raise the
 * question of which of the two a conformance claim was made against.
 * CHANNEL-004 compares two of these by major equality with the host's minor
 * greater than or equal to the widget's — inclusive at the boundary, which is
 * the case that gets implemented as a strict comparison by someone reading
 * quickly.
 *
 * Implements: CHANNEL-003.
 */
export type ProtocolRevision = string;

/**
 * What a host writes onto the discovery event's `detail` before the dispatch of
 * that event returns.
 *
 * Both fields are nullable rather than optional, and that is the whole design
 * of the split handshake expressed as a type. `null` rather than an absent key
 * means "no host answered" and "a host answered with nothing" are one case
 * reached by one check, so a widget decides between adopting a host, refusing an
 * incompatible one, and falling back to the default host of STANDALONE-005
 * without a timer and without distinguishing two spellings of absence. A shape
 * with optional keys would have permitted a third state — present but
 * `undefined` — that means the same thing and reads differently.
 *
 * Implements: CHANNEL-001, CHANNEL-002.
 */
export interface HostDiscoveryDetail {
  /**
   * The revision the answering host implements, or `null` when no host answered.
   *
   * Implements: CHANNEL-003.
   */
  version: ProtocolRevision | null;

  /**
   * The connect function the answering host supplied, or `null` when no host
   * answered.
   *
   * Implements: CHANNEL-002.
   */
  connect: ConnectFn | null;
}

/**
 * The function a host sets on the discovery detail, called by a widget that has
 * decided the host is compatible.
 *
 * Set synchronously, called asynchronously. Everything that has to be decidable
 * without a timer — host presence, host compatibility — is settled by the time
 * the dispatch of the discovery event returns; only the capability grant, and on
 * an isolated transport the port exchange, is allowed to take time.
 *
 * Implements: CHANNEL-002, CHANNEL-010.
 */
export type ConnectFn = (request: ConnectRequest) => Promise<ServiceGrant>;

/**
 * The four services a widget may declare, and therefore may call.
 *
 * Four rather than six, and the two absences are the interesting part. The
 * closed service surface has six members; the other two are host-initiated —
 * preferences are pushed to the widget under LIFECYCLE-023 and `focus` is
 * mandatory on every widget under FOCUS-001 — so neither is declinable by a
 * widget or refusable by a host, and listing them would suggest otherwise. The
 * declaration therefore means exactly one thing, and an administrator reading a
 * manifest can read it as one sentence: this is what the widget calls.
 *
 * Note the name collision, which is real and is not a naming accident to be
 * tidied up. `spec/protocol/02-content-envelope.md` §8 defines
 * `requiredCapabilities` on the content envelope. Those are *deployment*
 * capabilities — an open set, describing what a deployment must be able to
 * render, refused by the host at render time. These are *service* capabilities:
 * a closed set of four, describing what a widget calls, enforced at connect
 * time. They are different sets with different lifetimes and different
 * enforcement points, and a host that validated one against the other would
 * reject correct content.
 *
 * Implements: CHANNEL-008.
 */
export type DeclarableService = 'readState' | 'writeState' | 'recordEvent' | 'announce';

/**
 * What a widget hands a host's connect function: the services it declared, and
 * optionally what it calls itself.
 *
 * An absent or empty `capabilities` is an empty declaration — a widget that
 * calls nothing — and never a grant of everything. The permissive reading is the
 * one worth writing down because it is the one a host implementer reaches for
 * when a widget sends nothing: treating the empty case as "no restriction"
 * inverts the requirement exactly, and it does so silently, because every widget
 * on the page keeps working while the enforcement of CHANNEL-011 quietly stops
 * happening.
 *
 * `widgetName` is for the message CHANNEL-010 requires a thrower to produce. It
 * is diagnostic text and nothing else — a host must not key a grant, a store, or
 * a policy off it.
 *
 * Implements: CHANNEL-007, CHANNEL-012.
 */
export interface ConnectRequest {
  /**
   * The widget's frozen `capabilities` export, as declared.
   *
   * Implements: CHANNEL-007, CHANNEL-009.
   */
  capabilities: readonly DeclarableService[];

  /** Diagnostic name, used in a refusal message. */
  widgetName?: string;
}

/**
 * The complete telemetry vocabulary, as the recording service accepts it: four
 * event shapes discriminated on `verb`.
 *
 * THIS IS A STRUCTURAL DUPLICATE OF `./telemetry.ts`'s DECLARATIONS, AND THE
 * DUPLICATION IS THE DESIGN RATHER THAN AN OVERSIGHT TO BE TIDIED UP. This
 * module has no imports and must keep having none — not a sibling, not a barrel.
 * The conformance suite depends on this package, so an edge added here crosses
 * the conformance boundary with it, and a widget author checking their handshake
 * against these types must get the same answer in a browser, in Node, and in a
 * worker. `JsonValue` above is duplicated for exactly this reason and by exactly
 * this rule; this is the same trade made a second time, at a larger size.
 *
 * The two declarations are structurally identical, so a `TelemetryEvent` built
 * against `./telemetry.ts` is assignable here and a consumer never has to know
 * which one it holds. What keeps them in step is not an import: it is
 * `spec/requirements.json`, the shared `TELEMETRY-NNN` citations on both sides,
 * and `schemas/telemetry-event.schema.json` — three joins that a divergence
 * fails, as against one that a divergence silently satisfies.
 *
 * Implements: TELEMETRY-001, TELEMETRY-002, TELEMETRY-004.
 */
export type TelemetryEvent =
  | AttemptStartedEvent
  | ItemRespondedEvent
  | ResultScoredEvent
  | ProgressChangedEvent;

/**
 * The one place data this specification does not define is allowed to travel: an
 * object keyed by a namespace owned by whoever defined the data.
 *
 * An adapter drops an entry whose namespace has not been registered with it
 * (TELEMETRY-034) and may forward one that has (TELEMETRY-035). Keeping every
 * extension under a single named property is what makes dropping a cheap,
 * obviously-correct operation rather than a schema-aware rewrite of the event.
 *
 * LEARNER IDENTITY NEVER TRAVELS HERE. TELEMETRY-022 excludes it from the event
 * entirely, and a namespace is not a loophole in that — an extension is the
 * escape hatch for data this specification does not *define*, never for data it
 * *forbids*. `additionalProperties: false` in the schemas is what enforces the
 * rest of the event's shape; this paragraph is what a reviewer checks an
 * extension against, because a namespace by construction cannot be validated
 * against a schema nobody has.
 *
 * Implements: TELEMETRY-032, TELEMETRY-033, TELEMETRY-034.
 */
export interface TelemetryExtensions {
  [namespace: string]: JsonValue;
}

/**
 * What every telemetry event carries regardless of its verb.
 *
 * Note what is absent: no timestamp, no learner identity, no sequence number, no
 * container, no position. Each absence is a requirement rather than an oversight
 * — the host derives every one of them from the event's origin under
 * TELEMETRY-020 and TELEMETRY-021, which is what makes them unspoofable by a
 * widget rather than merely undocumented.
 *
 * Implements: TELEMETRY-020, TELEMETRY-022, TELEMETRY-032.
 */
interface TelemetryEventCommon {
  /** Implements: TELEMETRY-032, TELEMETRY-033. */
  extensions?: TelemetryExtensions;
}

/**
 * The shape of the interaction a response was given to.
 *
 * Implements: TELEMETRY-009.
 */
export type ItemKind =
  | 'choice'
  | 'text-entry'
  | 'numeric'
  | 'matching'
  | 'ordering'
  | 'rating'
  | 'other';

/**
 * How a widget graded a response, where it graded one at all.
 *
 * Implements: TELEMETRY-010, TELEMETRY-011.
 */
export type Judgement = 'correct' | 'incorrect' | 'partial' | 'unjudged';

/**
 * A new attempt at the widget's content has begun.
 *
 * `Record<string, never>` rather than `{}`, because `{}` in TypeScript means
 * "anything but null or undefined" and would accept a populated object.
 *
 * Implements: TELEMETRY-005, TELEMETRY-006, TELEMETRY-007.
 */
export interface AttemptStartedEvent extends TelemetryEventCommon {
  verb: 'attempt.started';
  payload: Record<string, never>;
}

/**
 * The learner answered one item.
 *
 * Implements: TELEMETRY-008, TELEMETRY-009, TELEMETRY-010, TELEMETRY-011,
 * TELEMETRY-012.
 */
export interface ItemRespondedEvent extends TelemetryEventCommon {
  verb: 'item.responded';
  payload: {
    /**
     * Identifies the item within the widget. Not globally unique and not
     * meaningful outside the widget that emitted it — the host supplies the rest
     * of the context from the event's origin (TELEMETRY-021).
     *
     * Implements: TELEMETRY-008.
     */
    itemId: string;

    /** Implements: TELEMETRY-008, TELEMETRY-009. */
    itemKind: ItemKind;

    /** Implements: TELEMETRY-008. */
    response: JsonValue;

    /** Implements: TELEMETRY-010, TELEMETRY-011. */
    judgement?: Judgement;

    /** Implements: TELEMETRY-012. */
    weight?: number;
  };
}

/**
 * The widget has a score, a completion state, or both. The two are independent
 * dimensions and stay that way through the neutral stream; there is no raw,
 * maximum, scaled, or success property, and adding one is a requirement
 * violation rather than a convenience.
 *
 * Implements: TELEMETRY-013, TELEMETRY-014, TELEMETRY-015, TELEMETRY-017.
 */
export interface ResultScoredEvent extends TelemetryEventCommon {
  verb: 'result.scored';
  payload: {
    /** Normalised to the closed interval 0 to 1. Implements: TELEMETRY-013. */
    score: number;

    /** Implements: TELEMETRY-013, TELEMETRY-014. */
    complete: boolean;
  };
}

/**
 * The learner advanced through content that has no score.
 *
 * Implements: TELEMETRY-018, TELEMETRY-019.
 */
export interface ProgressChangedEvent extends TelemetryEventCommon {
  verb: 'progress.changed';
  payload: {
    /** Normalised to the closed interval 0 to 1. Implements: TELEMETRY-018. */
    progress: number;
  };
}

/**
 * The call signature of each declarable service.
 *
 * Written as one interface so {@link ServiceGrant} can be a mapped type that
 * cannot omit a member. The alternative — four optional properties on an
 * object type — is the shape CHANNEL-010 exists to forbid, because an omitted
 * service produces a `TypeError` about calling `undefined` at the widget's call
 * site instead of a message naming the declaration that would permit the call.
 *
 * Implements: CHANNEL-013, CHANNEL-016, CHANNEL-017.
 */
export interface DeclarableServiceCalls {
  /**
   * Read the learner state stored under a scope.
   *
   * Implements: CHANNEL-013, CHANNEL-016.
   */
  readState(scope: StateScope, options?: CallOptions): Promise<ReadStateResponse>;

  /**
   * Write the learner state stored under a scope.
   *
   * Implements: CHANNEL-013, CHANNEL-016.
   */
  writeState(
    scope: StateScope,
    value: JsonValue,
    options?: CallOptions,
  ): Promise<WriteStateResponse>;

  /**
   * Record a telemetry event. Returns nothing, so there is nothing to await —
   * a widget that awaited a fire-and-forget service would have made telemetry a
   * blocking step of its own rendering while satisfying the letter of
   * LIFECYCLE-021.
   *
   * ONE PARAMETER, AND THE UNION. This shape is what TELEMETRY-002 has required
   * all along, so correcting it is a correction of a type that never matched its
   * own specification and **not** a specification change — nothing in
   * `spec/protocol/05-telemetry.md` moved to permit it. The form that was here
   * before, a free `type: string` with a loose payload beside it, is named in
   * TELEMETRY-002's own rationale as the anti-pattern the requirement exists to
   * forbid: with a union an unenumerated verb fails to typecheck and fails schema
   * validation; with a string parameter it reaches the dashboard, where it is
   * indistinguishable from a verb nobody has built a report for yet.
   *
   * THE ABSENCE OF A SECOND PARAMETER IS ALSO A GUARANTEE. TELEMETRY-020 and
   * TELEMETRY-021 require the host to derive an event's context — its container,
   * its position, its ordering, the learner it belongs to — from the event's
   * origin rather than from anything the widget said. A second parameter is
   * somewhere for a widget to say it anyway, and a host that trusted it would be
   * accepting attribution from the one participant with a motive to get it wrong.
   * There is no parameter to spoof, which is a stronger claim than a rule against
   * spoofing.
   *
   * Implements: CHANNEL-017, TELEMETRY-002, TELEMETRY-004.
   */
  recordEvent(event: TelemetryEvent): void;

  /**
   * Announce a message through the host-owned live region. Returns nothing, for
   * the reason `recordEvent` returns nothing.
   *
   * Implements: CHANNEL-017.
   */
  announce(message: string): void;
}

/**
 * What learner state is read and written under: the tuple of the content
 * instance and the widget, carried as an object because it crosses the channel.
 *
 * This is a structural duplicate of the pair `./state.ts` expresses as
 * `StateKey`, and it is a duplicate for the same reason `JsonValue` above is —
 * no edge in a package defined by having none. Reducing the pair to one
 * identifier is a data-isolation defect and not a simplification: copy a page or
 * import a package twice and two live instances carry the same authoring-time
 * `widgetId`, so a widget-only key makes one learner's answer on the copied page
 * the same stored value as their answer on the original (ENVELOPE-011,
 * ENVELOPE-012).
 *
 * Implements: CHANNEL-018.
 */
export interface StateScope {
  contentInstanceId: string;
  widgetId: string;
}

/**
 * The object a host's connect function resolves to: every declarable service
 * name, always, with the undeclared ones bound to functions that throw.
 *
 * A mapped type over {@link DeclarableService} rather than an interface listing
 * four properties, because a mapped type cannot go stale. Should the declarable
 * set ever change by a specification minor, this grant gains or loses the member
 * in the same edit; a hand-written list would keep compiling while describing
 * the previous revision.
 *
 * Every member is present and none is optional, which is CHANNEL-010's
 * structural enforcement expressed as a type: a host builds this object by
 * picking from a complete service map, so there is no code path by which an
 * undeclared call reaches a service and no check a host implementer can forget.
 * The throwers are the only throws in the entire service surface — everything
 * else that can go wrong is an unsuccessful response under CHANNEL-016 — because
 * an undeclared call is a programming mistake discoverable before the widget is
 * ever installed, while a timeout is a runtime condition every widget handles in
 * production.
 *
 * `readonly` is an honesty boundary and **not** a security boundary. The widget
 * and this object share a realm and hold the same privileges; a widget that
 * wants to reconstruct a service it did not declare can do so, and nothing in
 * this specification prevents it. What the frozen grant prevents is a widget
 * quietly patching a thrower out of its own grant and then claiming conformance.
 * Capability enforcement that holds against a hostile widget lives at install
 * time, and CHANNEL-011 is what enforces the declaration on the host's side
 * regardless of this object.
 *
 * Implements: CHANNEL-010, CHANNEL-012.
 */
export type ServiceGrant = {
  readonly [Service in DeclarableService]: DeclarableServiceCalls[Service];
};

/**
 * The complete set of failure codes an unsuccessful call can carry.
 *
 * Closed at six for the same reason the telemetry verb vocabulary is closed:
 * free text is how two hosts spell one failure two ways, and once they have, no
 * report can join across them and no widget can branch on them.
 *
 * - `timeout` — the caller's deadline under CHANNEL-014 expired before an answer
 *   arrived. The host may still be working; the caller has stopped waiting.
 * - `aborted` — the caller's own abort signal fired before an answer arrived.
 * - `refused` — the host declined the call under CHANNEL-011, because the widget
 *   did not declare the service it named.
 * - `transport` — the connection carrying the call failed or was closed, so no
 *   answer can arrive on it.
 * - `payload` — a value could not cross the channel, because the argument or the
 *   response was not something the structured clone algorithm can clone
 *   (CHANNEL-018).
 * - `budget` — the host declined the write because committing it in full would
 *   exceed the capacity of the store the state is written to (STATE-014).
 *
 * `budget` and `refused` are separate members deliberately, and collapsing them
 * is the shortcut this list exists to prevent. `refused` means the widget asked
 * for something it never declared — a manifest error, permanent for the life of
 * the installed widget, whose only correct response is to stop calling. `budget`
 * means the widget was allowed to write, the call was well-formed, and a smaller
 * payload would have succeeded. A widget handed one code for both must treat
 * both the same way: it retries a permanently-refused call forever, or it
 * abandons a write it could have made fit. STATE-014 exists to leave that
 * decision with the widget, and one code for two facts takes it back.
 *
 * **This union is closed.** A condition that does not fit one of the six is a
 * condition the specification has not described yet, and describing it is the
 * work — adding a seventh string here is not.
 *
 * Implements: CHANNEL-016.
 */
export type FailureCode = 'timeout' | 'aborted' | 'refused' | 'transport' | 'payload' | 'budget';

/**
 * How every unsuccessful host service call arrives: a plain object carrying
 * `ok: false` and one of the six codes.
 *
 * A plain object and specifically **not** an `Error` subclass, and that is a
 * correctness requirement rather than an ergonomic preference. The structured
 * clone algorithm preserves only `name`, `message` and `stack` on an error and
 * drops every own property it carries — including a `code`. A refusal sent as an
 * error therefore arrives across a message port as something the widget cannot
 * reliably read, while working perfectly under a same-realm host, so the defect
 * surfaces the first time anyone runs the widget under isolation and looks
 * nothing like the change that caused it.
 *
 * Nothing on this channel rejects or throws to report a failure, except the
 * CHANNEL-010 thrower. The cost of that uniformity is stated rather than hidden:
 * cancelling a call resolves it with `aborted` instead of rejecting with the
 * platform's `AbortError`, so a developer who writes `catch (e) { if (e.name ===
 * 'AbortError') … }` out of habit will find that branch never runs.
 *
 * Implements: CHANNEL-015, CHANNEL-016.
 */
export interface FailureResponse {
  readonly ok: false;
  readonly code: FailureCode;
}

/**
 * What a state read resolves to: found-or-not with a value, or a failure.
 *
 * `found` is explicit rather than signalled by an absent `value`, because a
 * widget storing `undefined`-adjacent state and a host with nothing stored would
 * otherwise be indistinguishable. A widget that checks `ok` first handles every
 * case this specification defines, and LIFECYCLE-019 falls straight out of the
 * check: an unsuccessful read means no prior state, so the widget starts clean.
 *
 * Implements: CHANNEL-016.
 */
export type ReadStateResponse =
  | {
      readonly ok: true;
      readonly found: boolean;
      readonly value?: JsonValue;
    }
  | FailureResponse;

/**
 * What a state write resolves to: success, or a failure.
 *
 * There is no partial success and no byte count. LIFECYCLE-020 forbids a widget
 * treating a write as having succeeded before the response says so, and a
 * response carrying anything a widget could read as "mostly written" would
 * reintroduce exactly the guess that requirement removes.
 *
 * Implements: CHANNEL-016.
 */
export type WriteStateResponse = { readonly ok: true } | FailureResponse;

/**
 * The final options argument of the two request/response services.
 *
 * Both fields are the caller's, and that is the requirement rather than a
 * convenience. The failure CHANNEL-014 exists to catch is a host that never
 * resolves — and a host that never resolves is also a host that never fires its
 * own timeout, so a deadline enforced at the host is exactly the deadline that
 * is absent when it is needed. The guarantee has to live at the caller, where it
 * can be kept without the peer's cooperation. A host may enforce limits of its
 * own, and should; that is in addition to this, never instead of it.
 *
 * Cancellation through `signal` is best-effort at the host. By the time any
 * cancellation crosses a transport the call has already settled at the caller,
 * so what the signal buys is that the host *may* stop early, not that it will.
 * The two fields compose rather than compete: `AbortSignal.any()` and
 * `AbortSignal.timeout()` are how a per-call deadline and a caller's own
 * cancellation combine without either side inventing a protocol for it.
 *
 * Implements: CHANNEL-013, CHANNEL-014.
 */
export interface CallOptions {
  /** The caller's cancellation, honoured best-effort by the host. */
  readonly signal?: AbortSignalLike;

  /**
   * The caller's deadline in milliseconds. Absent means the implementation's
   * published default, which is a default and not a constant precisely so a
   * widget that knows its own embedding can say so.
   */
  readonly timeout?: number;
}
