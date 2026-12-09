// The specification is Grout. The reference implementation carries a different name, and
// the specification does not say it as a proper noun.
//
// WHAT THIS FILE PROTECTS. `b05b129` renamed the specification and left `spec/protocol/`
// with zero occurrences of the implementation name in its capitalised, proper-noun form.
// Nothing prevented drift back — the property held by recent accident, not by construction.
// This module is the construction. It reports every occurrence of the implementation name
// in the specification prose, classifies it, and reconciles the lowercase ones against a
// written allowlist so that a SEVENTH occurrence fails where the six sanctioned ones pass.
//
// ── SCOPE IS `spec/protocol/**/*.md`, AND `spec/*.json` IS DELIBERATELY OUT ──
//
// `spec/coverage.json` WOULD PRODUCE LEGITIMATE FAILURES, which is the first and strongest
// reason and the one that must be read before anyone widens this back by instinct. Its
// `entries[].citation` fields are free prose naming reference-implementation test files —
// "the evidence that exists today is packages/studio-editor/test/chrome-custom.test.js …".
// A citation that named the reference implementation as a proper noun would be CORRECT
// ENGLISH and would fail a neutrality gate. A gate that fires on correct content gets
// weakened, and a weakened gate reports success forever while looking exactly as green as
// a working one.
//
// The other three reasons, briefly. `gate:spec`, `gate:ids`, `gate:requirements`,
// `gate:sections` and `gate:coverage` are every one of them invoked as `"spec/protocol/*.md"`,
// so this repository already treats that glob as THE SPECIFICATION and `spec/*.json` as its
// generated artifacts; a neutrality gate with a different scope would be a second definition
// of "the spec". `spec/requirements.json` is EXTRACTED from the covered prose and copies
// requirement text verbatim, so a capitalised name cannot reach it except through prose this
// scan already covers — scanning it would be a second check on one source with a stale-copy
// failure mode of its own. And widening would force unsanctioned allowlist entries for the
// two `https://webnubs.dev/schemas/…` `$id`s and the `@webnubs/spec-tools` credit, which is a
// different decision from the one taken.
//
// STATED RESIDUAL, so no future reader believes more than this gate claims: it says NOTHING
// about `spec/*.json`, `spec/README.md` or `spec/LICENSE`. A capitalised name written into
// `spec/coverage.json` goes unreported. That is deliberate, per the paragraph above.
//
// ── "THE CAPITALISED FORM" MEANS ANY CASING THAT IS NOT EXACTLY LOWERCASE ──
//
// The scan matches the name case-insensitively and then classifies on the matched core. A
// core that is exactly lowercase is an ordinary occurrence and is subject to the allowlist.
// A core in ANY other casing is `capitalised-name`, and NO allowlist entry can suppress it.
// What is banned is the implementation name as a proper noun; a gate that enumerated only
// the one conventional capitalisation would pass a heading that shouted the name in caps.
// It costs nothing today — all six real occurrences are exactly lowercase, measured.
//
// A capitalised occurrence is also excluded from the `(file, token)` reconciliation below,
// so it can never satisfy an entry. An entry written against a capitalised token therefore
// reports `capitalised-name` AND `stale-allowlist-entry` — the occurrence is still reported,
// and the entry is reported as the unsatisfiable thing it is. You cannot allowlist it away,
// and the attempt leaves a second finding saying so.
//
// Matching runs over the WHOLE file, code fences and HTML comments included. A name parked
// in a fenced example is drift that has already happened.
//
// ── ENTRIES ARE KEYED ON `(file, exact token, count)`, AND THE COUNT IS THE POINT ──
//
// A per-file allowlist would be the wrong answer. `10-host-channel.md` carries a legitimate
// `webnubs:host`; a per-file entry would then silently absorb a new `webnubs:mount`, a
// `webnubs:teardown`, or a SECOND `webnubs:host` — exactly the seventh occurrence this
// module exists to catch. Reconciliation therefore runs in both directions per pair:
//
//   occurrences with no entry      -> `unallowlisted-occurrence`  (a brand-new token)
//   observed  >  declared          -> `unallowlisted-occurrence`  (a second of a legitimate one)
//   observed  <  declared          -> `stale-allowlist-entry`     (a pre-authorised slot)
//
// LINE NUMBERS ARE DELIBERATELY NOT PART OF THE KEY. An entry pinned to `…:35` breaks when a
// paragraph is added above it, and a check that fails on an unrelated edit gets its
// expectation re-pasted from the actual value rather than read — which converts a pin into a
// transcript. Line numbers appear in the FINDING, where they help a human, not in the KEY,
// where they would rot.
//
// RECONCILIATION ONLY CONSIDERS ENTRIES WHOSE FILE IS AMONG THE SCANNED SOURCES. Without
// that restriction every probe that scans a manufactured single source would report five
// spurious stale entries for the files it did not include, and the stale check would be
// unusable. The hole it opens — an entry surviving the deletion of its file — is closed by
// the test's `P6`, which asserts the real walk contains every file the allowlist names.
//
// ── NO ENVIRONMENT OVERRIDE, ON PURPOSE ──
//
// `collectSources(dir)` takes a directory so a probe can run the shipped walk over a copy in
// `os.tmpdir()`. There is no env-var override for what the gate scans: an override is an
// escape hatch that could narrow the scan while it still reported green. The clean check in
// `test/spec-neutrality.test.js` calls `SPEC_PROTOCOL_DIR` unconditionally and nothing
// outside that file can change it.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const REPO_ROOT = path.join(import.meta.dirname, '..', '..', '..');

/** The specification prose this gate covers. Absolute, resolved from this module. */
export const SPEC_PROTOCOL_DIR = path.join(REPO_ROOT, 'spec', 'protocol');

/**
 * The prefix every finding renders with.
 *
 * Findings carry a path relative to the scanned directory, so a finding produced from a
 * temporary copy still reads as the path a human has to go and fix rather than as a path
 * under `/var/folders/…` that no longer exists by the time they read it.
 */
export const DISPLAY_PREFIX = 'spec/protocol';

/**
 * The implementation name and whatever namespaced or hyphenated run follows it.
 *
 * EXECUTED AGAINST THE REAL TREE BEFORE IT WAS WRITTEN DOWN. It resolves the six real
 * occurrences into six disjoint `(file, token)` pairs, each with count 1:
 * `webnubs-flashcard` matches greedily as ONE token rather than as the `webnubs-` prefix
 * plus a word, so the pairs do not overlap and the counts are unambiguous.
 *
 * No word boundary is anchored on the left, so a hypothetical `foowebnubs` would be
 * over-reported. Over-reporting is the safe direction for a check whose failure mode is a
 * false pass.
 */
export const OCCURRENCE = /@?(webnubs)((?:[:/-][A-Za-z0-9._/-]*)?)/gi;

/** Reported against every occurrence whose casing is not exactly lowercase. */
export const CAPITALISED_WHY =
  'the specification is Grout and MUST NOT name the reference implementation as a proper ' +
  'noun; no allowlist entry can suppress this';

/**
 * Every Markdown file under a directory, recursively, sorted by path.
 *
 * Recursive rather than a hardcoded list of the fourteen files that exist today, for the
 * reason `packages/viewer/test/no-hardcoded-origin.test.js` gives for the same choice:
 * there is no list to forget to update. `spec/protocol/` is flat, so the recursive branch
 * never executes against the real tree — a probe plants a nested file to exercise it,
 * because an unexercised branch in a scanner is a blind spot that looks identical to a
 * clean report.
 *
 * @param {string} dir
 * @returns {Array<{path: string, text: string}>} `path` is relative to `dir`, `/`-separated.
 */
export function collectSources(dir) {
  const found = [];

  const walk = (absolute, relative) => {
    for (const entry of readdirSync(absolute)) {
      const full = path.join(absolute, entry);
      const label = relative === '' ? entry : `${relative}/${entry}`;
      if (statSync(full).isDirectory()) {
        walk(full, label);
        continue;
      }
      if (entry.endsWith('.md')) found.push({ path: label, text: readFileSync(full, 'utf8') });
    }
  };

  walk(dir, '');
  return found.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/**
 * The six sanctioned lowercase occurrences, each with the reason it is sanctioned.
 *
 * `why` IS NOT A COMMENT. It is what the failure has to say when someone deletes an entry,
 * and "entry missing" does not tell a reader that they are about to make a breaking
 * wire-format change.
 */
export const ALLOWLIST = [
  {
    file: '03-module-topology.md',
    token: 'webnubs-flashcard',
    count: 1,
    why: 'the worked example illustrating the reserved-prefix rule in the entry below',
  },
  {
    file: '03-module-topology.md',
    token: 'webnubs-',
    count: 1,
    why:
      'NORMATIVE RESERVED TAG PREFIX. A widget not published by this project MUST NOT use ' +
      'it, and reserving a prefix requires naming it',
  },
  {
    file: '05-telemetry.md',
    token: '@webnubs/protocol-types',
    count: 1,
    why:
      'a reference-implementation package cited in spec prose. THE WEAKEST OF THE SIX — ' +
      'prose, not wire format — allowlisted deliberately rather than reworded ' +
      '(Dan, 2026-08-23). The count pins it to this one citation',
  },
  {
    file: '10-host-channel.md',
    token: 'webnubs:host',
    count: 1,
    why:
      'NORMATIVE WIRE FORMAT. The host-discovery event type; renaming it is a breaking ' +
      'protocol change, not an editorial one',
  },
  {
    file: '12-authoring-channel.md',
    token: 'webnubs:field-change',
    count: 1,
    why:
      'NORMATIVE WIRE FORMAT. The authoring-channel field-change event type, of the same ' +
      'standing as the host-discovery type',
  },
  {
    file: '12-authoring-channel.md',
    token: 'webnubs:host',
    count: 1,
    why:
      'prose citing the two normative types, to justify the colon as a namespace rather ' +
      'than decoration. It cites; it does not define',
  },
];

/** @typedef {{file: string, token: string, count: number, why: string}} AllowlistEntry */
/**
 * @typedef {{
 *   kind: 'capitalised-name' | 'unallowlisted-occurrence' | 'stale-allowlist-entry',
 *   file: string,
 *   line?: number,
 *   token: string,
 *   evidence: string,
 *   why: string,
 * }} Finding
 */

// A composite key. `JSON.stringify` rather than a separator character: there is no single
// character a path and a token both certainly exclude, and a key that could collide would
// silently merge two entries into one count — a suppression this gate exists to prevent.
const key = (file, token) => JSON.stringify([file, token]);

/**
 * Report every neutrality violation in a set of sources.
 *
 * A pure function of its two arguments — it reads nothing from disk and nothing from the
 * environment, so a probe can hand it manufactured sources and get the same classification
 * the real tree gets.
 *
 * SORT ORDER IS PART OF THE CONTRACT, because `toEqual` on an array is order-sensitive:
 * occurrence findings first, by `file` then `line` then `token`; stale entries after, by
 * `file` then `token`.
 *
 * @param {Array<{path: string, text: string}>} sources
 * @param {AllowlistEntry[]} allowlist
 * @returns {Finding[]}
 */
export function scan(sources, allowlist) {
  /** @type {Finding[]} */
  const findings = [];
  /** @type {Map<string, Array<{file: string, line: number, token: string, evidence: string}>>} */
  const lowercase = new Map();
  const scannedFiles = new Set(sources.map((source) => source.path));

  for (const source of sources) {
    const lines = source.text.split('\n');
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      for (const match of line.matchAll(OCCURRENCE)) {
        const occurrence = {
          file: source.path,
          line: index + 1,
          token: match[0],
          evidence: line.trim(),
        };

        // The casing test, and the whole of it: exactly lowercase, or it is a proper noun.
        if (match[1] !== 'webnubs') {
          findings.push({
            kind: 'capitalised-name',
            file: occurrence.file,
            line: occurrence.line,
            token: occurrence.token,
            evidence: occurrence.evidence,
            why: CAPITALISED_WHY,
          });
          continue;
        }

        const bucket = lowercase.get(key(occurrence.file, occurrence.token));
        if (bucket === undefined)
          lowercase.set(key(occurrence.file, occurrence.token), [occurrence]);
        else bucket.push(occurrence);
      }
    }
  }

  for (const [pair, occurrences] of lowercase) {
    const entry = allowlist.find((candidate) => key(candidate.file, candidate.token) === pair);
    const declared = entry?.count ?? 0;

    // The first `declared` occurrences are authorised; every one after them is the seventh
    // occurrence in miniature, and is reported with BOTH numbers so the failure says what
    // the allowlist actually permits rather than only that something was found.
    for (const surplus of occurrences.slice(declared)) {
      findings.push({
        kind: 'unallowlisted-occurrence',
        file: surplus.file,
        line: surplus.line,
        token: surplus.token,
        evidence:
          entry === undefined
            ? surplus.evidence
            : `declared ${declared}, found ${occurrences.length}`,
        why:
          entry === undefined
            ? 'no allowlist entry declares this token in this file — the specification is ' +
              'Grout, and a new occurrence of the implementation name needs a deliberate ' +
              'entry in ALLOWLIST with a stated reason'
            : `declared ${declared}, found ${occurrences.length} — one occurrence more than ` +
              `the allowlist authorises. The authorised one exists because: ${entry.why}`,
      });
    }
  }

  for (const entry of allowlist) {
    // Entries for files that were not scanned are not reconciled — see the header. The real
    // walk's coverage of every allowlisted file is asserted separately.
    if (!scannedFiles.has(entry.file)) continue;

    const observed = lowercase.get(key(entry.file, entry.token))?.length ?? 0;
    if (observed >= entry.count) continue;

    findings.push({
      kind: 'stale-allowlist-entry',
      file: entry.file,
      token: entry.token,
      evidence: `declared ${entry.count}, found ${observed}`,
      why:
        `declared ${entry.count}, found ${observed} — the entry has outlived its occurrence ` +
        'and is now a pre-authorised slot for future drift. It was allowlisted because: ' +
        entry.why,
    });
  }

  const rank = (finding) => (finding.kind === 'stale-allowlist-entry' ? 1 : 0);
  return findings.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (a.file < b.file ? -1 : a.file > b.file ? 1 : 0) ||
      (a.line ?? 0) - (b.line ?? 0) ||
      (a.token < b.token ? -1 : a.token > b.token ? 1 : 0),
  );
}

/**
 * The one-line human form of a finding.
 *
 *   spec/protocol/10-host-channel.md:35 — capitalised-name "…" (…why…)
 *   spec/protocol/10-host-channel.md — stale-allowlist-entry "webnubs:host" (declared 2, found 1 — …)
 *
 * The clean assertion compares FORMATTED STRINGS rather than objects, so a failure prints
 * the file and the line a reader has to open rather than a nested object diff.
 *
 * @param {Finding} finding
 * @returns {string}
 */
export function formatFinding(finding) {
  const where = finding.line === undefined ? finding.file : `${finding.file}:${finding.line}`;
  return `${DISPLAY_PREFIX}/${where} — ${finding.kind} "${finding.token}" (${finding.why})`;
}
