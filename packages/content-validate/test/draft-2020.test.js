// The two fixed arguments, and an honest account of which one is observable.
//
// The plan this file was written from asked for a behavioural dialect proof: a
// value valid under 2020-12 and invalid under the previous draft, and one the
// other way round. THAT TEST CANNOT BE WRITTEN AGAINST
// `@cfworker/json-schema@4.1.1`, and writing something that looked like it would
// have produced exactly the vacuous check this repository keeps finding — one
// that passes whether or not the thing it names is true.
//
// The measurement, so a reader can check it rather than take it: the library's
// `validate` branches on the draft in two places and both compare against `'4'`
// or `'7'`. A sweep of ten schema shapes over which 2019-09 and 2020-12 are
// SPECIFIED to differ — `prefixItems` alone, `prefixItems` with `items: false`,
// array-form `items`, `additionalItems`, `unevaluatedItems`, `contains` with
// `minContains` — produced zero divergences between the two strings. So no
// input distinguishes them, and a "dialect proof" built from one would pass with
// the argument omitted entirely.
//
// What this file asserts instead:
//
//  - the dialect STRUCTURALLY, by reading the source, with the caveat above as
//    the reason;
//  - 2020-12 tuple semantics BEHAVIOURALLY, which is a real property that a
//    library ignoring `prefixItems` would fail;
//  - short-circuiting BEHAVIOURALLY, which is observable and is the argument
//    that actually changes what a form shows;
//  - that the constructor is not reachable through this module.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Validator } from '@cfworker/json-schema';
import { describe, expect, it } from 'vitest';
import * as contentValidate from '../src/index.js';
import { validate } from '../src/index.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const INDEX_SOURCE = readFileSync(resolve(HERE, '../src/index.js'), 'utf8');

/**
 * The entry point with its commentary removed.
 *
 * The structural assertions below are claims about CODE, so they are made
 * against code. That distinction is not pedantry here: `src/index.js` documents
 * the library's wrong defaults by quoting its constructor signature verbatim,
 * so a scan of the whole file finds `new Validator(` twice and the second one is
 * the paragraph explaining why the defaults are not used. A check that fails
 * because the documentation is thorough is a check people delete.
 */
const INDEX_CODE = INDEX_SOURCE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');

describe('the dialect', () => {
  it('is fixed at 2020-12 where a call site cannot forget it', () => {
    // Structural, for the reason in the header. The constant is matched rather
    // than the constructor call, so reformatting the call does not break the
    // assertion while renaming the dialect still does.
    expect(INDEX_CODE).toMatch(/const DIALECT = '2020-12';/);
  });

  it('is constructed once, and from the named constants rather than literals', () => {
    // The complement of the assertion above. A changed constant is caught there;
    // this catches the other shape of the mistake — a SECOND construction site,
    // added later, passing its own arguments and quietly validating part of a
    // form under a different dialect or with short-circuiting back on.
    //
    // Asserting on the construction rather than scanning for draft strings is
    // deliberate: this file's own header discusses '2019-09' and '4' in prose,
    // so a scan for literals matches the documentation explaining why they are
    // not used, which is a check that fails for the wrong reason.
    expect([...INDEX_CODE.matchAll(/new Validator\(/g)]).toHaveLength(1);
    expect(INDEX_CODE).toMatch(/new Validator\(schemaForValidator, DIALECT, SHORT_CIRCUIT\)/);
  });

  it('applies 2020-12 tuple semantics — prefixItems constrains by position', () => {
    // Behavioural, and not vacuous: a validator that did not implement
    // `prefixItems` would ignore the keyword and accept this value. The
    // anti-vacuity half comes first — a checker that rejected everything would
    // pass the rejection assertion on its own.
    const schema = { type: 'array', prefixItems: [{ type: 'number' }] };

    expect(validate([1], schema, {}).valid).toBe(true);

    const bad = validate(['x'], schema, {});
    expect(bad.valid).toBe(false);
    expect(bad.errors.map((error) => error.instancePath)).toContain('/0');
  });
});

describe('short-circuiting', () => {
  it('is off, so every error in a value is reported rather than the first', () => {
    // The library's default is `true`, under which this reports one field error.
    // This is the argument whose omission a form would actually feel: an author
    // fixes one field, revalidates, and is shown the next one.
    const schema = {
      type: 'object',
      properties: { a: { type: 'string' }, b: { type: 'number' }, c: { type: 'boolean' } },
    };

    const result = validate({ a: 1, b: 'x', c: 'y' }, schema, {});

    expect(result.valid).toBe(false);
    // All three fields are named, not just the first.
    const paths = result.errors.map((error) => error.instancePath);
    expect(paths).toContain('/a');
    expect(paths).toContain('/b');
    expect(paths).toContain('/c');
  });
});

describe('the export surface', () => {
  it('does not re-export the underlying validator constructor', () => {
    // Identity rather than name: a re-export under a different name is the
    // version of this mistake that a name check would miss.
    expect(Object.values(contentValidate)).not.toContain(Validator);
  });

  it('exports exactly the public validation function', () => {
    expect(Object.keys(contentValidate).sort()).toEqual(['validate']);
  });
});

describe('degenerate input', () => {
  const schema = { type: 'object', properties: { a: { type: 'string' } } };

  it('returns a verdict for an absent value rather than throwing', () => {
    expect(() => validate(undefined, schema, {})).not.toThrow();
    expect(validate(undefined, schema, {})).toHaveProperty('valid');
  });

  it('returns a verdict for an unset optional field — the studio hottest path', () => {
    // `{a: undefined}` is what a form holds before the author types anything,
    // and it is the input that throws if it reaches the library unnormalised.
    expect(() => validate({ a: undefined }, schema, {})).not.toThrow();
    expect(validate({ a: undefined }, schema, {}).valid).toBe(true);
  });

  it('returns a verdict for values with no JSON counterpart', () => {
    for (const hostile of [() => {}, Symbol('s'), 10n, { a: () => {} }, { a: 1n }]) {
      expect(() => validate(hostile, schema, {})).not.toThrow();
    }
  });

  it('returns a verdict for a circular structure', () => {
    // `JSON.stringify` throws on this; the normaliser breaks the cycle.
    const cyclic = /** @type {Record<string, unknown>} */ ({ a: 'ok' });
    cyclic.self = cyclic;
    expect(() => validate(cyclic, schema, {})).not.toThrow();
  });

  it('validates against a FROZEN schema', () => {
    // Not an exotic case: this repository freezes its closed sets as a matter of
    // course, and a widget's form schema may arrive frozen or shared across
    // renders. The underlying library dereferences by MUTATING the schema — it
    // defines `__absolute_uri__` on each object it walks — so a frozen schema
    // made it throw `Cannot define property __absolute_uri__, object is not
    // extensible` before the entry point copied the schema first.
    const frozen = Object.freeze({
      type: 'object',
      properties: Object.freeze({ a: Object.freeze({ type: 'string' }) }),
    });

    expect(() => validate({ a: 'ok' }, frozen, {})).not.toThrow();
    expect(validate({ a: 'ok' }, frozen, {}).valid).toBe(true);
    expect(validate({ a: 1 }, frozen, {}).valid).toBe(false);
  });

  it('does not mutate the caller’s schema', () => {
    const schema = { type: 'object', properties: { a: { type: 'string' } } };
    validate({ a: 'ok' }, schema, {});
    expect(Object.keys(schema)).toEqual(['type', 'properties']);
    expect(Object.keys(schema.properties.a)).toEqual(['type']);
  });

  it('returns a verdict when no usable schema is supplied', () => {
    expect(() => validate('x', undefined, {})).not.toThrow();
    expect(validate('x', undefined, {}).valid).toBe(false);
  });

  it('carries the raw offending value out unrepaired', () => {
    const result = validate({ a: 42 }, schema, {});
    const error = result.errors.find((candidate) => candidate.instancePath === '/a');
    expect(error?.value).toBe(42);
  });

  it('carries no stack, no exception object, and no schema path', () => {
    const result = validate({ a: 42 }, schema, {});
    for (const error of result.errors) {
      expect(Object.keys(error).sort()).toEqual(['instancePath', 'keyword', 'message', 'value']);
    }
  });
});
