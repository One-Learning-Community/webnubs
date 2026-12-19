// The positive direction: a well-formed form schema gets through.
//
// A gate is two claims, and this file makes the one that is easy to forget. A
// gate that refuses everything passes every negative test in
// `forbidden-keywords.test.js` and is useless — so the baseline has to verify
// clean, and the baseline has to be worth verifying. The anti-vacuity assertion
// comes first and is not optional: prove the fixture exercises the whole closed
// set before believing what the gate did not refuse.

import { describe, expect, it } from 'vitest';
import { createInstallVerifier, verifyFormSchema } from '../src/verify.js';
import { FIELD_TYPES, IMPLEMENTED_FORMATS } from '../src/vocabulary.js';
import { baseline } from './fixtures/schemas.js';

/** @returns {string[]} every `x-grout.field` value in the document, in walk order. */
function fieldNames(node, found = []) {
  if (node === null || typeof node !== 'object') return found;
  if (Array.isArray(node)) {
    for (const child of node) fieldNames(child, found);
    return found;
  }
  for (const [key, child] of Object.entries(node)) {
    if (key === 'x-grout' && child && typeof child.field === 'string') found.push(child.field);
    fieldNames(child, found);
  }
  return found;
}

describe('the baseline is worth verifying', () => {
  it('exercises all thirteen field-type names', () => {
    // First, and not optional. Every assertion below it is a statement about
    // what the gate does to a document covering the closed set; a fixture that
    // quietly shrank would make each of them a statement about something else.
    // `toEqual` on a sorted list rather than a count: a count says something
    // broke, a list says which name went missing.
    expect([...new Set(fieldNames(baseline()))].sort()).toEqual([...FIELD_TYPES].sort());
  });

  it('contains a boolean subschema, which is the commonest subschema anybody writes', () => {
    // Load-bearing. The meta-schema's first draft refused `additionalProperties:
    // false`, because `{"required": [...]}` is vacuously satisfied by a
    // non-object rather than vacuously failed. Without this the regression is
    // invisible: every negative test still passes.
    expect(baseline().additionalProperties).toBe(false);
  });

  it('uses a standard `format` for its standard meaning', () => {
    // FORM-018 is scoped to constraints the specification defines. A schema that
    // never used a permitted `format` would let an over-broad reading of the
    // rule — ban `format` outright — pass every test in the suite.
    expect(IMPLEMENTED_FORMATS).toContain(baseline().properties.homepage.format);
  });
});

describe('a well-formed form schema verifies clean', () => {
  it('returns a bare ok verdict', () => {
    // `toEqual({ok: true})` rather than checking `.ok`: the verdict carries no
    // problems array on success, and a stray empty one would mean a caller
    // testing `problems.length` and a caller testing `ok` disagree.
    expect(verifyFormSchema(baseline())).toEqual({ ok: true });
  });

  it('is accepted by the compiled meta-schema on its own', () => {
    const validate = createInstallVerifier();
    expect(validate(baseline())).toBe(true);
    expect(validate.errors).toBeNull();
  });

  it('verifies the same document twice, so the gate carries no state between calls', () => {
    // Compiling a document registers its `$id` and every `$anchor` in it. A
    // shared Ajv instance would refuse the second call for a reason that has
    // nothing to do with the document.
    expect(verifyFormSchema(baseline())).toEqual({ ok: true });
    expect(verifyFormSchema(baseline())).toEqual({ ok: true });
  });
});

describe('the verdict refuses what is not a document at all', () => {
  for (const [label, value] of [
    ['null', null],
    ['a string', '{"configVersion":1}'],
    ['an array', []],
  ]) {
    it(`refuses ${label} rather than throwing`, () => {
      const verdict = verifyFormSchema(value);
      expect(verdict.ok).toBe(false);
      expect(verdict.problems[0].message).toContain('must be a JSON object');
    });
  }
});
