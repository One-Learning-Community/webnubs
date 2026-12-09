// INTEGRITY-010, asserted over the viewer's source text: no origin is written
// into implementation code.
//
// `origins.js` makes the claim structurally — origins arrive as a construction
// argument and there is no default to fall back to — and this file is the check
// that the claim stays true as the package grows. It walks every file under
// `packages/viewer/src` and reports any absolute URL, protocol-relative
// reference, or bare hostname it finds. A file added by a later plan is scanned
// without anyone editing this test, which is the same directory-convention
// reasoning `packages/viewer/vitest.config.ts` uses for project membership: there
// is no list to forget to update.
//
// ANTI-VACUITY IS THE HARD PART AND IT IS NOT OPTIONAL. The scan's healthy state
// is "found nothing", which is indistinguishable from a scanner that finds
// nothing in anything — a broken regex, a directory walk that returns no files, a
// read that returns ''. Any of those would report success forever, and the day it
// broke would look exactly like every day before it. So the scanner is run in
// BOTH directions, following `packages/studio-editor/test/tokens.test.js`:
//
//   1. Against the real source, where it must report nothing.
//   2. Against manufactured sources that each contain one violation, where it
//      must report exactly that one.
//   3. Against the file list, which must be non-empty and must contain the file
//      whose entire subject this is.
//
// The second is what makes the first mean anything.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(HERE, '../src');

/**
 * Any scheme followed by an authority — the shape of an absolute URL with a host.
 * Applied to the whole file rather than only to string literals, because an origin
 * parked in a comment is a default waiting for someone to uncomment it.
 */
const SCHEME_WITH_AUTHORITY = /\b[a-z][a-z0-9+.-]*:\/\/[a-z0-9-]/i;

/** A protocol-relative reference: `//host.tld/…`, which a plain `// comment` is not. */
const PROTOCOL_RELATIVE = /(^|[^:a-z0-9])\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(\/|:|$)/im;

/**
 * A string literal, approximately: single- or double-quoted, no line breaks.
 *
 * A regex is not a JavaScript parser and does not need to be. Over-reporting a
 * would-be literal found inside a comment is the safe direction for a check whose
 * failure mode is a false pass, and under-reporting is bounded to template
 * literals — which the whole-file patterns above still cover for the URL shapes.
 */
const STRING_LITERAL = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g;

/**
 * A hostname on its own: two or more dot-separated labels ending in an alphabetic
 * TLD-shaped label, optionally followed by a port or a path.
 *
 * Deliberately anchored to the whole literal, so `crypto.subtle`, `origins.js` and
 * every other dotted expression that is not a host are not swept in — the last
 * label of a filename is an extension, and `js` would otherwise read as a TLD.
 * Anchoring is what keeps this check specific enough to be believed when it fires.
 */
const BARE_HOSTNAME = /^([a-z0-9-]+\.)+[a-z]{2,}(:\d+)?(\/.*)?$/i;

/**
 * Dot-separated literals that are protocol vocabulary rather than hosts, named one at a
 * time and exactly.
 *
 * ── THIS IS THE NAMED EXEMPTION AN EARLIER CHANGE SAID TO ADD WHEN A THIRD CASE ARRIVED, AND AN EARLIER CHANGE
 * ── IS THAT CASE ──
 *
 * `chrome/mount.js`'s header states the constraint this file imposes on the package: NO
 * DOTTED STRING LITERALS IN VIEWER SOURCE, because a quoted string of dot-separated
 * lowercase labels and a bare hostname are the same shape and there is no structural
 * difference a scanner could use to tell them apart. The viewer's own catalog obeys it by
 * using slash-separated keys, and an earlier change recorded that a genuinely unavoidable third case
 * should get a NAMED exemption rather than a loosened pattern.
 *
 * `result.scored` is that case. It is a verb `05-telemetry.md`'s closed enumeration fixes and
 * CONTAINER-013 names as a trigger that recomputes a container's aggregate — one of two, since
 * the minor that amended that requirement. It is
 * not a key this package chose and could re-spell: a viewer that compared against anything
 * else would recompute on nothing, and every other way of getting the same string into
 * `aggregate.js` — joining two labels, interpolating a separator — hides a normative
 * constant behind an expression written to fool a regular expression.
 *
 * ── AN EXACT-MATCH SET, NEVER A PATTERN, AND THAT IS THE WHOLE OF WHY IT IS SAFE ──
 *
 * A loosened `BARE_HOSTNAME` would be an exemption whose extent nobody can state. A set of
 * whole literals is complete by construction: `result.scored.example.org` is not in it and
 * is still reported, and so is every other host anyone could write. Adding a member is a
 * visible edit to a named list, which is where the argument for adding one has to be
 * written down — and the two probes below fail if either property is ever lost.
 *
 * ── AN EARLIER CHANGE ADDED THREE MORE, AND WITH THEM A SCOPE, BECAUSE ONE OF THE THREE IS THE ONE
 * ── THIS FILE PREVIOUSLY REFUSED ──
 *
 * `gating.js` writes `attempt.started`, `item.responded` and `result.unscored`. They are
 * `09-container.md` §5.1's bases for the three observable aspects `CONTAINER-028` closes the
 * set at, and like `result.scored` they are keys this package did not choose and cannot
 * re-spell: a host comparing against anything else would derive `attempted` from nothing.
 *
 * The previous version of this comment withheld `result.unscored` deliberately, and the
 * reason it gave was exact — "nothing in viewer source writes it today", so the literal
 * being unwritable was itself the forcing function for D-08's second hole (whether
 * `CONTAINER-013`'s recompute trigger should widen to include it). That reason expired on one
 * file before the other: §5.2 said the `complete` aspect's reading of `result.unscored` "is
 * confined to observation and settles nothing about aggregation", which is precisely the
 * distinction between `gating.js` and `aggregate.js`, so the exemption was SCOPED TO THE FILE
 * rather than widened, and writing the literal in `aggregate.js` stayed a failure.
 *
 * ── AND THE FORCING FUNCTION HAS NOW FIRED AND BEEN DISCHARGED, WHICH IS WHY `aggregate.js`
 * ── IS IN THE SCOPE AND WHY THAT IS NOT THE TRADE THIS FILE REFUSED ──
 *
 * The scope existed to make one thing impossible: widening a recompute trigger in code before
 * the specification widened it. A minor of `09-container.md` has since amended CONTAINER-013 to
 * read "on every `result.scored` and every `result.unscored` event", and §5.2's paragraph has
 * been retitled and put in the past tense because the question it recorded is answered. So the
 * literal in `aggregate.js` is now a transcription of published normative text rather than an
 * implementer's guess at one, which is the same standing `result.scored` has always had.
 *
 * The exemption is WIDENED BY ONE NAMED FILE, not converted to `null`. `index.js` and every
 * other module still report it, because nothing published authorises a third place to decide
 * what a result verb does — and a `null` here would be exactly the "loosened pattern whose
 * extent nobody can state" this file was built to refuse. The probe below is updated in the
 * same edit and still asserts a file OUTSIDE the scope, so the scope keeps its teeth.
 *
 * @type {Map<string, Set<string> | null>}
 */
const NOT_A_HOST = new Map([
  ['result.scored', null],
  ['attempt.started', new Set(['gating.js'])],
  ['item.responded', new Set(['gating.js'])],
  ['result.unscored', new Set(['gating.js', 'aggregate.js'])],
]);

/**
 * Whether one literal is exempted in the file it was found in.
 *
 * @param {string} value
 * @param {string} label
 * @returns {boolean}
 */
function exempted(value, label) {
  if (!NOT_A_HOST.has(value)) return false;
  const scope = NOT_A_HOST.get(value);
  return scope === null || scope.has(label);
}

/**
 * Report every origin-shaped thing in one source text.
 *
 * @param {string} source
 * @param {string} label A name for the source, used in the finding.
 * @returns {Array<{label: string, kind: string, evidence: string}>}
 */
function scan(source, label) {
  const findings = [];

  const absolute = source.match(SCHEME_WITH_AUTHORITY);
  if (absolute) {
    findings.push({ label, kind: 'absolute-url', evidence: absolute[0] });
  }

  const relative = source.match(PROTOCOL_RELATIVE);
  if (relative) {
    findings.push({ label, kind: 'protocol-relative', evidence: relative[0].trim() });
  }

  for (const literal of source.match(STRING_LITERAL) ?? []) {
    const value = literal.slice(1, -1);
    if (BARE_HOSTNAME.test(value) && !exempted(value, label)) {
      findings.push({ label, kind: 'bare-hostname', evidence: literal });
    }
  }

  return findings;
}

/**
 * The extensions this scan covers.
 *
 * ── `.json` WAS ADDED IN AN EARLIER CHANGE AND THE GAP IT CLOSED WAS REAL ──
 *
 * Until the viewer had a catalog, everything under `src/` was JavaScript and `.js` was
 * the whole of the tree. `src/i18n/en.json` is the first file here that is data rather
 * than code, and a scan that walked only `.js` would have left it unread — so an origin
 * written into a catalog string, which is exactly where a "download the widget from"
 * sentence would end up, would have been the one place in this package the check could
 * not see. The healthy state of this scan is "found nothing", so a blind spot inside it
 * is indistinguishable from a clean report forever.
 *
 * NO EXEMPTION WAS ADDED AND NONE IS NEEDED. AN EARLIER CHANGE recorded that a quoted dot-separated
 * string and a bare hostname are the same shape, and suggested a named exemption if a
 * third case ever hit it. The catalog does not hit it: its keys use the same
 * slash-separated production `chrome/mount.js` adopted, which the `bare-hostname` pattern
 * cannot match. Widening the walk while keeping every pattern exactly as strict is the
 * version of this change that costs the guarantee nothing.
 */
const SCANNED_EXTENSIONS = ['.js', '.json'];

/**
 * Every scanned file under a directory, recursively.
 *
 * @param {string} directory
 * @returns {string[]} Absolute paths.
 */
function jsFilesUnder(directory) {
  const found = [];
  for (const entry of readdirSync(directory)) {
    const full = join(directory, entry);
    if (statSync(full).isDirectory()) {
      found.push(...jsFilesUnder(full));
      continue;
    }
    if (SCANNED_EXTENSIONS.some((extension) => entry.endsWith(extension))) found.push(full);
  }
  return found.sort();
}

const sourceFiles = jsFilesUnder(SRC);

describe('no-hardcoded-origin', () => {
  describe('the scanner has teeth', () => {
    it('reports an absolute URL literal', () => {
      // Assembled rather than written, so this fixture is not itself the literal
      // the repository forbids — and so a future reader cannot delete it as one.
      const scheme = 'https:';
      const manufactured = `const CDN = '${scheme}//cdn.example.org/widgets/';`;

      const findings = scan(manufactured, 'manufactured');

      expect(
        findings.length,
        'THE SCANNER IS VACUOUS. It was handed a source containing an absolute URL and ' +
          'reported nothing, which means its clean report against the real source below ' +
          'is evidence of nothing at all.',
      ).toBeGreaterThan(0);
      expect(findings.map((finding) => finding.kind)).toContain('absolute-url');
    });

    it('reports a protocol-relative reference', () => {
      const manufactured = "const CDN = '" + '//' + "cdn.example.org/widgets/';";
      expect(scan(manufactured, 'manufactured').map((finding) => finding.kind)).toContain(
        'protocol-relative',
      );
    });

    it('reports a bare hostname in a string literal', () => {
      const manufactured = "const HOST = 'cdn" + '.' + "example.org';";
      expect(scan(manufactured, 'manufactured').map((finding) => finding.kind)).toContain(
        'bare-hostname',
      );
    });

    it('reports an origin parked in a comment, not only one in code', () => {
      const scheme = 'https:';
      const manufactured = `// default was ${scheme}//cdn.example.org/ before it moved\n`;
      expect(scan(manufactured, 'manufactured').length).toBeGreaterThan(0);
    });

    it('exempts the one named protocol verb and nothing that merely resembles it', () => {
      // THE TEETH FOR THE EXEMPTION, AND THEY ARE THE REASON IT IS A SET RATHER THAN A
      // PATTERN. Three literals, one exempted and two not, in one source: the exemption has
      // to be an exact match on the whole literal, so a host that CONTAINS the exempted
      // string is still a host, and a sibling verb nobody named is still reported.
      const dot = '.';
      const manufactured = [
        `const TRIGGER = 'result${dot}scored';`,
        `const SNEAK = 'result${dot}scored${dot}example${dot}org';`,
        `const SIBLING = 'result${dot}unscored';`,
      ].join('\n');

      const evidence = scan(manufactured, 'manufactured').map((finding) => finding.evidence);

      expect(evidence).not.toContain(`'result${dot}scored'`);
      expect(evidence).toContain(`'result${dot}scored${dot}example${dot}org'`);
      // Reported HERE because the label is `manufactured` rather than `gating.js`. The
      // scoped exemption is asserted on its own below.
      expect(evidence).toContain(`'result${dot}unscored'`);
    });

    it('exempts a scoped verb only in the files the scope names', () => {
      // ── THE TEETH FOR THE SCOPE, WHICH SURVIVED THE FORCING FUNCTION BEING DISCHARGED ──
      //
      // `result.unscored` is observation vocabulary in `gating.js` (§5.1's basis for the
      // `complete` aspect) and is CONTAINER-013's second recompute trigger in `aggregate.js`
      // now that the minor amending that requirement has been published. Two files, two
      // published warrants, and the scope names both.
      //
      // `index.js` is the assertion that carries the argument. Nothing published authorises a
      // third module to decide what a result verb does, so the literal is still a finding
      // there — which is what keeps this a NAMED LIST rather than a `null` whose extent nobody
      // can state. A scope that grew to `null` the first time a second file needed it would
      // never have been a scope.
      const dot = '.';
      const manufactured = `const FINISHED = 'result${dot}unscored';`;

      expect(scan(manufactured, 'gating.js')).toEqual([]);
      expect(scan(manufactured, 'aggregate.js')).toEqual([]);

      expect(scan(manufactured, 'index.js').map((finding) => finding.evidence)).toContain(
        `'result${dot}unscored'`,
      );

      // And a scope is not a licence to write a HOST in the scoped file.
      expect(
        scan(`const CDN = 'gating${dot}js${dot}example${dot}org';`, 'gating.js').length,
      ).toBeGreaterThan(0);
    });

    it('does not report the ordinary dotted expressions real source is full of', () => {
      // The other half of specificity. A scanner that reported `crypto.subtle` would
      // be turned off within a week, and a scanner that is off is a scanner that
      // reports nothing — the same failure as vacuity, reached socially.
      const ordinary = [
        "import {resolveModuleUrl} from './origins.js';",
        'const digest = await crypto.subtle.digest("SHA-256", bytes);',
        "url.protocol !== 'https:'",
        "hostname.endsWith('.localhost')",
        "const HOSTS = ['localhost', '127.0.0.1', '[::1]'];",
        '// see ./integrity.js for the digest step',
      ].join('\n');

      expect(scan(ordinary, 'ordinary')).toEqual([]);
    });
  });

  describe('the source is clean', () => {
    it('found files to scan, including origins.js', () => {
      // A walk returning [] would make the assertion below pass having read nothing.
      expect(sourceFiles.length).toBeGreaterThan(0);
      expect(sourceFiles.some((file) => file.endsWith('origins.js'))).toBe(true);
    });

    it('reaches the catalog, which is data rather than code', () => {
      // The `.json` half of the walk, asserted by naming the file it was added for. A
      // widened extension list that stopped matching would otherwise leave this scan
      // reporting nothing about the catalog and looking exactly as green as it does now.
      expect(sourceFiles.some((file) => file.endsWith('en.json'))).toBe(true);
    });

    it('reports an origin written into a catalog string', () => {
      // The teeth for the half added above. Assembled rather than written, on the same
      // terms as the probes in the block before this one.
      const scheme = 'https:';
      const manufactured = JSON.stringify({
        'viewer/manufactured/body': `Download it from ${scheme}//cdn.example.org/ first.`,
      });

      expect(scan(manufactured, 'manufactured-catalog').map((finding) => finding.kind)).toContain(
        'absolute-url',
      );
    });

    it('contains no origin literal anywhere under src/ (INTEGRITY-010)', () => {
      const findings = sourceFiles.flatMap((file) =>
        scan(readFileSync(file, 'utf8'), file.slice(SRC.length + 1)),
      );

      expect(
        findings,
        'An origin is written into viewer implementation code. INTEGRITY-010 requires ' +
          'origins to be resolved from configuration; a hardcoded one is a mirror that ' +
          'cannot be used, and it arrives as a default that everyone overrides anyway.',
      ).toEqual([]);
    });
  });
});
