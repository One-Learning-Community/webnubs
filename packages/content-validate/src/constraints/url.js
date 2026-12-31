// The scheme allowlist. One member, and the reason it is a SET rather than a
// pattern is the whole of this file's value.
//
// TEXT-009 fixes the permitted scheme. TEXT-010 requires the check to run on the
// FULLY DECODED AND NORMALISED URL, and TEXT-011 forbids expressing it as a
// pattern match against a scheme literal. FORM-022 applies all three to `url`
// and `asset-ref` field values. Those requirements are normative in
// `spec/protocol/08-rich-text.md` §2 and are cited here rather than restated —
// restating a security rule in a second place is how the two copies come to
// disagree.
//
// WHY THE DECODING RULE EXISTS, since it is the part that looks like paranoia
// until it is measured: `characterReference` stays ENABLED in both Markdown
// tiers, because authors legitimately need `&amp;` and `&nbsp;`. So an
// entity-encoded scheme is a legal thing for an author to write, and the
// tokenizer decodes it. Measured against this repository's own parser:
//
//     parseBlock('[x](&#106;avascript:alert(1))')  ->  link.url === 'javascript:alert(1)'
//
// The authored text contains no substring `javascript:`. A check that inspected
// the characters as authored would find nothing and pass. This is the mechanism
// behind a long run of published advisories in Markdown libraries, and every one
// of them has the same shape: the check ran before the decoding.
//
// AND WHY MEMBERSHIP RATHER THAN A PATTERN: searching a URL for a forbidden
// scheme is a denylist wearing an allowlist's clothing. It has to anticipate
// every spelling of every dangerous scheme, and it FAILS OPEN — an unanticipated
// spelling is permitted. Extracting the scheme and asking whether it is in the
// permitted set FAILS CLOSED on a spelling nobody predicted, which is the
// property worth having when the set has one member and the alternatives are
// unbounded.
//
// This module imports nothing.

/**
 * The permitted schemes, with the per-entry justification the closed lists in
 * this repository carry.
 *
 * THIS SET IS CLOSED. ADDING A MEMBER IS A SPECIFICATION MINOR AND NOT AN EDIT
 * TO THIS FILE. Adding a scheme later is backward compatible and removing one is
 * not, which is why the list starts at one: `mailto` was considered for v1 and
 * deliberately left out. The list is also closed against extension by a
 * deployment — content authored against an extended list stops rendering the
 * moment it moves to a deployment that did not extend it, which is precisely the
 * portability guarantee the specification exists to make.
 *
 * @type {ReadonlySet<string>}
 */
export const ALLOWED_SCHEMES = Object.freeze(
  new Set([
    'https:', // TEXT-009: the only scheme in v1. Transport security is not optional
    //           for content a learner loads, and every other scheme either
    //           carries no such guarantee or carries code.
  ]),
);

/** What to do about an `http` address. Its own sentence: it is the one an author testing locally meets. */
export const USE_HTTPS = 'uses http. It has to use https, even while you are testing on your own machine.';

/**
 * Extract the decoded, normalised scheme and test it for membership.
 *
 * The platform URL constructor does the decoding and normalising the
 * specification asks for, and it is used rather than a hand-written scheme
 * extractor for exactly that reason: percent-decoding, case normalisation, and
 * the definition of where a scheme ends are all its job and all places a
 * hand-written one goes subtly wrong. It also fails closed on garbage — a value
 * it cannot parse is not a URL with a permitted scheme, so it is refused.
 *
 * A relative reference has no scheme and therefore throws here, and is refused.
 * That is what every caller needs: FORM-047 and FORM-024 require a `url` or
 * `asset-ref` field value to be an absolute URL, and TEXT-009 requires the same
 * of a link or image inside Markdown.
 *
 * @param {unknown} value
 * @returns {{ok: boolean, scheme: string | null}} `scheme` is the decoded scheme
 *   when one could be parsed, so a caller can name what was actually written,
 *   and `null` when the value is not a parsable absolute URL.
 */
export function schemeOf(value) {
  if (typeof value !== 'string') return { ok: false, scheme: null };

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    // Not a parsable absolute URL. Refused rather than excused: the one thing
    // known about it is that it is not a URL with a permitted scheme.
    return { ok: false, scheme: null };
  }

  // `URL` already lower-cases the scheme, so this is belt and braces against a
  // future caller passing a scheme from somewhere else. It is safe against the
  // Unicode-lowercasing surprises that make `toLowerCase` a poor security
  // primitive in general, because the URL parser has already restricted the
  // scheme to ASCII by this point.
  const scheme = parsed.protocol.toLowerCase();

  return { ok: ALLOWED_SCHEMES.has(scheme), scheme };
}

/**
 * The `url` field constraint.
 *
 * @param {unknown} value The authored value, unrepaired.
 * @param {string} instancePath RFC 6901 pointer to where the value sits.
 * @returns {{valid: boolean, errors: ReadonlyArray<{instancePath: string,
 *   keyword: string, value: unknown, message: string}>}}
 */
export function checkUrl(value, instancePath) {
  const { ok, scheme } = schemeOf(value);
  if (ok) return { valid: true, errors: [] };

  return {
    valid: false,
    errors: [
      Object.freeze({
        instancePath,
        keyword: 'url',
        // The raw authored value, unrepaired, so the studio can name what the
        // author actually typed rather than a tidied version they cannot see on
        // their own screen.
        value,
        message:
          scheme === null
            ? 'This must be an absolute URL using the https scheme.'
            : scheme === 'http:'
              ? `This address ${USE_HTTPS}`
              : `The scheme "${scheme}" is not permitted. Links must use https.`,
      }),
    ],
  };
}
