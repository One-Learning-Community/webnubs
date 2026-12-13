// The negative direction: the gate fails closed, for the right reason, and says
// which reason.
//
// "The command returned non-zero" is not proof a gate refused for the reason it
// was written for. A refusal caused by an unrelated defect in the fixture looks
// identical from outside, and a gate whose test only checks `ok === false`
// keeps passing after the constraint it guards has been removed — because
// something else is still refusing. So every case below asserts on the MESSAGE:
// the reported problem has to name the offending construct.
//
// Every forbidden-keyword case plants its keyword five levels below the
// document root before it plants one at the root. The root case would pass even
// with a recursion that never descended, which is the failure mode a
// meta-schema built by enumerating applicator positions actually has.
//
// The four keywords are refused under two requirements and for two unrelated
// reasons — FORM-019 because the render tier fails OPEN on a dynamic reference,
// FORM-041 because a widget-supplied regular expression is an evaluator over
// author input — so the message is a property of the keyword rather than a
// constant of the list, and the bijection between reason and requirement is
// asserted below.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createInstallVerifier, verifyFormSchema } from '../src/verify.js';
import { FORBIDDEN_KEYWORDS, FORBIDDEN_KEYWORD_NAMES } from '../src/vocabulary.js';
import {
  NESTED_POINTER,
  annotationMissingLabel,
  baseline,
  dynamicAnchorNested,
  dynamicRefNested,
  dynamicRefOutsideApplicators,
  misspelledStandardKeyword,
  missingConfigVersion,
  patternAtRoot,
  patternNested,
  patternPropertiesAtRoot,
  patternPropertiesNested,
  thirteenthFieldName,
  unimplementedFormat,
  unknownAnnotationMember,
} from './fixtures/schemas.js';

/**
 * @param {unknown} document
 * @returns {Array<{instancePath: string, message: string}>}
 */
function refuse(document) {
  const verdict = verifyFormSchema(document);
  expect(verdict.ok).toBe(false);
  return verdict.problems;
}

/** @param {Array<{instancePath: string, message: string}>} problems */
const messages = (problems) => problems.map((problem) => problem.message).join('\n');

describe('the two dynamic reference keywords, nested', () => {
  it('the fixtures really are nested, at least three levels below the root', () => {
    // Anti-vacuity, first. If the pointer flattened, both cases below would
    // still refuse — at the root — and would prove nothing about the recursion.
    expect(NESTED_POINTER.split('/').filter(Boolean).length).toBeGreaterThanOrEqual(3);
    expect(NESTED_POINTER).toContain('/items/');
  });

  it('refuses $dynamicRef and names the keyword and the pointer', () => {
    const problems = refuse(dynamicRefNested());
    const named = problems.find((problem) => problem.message.startsWith('$dynamicRef'));
    expect(named).toBeDefined();
    expect(named.instancePath).toBe(`${NESTED_POINTER}/$dynamicRef`);
  });

  it('refuses $dynamicAnchor and names the keyword and the pointer', () => {
    const problems = refuse(dynamicAnchorNested());
    const named = problems.find((problem) => problem.message.startsWith('$dynamicAnchor'));
    expect(named).toBeDefined();
    expect(named.instancePath).toBe(`${NESTED_POINTER}/$dynamicAnchor`);
  });

  it('the meta-schema refuses the nested case ON ITS OWN, which is what proves the recursion descends', () => {
    // Without this the meta-schema's recursion has no test at all. The total
    // walk in verify.js refuses these documents whatever the recursion does, so
    // every assertion above would still pass with `$defs.subschema` gutted down
    // to the root — and the applicator enumeration, which is the part that can
    // silently fail open, would be covered by nothing. Compiling the
    // meta-schema and running it alone is what closes that.
    const validate = createInstallVerifier();

    for (const document of [dynamicRefNested(), dynamicAnchorNested()]) {
      expect(validate(document)).toBe(false);
      const paths = validate.errors.map((error) => error.instancePath);
      expect(paths).toContain(NESTED_POINTER);
    }
  });

  it('still cites FORM-019 and still carries its existing sentence, both keywords', () => {
    // The regression guard on promoting the message to a per-keyword property.
    // Nothing about the dynamic-reference refusal was supposed to change, and
    // "supposed to" is not a mechanism.
    for (const document of [dynamicRefNested(), dynamicAnchorNested()]) {
      const named = refuse(document).find((problem) =>
        problem.instancePath.startsWith(NESTED_POINTER),
      );
      expect(named.message).toContain('FORM-019');
      expect(named.message).toContain(
        'The render-time validator implements neither dynamic reference keyword: ' +
          'it does not resolve them and does not error on them, so the subschema ' +
          'they point at is never applied and the value validates clean in a ' +
          'browser. Express the reference with $ref.',
      );
      expect(named.message).not.toContain('FORM-041');
    }
  });

  it('refuses one planted where the meta-schema cannot reach, at the key that put it there', () => {
    // `definitions` is draft-07's `$defs` and is not a 2020-12 keyword, so neither the
    // meta-schema's recursion nor the keyword walk descends into it. The document is still
    // refused — `definitions` itself is not a keyword (FORM-045) — and the refusal points at
    // `/definitions`, the key the author has to change. This is the case that fails if the
    // walk ever stops checking every key: the meta-schema alone would report success on a
    // document that carries the keyword.
    const problems = refuse(dynamicRefOutsideApplicators());
    const named = problems.find((problem) => problem.instancePath === '/definitions');
    expect(named).toBeDefined();
    expect(named.message).toContain('FORM-045');
    expect(problems.some((problem) => problem.instancePath.startsWith('/definitions/'))).toBe(
      false,
    );
  });
});

describe('the two pattern keywords', () => {
  // Nested BEFORE root, deliberately, and for the reason the dynamic-keyword
  // block states: a root-level refusal is produced by a walk that never
  // descends, so it proves nothing about depth. If the nested case below ever
  // goes green while this one is red, the walk stopped at depth one.
  it('refuses `pattern` planted five levels down and names that pointer, not the root', () => {
    const problems = refuse(patternNested());
    const named = problems.find((problem) => problem.message.startsWith('pattern '));
    expect(named).toBeDefined();
    expect(named.instancePath).toBe(`${NESTED_POINTER}/pattern`);
    // Anti-vacuity on the pointer itself: a flattened pointer would still be a
    // string and would still be reported.
    expect(named.instancePath.split('/').filter(Boolean).length).toBeGreaterThanOrEqual(4);
  });

  it('refuses `patternProperties` planted five levels down and names that pointer', () => {
    const problems = refuse(patternPropertiesNested());
    const named = problems.find((problem) => problem.message.startsWith('patternProperties'));
    expect(named).toBeDefined();
    expect(named.instancePath).toBe(`${NESTED_POINTER}/patternProperties`);
  });

  it('refuses `pattern` at the root', () => {
    const problems = refuse(patternAtRoot());
    const named = problems.find((problem) => problem.instancePath === '/pattern');
    expect(named).toBeDefined();
    expect(named.message).toContain('FORM-041');
  });

  it('refuses `patternProperties` at the root', () => {
    const problems = refuse(patternPropertiesAtRoot());
    const named = problems.find((problem) => problem.instancePath === '/patternProperties');
    expect(named).toBeDefined();
    expect(named.message).toContain('FORM-041');
  });

  it('gives a reason about evaluation rather than about dynamic references', () => {
    // The point of promoting the message to a per-keyword property. Before it,
    // a `pattern` author was told the render-time validator does not resolve
    // their keyword and that they should express it with $ref — every clause
    // false, and the instruction unactionable. A refusal an administrator
    // cannot act on is a refusal that gets worked around.
    for (const document of [patternNested(), patternPropertiesNested()]) {
      const named = refuse(document).find((problem) =>
        problem.instancePath.startsWith(NESTED_POINTER),
      );
      expect(named.message).toContain('FORM-041');
      expect(named.message).toContain('A regular expression is a program');
      expect(named.message).not.toContain('$ref');
      expect(named.message).not.toContain('dynamic reference');
      expect(named.message).not.toContain('FORM-019');
    }
  });

  it('the meta-schema does NOT refuse them, so the walk is the only enforcement', () => {
    // Recorded as a test rather than as a claim in a comment. The meta-schema's
    // `not` covers the two dynamic keywords only; `patternProperties` is in
    // fact one of the twenty applicator positions it recurses THROUGH. If
    // somebody later adds these two to the meta-schema as well, this test goes
    // red and the decision gets re-made deliberately instead of drifting.
    const validate = createInstallVerifier();
    for (const document of [patternNested(), patternPropertiesNested()]) {
      expect(validate(document)).toBe(true);
    }
  });
});

describe('every forbidden keyword carries the reason that applies to it', () => {
  it('states four keywords, and the derived name list cannot drift from them', () => {
    expect(FORBIDDEN_KEYWORD_NAMES).toEqual([
      '$dynamicRef',
      '$dynamicAnchor',
      'pattern',
      'patternProperties',
    ]);
    expect(FORBIDDEN_KEYWORD_NAMES).toEqual(FORBIDDEN_KEYWORDS.map((entry) => entry.keyword));
  });

  it('gives every member a non-empty reason and a well-formed requirement identifier', () => {
    // Programmatic over the set rather than enumerated, so a keyword appended
    // with no reason fails here on the day it is appended.
    expect(FORBIDDEN_KEYWORDS.length).toBeGreaterThan(0);
    for (const entry of FORBIDDEN_KEYWORDS) {
      expect(entry.requirement).toMatch(/^FORM-\d{3}$/);
      expect(typeof entry.reason).toBe('string');
      expect(entry.reason.trim().length).toBeGreaterThan(0);
    }
  });

  it('pairs reason with requirement one to one, so no keyword borrows the prohibition above it', () => {
    // The invariant that makes the promotion worth doing. Two keywords may
    // share a reason ONLY when they share a requirement — then they are one
    // prohibition spelled two ways, which is exactly what FORM-019 and FORM-041
    // each are. What this refuses is a keyword pasted in under a new
    // requirement with the reason of the old one, which is how a refusal comes
    // to argue the wrong case.
    const reasonByRequirement = new Map();
    for (const entry of FORBIDDEN_KEYWORDS) {
      if (!reasonByRequirement.has(entry.requirement)) {
        reasonByRequirement.set(entry.requirement, entry.reason);
        continue;
      }
      expect(entry.reason).toBe(reasonByRequirement.get(entry.requirement));
    }

    const reasons = [...reasonByRequirement.values()];
    expect(new Set(reasons).size).toBe(reasons.length);
    expect(reasonByRequirement.size).toBeGreaterThanOrEqual(2);
  });

  it('renders a distinct refusal message for every one of the four', () => {
    const rendered = FORBIDDEN_KEYWORDS.map(
      (entry) =>
        `${entry.keyword} is not permitted in a form schema (${entry.requirement}). ${entry.reason}`,
    );
    expect(new Set(rendered).size).toBe(FORBIDDEN_KEYWORDS.length);
  });
});

describe('the gate is not refusing everything', () => {
  it('accepts a schema declaring none of the four', () => {
    // Without this the whole block above is satisfiable by a verifier that
    // refuses unconditionally, which would pass every negative case for the
    // worst possible reason.
    expect(verifyFormSchema(baseline())).toEqual({ ok: true });
    for (const name of FORBIDDEN_KEYWORD_NAMES) {
      expect(JSON.stringify(baseline())).not.toContain(`"${name}"`);
    }
  });

  it('still accepts every form schema this repository ships', () => {
    // The blast-radius check, run rather than assumed. These are the only
    // widget-supplied form schemas in the repository; the `pattern` keywords in
    // `packages/protocol-types/schemas/content-envelope.schema.json` and in
    // `spec/requirements.schema.json` are the protocol's own fixed schemas,
    // compiled at build time and never handed to this gate.
    const shipped = [
      '../../migrate/test/fixtures/widget/schemas/v1.form-schema.json',
      '../../migrate/test/fixtures/widget/schemas/v2.form-schema.json',
      '../../migrate/test/fixtures/widget/schemas/v3.form-schema.json',
      '../../migrate/test/fixtures/widget/schemas/v4.form-schema.json',
    ];

    expect(shipped.length).toBeGreaterThan(0);
    for (const relative of shipped) {
      const path = fileURLToPath(new URL(relative, import.meta.url));
      const document = JSON.parse(readFileSync(path, 'utf8'));
      expect({ schema: relative, verdict: verifyFormSchema(document) }).toEqual({
        schema: relative,
        verdict: { ok: true },
      });
    }
  });
});

describe('the closed format set', () => {
  it('refuses a format outside the implemented seventeen', () => {
    const problems = refuse(unimplementedFormat());
    expect(
      problems.some((problem) => problem.instancePath === '/properties/illustration/format'),
    ).toBe(true);
    expect(messages(problems)).toContain('must be equal to one of the allowed values');
  });
});

describe('the presentation vocabulary', () => {
  it('refuses an annotation carrying a member the vocabulary does not define', () => {
    const problems = refuse(unknownAnnotationMember());
    expect(problems.some((problem) => problem.instancePath === '/properties/title/x-grout')).toBe(
      true,
    );
    expect(messages(problems)).toContain('must NOT have additional properties');
  });

  it('refuses a thirteenth field-type name', () => {
    const problems = refuse(thirteenthFieldName());
    expect(
      problems.some((problem) => problem.instancePath === '/properties/title/x-grout/field'),
    ).toBe(true);
    expect(messages(problems)).toContain('must be equal to one of the allowed values');
  });

  it('refuses an annotation with no label', () => {
    const problems = refuse(annotationMissingLabel());
    expect(messages(problems)).toContain("must have required property 'label'");
  });
});

describe('the version stamp', () => {
  it('refuses a document with no top-level configVersion', () => {
    const problems = refuse(missingConfigVersion());
    expect(messages(problems)).toContain("must have required property 'configVersion'");
  });
});

describe('strict schema checking is on', () => {
  it('still reports an ordinary misspelling of a standard keyword', () => {
    // The assertion that proves `strictSchema` was not turned off to make
    // `x-grout` compile. `mininum` is structurally invisible to the
    // meta-schema and to the keyword walk; only the compile stage sees it.
    const problems = refuse(misspelledStandardKeyword());
    expect(messages(problems)).toContain('mininum');
  });
});

describe('a problem carries what a refusal may carry, and nothing else', () => {
  it('has exactly the keys instancePath and message, on every problem of every case', () => {
    // Asserted rather than inspected. An Ajv error object also carries
    // `schemaPath`, `keyword`, and `params`, which describe the shape of this
    // project's meta-schema rather than the widget author's mistake — internal
    // structure escaping through a diagnostic.
    const cases = [
      dynamicRefNested(),
      dynamicAnchorNested(),
      dynamicRefOutsideApplicators(),
      unimplementedFormat(),
      unknownAnnotationMember(),
      thirteenthFieldName(),
      annotationMissingLabel(),
      missingConfigVersion(),
      misspelledStandardKeyword(),
    ];

    for (const document of cases) {
      const problems = refuse(document);
      expect(problems.length).toBeGreaterThan(0);
      for (const problem of problems) {
        expect(Object.keys(problem).sort()).toEqual(['instancePath', 'message']);
        expect(typeof problem.instancePath).toBe('string');
        expect(problem.message.length).toBeGreaterThan(0);
      }
    }
  });
});
