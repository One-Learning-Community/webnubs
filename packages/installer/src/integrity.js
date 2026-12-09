// Tier 1's hash comparison — spec/protocol/03-module-topology.md §8.1.
//
// THE RETURN IS A REASON, NOT A BOOLEAN, AND THAT IS THE WHOLE DESIGN. INTEGRITY-002 and
// INTEGRITY-003 demand two different refusals: a digest that does not match is a tampered
// or stale artefact, and an algorithm this host does not implement is a host that CANNOT
// CHECK. Those need different sentences in the administrator's report, and an installer
// that reduced both to `false` would be one refactor away from the failure INTEGRITY-003
// exists to prevent — skipping the hash it cannot compute and reporting success, which
// converts tier 1 into tier 3 for exactly the modules whose provenance is least understood.
//
// THE ALGORITHM SET IS A FLOOR THIS IMPLEMENTATION SUPPORTS, NOT A LIST THE SPECIFICATION
// FIXES. INTEGRITY-003 is written so that a host may implement any set it likes, provided
// it FAILS CLOSED on anything outside it. Adding an algorithm here is a local decision; the
// requirement is about what happens at the edge of the set, wherever an implementer draws it.

import { Buffer } from 'node:buffer';
import { createHash, timingSafeEqual } from 'node:crypto';

/** The hash algorithms this reference implementation computes. */
export const SUPPORTED_ALGORITHMS = Object.freeze(['sha256', 'sha384', 'sha512']);

/**
 * Split an algorithm-prefixed digest, the shape ENVELOPE-016 requires of
 * `widgets[].module.integrity`.
 *
 * @param {unknown} value
 * @returns {{algorithm: string, digest: string}|null} Null when the value is not that shape.
 */
export function parseIntegrity(value) {
  if (typeof value !== 'string') return null;
  const dash = value.indexOf('-');
  if (dash <= 0 || dash === value.length - 1) return null;
  return { algorithm: value.slice(0, dash), digest: value.slice(dash + 1) };
}

/**
 * @param {Uint8Array} bytes
 * @param {string} algorithm One of SUPPORTED_ALGORITHMS.
 * @returns {string} The digest, base64.
 */
export function computeDigest(bytes, algorithm) {
  return createHash(algorithm).update(bytes).digest('base64');
}

/**
 * Compare bytes against an integrity string.
 *
 * @param {Uint8Array} bytes
 * @param {unknown} integrity
 * @returns {{verified: boolean, reason: 'match'|'mismatch'|'unsupported-algorithm'|'malformed',
 *   computed: string|null, algorithm: string|null}}
 */
export function verifyBytes(bytes, integrity) {
  const parsed = parseIntegrity(integrity);
  if (parsed === null) {
    return { verified: false, reason: 'malformed', computed: null, algorithm: null };
  }
  if (!SUPPORTED_ALGORITHMS.includes(parsed.algorithm)) {
    return {
      verified: false,
      reason: 'unsupported-algorithm',
      computed: null,
      algorithm: parsed.algorithm,
    };
  }
  const computed = computeDigest(bytes, parsed.algorithm);
  // Constant-time where the lengths allow it. A digest comparison is not a secret
  // comparison — the manifest is public — but an installer is the wrong place to teach
  // the next reader that `===` on a digest is fine.
  const expected = Buffer.from(parsed.digest, 'base64');
  const actual = Buffer.from(computed, 'base64');
  const verified = expected.length === actual.length && timingSafeEqual(expected, actual);
  return {
    verified,
    reason: verified ? 'match' : 'mismatch',
    computed,
    algorithm: parsed.algorithm,
  };
}
