// The host that is deliberately bad at its job.
//
// This is not a test block. It is a second host the *whole* suite runs against, so
// that CHANNEL-021 becomes a property over every requirement — no requirement's
// satisfaction may depend on a host service call resolving quickly, or at all —
// rather than a list of channel tests. That framing catches what a dedicated block
// cannot: a widget that awaits correctly, checks `ok` correctly, handles every
// failure code correctly, and still renders wrongly because its render path assumed
// the answer had already arrived. Nothing in a channel-shaped test looks at that.
//
// What it deliberately is NOT: it is not a fault injector for the transport, not a
// fuzzer, and not a second implementation of a host. It decorates a host it is
// handed. It takes that host as a parameter rather than importing one, which is
// what lets the same decorated object be served by the direct-call path and by the
// port host with no branch anywhere — so the uncooperative run covers both
// transports rather than whichever one the constructor happened to pick
// (CHANNEL-020).
//
// CHANNEL-022 carries two obligations and the second one is this module's reason
// for existing in the shape it has: the run's random seed must be reported *and*
// accepted back as an input. An uncooperative host that varies its delays and
// refusals randomly will fail a widget one run in forty, and an unseeded suite that
// does so is a suite people learn to re-run until it goes green. So every draw here
// comes from a generator whose seed is an argument, and the stream is derived from
// the run seed by a pure function rather than shared across consumers.
//
// A NEVER-RESOLVING CALL HERE AND A FORGOTTEN PORT QUEUE ENABLE PRODUCE THE
// IDENTICAL SIGNATURE. A `MessagePort` whose listener was attached with
// `addEventListener` and whose `start()` was never called queues every message
// forever; every call then times out at the caller's deadline, which is exactly
// what `neverResolve` below does on purpose. The double run agrees, and a suite bug
// wearing a widget bug's clothes reports a widget bug. The suite must therefore
// prove its own port transport round-trips before it grades anything — that
// preflight is the environment self-test, and this paragraph is the
// cross-reference that says why it is not optional.
//
// Imports: `./register.js` for the hash, and nothing else at run time. This module
// is served over HTTP to the harness page exactly as `minimal-host.js` is, so a
// bare specifier here would be a specifier no browser can resolve. The channel
// contract is referenced through JSDoc type imports, which are erased.

import { shortHash } from './register.js';

/**
 * mulberry32.
 *
 * Hand-rolled, deliberately, against this repository's general don't-hand-roll
 * rule — and the trade is written down here rather than left implicit.
 * `@webnubs/conformance`'s dependency list is a published promise about the
 * conformance boundary; the package's own description already says that anything it
 * pulls in crosses that boundary with it. A transitive dependency for six lines of
 * arithmetic is the worse trade.
 *
 * The property required here is REPRODUCIBILITY, NOT STATISTICAL QUALITY. Nothing
 * in this suite is a simulation and no verdict is a statistic; the generator exists
 * so that one printed number replays one run. mulberry32 is a small 32-bit state
 * generator with a 2^32 period, which is more than enough for that.
 *
 * THIS GENERATOR IS NOT CRYPTOGRAPHIC. It carries the same disclaimer the FNV-1a
 * `shortHash` in `./register.js` carries, for the same reason: its output is
 * predictable from its state by design, which is the point of a seed, and a reader
 * skimming for "something that produces random numbers" must not find this and use
 * it where unpredictability is the requirement.
 *
 * @param {number} seed Coerced to an unsigned 32-bit integer.
 * @returns {() => number} Draws in the half-open interval [0, 1).
 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The separator joining the three derivation inputs.
 *
 * A unit separator rather than a colon. A colon appears in `webnubs:host`, in every
 * URL the suite handles, and in plenty of identifiers a caller might reasonably pass
 * as a run seed — and a separator that can occur inside an input is not a separator:
 * it makes `('a:b', 'c', …)` and `('a', 'b:c', …)` hash to one stream, so two
 * distinct consumers would silently share a generator and the whole per-consumer
 * derivation would be decorative.
 */
const STREAM_SEPARATOR = '\u001f';

/** The 32-bit FNV prime, reused as the mixing constant. See `shortHash`. */
const FNV_PRIME = 0x01000193;

/**
 * Derive a per-engine, per-requirement stream seed from the one run seed.
 *
 * Pure: the same three inputs always produce the same 32-bit integer, in any
 * process, on any engine, in any order.
 *
 * REPRODUCIBILITY REQUIRES THAT EACH INDEPENDENT CONSUMER DRAW FROM ITS OWN
 * DETERMINISTIC STREAM. The suite runs three browser engines and opens a page per
 * assertion. A single module-scope generator would therefore be consumed in
 * whatever interleaving that particular run happened to produce — engines start at
 * different speeds, pages settle at different speeds — and a seed reported from such
 * a run reproduces nothing. A third party hands the maintainer a number, the
 * maintainer runs it, and the failure does not recur. That is worse than no seed at
 * all, because it costs an afternoon before anyone concludes the seed was a lie.
 *
 * So: print ONE run seed, and let every sub-stream be recomputable from it. The
 * engine name and the requirement identifier are the two axes along which the suite
 * fans out, and both are stable strings the report already prints beside the
 * verdict, so a reader holding a report holds every input this function needs.
 *
 * The three inputs are hashed as a joined string, which is what separates the axes.
 * The run seed's own bits are then folded in a second time by multiplication: two
 * run seeds whose decimal spellings happen to hash close together still diverge, and
 * a numeric seed contributes as a number rather than only as its spelling.
 *
 * @param {string|number} runSeed The one seed the report prints and the CLI accepts.
 * @param {string} engine A browser engine name, e.g. `chromium`.
 * @param {string} requirementId A specification identifier, e.g. `CHANNEL-021`.
 * @returns {number} An unsigned 32-bit integer, suitable for `mulberry32`.
 */
export function deriveSeed(runSeed, engine, requirementId) {
  const joined = [runSeed, engine, requirementId].join(STREAM_SEPARATOR);
  const hashed = parseInt(shortHash(joined), 36) >>> 0;
  const runSeedBits = parseInt(shortHash(String(runSeed)), 36) >>> 0;
  return Math.imul(hashed ^ runSeedBits, FNV_PRIME) >>> 0;
}

/**
 * The three things this host does, and nothing else.
 *
 * Frozen and closed, for the same reason every other set in this package is closed:
 * a fourth behaviour is a deliberate change to what an uncooperative run means — and
 * therefore to what a merged verdict under CHANNEL-022 asserts — not something that
 * accretes because one assertion wanted one more case.
 *
 * The order is load-bearing: a behaviour is chosen by index from one draw, so
 * reordering this array changes every stream's meaning and silently invalidates
 * every seed anyone has ever reported. Append-only, if it ever changes at all.
 *
 * @type {readonly ['delay', 'refuse', 'neverResolve']}
 */
export const HOSTILE_BEHAVIOURS = Object.freeze(['delay', 'refuse', 'neverResolve']);

/**
 * The default ceiling on a drawn delay, in milliseconds.
 *
 * Well under the five-second default deadline CHANNEL-014 names, on purpose.
 * `delay` and `neverResolve` are two different findings — "the answer arrived late"
 * and "the answer never arrived" — and a delay ceiling near the deadline blurs them
 * into one, because a draw near the top of the range would time out and be
 * indistinguishable from the third behaviour. Keeping the ceiling low means a
 * `timeout` in an uncooperative run is attributable to `neverResolve` and to nothing
 * else.
 */
export const DEFAULT_MAX_DELAY_MS = 250;

/** The two widget-initiated services that are request/response and can fail. */
const REQUEST_RESPONSE_SERVICES = Object.freeze(['readState', 'writeState']);

/**
 * The two widget-initiated services that cannot fail because they cannot answer.
 *
 * They draw nothing. That is a deliberate reproducibility property and not an
 * oversight: the stream position is therefore a function of the request/response
 * call count alone, so a widget whose telemetry volume varies between runs — a
 * pointer-driven widget's event count is not stable and is not required to be —
 * still replays the identical behaviour sequence for its state calls under one seed.
 * If these consumed draws, a single extra `recordEvent` would shift every subsequent
 * behaviour and the reported seed would reproduce a different run.
 */
const FIRE_AND_FORGET_SERVICES = Object.freeze(['recordEvent', 'announce']);

/**
 * The refusal shape. CHANNEL-016 closes the failure vocabulary at five values and
 * `refused` is the one a host uses when it declines a call rather than failing to
 * answer it. Never a marshalled `Error`: CHANNEL-011 says so, because an `Error`
 * does not survive structured clone with its subclass or its `code` intact, and a
 * refusal a widget cannot read is not a refusal.
 *
 * @returns {{ok: false, code: 'refused'}}
 */
const refusal = () => ({ ok: false, code: 'refused' });

/**
 * @typedef {object} HostileDraw
 * @property {number} sequence The draw's index in this stream, from zero.
 * @property {string} service The service name the call named.
 * @property {'delay'|'refuse'|'neverResolve'} behaviour What the host did.
 * @property {number} delayMs Milliseconds waited. Zero unless the behaviour is `delay`.
 */

/**
 * Decorate a host so that it is bad at its job in a reproducible way.
 *
 * Only the two request/response services and `invoke` are decorated. The two
 * fire-and-forget services are decorated to record and nothing more: they still
 * return `undefined` and are never made awaitable, because a host that returned a
 * promise from `recordEvent` or `announce` would hand a widget exactly the rope
 * CHANNEL-017 (and LIFECYCLE-021/022 behind it) exist to withhold — and it would do
 * so in the one run whose purpose is to punish a widget for awaiting things it must
 * not await.
 *
 * Every drawn behaviour is recorded, keyed by draw sequence and service name, on the
 * returned host's `records.hostileDraws`. A failure a third party reports is only
 * actionable if the report can say what the host did on the call that broke, and a
 * seed alone cannot say that without replaying the run.
 *
 * @param {object} options
 * @param {object} options.host The host to decorate. Any host with this package's
 *   shape; the minimal host's result is the expected one, but it arrives as a
 *   parameter and not as an import, so the port transport serves the same object.
 * @param {string|number} options.seed The run seed. Not a stream seed — this is the
 *   number the report prints, and the stream is derived from it here.
 * @param {string} options.engine The browser engine name.
 * @param {string} options.requirementId The requirement being graded.
 * @param {number} [options.maxDelayMs]
 * @returns {object} A host with the same shape as `host`.
 */
export function createHostileHost({
  host,
  seed,
  engine,
  requirementId,
  maxDelayMs = DEFAULT_MAX_DELAY_MS,
}) {
  const next = mulberry32(deriveSeed(seed, engine, requirementId));

  /** @type {HostileDraw[]} */
  const hostileDraws = [];

  /**
   * One draw decides both the behaviour and, when the behaviour is `delay`, how
   * long to wait.
   *
   * ONE DRAW PER CALL, not two. The draw is scaled across the closed behaviour set;
   * its integer part selects the behaviour and its fractional remainder — which is
   * still uniform in [0, 1) — scales the delay. Drawing twice would also be
   * deterministic, but it would make the stream position depend on which behaviour
   * came out, so inserting a fourth behaviour, or a call that skips the delay, would
   * shift every subsequent draw. One draw per call keeps a stream position a
   * function of the call count alone.
   *
   * @param {string} service
   * @returns {HostileDraw}
   */
  function draw(service) {
    const scaled = next() * HOSTILE_BEHAVIOURS.length;
    const index = Math.floor(scaled);
    const behaviour = HOSTILE_BEHAVIOURS[index];
    const remainder = scaled - index;
    const record = {
      sequence: hostileDraws.length,
      service,
      behaviour,
      delayMs: behaviour === 'delay' ? Math.floor(remainder * (maxDelayMs + 1)) : 0,
    };
    hostileDraws.push(record);
    return record;
  }

  /**
   * Apply a drawn behaviour to a call that would otherwise have been served.
   *
   * `settle` is deferred rather than a value, so `refuse` never calls the underlying
   * service at all. A refusal that had already performed the write it refused would
   * be a lie the suite told itself.
   *
   * @template T
   * @param {string} service
   * @param {() => Promise<T>} settle
   * @returns {Promise<T|{ok: false, code: 'refused'}>}
   */
  function serve(service, settle) {
    const { behaviour, delayMs } = draw(service);

    if (behaviour === 'refuse') return Promise.resolve(refusal());

    if (behaviour === 'neverResolve') {
      // A promise that never settles. The caller-owned deadline of CHANNEL-014 is
      // what ends this call, and if nothing ends it the widget under test has a real
      // defect — which is precisely the finding CHANNEL-021 exists to produce.
      return new Promise(() => undefined);
    }

    // `delay`: the response is correct, and only its timing is not. That is the
    // interesting case, because a widget whose render path assumed the answer had
    // already arrived fails here while every value it eventually receives is right.
    return new Promise((resolve) => {
      setTimeout(() => resolve(settle()), delayMs);
    });
  }

  const services = {
    ...host.services,

    /** @param {...unknown} args */
    readState: (...args) => serve('readState', () => host.services.readState(...args)),

    /** @param {...unknown} args */
    writeState: (...args) => serve('writeState', () => host.services.writeState(...args)),

    /**
     * Delegated, and returning nothing whatever the wrapped host returned — see
     * CHANNEL-017 above. Normalising the return value is the whole reason these two
     * are decorated at all: a wrapped host that had made one of them `async` for
     * symmetry would hand a widget a promise to await, in the one run whose purpose
     * is to punish a widget for awaiting what it must not await.
     *
     * The call itself is already recorded by the wrapped host, on the same
     * `records.events` and `records.announcements` arrays this host reads back.
     *
     * @param {...unknown} args
     * @returns {void}
     */
    recordEvent: (...args) => {
      host.services.recordEvent(...args);
    },

    /**
     * @param {...unknown} args
     * @returns {void}
     */
    announce: (...args) => {
      host.services.announce(...args);
    },
  };

  const hostile = {
    ...host,
    services,

    /**
     * The decorated host's records are the underlying host's records plus the draw
     * log. The spread copies references, not contents, so every array the wrapped
     * host pushes to is the same array read back here.
     */
    records: { ...host.records, hostileDraws },

    /** Discard the draw log along with whatever the wrapped host discards. */
    reset() {
      host.reset();
      hostileDraws.length = 0;
    },
  };

  // `invoke` is the transport-neutral entry point a port host dispatches through.
  // Decorated only when the wrapped host has one: this module is written against a
  // host shape that grows across the phase, and manufacturing an `invoke` for a host
  // that has none would hand the port transport a method the direct-call path cannot
  // serve.
  if (typeof host.invoke === 'function') {
    /**
     * @param {string} service
     * @param {...unknown} args
     * @returns {unknown}
     */
    hostile.invoke = (service, ...args) => {
      if (REQUEST_RESPONSE_SERVICES.includes(service)) {
        return serve(service, () => host.invoke(service, ...args));
      }
      if (FIRE_AND_FORGET_SERVICES.includes(service)) {
        // Delegated, drawing nothing, and answering nothing — the same normalisation
        // the decorated `services` object applies, so a widget cannot tell the two
        // transports apart by whether one of them handed it something to await.
        host.invoke(service, ...args);
        return undefined;
      }
      // Anything else is host-initiated or not yet named by the specification. Pass
      // it through untouched: a host that mangled a call it did not recognise would
      // be grading its own ignorance.
      return host.invoke(service, ...args);
    };
  }

  return hostile;
}
