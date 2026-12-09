// The attribution join (FORM-025, ENVELOPE-030), and the ordering that keeps a
// bad scheme from being reported as a missing attribution.

import { describe, expect, it } from 'vitest';
import { checkAssetRef } from '../src/constraints/asset-ref.js';

const ATTRIBUTED = 'https://cdn.example.org/img/a.png';
const ALSO_ATTRIBUTED = 'https://cdn.example.org/img/b.png';

/** Two entries, per the plan's corpus shape. */
const CONTEXT = Object.freeze({
  metadata: {
    assets: [
      { source: ATTRIBUTED, license: 'CC-BY-4.0' },
      { source: ALSO_ATTRIBUTED, license: 'CC0-1.0' },
    ],
  },
});

describe('anti-vacuity', () => {
  it('accepts an attributed asset, so a checker that rejects everything fails here', () => {
    expect(checkAssetRef(ATTRIBUTED, '/hero', CONTEXT).valid).toBe(true);
    expect(checkAssetRef(ALSO_ATTRIBUTED, '/hero', CONTEXT).valid).toBe(true);
  });
});

describe('the attribution join', () => {
  it('rejects a well-formed URL with an empty attribution list', () => {
    const result = checkAssetRef(ATTRIBUTED, '/hero', { metadata: { assets: [] } });
    expect(result.valid).toBe(false);
    expect(result.errors[0].keyword).toBe('asset-ref');
    expect(result.errors[0].message).toContain('metadata.assets');
  });

  it('rejects when the envelope carries no metadata at all', () => {
    expect(checkAssetRef(ATTRIBUTED, '/hero', {}).valid).toBe(false);
    expect(checkAssetRef(ATTRIBUTED, '/hero', undefined).valid).toBe(false);
  });

  it('rejects a near-miss differing only by a trailing slash', () => {
    // The match is exact on purpose. Two URLs differing by a trailing slash
    // describe two resources, and quietly treating them as one is how an
    // attribution ends up pointing at something other than what shipped.
    expect(checkAssetRef(`${ATTRIBUTED}/`, '/hero', CONTEXT).valid).toBe(false);
  });

  it('rejects a same-origin URL that no entry names', () => {
    // Guards against the check degenerating into a prefix or origin comparison.
    expect(checkAssetRef('https://cdn.example.org/img/c.png', '/hero', CONTEXT).valid).toBe(false);
  });

  it('does not match through the prototype chain', () => {
    // `assets` absent from the envelope's own properties must not resolve to
    // anything inherited.
    const hostile = { metadata: Object.create({ assets: [{ source: ATTRIBUTED }] }) };
    expect(checkAssetRef(ATTRIBUTED, '/hero', hostile).valid).toBe(false);
  });
});

describe('the ordering', () => {
  it('reports a non-https value on the scheme check, before the attribution check', () => {
    // A `javascript:` value has no attribution entry either, so both checks
    // would refuse it. Reporting the scheme is the right diagnosis: the other
    // sends an author to fix the envelope when the problem is the field.
    // eslint-disable-next-line no-script-url -- fixture asserted to be rejected
    const result = checkAssetRef('javascript:alert(1)', '/hero', CONTEXT);
    expect(result.valid).toBe(false);
    expect(result.errors).toHaveLength(1);
    // eslint-disable-next-line no-script-url -- asserting the scheme is NAMED in a refusal
    expect(result.errors[0].message).toContain('javascript:');
    expect(result.errors[0].message).not.toContain('metadata.assets');
  });

  it('rejects a character-encoded scheme on the scheme check', () => {
    const result = checkAssetRef('&#104;ttp://cdn.example.org/img/a.png', '/hero', CONTEXT);
    expect(result.valid).toBe(false);
    expect(result.errors[0].keyword).toBe('asset-ref');
  });

  it('keeps this constraint name on a scheme failure', () => {
    // The author is looking at an asset-ref field; the message must be
    // attributable to that field type rather than to the url constraint it
    // shares an implementation with.
    expect(checkAssetRef('http://x.example/a', '/hero', CONTEXT).errors[0].keyword).toBe(
      'asset-ref',
    );
  });
});

describe('the diagnostic', () => {
  it('carries the raw offending value and no internals', () => {
    const result = checkAssetRef('https://unattributed.example/a.png', '/hero', CONTEXT);
    expect(result.errors[0].value).toBe('https://unattributed.example/a.png');
    expect(result.errors[0].instancePath).toBe('/hero');
    expect(Object.keys(result.errors[0]).sort()).toEqual([
      'instancePath',
      'keyword',
      'message',
      'value',
    ]);
  });
});
