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

const at = (src) => ({ src });

describe('anti-vacuity', () => {
  it('accepts an attributed asset, so a checker that rejects everything fails here', () => {
    expect(checkAssetRef(at(ATTRIBUTED), '/hero', CONTEXT).valid).toBe(true);
    expect(checkAssetRef(at(ALSO_ATTRIBUTED), '/hero', CONTEXT).valid).toBe(true);
  });

  it('accepts an attributed asset carrying its details', () => {
    const value = { src: ATTRIBUTED, alt: 'A heron', poster: 'https://elsewhere.example/p.png' };
    expect(checkAssetRef(value, '/hero', CONTEXT).valid).toBe(true);
  });
});

describe('the attribution join', () => {
  it('rejects a well-formed URL with an empty attribution list', () => {
    const result = checkAssetRef(at(ATTRIBUTED), '/hero', { metadata: { assets: [] } });
    expect(result.valid).toBe(false);
    expect(result.errors[0].keyword).toBe('asset-ref');
    expect(result.errors[0].message).toContain('no attribution recorded');
  });

  it('rejects when the envelope carries no metadata at all', () => {
    expect(checkAssetRef(at(ATTRIBUTED), '/hero', {}).valid).toBe(false);
    expect(checkAssetRef(at(ATTRIBUTED), '/hero', undefined).valid).toBe(false);
  });

  it('rejects a near-miss differing only by a trailing slash', () => {
    // The match is exact on purpose. Two URLs differing by a trailing slash
    // describe two resources, and quietly treating them as one is how an
    // attribution ends up pointing at something other than what shipped.
    expect(checkAssetRef(at(`${ATTRIBUTED}/`), '/hero', CONTEXT).valid).toBe(false);
  });

  it('rejects a same-origin URL that no entry names', () => {
    // Guards against the check degenerating into a prefix or origin comparison.
    expect(checkAssetRef(at('https://cdn.example.org/img/c.png'), '/hero', CONTEXT).valid).toBe(
      false,
    );
  });

  it('does not match through the prototype chain', () => {
    // `assets` absent from the envelope's own properties must not resolve to
    // anything inherited.
    const hostile = { metadata: Object.create({ assets: [{ source: ATTRIBUTED }] }) };
    expect(checkAssetRef(at(ATTRIBUTED), '/hero', hostile).valid).toBe(false);
  });

  it('does not read src through the prototype chain', () => {
    // An inherited `src` is not the content's own, so there is nothing to join and nothing
    // to refuse here: the `required` keyword is what refuses an object with no src.
    expect(
      checkAssetRef(Object.create({ src: 'https://nope.example/a.png' }), '/hero', CONTEXT),
    ).toEqual({ valid: true, errors: [] });
  });
});

describe('what this check leaves to others', () => {
  it('says nothing about a src that is not a permitted URL: the url field check reports it', () => {
    // A `javascript:` value has no attribution entry either, so both checks could refuse it.
    // Reporting a missing attribution would send an author to fix the envelope when the
    // problem is the address; `src` is a `url` field and is reported there, once.
    // eslint-disable-next-line no-script-url -- fixture asserted to be left to the url check
    expect(checkAssetRef(at('javascript:alert(1)'), '/hero', CONTEXT)).toEqual({
      valid: true,
      errors: [],
    });
    expect(checkAssetRef(at('http://x.example/a'), '/hero', CONTEXT).valid).toBe(true);
    expect(checkAssetRef(at('&#104;ttp://cdn.example.org/img/a.png'), '/hero', CONTEXT).valid).toBe(
      true,
    );
    expect(checkAssetRef({}, '/hero', CONTEXT).valid).toBe(true);
  });

  it('does not join a poster or a caption file', () => {
    const value = {
      src: ATTRIBUTED,
      poster: 'https://unattributed.example/p.png',
      tracks: [{ src: 'https://unattributed.example/en.vtt', lang: 'en' }],
    };
    expect(checkAssetRef(value, '/hero', CONTEXT).valid).toBe(true);
  });
});

describe('a value that is not an object', () => {
  it.each([[ATTRIBUTED], [null], [42], [[ATTRIBUTED]]])('refuses %j at the field', (value) => {
    const result = checkAssetRef(value, '/hero', CONTEXT);
    expect(result.valid).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].instancePath).toBe('/hero');
    expect(result.errors[0].keyword).toBe('asset-ref');
    expect(result.errors[0].message).not.toContain('no attribution recorded');
  });
});

describe('the diagnostic', () => {
  it('names src, carries the raw offending address and no internals', () => {
    const result = checkAssetRef(at('https://unattributed.example/a.png'), '/hero', CONTEXT);
    expect(result.errors[0].value).toBe('https://unattributed.example/a.png');
    expect(result.errors[0].instancePath).toBe('/hero/src');
    expect(Object.keys(result.errors[0]).sort()).toEqual([
      'instancePath',
      'keyword',
      'message',
      'value',
    ]);
  });
});
