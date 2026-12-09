// Plain-object stand-ins for a chain of browsing contexts, so the API discovery walk is
// tested against a data structure rather than against a frame tree.
//
// There is no iframe here, no browser, and no global. That is the payoff of injecting the
// start window into `findApi`: a seven-deep chain with a cross-origin ancestor at level
// four and a working opener branch is four lines of fixture, and each of the walk's three
// behaviours can be isolated instead of arriving together.
//
// WHERE THIS FILE LIVES IS A DELIBERATE DIVERGENCE. The phase research lists this helper
// under `packages/viewer/test/support/`. It is here instead, because the walk it exercises
// belongs to the adapter, and putting the adapter's fixture in the viewer's test tree
// would give the viewer a test-time dependency on adapter internals — the same edge the
// runtime is careful not to have, since the adapter is handed to `createViewer` as a
// construction argument and neither package imports the other.
//
// Level 0 is the start; level `depth` is the top and is its own parent, which is the
// published termination condition (`win.parent != win`).

/**
 * The message the cross-origin stand-in throws with.
 *
 * Exported so a test can assert that NOTHING derived from the thrown value reaches the
 * caller of `findApi`. A marker nobody can see is a marker nobody can check.
 */
export const CROSS_ORIGIN_MESSAGE =
  'Blocked a frame with origin "https://content.example" from accessing a cross-origin frame.';

/**
 * A distinguishable stand-in for the LMS API object.
 *
 * Identity is the point: a test asserts `findApi(...)` returned THIS object, not merely
 * something truthy. A walk that returned `true`, or a fresh object, or the frame that
 * held the API would all satisfy a truthiness assertion and none of them would be usable.
 *
 * @param {string} [label] A label, so a failure message names which one was expected.
 */
export function makeApiObject(label = 'scorm-api') {
  return { label, LMSInitialize: () => 'true' };
}

/**
 * A stand-in for a cross-origin ancestor: every property read throws.
 *
 * A Proxy rather than a pair of throwing getters, because a real cross-origin context
 * refuses EVERY property and a fixture that only refuses the two the current walk happens
 * to read would quietly start permitting a third one somebody adds later.
 */
function crossOriginFrame() {
  return new Proxy(
    {},
    {
      get() {
        throw new Error(CROSS_ORIGIN_MESSAGE);
      },
    },
  );
}

/**
 * Build a chain of plain objects shaped like a chain of browsing contexts.
 *
 * @param {object} [spec]
 * @param {number} [spec.depth] How many levels above the start exist. `depth: 0` is a
 *   lone context that is its own parent.
 * @param {number | null} [spec.apiAt] The level carrying the API object, or `null` for a
 *   chain that carries none.
 * @param {unknown} [spec.api] The object to place at `apiAt`. Defaults to a fresh one.
 * @param {number | null} [spec.throwAt] The level that is cross-origin: every property
 *   read on it throws.
 * @param {number | null} [spec.selfParentedAt] A level below the top whose parent is the
 *   level itself — a top that arrives earlier than `depth`, which is how the
 *   `parent === current` termination is exercised while the try counter still has room.
 * @param {object | null} [spec.opener] What the START's `opener` points at. Usually
 *   another chain built by this function.
 * @returns {object} The start of the chain, level 0.
 */
export function makeWindowChain(spec = {}) {
  return makeWindowChainLevels(spec)[0];
}

/**
 * The same chain, returned as the whole array rather than only its start.
 *
 * This exists for one assertion the return value alone cannot support. Every way the walk
 * declines to find an API returns `null`, so `null` on its own does not say WHICH way —
 * and two of the ways are behaviours that must be told apart. A walk that stopped at a
 * self-parented level and a walk that spun on that level until the try counter ran out
 * both return `null` from a chain whose API sits above it. Only the second one is a
 * defect, and the difference is visible in `apiReads`: one read at that level rather than
 * one per remaining try.
 *
 * Each level counts its own `API` reads for that reason. `apiReads` is bookkeeping the
 * fixture owns; the walk neither sets it nor reads it.
 *
 * @param {object} [spec] As `makeWindowChain`.
 * @returns {object[]} Level 0 first, the top last. Cross-origin levels are Proxies and
 *   have no `apiReads` — reading one throws, which is the whole of what they model.
 */
export function makeWindowChainLevels({
  depth = 0,
  apiAt = null,
  api = undefined,
  throwAt = null,
  selfParentedAt = null,
  opener = null,
} = {}) {
  // Validation, and it earns its lines. A fixture with `apiAt: 8` on a `depth: 7` chain
  // places the API nowhere at all, so the walk correctly returns null and the test that
  // expected a miss passes for the wrong reason — a typo indistinguishable from the
  // behaviour under test. Every case in this file's consumers turns on a level number.
  if (!Number.isInteger(depth) || depth < 0) {
    throw new Error('makeWindowChain: depth must be a non-negative integer');
  }
  assertLevel('apiAt', apiAt, 0, depth);
  assertLevel('throwAt', throwAt, 0, depth);
  assertLevel('selfParentedAt', selfParentedAt, 0, depth);
  if (apiAt !== null && apiAt === throwAt) {
    throw new Error(
      'makeWindowChain: apiAt and throwAt name the same level, which is contradictory',
    );
  }

  const apiObject = api === undefined ? makeApiObject() : api;

  const levels = [];
  for (let level = 0; level <= depth; level += 1) {
    levels.push(
      level === throwAt ? crossOriginFrame() : makeFrame(level === apiAt ? apiObject : null),
    );
  }

  for (let level = 0; level <= depth; level += 1) {
    // The cross-origin level is left unlinked on purpose. Assigning through the Proxy
    // would succeed silently and the value could never be read back, so a link there
    // would be a fact the fixture states and cannot honour. The walk never gets past it.
    if (level === throwAt) continue;
    levels[level].parent =
      level === depth || level === selfParentedAt ? levels[level] : levels[level + 1];
  }

  if (throwAt !== 0) levels[0].opener = opener;

  return levels;
}

/**
 * One level: the API it carries, a read counter, and the two links the walk follows.
 *
 * `API` is a getter so the read can be counted. A data property would be indistinguishable
 * to the walk and invisible to the test.
 */
function makeFrame(carried) {
  return {
    apiReads: 0,
    get API() {
      this.apiReads += 1;
      return carried;
    },
    parent: null,
    opener: null,
  };
}

function assertLevel(name, value, min, max) {
  if (value === null) return;
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`makeWindowChain: ${name} must be null or an integer in [${min}, ${max}]`);
  }
}
