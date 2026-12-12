// The rating scale's form schema, checked against the install gate, against its own author
// catalog, and — for the constraints authored content actually has to satisfy — against the
// render-time validator that will enforce them.
//
// THIS SCHEMA IS THE FIRST IN THIS REPOSITORY FOR CONTENT THAT HAS NO RIGHT ANSWER, and the
// shape decision carrying the weight is an ABSENCE: there is no answer key anywhere in the
// document. An absence cannot be asserted by looking at what is there, so it is asserted
// directly, in both the schema and the catalog.
//
// THE ANTI-VACUITY BLOCK IS THE LOAD-BEARING HALF AND IT IS NOT OPTIONAL. `ok: true` from a
// gate is equally consistent with a gate that is running and a gate that accepts everything,
// and the second is indistinguishable from the first until a widget nobody reviewed installs
// cleanly. So every refusal below is manufactured: a copy of THIS document with exactly one
// defect introduced, asserted to be refused, and asserted to be refused FOR THE NAMED REASON
// rather than merely to produce a non-zero error count. A case that failed for an unrelated
// reason — a typo in the fixture — would otherwise pass while proving nothing about the rule
// it is named for.
//
// THE INSTALL TIER IS REACHED THROUGH `@webnubs/form-schema` AND NEVER THROUGH AJV DIRECTLY.
// `.dependency-cruiser.cjs`'s `browser-tier-must-not-import-code-generating-validator` names
// `^widgets/` in its `from` with no carve-out for tests, and that is correct: a widget is the
// artifact loaded into a CSP-constrained LMS iframe, so it is the tier where an Ajv edge does
// the most damage. This file imports the GATE and not the validator, and the Ajv edge stays
// inside the package that owns the install tier. `gate:boundary-depcruise` enforces it; the
// plan also greps this file's text for a direct `ajv` import, which is a second lock on the
// same door and costs nothing.
//
// ── WHAT THE META-SCHEMA DOES NOT CATCH, WHICH IS WHY SEVERAL CASES BELOW EXIST ──
//
// Measured against `verifyFormSchema` while this file was written, by manufacturing each defect
// and reading the verdict rather than by reading the meta-schema:
//
//   `x-grout.field` MISSING          → REFUSED. The meta-schema requires it.
//   `x-grout.field` UNKNOWN          → REFUSED, at `/…/x-grout/field`, against the closed set.
//   `x-grout.order` MISSING          → ACCEPTED. Nothing enforces it.
//   `x-grout.label` A LITERAL        → ACCEPTED. Nothing distinguishes a catalog key from a
//                                      display string, so a schema whose labels are English
//                                      prose installs cleanly and cannot be translated.
//   `additionalProperties` REMOVED   → ACCEPTED. An open object branch is a legal form schema.
//
// THE THREE ACCEPTED ONES ARE THE REASON THIS FILE ASSERTS THEM AS PROPERTIES OF THE DOCUMENT.
// A test that only drove the gate would be silent about every one of them, and each is a defect
// that ships: an unordered form, an untranslatable form, and a name-shaped property travelling
// from authored content into telemetry. Where a rule is enforced by the gate, the
// refusal is manufactured; where it is not, the document is asserted directly and the comment
// says which of the two it is. Claiming a gate refusal that does not happen would be worse than
// having no case at all.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from '@webnubs/content-validate';
import { verifyFormSchema } from '@webnubs/form-schema';
import { FIELD_TYPES, IMPLEMENTED_FORMATS } from '@webnubs/form-schema/vocabulary';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCHEMA_TEXT = readFileSync(resolve(HERE, '../form-schema.json'), 'utf8');
const AUTHOR_CATALOG_TEXT = readFileSync(resolve(HERE, '../authoring/en.json'), 'utf8');
const LEARNER_CATALOG_TEXT = readFileSync(resolve(HERE, '../src/messages/en.json'), 'utf8');

const schema = JSON.parse(SCHEMA_TEXT);
const authorCatalog = JSON.parse(AUTHOR_CATALOG_TEXT);
const learnerCatalog = JSON.parse(LEARNER_CATALOG_TEXT);

/** A fresh, mutable copy of the published document, for manufacturing one defect in. */
const copy = () => JSON.parse(SCHEMA_TEXT);

/**
 * The envelope `metadata` the render-time validator joins against (FORM-025).
 *
 * EMPTY, AND THE EMPTINESS IS THE WIDGET. The Flashcard's envelope carries an `assets` entry
 * because a card can reference an image; this schema has no `asset-ref` field anywhere, so
 * there is nothing for an envelope to attribute. It is passed rather than omitted so the
 * validator is exercised on the same call shape a host uses.
 */
const ENVELOPE = Object.freeze({ metadata: { title: 'A survey' } });

/** @param {object} [overrides] */
const question = (overrides = {}) => ({
  itemId: 'course-satisfaction',
  prompt: 'Thinking about the whole course, how strongly do you agree?\n\n- It was useful.',
  points: [
    { id: 'agree-strong', label: 'Strongly agree' },
    { id: 'agree', label: 'Agree' },
    { id: 'neither', label: 'Neither agree nor disagree' },
    { id: 'disagree', label: 'Disagree' },
  ],
  ...overrides,
});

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
    }
    else annotations(child, `${pointer}/${key}`, found);
  }
  return found;
}

/**
 * The document with every human-prose annotation removed.
 *
 * THE JSON EQUIVALENT OF `./strip-comments.js`, and needed for the same reason. `$comment`,
 * `description` and `title` are where this schema states its own rules — including, at length,
 * why it carries no answer key — so a scan for a forbidden word over the raw text matches the
 * argument and reports the document as violating the rule it documents. Measured while this
 * file was written: the whole document is 6,211 characters and its declarations are 864 of
 * them, so 86% of what a raw scan reads is prose.
 *
 * @param {unknown} node
 * @returns {unknown}
 */
function withoutAnnotations(node) {
  if (node === null || typeof node !== 'object') return node;
  if (Array.isArray(node)) return node.map(withoutAnnotations);
  const out = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === '$comment' || key === 'description' || key === 'title') continue;
    out[key] = withoutAnnotations(value);
  }
  return out;
}

/**
 * Every property name this schema declares, anywhere in it.
 *
 * A SET RATHER THAN A SEARCH. "No property called `correct`" is one claim; "these are all the
 * properties there are" is the stronger one, and it fails in both directions — a field that
 * disappeared fails here as loudly as a field that appeared.
 *
 * @param {unknown} node
 * @param {Set<string>} [found]
 * @returns {string[]}
 */
function declaredPropertyNames(node, found = new Set()) {
  if (node === null || typeof node !== 'object') return [...found];
  if (Array.isArray(node)) {
    for (const child of node) declaredPropertyNames(child, found);
    return [...found];
  }
  for (const [key, value] of Object.entries(node)) {
    if (key === 'properties' && value !== null && typeof value === 'object') {
      for (const name of Object.keys(value)) found.add(name);
    }
    declaredPropertyNames(value, found);
  }
  return [...found];
}

const declared = annotations(schema);

describe('form schema — the published rating document', () => {
  it('was parsed, and the annotation walk found every field', () => {
    // Anti-vacuity, first and unconditionally. Several assertions below are absences — no
    // answer key, no orphan catalog entry, no unknown field type, no `format` keyword — and an
    // empty parse satisfies all of them at once.
    expect(schema.configVersion).toBe(1);
    expect(Object.keys(schema.properties)).toEqual(['itemId', 'prompt', 'points']);
    // Five: the identifier, the prompt, the repeat group, and the two halves of one point.
    expect(declared).toHaveLength(5);
  });

  it('passes the meta-schema, the forbidden-keyword walk, and compilation', () => {
    const result = verifyFormSchema(schema);
    // Problems are surfaced rather than counted: a failure here should say which pointer and
    // which requirement, not `false !== true`.
    expect(result.ok ? [] : result.problems).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('carries no answer key anywhere in the document, which is this widget’s whole shape', () => {
    // THE ABSENCE IS THE DESIGN, so it is asserted rather than described. A rating has no
    // correct point; a field naming one would be a field the widget would have to either ignore
    // or project into a judgement, and a judgement is exactly what `TELEMETRY-011`'s ungraded
    // path exists to not carry.
    //
    // SCANNED OVER THE ANNOTATION-STRIPPED DOCUMENT, WHICH IS THE JSON FORM OF THE SAME
    // DISCIPLINE `strip-comments.js` EXISTS FOR, and it is needed here for the same reason: a
    // `$comment` is a comment, and this document's comments argue at length about why there is
    // no answer key. A raw substring scan would match the argument. (First version of this case
    // also carried `"points"]`, which matched the `required` array — a token that was never a
    // rule, removed rather than accommodated.)
    //
    // Everything except the annotation keys is kept, so a key hidden in a `default`, an `enum`
    // or a `const` is still caught — an answer key that lived in a default value would be an
    // answer key a studio pre-filled.
    const bare = JSON.stringify(withoutAnnotations(schema));
    for (const named of ['correct', 'answer', 'answerKey', 'isCorrect', 'score', 'weight']) {
      expect(bare, `${named} must not appear in the schema's declarations`).not.toContain(named);
    }
    // And the same claim stated as a property walk, because the substring scan above is
    // satisfied by a document with no properties in it at all.
    expect(declaredPropertyNames(schema).sort()).toEqual([
      'id',
      'itemId',
      'label',
      'points',
      'prompt',
    ]);
    // The complement, so "no answer key" is not satisfied by a document with no fields: the
    // scale itself is here, under a name that is a plural noun rather than a tally.
    expect(schema.properties.points.type).toBe('array');
    expect(schema.properties.points['x-grout'].field).toBe('repeat');
  });

  it('is a repeat with a floor of two points and deliberately no ceiling', () => {
    // `minItems: 2` because a one-point scale is not a scale: it is a control with one option,
    // where choosing is not a choice and the response carries no information at all. THE ABSENT
    // `maxItems` IS ASSERTED, not merely unwritten — the survey literature's own answer is a
    // range rather than a limit, and encoding a preference from it as a validation refusal
    // would be this project taking a pedagogical position it has no business taking.
    const points = schema.properties.points;
    expect(points.minItems).toBe(2);
    expect(points.maxItems).toBeUndefined();
  });

  it('makes a point’s identifier and its label two separate fields, and neither optional', () => {
    // The identifier travels and the label does not (TELEMETRY-022). Keeping them apart is what
    // makes a survey rewritable after it has been answered, so a schema that collapsed them
    // would silently re-attribute every stored response the first time an author fixed a typo.
    const point = schema.properties.points.items;
    expect(point.required).toEqual(['id', 'label']);
    expect(point.properties.id.minLength).toBe(1);
    expect(point.properties.label.minLength).toBe(1);
  });

  it('puts the prompt in the block Markdown tier and a point’s label in neither', () => {
    // Getting this the wrong way round is invisible until an author writes a list. A block-tier
    // LABEL would let an author put a list inside a radio button's accessible name, where
    // name-from-contents collapses the whole structure into one run-on string a screen reader
    // reads out.
    expect(schema.properties.prompt['x-grout'].field).toBe('markdown');
    expect(schema.properties.points.items.properties.label['x-grout'].field).toBe('string');
    expect(schema.properties.points.items.properties.id['x-grout'].field).toBe('string');
  });

  it('closes additional properties in every object subschema', () => {
    // A name-shaped property travelling from authored content into telemetry. On this
    // widget that clause is doing real work rather than standing by, because a survey is the
    // content type an author is most likely to reach for a respondent's name in.
    //
    // WALKED RATHER THAN SPOT-CHECKED, because the branch that gets missed is the one nobody
    // thought to name. AND ASSERTED HERE RATHER THAN THROUGH THE GATE: removing
    // `additionalProperties` was measured to be ACCEPTED by `verifyFormSchema`, so an open
    // branch is a legal form schema and this document's closedness is a property of the
    // document, not a consequence of installing it.
    const open = [];
    const walk = (node, pointer) => {
      if (node === null || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        node.forEach((child, index) => walk(child, `${pointer}/${index}`));
        return;
      }
      if (node.type === 'object' && node.additionalProperties !== false) open.push(pointer || '/');
      for (const [key, child] of Object.entries(node)) walk(child, `${pointer}/${key}`);
    };
    walk(schema, '');
    expect(open).toEqual([]);
  });

  it('gives every field a `field` and an `order`', () => {
    // `field` IS ENFORCED BY THE META-SCHEMA; `order` IS NOT — both measured. So this case is
    // the only thing standing behind the second, and a form whose controls appear in object-key
    // order is a form whose layout changes when somebody reformats the JSON.
    const missing = declared
      .filter(({ annotation }) => typeof annotation.field !== 'string')
      .map(({ pointer }) => `${pointer} → field`);
    const unordered = declared
      .filter(({ annotation }) => typeof annotation.order !== 'number')
      .map(({ pointer }) => `${pointer} → order`);
    expect([...missing, ...unordered]).toEqual([]);
  });

  it('orders the three top-level fields as the author reads them', () => {
    // The numbers are the assertion, not merely their presence. Identifier, then question, then
    // the answers to pick between — an author who is shown the scale before the question is
    // being asked to write answers to a question they have not written yet.
    expect(schema.properties.itemId['x-grout'].order).toBe(10);
    expect(schema.properties.prompt['x-grout'].order).toBe(20);
    expect(schema.properties.points['x-grout'].order).toBe(30);
  });

  it('draws every field type from the closed set, which is imported and not restated', () => {
    const unknown = declared
      .filter(({ annotation }) => !FIELD_TYPES.includes(annotation.field))
      .map(({ pointer, annotation }) => `${pointer} → ${annotation.field}`);
    expect(unknown).toEqual([]);
  });

  it('expresses no constraint through the `format` keyword', () => {
    // FORM-017, FORM-018: declarative constraints go through the widget vocabulary extension.
    // Asserted over the RAW TEXT rather than the parsed object, so a `format` added inside a
    // `$comment` or a `default` is caught too.
    expect(SCHEMA_TEXT).not.toContain('"format"');
  });

  it('carries no forbidden keyword, naming the two that would arrive here', () => {
    // `pattern` (FORM-041) is the one an author of an identifier field reaches for, and
    // `$dynamicRef` (FORM-019) is the one somebody factoring the point subschema out would
    // reach for. Both are asserted absent from the text and both are manufactured below.
    expect(SCHEMA_TEXT).not.toContain('"pattern"');
    expect(SCHEMA_TEXT).not.toContain('$dynamicRef');
    expect(SCHEMA_TEXT).not.toContain('$dynamicAnchor');
  });

  it('resolves every label and description against the author catalog', () => {
    // FORM-027 makes these catalog KEYS, and FORM-031's third tier renders an unresolved key
    // verbatim — correct behaviour, and a studio form reading `rating.points.label` is not what
    // a demonstration should show.
    //
    // NOTHING IN THE META-SCHEMA ENFORCES THIS: a literal in the `label` position was measured
    // to install cleanly, because nothing distinguishes a catalog key from a display string. So
    // a schema whose labels are English prose is a schema that passes the gate and cannot be
    // translated, and this case is the whole of what prevents it.
    const missing = declared.flatMap(({ pointer, annotation }) =>
      [annotation.label, annotation.description]
        .filter((key) => typeof key === 'string')
        .filter((key) => typeof authorCatalog[key] !== 'string' || authorCatalog[key] === '')
        .map((key) => `${pointer} → ${key}`),
    );
    expect(missing).toEqual([]);
  });

  it('uses catalog keys rather than display strings, which is a different claim', () => {
    // The case above is satisfied by a catalog that happens to contain "Question ID" as a key.
    // This is the shape claim: every label and description is dotted, lowercase-initial, and
    // namespaced to this widget — which is what a translator's tooling groups on.
    const shapes = declared.flatMap(({ pointer, annotation }) =>
      [annotation.label, annotation.description]
        .filter((key) => typeof key === 'string')
        .filter((key) => !/^rating\.[a-z][\w.]*$/i.test(key) || /\s/.test(key))
        .map((key) => `${pointer} → ${key}`),
    );
    expect(shapes).toEqual([]);
  });

  it('carries no catalog entry no annotation asks for', () => {
    // The other direction, and it is the half nobody checks. A stale key is a string a
    // translator is asked to translate for a field that no longer exists.
    const asked = new Set(
      [
        schema['x-grout'].name,
        ...declared.flatMap(({ annotation }) => [annotation.label, annotation.description]),
      ],
    );
    const orphans = Object.keys(authorCatalog).filter(
      (key) => !key.startsWith('//') && !asked.has(key),
    );
    expect(orphans).toEqual([]);
  });

  it('shares no key with this widget’s learner catalog', () => {
    // FORM-039 keeps the two stores separate. They are separate FILES already; this is the
    // assertion that they are separate NAMESPACES, which is what stops a later plan
    // "deduplicating" a string that appears in both and thereby making one edit change what a
    // learner reads and what an author reads at once.
    const authorKeys = Object.keys(authorCatalog).filter((key) => !key.startsWith('//'));
    const learnerKeys = Object.keys(learnerCatalog).filter((key) => !key.startsWith('//'));
    expect(authorKeys.length).toBeGreaterThan(0);
    expect(learnerKeys.length).toBeGreaterThan(0);
    expect(authorKeys.filter((key) => learnerKeys.includes(key))).toEqual([]);
  });

  it('tells an author that renaming a point is safe, because that is the question they have', () => {
    // The help text is where the identifier-versus-label decision reaches the person it affects.
    // An author who wants to fix a typo in "Strongy agree" on a survey that has already been
    // answered will otherwise create a NEW question to be safe, which is the action that really
    // does split their report in two.
    const description = authorCatalog['rating.point.label.description'];
    expect(description).toBeTypeOf('string');
    expect(description).toContain('point ID');
    expect(/safe to reword/i.test(description)).toBe(true);
  });

  it('recommends no number of points, in the schema or in the copy', () => {
    // Five and seven are both defended in the survey literature and neither is normative, so a
    // number in the help text would be this project's editorial preference wearing the costume
    // of guidance — and an author would obey it while nothing enforced it.
    const description = authorCatalog['rating.points.description'];
    expect(description).toContain('At least two');
    expect(/\b(five|seven|5|7)\b/i.test(description)).toBe(false);
  });
});

describe('the install gate refuses a deliberately defective copy', () => {
  // Each case names the rule that must reject it. Without these, every `ok: true` above is
  // equally consistent with a gate that accepts anything at all.

  it('accepts the real document first, so every refusal below is a discrimination', () => {
    expect(verifyFormSchema(copy()).ok).toBe(true);
  });

  it('refuses a forbidden dynamic reference keyword, naming FORM-019', () => {
    // What somebody factoring the point subschema out into a reusable definition would reach
    // for. The render-time validator implements neither dynamic reference keyword — it does not
    // resolve them and does not error on them — so the subschema they point at is never applied
    // and the value validates clean in a browser.
    const tampered = copy();
    tampered.properties.points.items.properties.id.$dynamicRef = '#point';

    const result = verifyFormSchema(tampered);
    expect(result.ok).toBe(false);
    expect(result.problems.some((problem) => problem.message.includes('FORM-019'))).toBe(true);
    expect(result.problems.some((problem) => problem.message.includes('$dynamicRef'))).toBe(true);
  });

  it('refuses a `pattern` constraint, naming FORM-041', () => {
    // A regular expression is a program the render-time validator compiles from the widget's own
    // string and runs on every keystroke of a field already in error. The identifier field is
    // exactly where an author reaches for one, which is why the constraint on a point's `id` is
    // `minLength` and nothing more.
    const tampered = copy();
    tampered.properties.points.items.properties.id.pattern = '^(a+)+$';

    const result = verifyFormSchema(tampered);
    expect(result.ok).toBe(false);
    expect(result.problems.some((problem) => problem.message.includes('FORM-041'))).toBe(true);
    expect(result.problems.some((problem) => problem.message.includes('pattern'))).toBe(true);
  });

  it('refuses a field type outside the closed set', () => {
    // `rating` is the plausible one: a widget author inventing a field type named after their
    // own widget is what happens the first time the closed set does not have what they want.
    const tampered = copy();
    tampered.properties.points['x-grout'].field = 'rating';
    expect(FIELD_TYPES).not.toContain('rating');

    const result = verifyFormSchema(tampered);
    expect(result.ok).toBe(false);
    // The refusal is attributed to the field annotation rather than to the document at large: an
    // `instancePath` naming some other pointer would mean this case passed for a reason that has
    // nothing to do with the closed set.
    expect(
      result.problems.some(
        (problem) =>
          problem.instancePath.includes('/x-grout/field') &&
          problem.message.includes('equal to one of the allowed values'),
      ),
    ).toBe(true);
  });

  it('refuses an annotation with no field type at all', () => {
    const tampered = copy();
    delete tampered.properties.itemId['x-grout'].field;

    const result = verifyFormSchema(tampered);
    expect(result.ok).toBe(false);
    expect(
      result.problems.some(
        (problem) =>
          problem.instancePath.includes('/properties/itemId/x-grout') &&
          problem.message.includes("required property 'field'"),
      ),
    ).toBe(true);
  });

  it('refuses a constraint moved onto the `format` keyword', () => {
    // FORM-018: a declarative constraint goes through the widget vocabulary extension. The
    // render-time validator SKIPS a format it does not recognise — it does not error, and the
    // value validates clean — so a constraint written here is one that reads as enforced and is
    // enforced nowhere.
    const tampered = copy();
    tampered.properties.itemId.format = 'item-id';
    expect(IMPLEMENTED_FORMATS).not.toContain('item-id');

    const result = verifyFormSchema(tampered);
    expect(result.ok).toBe(false);
    expect(
      result.problems.some(
        (problem) =>
          problem.instancePath.includes('/format') &&
          problem.message.includes('equal to one of the allowed values'),
      ),
    ).toBe(true);
  });

  it('refuses a misspelled standard keyword, which the first two stages cannot see', () => {
    // `mininum` is structurally invisible to the forbidden-keyword walk and to the meta-schema —
    // it is just an unknown member. Only compiling the document as a schema under strict
    // checking catches it, and that stage is the one FORM-005 is about. On this schema the
    // misspelling that matters is on the scale: a `mininum` where `minItems` was meant is a
    // one-point scale that installs.
    const tampered = copy();
    tampered.properties.points.mininum = 2;

    const result = verifyFormSchema(tampered);
    expect(result.ok).toBe(false);
    expect(result.problems.some((problem) => problem.message.includes('FORM-005'))).toBe(true);
  });
});

describe('authored content at the tier that renders it', () => {
  // The render-time half. `@webnubs/content-validate` is the CSP-safe validator a browser runs
  // against a widget-supplied schema, which is the tier a learner's content actually passes
  // through — the install gate above never sees an author's answer.

  it('accepts a well-formed question', () => {
    // The must-pass case, and it runs first. A validator that refused everything would satisfy
    // every refusal below it perfectly.
    const result = validate(question(), schema, ENVELOPE);
    expect(result.errors.map((error) => `${error.instancePath} ${error.keyword}`)).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it('refuses a one-point scale, which is the constraint minItems exists for', () => {
    const result = validate(
      question({ points: [{ id: 'agree', label: 'Agree' }] }),
      schema,
      ENVELOPE,
    );
    expect(result.valid).toBe(false);
    // Named, not counted: the keyword proves the refusal came from the scale's floor rather than
    // from some unrelated defect in the fixture.
    expect(result.errors.map((error) => error.keyword)).toContain('minItems');
  });

  it('accepts a fifty-point scale, because no ceiling is declared', () => {
    // The complement of the case above, and it is the one that proves the missing `maxItems` is
    // a decision rather than an omission. A future edit that added a cap fails here, which is
    // where the argument for not having one is written down.
    const many = Array.from({ length: 50 }, (_, index) => ({
      id: `point-${index}`,
      label: `Point ${index}`,
    }));
    const result = validate(question({ points: many }), schema, ENVELOPE);
    expect(result.errors.map((error) => error.keyword)).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it('refuses a point with an empty label, which is a control with no accessible name', () => {
    const result = validate(
      question({
        points: [
          { id: 'agree', label: '' },
          { id: 'disagree', label: 'Disagree' },
        ],
      }),
      schema,
      ENVELOPE,
    );
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('minLength');
  });

  it('refuses a point with an empty identifier, which collides with every other empty one', () => {
    const result = validate(
      question({
        points: [
          { id: '', label: 'Agree' },
          { id: 'disagree', label: 'Disagree' },
        ],
      }),
      schema,
      ENVELOPE,
    );
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('minLength');
  });

  it('refuses a question with no item identifier, so a report can always group it', () => {
    const value = question();
    delete value.itemId;
    const result = validate(value, schema, ENVELOPE);
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('required');
  });

  it('refuses a name-shaped property nobody declared', () => {
    // At the tier that actually sees authored content, and on the widget where it is
    // most likely: a survey is the content type an author reaches for a respondent's name in.
    const result = validate(question({ learnerName: 'Ada' }), schema, ENVELOPE);
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('additionalProperties');
  });

  it('refuses an answer key smuggled onto a point', () => {
    // The absence asserted in the schema, driven at the tier that would have to honour it. An
    // author — or a migration from another system — writing `correct: true` on a point gets a
    // refusal rather than a field this widget silently ignores, which is the difference between
    // a survey that cannot be scored and one that looks like it is being scored and is not.
    const result = validate(
      question({
        points: [
          { id: 'agree', label: 'Agree', correct: true },
          { id: 'disagree', label: 'Disagree' },
        ],
      }),
      schema,
      ENVELOPE,
    );
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('additionalProperties');
  });

  it('refuses a non-array scale, which is the malformed shape the empty notice claims', () => {
    // The counterpart of the notice `index.js` renders. The two had once drifted —
    // the empty notice claimed a case the widget could not reach — so the shapes are pinned here
    // as well as rendered there.
    const result = validate(question({ points: 'agree,disagree' }), schema, ENVELOPE);
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('type');
  });
});

describe('the widget names itself', () => {
  it('through a catalog key at the root of its form schema (FORM-042)', () => {
    expect(schema['x-grout']).toEqual({ name: expect.any(String) });
    expect(authorCatalog[schema['x-grout'].name]).toBe('Rating');
  });
});
