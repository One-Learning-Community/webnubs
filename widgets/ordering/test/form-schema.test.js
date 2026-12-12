// The ordering form schema, checked against the install gate, against its own author catalog,
// and — for the constraints authored content actually has to satisfy — against the render-time
// validator that will enforce them.
//
// THIS SCHEMA IS THE MOST ARGUMENT-HEAVY IN THE REPOSITORY. Three fields at the top level and two
// inside each item; 871 characters of declarations inside a 13,424-character document, so 93.5%
// of what a raw scan reads is prose. The ratio is the same as the Short Answer's and the reason
// is the opposite: that document argues two ABSENCES, and this one argues two DECISIONS that
// cannot be expressed as declarations at all.
//
// ── WHY THE ARGUMENT ITSELF IS UNDER TEST, WHICH IS UNUSUAL AND DELIBERATE ──
//
// The meta-schema validates the document's SHAPE. It cannot check that a decision was argued, and
// nothing else in this repository can either. D-10 is the rule that a copied file keeping the code
// and discarding the argument has removed the only thing standing between the next reader and a
// tidy-up.
//
// THE TWO DECISIONS HERE ARE NOT VISIBLE ANYWHERE IN THE DECLARATIONS, WHICH IS WHAT MAKES THIS
// SHARPER THAN THE ANALOG'S VERSION OF THE SAME CASE:
//
//   THE STARTING ARRANGEMENT. The widget renders the items in the REVERSE of the order declared
//   here. There is no keyword expressing that, no field carrying it, and no way an author filling
//   in this form could deduce it — so the fact exists in exactly one place, the document-level
//   `$comment`, and a reader who does not find it has no other route to it. The alternatives it
//   was chosen over are recorded there too: the authored order (which would record
//   `judgement: 'correct'` for a learner who touched nothing), a per-learner random order (which
//   makes a restored record uninterpretable), a hash-derived permutation, and sorting by
//   identifier.
//
//   THE ABSENT `maxItems`. It reads exactly like a missing validation, and the first thing a
//   well-meaning editor does with a missing validation is add one. The argument is a MEASUREMENT
//   — the record's cost is per CHARACTER and not per item, so a count cap would constrain the
//   wrong variable and would admit twelve items with 300-character identifiers (3,649 bytes) while
//   refusing two hundred with 8-character ones (2,213). Deleting that paragraph deletes the only
//   record that the numbers were computed.
//
// So both `$comment` blocks are asserted PRESENT and asserted to be substantial, and their length
// floors are the whole of the check. WHAT IS NOT ATTEMPTED IS GRADING THEIR CONTENT: a test that
// asserted an argument were persuasive would be a test asserting a phrasing, which turns every
// honest rewording into a failure and teaches the next author to route around it. Presence and
// weight are checkable; quality is not, and pretending otherwise would be worse than the absence.
//
// ── WHERE THIS WIDGET INVERTS THE SHORT ANSWER RATHER THAN TRANSCRIBING IT ──
//
// **THIS SCHEMA HAS AN ANSWER KEY. IT IS THE `items` ARRAY.** The Short Answer's central assertion
// is that no answer key exists anywhere in its document; that assertion is FALSE here and copying
// it would be asserting a defect. What is asserted instead is the narrower and true claim: there
// is no SEPARATE answer key — no second field stating the target order — because two statements of
// one fact is a widget that has to choose which of the author's two answers to grade against on
// the day they disagree.
//
// The same inversion runs through the author catalog. The Short Answer's copy asserts its help
// text promises no marking. THIS widget's help text MUST say the order typed here is the correct
// one, and must say the learner sees it reversed, in that order — because the shape of the field
// invites exactly one wrong action, and it is unrecoverable: an author who types the SCRAMBLED
// order publishes a question whose answer key is a sequence they invented to look muddled, every
// learner is graded against nonsense, and nothing downstream can detect it. The document
// validates, the widget renders, the scores come back.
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
import { decodeState, encodeStateValue } from '../src/state.js';
import { scoreArrangement } from '../src/score.js';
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
  itemId: 'making-tea',
  prompt: 'Put the steps for making tea into the order they should be carried out.',
  items: [
    { id: 'step-boil', label: 'Boil the water' },
    { id: 'step-pour', label: 'Pour the water over the leaves' },
    { id: 'step-wait', label: 'Wait three minutes' },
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
 * THE JSON EQUIVALENT OF `./strip-comments.js`, and needed here more than anywhere in the
 * repository. `$comment`, `description` and `title` are where this schema states its own rules —
 * including, at length, the starting-arrangement derivation and the reasoning against a
 * `maxItems` — so a scan for a forbidden word over the raw text matches the argument and reports
 * the document as violating the rule it documents. Measured while this file was written: the
 * whole document is 13,424 characters and its declarations are 871 of them.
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
 * A SET RATHER THAN A SEARCH. "No property called `answerKey`" is one claim; "these are all the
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
 * The tokens a SECOND, separate answer key would arrive under.
 *
 * THE LIST IS THIS WIDGET'S AND NOT THE SHORT ANSWER'S, AND THE DIFFERENCE IS THE WHOLE POINT. Its
 * copy scans for an answer key of any kind, because it must not have one. This widget HAS one —
 * the declared order of `items` — so a scan for "any answer key" would report the design as a
 * defect. What is forbidden is a SECOND statement of the same fact: an explicit target order, a
 * per-item correct position, or a solution field. Two statements of one fact is a widget that has
 * to choose which of the author's two answers to grade against on the day they disagree.
 *
 * A bare `key` and a bare `order` ARE DELIBERATELY NOT IN THIS LIST. `order` is a legitimate
 * `x-grout` member — every field in this document has one — so scanning for it would report the
 * form's own layout metadata as an answer key, and a rule that calls the correct implementation a
 * violation is a rule the next reader deletes along with the tokens that do work.
 *
 * @type {ReadonlyArray<string>}
 */
const SECOND_ANSWER_KEY_TOKENS = Object.freeze([
  'answerKey',
  'answers',
  'correctOrder',
  'targetOrder',
  'startingOrder',
  'initialOrder',
  'solution',
  'position',
  'correct',
  'isCorrect',
  'score',
  'weight',
  'grade',
  'judgement',
  'judgment',
]);

const declared = annotations(schema);

describe('form schema — the published ordering document', () => {
  it('was parsed, and the annotation walk found every field', () => {
    // Anti-vacuity, first and unconditionally. Several assertions below are absences — no second
    // answer key, no item cap, no orphan catalog entry, no unknown field type, no `format`
    // keyword — and an empty parse satisfies all of them at once.
    expect(schema.configVersion).toBe(1);
    expect(Object.keys(schema.properties)).toEqual(['itemId', 'prompt', 'items']);
    expect(Object.keys(schema.properties.items.items.properties)).toEqual(['id', 'label']);
    // Five: three at the top level and two inside each item. The nested pair is what makes this
    // the first schema in the line with a `repeat` field.
    expect(declared).toHaveLength(5);
  });

  it('passes the meta-schema, the forbidden-keyword walk, and compilation', () => {
    const result = verifyFormSchema(schema);
    // Problems are surfaced rather than counted: a failure here should say which pointer and
    // which requirement, not `false !== true`.
    expect(result.ok ? [] : result.problems).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('carries the answer key AS the item list, and no second statement of it anywhere', () => {
    // THE INVERSION OF THE SHORT ANSWER'S CENTRAL CASE. That widget must have no answer key at
    // all. This one has exactly one, and it is the field the author fills in — so what is scanned
    // for is a SECOND one.
    //
    // SCANNED OVER THE ANNOTATION-STRIPPED DOCUMENT, which is the JSON form of the same discipline
    // `strip-comments.js` exists for. A raw substring scan would match this schema's own argument,
    // which is 93.5% of its text and which uses the words `correct`, `target order` and `starting
    // arrangement` throughout precisely in order to explain why there is no field for them.
    //
    // Everything except the annotation keys is kept, so a key hidden in a `default`, an `enum` or
    // a `const` is still caught — an answer key that lived in a default value would be an answer
    // key a studio pre-filled.
    const bare = JSON.stringify(withoutAnnotations(schema));
    for (const named of SECOND_ANSWER_KEY_TOKENS) {
      expect(bare, `${named} must not appear in the schema's declarations`).not.toContain(named);
    }
    // And the same claim stated as a property walk, because the substring scan above is satisfied
    // by a document with no properties in it at all. The key IS this list, so the list is here.
    expect(declaredPropertyNames(schema).sort()).toEqual(
      ['id', 'itemId', 'items', 'label', 'prompt'].sort(),
    );
  });

  it('carries no cap on how many items an ordering may have, in any keyword or annotation', () => {
    // THE ABSENCE, AND IT READS EXACTLY LIKE A MISSING VALIDATION — which is why the argument for
    // it is asserted separately below. `minItems: 2` is present and is a floor about MEANING;
    // there is no ceiling, and there must not be one, because a count cap would constrain the
    // wrong variable: this record's cost is per CHARACTER of an identifier, not per item.
    //
    // ASSERTED OVER THE RAW TEXT AS WELL AS THE PARSED DOCUMENT for the JSON-quoted spellings, so
    // one added inside a `default` or an `enum` is caught too.
    const bare = JSON.stringify(withoutAnnotations(schema));
    for (const named of ['maxItems', 'maxLength', 'maximum', 'exclusiveMaximum', 'maxProperties']) {
      expect(bare, `${named} must not appear in the schema's declarations`).not.toContain(named);
      expect(SCHEMA_TEXT, `${named} must not be declared`).not.toContain(`"${named}"`);
    }
    // The floor IS present, so this is not satisfied by a schema with no item constraints at all.
    expect(schema.properties.items.minItems).toBe(2);
    // And no annotation smuggles a ceiling in under a name of its own.
    for (const { pointer, annotation } of declared) {
      for (const key of Object.keys(annotation)) {
        expect(`${pointer} → ${key}`, 'no annotation may carry a limit').not.toMatch(
          /max|limit|cap|truncat/i,
        );
      }
    }
  });

  it('argues the starting arrangement in the document `$comment`, and substantially', () => {
    // THE FIRST OF THE TWO CASES THIS FILE OWES, AND IT IS UNUSUAL ON PURPOSE. The meta-schema
    // validates this document's shape and cannot check that a decision was argued; D-10 is what
    // requires it. This decision is invisible in every declaration — no keyword expresses "render
    // the reverse of this list", and an author filling in the form cannot deduce it — so the
    // `$comment` is the only place the fact exists.
    //
    // PRESENCE AND WEIGHT ARE ASSERTED; CONTENT IS NOT GRADED. A test asserting the argument were
    // persuasive would be a test asserting a phrasing — every honest rewording becomes a failure,
    // and the next author routes around the test rather than through it. The floor is set well
    // below the current length (3,548 characters as this was written) so a rewrite has room, and
    // well above a sentence so a deletion-by-summary fails.
    const argument = schema.$comment;
    expect(argument).toBeTypeOf('string');
    expect(argument.length).toBeGreaterThan(1500);
    // The decision and at least one rejected alternative are both named, so a comment that stated
    // the rule and dropped the reasoning fails. Matched on the words the document itself uses.
    expect(argument).toMatch(/revers/i);
    expect(argument).toMatch(/random/i);
    // And the consequence that decides it — a learner who did nothing scoring as correct — which
    // is the fact somebody removing this paragraph would be removing.
    expect(argument).toMatch(/judgement|correct/i);
  });

  it('argues the absent item cap in the items `$comment`, with the measurement intact', () => {
    // THE SECOND CASE THIS FILE OWES. It reads as a missing validation, and the first thing a
    // well-meaning editor does with a missing validation is add one — so the reason has to be
    // findable beside the field, and it has to survive as a MEASUREMENT rather than as an
    // opinion. Length floor again, well below the current 3,500 characters.
    const argument = schema.properties.items.$comment;
    expect(argument).toBeTypeOf('string');
    expect(argument.length).toBeGreaterThan(1500);
    expect(argument).toMatch(/maxItems/);
    // The floor is argued too, and separately, because a comment that argued the ceiling away and
    // left `minItems: 2` unexplained would leave the next reader to guess at the number.
    expect(argument).toMatch(/minItems/);
    // And the argument reaches for a number outside itself, which is the difference between a
    // measurement and a preference. `06-state.md` §5's budget is what the calculation is against.
    expect(argument).toMatch(/4096|budget/i);
    expect(argument).toMatch(/06-state\.md|byte/i);
  });

  it('documents the declared order as the target order, beside the field it is about', () => {
    // THE THIRD THING THE ARGUMENT HAS TO SAY, and it is the one an author acts on. A schema where
    // "the order you type is the answer" is implicit is a schema an author fills in wrongly, and
    // the wrong filling is undetectable: they type the SCRAMBLED order believing they are laying
    // out what the learner will see, and publish a question whose key is a sequence they invented
    // to look muddled.
    const argument = schema.properties.items.$comment;
    expect(argument).toMatch(/target order/i);
    expect(argument).toMatch(/no separate answer key|there is no separate answer key/i);
  });

  it('would notice either argument being summarised away', () => {
    // ANTI-VACUITY FOR THE THREE CASES ABOVE. Every assertion in them has the form "this string is
    // long enough and contains these words", which a checker comparing against nothing satisfies.
    // Both `$comment` blocks are damaged, separately, so a failure names which one stopped
    // carrying its argument.
    const summarisedDocument = { ...schema, $comment: 'Items render reversed. No item cap.' };
    expect(summarisedDocument.$comment.length).toBeLessThan(1500);

    const halfArgued = schema.$comment.replace(/A PER-LEARNER RANDOM[\s\S]*$/, '');
    expect(halfArgued.length).toBeLessThan(schema.$comment.length);
    expect(halfArgued).not.toMatch(/random/i);

    const capUnargued = schema.properties.items.$comment.replace(/NO `maxItems`[\s\S]*$/, '');
    expect(capUnargued.length).toBeLessThan(schema.properties.items.$comment.length);
    expect(capUnargued).not.toMatch(/maxItems/);
  });

  it('puts the prompt in the block Markdown tier and every identifier and label in neither', () => {
    // Getting the label wrong is invisible until an author writes one with structure in it. THE
    // LABEL IS DELIBERATELY NOT A MARKDOWN FIELD, and the reason is this widget's own: every row
    // is a control carrying two more controls, and a control's accessible name is computed from
    // its contents — so the block tier would let an author put a heading and a list inside a name
    // a screen reader announces as one run-on string, once per row, on every focus move through
    // the list.
    expect(schema.properties.prompt['x-grout'].field).toBe('markdown');
    expect(schema.properties.itemId['x-grout'].field).toBe('string');
    expect(schema.properties.items['x-grout'].field).toBe('repeat');
    expect(schema.properties.items.items.properties.id['x-grout'].field).toBe('string');
    expect(schema.properties.items.items.properties.label['x-grout'].field).toBe('string');
  });

  it('closes additional properties in every object subschema, including the item', () => {
    // TELEMETRY-022: a name-shaped property travelling from authored content into telemetry.
    //
    // ON THIS WIDGET THE CLAUSE HAS TO HOLD AT TWO LEVELS AND THE INNER ONE MATTERS MORE, which is
    // this package's own departure. The payload's `response` is an ARRAY of item identifiers
    // rather than one of them, so a stray property inside an item would travel once per item — a
    // learner's name attached to every step of every ordering question in the report.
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
    // Both levels named, so the walk is not satisfied by a document with one object in it.
    expect(schema.additionalProperties).toBe(false);
    expect(schema.properties.items.items.additionalProperties).toBe(false);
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

  it('orders the fields as the author reads them, at both levels', () => {
    // The numbers are the assertion, not merely their presence. Identifier, question, list; and
    // inside an item, identifier then wording — which is the order the help text depends on,
    // because the label's description explains that rewording is safe and renaming the id is not.
    expect(schema.properties.itemId['x-grout'].order).toBe(10);
    expect(schema.properties.prompt['x-grout'].order).toBe(20);
    expect(schema.properties.items['x-grout'].order).toBe(30);
    expect(schema.properties.items.items.properties.id['x-grout'].order).toBe(10);
    expect(schema.properties.items.items.properties.label['x-grout'].order).toBe(20);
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
    // THE TWO REQUIREMENT IDS ARE READ OUT OF `FORBIDDEN_KEYWORDS` rather than typed here — a test
    // restating a requirement id is a second copy of it, and the copy is the one that goes stale.
    //
    // `pattern` (FORM-041) is the one an author of an identifier field reaches for, and on this
    // widget it is the keyword a per-item ANSWER FIELD would have needed. `$dynamicRef`
    // (FORM-019) is the one somebody factoring the item subschema out would reach for, and this is
    // the first schema in the line with a nested object worth factoring — so the temptation is
    // real here rather than hypothetical.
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

  it('imports the gate and never the code-generating validator (D-11)', () => {
    // THE SECOND LOCK ON THE DOOR `gate:boundary-depcruise` already holds shut, and it costs
    // nothing. `browser-tier-must-not-import-code-generating-validator` names `^widgets/` with no
    // carve-out for tests, which is correct: a widget is the artifact loaded into a
    // CSP-constrained LMS iframe. Asserted over this file's own text, so an `ajv` import added
    // here fails in the second rather than at the gate.
    const own = readFileSync(fileURLToPath(import.meta.url), 'utf8');
    expect(own).not.toMatch(/from ['"]ajv/);
    expect(own).toContain("from '@webnubs/form-schema'");
  });

  it('resolves every label and description against the author catalog', () => {
    // FORM-027 makes these catalog KEYS, and FORM-031's third tier renders an unresolved key
    // verbatim — correct behaviour, and a studio form reading `ordering.items.label` is not what a
    // demonstration should show.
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
    // This is the shape claim: every label and description is dotted, namespaced to this widget,
    // and carries no whitespace — which is what a translator's tooling groups on.
    const shapes = declared.flatMap(({ pointer, annotation }) =>
      [annotation.label, annotation.description]
        .filter((key) => typeof key === 'string')
        .filter((key) => !/^ordering\.[a-z][\w.]*$/i.test(key) || /\s/.test(key))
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
    // PREFIX — both are `ordering.` — so the file separation is doing less work than it looks like
    // it is, and this case is doing more.
    const authorKeys = Object.keys(authorCatalog).filter((key) => !key.startsWith('//'));
    const learnerKeys = Object.keys(learnerCatalog).filter((key) => !key.startsWith('//'));
    expect(authorKeys.length).toBeGreaterThan(0);
    expect(learnerKeys.length).toBeGreaterThan(0);
    expect(authorKeys.filter((key) => learnerKeys.includes(key))).toEqual([]);
  });

  it('tells the author the order they type IS the answer, and that the learner sees it reversed', () => {
    // THE INVERSION OF THE SHORT ANSWER'S "PROMISES NO MARKING" CASE, AND IT IS THE ONE HELP
    // STRING IN THIS REPOSITORY THAT HAS TO PREVENT A SPECIFIC PUBLISHED MISTAKE RATHER THAN
    // DESCRIBE A FIELD.
    //
    // Without it the shape of the field invites exactly one wrong action: an author types the
    // SCRAMBLED order, believing they are laying out what the learner will see, and publishes a
    // question whose answer key is a sequence they made up to look muddled. The document
    // validates, the widget renders, the scores come back, and every learner is graded against
    // nonsense. Nothing downstream can detect it.
    //
    // BOTH HALVES ARE REQUIRED AND THE ORDER MATTERS, which is why they are asserted separately.
    // An author who reads only the first half has learned the more dangerous half.
    const description = authorCatalog['ordering.items.description'];
    expect(description).toBeTypeOf('string');
    expect(description.toLowerCase()).toContain('correct');
    expect(description.toLowerCase()).toMatch(/revers/);
    expect(description.toLowerCase().indexOf('correct')).toBeLessThan(
      description.toLowerCase().indexOf('revers'),
    );
    // The label carries the same fact, because a label is read and a description often is not.
    expect(authorCatalog['ordering.items.label'].toLowerCase()).toContain('correct order');
  });

  it('warns the author that renaming an item id discards saved arrangements', () => {
    // THE PAIRING NO EARLIER WIDGET'S CATALOG HAS HAD TO MAKE. On the Rating, changing a point's
    // id orphans one stored selection. Here `src/state.js` discards a whole record that names an
    // item the content no longer has — so an author tidying their identifiers between terms
    // clears every learner's saved work, silently, and would have no way to know. The complement
    // is asserted too: rewording the label is SAFE, because responses are recorded against the id.
    const description = authorCatalog['ordering.item.label.description'];
    expect(description).toBeTypeOf('string');
    expect(description.toLowerCase()).toMatch(/reword|rewrite/);
    expect(description.toLowerCase()).toMatch(/item id|the id/);
    expect(description.toLowerCase()).toMatch(/discard/);
  });

  it('mentions no upper bound on the item count anywhere in the help text', () => {
    // The catalog counterpart of the absent `maxItems`. A description hinting at a ceiling would
    // be a limit an author obeys and nothing enforces — worse than either having the limit or not
    // having it, because the author is constrained by a number no validator would have applied.
    // It recommends no length either: how many steps a sequence should have is a pedagogical
    // judgement, and a number here would be this project's editorial preference wearing the
    // costume of guidance.
    const copy = Object.entries(authorCatalog)
      .filter(([key]) => !key.startsWith('//'))
      .map(([, value]) => String(value))
      .join(' ');
    expect(copy.length).toBeGreaterThan(0);
    expect(copy.toLowerCase()).not.toMatch(/at most|no more than|maximum of|up to \d+/);
    // The floor IS stated, because it is enforced and an author who hits it should know why.
    expect(copy.toLowerCase()).toContain('at least two');
  });
});

describe('the install gate refuses a deliberately defective copy', () => {
  // Each case names the rule that must reject it. Without these, every `ok: true` above is
  // equally consistent with a gate that accepts anything at all.

  it('accepts the real document first, so every refusal below is a discrimination', () => {
    expect(verifyFormSchema(copy()).ok).toBe(true);
  });

  it('refuses a forbidden dynamic reference keyword, naming FORM-019', () => {
    // Written at the ITEM subschema, which is where somebody factoring this document would put
    // it — this is the first schema in the line with a nested object worth factoring out.
    const tampered = copy();
    tampered.properties.items.items.$dynamicRef = '#item';

    const result = verifyFormSchema(tampered);
    expect(result.ok).toBe(false);
    expect(result.problems.some((problem) => problem.message.includes('FORM-019'))).toBe(true);
    expect(result.problems.some((problem) => problem.message.includes('$dynamicRef'))).toBe(true);
  });

  it('refuses a `pattern` constraint, naming FORM-041', () => {
    // The keyword an author of an identifier field reaches for. The render-time validator compiles
    // the expression from the widget's own string and runs it on every revalidation, and a field
    // already carrying an error is revalidated on every keystroke — so one whose backtracking is
    // catastrophic stops the authoring tool rather than rejecting a value. The tampered value is a
    // catastrophic pattern rather than an arbitrary one, so the case carries the reason as well as
    // the rule.
    const tampered = copy();
    tampered.properties.items.items.properties.id.pattern = '^(a+)+$';

    const result = verifyFormSchema(tampered);
    expect(result.ok).toBe(false);
    expect(result.problems.some((problem) => problem.message.includes('FORM-041'))).toBe(true);
    expect(result.problems.some((problem) => problem.message.includes('pattern'))).toBe(true);
  });

  it('refuses a field type outside the closed set', () => {
    // `ordering` is the plausible one: a widget author inventing a field type named after their
    // own item kind is what happens the first time the closed set does not have what they want,
    // and `repeat` plus a per-item `string` is not obviously the shape somebody reaches for when
    // what they mean is "a sortable list".
    const tampered = copy();
    tampered.properties.items['x-grout'].field = 'ordering';
    expect(FIELD_TYPES).not.toContain('ordering');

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
    delete tampered.properties.items.items.properties.label['x-grout'].field;

    const result = verifyFormSchema(tampered);
    expect(result.ok).toBe(false);
    expect(
      result.problems.some(
        (problem) =>
          problem.instancePath.includes('/properties/label/x-grout') &&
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
    tampered.properties.items.items.properties.id.format = 'item-id';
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
    // `minItmes` is structurally invisible to the forbidden-keyword walk and to the meta-schema —
    // it is just an unknown member. Only compiling the document as a schema under strict checking
    // catches it, and that stage is the one FORM-005 is about. On this schema the misspelling that
    // matters is the item floor: a `minItmes` where `minItems` was meant admits a one-item list,
    // which has exactly one arrangement, cannot be got wrong, and makes `src/score.js` divide by a
    // maximum-inversion count of zero.
    const tampered = copy();
    tampered.properties.items.minItmes = 2;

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

  it('refuses an empty prompt, which is a list with no question above it', () => {
    const result = validate(question({ prompt: '' }), schema, ENVELOPE);
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('minLength');
  });

  it('refuses a one-item list, which has no order to get right', () => {
    // THE FLOOR, DRIVEN. A list of one has exactly one arrangement, the learner cannot be wrong,
    // and `src/score.js` would be dividing by a maximum-inversion count of zero. `minItems: 2` is
    // what makes that module's degenerate branch unreachable through the install gate — which is
    // why the branch's own docstring names this keyword.
    const result = validate(
      question({ items: [{ id: 'step-boil', label: 'Boil the water' }] }),
      schema,
      ENVELOPE,
    );
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('minItems');
  });

  it('refuses an empty list, which is the same rule at its other end', () => {
    const result = validate(question({ items: [] }), schema, ENVELOPE);
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('minItems');
  });

  it('accepts a two-item list, because the floor is about MEANING and not about difficulty', () => {
    // The boundary from the permitted side, and the reason is worth a case rather than a comment.
    // A two-item list has exactly two arrangements, so a learner who guesses is right half the
    // time — and it is admitted anyway, on the same terms the Rating admits a two-point scale.
    // "Is this a good question" is a pedagogical judgement, and refusing it here would be this
    // project taking a position it has no business taking through a validation error.
    const result = validate(
      question({
        items: [
          { id: 'step-boil', label: 'Boil the water' },
          { id: 'step-pour', label: 'Pour it' },
        ],
      }),
      schema,
      ENVELOPE,
    );
    expect(result.errors.map((error) => error.keyword)).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it('accepts a list of two hundred items, because no ceiling is declared', () => {
    // THE COMPLEMENT OF THE ABSENCE, and it is what proves the missing cap is a decision rather
    // than an omission. A future edit that added a `maxItems` fails here, which is beside the
    // `$comment` where the argument for not having one is written down.
    //
    // Two hundred is the number the measurement in that `$comment` names: at an 8-character
    // identifier the record costs 2,213 bytes, comfortably inside `06-state.md` §5's 4,096-byte
    // whole-attempt budget — while twelve items with 300-character identifiers cost 3,649. A
    // `maxItems` of twenty would admit the second and refuse the first, backwards by 1,436 bytes,
    // which is the whole argument for constraining nothing.
    const many = Array.from({ length: 200 }, (_, index) => ({
      id: `step-${index}`,
      label: `Step number ${index}`,
    }));
    const result = validate(question({ items: many }), schema, ENVELOPE);
    expect(result.errors.map((error) => error.keyword)).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it('refuses a name-shaped property nobody declared, at the top level', () => {
    const result = validate(question({ learnerName: 'Ada' }), schema, ENVELOPE);
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('additionalProperties');
  });

  it('refuses a name-shaped property inside an ITEM, which would travel once per item', () => {
    // THE LEVEL THAT MATTERS MORE ON THIS WIDGET. The payload's `response` is an array of item
    // identifiers, so a stray property inside an item is a property attached to every step of
    // every ordering question in the report rather than once to the question.
    const result = validate(
      question({
        items: [
          { id: 'step-boil', label: 'Boil the water', addedBy: 'Ada' },
          { id: 'step-pour', label: 'Pour it' },
        ],
      }),
      schema,
      ENVELOPE,
    );
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('additionalProperties');
  });

  it('refuses a SECOND answer key smuggled onto the question', () => {
    // The inversion, driven at the tier that would have to honour it. An author — or a migration
    // from another system, which is where this really arrives — writing `correctOrder` gets a
    // refusal rather than a field this widget silently ignores. The difference is between a
    // question with one answer key and one that LOOKS like it has a different key from the one
    // being graded against, which is worse by a wide margin: the author believes their sequence is
    // in force, and every learner is graded against the other one.
    for (const smuggled of [
      { correctOrder: ['step-boil', 'step-pour', 'step-wait'] },
      { answerKey: ['step-boil'] },
      { solution: 'step-boil,step-pour' },
    ]) {
      const result = validate(question(smuggled), schema, ENVELOPE);
      expect(result.valid, JSON.stringify(smuggled)).toBe(false);
      expect(result.errors.map((error) => error.keyword)).toContain('additionalProperties');
    }
  });

  it('refuses an author-supplied starting order, which is the remaining option the $comment names', () => {
    // THE ALTERNATIVE THE DOCUMENT CONSIDERED AND DID NOT ADD, driven rather than quoted. It would
    // be a second array required to be a permutation of the first, and NO KEYWORD IN THIS DIALECT
    // CAN EXPRESS THAT CONSTRAINT — so the check would be widget code run against author content,
    // producing a fourth render state and a message an author has to be taught to read. That is a
    // feature needing its own argument, not a default this revision should assume, and until it
    // has one the field is refused rather than ignored.
    for (const smuggled of [
      { startingOrder: ['step-wait', 'step-pour', 'step-boil'] },
      { shuffle: true },
      { randomise: true },
    ]) {
      const result = validate(question(smuggled), schema, ENVELOPE);
      expect(result.valid, JSON.stringify(smuggled)).toBe(false);
      expect(result.errors.map((error) => error.keyword)).toContain('additionalProperties');
    }
  });

  it('refuses an item with an empty identifier or an empty label', () => {
    // An empty identifier cannot be told apart from another empty one, and an arrangement with two
    // of them is a permutation this widget's codec refuses. An empty LABEL is a thing to be put in
    // order with nothing to tell it apart from its neighbour, which is a question no learner can
    // answer and no report can explain.
    for (const broken of [
      { id: '', label: 'Boil the water' },
      { id: 'step-boil', label: '' },
    ]) {
      const result = validate(
        question({ items: [broken, { id: 'step-pour', label: 'Pour it' }] }),
        schema,
        ENVELOPE,
      );
      expect(result.valid, JSON.stringify(broken)).toBe(false);
      expect(result.errors.map((error) => error.keyword)).toContain('minLength');
    }
  });

  it('refuses an item that is a bare string rather than an object', () => {
    // The shape a migration from a simpler format produces: a list of labels with no identifiers.
    // It is refused rather than adapted, because identifiers are what travel (TELEMETRY-022) and a
    // widget that invented them would produce a report where every response is its own item.
    const result = validate(question({ items: ['Boil the water', 'Pour it'] }), schema, ENVELOPE);
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('type');
  });

  it('refuses a non-string prompt, which is the malformed shape the error notice claims', () => {
    // The counterpart of the notice `index.js` renders. An invalid configuration renders the
    // notice and NO LIST AT ALL, which matters more here than on any earlier widget: six steps
    // rendered as the four that happened to validate look exactly like a four-step sequence
    // somebody meant to publish, so the learner arranges them correctly and is graded against a
    // question nobody wrote.
    const result = validate(question({ prompt: ['a', 'question'] }), schema, ENVELOPE);
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('type');
  });

  it('accepts duplicate item identifiers, which no keyword in this dialect can refuse', () => {
    // THE HONEST LIMIT OF THIS TIER, ASSERTED SO IT IS NOT MISTAKEN FOR COVERAGE. `uniqueItems`
    // compares whole array members, so two items sharing an `id` and differing in `label` are
    // distinct members and no keyword in this dialect refuses them. A document like that INSTALLS
    // AND VALIDATES.
    //
    // ── THIS CASE USED TO NAME THE WRONG REMEDY, AND THE CORRECTION IS THE POINT ──
    //
    // It said the gap was "caught" by `src/state.js`, which discards a record naming a duplicate,
    // and `src/score.js`, which drops the repeat before counting. NEITHER CATCHES IT. Measured:
    //
    //   decodeState(encodeStateValue(['b','a','a']), ['a','a','b'])
    //     → {discarded: true, reason: 'duplicate-item'}
    //   scoreArrangement(['a','a','b'], ['a','a','b'])
    //     → 1, having collapsed two items into one
    //
    // The first is not a catch, it is the DEFECT: a learner's arrangement is thrown away on every
    // restore, so their work never survives a reload — and the reason reported is one
    // `src/state.js` documents as a statement about the RECORD that does not depend on the content
    // at all, which sends an operator hunting a corrupt record while the fault is the author's.
    // The second is a silent miscount. Calling those a guarantee is how a real defect kept a green
    // test beside it.
    //
    // WHAT ACTUALLY REFUSES IT IS `hasDuplicateItemIds` IN `src/index.js`, folded into the verdict
    // `isValidConfig` returns, so the render, the submit and the restore cannot disagree. Content
    // with a repeated identifier renders the packaging notice and no list, which is asserted in
    // `test/browser/notices.test.js`. That is where `FORM-041`'s own remedy puts a constraint a
    // schema cannot carry: in the widget's code, where it is reviewed as code.
    const result = validate(
      question({
        items: [
          { id: 'step-boil', label: 'Boil the water' },
          { id: 'step-boil', label: 'Boil it again' },
        ],
      }),
      schema,
      ENVELOPE,
    );
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('records the two measurements the widget-side refusal was decided on', () => {
    // EXECUTABLE, BECAUSE AN ARGUMENT NOBODY CAN RE-RUN IS AN ARGUMENT SOMEBODY DELETES. The case
    // above says what duplicate identifiers do downstream; these two lines are that claim, run.
    // If either ever stops being true, the refusal above is guarding against something that no
    // longer happens and the next reader deserves to be told so here rather than to discover it.
    expect(decodeState(encodeStateValue(['b', 'a', 'a']), ['a', 'a', 'b'])).toEqual({
      restored: false,
      discarded: true,
      value: null,
      reason: 'duplicate-item',
    });
    // Three items in, three identical items back, and a perfect score — computed over two.
    expect(scoreArrangement(['a', 'a', 'b'], ['a', 'a', 'b'])).toBe(1);
  });
});

describe('the widget names itself', () => {
  it('through a catalog key at the root of its form schema (FORM-042)', () => {
    expect(schema['x-grout']).toEqual({ name: expect.any(String) });
    expect(authorCatalog[schema['x-grout'].name]).toBe('Ordering');
  });
});
