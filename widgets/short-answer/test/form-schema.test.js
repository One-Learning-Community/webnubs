// The short-answer form schema, checked against the install gate, against its own author
// catalog, and — for the constraints authored content actually has to satisfy — against the
// render-time validator that will enforce them.
//
// THIS SCHEMA IS THE SMALLEST IN THE REPOSITORY AND THE MOST OF IT IS ARGUMENT. Two fields, an
// identifier and a prompt; 442 characters of declarations inside a 6,643-character document, so
// 93% of what a raw scan reads is prose. That ratio is not incidental — the shape decisions
// carrying the weight here are two ABSENCES, and an absence cannot be asserted by looking at what
// is there. So both are asserted directly, and the ARGUMENT for them is asserted to exist too,
// which is a case no earlier widget's copy of this file has.
//
// ── WHY THE ARGUMENT ITSELF IS UNDER TEST, WHICH IS UNUSUAL AND DELIBERATE ──
//
// The meta-schema validates the document's SHAPE. It cannot check that a decision was argued,
// and nothing else in this repository can either. D-10 is the rule that a copied file keeping
// the code and discarding the argument has removed the only thing standing between the next
// reader and a tidy-up — and this document is the one where that matters most, because both of
// its absences look exactly like omissions. "No answer key" reads as a missing feature. "No
// length cap" reads as a missing validation. A reader who finds neither the field nor the reason
// adds the field.
//
// So the `$comment` is asserted PRESENT and asserted to be substantial, and its length floor is
// the whole of the check. WHAT IS NOT ATTEMPTED IS GRADING ITS CONTENT: a test that asserted the
// argument were persuasive would be a test asserting a phrasing, which turns every honest
// rewording into a failure and teaches the next author to route around it. Presence and weight
// are checkable; quality is not, and pretending otherwise would be worse than the absence.
//
// THE ANTI-VACUITY BLOCK IS THE LOAD-BEARING HALF AND IT IS NOT OPTIONAL. `ok: true` from a gate
// is equally consistent with a gate that is running and a gate that accepts everything, and the
// second is indistinguishable from the first until a widget nobody reviewed installs cleanly. So
// every refusal below is manufactured: a copy of THIS document with exactly one defect
// introduced, asserted to be refused, and asserted to be refused FOR THE NAMED REASON rather than
// merely to produce a non-zero error count.
//
// THE INSTALL TIER IS REACHED THROUGH `@webnubs/form-schema` AND NEVER THROUGH AJV DIRECTLY
// (D-11). `.dependency-cruiser.cjs`'s `browser-tier-must-not-import-code-generating-validator`
// names `^widgets/` in its `from` with no carve-out for tests, and that is correct: a widget is
// the artifact loaded into a CSP-constrained LMS iframe, so it is the tier where an Ajv edge does
// the most damage. This file imports the GATE and not the validator, and the Ajv edge stays
// inside the package that owns the install tier. `gate:boundary-depcruise` enforces it; the plan
// also greps this file's text for a direct `ajv` import, which is a second lock on the same door
// and costs nothing.
//
// ── WHAT THE META-SCHEMA DOES NOT CATCH, INHERITED AS MEASUREMENT FROM THE RATING ──
//
//   `x-grout.field` MISSING          → REFUSED. The meta-schema requires it.
//   `x-grout.field` UNKNOWN          → REFUSED, at `/…/x-grout/field`, against the closed set.
//   `x-grout.order` MISSING          → ACCEPTED. Nothing enforces it.
//   `x-grout.label` A LITERAL        → ACCEPTED. Nothing distinguishes a catalog key from a
//                                      display string, so a schema whose labels are English
//                                      prose installs cleanly and cannot be translated.
//   `additionalProperties` REMOVED   → ACCEPTED. An open object branch is a legal form schema.
//
// Where a rule is enforced by the gate, the refusal is manufactured; where it is not, the
// document is asserted directly and the comment says which of the two it is. Claiming a gate
// refusal that does not happen would be worse than having no case at all.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from '@webnubs/content-validate';
import { verifyFormSchema } from '@webnubs/form-schema';
import {
  FIELD_TYPES,
  FORBIDDEN_KEYWORDS,
  IMPLEMENTED_FORMATS,
} from '@webnubs/form-schema/vocabulary';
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
 * because a card can reference an image; this schema has no `asset-ref` field anywhere, so there
 * is nothing for an envelope to attribute. It is passed rather than omitted so the validator is
 * exercised on the same call shape a host uses.
 */
const ENVELOPE = Object.freeze({ metadata: { title: 'A worksheet' } });

/** @param {object} [overrides] */
const question = (overrides = {}) => ({
  itemId: 'water-boiling-point',
  prompt: 'In your own words, why does water boil at a **lower** temperature at altitude?',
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
 * THE JSON EQUIVALENT OF `./strip-comments.js`, and needed here more than anywhere. `$comment`,
 * `description` and `title` are where this schema states its own rules — including, at length,
 * why it carries no answer key and no length cap — so a scan for a forbidden word over the raw
 * text matches the argument and reports the document as violating the rule it documents. Measured
 * while this file was written: the whole document is 6,643 characters and its declarations are
 * 442 of them.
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

/**
 * The tokens an answer key would arrive under.
 *
 * ── A BARE `answer` IS NOT ONE OF THEM, AND THAT IS A FALSE POSITIVE THIS SCAN PRODUCED ON ITS
 *    FIRST RUN RATHER THAN A GAP ──
 *
 * The Rating's copy of this scan lists `answer` among its tokens and is right to: nothing in a
 * rating scale is called that. THIS WIDGET IS CALLED SHORT ANSWER. The word is in its `$id`
 * (`urn:webnubs:widgets:short-answer`) and in every one of its catalog keys
 * (`shortAnswer.itemId.label`), both of which survive the annotation strip because they are
 * declarations rather than prose. So the token reported the widget's own name, in a document with
 * no answer key in it, and a rule that calls the correct implementation a violation is a rule the
 * next reader deletes along with the tokens that do work.
 *
 * What is scanned for instead is the SHAPE an answer key takes — a compound name, or a scoring
 * word that has no innocent reading. Each entry is a name somebody would actually write; none of
 * them appears in the widget's own vocabulary.
 *
 * @type {ReadonlyArray<string>}
 */
const ANSWER_KEY_TOKENS = Object.freeze([
  'answerKey',
  'answers',
  'acceptable',
  'expected',
  'correct',
  'isCorrect',
  'score',
  'weight',
  'grade',
  'judgement',
  'judgment',
]);

const declared = annotations(schema);

describe('form schema — the published short-answer document', () => {
  it('was parsed, and the annotation walk found every field', () => {
    // Anti-vacuity, first and unconditionally. Several assertions below are absences — no answer
    // key, no length cap, no orphan catalog entry, no unknown field type, no `format` keyword —
    // and an empty parse satisfies all of them at once.
    expect(schema.configVersion).toBe(1);
    expect(Object.keys(schema.properties)).toEqual(['itemId', 'prompt']);
    // Two: the identifier and the question. There is no third, and the shortness is the widget.
    expect(declared).toHaveLength(2);
  });

  it('passes the meta-schema, the forbidden-keyword walk, and compilation', () => {
    const result = verifyFormSchema(schema);
    // Problems are surfaced rather than counted: a failure here should say which pointer and
    // which requirement, not `false !== true`.
    expect(result.ok ? [] : result.problems).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('carries no answer key anywhere in the document, which is this widget’s whole shape', () => {
    // THE FIRST ABSENCE, AND IT IS THE DESIGN. A short answer's correctness is frequently not
    // machine-derivable; a field naming an acceptable answer would manufacture a machine-derived
    // verdict for the one item kind whose verdict genuinely is not one.
    //
    // SCANNED OVER THE ANNOTATION-STRIPPED DOCUMENT, which is the JSON form of the same
    // discipline `strip-comments.js` exists for. A raw substring scan would match this schema's
    // own argument, which is 93% of its text.
    //
    // Everything except the annotation keys is kept, so a key hidden in a `default`, an `enum` or
    // a `const` is still caught — an answer key that lived in a default value would be an answer
    // key a studio pre-filled.
    const bare = JSON.stringify(withoutAnnotations(schema));
    for (const named of ANSWER_KEY_TOKENS) {
      expect(bare, `${named} must not appear in the schema's declarations`).not.toContain(named);
    }
    // And the same claim stated as a property walk, because the substring scan above is satisfied
    // by a document with no properties in it at all.
    expect(declaredPropertyNames(schema).sort()).toEqual(['itemId', 'prompt']);
  });

  it('carries no cap on the answer’s length, in any keyword or annotation', () => {
    // THE SECOND ABSENCE. A `maxLength` on a property below could only cap the AUTHOR'S prompt —
    // the learner's answer never passes through this schema at all — so the cap somebody would
    // actually add is an author-settable number the widget enforced on the field. Neither exists,
    // and neither may: `STATE-016` forbids trimming to fit, `STATE-008` puts the byte measurement
    // on the host and measures the WHOLE attempt, and the SCORM 1.2 fill-in ceiling belongs to
    // the adapter's write path where a truncation is visible and reportable.
    //
    // ASSERTED OVER THE RAW TEXT AS WELL AS THE PARSED DOCUMENT for `maxLength` specifically, so
    // one added inside a `default` or an `enum` is caught too — and the raw scan is safe for this
    // token in a way it is not for the answer-key ones, because the argument above spells the
    // rule without spelling the keyword.
    const bare = JSON.stringify(withoutAnnotations(schema));
    for (const named of ['maxLength', 'maxItems', 'maximum', 'exclusiveMaximum']) {
      expect(bare, `${named} must not appear in the schema's declarations`).not.toContain(named);
    }
    expect(SCHEMA_TEXT).not.toContain('"maxLength"');
    // And no annotation smuggles one in under a name of its own.
    for (const { pointer, annotation } of declared) {
      for (const key of Object.keys(annotation)) {
        expect(`${pointer} → ${key}`, 'no annotation may carry a length limit').not.toMatch(
          /max|limit|cap|truncat/i,
        );
      }
    }
  });

  it('argues both absences in a `$comment`, and the argument is substantial', () => {
    // THE CASE THAT IS THIS FILE'S OWN, AND IT IS UNUSUAL ON PURPOSE. The meta-schema validates
    // this document's shape and cannot check that a decision was argued; D-10 is what requires
    // it, and both of these absences look exactly like omissions to a reader who finds no reason
    // beside them. "No answer key" reads as a missing feature and "no length cap" reads as a
    // missing validation, so the first thing a well-meaning editor does is add one.
    //
    // PRESENCE AND WEIGHT ARE ASSERTED; CONTENT IS NOT GRADED. A test asserting the argument were
    // persuasive would be a test asserting a phrasing — every honest rewording becomes a failure,
    // and the next author routes around the test rather than through it. The floor is set well
    // below the current length (3,511 characters as this was written) so a rewrite has room, and
    // well above a sentence so a deletion-by-summary fails.
    const argument = schema.$comment;
    expect(argument).toBeTypeOf('string');
    expect(argument.length).toBeGreaterThan(1500);
    // Both absences are named, so a comment that argued one and dropped the other fails. Matched
    // on the words the document itself uses for them rather than on a phrase.
    expect(argument).toMatch(/answer key/i);
    expect(argument).toMatch(/\bcap\b|\blength\b/i);
    // And each argument reaches for a reason outside itself, which is the difference between an
    // argument and an assertion.
    expect(argument).toMatch(/FORM-041/);
    expect(argument).toMatch(/STATE-008/);
    expect(argument).toMatch(/TELEMETRY-011/);
  });

  it('would notice the argument being summarised away', () => {
    // ANTI-VACUITY FOR THE CASE ABOVE. Every assertion in it has the form "this string is long
    // enough and contains these words", which a checker comparing against nothing satisfies. Two
    // damages: a `$comment` cut to a sentence, and one that keeps its length while dropping one
    // of the two absences.
    const summarised = { ...schema, $comment: 'No answer key. No length cap.' };
    expect(summarised.$comment.length).toBeLessThan(1500);

    const halfArgued = schema.$comment.replace(/SECOND ABSENCE[\s\S]*$/, '');
    expect(halfArgued.length).toBeLessThan(schema.$comment.length);
    expect(halfArgued).not.toMatch(/STATE-008/);
  });

  it('puts the prompt in the block Markdown tier and the identifier in neither', () => {
    // Getting this the wrong way round is invisible until an author writes a list. A short-answer
    // prompt is routinely a paragraph of framing followed by the question, which is a document
    // rather than a label; the inline tier would flatten structure an author deliberately wrote.
    expect(schema.properties.prompt['x-grout'].field).toBe('markdown');
    expect(schema.properties.itemId['x-grout'].field).toBe('string');
  });

  it('closes additional properties in every object subschema', () => {
    // TELEMETRY-022: a name-shaped property travelling from authored content into telemetry.
    //
    // ON THIS WIDGET THAT CLAUSE PROTECTS THE AUTHOR'S DOCUMENT ONLY, AND SAYING SO IS THE POINT
    // OF THE COMMENT. The learner's own string reaches the payload by a route no schema sees —
    // that is Finding F-5, argued in `src/index.js` — so a reader who takes this closedness as
    // the whole of the identity guarantee has taken it for more than it is.
    //
    // WALKED RATHER THAN SPOT-CHECKED, because the branch that gets missed is the one nobody
    // thought to name. AND ASSERTED HERE RATHER THAN THROUGH THE GATE: removing
    // `additionalProperties` was measured to be ACCEPTED by `verifyFormSchema`, so an open branch
    // is a legal form schema and this document's closedness is a property of the document.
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
    // `field` IS ENFORCED BY THE META-SCHEMA; `order` IS NOT — both measured. So this case is the
    // only thing standing behind the second, and a form whose controls appear in object-key order
    // is a form whose layout changes when somebody reformats the JSON.
    const missing = declared
      .filter(({ annotation }) => typeof annotation.field !== 'string')
      .map(({ pointer }) => `${pointer} → field`);
    const unordered = declared
      .filter(({ annotation }) => typeof annotation.order !== 'number')
      .map(({ pointer }) => `${pointer} → order`);
    expect([...missing, ...unordered]).toEqual([]);
  });

  it('orders the two fields as the author reads them', () => {
    // The numbers are the assertion, not merely their presence. Identifier, then the question.
    expect(schema.properties.itemId['x-grout'].order).toBe(10);
    expect(schema.properties.prompt['x-grout'].order).toBe(20);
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

  it('carries no forbidden keyword, named against the vocabulary rather than restated', () => {
    // THE TWO THAT WOULD ARRIVE HERE ARE NAMED WITH THEIR REQUIREMENT IDS, and the ids are read
    // out of `FORBIDDEN_KEYWORDS` rather than typed here — a test restating a requirement id is a
    // second copy of it, and the copy is the one that goes stale.
    //
    // `pattern` (FORM-041) is the one an author of an identifier field reaches for, and it is the
    // keyword an ANSWER KEY would have had to use: a regular-expression key is refused by the
    // vocabulary before it is refused by anybody's judgement, which is half of why this widget
    // has no answer key and is written out in the schema's own `$comment`.
    //
    // `$dynamicRef` (FORM-019) is the one somebody factoring a shared subschema out would reach
    // for. Both are asserted absent from the text and both are manufactured below.
    const byKeyword = new Map(FORBIDDEN_KEYWORDS.map((entry) => [entry.keyword, entry]));
    expect(byKeyword.get('pattern').requirement).toBe('FORM-041');
    expect(byKeyword.get('$dynamicRef').requirement).toBe('FORM-019');

    for (const { keyword } of FORBIDDEN_KEYWORDS) {
      expect(SCHEMA_TEXT, `${keyword} is forbidden`).not.toContain(`"${keyword}"`);
    }
    // The two by name as well as by walk, because the walk is satisfied by an empty list.
    expect(SCHEMA_TEXT).not.toContain('"pattern"');
    expect(SCHEMA_TEXT).not.toContain('$dynamicRef');
    expect(SCHEMA_TEXT).not.toContain('$dynamicAnchor');
    expect(FORBIDDEN_KEYWORDS.length).toBeGreaterThan(0);
  });

  it('resolves every label and description against the author catalog', () => {
    // FORM-027 makes these catalog KEYS, and FORM-031's third tier renders an unresolved key
    // verbatim — correct behaviour, and a studio form reading `shortAnswer.prompt.label` is not
    // what a demonstration should show.
    //
    // NOTHING IN THE META-SCHEMA ENFORCES THIS: a literal in the `label` position was measured to
    // install cleanly, because nothing distinguishes a catalog key from a display string.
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
        .filter((key) => !/^shortAnswer\.[a-z][\w.]*$/i.test(key) || /\s/.test(key))
        .map((key) => `${pointer} → ${key}`),
    );
    expect(shapes).toEqual([]);
  });

  it('carries no catalog entry no annotation asks for', () => {
    // The other direction, and it is the half nobody checks. A stale key is a string a translator
    // is asked to translate for a field that no longer exists.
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
    // learner reads and what an author reads at once. On this widget the two catalogs share a
    // PREFIX — both are `shortAnswer.` — so the file separation is doing less work than it looks
    // like it is, and this case is doing more.
    const authorKeys = Object.keys(authorCatalog).filter((key) => !key.startsWith('//'));
    const learnerKeys = Object.keys(learnerCatalog).filter((key) => !key.startsWith('//'));
    expect(authorKeys.length).toBeGreaterThan(0);
    expect(learnerKeys.length).toBeGreaterThan(0);
    expect(authorKeys.filter((key) => learnerKeys.includes(key))).toEqual([]);
  });

  it('promises an author no marking anywhere in the help text', () => {
    // The catalog counterpart of the first absence. An author who reads "correct answer" in a
    // description goes looking for the field, and there is none — so the help text has to be
    // silent about marking rather than reassuring about it. The place the reasoning lives is the
    // schema's `$comment`, which a studio does not render; if authors turn out to ask the
    // question in the studio, the answer belongs in a description here and not in a new field.
    const copy = Object.entries(authorCatalog)
      .filter(([key]) => !key.startsWith('//'))
      .map(([, value]) => String(value))
      .join(' ');
    expect(copy.length).toBeGreaterThan(0);
    for (const named of ['correct answer', 'marked', 'graded', 'score']) {
      expect(copy.toLowerCase(), `the help text must not promise ${named}`).not.toContain(named);
    }
    // The complement, so "says nothing about marking" is not satisfied by a catalog that says
    // nothing at all: the identifier's description is where the free-text grouping problem is
    // explained to the person it affects.
    expect(authorCatalog['shortAnswer.itemId.description']).toContain('own');
  });
});

describe('the install gate refuses a deliberately defective copy', () => {
  // Each case names the rule that must reject it. Without these, every `ok: true` above is
  // equally consistent with a gate that accepts anything at all.

  it('accepts the real document first, so every refusal below is a discrimination', () => {
    expect(verifyFormSchema(copy()).ok).toBe(true);
  });

  it('refuses a forbidden dynamic reference keyword, naming FORM-019', () => {
    const tampered = copy();
    tampered.properties.itemId.$dynamicRef = '#identifier';

    const result = verifyFormSchema(tampered);
    expect(result.ok).toBe(false);
    expect(result.problems.some((problem) => problem.message.includes('FORM-019'))).toBe(true);
    expect(result.problems.some((problem) => problem.message.includes('$dynamicRef'))).toBe(true);
  });

  it('refuses a `pattern` constraint, naming FORM-041 — which is the answer key’s own refusal', () => {
    // THE REFUSAL THE SCHEMA'S `$comment` CITES, DRIVEN RATHER THAN QUOTED. The rejected design
    // for this widget was an author-supplied regular-expression answer key, and the keyword it
    // would have needed is refused here: the render-time validator compiles the expression from
    // the widget's own string and runs it on every revalidation, and a field already carrying an
    // error is revalidated on every keystroke — so one whose backtracking is catastrophic stops
    // the authoring tool rather than rejecting a value.
    //
    // The tampered value is a catastrophic pattern rather than an arbitrary one, so the case
    // carries the reason as well as the rule.
    const tampered = copy();
    tampered.properties.itemId.pattern = '^(a+)+$';

    const result = verifyFormSchema(tampered);
    expect(result.ok).toBe(false);
    expect(result.problems.some((problem) => problem.message.includes('FORM-041'))).toBe(true);
    expect(result.problems.some((problem) => problem.message.includes('pattern'))).toBe(true);
  });

  it('refuses a field type outside the closed set', () => {
    // `text-entry` is the plausible one: a widget author inventing a field type named after their
    // own item kind is what happens the first time the closed set does not have what they want.
    const tampered = copy();
    tampered.properties.prompt['x-grout'].field = 'text-entry';
    expect(FIELD_TYPES).not.toContain('text-entry');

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
    // `minLenght` is structurally invisible to the forbidden-keyword walk and to the meta-schema
    // — it is just an unknown member. Only compiling the document as a schema under strict
    // checking catches it, and that stage is the one FORM-005 is about. On this schema the
    // misspelling that matters is on the identifier: a `minLenght` where `minLength` was meant is
    // an empty group key that installs, and an empty group key collides with every other one.
    const tampered = copy();
    tampered.properties.itemId.minLenght = 1;

    const result = verifyFormSchema(tampered);
    expect(result.ok).toBe(false);
    expect(result.problems.some((problem) => problem.message.includes('FORM-005'))).toBe(true);
  });
});

describe('authored content at the tier that renders it', () => {
  // The render-time half. `@webnubs/content-validate` is the CSP-safe validator a browser runs
  // against a widget-supplied schema, which is the tier a learner's content actually passes
  // through — the install gate above never sees an author's question.

  it('accepts a well-formed question', () => {
    // The must-pass case, and it runs first. A validator that refused everything would satisfy
    // every refusal below it perfectly.
    const result = validate(question(), schema, ENVELOPE);
    expect(result.errors.map((error) => `${error.instancePath} ${error.keyword}`)).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it('refuses a question with no item identifier, so a report can always group it', () => {
    // Sharper here than on any earlier widget: the responses grouped under this key are FREE
    // TEXT, so the key is the only structure a human marker has to work with. Two questions'
    // answers arriving in one pile cannot be separated again by reading them.
    const value = question();
    delete value.itemId;
    const result = validate(value, schema, ENVELOPE);
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('required');
  });

  it('refuses an empty item identifier, which collides with every other empty one', () => {
    const result = validate(question({ itemId: '' }), schema, ENVELOPE);
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('minLength');
  });

  it('refuses an empty prompt, which is a field with no question above it', () => {
    const result = validate(question({ prompt: '' }), schema, ENVELOPE);
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('minLength');
  });

  it('accepts a prompt of several thousand characters, because no ceiling is declared', () => {
    // The complement of the absence, and it is what proves the missing cap is a decision rather
    // than an omission. A future edit that added a `maxLength` fails here, which is where the
    // argument for not having one is written down. A prompt that is a page of framing followed by
    // a question is a real shape — a code listing with a question under it, a case study — and
    // the block Markdown tier exists precisely for it.
    const long = 'Explain, in your own words, what happens here.\n\n'.repeat(80);
    expect(long.length).toBeGreaterThan(3000);
    const result = validate(question({ prompt: long }), schema, ENVELOPE);
    expect(result.errors.map((error) => error.keyword)).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it('refuses a name-shaped property nobody declared', () => {
    // TELEMETRY-022, at the tier that actually sees authored content.
    const result = validate(question({ learnerName: 'Ada' }), schema, ENVELOPE);
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('additionalProperties');
  });

  it('refuses an answer key smuggled onto the question', () => {
    // The first absence, driven at the tier that would have to honour it. An author — or a
    // migration from another system, which is where this really arrives — writing
    // `acceptableAnswers` gets a refusal rather than a field this widget silently ignores. The
    // difference is between a question that cannot be marked automatically and one that LOOKS
    // like it is being marked and is not, which is the worse of the two by a wide margin: the
    // author believes their key is in force, and every learner's answer is recorded ungraded.
    for (const smuggled of [
      { acceptableAnswers: ['lower air pressure'] },
      { answerKey: 'lower air pressure' },
      { correct: 'lower air pressure' },
      { caseSensitive: false },
    ]) {
      const result = validate(question(smuggled), schema, ENVELOPE);
      expect(result.valid, JSON.stringify(smuggled)).toBe(false);
      expect(result.errors.map((error) => error.keyword)).toContain('additionalProperties');
    }
  });

  it('refuses an author-settable length cap smuggled onto the question', () => {
    // The second absence, driven the same way. This is the field a well-meaning author asks for
    // — "limit answers to 200 characters" — and it is refused here rather than debated, because
    // the widget that enforced it would have to shorten what the learner typed, and a shortened
    // answer is a different answer with nothing downstream able to tell.
    for (const smuggled of [{ maxLength: 200 }, { answerLimit: 200 }, { maxAnswerCharacters: 200 }]) {
      const result = validate(question(smuggled), schema, ENVELOPE);
      expect(result.valid, JSON.stringify(smuggled)).toBe(false);
      expect(result.errors.map((error) => error.keyword)).toContain('additionalProperties');
    }
  });

  it('refuses a non-string prompt, which is the malformed shape the error notice claims', () => {
    // The counterpart of the notice `index.js` renders. An invalid configuration renders the
    // notice and nothing operable, which matters more here than on any earlier widget: a field
    // rendered beside a notice is a field a learner will type into, and what they typed would be
    // recorded against a question nobody published.
    const result = validate(question({ prompt: ['a', 'question'] }), schema, ENVELOPE);
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('type');
  });
});

describe('the widget names itself', () => {
  it('through a catalog key at the root of its form schema (FORM-042)', () => {
    expect(schema['x-grout']).toEqual({ name: expect.any(String) });
    expect(authorCatalog[schema['x-grout'].name]).toBe('Short answer');
  });
});
