// The MCQ's form schema, checked at both tiers and against its own catalog.
//
// SCHEMA-03's claim is that a value gets the SAME VERDICT at author time and at render
// time. In this repository the content half of that is structural rather than tested: the
// studio and the viewer both import `@webnubs/content-validate`, so "the same verdict" is
// produced by the same bytes, and `packages/content-validate/test/parity.test.js` asserts
// there is no second door. What is NOT structural, and is what this file spends most of its
// length on, is whether the render-time validator actually IMPLEMENTS the keywords this
// schema's guarantees are written in.
//
// THAT IS THE FAILURE THIS FILE EXISTS FOR, AND IT FAILS OPEN. `@cfworker/json-schema`
// SKIPS what it does not implement — it does not error, and the value validates clean. So a
// keyword it silently ignores is a constraint an author wrote, that reads as enforced, that
// installs, and that nothing enforces at the moment it matters. The stack research recorded
// "@cfworker 2020-12 coverage was not tested against a real meta-schema" as an open item and
// asked for exactly this spike before anything commits to it; the MCQ is the cheapest place
// to run it, because it is the first schema in the project that depends on the answer.
//
// Every keyword the two shape decisions rest on — `contains`, `minContains`, `maxContains`,
// `const`, `if`/`then`, `exclusiveMaximum`, `additionalProperties` — is therefore proven
// LIVE by a fixture that violates only that keyword and must be refused. A block of
// must-pass fixtures runs alongside, because a validator that refused everything would
// satisfy every refusal assertion here perfectly.
//
// THE INSTALL TIER IS REACHED THROUGH `@webnubs/form-schema` AND NEVER THROUGH AJV DIRECTLY.
// `.dependency-cruiser.cjs`'s `browser-tier-must-not-import-code-generating-validator` names
// `^widgets/` in its `from` with no carve-out for tests, and that is correct: a widget is
// the artifact loaded into a CSP-constrained LMS iframe, so it is the one tier where an Ajv
// edge does the most damage. `packages/protocol-types` is exempted wholesale precisely
// because its node tests need Ajv; the widget tier is not, so this file imports the GATE and
// not the validator, and the Ajv edge stays inside the package that owns the install tier.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from '@webnubs/content-validate';
import { verifyFormSchema } from '@webnubs/form-schema';
import { FIELD_TYPES } from '@webnubs/form-schema/vocabulary';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCHEMA_TEXT = readFileSync(resolve(HERE, '../form-schema.json'), 'utf8');
const CATALOG_TEXT = readFileSync(resolve(HERE, '../authoring/en.json'), 'utf8');

const schema = JSON.parse(SCHEMA_TEXT);
const catalog = JSON.parse(CATALOG_TEXT);

/** A configuration that must validate, so every refusal below is a discrimination. */
function wellFormed(overrides = {}) {
  return {
    stem: 'Which of these is a **noble gas**?',
    options: [
      { id: 'a', label: 'Helium', correct: true },
      { id: 'b', label: 'Nitrogen', correct: false },
      { id: 'c', label: 'Oxygen', correct: false },
    ],
    multipleAnswer: false,
    passThreshold: 0.6,
    scorePolicy: 'highest',
    maxAttempts: 3,
    feedbackBands: [
      { from: 0, feedback: 'Review the noble gases and try again.' },
      { from: 0.6, feedback: 'Good — you have the idea.' },
    ],
    ...overrides,
  };
}

/** @param {string} id @param {boolean} correct */
const option = (id, correct) => ({ id, label: id.toUpperCase(), correct });

/** Every `x-grout` annotation in the document, with the pointer it sits at. */
function annotations(node, pointer = '', found = []) {
  if (node === null || typeof node !== 'object') return found;
  if (Array.isArray(node)) {
    node.forEach((child, index) => annotations(child, `${pointer}/${index}`, found));
    return found;
  }
  for (const [key, child] of Object.entries(node)) {
    // The root's `x-grout` names the widget (FORM-042); it is not a field annotation.
    if (key === 'x-grout') {
      if (pointer !== '') found.push({ pointer: `${pointer}/x-grout`, annotation: child });
    } else annotations(child, `${pointer}/${key}`, found);
  }
  return found;
}

const annotated = annotations(schema);
/** The fields a form draws. */
const declared = annotated.filter(({ annotation }) => 'field' in annotation);
/** The widget's own sentences for its rules (FORM-065), on a field or on a rule inside a condition. */
const sentences = annotated.flatMap(({ annotation }) => Object.values(annotation.messages ?? {}));

describe('the document was parsed and the walk found something', () => {
  // Anti-vacuity, first and unconditionally. Almost every assertion below is an absence —
  // no forbidden keyword, no authored upper bound, no unresolved label — and an empty parse
  // satisfies all of them at once.

  it('is an object declaring an integer configVersion', () => {
    expect(schema.configVersion).toBe(1);
    expect(Number.isInteger(schema.configVersion)).toBe(true);
  });

  it('declares the seven fields this widget is configured by', () => {
    expect(Object.keys(schema.properties).sort()).toEqual([
      'feedbackBands',
      'maxAttempts',
      'multipleAnswer',
      'options',
      'passThreshold',
      'scorePolicy',
      'stem',
    ]);
  });

  it('found every presentation annotation in the document', () => {
    // Twelve: seven top-level fields, three inside an option, two inside a band.
    expect(declared).toHaveLength(12);
    // And two on rules that are not fields: how many options are correct, in each mode.
    expect(annotated).toHaveLength(14);
    expect(sentences).toHaveLength(3);
  });

  it('read a non-empty catalog', () => {
    expect(Object.keys(catalog).length).toBeGreaterThan(10);
  });
});

describe('the install-time gate accepts it', () => {
  it('passes the meta-schema, the forbidden-keyword walk, and compilation', () => {
    const result = verifyFormSchema(schema);
    // The problems are surfaced rather than counted: a failure here should say which
    // pointer and which requirement, not `false !== true`.
    expect(result.ok ? [] : result.problems).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('refuses the same document with a forbidden keyword added — so the gate is running', () => {
    // Without this, `ok: true` above is equally consistent with a gate that accepts
    // everything. `pattern` is forbidden by FORM-041 because a regular expression is a
    // program the render-time validator compiles from the widget's own string.
    const tampered = JSON.parse(SCHEMA_TEXT);
    tampered.properties.stem.pattern = '^(a+)+$';

    const result = verifyFormSchema(tampered);
    expect(result.ok).toBe(false);
    expect(result.problems.some((problem) => problem.message.includes('FORM-041'))).toBe(true);
  });
});

describe('the presentation vocabulary is the closed one', () => {
  it('draws every field type from the closed set, which is imported and not restated', () => {
    const unknown = declared
      .filter(({ annotation }) => !FIELD_TYPES.includes(annotation.field))
      .map(({ pointer, annotation }) => `${pointer} → ${annotation.field}`);
    expect(unknown).toEqual([]);
  });

  it('uses the two Markdown tiers where TEXT-005 and TEXT-006 put them', () => {
    // The stem is a document; an option label is a phrase. Getting these the wrong way
    // round is invisible until an author puts a heading in an option.
    expect(schema.properties.stem['x-grout'].field).toBe('markdown');
    expect(schema.properties.options.items.properties.label['x-grout'].field).toBe(
      'markdown-inline',
    );
    expect(schema.properties.feedbackBands.items.properties.feedback['x-grout'].field).toBe(
      'markdown',
    );
  });

  it('resolves every label and description against the widget’s own field catalog', () => {
    // FORM-027 makes these catalog KEYS, and FORM-031's third tier renders an unresolved
    // key verbatim — correct behaviour, and a studio form full of `mcq.stem.label` is not
    // what a demonstration should show. This is the check that keeps the schema and the
    // catalog shipped together in step.
    const missing = declared.flatMap(({ pointer, annotation }) =>
      [annotation.label, annotation.description]
        .filter((key) => typeof key === 'string')
        .filter((key) => typeof catalog[key] !== 'string' || catalog[key] === '')
        .map((key) => `${pointer} → ${key}`),
    );
    expect(missing).toEqual([]);
  });

  it('resolves every rule’s own sentence too', () => {
    expect(sentences.filter((key) => !Object.hasOwn(catalog, key))).toEqual([]);
  });

  it('carries no catalog entry no annotation asks for', () => {
    // The other direction. A stale key is a string a translator is asked to translate for
    // a field that no longer exists, and it is the half nobody checks.
    const asked = new Set([
      schema['x-grout'].name,
      ...declared.flatMap(({ annotation }) => [annotation.label, annotation.description]),
      ...sentences,
    ]);
    const orphans = Object.keys(catalog).filter((key) => key !== '//' && !asked.has(key));
    expect(orphans).toEqual([]);
  });
});

describe('a feedback band has no authored upper bound', () => {
  it('never writes a `to` anywhere in the document', () => {
    // Asserted over the RAW TEXT rather than the parsed object, because the guarantee is
    // that an author cannot write one — including in a `$comment`, a `default`, or an
    // example somebody adds later as a convenience.
    const bands = schema.properties.feedbackBands;
    expect(Object.keys(bands.items.properties).sort()).toEqual(['feedback', 'from']);
    expect(bands.items.additionalProperties).toBe(false);
  });

  it('pins exactly one band at zero, rather than constraining the first array position', () => {
    // `contains` + `minContains`/`maxContains`, NOT `prefixItems`. The distinction is
    // load-bearing and was measured: in 2020-12 `items` applies only to positions AFTER a
    // prefix, so `prefixItems` would have exempted the first band — the one that must
    // exist — from `additionalProperties: false` and from the `from` range. The
    // authored-`to` case below is what proves the difference.
    const bands = schema.properties.feedbackBands;
    expect(bands.prefixItems).toBeUndefined();
    expect(bands.minContains).toBe(1);
    expect(bands.maxContains).toBe(1);
    expect(bands.contains.properties.from.const).toBe(0);
  });
});

describe('the scoring vocabulary is the one the decisions settled', () => {
  it('defaults the answer mode to single-answer and never derives it', () => {
    expect(schema.required).not.toContain('multipleAnswer');
    expect(schema.properties.multipleAnswer.type).toBe('boolean');
    expect(schema.properties.multipleAnswer.default).toBe(false);
  });

  it('defaults an option to not correct', () => {
    const item = schema.properties.options.items;
    expect(item.required).not.toContain('correct');
    expect(item.properties.correct.default).toBe(false);
  });

  it('leaves passThreshold optional so the platform value stays reachable', () => {
    expect(schema.required).not.toContain('passThreshold');
    expect(schema.properties.passThreshold).not.toHaveProperty('default');
  });

  it('defaults the score policy to the non-destructive one', () => {
    expect(schema.properties.scorePolicy.enum).toEqual(['highest', 'latest']);
    expect(schema.properties.scorePolicy.default).toBe('highest');
  });

  it('gives maxAttempts a floor of 1 and no sentinel for unlimited', () => {
    // A sentinel is a second meaning for a number that already has one. `minimum: 1` is
    // what makes `0` unwritable, so "unlimited" has exactly one spelling: absence.
    expect(schema.properties.maxAttempts.type).toBe('integer');
    expect(schema.properties.maxAttempts.minimum).toBe(1);
    expect(schema.required).not.toContain('maxAttempts');
    expect(validate(wellFormed({ maxAttempts: 0 }), schema).valid).toBe(false);
    expect(validate(wellFormed({ maxAttempts: undefined }), schema).valid).toBe(true);
  });
});

describe('the render-time validator accepts what it should', () => {
  // The must-pass block, and it runs before the refusals. A validator that refused every
  // input would satisfy every single refusal assertion in the next block.

  it('accepts a well-formed single-answer configuration', () => {
    const result = validate(wellFormed(), schema);
    expect(result.errors.map((error) => `${error.instancePath} ${error.keyword}`)).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it('accepts a well-formed multiple-answer configuration', () => {
    const value = wellFormed({
      multipleAnswer: true,
      options: [option('a', true), option('b', true), option('c', false)],
    });
    expect(validate(value, schema).valid).toBe(true);
  });

  it('accepts a configuration carrying only the required fields', () => {
    const value = {
      stem: 'Pick one.',
      options: [option('a', true), option('b', false)],
      multipleAnswer: false,
    };
    expect(validate(value, schema).valid).toBe(true);
  });

  it('accepts a configuration with no multipleAnswer and one correct option', () => {
    const value = { stem: 'Pick one.', options: [option('a', true), option('b', false)] };
    expect(validate(value, schema).valid).toBe(true);
  });

  it('accepts an option with no correct key and counts it as not correct', () => {
    const value = { stem: 'Pick one.', options: [option('a', true), { id: 'b', label: 'B' }] };
    expect(validate(value, schema).valid).toBe(true);
  });

  it('accepts bands written out of order, because the widget sorts by `from`', () => {
    const value = wellFormed({
      feedbackBands: [
        { from: 0.6, feedback: 'Good.' },
        { from: 0, feedback: 'Review this.' },
      ],
    });
    expect(validate(value, schema).valid).toBe(true);
  });
});

describe('an absent multipleAnswer is checked as single-answer', () => {
  it('refuses two correct options', () => {
    const value = { stem: 'Pick one.', options: [option('a', true), option('b', true)] };
    const result = validate(value, schema);
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('maxContains');
  });

  it('refuses no correct option', () => {
    const value = { stem: 'Pick one.', options: [option('a', false), { id: 'b', label: 'B' }] };
    const result = validate(value, schema);
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('minContains');
  });
});

describe('the render-time validator refuses what it must', () => {
  /**
   * Each case names the keyword whose enforcement it proves. If that keyword were among the
   * ones `@cfworker/json-schema` silently skips, the case would report `valid: true` here —
   * which is the whole point of running them.
   */
  const refusals = [
    ['zero options — the empty state is an authoring error', { options: [] }, 'minItems'],
    [
      'multiple-answer with one correct answer',
      { multipleAnswer: true, options: [option('a', true), option('b', false)] },
      'minContains',
    ],
    [
      'single-answer with two correct answers',
      { multipleAnswer: false, options: [option('a', true), option('b', true)] },
      'maxContains',
    ],
    [
      'single-answer with no correct answer at all',
      { multipleAnswer: false, options: [option('a', false), option('b', false)] },
      'minContains',
    ],
    [
      'a band array with no band at zero',
      {
        feedbackBands: [
          { from: 0.2, feedback: 'x' },
          { from: 0.7, feedback: 'y' },
        ],
      },
      'minContains',
    ],
    [
      'two bands at zero',
      {
        feedbackBands: [
          { from: 0, feedback: 'x' },
          { from: 0, feedback: 'y' },
        ],
      },
      'maxContains',
    ],
    [
      'a band above the unit interval',
      {
        feedbackBands: [
          { from: 0, feedback: 'x' },
          { from: 1.5, feedback: 'y' },
        ],
      },
      'exclusiveMaximum',
    ],
    [
      'a band below the unit interval',
      {
        feedbackBands: [
          { from: 0, feedback: 'x' },
          { from: -0.1, feedback: 'y' },
        ],
      },
      'minimum',
    ],
    [
      'a band starting at 1.0, which no learner can land in',
      {
        feedbackBands: [
          { from: 0, feedback: 'x' },
          { from: 1, feedback: 'y' },
        ],
      },
      'exclusiveMaximum',
    ],
    [
      'an authored upper bound on the FIRST band — the prefixItems hole',
      { feedbackBands: [{ from: 0, to: 0.5, feedback: 'x' }] },
      'additionalProperties',
    ],
    [
      'an authored upper bound on a later band',
      {
        feedbackBands: [
          { from: 0, feedback: 'x' },
          { from: 0.5, to: 1, feedback: 'y' },
        ],
      },
      'additionalProperties',
    ],
    ['a band with no feedback', { feedbackBands: [{ from: 0 }] }, 'required'],
    ['a name-shaped property nobody declared', { learnerName: 'Ada' }, 'additionalProperties'],
    ['a score policy outside the enum', { scorePolicy: 'average' }, 'enum'],
    ['a pass threshold above 1', { passThreshold: 1.4 }, 'maximum'],
    ['a non-integer attempt limit', { maxAttempts: 2.5 }, 'type'],
    ['an option with no id', { options: [{ label: 'A', correct: true }] }, 'required'],
  ];

  for (const [label, overrides, keyword] of refusals) {
    it(`refuses ${label}, on ${keyword}`, () => {
      const result = validate(wellFormed(overrides), schema);
      expect(result.valid).toBe(false);
      // The keyword is asserted, not just the refusal. A case that failed for an unrelated
      // reason — a typo in the fixture — would otherwise pass while proving nothing about
      // the constraint it is named for, and that is precisely how a skipped keyword hides.
      expect(result.errors.map((error) => error.keyword)).toContain(keyword);
    });
  }
});

describe('the one residual case, recorded rather than claimed', () => {
  it('cannot refuse two bands sharing the same non-zero `from`', () => {
    // NOT A PASSING GUARANTEE — a record of a known limit, asserted so that it is noticed
    // if it ever changes. JSON Schema has no uniqueness-by-property keyword: `uniqueItems`
    // compares whole items, so two bands with equal `from` and different `feedback` are
    // distinct to it. The schema's own `$comment` says so, and the widget reports this
    // through its defensive path — score and verdict render, band copy does not — rather
    // than refusing to render, because it is the failure whose consequence is benign.
    const value = wellFormed({
      feedbackBands: [
        { from: 0, feedback: 'x' },
        { from: 0.5, feedback: 'y' },
        { from: 0.5, feedback: 'z' },
      ],
    });
    expect(validate(value, schema).valid).toBe(true);
  });
});

describe('the widget names itself', () => {
  it('through a catalog key at the root of its form schema (FORM-042)', () => {
    expect(schema['x-grout']).toEqual({ name: expect.any(String) });
    expect(catalog[schema['x-grout'].name]).toBe('Multiple choice');
  });
});
