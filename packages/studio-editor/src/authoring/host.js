// The studio's half of the authoring channel.
//
// D-17's whole claim is that the authoring surface is new service NAMES and not new
// machinery, and this file is where that claim is either true or a slogan. The
// correlation, the settle-once guarantee, the deadline, the payload narrowing and the
// closed failure-code vocabulary all come from `@webnubs/widget-base` unchanged. What is
// added here is one name, its obligations, and the host-side dispatch that refuses
// everything else.
//
// A SECOND CHANNEL INVENTED HERE WOULD BE THE THING `10-host-channel.md` EXISTS TO
// PREVENT, so it is worth naming what is imported rather than rewritten: `createChannel`
// correlates a call and guarantees it settles without the peer's cooperation;
// `createDirectTransport` carries a frame and narrows its payload through
// `structuredClone`, so a field that passes a DOM node or a class instance fails
// identically here and under isolation; `FAILURE_CODES` is CHANNEL-016's closed five, and
// every code this module produces is a member of it, asserted by test rather than by
// inspection.
//
// WHAT COULD NOT BE REUSED, AND WHY THAT IS CORRECT RATHER THAN A GAP. `buildGrant` is
// closed over `DECLARABLE` — the four RUNTIME services — and there is no argument by which
// it can attenuate over a different set. Making it reusable would mean adding `pickAsset`
// to `DECLARABLE`, which is exactly what `12-authoring-channel.md` opens by forbidding:
// the runtime service surface is closed at six by LIFECYCLE-016 and the count stays six.
// So the attenuation is written again here, over the authoring set, reproducing
// `grant.js`'s SHAPE deliberately — the check-then-index ordering, the message that names
// the offender and the legal set and whose defect it is, and the frozen result. Two copies
// of twenty lines is the cheaper price, and it is the same price `CONF-01` already pays
// for the conformance suite's own host.
//
// THE CONFORMANCE SUITE'S HOST IS NOT IMPORTED AND MUST NOT BE. `packages/conformance/src/host/`
// deliberately writes its capability attenuation from the published specification text
// rather than by importing the reference client, because a suite that imported the
// reference client could not fail a reference client that was wrong. A dependency-cruiser
// rule fences it off in that direction; this comment is the fence in the other one.
//
// WHERE ENFORCEMENT ACTUALLY HAPPENS, WHICH IS NOT WHERE A READER EXPECTS. `grant.js`
// binds an undeclared name to a thrower in the caller's realm, and that is right for a
// widget built on the substrate. It is not sufficient here, and AUTHORING-024's rationale
// says why: a hand-written custom field — the field this project's neutrality constraint
// exists to make possible — may never construct a grant object at all, so a host enforcing
// capabilities only through the object it handed out would enforce nothing against
// precisely the implementer whose independence is the point. So every name is bound to a
// channel call and the HOST refuses at the wire (AUTHORING-030, CHANNEL-011), which is
// enforcement that does not depend on the field having cooperated.
//
// AND A REFUSAL IS NEVER A SILENT NO-OP (AUTHORING-031). The tempting implementation of a
// refusal is to return quietly, and it produces a field whose picker button appears to
// work and never opens anything, with no error, no code and no name for the field author
// to search for. A refusal that names itself sends them to the one line that fixes it.
//
// This module imports `@webnubs/widget-base` and `./services.js`.

import { createChannel, createDirectTransport, FAILURE_CODES } from '@webnubs/widget-base';
import { AUTHORING_SERVICES, PICK_ASSET, PICK_OUTCOME } from './services.js';

/**
 * The two codes this file can produce, written as literals and checked against the closed
 * set at module load.
 *
 * Literals rather than indices, for `transport/direct.js`'s reason: an index that misses
 * yields `undefined` silently, and a literal that has gone stale still reads correctly —
 * so the link is enforced where it can actually fail, at the earliest and cheapest moment.
 *
 * `REFUSED` is CHANNEL-011's declined call. `PAYLOAD` is every condition in which this
 * host cannot produce an answer worth passing on: a picker that returned something that is
 * not an absolute `https` URL, an envelope this host cannot write an attribution into, and
 * a handler that threw. NO SIXTH CODE IS INVENTED FOR ANY OF THEM — CHANNEL-016 closes the
 * set precisely so that a consumer can branch exhaustively, and a condition that does not
 * fit one of the five is a condition the specification has not described yet.
 */
const REFUSED = 'refused';
const PAYLOAD = 'payload';

if (!FAILURE_CODES.includes(REFUSED) || !FAILURE_CODES.includes(PAYLOAD)) {
  throw new Error(
    `authoring/host.js speaks a vocabulary codes.js no longer has: expected '${REFUSED}' ` +
      `and '${PAYLOAD}' in FAILURE_CODES, which holds ${FAILURE_CODES.join(', ')}.`,
  );
}

/**
 * The static export a custom field declares its authoring services on (AUTHORING-024).
 *
 * READ WITHOUT INSTANTIATING THE ELEMENT, which is CHANNEL-007's mechanism reused so that
 * it buys the same property: the administrator auditing an install, the host at connect
 * time, and the conformance suite all read the same array, and none of the three has to
 * run the field to do it. A declaration cannot therefore differ between the audit and the
 * run.
 */
export const AUTHORING_DECLARATION = 'authoring';

/**
 * Read a field class's declaration without constructing anything.
 *
 * THROUGH A DESCRIPTOR, so that a class which inherits `authoring` from a base it extends
 * does not silently borrow that base's declaration — and so that an accessor is refused
 * rather than run, because running one would execute field-supplied code inside the
 * function whose job is to decide what that field may do. `schema/read.js` makes the same
 * argument about a widget's JSON; this is the same argument about a widget's class.
 *
 * An absent declaration is an EMPTY declaration and never a full grant. The asymmetry is
 * deliberate and matches `buildGrant`'s: failing open here would grant everything to the
 * field that said nothing, which is the field an administrator has the least information
 * about.
 *
 * @param {unknown} fieldClass The custom element's constructor.
 * @returns {ReadonlyArray<string>}
 */
export function readDeclaration(fieldClass) {
  if (typeof fieldClass !== 'function') return Object.freeze([]);
  const descriptor = Object.getOwnPropertyDescriptor(fieldClass, AUTHORING_DECLARATION);
  if (descriptor === undefined || !('value' in descriptor)) return Object.freeze([]);
  return Array.isArray(descriptor.value) ? descriptor.value : Object.freeze([]);
}

/**
 * Refuse a declaration that names something outside the closed set (AUTHORING-026).
 *
 * THE VALIDATION RUNS BEFORE ANY DECLARED NAME IS USED TO INDEX ANYTHING, and the ordering
 * is the security property rather than a stylistic preference: a declaration is data that
 * arrived with the field, and a string like `constructor` or `__proto__` used as an index
 * resolves to something callable on almost any object. Checking first means such a string
 * never reaches an index operation at all. This is `grant.js`'s ordering, reproduced.
 *
 * It THROWS rather than resolving, which is the one place in this file that does, and for
 * `grant.js`'s reason: a declaration naming a service that does not exist is a programming
 * mistake in the field, discoverable before the field is ever installed, and a mistake
 * that resolved quietly is a mistake nobody found. Every RUNTIME condition below is a
 * resolved `{ok: false, code}`.
 *
 * @param {ReadonlyArray<string>} declared
 * @param {string} fieldName For the message. The person reading it is the field's author.
 * @returns {Set<string>}
 */
function grantedNames(declared, fieldName) {
  for (const name of declared) {
    if (!AUTHORING_SERVICES.includes(name)) {
      throw new Error(
        `${fieldName} declared the authoring service "${String(name)}", which does not ` +
          `exist. The declarable authoring services are: ${AUTHORING_SERVICES.join(', ')}. ` +
          "This is a defect in the widget's packaging rather than a runtime condition, so " +
          'it is refused here rather than ignored — a declaration nobody reads is an audit ' +
          'record that lies.',
      );
    }
  }
  return new Set(declared);
}

/**
 * Is this an absolute `https` URL?
 *
 * PINNED ON BOTH HALVES OF THE JOIN, for ENVELOPE-030's reason: an attribution entry that
 * could name a `data:` or `javascript:` asset could satisfy FORM-025's cross-check by
 * matching a reference that had no business being in the document. So the picker's return
 * value is checked here and the attribution it writes carries the same string.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
function isHttpsUrl(value) {
  if (typeof value !== 'string') return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Record an attribution entry for a chosen asset (AUTHORING-029).
 *
 * WRITTEN BEFORE THE CALL RESOLVES, AND THAT ORDERING IS WHAT MAKES THE PICKER USABLE
 * RATHER THAN MERELY PRESENT. FORM-024 requires an `asset-ref` value to be an absolute
 * `https` URL and FORM-025 requires a host to REJECT such a value when `metadata.assets`
 * carries no entry attributing it. A picker that returned a URL and recorded nothing would
 * therefore hand an author a value the validator refuses the moment they blur the field —
 * and an authoring tool that offers a button whose only effect is to produce an error is
 * worse than an authoring tool with no button.
 *
 * The attribution is recorded by the party performing the pick, at the moment of the pick,
 * when the media library that knows the asset's provenance is the thing answering. Nobody
 * else is in a position to supply it.
 *
 * IDEMPOTENT ON `source`. Picking the same asset twice is ordinary — two fields on one
 * form may reference one image — and a second entry for one asset is a duplicate record
 * that satisfies the cross-check while making the envelope's attribution list wrong.
 *
 * THE SHAPE IS VALIDATED AND NEVER COERCED, AND EVERY REFUSAL IS DECIDED BEFORE ANYTHING
 * IS WRITTEN. The previous implementation was an `??=` chain, and `??=` assigns only when
 * the left side is NULLISH — so an envelope carrying `metadata: 42` left `metadata` a
 * primitive and the next assignment threw in strict code, and one carrying
 * `metadata: {assets: {}}` reached a call to a `some` that is not a function. Either throw
 * propagated out of this function, out of the awaited handler in `dispatch`, and into
 * `void dispatch(frame)` — where nothing caught it. The field's `pickAsset()` promise then
 * sat until the channel's deadline expired and reported `timeout`, which handed the FIELD'S
 * AUTHOR a deadline expiry for a defect in the HOST'S OWN DOCUMENT and sent them looking in
 * a place they cannot even see.
 *
 * REFUSE RATHER THAN REPAIR, IN EVERY "PRESENT BUT WRONG SHAPE" CASE. Repairing would
 * discard data the host's own document carries, silently, in the one document the studio is
 * about to publish — and it would do it at the moment an author is least likely to look. An
 * ABSENT member is created, because an envelope that never had a `metadata` has nothing to
 * lose; a PRESENT one of the wrong type is somebody's data.
 *
 * @param {unknown} envelope The content envelope being edited. Mutated on success only:
 *   this is the studio's own document and the host is the party the specification puts in
 *   charge of this list.
 * @param {{source: string, [key: string]: unknown}} entry
 * @returns {boolean} Whether the entry could be recorded. `false` is a refusal the caller
 *   must turn into a resolved failure, never a condition it may ignore.
 */
function recordAttribution(envelope, entry) {
  if (!isRecord(envelope)) return false;

  const metadata = envelope.metadata;
  if (metadata !== undefined && !isRecord(metadata)) return false;

  const existing = metadata === undefined ? undefined : metadata.assets;
  if (existing !== undefined && !Array.isArray(existing)) return false;

  // EVERY REFUSAL IS BEHIND US, so nothing below can leave the envelope half-written.
  const target = metadata ?? (envelope.metadata = {});
  const assets = Array.isArray(target.assets) ? target.assets : (target.assets = []);

  if (!assets.some((entered) => entered?.source === entry.source)) assets.push({ ...entry });
  return true;
}

/**
 * Is this a plain object rather than `null`, a primitive, or an array?
 *
 * AN ARRAY IS REFUSED RATHER THAN WRITTEN INTO, which is stricter than a bare `typeof`
 * test and deliberately so: `typeof [] === 'object'`, so a `metadata: []` would otherwise
 * take an expando property and produce an envelope whose attribution list is invisible to
 * everything that reads it as an object. `custom-field/mount.js`'s `describeType` makes the
 * same judgement about the same ambiguity.
 *
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Build the studio's authoring host.
 *
 * @param {object} [options]
 * @param {object} [options.envelope] The content envelope being edited. The picker writes
 *   its attribution entries into `metadata.assets` here.
 * @param {() => Promise<unknown>} [options.pickAsset] THE PICKER, AS A RESOLVABLE SEAM
 *   RATHER THAN A USER INTERFACE. The full picker is out of this phase's scope by
 *   decision, and taking it as a construction argument is what lets the channel, the
 *   grant, the refusal and the attribution join all be built and asserted now without
 *   waiting for a media library. It resolves with `{source}` for a chosen asset, or with
 *   `null` for a cancellation. The default cancels, which is the outcome a studio with no
 *   picker wired should produce — an unimplemented picker that resolved with an asset
 *   would be a studio inventing content.
 * @param {number} [options.timeoutMs] The channel's per-call deadline. A picker is a
 *   dialogue with a person, so a caller embedding a real one will want this longer than
 *   the channel's five-second default.
 * @returns {Readonly<{connect: Function, services: ReadonlyArray<string>}>}
 */
export function createAuthoringHost(options = {}) {
  const { envelope = {}, pickAsset = async () => null, timeoutMs } = options;

  /**
   * The one service, on the host's side of the wire.
   *
   * @returns {Promise<object>}
   */
  async function performPickAsset() {
    const picked = await pickAsset();

    // Cancellation is an OUTCOME and not a failure. See `services.js`.
    if (picked === null || picked === undefined) {
      return { ok: true, outcome: PICK_OUTCOME.cancelled };
    }

    const source = /** @type {{source?: unknown}} */ (picked).source;
    if (!isHttpsUrl(source)) {
      // A picker that resolved with something that is not an absolute `https` URL has
      // broken AUTHORING-028, and the field is not the party at fault — so this is a
      // resolved failure carrying a code from the closed five rather than a throw, and
      // never a value passed on to become content.
      return { ok: false, code: PAYLOAD };
    }

    // BEFORE RESOLVING, ALWAYS. See `recordAttribution`.
    if (!recordAttribution(envelope, /** @type {{source: string}} */ (picked))) {
      // An envelope this host cannot write an attribution into would hand the author a
      // value FORM-025 refuses the moment they blur the field, so it is a resolved failure
      // rather than a value passed on to become content — the same judgement the scheme
      // refusal above makes, about the same call, from the other end of the join.
      //
      // AND IT IS A RESOLVED CODE RATHER THAN A THROW FOR A SECOND REASON THAT IS NOT THE
      // FIRST ONE. A throw here reaches `void dispatch(frame)`, and what the field's author
      // then sees is an expired deadline — a host defect reported as a widget fault, which
      // is the one outcome that sends them to the wrong place with confidence.
      return { ok: false, code: PAYLOAD };
    }

    return { ok: true, outcome: PICK_OUTCOME.chosen, source };
  }

  /**
   * Connect one custom field.
   *
   * @param {unknown} fieldClass The element's constructor, read but never instantiated.
   * @param {{fieldName?: string}} [field]
   * @returns {Readonly<Record<string, Function>> & {close: () => void}} The grant.
   */
  function connect(fieldClass, field = {}) {
    const fieldName = field.fieldName ?? 'This custom field';
    const granted = grantedNames(readDeclaration(fieldClass), fieldName);

    /** @type {((frame: object) => void) | null} */
    let toField = null;

    // The host end of the direct transport: it receives call frames and posts responses.
    // `createDirectTransport` clones in both directions, so a field that hands over a DOM
    // node or a class instance fails here exactly as it would over a port — which is the
    // whole of CHAN-01's claim, inherited rather than restated.
    const endpoint = {
      receive(frame) {
        if (frame?.kind !== 'call') return;
        void dispatch(frame);
      },
      onFrame(handler) {
        toField = handler;
      },
      detach() {
        toField = null;
      },
    };

    /**
     * @param {{id?: number, service?: string}} frame
     * @returns {Promise<void>}
     */
    async function dispatch(frame) {
      const response = await answered(frame.service);
      // A frame with no correlation id is a fire-and-forget notify, which this surface
      // has none of; answering one would be a response nothing is waiting for.
      if (frame.id === undefined) return;
      post({ kind: 'response', id: frame.id, response });
    }

    /**
     * `answer`, with the one outcome the channel's caller cannot distinguish from a host
     * that never spoke removed from the set.
     *
     * THE BARRIER IS HERE RATHER THAN INSIDE EACH HANDLER, AND THAT IS THE WHOLE POINT.
     * `performPickAsset` now refuses every malformed envelope it knows about, but this
     * function is what makes the property STRUCTURAL: no throw from any handler written
     * later can reach `void dispatch(frame)`, where there is nothing to catch it. The
     * failure that would otherwise recur is not the one just fixed — it is the next one.
     *
     * A CAUGHT THROW BECOMES A RESPONSE FRAME AND NEVER SILENCE. A handler that threw and a
     * handler that never ran are indistinguishable to the waiting field, and the whole
     * value of the closed five is that they are not: silence expires the deadline and
     * reports `timeout`, which says the host did not answer. This host did answer, and it
     * answered that it could not.
     *
     * NOTHING FROM THE THROWN VALUE REACHES THE FRAME — no message, no stack, no path. This
     * is the reasoning already recorded for the channel's `unavailable` discovery mode,
     * unchanged: anything on a thrown object is a candidate for being rendered, and the
     * document this host is editing is one somebody is about to publish.
     *
     * @param {unknown} service
     * @returns {Promise<object>}
     */
    async function answered(service) {
      try {
        return await answer(service);
      } catch {
        return { ok: false, code: PAYLOAD };
      }
    }

    /**
     * One frame out, and it cannot throw either.
     *
     * @param {object} frame
     * @returns {void}
     */
    function post(frame) {
      try {
        toField?.(frame);
      } catch {
        // THE ONE PLACE THAT SWALLOWS, AND WHAT IT SWALLOWS HAS NOWHERE ELSE TO GO. A
        // transport that throws on the way out has no second channel to report through,
        // and a throw here would arrive at `void dispatch(frame)` — the call site this
        // barrier exists to keep clean. What the field observes instead is the channel's
        // own deadline, and that is the honest answer rather than a fallback: a transport
        // that cannot carry a frame IS a host that never spoke, and `timeout` is the code
        // CHANNEL-016 has for exactly that.
      }
    }

    /**
     * @param {unknown} service
     * @returns {Promise<object>}
     */
    async function answer(service) {
      // THE MEMBERSHIP TEST AND THE GRANT TEST BOTH RUN BEFORE ANYTHING IS DISPATCHED.
      // An undeclared call, and a call naming a service that does not exist at all, are
      // the same refusal — the field author's next step is identical in both cases, and a
      // second code would name a distinction nobody can act on.
      if (typeof service !== 'string' || !AUTHORING_SERVICES.includes(service)) {
        return { ok: false, code: REFUSED };
      }
      if (!granted.has(service)) return { ok: false, code: REFUSED };
      if (service === PICK_ASSET) return performPickAsset();
      // Unreachable while the set has one member, and kept so that adding a second one
      // without a branch is a refusal rather than a promise of `undefined`.
      return { ok: false, code: REFUSED };
    }

    const channel = createChannel(
      createDirectTransport(endpoint),
      timeoutMs === undefined ? undefined : { timeoutMs },
    );

    /*
     * EVERY NAME IN THE CLOSED SET IS BOUND, DECLARED OR NOT, and the undeclared ones are
     * bound to a call that the host refuses rather than to a thrower. See this file's
     * header: the enforcement that matters on this surface is the host's, because a
     * hand-written field never constructs this object at all.
     *
     * The grant's own keys are `AUTHORING_SERVICES`, in that order, which is what the
     * order assertion in `services.js` is about.
     */
    /** @type {Record<string, Function>} */
    const grant = {};
    for (const name of AUTHORING_SERVICES) {
      grant[name] = (...args) => channel.request(name, args);
    }

    // Frozen, so a field cannot patch a refusal out of its own grant and then claim
    // conformance. THIS IS AN HONESTY BOUNDARY AND NOT A SECURITY BOUNDARY, and the source
    // says which rather than letting a reader infer the stronger claim: the field and this
    // object share a realm and the same privileges. What the freeze buys is that going
    // around it is a deliberate act rather than an assignment, which is what makes a
    // declaration a truthful record of what a field does. The host's wire-level refusal
    // above is what actually enforces the rule.
    return Object.freeze(Object.assign(grant, { close: channel.close }));
  }

  return Object.freeze({ connect, services: AUTHORING_SERVICES });
}
