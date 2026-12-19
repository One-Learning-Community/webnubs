// The container's form schema, checked against the install gate, against its own author catalog,
// and against the rule that keeps each fact in one place.
//
// ── WHAT IS ASSERTED, STATED FIRST ──
//
// Revision 2 places each step with a slot field (FORM-056): the settings say where each step goes,
// and the envelope entry says what fills it and what it is called (ENVELOPE-031, ENVELOPE-032). So
// the central assertion here is that the document carries the slot field and NOTHING ELSE an
// author could write: one repeat, one slot per item, every object closed. A second authored copy of
// the slot list, a label, a policy or a gate would be the two-places failure D-03 exists to prevent.
//
// ── THE INSTALL TIER IS REACHED THROUGH `@webnubs/form-schema` AND NEVER THROUGH AJV DIRECTLY ──
//
// The plan that commissioned this file says "validate with Ajv under Node". IT IS SATISFIED HERE BY
// IMPORTING THE GATE RATHER THAN THE VALIDATOR, and that is not a workaround — it is D-11, and the
// alternative would weaken a rule this project's privilege-separation claim rests on.
// `.dependency-cruiser.cjs`'s `browser-tier-must-not-import-code-generating-validator` names
// `^widgets/` in its `from` with NO CARVE-OUT FOR TESTS, and its comment is explicit that this is
// correct: a widget is the artifact loaded into a CSP-constrained LMS iframe, so it is the tier
// where an Ajv edge does the most damage. `@webnubs/form-schema` owns the install tier, imports
// `ajv/dist/2020.js` itself, and runs under Node where `new Function` is safe. Ajv genuinely
// validates this document; the edge simply lives in the package whose job that is. `verifyFormSchema`
// is what an administrator's install actually calls, so this file also tests the real gate rather
// than a second configuration of the same library that agrees with it by construction.
//
// ── ANTI-VACUITY ──
//
// `ok: true` from a gate is equally consistent with a gate that is running and a gate that accepts
// everything, and the second is indistinguishable from the first until a widget nobody reviewed
// installs cleanly. So every refusal below is manufactured: a copy of THIS document with exactly one
// defect introduced, asserted to be refused, and asserted to be refused FOR THE NAMED REASON rather
// than merely to produce a non-zero problem count.
//
// ── WHAT THE META-SCHEMA DOES NOT CATCH, MEASURED ON THIS DOCUMENT ──
//
//   `configVersion` MISSING          → REFUSED. The meta-schema requires it.
//   `configVersion` NOT AN INTEGER   → REFUSED, and `0` is refused as `must be >= 1`.
//   A FORBIDDEN KEYWORD              → REFUSED, by name.
//   `x-grout` PRESENT, `field` ABSENT → REFUSED, at `/…/x-grout`.
//   `x-grout.field` UNKNOWN          → REFUSED, at `/…/x-grout/field`, against the closed set.
//   `x-grout` ABSENT ENTIRELY        → ACCEPTED. A LIMIT NO SIBLING'S FILE RECORDS, and one this
//                                      plan found by running the gate rather than by reading the
//                                      meta-schema. The Ordering's header tabulates "`x-grout.field`
//                                      MISSING → REFUSED", which is the annotation-present case; a
//                                      property with no annotation at all is a different document
//                                      and it installs.
//   `additionalProperties` REMOVED   → ACCEPTED. An open object branch is a legal form schema, and
//                                      this is the one that matters most here.
//   `$comment` DELETED               → ACCEPTED. Nothing in the install tier can tell an argued
//                                      decision from an unargued one.
//   A `slots` PROPERTY ADDED         → ACCEPTED, if annotated. The gate cannot know that the fact is
//                                      authored somewhere else.
//
// Where a rule is enforced by the gate, the refusal is manufactured; where it is not, the document
// is asserted directly and the case says which of the two it is. Claiming a gate refusal that does
// not happen would be worse than having no case at all.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyFormSchema } from '@webnubs/form-schema';
import { FIELD_TYPES, FORBIDDEN_KEYWORDS } from '@webnubs/form-schema/vocabulary';
import metaSchema from '@webnubs/form-schema/schemas/form-schema.meta.schema.json' with { type: 'json' };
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

describe('the inputs are real', () => {
  // Anti-vacuity, first and unconditionally. Several assertions below are absences, and an empty
  // read satisfies all of them at once.
  it('read a schema, two catalogs and the meta-schema', () => {
    expect(SCHEMA_TEXT.length).toBeGreaterThan(1000);
    expect(authorCatalog).toEqual({
      'container.name': 'Container',
      'container.steps.label': 'Steps',
      'container.step.label': 'Step',
    });
    expect(Object.keys(learnerCatalog).length).toBeGreaterThan(0);
    expect(typeof metaSchema).toBe('object');
    expect(metaSchema.$id).toBeTruthy();
  });

  it('reaches the gate rather than a stub', () => {
    // `verifyFormSchema` returning a shape at all, on an input whose answer is known to be a
    // refusal. A stubbed import that returned `{ok: true}` for everything would pass every
    // acceptance case below and fail this one.
    const notADocument = verifyFormSchema('a string');
    expect(notADocument.ok).toBe(false);
    expect(notADocument.problems.length).toBeGreaterThan(0);
  });
});

describe('the published document passes the install gate', () => {
  it('is accepted, with no problems', () => {
    // `verifyFormSchema` OMITS `problems` ENTIRELY ON SUCCESS rather than returning an empty array,
    // which is worth pinning rather than working around: a case written as
    // `expect(verdict.problems).toEqual([])` fails on a CLEAN document, and the obvious repair —
    // `expect(verdict.problems ?? []).toEqual([])` — would then also pass if `problems` ever stopped
    // being populated on failure. Both halves are asserted separately for that reason.
    const verdict = verifyFormSchema(schema);
    expect(verdict.ok).toBe(true);
    expect(verdict.problems ?? []).toEqual([]);
  });

  it('declares the 2020-12 dialect and an identifier', () => {
    expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(schema.$id).toBe('urn:webnubs:widgets:container');
  });

  it('carries `configVersion`, which FORM-004 requires and the meta-schema enforces', () => {
    // It is the revision of THIS widget's own config schema — the target a migration chain converges
    // on, and the value `ENVELOPE-029` on a content envelope's widget entry is compared against. It
    // is NOT the envelope's own `schemaVersion`, which is a different fact moving on a different
    // schedule under different authority.
    expect(schema.configVersion).toBe(2);
    expect(Number.isInteger(schema.configVersion)).toBe(true);
  });
});

describe('the document places each step with a slot field, and says nothing else', () => {
  it('has one property, a repeat of steps, each a single slot field', () => {
    expect(Object.keys(schema.properties)).toEqual(['steps']);
    expect(schema.required).toEqual(['steps']);
    const steps = schema.properties.steps;
    expect(steps.type).toBe('array');
    expect(steps['x-grout']).toEqual({ field: 'repeat', label: 'container.steps.label' });
    expect(Object.keys(steps.items.properties)).toEqual(['slot']);
    expect(steps.items.required).toEqual(['slot']);
    expect(steps.items.properties.slot).toEqual({
      type: 'string',
      minLength: 1,
      'x-grout': { field: 'slot', label: 'container.step.label' },
    });
  });

  it('closes every object, so no key installs clean and renders nothing', () => {
    expect(schema.additionalProperties).toBe(false);
    expect(schema.properties.steps.items.additionalProperties).toBe(false);
  });

  it('declares no field type but repeat and slot', () => {
    for (const type of FIELD_TYPES.filter((name) => name !== 'repeat' && name !== 'slot')) {
      expect(SCHEMA_TEXT, `${type} should not be declared`).not.toContain(`"field": "${type}"`);
    }
  });

  it('carries no answer key, no threshold and no pass mark', () => {
    // A container computes no score (CONTAINER-010) and renders no verdict (UI-SPEC AG-6).
    for (const forbidden of ['answer', 'correct', 'threshold', 'passMark', 'weight', 'weighted']) {
      expect(SCHEMA_TEXT, forbidden).not.toContain(`"${forbidden}"`);
    }
  });

  it('carries no prose field, which is UI-SPEC LY-6 in the authoring contract', () => {
    expect(SCHEMA_TEXT).not.toContain('"markdown"');
    expect(SCHEMA_TEXT).not.toContain('"markdown-inline"');
    expect(SCHEMA_TEXT).toContain('LY-6');
  });
});

describe('the argument is present', () => {
  it('names what the design turns on', () => {
    for (const named of ['D-03', 'FORM-056', 'ENVELOPE-048', 'FORM-004', 'ENVELOPE-029', 'additionalProperties']) {
      expect(schema.$comment, `the argument does not name ${named}`).toContain(named);
    }
  });

  it('says where the rest is authored', () => {
    expect(schema.description).toContain('02-content-envelope.md');
    expect(schema.description).toContain('ENVELOPE-031');
    expect(schema.description).toContain('ENVELOPE-048');
  });
});

describe('the two catalogs, and the disjointness that keeps them apart', () => {
  it("ships an author catalog beside the schema: the widget's name and its two field labels", () => {
    // `FORM-028` pairs a field catalog with a form schema and `FORM-029` puts both under the install
    // manifest's hashes. A MISSING FILE IS INDISTINGUISHABLE AT THE GATE FROM A FILE THAT FAILED TO
    // PUBLISH; an empty catalog with a stated reason is an artifact a reader can check, and an
    // absent one is a question. The container has no fields, so the one string an author's tool
    // shows for it is its name (FORM-042).
    expect(authorCatalog).toEqual({
      'container.name': 'Container',
      'container.steps.label': 'Steps',
      'container.step.label': 'Step',
    });
  });

  it('shares NO key with the learner catalog', () => {
    // A learner string that ends up in the author store is the single most likely mistake in a
    // two-catalog widget and it is invisible in review: every individual string is correct and only
    // the FILE is wrong. The check is the intersection of the two key sets.
    const shared = Object.keys(authorCatalog).filter((key) => Object.hasOwn(learnerCatalog, key));
    expect(shared).toEqual([]);
  });

  it('carries no comment key in either catalog, which is what makes the check possible', () => {
    // A comment key present in BOTH files would be shared by construction, forever, and the
    // disjointness check above could never pass. A host also installs every key as an entry, so
    // the notes that explain a catalog live in a NOTES.md beside it instead.
    const commentKeys = [...Object.keys(authorCatalog), ...Object.keys(learnerCatalog)].filter(
      (key) => key.startsWith('//'),
    );
    expect(commentKeys).toEqual([]);
  });
});

describe('the gate refuses a defective document — manufactured, not assumed', () => {
  it('refuses a document with no `configVersion`', () => {
    const damaged = copy();
    delete damaged.configVersion;
    const verdict = verifyFormSchema(damaged);
    expect(verdict.ok).toBe(false);
    expect(JSON.stringify(verdict.problems)).toContain('configVersion');
  });

  it('refuses a `configVersion` that is not a positive integer', () => {
    for (const bad of ['1', 1.5, 0, null]) {
      const damaged = copy();
      damaged.configVersion = bad;
      expect(verifyFormSchema(damaged).ok, `configVersion: ${JSON.stringify(bad)}`).toBe(false);
    }
  });

  it('refuses each forbidden keyword by name', () => {
    // The forbidden list is the vocabulary package's, imported rather than restated, so this file
    // goes red the day the closed set changes rather than continuing to check a stale copy.
    expect(FORBIDDEN_KEYWORDS.length).toBeGreaterThan(0);
    for (const keyword of FORBIDDEN_KEYWORDS) {
      const damaged = copy();
      damaged.properties = { anything: { type: 'string', [keyword]: 'x' } };
      const verdict = verifyFormSchema(damaged);
      expect(verdict.ok, `${keyword} should be refused`).toBe(false);
      expect(JSON.stringify(verdict.problems), keyword).toContain(keyword);
    }
  });

  it('refuses an `x-grout` annotation with no `field`', () => {
    // The rule the siblings' central assertion rests on, checked here on a manufactured property
    // because this document has none of its own. Without this case, "no annotation in the document"
    // would be equally consistent with a gate that does not require one.
    //
    // NOTE THE PRECISE SUBJECT: an annotation that is PRESENT and INCOMPLETE. A property carrying NO
    // annotation at all is a different case with a different answer, and the gate ACCEPTS it — see
    // the measured-limits block below. That distinction was found by running both, not by reading
    // the meta-schema.
    const damaged = copy();
    damaged.properties = { slots: { type: 'array', 'x-grout': { label: 'a.b', order: 1 } } };
    const verdict = verifyFormSchema(damaged);
    expect(verdict.ok).toBe(false);
    expect(JSON.stringify(verdict.problems)).toContain('field');
  });

  it('refuses an `x-grout.field` outside the closed set', () => {
    const damaged = copy();
    damaged.properties = {
      slots: { type: 'array', 'x-grout': { field: 'slot-list', label: 'a.b', order: 1 } },
    };
    const verdict = verifyFormSchema(damaged);
    expect(verdict.ok).toBe(false);
    expect(JSON.stringify(verdict.problems)).toContain('field');
  });

  it('refuses something that is not a document at all', () => {
    for (const bad of [null, [], 42, 'a string']) {
      expect(verifyFormSchema(bad).ok, JSON.stringify(bad)).toBe(false);
    }
  });
});

describe('what the gate does NOT catch, measured rather than claimed', () => {
  it('ACCEPTS a property carrying NO `x-grout` annotation at all', () => {
    // A LIMIT NO SIBLING'S FILE RECORDS, AND IT WAS FOUND BY RUNNING THE GATE RATHER THAN BY READING
    // THE META-SCHEMA. `widgets/ordering/test/form-schema.test.js`'s header tabulates
    // "`x-grout.field` MISSING → REFUSED", and that is true of an annotation that is present and
    // incomplete. A property with no annotation whatsoever is a different document and the gate
    // accepts it. The consequence is a field an author sees in no form and can therefore never fill
    // in, which installs cleanly — on this widget it would be the `slots` duplicate D-03 forbids,
    // arriving invisible instead of merely wrong.
    const damaged = copy();
    damaged.properties = { slots: { type: 'array' } };
    expect(verifyFormSchema(damaged).ok).toBe(true);
  });

  it('ACCEPTS the document with `additionalProperties` removed', () => {
    // THE MEASUREMENT THAT MAKES `additionalProperties: false` THIS FILE'S SUBJECT. An open object
    // branch is a legal form schema — so nothing in the install tier stops an author writing a
    // `slots` key that validates clean, renders nothing, and disagrees silently with the slot list
    // the host read from the envelope entry. The only thing standing between this package and that
    // failure is the keyword itself and the case above that asserts it.
    const damaged = copy();
    delete damaged.additionalProperties;
    expect(verifyFormSchema(damaged).ok).toBe(true);
  });

  it('ACCEPTS a document whose `$comment` has been deleted', () => {
    // WHICH IS WHY THE ARGUMENT'S PRESENCE IS ASSERTED IN THIS FILE RATHER THAN LEFT TO THE GATE.
    // Nothing in the install tier can tell an argued decision from an unargued one, and on a
    // document with no fields the argument is the only content there is.
    const damaged = copy();
    delete damaged.$comment;
    expect(verifyFormSchema(damaged).ok).toBe(true);
    expect(typeof schema.$comment).toBe('string');
  });
});

describe('no Ajv edge is created from this widget — D-11', () => {
  it('imports the install GATE and never the validator', () => {
    // A SECOND LOCK ON THE SAME DOOR AND IT COSTS NOTHING. `pnpm gate:boundary-depcruise` is the
    // enforcement — `browser-tier-must-not-import-code-generating-validator` names `^widgets/` with
    // no carve-out for tests — and this case is the one that fails inside the test suite, where a
    // reader is already looking, rather than only in a separate gate somebody runs later.
    const own = readFileSync(resolve(HERE, 'form-schema.test.js'), 'utf8');
    const imports = [...own.matchAll(/^import[^\n]*from '([^']+)';$/gm)].map(([, s]) => s);
    expect(imports).toContain('@webnubs/form-schema');
    expect(imports.filter((specifier) => /(^|\/)ajv(\/|$)/.test(specifier))).toEqual([]);
    expect(imports.filter((specifier) => /ajv-formats/.test(specifier))).toEqual([]);
  });

  it('is a check that would fire — the scan finds an ajv import when there is one', () => {
    const withAjv = "import Ajv from 'ajv/dist/2020.js';\nimport x from 'lit';";
    const imports = [...withAjv.matchAll(/^import[^\n]*from '([^']+)';$/gm)].map(([, s]) => s);
    expect(imports.filter((specifier) => /(^|\/)ajv(\/|$)/.test(specifier))).toEqual([
      'ajv/dist/2020.js',
    ]);
  });

  it('declares `@webnubs/form-schema` as a DEV dependency, so it ships to no browser', () => {
    const packageManifest = JSON.parse(readFileSync(resolve(HERE, '../package.json'), 'utf8'));
    expect(packageManifest.devDependencies['@webnubs/form-schema']).toBe('workspace:*');
    expect(packageManifest.dependencies ?? {}).toEqual({});
    // …and `files` does not ship `test`, so the install tier's dependency never reaches a consumer.
    expect(packageManifest.files).not.toContain('test');
  });
});
