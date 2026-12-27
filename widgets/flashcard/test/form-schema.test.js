// The deck's form schema, checked against the install gate, against its own author
// catalog, and — for the one constraint this widget's accessibility claim rests on —
// against the render-time validator that will actually enforce it.
//
// THIS SCHEMA IS THE ONE THAT PUSHES ON THE FORM LIBRARY ON PURPOSE. It carries a
// repeatable group, BOTH Markdown tiers inside a single item, and an asset reference in
// a nesting position nothing in this repository has rendered before. Each of those is a
// place where a form schema can be well-formed, install cleanly, and behave differently
// from what it appears to say, so each is asserted rather than assumed.
//
// THE ANTI-VACUITY BLOCK IS THE LOAD-BEARING HALF AND IT IS NOT OPTIONAL. `ok: true` from
// a gate is equally consistent with a gate that is running and a gate that accepts
// everything, and the second is indistinguishable from the first until a widget nobody
// reviewed installs cleanly. So every refusal below is manufactured: a copy of THIS
// document with exactly one defect introduced, asserted to be refused, and asserted to be
// refused FOR THE NAMED REASON rather than merely to produce a non-zero error count. A
// case that failed for an unrelated reason — a typo in the fixture — would otherwise pass
// while proving nothing about the rule it is named for.
//
// THE INSTALL TIER IS REACHED THROUGH `@webnubs/form-schema` AND NEVER THROUGH AJV
// DIRECTLY. `.dependency-cruiser.cjs`'s `browser-tier-must-not-import-code-generating-validator`
// names `^widgets/` in its `from` with no carve-out for tests, and that is correct: a
// widget is the artifact loaded into a CSP-constrained LMS iframe, so it is the tier where
// an Ajv edge does the most damage. This file imports the GATE and not the validator, and
// the Ajv edge stays inside the package that owns the install tier.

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

/** The one attributed asset every image case below points at (ENVELOPE-030). */
const ATTRIBUTED = 'https://cdn.example.org/img/anatomy.png';

/** The envelope `metadata` the asset-reference constraint joins against (FORM-025). */
const ENVELOPE = Object.freeze({
  metadata: {
    title: 'A deck',
    assets: [{ source: ATTRIBUTED, license: 'CC-BY-4.0', author: 'A. Person' }],
  },
});

/** @param {object} [overrides] */
const card = (overrides = {}) => ({
  front: 'What is the **stapes**?',
  back: 'The smallest bone in the human body.\n\n- It sits in the middle ear.\n- It is about 3mm long.',
  ...overrides,
});

/** A deck that must validate, so every refusal below is a discrimination. */
const deck = (...cards) => ({ cards: cards.length > 0 ? cards : [card()] });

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

const declared = annotations(schema);

describe('the published deck schema', () => {
  it('was parsed, and the annotation walk found every field', () => {
    // Anti-vacuity, first and unconditionally. Several assertions below are absences —
    // no orphan key, no unknown field type, no format keyword — and an empty parse
    // satisfies all of them at once.
    expect(schema.configVersion).toBe(1);
    expect(Object.keys(schema.properties)).toEqual(['cards', 'frontLabel', 'backLabel']);
    // Twelve: the deck's repeat group, the five fields inside one card, the address inside each
    // of the two recordings, the address and the description inside the image, and the two
    // side names.
    expect(declared).toHaveLength(12);
  });

  it('passes the meta-schema, the forbidden-keyword walk, and compilation', () => {
    const result = verifyFormSchema(schema);
    // Problems are surfaced rather than counted: a failure here should say which pointer
    // and which requirement, not `false !== true`.
    expect(result.ok ? [] : result.problems).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('is a repeat with a floor of one card and deliberately no ceiling', () => {
    // `minItems` makes the empty deck a caught authoring error; the widget still renders
    // the empty state, because content reaches a renderer by routes that never passed an
    // install gate. THE ABSENT `maxItems` IS ASSERTED, not merely unwritten: one card is
    // on screen at any deck size, so the runtime cost of deck size is constant, and a cap
    // added later would be a number no author could be given a reason for.
    const cards = schema.properties.cards;
    expect(cards.type).toBe('array');
    expect(cards.minItems).toBe(1);
    expect(cards.maxItems).toBeUndefined();
    expect(cards['x-grout'].field).toBe('repeat');
  });

  it('exercises both Markdown tiers and a nested asset reference in one card', () => {
    // This is WIDG-02's whole request, asserted as a property of the document rather than
    // narrated in a comment. Getting the two tiers the wrong way round is invisible until
    // an author puts a heading on a card front.
    const properties = schema.properties.cards.items.properties;
    expect(properties.front['x-grout'].field).toBe('markdown-inline');
    expect(properties.back['x-grout'].field).toBe('markdown');
    expect(properties.image['x-grout'].field).toBe('asset-ref');
    // The asset reference is INSIDE the repeat item, not beside it at deck level.
    expect(schema.properties.image).toBeUndefined();
  });

  it('makes the image description required once there is an image, inside the image itself', () => {
    const items = schema.properties.cards.items;
    // The description is a member of the image (FORM-064) and required there, so it is
    // required exactly when a card has an image. No conditional beside the fields says so.
    expect(items.properties.image.required).toEqual(['src', 'alt']);
    expect(items.properties.image.properties.alt.minLength).toBe(1);
    expect(items.properties.image['x-grout'].accept).toEqual(['image/*']);
    expect(items.dependentSchemas).toBeUndefined();
    expect(items.properties.alt).toBeUndefined();
    // The image itself stays optional.
    expect(items.required).toEqual(['front', 'back']);
  });

  it('gives a card no id: nothing reads one, and learner state is a card index', () => {
    const items = schema.properties.cards.items;
    expect(items.properties).not.toHaveProperty('id');
    expect(items.required).not.toContain('id');
  });

  it('refuses a card that still carries an id, because items are closed', () => {
    const deck = { cards: [{ id: 'c1', front: 'Front', back: 'Back' }] };
    expect(validate(deck, schema).valid).toBe(false);
  });

  it('accepts a deck of cards with only a front and a back', () => {
    const deck = { cards: [{ front: 'Front', back: 'Back' }] };
    expect(
      validate(deck, schema).errors.map((error) => `${error.instancePath} ${error.keyword}`),
    ).toEqual([]);
  });

  it('closes additional properties in every object subschema', () => {
    // A name-shaped property travelling from authored content into telemetry.
    // Walked rather than spot-checked, because the branch that gets missed is the one
    // nobody thought to name.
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

  it('draws every field type from the closed set, which is imported and not restated', () => {
    const unknown = declared
      .filter(({ annotation }) => !FIELD_TYPES.includes(annotation.field))
      .map(({ pointer, annotation }) => `${pointer} → ${annotation.field}`);
    expect(unknown).toEqual([]);
  });

  it('expresses no constraint through the `format` keyword', () => {
    // FORM-017, FORM-018: declarative constraints go through the widget vocabulary
    // extension. Asserted over the RAW TEXT rather than the parsed object, so a `format`
    // added inside a `$comment` or a `default` is caught too.
    expect(SCHEMA_TEXT).not.toContain('"format"');
  });

  it('resolves every label and description against the author catalog', () => {
    // FORM-027 makes these catalog KEYS, and FORM-031's third tier renders an unresolved
    // key verbatim — correct behaviour, and a studio form reading `flashcard.cards.label`
    // is not what a demonstration should show.
    const missing = declared.flatMap(({ pointer, annotation }) =>
      [annotation.label, annotation.description]
        .filter((key) => typeof key === 'string')
        .filter((key) => typeof authorCatalog[key] !== 'string' || authorCatalog[key] === '')
        .map((key) => `${pointer} → ${key}`),
    );
    expect(missing).toEqual([]);
  });

  it('carries no catalog entry no annotation asks for', () => {
    // The other direction, and it is the half nobody checks. A stale key is a string a
    // translator is asked to translate for a field that no longer exists.
    const asked = new Set([
      schema['x-grout'].name,
      ...declared.flatMap(({ annotation }) => [annotation.label, annotation.description]),
    ]);
    const orphans = Object.keys(authorCatalog).filter(
      (key) => !key.startsWith('//') && !asked.has(key),
    );
    expect(orphans).toEqual([]);
  });

  it('shares no key with this widget’s learner catalog', () => {
    // FORM-039 keeps the two stores separate. They are separate FILES already; this is
    // the assertion that they are separate NAMESPACES, which is what stops a later plan
    // "deduplicating" a string that appears in both and thereby making one edit change
    // what a learner reads and what an author reads at once.
    const authorKeys = Object.keys(authorCatalog).filter((key) => !key.startsWith('//'));
    const learnerKeys = Object.keys(learnerCatalog).filter((key) => !key.startsWith('//'));
    expect(authorKeys.length).toBeGreaterThan(0);
    expect(learnerKeys.length).toBeGreaterThan(0);
    expect(authorKeys.filter((key) => learnerKeys.includes(key))).toEqual([]);
  });

  it('reports the inline tier’s flattening without calling it a failure', () => {
    // Phase 3's C-2. Flattening was made explicitly non-normative and explicitly NOT a
    // verdict, and this schema is the first place an author will actually see it happen —
    // `front` is the first inline-tier field in a form that also has a block-tier field
    // two rows below it. A description that called it "not allowed" would contradict the
    // behaviour the author is about to observe.
    const description = authorCatalog['flashcard.card.front.description'];
    expect(description).toBeTypeOf('string');
    expect(/not allowed|invalid|unsupported|forbidden/i.test(description)).toBe(false);
    expect(description).toContain('flattened');
  });

  it('does not repeat the required badge in the image description’s help text', () => {
    // UI-SPEC: `Required` is the studio chrome's badge, and a description that also says
    // "required" reads as a second, differently-worded badge on the same control.
    const description = authorCatalog['flashcard.card.alt.description'];
    expect(/\brequired\b/i.test(description)).toBe(false);
    expect(description).toContain('What the image shows');
  });
});

describe('the install gate refuses a deliberately defective copy', () => {
  // Each case names the rule that must reject it. Without these, every `ok: true` above is
  // equally consistent with a gate that accepts anything at all.

  it('refuses a forbidden dynamic reference keyword, naming FORM-019', () => {
    const tampered = copy();
    tampered.properties.cards.items.properties.front.$dynamicRef = '#card';

    const result = verifyFormSchema(tampered);
    expect(result.ok).toBe(false);
    expect(result.problems.some((problem) => problem.message.includes('FORM-019'))).toBe(true);
    expect(result.problems.some((problem) => problem.message.includes('$dynamicRef'))).toBe(true);
  });

  it('refuses a `pattern` constraint, naming FORM-041', () => {
    // A regular expression is a program the render-time validator compiles from the
    // widget's own string and runs on every keystroke of a field already in error.
    const tampered = copy();
    tampered.properties.cards.items.properties.front.pattern = '^(a+)+$';

    const result = verifyFormSchema(tampered);
    expect(result.ok).toBe(false);
    expect(result.problems.some((problem) => problem.message.includes('FORM-041'))).toBe(true);
    expect(result.problems.some((problem) => problem.message.includes('pattern'))).toBe(true);
  });

  it('refuses a field type outside the closed set of twelve', () => {
    const tampered = copy();
    tampered.properties.cards.items.properties.image['x-grout'].field = 'image';
    expect(FIELD_TYPES).not.toContain('image');

    const result = verifyFormSchema(tampered);
    expect(result.ok).toBe(false);
    // The refusal is attributed to the field annotation rather than to the document at
    // large: an `instancePath` naming some other pointer would mean this case passed for
    // a reason that has nothing to do with the closed set.
    expect(
      result.problems.some(
        (problem) =>
          problem.instancePath.includes('/x-grout/field') &&
          problem.message.includes('equal to one of the allowed values'),
      ),
    ).toBe(true);
  });

  it('refuses a constraint moved onto the `format` keyword', () => {
    // FORM-018: a declarative constraint goes through the widget vocabulary extension.
    // The render-time validator SKIPS a format it does not recognise — it does not error,
    // and the value validates clean — so a constraint written here is one that reads as
    // enforced and is enforced nowhere.
    const tampered = copy();
    tampered.properties.cards.items.properties.front.format = 'card-id';
    expect(IMPLEMENTED_FORMATS).not.toContain('card-id');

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

  it('refuses a misspelled standard keyword, named where it sits', () => {
    // A misspelled keyword is an unknown member, which a validator skips. The keyword walk
    // refuses it by name and location (FORM-045, FORM-046).
    const tampered = copy();
    tampered.properties.cards.mininum = 1;

    const result = verifyFormSchema(tampered);
    expect(result.ok).toBe(false);
    expect(result.problems.some((problem) => problem.message.includes('FORM-045'))).toBe(true);
  });
});

describe('the conditional image description, at the tier that enforces it', () => {
  // The Node-side half of assumption A2. The render-time half — and the parity between
  // them — is in `packages/content-validate/test/parity.test.js`, which is the file that
  // owns the two-tier claim.

  it('accepts a well-formed deck with no image at all', () => {
    // The must-pass case, and it runs first. A validator that refused everything would
    // satisfy every refusal below it perfectly.
    const result = validate(deck(), schema, ENVELOPE);
    expect(result.errors.map((error) => `${error.instancePath} ${error.keyword}`)).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it('accepts author names for the two sides, and a deck with neither', () => {
    // The widget polish (2026-12-14): a vocabulary deck says Term/Definition, a quiz Question/Answer.
    const named = { ...deck(), frontLabel: 'Term', backLabel: 'Definition' };
    expect(validate(named, schema, ENVELOPE).valid).toBe(true);
    expect(validate({ ...deck(), frontLabel: '**Q**' }, schema, ENVELOPE).valid).toBe(true);
    expect(validate(deck(), schema, ENVELOPE).valid).toBe(true);
  });

  it('refuses an empty side name, and one longer than forty characters', () => {
    expect(validate({ ...deck(), frontLabel: '' }, schema, ENVELOPE).valid).toBe(false);
    expect(validate({ ...deck(), backLabel: 'x'.repeat(41) }, schema, ENVELOPE).valid).toBe(false);
    expect(schema.properties.frontLabel['x-grout'].field).toBe('string');
    expect(authorCatalog[schema.properties.frontLabel['x-grout'].label]).toBeTruthy();
    expect(authorCatalog[schema.properties.backLabel['x-grout'].label]).toBeTruthy();
  });

  it('refuses a card carrying an image with no description', () => {
    const result = validate(deck(card({ image: { src: ATTRIBUTED } })), schema, ENVELOPE);
    expect(result.valid).toBe(false);
    // Named, not counted: the keyword and the place prove the refusal came from the image's
    // own required description rather than from some unrelated defect in the fixture.
    expect(result.errors.map((error) => `${error.instancePath} ${error.keyword}`)).toContain(
      '/cards/0/image required',
    );
  });

  it('accepts the same card once a description is written', () => {
    const value = deck(
      card({ image: { src: ATTRIBUTED, alt: 'The three bones of the middle ear.' } }),
    );
    const result = validate(value, schema, ENVELOPE);
    expect(result.errors.map((error) => `${error.instancePath} ${error.keyword}`)).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it('refuses an empty description, which is a different claim from no image', () => {
    // `alt: ''` renders as a decorative image. An author who has typed nothing into the
    // box has not decided the image is decorative.
    const result = validate(deck(card({ image: { src: ATTRIBUTED, alt: '' } })), schema, ENVELOPE);
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('minLength');
  });

  it('refuses a bare address where an image goes, and a description left beside it', () => {
    // What content held before an image became an asset.
    expect(validate(deck(card({ image: ATTRIBUTED })), schema, ENVELOPE).valid).toBe(false);
    const beside = deck(card({ image: { src: ATTRIBUTED, alt: 'A.' }, alt: 'A.' }));
    expect(validate(beside, schema, ENVELOPE).valid).toBe(false);
  });

  it('refuses an image with no attribution entry, so it is a load-time refusal', () => {
    // FORM-025 and ENVELOPE-030 together. An unattributed image never reaches a render.
    const value = deck(
      card({ image: { src: 'https://elsewhere.example/x.png', alt: 'Something.' } }),
    );
    const result = validate(value, schema, ENVELOPE);
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('asset-ref');
  });

  it('refuses a name-shaped property nobody declared', () => {
    // At the tier that actually sees authored content.
    const result = validate(deck(card({ learnerName: 'Ada' })), schema, ENVELOPE);
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('additionalProperties');
  });

  it('refuses an empty deck', () => {
    const result = validate({ cards: [] }, schema, ENVELOPE);
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('minItems');
  });
});

describe('the widget names itself', () => {
  it('through a catalog key at the root of its form schema (FORM-042)', () => {
    expect(schema['x-grout']).toEqual({ name: expect.any(String) });
    expect(authorCatalog[schema['x-grout'].name]).toBe('Flashcard');
  });
});

describe('a recording on a side of a card', () => {
  const CLIP = 'https://cdn.example.org/audio/stapes.mp3';
  const WITH_CLIP = Object.freeze({
    metadata: {
      title: 'A deck',
      assets: [{ source: CLIP, license: 'CC-BY-4.0', author: 'A. Person' }],
    },
  });
  const fields = schema.properties.cards.items.properties;

  it('is an optional asset reference on each side that accepts audio and nothing else', () => {
    for (const name of ['frontAudio', 'backAudio']) {
      expect(fields[name].type, name).toBe('object');
      expect(Object.keys(fields[name].properties), name).toEqual(['src']);
      expect(fields[name]['x-grout'].field, name).toBe('asset-ref');
      expect(fields[name]['x-grout'].accept, name).toEqual(['audio/*']);
    }
    expect(schema.properties.cards.items.required).toEqual(['front', 'back']);
    expect(schema.configVersion).toBe(1);
  });

  it('validates on either side or both, when the recording is attributed', () => {
    expect(validate(deck(card({ frontAudio: { src: CLIP } })), schema, WITH_CLIP).valid).toBe(true);
    expect(validate(deck(card({ backAudio: { src: CLIP } })), schema, WITH_CLIP).valid).toBe(true);
    expect(
      validate(
        deck(card({ frontAudio: { src: CLIP }, backAudio: { src: CLIP } })),
        schema,
        WITH_CLIP,
      ).valid,
    ).toBe(true);
  });

  it('is refused when nothing in the content attributes it', () => {
    expect(validate(deck(card({ frontAudio: { src: CLIP } })), schema, ENVELOPE).valid).toBe(false);
    expect(validate(deck(card({ backAudio: { src: CLIP } })), schema, ENVELOPE).valid).toBe(false);
  });

  it('sits in the form beside the side it belongs to', () => {
    const order = (name) => fields[name]['x-grout'].order;
    expect(order('front')).toBeLessThan(order('frontAudio'));
    expect(order('frontAudio')).toBeLessThan(order('back'));
    expect(order('back')).toBeLessThan(order('backAudio'));
    expect(order('backAudio')).toBeLessThan(order('image'));
  });
});
