// The bytes executed are the bytes hashed. That sentence is the whole file.
//
// ── THE ORDER IS THE DESIGN, AND IT IS NOT REARRANGEABLE ──
//
//   fetch → ArrayBuffer → digest THOSE bytes → hex-compare to the pinned hash →
//   only on a match, Blob(THE SAME BUFFER) → createObjectURL → import → revoke
//
// Nothing between the digest and the import touches the network again. That is
// the property (D-13), and it is why the obvious-looking alternative is wrong:
//
//   REJECTED — fetch, digest, then `import(pinnedUrl)`.
//
// That variant fetches twice, and nothing guarantees the second fetch returns the
// bytes the first one hashed. A cache eviction between them is enough; an origin
// that answers differently is the attack. It reads as verified code and executes
// unverified bytes, which is strictly worse than not verifying, because the claim
// survives the check (this threat).
//
// ── INTEGRITY-011: WHERE IT IS ENFORCED, AND WHAT HAPPENS WHEN IT IS NOT THERE ──
//
// INTEGRITY-011 requires an integrity claim to name its enforcement point and its
// behaviour when the mechanism is absent, and says in as many words that "the
// browser handles it" fails the requirement because it names neither. This file is
// that answer, in code:
//
//   Enforcement point — render time, in the viewer, before the import.
//   On absence     — the import is refused. Nothing is imported, nothing is
//                    registered, and a named error carrying the pinned URL, the
//                    expected digest and the actual one is thrown.
//
// The mechanism whose absence is most dangerous is the digest primitive itself:
// `crypto.subtle` exists only in a secure context, so a plain-http origin has none.
// This file refuses in that case rather than skipping verification, which is
// INTEGRITY-003's fail-closed posture applied to an unavailable primitive. A
// verifier that degrades to trust is worse than no verifier: the deployment that
// is not protected looks exactly like the one that is.
//
// Import-map `integrity` is NOT the guarantee and must never be described as one
// (INTEGRITY-005) — an unsupported key is ignored silently with no error and no
// reliable feature detection, so the fail-loudly half cannot be implemented. It
// may be emitted as documented defense-in-depth (INTEGRITY-004) and nothing here
// depends on it.
//
// ── TWO THINGS THIS FILE DELIBERATELY DOES NOT DO ──
//
// It does not resolve a URL. It takes an already-absolute one from
// `./origins.js`, so there is exactly one place an origin can come from and it is
// not here (INTEGRITY-010).
//
// It does not touch the fetched bytes before hashing them — not to normalise line
// endings, not to strip a banner, and above all not to rewrite the source-map
// comment so it resolves from a blob URL. Any edit at all would mean the executed
// bytes are not the hashed bytes, which destroys the single property this file
// exists for. The consequence is documented in the package README as a deployment
// fact rather than repaired here.
//
// This module has no imports.

/**
 * The digest algorithms this file will verify with, keyed by the prefix a
 * manifest writes.
 *
 * A `Map`, because the key is read out of a manifest and a plain object lookup
 * for `constructor` returns a function rather than missing — the same reason
 * `widget-base/src/channel.js` keys its pending table with one.
 *
 * The set is closed at what `SubtleCrypto` implements. An unrecognised prefix is
 * refused rather than ignored: a host that skips a hash it cannot compute installs
 * an unverified module while reporting success, which is precisely what
 * INTEGRITY-003 forbids, and it makes an algorithm migration a silently dropped
 * check instead of a loud error.
 */
const ALGORITHMS = new Map([
  ['sha256', { name: 'SHA-256', hexLength: 64 }],
  ['sha384', { name: 'SHA-384', hexLength: 96 }],
  ['sha512', { name: 'SHA-512', hexLength: 128 }],
]);

/**
 * Refusal to execute bytes: the digest did not match, or the viewer could not
 * verify at all.
 *
 * ITS IDENTITY IS "PERMANENT", NOT "SECURITY". The class boundary is what a
 * caller's cache may conclude — an earlier change caches a refusal of this type for the page's
 * lifetime and evicts a `WidgetLoadError` so a retry is possible. A hash mismatch
 * will not become a match on a second attempt, and a page that is not a secure
 * context will not become one, so both belong here. A socket that failed does not.
 *
 * `pinnedUrl` is carried because the M-2 learner surface names it by UI-SPEC's own
 * copy. Stacks, internal paths and module internals are not carried and must not
 * be surfaced (LIFECYCLE-026).
 */
export class WidgetIntegrityError extends Error {
  /**
   * @param {string} code Stable, machine-readable reason.
   * @param {string} message
   * @param {{pinnedUrl?: string, expected?: string, actual?: string}} [detail]
   */
  constructor(code, message, detail = {}) {
    super(message);
    this.name = 'WidgetIntegrityError';
    this.code = code;
    this.pinnedUrl = detail.pinnedUrl;
    this.expected = detail.expected;
    this.actual = detail.actual;
  }
}

/**
 * The module could not be loaded, for a reason that says nothing about its bytes.
 *
 * Separate from `WidgetIntegrityError` so a caller can tell "try again later" from
 * "never again". Collapsing the two would force an earlier change to choose one wrong answer:
 * cache everything and a transient DNS failure blanks a widget for the session, or
 * cache nothing and a tampered module is re-fetched at every mount point.
 */
export class WidgetLoadError extends Error {
  /**
   * @param {string} code Stable, machine-readable reason.
   * @param {string} message
   * @param {{pinnedUrl?: string, cause?: unknown}} [detail]
   */
  constructor(code, message, detail = {}) {
    super(message, detail.cause === undefined ? undefined : { cause: detail.cause });
    this.name = 'WidgetLoadError';
    this.code = code;
    this.pinnedUrl = detail.pinnedUrl;
  }
}

/**
 * Lowercase hex for a digest.
 *
 * ONE HEX ENCODER, HERE, WITH ONE TEST. A second one built at a call site is a
 * second chance to drop a leading zero, and a dropped zero produces a mismatch
 * that reads as tampering — the most expensive possible way to be wrong.
 *
 * The loop rather than `Uint8Array.prototype.toHex`, which is recent enough that
 * relying on it would make verification itself depend on engine vintage.
 *
 * @param {ArrayBuffer|ArrayBufferView} buffer
 * @returns {string} Lowercase hex, two characters per byte.
 */
export function toHex(buffer) {
  const bytes =
    buffer instanceof ArrayBuffer
      ? new Uint8Array(buffer)
      : new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);

  let hex = '';
  for (const byte of bytes) hex += byte.toString(16).padStart(2, '0');
  return hex;
}

/**
 * Split a manifest's algorithm-prefixed digest into its two halves.
 *
 * The form is `<algorithm>-<lowercase hex>`, matching ENVELOPE-016's
 * "hash-algorithm-prefixed digest". Hex rather than SRI's base64 because base64
 * has padded, unpadded and URL-safe spellings of one value, and a comparison that
 * normalises them is a comparison with a decision in it. Hex has one spelling. An
 * SRI attribute, if a host emits one as defense in depth, needs base64 — that
 * conversion belongs at the emission site, not on the verification path.
 *
 * @param {string} expectedHash
 * @param {string} pinnedUrl For the diagnostic.
 * @returns {{algorithm: string, digest: string}}
 */
function parseHash(expectedHash, pinnedUrl) {
  if (typeof expectedHash !== 'string' || expectedHash === '') {
    throw new WidgetIntegrityError(
      'malformed-hash',
      'No pinned hash was supplied for this module. Integrity is required on every ' +
        'widget entry (ENVELOPE-016); an entry without one is not weakly verified ' +
        'content, it is not content.',
      { pinnedUrl, expected: String(expectedHash) },
    );
  }

  const separator = expectedHash.indexOf('-');
  const prefix = separator === -1 ? '' : expectedHash.slice(0, separator).toLowerCase();
  const digest = separator === -1 ? '' : expectedHash.slice(separator + 1).toLowerCase();

  if (!ALGORITHMS.has(prefix)) {
    throw new WidgetIntegrityError(
      'unsupported-algorithm',
      `The pinned hash names the digest algorithm "${prefix}", which this viewer does not ` +
        `implement. Implemented: ${[...ALGORITHMS.keys()].join(', ')}. The module is NOT ` +
        'imported: skipping a hash that cannot be computed would install an unverified ' +
        'module while reporting success (INTEGRITY-003).',
      { pinnedUrl, expected: expectedHash },
    );
  }

  const { hexLength } = /** @type {{hexLength: number}} */ (ALGORITHMS.get(prefix));

  if (digest.length !== hexLength || !/^[0-9a-f]+$/.test(digest)) {
    throw new WidgetIntegrityError(
      'malformed-hash',
      `The pinned hash for this module is not ${hexLength} lowercase hex characters, so it ` +
        'cannot be a digest in the algorithm it names. Reported as malformed rather than ' +
        'as a mismatch, because a manifest typo and a substituted module are different ' +
        'incidents and an operator acts differently on each.',
      { pinnedUrl, expected: expectedHash },
    );
  }

  return { algorithm: /** @type {{name: string}} */ (ALGORITHMS.get(prefix)).name, digest };
}

/**
 * Fetch a widget module, verify its bytes against the pinned hash, and import
 * those exact bytes.
 *
 * @param {string} absoluteUrl An absolute URL, already produced by
 *   `./origins.js`. This function never resolves one.
 * @param {string} expectedHash The manifest's `<algorithm>-<hex>` digest.
 * @param {{fetchImpl?: typeof fetch, subtle?: SubtleCrypto}} [options] The
 *   platform primitives, injected on the same construction-argument discipline as
 *   everywhere else in this repository — which is also what makes every failure
 *   path below testable without a network.
 * @returns {Promise<object>} The module namespace.
 * @throws {WidgetIntegrityError} When the bytes are not the pinned bytes, or
 *   cannot be checked. Permanent.
 * @throws {WidgetLoadError} When the module could not be fetched or evaluated.
 *   Possibly transient.
 */
export async function importVerifiedModule(absoluteUrl, expectedHash, options = {}) {
  const { fetchImpl = globalThis.fetch, subtle = globalThis.crypto?.subtle } = options;

  // A relative URL here is a caller defect and not a load outcome. It is a
  // `TypeError` rather than one of the two classes above on purpose: putting a
  // programming mistake into the taxonomy an earlier change reads for cache permanence would
  // make that cache's rule mean two different things.
  let pinnedUrl;
  try {
    pinnedUrl = new URL(absoluteUrl).href;
  } catch {
    throw new TypeError(
      'importVerifiedModule requires an absolute URL. Resolution is `./origins.js`, and it ' +
        'is deliberately not reachable from here (INTEGRITY-010).',
    );
  }

  const { algorithm, digest: expected } = parseHash(expectedHash, pinnedUrl);

  // Checked BEFORE the fetch, so a deployment that cannot verify says so without
  // first pulling every widget on the page over the network. Fail closed: there is
  // no branch below this that imports without a digest.
  if (!subtle || typeof subtle.digest !== 'function') {
    throw new WidgetIntegrityError(
      'digest-unavailable',
      'The digest primitive is unavailable, so this module cannot be verified and will ' +
        'not be imported. `crypto.subtle` exists only in a SECURE CONTEXT: serve the page ' +
        'over TLS, or over loopback during development. Verification is not skipped when ' +
        'the primitive is missing — a verifier that degrades to trust keeps its claim ' +
        'after losing the capability (INTEGRITY-003, INTEGRITY-011).',
      { pinnedUrl, expected: expectedHash },
    );
  }

  /** @type {Response} */
  let response;
  try {
    response = await fetchImpl(pinnedUrl);
  } catch (cause) {
    throw new WidgetLoadError(
      'fetch-failed',
      'The widget module could not be fetched. This says nothing about its bytes and may ' +
        'be transient, so a caller may retry it.',
      { pinnedUrl, cause },
    );
  }

  if (!response.ok) {
    throw new WidgetLoadError(
      'response-not-ok',
      `The origin answered ${response.status} for this widget module. A pinned URL is ` +
        'immutable (ENVELOPE-015), so a non-OK answer is a deployment or mirror fault ' +
        'rather than a content one.',
      { pinnedUrl },
    );
  }

  /** @type {ArrayBuffer} */
  let bytes;
  try {
    bytes = await response.arrayBuffer();
  } catch (cause) {
    throw new WidgetLoadError(
      'fetch-failed',
      'The widget module response could not be read to completion.',
      { pinnedUrl, cause },
    );
  }

  const actual = toHex(await subtle.digest(algorithm, bytes));

  // A plain comparison, deliberately not a constant-time one. Both values are
  // public — one is in the manifest an attacker can read and the other is a digest
  // of bytes served publicly — so there is no secret for a timing channel to leak,
  // and a hand-rolled equal-time compare here would be ceremony that reads as a
  // guarantee it is not making.
  if (actual !== expected) {
    throw new WidgetIntegrityError(
      'hash-mismatch',
      'This widget module does not match the hash the content pins for it, so it was NOT ' +
        'imported and NOT registered. Nothing from it has been evaluated. The manifest ' +
        'pins hashes and not origins, so this is what a substituted module looks like ' +
        'whichever origin served it (INTEGRITY-009, INTEGRITY-011).',
      { pinnedUrl, expected, actual },
    );
  }

  // THE SAME BUFFER. Not a re-fetch, not a re-read, not a copy taken from anywhere
  // else — the ArrayBuffer that was digested one statement ago is the Blob's
  // content, and that identity is the no-TOCTOU claim.
  const objectUrl = URL.createObjectURL(new Blob([bytes], { type: 'text/javascript' }));

  try {
    return await import(/* @vite-ignore */ objectUrl);
  } catch (cause) {
    // Reached when the module throws while evaluating, and also when the page's
    // Content-Security-Policy omits the blob scheme from `script-src` — which is a
    // real rejection delivered to this catch rather than a silent failure. The
    // per-widget message cannot tell the two apart, which is exactly why
    // `./blob-probe.js` exists: it names the policy cause ONCE at boot instead of
    // leaving an operator to infer it from N of these.
    throw new WidgetLoadError(
      'import-failed',
      'The widget module was verified but could not be evaluated. If every widget on this ' +
        'page reports this, the page policy is the likely cause and the boot probe names ' +
        'it precisely.',
      { pinnedUrl, cause },
    );
  } finally {
    // After the import promise settles, never before. Revoking early races the
    // fetch of the blob; revoking here does not evict the module — a second import
    // of this URL returns the identical namespace object, measured in an earlier change (A2).
    URL.revokeObjectURL(objectUrl);
  }
}
