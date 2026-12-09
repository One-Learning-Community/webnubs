// `@webnubs/widget-base/state`: the state plumbing every nub that stores work needs, written
// once so a fix lands once.
//
// HOST-PROVIDED AND LIT-FREE. This subpath is served by the host through its import map, like
// `lit` and the main entry (MODULE-001, MODULE-005, MODULE-023), and a widget build
// externalises it rather than bundling it. Its reachable graph names no bare specifier at
// all, so a host with no bundler serves `src/` verbatim, and a plain `HTMLElement` nub uses
// every export here without inheriting a framework. `test/subpaths-import-nothing.test.js`
// asserts both claims from source.
//
// THE CHANNEL-014 DEADLINE LIVES HERE ONCE. Every nub that reads or writes state must settle
// the call within a deadline it owns, composed with its own lifetime (CHANNEL-013/014/015,
// LIFECYCLE-014). Each nub used to carry its own copy of the race, and a copy is what drifts:
// the MCQ's write never got the deadline its sibling's did (F-18). One copy here means the
// next fix is one edit.
//
// A HOST-PROVIDED DEADLINE. Because this module is served by the host, the code that enforces
// a widget's deadline is the host's code, as `lit` and the channel already are (MODULE-005).
// What CHANNEL-014 guards against, a host service that never answers, is still caught: the
// timer below does not wait on the service, only on the clock. A host that wanted to defeat
// the deadline would have to serve a different module, and a host able to do that can already
// do anything to the page it serves. A widget that wants the deadline inside its own
// hash-covered bytes can carry its own race instead, as webnubs-estimate does.
//
// THE `{stateVersion, payload}` ENVELOPE (STATE-001, STATE-020) has two adopters, the kit
// template and webnubs-true-false, which is what earns it a place here. The MCQ's record is not
// this envelope: since f05ddb7 it stores `{v, s, a, d, h}` inline, and its own `state.js`
// decodes it, so it does not use `encodeStateRecord` or `decodeStateRecord`. That divergence
// from STATE-001/020 is a logged finding, not something this module papers over.
//
// THE DISCARD EVENT'S NAME IS THIS REFERENCE IMPLEMENTATION'S CONVENTION, NOT THE PROTOCOL'S.
// STATE-006 obliges a widget to report a discarded record; it does not name an event (F-10).
// The name lives here once, so resolving F-10 is one edit rather than one per nub.
//
// THE CONFIG GATE IMPORTS NO VALIDATOR. The validator is `@webnubs/content-validate`, which
// stays widget-bundled and hash-covered; `createConfigGate` takes it as an argument, so this
// host-provided module never decides what "valid" means for a widget.

import { DEFAULT_TIMEOUT_MS } from './codes.js';
import { announceOrWarn, recordEventOrWarn } from './guard.js';
import { hasExactKeys, isPlainObject, readOwn } from './own.js';

export { announceOrWarn, hasExactKeys, isPlainObject, readOwn, recordEventOrWarn };

/**
 * The default deadline on a state read or write, in milliseconds (CHANNEL-014). It is the
 * channel's own default, so there is one five-second number in the package. A nub keeps a
 * `static stateDeadlineMs` initialised from this, which a test subclass shortens; a value
 * that is not a finite number above zero falls back to this inside the bounded calls.
 */
export const STATE_DEADLINE_MS = DEFAULT_TIMEOUT_MS;

/** The composed event reporting a discarded record (STATE-006). The name is F-10's. */
export const STATE_DISCARDED_EVENT = 'webnubs-state-discarded';

/** A fresh failure per settlement: `callBounded` says why. */
const failure = (code) => ({ ok: false, code });

/**
 * A usable deadline: the one given if it is a finite number above zero, else the default.
 *
 * @param {unknown} deadlineMs
 * @returns {number}
 */
const deadlineOrDefault = (deadlineMs) =>
  typeof deadlineMs === 'number' && Number.isFinite(deadlineMs) && deadlineMs > 0
    ? deadlineMs
    : STATE_DEADLINE_MS;

/**
 * Run one host call under a deadline the widget owns, composed with the widget's lifetime.
 * Never rejects.
 *
 * A PLAIN `setTimeout`, NOT `AbortSignal.timeout`. A pending timer is a root that holds its
 * callback strongly, so the deadline cannot be collected before it fires; a timeout signal is
 * held weakly by its own timer and can be, after which the deadline silently never arrives
 * (`./channel.js` records the measurement). The host still receives a signal, aborted on the
 * deadline with a `TimeoutError` or on the lifetime's abort with the lifetime's reason.
 *
 * A fresh failure object per settlement rather than a shared frozen constant, for the reason
 * `./channel.js` gives: a widget owns the value it was handed, and a frozen one would turn a
 * harmless assignment into a `TypeError`.
 *
 * @param {(signal: AbortSignal) => unknown} call
 * @param {AbortSignal | undefined} lifetime Undefined means a lifetime that never aborts.
 * @param {number} deadlineMs
 * @returns {Promise<{ok: boolean, code?: string, found?: boolean, value?: unknown}>}
 */
function callBounded(call, lifetime, deadlineMs) {
  return new Promise((resolve) => {
    const perCall = new AbortController();
    let settled = false;
    let timer;

    const finish = (answer) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      lifetime?.removeEventListener('abort', onAbort);
      resolve(answer);
    };
    function onAbort() {
      perCall.abort(lifetime.reason);
      finish(failure('aborted'));
    }

    if (lifetime?.aborted) {
      finish(failure('aborted'));
      return;
    }
    lifetime?.addEventListener('abort', onAbort, { once: true });
    timer = setTimeout(() => {
      perCall.abort(new DOMException('The state call did not settle in time.', 'TimeoutError'));
      finish(failure('timeout'));
    }, deadlineOrDefault(deadlineMs));

    let pending;
    try {
      pending = call(perCall.signal);
    } catch {
      finish(failure('transport'));
      return;
    }
    Promise.resolve(pending).then(
      (answer) =>
        finish(answer !== null && typeof answer === 'object' ? answer : failure('transport')),
      () => finish(failure('transport')),
    );
  });
}

/**
 * Read the widget's stored record, bounded (CHANNEL-014, STATE-002).
 *
 * Settles as the host's answer, or `{ok: false, code}` with `timeout` on expiry, `aborted`
 * when the lifetime aborts (before the call, in which case the host is never called, or
 * during it), and `transport` when the call throws, rejects or answers with something that
 * is not an object (CHANNEL-015).
 *
 * @param {object} services The host services the widget was granted.
 * @param {{contentInstanceId: string, widgetId: string}} scope
 * @param {AbortSignal | undefined} lifetime The widget's lifetime signal.
 * @param {number} [deadlineMs] Not a finite number above zero means `STATE_DEADLINE_MS`.
 */
export function readStateBounded(services, scope, lifetime, deadlineMs) {
  return callBounded((signal) => services.readState(scope, { signal }), lifetime, deadlineMs);
}

/**
 * Write the widget's record, bounded. The record is a JSON value; the host does the
 * encoding. Settles exactly as `readStateBounded` does.
 *
 * @param {object} services
 * @param {{contentInstanceId: string, widgetId: string}} scope
 * @param {unknown} value
 * @param {AbortSignal | undefined} lifetime
 * @param {number} [deadlineMs]
 */
export function writeStateBounded(services, scope, value, lifetime, deadlineMs) {
  return callBounded(
    (signal) => services.writeState(scope, value, { signal }),
    lifetime,
    deadlineMs,
  );
}

/**
 * The stored record for a payload: `{stateVersion, payload}` (STATE-001, STATE-020). The host
 * does the encoding; this is the JSON value.
 *
 * @template T
 * @param {number} version The record version, a positive integer. Anything else is a
 *   programming error in the nub, not a learner's record, so it throws.
 * @param {T} payload
 * @returns {{stateVersion: number, payload: T}}
 */
export function encodeStateRecord(version, payload) {
  if (!Number.isSafeInteger(version) || version < 1) {
    throw new TypeError(`stateVersion must be a positive integer, not ${String(version)}`);
  }
  return { stateVersion: version, payload };
}

/**
 * Decode a stored record strictly: whole, or discarded whole with a reason (STATE-003..006).
 * Meaning comes from `stateVersion` alone (STATE-002): a record of another integer version is
 * `unknown-version`, never repaired or guessed at. Everything else that is not exactly
 * `{stateVersion: version, payload: <plain object>}`, and a payload `decodePayload` answers
 * `undefined` for or throws on, is `uninterpretable`.
 *
 * Every value is read as an own data property after the shape checks, so a stored record never
 * reaches through a prototype or runs a getter. Never throws.
 *
 * @template M
 * @param {unknown} value The stored value, as the host returned it.
 * @param {number} version The one version this nub reads.
 * @param {(payload: object) => M | undefined} decodePayload The nub's own payload decoder.
 * @returns {{discarded: false, model: M} | {discarded: true, reason: 'unknown-version' | 'uninterpretable'}}
 */
export function decodeStateRecord(value, version, decodePayload) {
  const uninterpretable = { discarded: true, reason: 'uninterpretable' };
  try {
    if (!isPlainObject(value) || !hasExactKeys(value, ['stateVersion', 'payload'])) {
      return uninterpretable;
    }
    const stored = readOwn(value, 'stateVersion');
    if (!Number.isInteger(stored)) return uninterpretable;
    if (stored !== version) return { discarded: true, reason: 'unknown-version' };

    const payload = readOwn(value, 'payload');
    if (!isPlainObject(payload)) return uninterpretable;

    const model = decodePayload(payload);
    return model === undefined ? uninterpretable : { discarded: false, model };
  } catch {
    return uninterpretable;
  }
}

/**
 * Report a discarded record (STATE-006): one composed, bubbling `STATE_DISCARDED_EVENT` on the
 * target, carrying only the closed-set reason and never the stored value, and the nub's own
 * diagnostic line for an operator on a page with no listener.
 *
 * Needs only an `EventTarget`, so a plain `HTMLElement` nub passes itself.
 *
 * @param {EventTarget} target
 * @param {string} reason
 * @param {string} [diagnostic] Written with `console.warn` when it is a non-empty string.
 */
export function reportStateDiscard(target, reason, diagnostic) {
  target.dispatchEvent(
    new CustomEvent(STATE_DISCARDED_EVENT, { detail: { reason }, bubbles: true, composed: true }),
  );
  if (typeof diagnostic === 'string' && diagnostic !== '') console.warn(diagnostic);
}

/**
 * The config gate (LIFECYCLE-010, FORM-026): nothing interactive before a config, and never a
 * partial activity from an invalid one.
 *
 * Returns `isValidConfig(config, schema)`, which is `false` for a null or undefined config
 * without calling the validator, and otherwise the validator's verdict, memoised on the
 * config's identity so validation runs once per config object rather than once per render.
 * Only a strict `valid: true` passes. Each element creates its own gate, so two elements never
 * share a memo.
 *
 * The validator is an argument, and this module imports none: each nub passes the
 * widget-bundled `validate` from `@webnubs/content-validate`, the one the studio uses, because
 * content reaches a renderer by routes that never passed an install gate. Which notice a nub
 * shows, and in what order it checks its own conditions, stays the nub's.
 *
 * @param {(config: unknown, schema: unknown) => {valid?: unknown} | null | undefined} validate
 * @returns {(config: unknown, schema: unknown) => boolean}
 */
export function createConfigGate(validate) {
  let validated;
  let verdict = false;
  return function isValidConfig(config, schema) {
    if (config === null || config === undefined) return false;
    if (validated !== config) {
      verdict = validate(config, schema)?.valid === true;
      validated = config;
    }
    return verdict;
  };
}

/**
 * Record `attempt.started` once per attempt, on a learner action only (TELEMETRY-006,
 * TELEMETRY-007). Call it from the handler of every learner action that belongs to an attempt;
 * never from connection or restore.
 *
 * The helper owns the once-per-attempt emission through `target.attemptUnderway`. The nub
 * keeps the flag's two other writers: it resets it to `false` when the learner starts a new
 * attempt, and derives it from its own record on restore, so a restored attempt that was
 * already underway emits nothing more.
 *
 * THE FLAG IS SET BEFORE THE CALL. It records a fact about the learner, not about delivery: a
 * host that throws after enqueuing has already recorded the event, and retrying on the next
 * action would inflate every attempt count built on the stream. The call goes through the
 * guard, so a throwing host costs one warning and never an exception (F-86).
 *
 * @param {{attemptUnderway: boolean}} target The element, or anything carrying the flag.
 * @param {{recordEvent: (event: {verb: string, payload: object}) => unknown} | undefined} services
 *   The granted services, or `undefined` with no host, when nothing is recorded.
 * @param {string} [logPrefix] The nub's console prefix for the warning.
 * @returns {boolean} Whether this call started the attempt.
 */
export function beginAttempt(target, services, logPrefix) {
  if (target.attemptUnderway) return false;
  target.attemptUnderway = true;
  recordEventOrWarn(services, { verb: 'attempt.started', payload: {} }, logPrefix);
  return true;
}

/**
 * Restore the widget's stored record once, when it is ready: F-87's fix, written once.
 *
 * WHY A CONTROLLER. A move disconnects the element, and the disconnect aborts the read in
 * flight. A widget that marked "restore started" and never cleared it met the learner blank on
 * reconnect, and their first action overwrote the record they came back for. Every nub carried
 * that flag, so the fix lives here, and the nub supplies only when it is ready and what to do
 * with a found value.
 *
 * The returned object has the shape of Lit's `ReactiveController` without importing Lit: a Lit
 * element passes it to `addController`, and Lit calls `hostConnected` on every connection and
 * `hostUpdated` after every update. A plain `HTMLElement` calls `request()` from its own
 * callbacks.
 *
 * - `request()` reads if no read is under way and `ready()`, through `readStateBounded` with
 *   the element's `services`, `stateScope`, `calls.signal` and `constructor.stateDeadlineMs`,
 *   each read at request time (a reconnect replaces `calls`).
 * - An `aborted` answer clears the mark, and reads again at once if the element is connected
 *   under a live lifetime, as a synchronous move is by then. Otherwise the next
 *   `hostConnected` reads. Nothing is read while `calls` is aborted, so an adopter must renew
 *   its lifetime before `hostConnected` runs (before `super.connectedCallback()` in Lit).
 * - Only `{ok: true, found: true}` reaches `apply(value)`. Anything else is no prior state
 *   (LIFECYCLE-019).
 * - `reset()` starts over for a new activity: the next request reads, and a read issued before
 *   the reset lands nowhere.
 *
 * @param {{services?: object, stateScope: {contentInstanceId: string, widgetId: string}, calls: AbortController, isConnected: boolean}} element
 * @param {{ready: () => boolean, apply: (value: unknown) => void}} hooks
 * @returns {{request: () => void, reset: () => void, hostConnected: () => void, hostUpdated: () => void}}
 */
export function createRestore(element, { ready, apply }) {
  let started = false;
  let generation = 0;

  function request() {
    // A dead lifetime answers `aborted` at once, and re-reading on that would never yield. It
    // waits for the lifetime the next connection brings.
    if (started || element.calls.signal.aborted || !ready()) return;
    started = true;
    const issued = generation;
    const owner = /** @type {{stateDeadlineMs?: number}} */ (element.constructor);
    void readStateBounded(
      element.services,
      element.stateScope,
      element.calls.signal,
      owner.stateDeadlineMs,
    ).then((answer) => {
      if (issued !== generation) return;
      if (answer.ok !== true && answer.code === 'aborted') {
        started = false;
        if (element.isConnected) request();
        return;
      }
      if (answer.ok !== true || answer.found !== true) return;
      apply(answer.value);
    });
  }

  return {
    request,
    reset() {
      started = false;
      generation += 1;
    },
    hostConnected: request,
    hostUpdated: request,
  };
}
