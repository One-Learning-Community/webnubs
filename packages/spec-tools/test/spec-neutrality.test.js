// The specification is Grout, and it does not name the reference implementation as a proper
// noun. `packages/spec-tools/src/neutrality.js` is the scanner; this file is the proof that
// the scanner can fail.
//
// ANTI-VACUITY IS THE HARD PART AND IT IS NOT OPTIONAL. The scan's healthy state is "found
// nothing", which is indistinguishable from a scanner that finds nothing in anything — a
// regex that never matches, a directory walk that returns no files, an allowlist comparison
// that suppresses unconditionally. Any of those would report success forever, and the day it
// broke would look exactly like every day before it. `pnpm gate:stability` is the standing
// example in this repository: it diffs published identifiers against the last release tag,
// there is no release tag, and so it reports nothing at all while exiting 0.
//
// So the scanner is run in BOTH directions, following
// `packages/viewer/test/no-hardcoded-origin.test.js` and
// `packages/studio-editor/test/tokens.test.js`. Nine probes, and the arithmetic is STATED
// here rather than left to be inferred from an array's length:
//
//   P1  the clean check — the real prose, the real allowlist, no findings.
//   P2  the same prose with an EMPTY allowlist reports exactly EXPECTED_UNALLOWLISTED_COUNT
//       findings, all `unallowlisted-occurrence`. Asserted SEPARATELY from
//       `ALLOWLIST.length === EXPECTED_ALLOWLIST_SIZE`, on the `gate-boundary-selftest.mjs`
//       discipline: printing `ALLOWLIST.length` proves only that the array is as long as
//       itself, and what proves six occurrences were actually SEEN is asserting what FIRED
//       against a number written down by hand. It also proves no seventh is already present
//       and that no occurrence today is capitalised.
//   P3  the allowlist is non-vacuous ENTRY BY ENTRY — removing any one entry reports exactly
//       that entry's occurrence. Six sub-tests. This is the probe a careless implementation
//       drops, and without it an allowlist that matched everything passes P1 forever.
//   P4  a count raised past its occurrence reports `stale-allowlist-entry`, so an entry that
//       outlives its occurrence cannot sit there as a pre-authorised slot for future drift.
//   P5  THE SEVENTH OCCURRENCE, in a file that already holds a legitimate entry — a new
//       token beside it, and a duplicate of it. A naive per-file allowlist passes both
//       silently, which is the whole reason entries are keyed on `(file, token, count)`.
//   P6  the walk found real files, including every file the allowlist names and one it does
//       not. A walk returning `[]` makes P1 pass having read nothing.
//   P7  END TO END against a planted violation, through the real walk, the real line
//       arithmetic and the real allowlist — not against a string literal.
//   P8  recursion is exercised. `spec/protocol/` is flat, so that branch never runs against
//       the real tree, and an unexercised branch in a scanner is a blind spot that looks
//       identical to a clean report.
//   P9  the capitalised ban cannot be allowlisted away; and prose about Grout itself yields
//       nothing. A scanner that fired on `Grout` would be turned off within a week, and a
//       scanner that is off reports nothing — the same failure as vacuity, reached socially.
//
// P2 through P9 are what make P1 mean anything.
//
// FIXTURES ARE ASSEMBLED, NEVER WRITTEN LITERALLY. The capitalised name appears in this file
// only as `'Web' + 'Nubs'`, following the model file — so this fixture is not itself the
// string the specification forbids, and so a future reader cannot delete it as one. The
// reason is sharper here than in the model: somebody auditing the Grout/implementation split
// with a repo-wide grep must not get a hit from the file whose job is to prevent one.
//
// TEMP-DIRECTORY DISCIPLINE follows `scripts/gate-boundary-selftest.mjs`: `mkdtempSync` under
// `os.tmpdir()`, never inside the repository, and `rmSync(…, {recursive: true, force: true})`
// in a `finally`, so a thrown assertion cannot leave a tree behind. Nothing here writes to
// `spec/`.

import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ALLOWLIST,
  CAPITALISED_WHY,
  DISPLAY_PREFIX,
  SPEC_PROTOCOL_DIR,
  collectSources,
  formatFinding,
  scan,
} from '../src/neutrality.js';

/** The implementation name as a proper noun, assembled so this file contains no such literal. */
const CAPITALISED = 'Web' + 'Nubs';

/** Six sanctioned occurrences, six entries. The two numbers are asserted separately. */
const EXPECTED_ALLOWLIST_SIZE = 6;
const EXPECTED_UNALLOWLISTED_COUNT = 6;

/** A file with no allowlist entry, named so a narrowed walk cannot hide behind the entries. */
const UNENTRIED_FILE = '08-rich-text.md';

const realSources = collectSources(SPEC_PROTOCOL_DIR);

/** Run `body` against a throwaway copy of the specification prose, then remove the copy. */
function withCopiedSpec(body) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'grout-neutrality-'));
  try {
    cpSync(SPEC_PROTOCOL_DIR, root, { recursive: true });
    return body(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

/**
 * Append one line to a file in a copy and return the line number it landed on.
 *
 * The arithmetic is done here, independently of the scanner, rather than read back out of
 * the finding it is used to check.
 */
function appendLine(root, relative, line) {
  const target = path.join(root, relative);
  const original = readFileSync(target, 'utf8');
  expect(
    original.endsWith('\n'),
    'the line arithmetic below assumes the file ends with a newline',
  ).toBe(true);

  const plantedLine = original.split('\n').length;
  writeFileSync(target, `${original}${line}\n`, 'utf8');
  return plantedLine;
}

describe('spec-neutrality', () => {
  describe('the scanner has teeth', () => {
    it('P2 — reports every sanctioned occurrence when the allowlist is empty', () => {
      const findings = scan(realSources, []);

      expect(
        findings.length,
        'THE SCANNER IS VACUOUS. Handed the real specification prose and an empty allowlist ' +
          'it reported ' +
          findings.length +
          ' occurrences of the implementation name, not ' +
          EXPECTED_UNALLOWLISTED_COUNT +
          '. Either the regex has stopped matching — in which case the clean check below is ' +
          'evidence of nothing at all — or the surface has genuinely changed and both this ' +
          'number and ALLOWLIST need a deliberate edit.',
      ).toBe(EXPECTED_UNALLOWLISTED_COUNT);

      expect(new Set(findings.map((finding) => finding.kind))).toEqual(
        new Set(['unallowlisted-occurrence']),
      );
    });

    it('P2 — declares as many allowlist entries as the scan finds occurrences', () => {
      // Asserted SEPARATELY from the probe above, and that separation is the point. This
      // one says the roster is six long; that one says six occurrences actually fired. An
      // entry deleted in a hurry moves this number and not that one, and vice versa.
      expect(ALLOWLIST).toHaveLength(EXPECTED_ALLOWLIST_SIZE);
      expect(new Set(ALLOWLIST.map((entry) => `${entry.file} ${entry.token}`))).toHaveLength(
        EXPECTED_ALLOWLIST_SIZE,
      );
      for (const entry of ALLOWLIST) {
        expect(
          entry.why.length,
          `${entry.file} ${entry.token} has no stated reason`,
        ).toBeGreaterThan(20);
      }
    });

    it.each(ALLOWLIST)(
      'P3 — removing the entry for $token in $file reports exactly that occurrence',
      (removed) => {
        // THE PROBE THAT MAKES THE ALLOWLIST MEAN ANYTHING. An allowlist that matched
        // everything, or a comparison bug that suppressed unconditionally, would pass the
        // clean check forever and would pass it identically to a working one.
        const findings = scan(
          realSources,
          ALLOWLIST.filter((entry) => entry !== removed),
        );

        expect(
          findings.map(formatFinding),
          'AN ALLOWLIST ENTRY IS DOING NO WORK. Its occurrence was not reported when the ' +
            'entry was removed, so the entry suppresses nothing and the clean check would ' +
            'pass without it. The entry claims: ' +
            removed.why,
        ).toHaveLength(1);
        expect(findings[0].kind).toBe('unallowlisted-occurrence');
        expect(findings[0].file).toBe(removed.file);
        expect(findings[0].token).toBe(removed.token);
        expect(findings[0].line).toBeGreaterThan(0);
      },
    );

    it.each(ALLOWLIST)(
      'P4 — a count raised past the occurrence of $token in $file goes stale',
      (raised) => {
        const findings = scan(
          realSources,
          ALLOWLIST.map((entry) =>
            entry === raised ? { ...entry, count: entry.count + 1 } : entry,
          ),
        );

        expect(
          findings.map(formatFinding),
          'A STALE ENTRY IS INVISIBLE. An allowlist entry that outlives its occurrence is a ' +
            'pre-authorised slot: the next occurrence of that exact token in that exact file ' +
            'would be suppressed on arrival, and nothing else in this repository would notice.',
        ).toHaveLength(1);
        expect(findings[0].kind).toBe('stale-allowlist-entry');
        expect(findings[0].file).toBe(raised.file);
        expect(findings[0].token).toBe(raised.token);
        expect(findings[0].line).toBeUndefined();
        expect(findings[0].evidence).toBe(`declared ${raised.count + 1}, found ${raised.count}`);
      },
    );

    it('P5 — a NEW token in a file that already holds an entry is reported', () => {
      // A per-file allowlist passes this silently, which is why entries are keyed on the
      // exact token. `10-host-channel.md` legitimately carries one host-discovery type; that
      // is not permission for a second event name to appear beside it.
      const manufactured = [
        {
          path: '10-host-channel.md',
          text: [
            "> A widget's host-discovery event **MUST** have the type `webnubs:host`.",
            '',
            '> A widget **MUST** announce teardown with the type `webnubs:mount`.',
            '',
          ].join('\n'),
        },
      ];

      const findings = scan(manufactured, ALLOWLIST);

      expect(findings.map(formatFinding)).toHaveLength(1);
      expect(findings[0].kind).toBe('unallowlisted-occurrence');
      expect(findings[0].token).toBe('webnubs:mount');
      expect(findings[0].line).toBe(3);
    });

    it('P5 — a SECOND occurrence of an allowlisted token is reported, naming both numbers', () => {
      const manufactured = [
        {
          path: '10-host-channel.md',
          text: [
            "> A widget's host-discovery event **MUST** have the type `webnubs:host`.",
            '',
            'A host listening for `webnubs:host` responds with its own handle.',
            '',
          ].join('\n'),
        },
      ];

      const findings = scan(manufactured, ALLOWLIST);

      expect(findings.map(formatFinding)).toHaveLength(1);
      expect(findings[0].kind).toBe('unallowlisted-occurrence');
      expect(findings[0].token).toBe('webnubs:host');
      // The SECOND one is the surplus. The first is what the entry authorises.
      expect(findings[0].line).toBe(3);
      expect(findings[0].evidence).toBe('declared 1, found 2');
      expect(formatFinding(findings[0])).toContain('declared 1, found 2');
    });

    it('P7 — a planted capitalised name is reported end to end, through the real walk', () => {
      // The model's clause 2, discharged against the real reader, the real recursive walk,
      // real line arithmetic and the real allowlist rather than against a string literal.
      // Because the copy is the WHOLE tree, "exactly one" is a real assertion: the other six
      // occurrences must still be suppressed while this one fires.
      withCopiedSpec((root) => {
        const planted = `The ${CAPITALISED} viewer is the reference implementation.`;
        const plantedLine = appendLine(root, UNENTRIED_FILE, planted);

        const findings = scan(collectSources(root), ALLOWLIST);

        expect(findings.map(formatFinding)).toEqual([
          `${DISPLAY_PREFIX}/${UNENTRIED_FILE}:${plantedLine} — capitalised-name ` +
            `"${CAPITALISED}" (${CAPITALISED_WHY})`,
        ]);
      });
    });

    it('P7 — the rendered finding names the path a human must open, and the line', () => {
      // The prefix is asserted on its own so a failure here reads as "the rendering changed"
      // rather than as a diff of one long string. A finding produced from a copy under
      // os.tmpdir() must still render as the repository path.
      withCopiedSpec((root) => {
        const plantedLine = appendLine(root, UNENTRIED_FILE, `A ${CAPITALISED} aside.`);
        const rendered = formatFinding(scan(collectSources(root), ALLOWLIST)[0]);

        expect(rendered.startsWith(`${DISPLAY_PREFIX}/${UNENTRIED_FILE}:${plantedLine} — `)).toBe(
          true,
        );
        expect(rendered).not.toContain(os.tmpdir());
      });
    });

    it('P8 — a violation in a nested subdirectory is reported', () => {
      // `spec/protocol/` is flat today, so `collectSources`' recursive branch never executes
      // against the real tree. An unexercised branch in a scanner is a blind spot that looks
      // identical to a clean report, so it is exercised here rather than trusted.
      withCopiedSpec((root) => {
        mkdirSync(path.join(root, 'annexes'));
        writeFileSync(
          path.join(root, 'annexes', 'a1-glossary.md'),
          `# Glossary\n\n**${CAPITALISED}** — the reference implementation.\n`,
          'utf8',
        );

        const findings = scan(collectSources(root), ALLOWLIST);

        expect(findings.map(formatFinding)).toEqual([
          `${DISPLAY_PREFIX}/annexes/a1-glossary.md:3 — capitalised-name "${CAPITALISED}" ` +
            `(${CAPITALISED_WHY})`,
        ]);
      });
    });

    it('P9 — an allowlist entry naming the capitalised token cannot suppress it', () => {
      // The obvious bad fix, closed. A capitalised occurrence never counts toward any entry,
      // so the attempt reports the occurrence AND reports the entry as the unsatisfiable
      // thing it is.
      const manufactured = [{ path: '99-manufactured.md', text: `The ${CAPITALISED} viewer.\n` }];
      const badFix = [
        { file: '99-manufactured.md', token: CAPITALISED, count: 1, why: 'the obvious bad fix' },
      ];

      const findings = scan(manufactured, badFix);

      expect(findings.map((finding) => finding.kind)).toEqual([
        'capitalised-name',
        'stale-allowlist-entry',
      ]);
      expect(findings[0].token).toBe(CAPITALISED);
      expect(findings[0].line).toBe(1);
    });

    it('P9 — prose about Grout itself yields nothing', () => {
      // The other half of specificity. A scanner that fired on the specification's own name
      // would be turned off within a week, and a scanner that is off reports nothing — the
      // same failure as vacuity, reached socially instead of structurally.
      const manufactured = [
        {
          path: '99-manufactured.md',
          text: [
            'The Grout protocol reserves `grout:host` for host discovery.',
            'A `grout-` prefixed tag name is reserved, and `@grout/protocol-types` publishes',
            'the envelope schema. GROUT is not an acronym.',
            '',
          ].join('\n'),
        },
      ];

      expect(scan(manufactured, ALLOWLIST).map(formatFinding)).toEqual([]);
    });
  });

  describe('the specification is neutral', () => {
    it('P6 — the walk found the specification, including a file with no allowlist entry', () => {
      // A walk returning [] would make the clean check below pass having read nothing. The
      // named-file half closes two more: if this file were ever dropped from NODE_INCLUDE it
      // would not run at all, and if the walk were ever narrowed to allowlisted files only,
      // the absence of a file that has no entry is what says so.
      expect(realSources.length).toBeGreaterThan(0);

      const walked = new Set(realSources.map((source) => source.path));
      const unreached = [...new Set(ALLOWLIST.map((entry) => entry.file))].filter(
        (file) => !walked.has(file),
      );

      expect(
        unreached,
        'AN ALLOWLIST ENTRY NAMES A FILE THE WALK DID NOT READ. Its occurrences cannot be ' +
          'reconciled, so the entry is unfalsifiable — either the file was renamed and the ' +
          'entry was not, or the walk has narrowed.',
      ).toEqual([]);
      expect(walked.has(UNENTRIED_FILE)).toBe(true);
    });

    it('P1 — names the reference implementation nowhere outside the six sanctioned tokens', () => {
      const findings = scan(realSources, ALLOWLIST);

      expect(
        findings.map(formatFinding),
        'THE SPECIFICATION HAS DRIFTED BACK TOWARDS THE IMPLEMENTATION NAME. The spec is ' +
          'Grout and the reference implementation is a separate artifact; a proper noun in ' +
          'the prose makes the two look like one product, which is the neutrality constraint ' +
          'the project is built on. Six lowercase occurrences are sanctioned in ALLOWLIST, ' +
          'each with a stated reason. A seventh needs a decision, not an entry appended to ' +
          'make this pass.',
      ).toEqual([]);
    });
  });
});
