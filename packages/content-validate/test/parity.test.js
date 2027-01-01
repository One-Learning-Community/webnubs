// The parity proof, and an honest account of what it can and cannot prove.
//
// SCHEMA-03 and FORM-026 require the studio and the viewer to produce the same
// verdict for a value, a subschema, and an envelope. The reference
// implementation meets that by having them import ONE module, so PARITY HERE IS
// STRUCTURAL RATHER THAN EMPIRICAL, and the distinction is the whole reason this
// file is shaped the way it is.
//
// An empirical parity test — run the corpus "as the studio", run it "as the
// viewer", assert the verdicts match — would be theatre. Both sides would be the
// same import, so the assertion would compare a function's output with itself
// and pass no matter what the function did. That is a check that returns
// something without verifying anything, and this repository has found four of
// those already; this file is deliberately not the fifth.
//
// So the job is to prove the premise instead: that there IS one module, that it
// has no second door, and that it carries no state between calls. If the premise
// holds, parity is not a property to be tested — it is arithmetic.
//
// Each of the four assertions below was mutation-checked during execution: the
// thing it guards was broken, and this file failed by name.
//
// ─────────────────────────────────────────────────────────────────────────────
// BLOCK 5 WAS ADDED FOR A DIFFERENT QUESTION, AND THE DISTINCTION FROM THE FOUR
// ABOVE IS WHY IT IS NOT THE THEATRE THE HEADER WARNS ABOUT.
//
// Blocks 1–4 prove the PREMISE of parity: one module, no second door, no state
// between calls. Block 5 asks something the premise cannot answer — whether the
// render-time validator IMPLEMENTS a keyword the flashcard deck's accessibility
// guarantee is written in. `@cfworker/json-schema` SKIPS what it does not
// implement: it does not error, and the value validates clean. So a keyword it
// silently ignores is a constraint an author wrote, that reads as enforced, that
// installs, and that nothing enforces at the moment it matters. That failure is
// invisible to every assertion above it, because one module skipping a keyword
// skips it identically on both sides.
//
// WHAT BLOCK 5 DELIBERATELY DOES NOT DO, and the reason is the same one the
// header gives for blocks 1–4: it does not run "the install-time validator" and
// "the render-time validator" over a config and compare the two verdicts. THERE
// IS NO INSTALL-TIME CONFIG VALIDATOR IN THIS REPOSITORY, by construction — the
// studio and the viewer both import THIS module, and `@webnubs/form-schema`'s
// Ajv tier validates a widget's SCHEMA DOCUMENT rather than an author's config.
// Manufacturing a second config validator here to compare against would produce
// exactly the fifth check-that-verifies-nothing this file exists not to be, and
// `.dependency-cruiser.cjs` forbids the Ajv edge that would be needed to build
// it — from this package, with no carve-out for tests, and correctly so.
//
// The two-tier claim is therefore split across two files, each asserting the
// half its boundary permits:
//
//   • INSTALL TIER — `widgets/flashcard/test/form-schema.test.js` runs the real
//     gate (`verifyFormSchema`, Ajv, strict) over the published document and
//     asserts it is accepted, so the applicator is one the install tier compiles
//     rather than one it lets through unexamined. Block 5 asserts the structural
//     half of the same fact here: `dependentSchemas` is on the meta-schema's
//     ENUMERATED applicator list, which is what makes the gate recurse into it.
//   • RENDER TIER — block 5 measures the verdict, with a control that removes
//     the applicator and shows the verdict CHANGE. A validator that skipped the
//     keyword would give both forms the same verdict, and that is the assertion
//     which would go red.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Validator } from '@cfworker/json-schema';
import metaSchema from '@webnubs/form-schema/schemas/form-schema.meta.schema.json' with { type: 'json' };
import { describe, expect, it } from 'vitest';
import * as contentValidate from '../src/index.js';
import { validate } from '../src/index.js';
import { CASES, ENVELOPE_METADATA, subschemaAt } from './fixtures/corpus.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const PACKAGE = JSON.parse(readFileSync(resolve(HERE, '../package.json'), 'utf8'));

/** Run the whole corpus once. */
function runCorpus() {
  return CASES.map((entry) => ({
    name: entry.name,
    verdict: validate(entry.value, subschemaAt(entry.pointer), ENVELOPE_METADATA),
  }));
}

describe('1. anti-vacuity', () => {
  it('the corpus contains cases of both kinds', () => {
    // A corpus that drifted to all-valid would let a checker that never refuses
    // anything pass every assertion below it.
    expect(CASES.filter((entry) => entry.valid).length).toBeGreaterThan(0);
    expect(CASES.filter((entry) => !entry.valid).length).toBeGreaterThan(0);
  });

  it('the run reports at least one of each', () => {
    // The corpus declaring both kinds is not the same claim as the validator
    // PRODUCING both. This is the assertion that fails if the checker degrades
    // into accepting or refusing everything.
    const results = runCorpus();
    expect(results.filter((result) => result.verdict.valid).length).toBeGreaterThan(0);
    expect(results.filter((result) => !result.verdict.valid).length).toBeGreaterThan(0);
  });

  it('every case gets the verdict the corpus expects', () => {
    // Named rather than counted: a count says something broke, a list says what.
    const disagreed = CASES.filter(
      (entry) =>
        validate(entry.value, subschemaAt(entry.pointer), ENVELOPE_METADATA).valid !== entry.valid,
    ).map((entry) => entry.name);

    expect(disagreed).toEqual([]);
  });
});

describe('2. determinism', () => {
  it('two runs of the whole corpus produce deeply equal verdicts', () => {
    // Catches state leaking between calls: a validator cached across schemas, a
    // `g`-flagged regular expression carrying a `lastIndex` from the previous
    // value, a schema mutated by the act of validating against it.
    //
    // Vitest's deep equality is used rather than a hand-written recursive
    // compare. A hand-written one gets the cases wrong that matter here — nested
    // arrays of frozen objects, `undefined` versus absent — and getting it wrong
    // makes the test weaker rather than louder.
    expect(runCorpus()).toEqual(runCorpus());
  });

  it('validating the same case twice in a row is stable', () => {
    // The narrower form, so a failure points at one case rather than the corpus.
    for (const entry of CASES) {
      const schema = subschemaAt(entry.pointer);
      expect(validate(entry.value, schema, ENVELOPE_METADATA)).toEqual(
        validate(entry.value, schema, ENVELOPE_METADATA),
      );
    }
  });
});

describe('3. no second door', () => {
  it('exports exactly the public validation function', () => {
    // Asserted over the export NAMES, so adding a second entry point fails here
    // rather than being noticed in review or not at all.
    expect(Object.keys(contentValidate).sort()).toEqual(['validate']);
  });

  it('does not export the underlying validator constructor', () => {
    // By identity, so a re-export under a different name is caught too.
    expect(Object.values(contentValidate)).not.toContain(Validator);
  });

  it('exports no class and no factory that could take a draft argument', () => {
    // The shape of the mistake this guards: a `createValidator({draft})` helper
    // added for a caller with "just one special case", which is how the two
    // tiers acquire two configurations while still importing one module.
    for (const exported of Object.values(contentValidate)) {
      expect(typeof exported).toBe('function');
      // A class is not callable without `new`; a plain function is. This
      // distinguishes them without depending on source text.
      expect(String(exported).startsWith('class')).toBe(false);
    }
    // Three parameters — value, schema, envelope context — and no options bag.
    // An options argument is where a per-caller draft or error mode would
    // arrive, which is the same divergence as a second entry point wearing a
    // different hat.
    expect(validate).toHaveLength(3);
  });
});

describe('4. same bytes, both sides', () => {
  it('the package exposes exactly the entries argued for, and no others', () => {
    // This is what makes "the studio and the viewer import the same validator"
    // checkable rather than merely intended: no `/browser`, no `/strict`, no
    // second path to the CONFIG VALIDATOR that the two consumers could be built
    // differently against.
    //
    // ── WHY THIS IS AN ALLOW-LIST NOW AND WAS A COUNT OF ONE BEFORE ──
    //
    // The count of one was a proxy for the real claim, and the proxy broke the
    // first time this package acquired a second JOB rather than a second
    // configuration. `./envelope-structure` validates cross-entry container
    // structure in a content envelope; it has no dialect, no error mode, no
    // subschema and no relationship to FORM-026 — so a consumer importing it has
    // nothing to diverge on, which is precisely what the paragraph above is
    // about. The count was widened to an ALLOW-LIST rather than removed, so that
    // a THIRD entry still fails here and has to be argued for in this comment
    // rather than noticed in review or not at all.
    //
    // `./tokens` is the third, argued here as asked: it checks a theming token's value
    // against its declared type and layers a host's values under an author's. Like
    // `./envelope-structure` it has no dialect, no error mode and no subschema. It re-exports
    // `@webnubs/protocol-types/tokens` for the studio and the kit; the viewer imports that
    // directly, since it depends on no part of this package.
    //
    // `./slot-agreement` is the fourth: ENVELOPE-048, a container's config against its slots.
    // It takes where each module keeps its slot ids from the caller and reads no schema, so it
    // too has no dialect, no error mode and no subschema. The editor imports it to check a whole
    // asset before handing it back.
    //
    // `./explain` is the fifth: what to tell an author about a value "." has refused. It calls
    // `validate` and returns sentences, never a verdict, so it cannot disagree with one. It is
    // apart from "." so that no learner's page carries the sentences.
    //
    // The claim the count used to carry is not left to this list: the case below
    // asserts it directly, over the modules rather than over the map.
    const entries = Object.keys(PACKAGE.exports).filter((key) => key !== './package.json');
    expect(entries.sort()).toEqual([
      '.',
      './envelope-structure',
      './explain',
      './slot-agreement',
      './tokens',
    ]);
  });

  it('no entry besides "." is a second door to the config validator', async () => {
    // THE CLAIM THE COUNT USED TO CARRY, ASSERTED OVER WHAT THE ENTRIES EXPORT.
    // A second subpath breaches "no second door" if and only if it re-exposes the
    // validation job — a `validate`, a re-export of it under another name, or the
    // underlying validator constructor a caller could hand a different draft to.
    // Checked by identity and by value, so a rename does not slip through.
    for (const [subpath, target] of Object.entries(PACKAGE.exports)) {
      if (subpath === '.' || subpath === './package.json') continue;

      const module = await import(resolve(HERE, '..', target));
      expect(Object.keys(module)).not.toContain('validate');
      expect(Object.values(module)).not.toContain(validate);
      expect(Object.values(module)).not.toContain(Validator);
    }
  });

  it('resolves that entry to the module under test', () => {
    // Guards the other half: one entry, pointing somewhere else, would satisfy
    // the count while the consumers imported something this suite never ran.
    expect(PACKAGE.exports['.']).toBe('./src/index.js');
  });

  it('declares no dependency that could generate code at runtime', () => {
    // The render tier's constraint (CLAUDE.md): Ajv compiles with `new
    // Function` and needs `unsafe-eval`, which is untenable in a CSP-constrained
    // LMS iframe. A parity claim satisfied by importing the install tier's
    // validator would be parity bought at the price of the security model.
    const dependencies = Object.keys(PACKAGE.dependencies ?? {});
    expect(dependencies.filter((name) => name.startsWith('ajv'))).toEqual([]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────

/** The one attributed asset every image case below points at (ENVELOPE-030). */
const ATTRIBUTED_IMAGE = 'https://cdn.example.org/img/anatomy.png';

/** The envelope `metadata` the asset-reference constraint joins against (FORM-025). */
const DECK_METADATA = Object.freeze({
  metadata: {
    title: 'A deck',
    assets: [{ source: ATTRIBUTED_IMAGE, license: 'CC-BY-4.0', author: 'A. Person' }],
  },
});

/**
 * The flashcard deck's card item, as published in
 * `widgets/flashcard/form-schema.json`.
 *
 * A COPY RATHER THAN A READ OF THAT FILE, and the layering is the reason: this
 * package sits below the widget tier and a test of it that broke when a widget
 * moved would be a dependency pointing the wrong way. What is under test here is
 * the VALIDATOR's implementation of `dependentSchemas`, not the deck's choice of
 * fields. The published document's own shape is guarded where it belongs —
 * `widgets/flashcard/test/form-schema.test.js` deep-equals this exact clause
 * against the real file, so replacing it with an `if`/`then` spelling fails
 * there, by name, in the file that owns the document.
 */
const CARD_ITEM = Object.freeze({
  type: 'object',
  additionalProperties: false,
  required: ['front', 'back'],
  properties: {
    front: { type: 'string', 'x-grout': { field: 'markdown-inline', label: 'k.front' } },
    back: { type: 'string', 'x-grout': { field: 'markdown', label: 'k.back' } },
    image: {
      type: 'object',
      required: ['src'],
      properties: { src: { type: 'string', 'x-grout': { field: 'url', label: 'k.image' } } },
      'x-grout': { field: 'asset-ref', label: 'k.image' },
    },
    alt: { type: 'string', minLength: 1, 'x-grout': { field: 'string', label: 'k.alt' } },
  },
  dependentSchemas: { image: { required: ['alt'] } },
});

/**
 * The same item with the conditional removed — the control.
 *
 * THIS IS THE ONLY THING THAT MAKES THE MEASUREMENT NON-VACUOUS. A validator
 * that silently skipped `dependentSchemas` would give this form and the one
 * above IDENTICAL verdicts on every case, and every assertion written only
 * against `CARD_ITEM` would still pass while proving nothing. The cases below
 * therefore assert the DIFFERENCE between the two, not the verdict of either.
 */
const CARD_ITEM_WITHOUT_CONDITIONAL = Object.freeze(
  (() => {
    // Derived from `CARD_ITEM` by deletion rather than written out a second
    // time. Two hand-written copies would let the control drift from the thing
    // it is a control for, and a control that differs in a second way proves
    // nothing about the first.
    const withoutIt = structuredClone(CARD_ITEM);
    delete withoutIt.dependentSchemas;
    return withoutIt;
  })(),
);

/** @param {object} [overrides] */
const card = (overrides = {}) => ({
  front: 'What is the **stapes**?',
  back: 'The smallest bone in the human body.',
  ...overrides,
});

describe('5. the deck’s conditional applicator, measured rather than assumed', () => {
  // RESEARCH assumption A2. The flashcard deck makes its image description
  // required by PRESENCE of the image, through `dependentSchemas`, so that an
  // undescribed image is a validation failure rather than a rendering decision.
  // That guarantee is structural only if the tier which actually runs on a
  // learner's machine applies the applicator. If it does not, the guarantee is
  // author-time-only and every plan downstream of this one has to know.

  it('the install tier recurses into `dependentSchemas`, so the applicator is not unexamined', () => {
    // The install tier's half, asserted structurally because that is the half
    // this package's boundary permits. The meta-schema's applicator list is
    // ENUMERATED deliberately — a position missing from it is a hole that fails
    // OPEN, with the forbidden keyword sitting where the recursion never reaches
    // and the gate reporting success. `dependentSchemas` being on the list is
    // what makes the subschema inside it subject to every rule the document is.
    // The gate itself is run over the published deck in
    // `widgets/flashcard/test/form-schema.test.js`, which asserts it is accepted.
    const applicators = metaSchema.$defs.body.then.properties;
    expect(applicators).toHaveProperty('dependentSchemas');
    expect(applicators.dependentSchemas.additionalProperties).toEqual({
      $ref: '#/$defs/subschema',
    });
  });

  it('accepts a card with neither an image nor a description', () => {
    // The must-pass case, first. A validator that refused everything would
    // satisfy every refusal below it perfectly — and the description is required
    // only ONCE THE IMAGE IS SET, so this case is also the statement that the
    // conditional has not quietly become an unconditional `required`.
    const value = card();
    const withConditional = validate(value, CARD_ITEM, DECK_METADATA);
    const withoutConditional = validate(value, CARD_ITEM_WITHOUT_CONDITIONAL, DECK_METADATA);

    expect(withConditional.errors.map((error) => error.keyword)).toEqual([]);
    expect(withConditional.valid).toBe(true);
    // The two forms agree here, and that is expected: with no image present the
    // applicator has nothing to apply.
    expect(withConditional.valid).toBe(withoutConditional.valid);
  });

  it('refuses a card with an image and no description, ON the applicator', () => {
    const value = card({ image: { src: ATTRIBUTED_IMAGE } });
    const result = validate(value, CARD_ITEM, DECK_METADATA);

    expect(result.valid).toBe(false);
    // Named, not counted. A refusal produced by something else — a typo in the
    // fixture, the asset-ref join, a stray `required` — would satisfy
    // `valid === false` while proving nothing about the keyword under test, and
    // that is precisely how a skipped applicator hides.
    expect(result.errors.map((error) => error.keyword)).toContain('dependentSchemas');
    expect(result.errors.map((error) => error.keyword)).toContain('required');
  });

  it('accepts that same card with the applicator removed — so the refusal is the applicator’s', () => {
    // THE CONTROL, and the assertion assumption A2 actually turns on. The value
    // is unchanged; only the applicator is gone. If `@cfworker/json-schema`
    // skipped `dependentSchemas`, this case and the one above would both report
    // `valid: true` and the guarantee would be author-time-only.
    const value = card({ image: { src: ATTRIBUTED_IMAGE } });
    const result = validate(value, CARD_ITEM_WITHOUT_CONDITIONAL, DECK_METADATA);

    expect(result.errors.map((error) => error.keyword)).toEqual([]);
    expect(result.valid).toBe(true);
    // Stated as the difference rather than as two independent verdicts, because
    // the difference is the measurement.
    expect(validate(value, CARD_ITEM, DECK_METADATA).valid).not.toBe(result.valid);
  });

  it('accepts the card once a description is written', () => {
    const value = card({
      image: { src: ATTRIBUTED_IMAGE },
      alt: 'The three bones of the middle ear.',
    });
    const withConditional = validate(value, CARD_ITEM, DECK_METADATA);
    const withoutConditional = validate(value, CARD_ITEM_WITHOUT_CONDITIONAL, DECK_METADATA);

    expect(withConditional.errors.map((error) => error.keyword)).toEqual([]);
    expect(withConditional.valid).toBe(true);
    expect(withConditional.valid).toBe(withoutConditional.valid);
  });

  it('refuses an empty description, which is a different claim from having no image', () => {
    // `alt: ''` is an alt attribute that renders the image as decorative. An
    // author who has typed nothing into the box has not made that claim, and
    // this is `minLength` rather than the applicator — asserted separately so
    // the two are not read as one rule.
    const value = card({ image: { src: ATTRIBUTED_IMAGE }, alt: '' });
    const result = validate(value, CARD_ITEM, DECK_METADATA);

    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toContain('minLength');
  });

  it('refuses an image no attribution entry names, so it is a load-time refusal', () => {
    // FORM-025 and ENVELOPE-030, the other half of what makes an unattributed
    // image never render. The description is present, so this case cannot be
    // satisfied by the applicator and the refusal is attributable to the join.
    const value = card({ image: { src: 'https://elsewhere.example/x.png' }, alt: 'Something.' });
    const result = validate(value, CARD_ITEM, DECK_METADATA);

    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.keyword)).toEqual(['asset-ref']);
    expect(result.errors[0].instancePath).toBe('/image/src');
  });

  it('accepts the attributed image, so the join discriminates rather than refusing all', () => {
    const value = card({ image: { src: ATTRIBUTED_IMAGE }, alt: 'A labelled diagram.' });
    expect(validate(value, CARD_ITEM, DECK_METADATA).valid).toBe(true);
    // And the same reference with the attribution record withdrawn is refused —
    // the same value, a different envelope, so the verdict is a property of the
    // JOIN and not of the URL's shape.
    expect(validate(value, CARD_ITEM, { metadata: { assets: [] } }).valid).toBe(false);
  });
});
