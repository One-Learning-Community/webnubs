// The published README is held to the specification it describes.
//
// ── WHY THIS FILE EXISTS ──
//
// `package.json` ships `README.md` and `custom-elements.json` declares `"readme": "README.md"`,
// so this is the prose a third-party implementer reads about the one keyboard pattern this
// project specified for them. It told them the pattern was unspecified.
//
// Its second section — placed first on purpose, "because it is the fact that would otherwise be
// discovered by somebody copying this widget" — stated that `07-accessibility.md` fixes two
// keyboard patterns, that "there is no third", that "this widget is required to be accessible and
// is given no pattern to be accessible by", and that "this file does not describe the resolution,
// because it has not been decided". Every one of those was true when written and false by the time
// the package shipped: §5.2 and `A11Y-023`–`A11Y-029` landed in the SAME PHASE as the widget's last
// changes, and are graded by `assertReorderOperation`.
//
// A document that tells an implementer the ground they are standing on does not exist is worse
// than one that says nothing, and prose has no compiler. So the claims that can go stale are
// checked against the artefacts they are about: the requirement identifiers are asserted to EXIST
// IN THE SPECIFICATION rather than merely to appear in the README, and the sentences that were
// falsified are asserted to be absent from the README's own voice.
//
// ── WHY THE FINDING IS NOT ASSERTED AWAY ──
//
// The falsified sentences are still in the file, inside a block quote, under a heading that calls
// them the finding as it stood. That is deliberate and it follows `widgets/flashcard/src/index.js`:
// the record of how a gap was found is what the specification minor was argued from, and a reader
// has to be able to see the problem and the answer in one place and in that order. So the check
// below is not "these words do not appear" — it is "these words do not appear as this document's
// own claim", which is what a Markdown quote prefix distinguishes.
//
// ── WHAT IS NOT ATTEMPTED ──
//
// Nothing here grades whether the prose is good. A test that asserted a phrasing turns every honest
// rewording into a failure and teaches the next author to route around it, which is the argument
// `test/form-schema.test.js` makes at length about the `$comment` blocks. What is checked is
// FALSIFIABILITY: a claim about a numbered section, a requirement identifier, or a register figure
// is a claim something else in the repository can contradict.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const README = readFileSync(resolve(HERE, '../README.md'), 'utf8');
const REPO_ROOT = resolve(HERE, '../../..');
const ACCESSIBILITY_SPEC = readFileSync(
  resolve(REPO_ROOT, 'spec/protocol/07-accessibility.md'),
  'utf8',
);
const REQUIREMENTS = JSON.parse(readFileSync(resolve(REPO_ROOT, 'spec/requirements.json'), 'utf8'));

/** The seven requirements of the third keyboard pattern. */
const REORDER_REQUIREMENTS = [
  'A11Y-023',
  'A11Y-024',
  'A11Y-025',
  'A11Y-026',
  'A11Y-027',
  'A11Y-028',
  'A11Y-029',
];

/**
 * The README with every block-quoted line removed.
 *
 * THE QUOTE PREFIX IS WHAT SEPARATES A RECORD FROM A CLAIM. The falsified finding is preserved
 * verbatim inside a quote, on the flashcard's append-the-resolution precedent; what must not
 * survive is the same sentence spoken in this document's own voice.
 */
const OWN_VOICE = README.split('\n')
  .filter((line) => !line.trimStart().startsWith('>'))
  .join('\n');

/** Every requirement identifier the extracted specification carries. */
const publishedIds = new Set(
  (Array.isArray(REQUIREMENTS) ? REQUIREMENTS : (REQUIREMENTS.requirements ?? [])).map(
    (entry) => entry.id ?? entry,
  ),
);

describe('the inputs are real', () => {
  // Anti-vacuity, first and unconditionally. Every assertion below is a membership or an absence,
  // and an empty read satisfies most of them at once.
  it('read a README, a specification section and a requirement register', () => {
    expect(README.length).toBeGreaterThan(2000);
    expect(ACCESSIBILITY_SPEC.length).toBeGreaterThan(2000);
    expect(publishedIds.size).toBeGreaterThan(100);
  });
});

describe('the README does not tell an implementer the pattern is unspecified', () => {
  it('makes none of the falsified claims in its own voice', () => {
    // Each of these was true when written. Each is false now. They are quoted in the file as
    // history; what is forbidden is any of them standing as a current statement.
    for (const falsified of [
      'There is no third',
      'is given no pattern to be accessible by',
      'It cannot be built conformantly against the text as written',
      'because it has not been decided',
      'is being resolved in a spec minor',
    ]) {
      expect(OWN_VOICE, `the README still claims: ${falsified}`).not.toContain(falsified);
    }
  });

  it('keeps the finding as history rather than deleting it', () => {
    // THE OTHER DIRECTION, AND IT IS NOT DECORATION. The cheapest way to pass the case above is
    // to delete the section, which would destroy the record of how the gap was found — the record
    // the specification minor was argued from. Both halves must be present.
    expect(README).toContain('The finding, as it stood');
    expect(README).toContain('The resolution, appended beneath the finding rather than replacing');
    expect(README, 'the finding itself was deleted rather than quoted').toContain(
      '> `A11Y-015` through `A11Y-018` elaborating those two. There is no third.',
    );
  });
});

describe('every specification claim the README makes is checkable', () => {
  it('names the section the third pattern actually lives in', () => {
    expect(README).toContain('§5.2');
    expect(ACCESSIBILITY_SPEC).toContain('### 5.2 The third pattern: a list the learner arranges');
  });

  it('names seven requirements that exist in the specification and in the register', () => {
    for (const id of REORDER_REQUIREMENTS) {
      expect(README, `the README does not name ${id}`).toContain(id);
      expect(ACCESSIBILITY_SPEC, `${id} is not in 07-accessibility.md`).toContain(`#### ${id}`);
      expect(publishedIds.has(id), `${id} is not in spec/requirements.json`).toBe(true);
    }
  });

  it('does not name a reorder requirement the specification has not got', () => {
    // The mirror, so the README cannot pass by naming MORE than exists. An identifier invented in
    // prose is a requirement a third party will go looking for and not find.
    const named = [...README.matchAll(/\bA11Y-\d{3}\b/g)].map((match) => match[0]);
    expect(named.length).toBeGreaterThan(0);
    const missing = [...new Set(named)].filter((id) => !publishedIds.has(id));
    expect(missing, 'the README names requirement identifiers that do not exist').toEqual([]);
  });
});

describe('the register figures are re-derived rather than remembered', () => {
  it('reports the current coverage numbers, not the ones from before the spec minor', () => {
    // `pnpm gate:coverage` reports: 395 normative, 35 by assertion, 360 by register,
    // 0 unresolved, not-yet-asserted 329/329. The README carried 388 and 28 as CURRENT, which
    // were the figures from before the spec minor and the assertion landed.
    expect(README).toContain('395 normative');
    expect(README).toContain('35 resolved by assertion');
    // The ceiling did not move, and that is the claim worth keeping: seven requirements were added
    // and closed BY ASSERTION, so the register did not grow and `spec/coverage.json` was untouched.
    expect(README).toContain('329 against a ceiling of 329');
  });

  it('does not report WIDG-06 as still open', () => {
    expect(OWN_VOICE).not.toContain('`WIDG-06` stays open');
    expect(README).toContain('`WIDG-06` is now closed on both clauses');
  });
});
