// The container's form schema, checked against the install gate, against its own author catalog,
// and — because this document is EMPTY — against the argument that says why.
//
// ── WHAT IS UNUSUAL HERE, STATED FIRST ──
//
// This is the only form schema in the widget line that declares NO PROPERTIES. Everything an author
// writes about a container — the ordered slot list, each slot's plain-text label, the aggregation
// policy, the unattempted-child policy and the gating conditions — is authored on the container's
// ENVELOPE ENTRY under `02-content-envelope.md` §11 (`ENVELOPE-031` through `ENVELOPE-035`, all four
// Target: host). That is where the design puts it.
//
// SO THE CENTRAL ASSERTION OF EVERY SIBLING'S COPY OF THIS FILE — that each declared field carries
// its `x-grout` annotation, its catalog key and its constraint — HAS NO SUBJECT HERE, AND COPYING
// IT WOULD PRODUCE A FILE THAT LOOPS OVER AN EMPTY ARRAY AND PASSES. That is the vacuity this
// repository has caught four times in this phase, and it would arrive here as a faithful
// transcription. What is asserted instead is the emptiness itself, in the three ways it can be
// wrong:
//
//   THE DOCUMENT MUST STILL PASS THE INSTALL GATE. An empty schema is not exempt from
//   `form-schema.meta.schema.json`; it must carry `configVersion` (FORM-004) and satisfy every
//   structural rule. A document that failed the gate would block install regardless of how few
//   fields it has.
//
//   `additionalProperties: false` IS LOAD-BEARING AND ITS ABSENCE WOULD BE ACCEPTED BY THE GATE. An
//   open object branch is a legal form schema — the meta-schema does not require the keyword, which
//   is MEASURED below rather than asserted — so nothing but this file stops an author writing a
//   `slots` key here that validates clean at install, renders nothing, and disagrees silently with
//   the slot list the host actually read from the entry. That is D-03's two-places failure arriving
//   THROUGH the gate that was supposed to stop it.
//
//   THE ARGUMENT MUST BE PRESENT. The meta-schema validates the document's SHAPE and nothing in the
//   repository can check that a decision was argued. On a document with three fields the argument is
//   a nicety; on a document with NONE it is the entire content — a reader who does not find the
//   `$comment` has no route at all to why this file looks unfinished, and the first thing a
//   well-meaning editor does with an empty schema is fill it in. So the `$comment` is asserted
//   present and asserted substantial. WHAT IS NOT ATTEMPTED IS GRADING ITS CONTENT: a test that
//   asserted an argument were persuasive would be a test asserting a phrasing, which turns every
//   honest rewording into a failure and teaches the next author to route around it.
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
    expect(Object.keys(authorCatalog).length).toBeGreaterThan(0);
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
    expect(schema.configVersion).toBe(1);
    expect(Number.isInteger(schema.configVersion)).toBe(true);
  });
});

describe('the document is EMPTY, and the emptiness is the widget', () => {
  it('declares no properties at all', () => {
    expect(schema.type).toBe('object');
    expect(schema.properties).toEqual({});
    expect(schema.required ?? []).toEqual([]);
  });

  it('names no field type, because it declares no field', () => {
    // The complement of the siblings' central assertion. Their copies check every declared field
    // carries an `x-grout.field` from the closed set; here the claim is that there is no annotation
    // anywhere in the document, which is what makes "no properties" mean "no authored surface"
    // rather than "properties declared without labels".
    expect(SCHEMA_TEXT).not.toContain('"x-grout"');
    for (const type of FIELD_TYPES) {
      expect(SCHEMA_TEXT, `${type} should not be declared`).not.toContain(`"field": "${type}"`);
    }
  });

  it('closes the object, which is the keyword doing all the work in this file', () => {
    expect(schema.additionalProperties).toBe(false);
  });

  it('carries no answer key, no threshold and no pass mark', () => {
    // Not "considered and rejected" — structurally unavailable. A container computes no score
    // (CONTAINER-010) and renders no verdict (UI-SPEC AG-6), so a threshold authored here would be a
    // number nothing may compare anything against. `CONTAINER-008`'s eventual `weighted` policy is
    // the one place a per-slot number will be needed, and §11 leaves deliberately open whether it is
    // authored in content at all — reserving a key for it here would answer that question by
    // accident, in the wrong document.
    for (const forbidden of ['answer', 'correct', 'threshold', 'passMark', 'weight', 'weighted']) {
      expect(Object.keys(schema.properties), forbidden).not.toContain(forbidden);
    }
  });

  it('carries no prose field, which is UI-SPEC LY-6 in the authoring contract', () => {
    // THE ABSENCE THAT KEEPS THE MARKDOWN TIER AND THE AST-TO-LIT RENDERER OFF THIS PACKAGE'S
    // DEPENDENCY PATH ENTIRELY (`TEXT-005`, `TEXT-006`). It is asserted here as well as in
    // `single-chunk.test.js` because the two catch different things: that one proves the parser is
    // not in the BYTES, and this proves there is no authored field that would need it. A prose field
    // added here is how the parser would arrive, and it would arrive looking like a kindness — "let
    // an author write an introduction above the stepper".
    //
    // THE HONEST GAP, recorded rather than resolved: no static-content widget exists in the
    // catalogue today, so an author who wants an introduction above a stepper currently has nowhere
    // to put it. `form-schema.json`'s own `$comment` states that consequence.
    expect(SCHEMA_TEXT).not.toContain('"markdown"');
    expect(SCHEMA_TEXT).not.toContain('"markdown-inline"');
    expect(SCHEMA_TEXT).toContain('LY-6');
  });
});

describe('the argument is present, because on an empty document it is the whole content', () => {
  it('carries a document-level `$comment` of real weight', () => {
    // PRESENCE AND WEIGHT ARE CHECKABLE; QUALITY IS NOT. The floor is what this case is: a
    // `$comment` of "empty on purpose" would satisfy a presence check and would leave the next
    // reader exactly where they started.
    expect(typeof schema.$comment).toBe('string');
    expect(schema.$comment.length).toBeGreaterThan(1500);
  });

  it('names the four things the argument turns on', () => {
    // Named identifiers rather than phrasings, so an honest rewording survives and a deletion does
    // not. Each of these is a thing a reader can go and check.
    for (const named of ['D-03', 'FORM-004', 'additionalProperties', 'ENVELOPE-029']) {
      expect(schema.$comment, `the argument does not name ${named}`).toContain(named);
    }
  });

  it('says where the fields ARE authored, not merely that they are not here', () => {
    // The difference between an argument and a shrug. A document that said only "this is empty"
    // would leave an author with no idea where to write the slot list.
    //
    // THE TWO HALVES LIVE IN DIFFERENT KEYS AND THAT IS ASSERTED AS IT IS RATHER THAN AS IT WOULD BE
    // TIDIER. `description` carries the destination — `02-content-envelope.md` §11 and the
    // `ENVELOPE-031`–`035` range — because that is the sentence an authoring tool would surface to
    // somebody looking at the form; `$comment` carries the argument for the emptiness, and names
    // `ENVELOPE-029` because the version comparison is the one envelope fact the schema itself is
    // party to. A first draft of this case asserted both strings in `$comment` and went red on a
    // correct document, which is how the split was found.
    expect(schema.description).toContain('02-content-envelope.md');
    expect(schema.description).toContain('ENVELOPE-031');
    expect(schema.$comment).toContain('§11');
  });
});

describe('the two catalogs, and the disjointness that keeps them apart', () => {
  it('ships an author catalog beside the schema, empty of field strings but not absent', () => {
    // `FORM-028` pairs a field catalog with a form schema and `FORM-029` puts both under the install
    // manifest's hashes. A MISSING FILE IS INDISTINGUISHABLE AT THE GATE FROM A FILE THAT FAILED TO
    // PUBLISH; an empty catalog with a stated reason is an artifact a reader can check, and an
    // absent one is a question.
    expect(Object.keys(authorCatalog).length).toBeGreaterThan(0);
    expect(Object.keys(authorCatalog).every((key) => key.startsWith('//'))).toBe(true);
  });

  it('shares NO key with the learner catalog', () => {
    // A learner string that ends up in the author store is the single most likely mistake in a
    // two-catalog widget and it is invisible in review: every individual string is correct and only
    // the FILE is wrong. The check is the intersection of the two key sets.
    const shared = Object.keys(authorCatalog).filter((key) =>
      Object.hasOwn(learnerCatalog, key),
    );
    expect(shared).toEqual([]);
  });

  it('uses `//author` rather than the house’s bare `//`, and the departure is what makes the check possible', () => {
    // THE DECISION RECORDED IN BOTH CATALOGUE FILES, PINNED HERE SO A TIDY-UP CANNOT UNDO IT SILENTLY. A comment
    // key present in BOTH files is the one key that makes the disjointness check above impossible to
    // write — it would be shared by construction, forever, in every widget. All five sibling
    // catalogue pairs share `//` and would fail this check today; that is recorded in both of this
    // package's catalogue files, and the siblings are not this package's files to change.
    expect(Object.hasOwn(authorCatalog, '//author')).toBe(true);
    expect(Object.hasOwn(authorCatalog, '//')).toBe(false);
    expect(Object.hasOwn(learnerCatalog, '//')).toBe(true);
    // …and the departure is argued in the file rather than only here.
    expect(authorCatalog['//author']).toContain('//author');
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

  it('ACCEPTS a correctly annotated `slots` property, which is D-03’s failure through the gate', () => {
    // The second half of the same measurement, and the sharper one. The gate cannot know that the
    // slot list is authored on the envelope entry, so a properly annotated duplicate of it installs
    // cleanly. On the day an author's two slot lists disagreed, SOMETHING would have to choose which
    // of them the learner is shown, and nothing in the specification says which — whatever chose
    // would be an implementation detail deciding what a published activity contains.
    const damaged = copy();
    damaged.properties = {
      slots: {
        type: 'array',
        'x-grout': { field: 'text', label: 'container.slots.label', order: 1 },
      },
    };
    expect(verifyFormSchema(damaged).ok).toBe(true);
    // …and the published document does not do it, which is the assertion that matters.
    expect(schema.properties).toEqual({});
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
