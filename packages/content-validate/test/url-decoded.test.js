// The scheme allowlist, proved in both directions.
//
// The anti-vacuity assertion comes first and is not optional: a checker that
// rejected every input would satisfy every rejection assertion in this file, and
// a suite made only of rejection assertions cannot tell a working allowlist from
// a broken one that refuses everything.

import { describe, expect, it } from 'vitest';
import { ALLOWED_SCHEMES, checkUrl, schemeOf } from '../src/constraints/url.js';

/**
 * One corpus, so the anti-vacuity count and the case-by-case assertions cannot
 * drift apart by someone adding a case to one and not the other.
 *
 * @type {ReadonlyArray<{name: string, value: unknown, accepted: boolean}>}
 */
const CORPUS = Object.freeze([
  { name: 'a well-formed https URL', value: 'https://example.org/a', accepted: true },
  { name: 'https with a port and query', value: 'https://example.org:8443/a?b=c', accepted: true },
  {
    name: 'uppercase scheme, normalised by the parser',
    value: 'HTTPS://example.org/a',
    accepted: true,
  },
  { name: 'plain http', value: 'http://example.org/a', accepted: false },
  // The fixture IS the hostile scheme. `no-script-url` exists to stop such a URL
  // being written into code that might navigate to it; here it is input to a
  // check asserted to REJECT it, and a test proving a scheme is refused
  // necessarily contains that scheme.
  // eslint-disable-next-line no-script-url -- fixture asserted to be rejected
  { name: 'javascript', value: 'javascript:alert(1)', accepted: false },
  { name: 'data', value: 'data:text/html,<script>1</script>', accepted: false },
  { name: 'a character-encoded scheme', value: '&#104;ttp://example.org/x', accepted: false },
  { name: 'an empty string', value: '', accepted: false },
  { name: 'a relative reference', value: '/assets/a.png', accepted: false },
  { name: 'a protocol-relative reference', value: '//example.org/a', accepted: false },
  { name: 'a non-string', value: 42, accepted: false },
  { name: 'null', value: null, accepted: false },
]);

describe('anti-vacuity', () => {
  it('accepts at least one input, so a checker that rejects everything fails here', () => {
    const accepted = CORPUS.filter((entry) => checkUrl(entry.value, '').valid);
    expect(accepted.length).toBeGreaterThan(0);
  });

  it('rejects at least one input, so a checker that accepts everything fails here', () => {
    const rejected = CORPUS.filter((entry) => !checkUrl(entry.value, '').valid);
    expect(rejected.length).toBeGreaterThan(0);
  });
});

describe('the allowlist', () => {
  it('has exactly one member', () => {
    // TEXT-009. A widened allowlist is a specification minor, so it fails here
    // rather than silently permitting content that stops rendering elsewhere.
    expect([...ALLOWED_SCHEMES]).toEqual(['https:']);
  });

  it.each(CORPUS)('$name', ({ value, accepted }) => {
    expect(checkUrl(value, '/field').valid).toBe(accepted);
  });
});

describe('the character-encoded scheme', () => {
  // The load-bearing case. `characterReference` stays enabled in both Markdown
  // tiers, so this is a legal thing for an author to write.
  it('is rejected', () => {
    const result = checkUrl('&#104;ttp://example.org/x', '/field');
    expect(result.valid).toBe(false);
  });

  it('is rejected because the scheme is not in the set, not by pattern matching', () => {
    // TEXT-011 forbids expressing the check as a pattern match against a scheme
    // literal. The observable consequence, and the reason the requirement
    // exists: the check fails CLOSED on a value it cannot make sense of, rather
    // than passing it because no forbidden literal was found in it.
    expect(schemeOf('&#104;ttp://example.org/x')).toEqual({ ok: false, scheme: null });

    // A denylist would have to have anticipated this spelling. A membership test
    // does not: it never asks what is forbidden.
    // eslint-disable-next-line no-script-url -- fixture and expected normalisation, both rejected.
    expect(schemeOf('jAvAsCrIpT:alert(1)')).toEqual({ ok: false, scheme: 'javascript:' });
  });
});

describe('the diagnostic', () => {
  it('carries the raw offending value unrepaired', () => {
    const result = checkUrl('http://example.org/a', '/link');
    expect(result.errors[0].value).toBe('http://example.org/a');
    expect(result.errors[0].instancePath).toBe('/link');
    expect(result.errors[0].keyword).toBe('url');
  });

  it('names the scheme that was actually written', () => {
    expect(checkUrl('ftp://example.org/a', '/link').errors[0].message).toBe('The scheme "ftp:" is not permitted. Links must use https.');
  });

  it.each(['http://localhost/a.png', 'http://example.com/a.png'])('says what to do about %s', (value) => {
    expect(checkUrl(value, '/link').errors[0].message).toBe(
      'This address uses http. It has to use https, even while you are testing on your own machine.',
    );
  });

  it('carries no stack, no exception object, and no schema path', () => {
    for (const entry of CORPUS) {
      for (const error of checkUrl(entry.value, '/f').errors) {
        expect(Object.keys(error).sort()).toEqual(['instancePath', 'keyword', 'message', 'value']);
      }
    }
  });
});
