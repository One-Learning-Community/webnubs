// The grout-host state and telemetry adapter: what `createViewer({ adapter })` talks to.
//
// Hand-written, no build, and no imports. It touches no DOM and no `window` at module scope,
// so `node` can import it: StateFramingPinTest runs THIS file to hold its framing equal to
// the server's.
//
// ── THE ADAPTER CONTRACT, AS THIS HOST IMPLEMENTS IT ──
//
// Established from the viewer's source (packages/viewer/src/index.js createViewer and
// host.js createHostServices), because the viewer README does not document it:
//
//   readState(scope)          -> {ok:true, found:false} | {ok:true, found:true, value}
//                                | {ok:false, code}. May return a promise.
//   writeState(scope, value)  -> {ok:true} | {ok:false, code: 'budget'|'payload'|'transport'}.
//                                The viewer's allocator admits first; a `budget` from here is
//                                the viewer's second refusal path, which it already handles.
//   recordEvent(event)        -> nothing. Fire and forget; nobody awaits it.
//   capacityBytes             -> the declared whole-attempt capacity, encoded UTF-8 bytes.
//   capacityProvenance        -> a string, carried and never interpreted.
//   hostBookkeepingBytes(entries) -> this store's own framing for the record those entries
//                                would make (STATE-012).
//
// `scope` is the viewer's bound scope, {contentInstanceId, widgetId}, which the viewer
// derived and the widget cannot choose. The server takes the learner from the bearer token
// and nothing else.
//
// ── THREE THINGS FOUND WHILE BUILDING IT ──
//
// 1. FRAMING IS COMPUTED HERE, WITH TextEncoder OVER JSON.stringify, because the viewer
//    exports no byte measurement this page can reach (@webnubs/viewer, runtime/<build>/viewer.js, exports only
//    VIEWER_EN, buildViewerGrant and createViewer, and the import map has no
//    @webnubs/protocol-types entry). It must match WebNubs\Laravel\Delivery\State\AttemptRecord::framingBytes
//    BYTE FOR BYTE: if this under-counts, the viewer admits writes the server refuses; if it
//    over-counts, the viewer refuses writes that would fit. The pin test runs both.
//
// 2. ATTRIBUTION ARRIVES THROUGH THE VIEWER'S `sink`, NOT THROUGH recordEvent. The viewer
//    calls sink(event, context) and then adapter.recordEvent(event) with the same object, so
//    the context it derived (TELEMETRY-021) never reaches recordEvent. boot.js passes
//    `attributeEvent` as the sink; this module keeps a WeakMap from event object to context
//    and reads it back in recordEvent. A miss (a copied event) is sent unattributed, never
//    misattributed.
//
// 3. REFUSALS ARRIVE AS HTTP 200 {ok:false, code}. Any non-2xx — a 401, a 404, a 500 — is
//    `transport`, and so is anything this module cannot read. Nothing throws out of
//    readState or writeState. A 401 first asks `onAuthExpired` for a new token, once, and
//    retries that request once with it; concurrent 401s share one refresh.

const TRANSPORT = Object.freeze({ ok: false, code: 'transport' });

/** The refusal codes a server answer may carry through to a widget. Anything else is transport. */
const PASSED_THROUGH = new Set(['budget', 'payload']);

/**
 * What the whole-attempt record writes beyond its values' own bytes: `{` and `}`, each quoted
 * key and its colon, and a comma between adjacent entries. Mirrors measureStateFraming in
 * packages/telemetry-scorm12/src/suspend.js and AttemptRecord::framingBytes on the server.
 *
 * The viewer's own record, when the attempt holds one, is counted as one more entry keyed `host`,
 * exactly as AttemptRecord::attemptBytes counts it. The key is for measuring only; the record is
 * stored on its own, so a widget that is itself called `host` cannot collide with it.
 *
 * @param {Iterable<string>} widgetIds
 * @param {{hostRecord?: boolean}} [options]
 * @returns {number} encoded UTF-8 bytes, never fewer than 2
 */
export function measureRecordFraming(widgetIds, { hostRecord = false } = {}) {
  const encoder = new TextEncoder();
  let total = 2;
  let count = 0;

  for (const widgetId of hostRecord ? [...widgetIds, 'host'] : widgetIds) {
    total += encoder.encode(JSON.stringify(String(widgetId))).length + 1;
    count += 1;
  }

  return total + Math.max(0, count - 1);
}

/**
 * Build the adapter.
 *
 * @param {object} options
 * @param {string} options.stateUrl Base of GET/PUT {stateUrl}/{content}/{widget}.
 * @param {string} options.eventsUrl POST target for telemetry events.
 * @param {string} [options.hostRecordUrl] Base of GET/PUT {hostRecordUrl}/{content}: the viewer's
 *   own record of what it observed. Without it the adapter offers the viewer no record members,
 *   and the viewer keeps nothing between page loads.
 * @param {string} [options.resultUrl] Base of PUT {resultUrl}/{content}: each placed entry's
 *   result, as the viewer's onResult reports it. Without it `recordResult` is absent.
 * @param {string} [options.incidentsUrl] POST target for discard reports.
 * @param {string} options.token Sent as `Authorization: Bearer` on every request. Scoped by the
 *   server to one learner and one content instance. No cookie authenticates anything: the
 *   endpoints start no session, and 'same-origin' sends none to another origin.
 * @param {(rejected: string) => Promise<string>} [options.onAuthExpired] Called on a 401, with
 *   the token that was refused, for a replacement. Concurrent 401s share one call, and each
 *   request is retried at most once.
 * @param {string} options.contentInstanceId This page's content, for an unattributed event.
 * @param {number} options.capacityBytes
 * @param {string} options.capacityProvenance
 * @param {typeof fetch} [options.fetchImpl]
 * @param {number} [options.timeoutMs]
 * @param {{error: Function}} [options.logger]
 */
export function createGroutHostAdapter({
  stateUrl,
  eventsUrl,
  incidentsUrl,
  hostRecordUrl,
  resultUrl,
  token,
  onAuthExpired,
  contentInstanceId,
  capacityBytes,
  capacityProvenance,
  fetchImpl = globalThis.fetch?.bind(globalThis),
  timeoutMs = 10000,
  logger = console,
}) {
  /** Event object -> the {contentInstanceId, widgetId} the viewer derived for it. */
  const attributions = new WeakMap();

  let currentToken = token;
  /** One refresh at a time: concurrent 401s wait on the same promise. */
  let refreshing = null;

  const jsonHeaders = () => ({ Accept: 'application/json' });
  const writeHeaders = () => ({
    Accept: 'application/json',
    'Content-Type': 'application/json',
  });

  /** A replacement token, or null when there is none to be had. Never throws. */
  function refreshToken(rejected) {
    if (typeof onAuthExpired !== 'function') return Promise.resolve(null);
    // A request that failed with an older token than the current one retries with the current
    // one; it does not start a second refresh.
    if (rejected !== currentToken) return Promise.resolve(currentToken);
    // Raced against the deadline: a refresh that never answers is a failed refresh, and clearing
    // `refreshing` below lets a later 401 try again rather than wait on it for the page's life.
    let gaveUp;
    refreshing ??= Promise.race([
      Promise.resolve().then(() => onAuthExpired(rejected)),
      new Promise((resolve) => {
        gaveUp = setTimeout(() => {
          logger.warn?.(`[grout-host] the token refresh did not answer within ${timeoutMs} ms.`);
          resolve(undefined);
        }, timeoutMs);
      }),
    ])
      .then(
        (next) => {
          if (typeof next !== 'string' || next === '') return null;
          currentToken = next;
          return next;
        },
        (error) => {
          logger.warn?.(`[grout-host] the token refresh failed: ${error?.message ?? String(error)}`);
          return null;
        },
      )
      .finally(() => {
        clearTimeout(gaveUp);
        refreshing = null;
      });
    return refreshing;
  }

  /** fetch with the bearer token, retried once with a refreshed token on a 401. */
  async function authorizedFetch(url, init) {
    const sentWith = currentToken;
    const attempt = (bearer) =>
      fetchImpl(url, { ...init, credentials: 'same-origin', headers: { ...init.headers, Authorization: `Bearer ${bearer}` } });
    const first = await attempt(sentWith);
    if (first?.status !== 401) return first;
    const next = await refreshToken(sentWith);
    if (next === null) return first;
    const second = await attempt(next);
    if (second?.status === 401) logger.warn?.(`[grout-host] ${url} refused a refreshed token.`);
    return second;
  }

  function urlFor(scope) {
    return `${stateUrl}/${encodeURIComponent(scope.contentInstanceId)}/${encodeURIComponent(scope.widgetId)}`;
  }

  /**
   * One request, answered with its parsed JSON body, or `undefined` for anything that is not
   * a readable 2xx. Bounded by the timeout even if the fetch ignores its abort signal.
   */
  async function exchange(url, init) {
    const controller = new AbortController();
    let timer;
    const timedOut = new Promise((resolve) => {
      timer = setTimeout(() => {
        controller.abort();
        resolve(undefined);
      }, timeoutMs);
    });

    const attempt = (async () => {
      const response = await authorizedFetch(url, { ...init, signal: controller.signal });
      if (response === null || typeof response !== 'object' || response.ok !== true) return undefined;
      return await response.json();
    })();
    // The losing branch of the race must not surface as an unhandled rejection.
    attempt.catch(() => {});

    try {
      return await Promise.race([attempt, timedOut]);
    } finally {
      clearTimeout(timer);
    }
  }

  /** Fire and forget: never throws, never returns anything, logs what went wrong. */
  function send(url, payload, what, method = 'POST') {
    try {
      const body = JSON.stringify(payload);
      Promise.resolve(
        authorizedFetch(url, {
          method,
          keepalive: true,
          headers: writeHeaders(),
          body,
        }),
      )
        .then((response) => {
          if (response?.ok !== true) {
            logger.error(`[grout-host] ${what} was not recorded: HTTP ${response?.status ?? 'unknown'}.`);
          }
        })
        .catch((error) => {
          logger.error(`[grout-host] ${what} was not recorded: ${error?.message ?? String(error)}`);
        });
    } catch (error) {
      logger.error(`[grout-host] ${what} was not sent: ${error?.message ?? String(error)}`);
    }
  }

  /**
   * Send an already-attributed event envelope. grout-embed.js uses this for a framed page, whose
   * attribution happened inside the frame, where the viewer's sink runs.
   */
  function postEvent(envelope) {
    send(eventsUrl, envelope, 'a telemetry event');
  }

  /** GET a stored value on readState's terms: never throws, every failure is transport. */
  async function readAt(url) {
    try {
      const body = await exchange(url, { method: 'GET', headers: jsonHeaders() });
      if (body !== null && typeof body === 'object' && body.ok === true && typeof body.found === 'boolean') {
        if (body.found === false) return { ok: true, found: false };
        if (Object.hasOwn(body, 'value')) return { ok: true, found: true, value: body.value };
      }
      return TRANSPORT;
    } catch {
      return TRANSPORT;
    }
  }

  /**
   * PUT a value on writeState's terms: a budget or payload refusal passes, all else is transport.
   * `keepalive` lets the write finish when the learner reloads or leaves right after answering.
   */
  async function writeAt(url, value, { keepalive = false } = {}) {
    try {
      const body = await exchange(url, {
        method: 'PUT',
        headers: writeHeaders(),
        body: JSON.stringify({ value }),
        ...(keepalive ? { keepalive: true } : {}),
      });
      if (body !== null && typeof body === 'object') {
        if (body.ok === true) return { ok: true };
        if (body.ok === false && PASSED_THROUGH.has(body.code)) return { ok: false, code: body.code };
      }
      return TRANSPORT;
    } catch {
      return TRANSPORT;
    }
  }

  const contentPath = `/${encodeURIComponent(contentInstanceId)}`;

  // The viewer's own record of what it observed, so a container's running score and open gates
  // survive a reload. Both members or neither: the viewer uses them only as a pair.
  const recordMembers =
    typeof hostRecordUrl === 'string' && hostRecordUrl !== ''
      ? {
          readHostRecord: () => readAt(`${hostRecordUrl}${contentPath}`),
          // KEEPALIVE: the record is written a moment after the answer it records, so a reload
          // straight after answering would otherwise cut it off and lose that observation.
          writeHostRecord: (value) => writeAt(`${hostRecordUrl}${contentPath}`, value, { keepalive: true }),
        }
      : {};

  // What the viewer's onResult reported for a placed entry: the host's copy of the grade.
  const resultMembers =
    typeof resultUrl === 'string' && resultUrl !== ''
      ? {
          recordResult(result) {
            send(`${resultUrl}${contentPath}`, result, 'a placement result', 'PUT');
          },
        }
      : {};

  return {
    capacityBytes,
    capacityProvenance,

    hostBookkeepingBytes(entries, options) {
      return measureRecordFraming(
        entries.map((entry) => entry.widgetId),
        options,
      );
    },

    ...recordMembers,
    ...resultMembers,

    async readState(scope) {
      try {
        const body = await exchange(urlFor(scope), { method: 'GET', headers: jsonHeaders() });
        if (body !== null && typeof body === 'object' && body.ok === true && typeof body.found === 'boolean') {
          if (body.found === false) return { ok: true, found: false };
          if (Object.hasOwn(body, 'value')) return { ok: true, found: true, value: body.value };
        }
        return TRANSPORT;
      } catch {
        return TRANSPORT;
      }
    },

    async writeState(scope, value) {
      try {
        const body = await exchange(urlFor(scope), {
          method: 'PUT',
          headers: writeHeaders(),
          body: JSON.stringify({ value }),
        });
        if (body !== null && typeof body === 'object') {
          if (body.ok === true) return { ok: true };
          if (body.ok === false && PASSED_THROUGH.has(body.code)) return { ok: false, code: body.code };
        }
        return TRANSPORT;
      } catch {
        return TRANSPORT;
      }
    },

    /** The viewer's `sink`: remember which widget context the viewer derived for this event. */
    attributeEvent(event, context) {
      try {
        if (event === null || typeof event !== 'object') return;
        if (context === null || typeof context !== 'object') return;
        attributions.set(event, {
          contentInstanceId: context.contentInstanceId,
          widgetId: context.widgetId,
        });
      } catch {
        // A sink that throws would cost every widget its telemetry for this event.
      }
    },

    recordEvent(event) {
      let attributed;
      try {
        attributed = event !== null && typeof event === 'object' ? attributions.get(event) : undefined;
      } catch {
        attributed = undefined;
      }
      postEvent({
        contentInstanceId: attributed?.contentInstanceId ?? contentInstanceId,
        widgetId: attributed?.widgetId ?? null,
        event,
      });
    },

    postEvent,

    /**
     * Report that a widget discarded stored state it could not use (STATE-007). Fire and
     * forget, exactly like recordEvent. `widgetId` must be the one the caller resolved
     * through the viewer's context table, never one read off the widget's own event.
     */
    reportDiscard(widgetId, reason) {
      send(incidentsUrl, { contentInstanceId, widgetId, reason }, 'a state discard report');
    },

    /**
     * Report a learner-state write the viewer's allocator refused for budget (STATE-018). The
     * viewer refuses it in the browser, before writeState is called, so this server never sees
     * it. Fire and forget, like reportDiscard. `widgetId` and `detail` come from the viewer's
     * own report (createOperatorLogger), never from a widget; the server checks both.
     */
    reportRefusal(widgetId, detail) {
      send(
        incidentsUrl,
        { contentInstanceId, widgetId, kind: 'write_refused', code: 'budget', detail },
        'a refused state write report',
      );
    },
  };
}

/** The six numeric fields of the viewer's allocator report that a refusal report carries. */
const REPORT_TOTALS = ['capacityBytes', 'committedBytes', 'hostBookkeepingBytes'];
const REJECTED_WRITE = ['bytes', 'attemptTotalBytes', 'shortfallBytes'];

const isCount = (value) => Number.isSafeInteger(value) && value >= 0;

/**
 * The refusal in an allocator report, or null for anything else.
 *
 * RECOGNISED BY SHAPE, NEVER BY MESSAGE. The viewer's `logger.error(message, report)` passes
 * `allocator.report(decision)` (packages/viewer/src/allocator.js) as the second argument: the
 * three totals, a string `capacityProvenance`, a `ledger` array and a `rejectedWrite` naming the
 * widget. Only a report whose `shortfallBytes` is above 0 is a refusal the ALLOCATOR made. The
 * viewer's other budget path, the store refusing a write this host admitted, carries the same
 * report with a shortfall of 0, and there the server has already recorded the refusal itself.
 *
 * @param {unknown} report
 * @returns {{widgetId: string, detail: Record<string, number>} | null}
 */
function allocatorRefusal(report) {
  if (report === null || typeof report !== 'object') return null;
  if (typeof report.capacityProvenance !== 'string' || !Array.isArray(report.ledger)) return null;
  if (!REPORT_TOTALS.every((field) => isCount(report[field]))) return null;

  const rejected = report.rejectedWrite;
  if (rejected === null || typeof rejected !== 'object') return null;
  if (typeof rejected.widgetId !== 'string' || rejected.widgetId === '') return null;
  if (!REJECTED_WRITE.every((field) => isCount(rejected[field]))) return null;
  if (rejected.shortfallBytes < 1) return null;

  return {
    widgetId: rejected.widgetId,
    detail: {
      bytes: rejected.bytes,
      attemptTotalBytes: rejected.attemptTotalBytes,
      shortfallBytes: rejected.shortfallBytes,
      capacityBytes: report.capacityBytes,
      committedBytes: report.committedBytes,
      hostBookkeepingBytes: report.hostBookkeepingBytes,
    },
  };
}

/**
 * The `logger` boot.js hands `createViewer`: the viewer's own operator channel ("Where operator
 * diagnostics go", STATE-018).
 *
 * Every `error(...)` call is forwarded to `forward.error` unchanged, so the console reads exactly
 * as before. When the call's second argument is an allocator report of a refused write
 * (allocatorRefusal), the refusal is also reported to the server once per widget per page load:
 * the viewer logs every refused write, and the operator needs the condition, not a row per
 * attempt. Nothing here throws, whatever forwarding or reporting does.
 *
 * @param {{forward?: {error: Function}, reportRefusal: (widgetId: string, detail: object) => void}} options
 * @returns {{error: (...args: unknown[]) => void}}
 */
export function createOperatorLogger({ forward = console, reportRefusal }) {
  const reported = new Set();

  return {
    error(...args) {
      try {
        forward.error(...args);
      } catch {
        // A console that throws must not take the viewer's refusal path down with it.
      }

      try {
        const refusal = allocatorRefusal(args[1]);
        if (refusal === null || reported.has(refusal.widgetId)) return;
        reported.add(refusal.widgetId);
        reportRefusal(refusal.widgetId, refusal.detail);
      } catch {
        // A report is best effort; the viewer has already told the widget and the learner.
      }
    },
  };
}
