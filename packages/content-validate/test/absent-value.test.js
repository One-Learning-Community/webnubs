// What the two entry points say about a value that is not there, and whether
// they say the same thing.
//
// There are two ways into this module and only one of them walks a document.
// `validate(config, schema)` descends: `descend` skips a property whose value is
// absent, so a constraint never runs against an absence and the question never
// arises. `validate(value, subschema)` — the PER-FIELD form, which is the one
// `@webnubs/studio-editor`'s `validateField` documents and the one an embedder
// wires directly — has no walk in front of it, so the absence arrives at the
// dispatch.
//
// The bug this file was written for: an author leaves an OPTIONAL `url` field
// empty, the keyword layer accepts it because the widget declared
// `type: ["string", "null"]`, and the constraint layer says "This must be an
// absolute URL using the https scheme." A red field an author cannot clear by
// leaving it empty is not what optional means.
//
// The assertions are in four groups and the order is the argument:
//
//  1. THE REPRODUCTION — an absence is reported valid. Written first, observed
//     failing, and the observed message recorded in the plan's SUMMARY.
//  2. THE EQUALITY — the per-field verdict for an absence and the document-walk
//     verdict for the same subschema with the property absent are the SAME
//     verdict. That equality is the property, and asserting it directly is
//     stronger than asserting each side separately; a group 4 case proves the
//     comparison can tell two verdicts apart, so it is not satisfied by both
//     sides being empty for unrelated reasons.
//  3. THE HOLE GUARDS — a fix that skipped the dispatch unconditionally would
//     pass group 1 and silently turn the whole constraint layer off. Every
//     constraint name is exercised with a present, invalid value, and a required
//     field with no value is still refused.
//  4. ANTI-VACUITY for the equality comparison itself.

import { describe, expect, it } from 'vitest';
import { CONSTRAINT_NAMES } from '../src/constraints/index.js';
import { validate } from '../src/index.js';

/**
 * An OPTIONAL field of one type: `null` is in the declared type, which is how a
 * widget says "this may be left empty" (FORM-013).
 *
 * @param {string} field One of the twelve `x-grout.field` names.
 * @returns {object}
 */
function optional(field) {
  return Object.freeze({
    type: ['string', 'null'],
    'x-grout': Object.freeze({ field, label: 'field.link' }),
  });
}

/**
 * The same subschema wrapped as the single OPTIONAL property of a document, so
 * the document walk reaches it by the route `descend` takes.
 *
 * @param {object} subschema
 * @returns {object}
 */
function documentAround(subschema) {
  return Object.freeze({
    type: 'object',
    properties: Object.freeze({ link: subschema }),
  });
}

/** A format name outside `IMPLEMENTED_FORMATS`, so the render tier reports it. */
const UNIMPLEMENTED_FORMAT = Object.freeze({
  type: ['string', 'null'],
  format: 'idn-email',
});

/** An envelope with no attribution records at all. */
const NO_METADATA = Object.freeze({ metadata: Object.freeze({ assets: Object.freeze([]) }) });

describe('the reproduction: an absent value at the per-field entry point (WR-02)', () => {
  it('reports an unfilled optional url field valid', () => {
    expect(validate(undefined, optional('url'))).toEqual({ valid: true, errors: [] });
  });

  it('reports an unfilled optional asset-ref field valid', () => {
    expect(validate(undefined, optional('asset-ref'), NO_METADATA)).toEqual({
      valid: true,
      errors: [],
    });
  });

  it('reports an unfilled optional field declaring an unimplemented format valid', () => {
    // `checkFormat` is a statement about the SCHEMA, but it is reported at an
    // instance path and against an instance value, and the document walk never
    // makes it about an absent property. The review names it as taking the same
    // branch as the two constraint checkers, and it does.
    expect(validate(undefined, UNIMPLEMENTED_FORMAT)).toEqual({ valid: true, errors: [] });
  });

  it('carries no constraint keyword at all for an absence', () => {
    // Named separately from the three above because it is the evidence for the
    // PREDICATE rather than for the verdict: whatever reaches the dispatch, no
    // keyword this layer owns may be produced by an absence.
    const keywords = validate(undefined, optional('url')).errors.map((error) => error.keyword);
    expect(keywords).toEqual([]);
  });
});

describe('the two layers agree about what an absence means', () => {
  it.each(['url', 'asset-ref', 'markdown', 'markdown-inline'])(
    'gives the same verdict for %s absent per-field as for the property absent in a document',
    (field) => {
      const subschema = optional(field);
      const perField = validate(undefined, subschema, NO_METADATA);
      const documentWalk = validate({}, documentAround(subschema), NO_METADATA);

      expect(perField).toEqual(documentWalk);
      expect(perField.valid).toBe(true);
    },
  );

  it('gives the same verdict for an unimplemented format too', () => {
    expect(validate(undefined, UNIMPLEMENTED_FORMAT)).toEqual(
      validate({}, documentAround(UNIMPLEMENTED_FORMAT)),
    );
  });
});

describe('the skip did not open a hole', () => {
  it('still refuses a required field with no value, and by the KEYWORD layer', () => {
    const verdict = validate(
      {},
      {
        type: 'object',
        properties: { link: optional('url') },
        required: ['link'],
      },
      NO_METADATA,
    );

    expect(verdict.valid).toBe(false);
    // `required` is a keyword and the keyword layer reports it. A constraint
    // name here would mean the shape layer had answered a question about
    // existence, which is the confusion this whole file is about.
    const keywords = verdict.errors.map((error) => error.keyword);
    expect(keywords).toContain('required');
    for (const name of CONSTRAINT_NAMES) expect(keywords).not.toContain(name);
  });

  it.each([
    { field: 'url', value: 'http://example.org/a' },
    { field: 'asset-ref', value: 'https://example.org/a.png' },
    { field: 'markdown', value: '[x](http://example.org/a)' },
    { field: 'markdown-inline', value: '[x](http://example.org/a)' },
  ])('still reports a present but invalid $field value', ({ field, value }) => {
    const verdict = validate(value, optional(field), NO_METADATA);

    expect(verdict.valid).toBe(false);
    expect(verdict.errors.map((error) => error.keyword)).toContain(field);
  });

  it('covers every constraint name, so a name added without a case fails here', () => {
    expect([...CONSTRAINT_NAMES].sort()).toEqual(
      ['asset-ref', 'markdown', 'markdown-inline', 'url'].sort(),
    );
  });

  it('still reports an unimplemented format when a value IS present', () => {
    const verdict = validate('someone@example.org', UNIMPLEMENTED_FORMAT);

    expect(verdict.valid).toBe(false);
    expect(verdict.errors.map((error) => error.keyword)).toContain('format');
  });

  it.each([
    { field: 'url', value: 'https://example.org/a' },
    { field: 'markdown', value: '[x](https://example.org/a)' },
    { field: 'markdown-inline', value: '[x](https://example.org/a)' },
  ])('still reports a present and valid $field value valid', ({ field, value }) => {
    expect(validate(value, optional(field), NO_METADATA)).toEqual({ valid: true, errors: [] });
  });
});

describe('anti-vacuity for the equality assertion', () => {
  it('tells two verdicts apart when they genuinely differ', () => {
    // If `toEqual` could not distinguish these, the agreement assertions above
    // would pass whatever the two layers did.
    const perField = validate('http://example.org/a', optional('url'));
    const valid = validate('https://example.org/a', optional('url'));

    expect(perField).not.toEqual(valid);
  });

  it('reaches the constraint layer at all through the document walk', () => {
    // The document-walk side of the equality must be capable of producing a
    // constraint error, or "both verdicts are empty" would prove nothing.
    const verdict = validate({ link: 'http://example.org/a' }, documentAround(optional('url')));

    expect(verdict.valid).toBe(false);
    expect(verdict.errors.map((error) => error.instancePath)).toContain('/link');
  });
});
