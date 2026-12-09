// ── WHY A TEST ASSERTS THAT A FILE HAS NO IMPORTS ──
//
// `packages/conformance/package.json` ships `fixtures` in its `files` array, so every
// adapter under `fixtures/wrong-host/` lands in the published tarball and runs on somebody
// else's machine. An adapter that reached for a helper outside that published set would be
// a CLI that works in this repository and crashes for the third party who ran
// `npx @webnubs/conformance` — and it would crash as a `callAdapter` spawn or exit fault,
// which the tier reports as "not determined". A reader sees the tier unable to grade, not a
// fixture that is broken.
//
// THE WRONG HOST IS THE ONE FIXTURE WHOSE FAILURE MODE IS HARDEST TO ATTRIBUTE, BECAUSE
// BEING BROKEN IS ITS JOB. Every other fixture that stops working announces itself by
// failing a test that expected it to pass. This one is loaded precisely to be failed, so a
// genuinely broken invocation and a correctly-defective one produce the same shape of
// unhappy output, and the difference lives in a field nobody reads twice. So the properties
// that make it shippable are asserted over the SHIPPED BYTES rather than remembered — the
// same property and the same mechanism `host-probe-shape.test.js` uses for the probe.
//
// ── THE DIRECTORY IS READ, NOT ENUMERATED ──
//
// `host-covers-join.test.js` reads its directory rather than a hand-written list, for the
// reason its own header gives: a hand-written list is one somebody can forget to extend,
// and a forgotten file is one this check never sees. Further families each add an
// adapter here and none of them needs to edit this file.
//
// The consequence is that a glob matching NOTHING would register no assertions and report
// green, which is the defect `scripts/gate-test-selectors.mjs` exists to convert into a
// failure. `the wrong-host fixture directory holds at least one adapter` below is a
// standalone case for exactly that reason: it is the one assertion that does not live
// inside a per-file loop, so an empty directory is red rather than silent.
//
// ── WHY THE SOURCE IS STRIPPED OF COMMENTS BEFORE ANYTHING IS ASSERTED ──
//
// These adapters are heavily commented and their comments discuss imports by name —
// `migrate-adapter.js`'s own header contains the words "The ONE dynamic `import()` below".
// A raw regex over the file would match that sentence and fail a file that is correct,
// which would teach the next reader that this test is noise. `codeOnly` below removes line
// and block comments with a quote-aware scanner rather than a regex, because a regex cannot
// tell a `//` inside a string from one that starts a comment. MEASURED against the adapters
// present on 2026-09-15: no regex literal and no `://` sequence appears in any of them, so
// the one construct the scanner cannot see — a `/` that begins a regular expression — does
// not arise. If one is added later, this comment is where to start.
//
// ── THE DYNAMIC IMPORT THAT IS ALLOWED, AND WHY THE BAN IS WRITTEN AROUND IT ──
//
// `host-probe-shape.test.js` bans dynamic `import(` outright. That is right for the probe
// and wrong here, and the difference is worth stating rather than quietly copying. The
// migration corpus carries executable records as `data:` URLs — a migration record holds a
// function, a function does not survive `JSON.stringify`, and resolving the URL the tier
// SENT is the behaviour being graded. `@webnubs/installer`'s bin relies on the same
// mechanism from the other end.
//
// So the property that actually protects the tarball is not "no dynamic import". It is that
// no import in the file names a specifier WRITTEN IN THE FILE: a literal specifier is what
// drags a module into the published set; an expression can only resolve what arrived on
// stdin. The assertions below forbid the literal form and require every dynamic import to
// take an expression, which is strictly stronger about the hazard and correct about the
// mechanism the corpus depends on.
import { readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const WRONG_HOST = fileURLToPath(new URL('../fixtures/wrong-host', import.meta.url));

/**
 * Every adapter the published tarball carries, read from disk.
 *
 * Filtered on the `-adapter.js` suffix rather than on `.js`: the directory also holds the
 * in-page wrong host's `index.html` and may hold prose, and neither is a subprocess.
 */
const ADAPTERS = readdirSync(WRONG_HOST)
  .filter((name) => name.endsWith('-adapter.js'))
  .sort();

/**
 * The directory's own README, read once, so the roster join below is over real bytes.
 *
 * Read eagerly rather than inside the per-file loop: a missing README should fail every
 * adapter's roster case loudly here, not throw an unattributable ENOENT from whichever file
 * the runner reached first.
 */
const README = readFileSync(join(WRONG_HOST, 'README.md'), 'utf8');

/**
 * `source` with comments blanked out, newlines and offsets preserved.
 *
 * Quote-aware, because the thing a regex gets wrong here is a `//` inside a string. Blanks
 * rather than deletes so that a `^\s*import\s` assertion still reports the line a reader
 * can open.
 *
 * @param {string} source
 * @returns {string}
 */
function codeOnly(source) {
  let out = '';
  let index = 0;
  let quote = null;
  while (index < source.length) {
    const char = source[index];
    const next = source[index + 1];
    if (quote) {
      if (char === '\\') {
        out += '  ';
        index += 2;
        continue;
      }
      if (char === quote) quote = null;
      out += char;
      index += 1;
      continue;
    }
    if (char === '/' && next === '/') {
      while (index < source.length && source[index] !== '\n') {
        out += ' ';
        index += 1;
      }
      continue;
    }
    if (char === '/' && next === '*') {
      while (index < source.length && !(source[index] === '*' && source[index + 1] === '/')) {
        out += source[index] === '\n' ? '\n' : ' ';
        index += 1;
      }
      out += '  ';
      index += 2;
      continue;
    }
    if (char === "'" || char === '"' || char === '`') quote = char;
    out += char;
    index += 1;
  }
  return out;
}

describe('the wrong-host fixture directory', () => {
  it('carries the README that joins each planted defect to the requirement it trips', () => {
    // 05.5's Task 15 specified this file and it did not ship for two phases, during which the
    // directory grew from one page to six subjects. Asserted rather than assumed so that the
    // next deletion is red rather than quiet.
    expect(README).toContain('# The wrong host');
  });

  // THE ONE ASSERTION OUTSIDE THE PER-FILE LOOP. Everything below is registered per file,
  // so a directory that matched nothing would register nothing and this suite would report
  // green while checking no bytes at all. That is the failure mode, not a hypothetical one:
  // it is what `scripts/gate-test-selectors.mjs` was written to convert into a red run.
  it('holds at least one adapter, so a zero-file run is red rather than silent', () => {
    expect(ADAPTERS.length).toBeGreaterThan(0);
  });
});

for (const name of ADAPTERS) {
  const path = join(WRONG_HOST, name);
  const source = readFileSync(path, 'utf8');
  const code = codeOnly(source);

  describe(`the wrong host's ${name}, over the bytes that ship`, () => {
    it('carries no static import and no re-export, so it drags nothing into the tarball', () => {
      expect(code).not.toMatch(/^\s*import\s/m);
      expect(code).not.toMatch(/^\s*export\s+.*\bfrom\b/m);
    });

    it('carries no require(), so it is not a CommonJS module in disguise', () => {
      expect(code).not.toMatch(/\brequire\s*\(/);
    });

    it('names no specifier of its own in a dynamic import — only what arrived on stdin', () => {
      // A dynamic import whose argument is a string LITERAL is the hazard: it is a
      // specifier written in this file, so it must be present in the published set or the
      // adapter crashes on a stranger's machine. An argument that is an expression can
      // only resolve a value the tier sent, which is the corpus's `data:` URL and is the
      // behaviour being graded. See this file's header.
      expect(code).not.toMatch(/\bimport\s*\(\s*['"`]/);
      for (const [, argument] of code.matchAll(/\bimport\s*\(\s*([^)]*)/g)) {
        expect(argument.trim()).not.toBe('');
        expect(argument.trim()[0]).not.toMatch(/['"`]/);
      }
    });

    it('parses — asserted by node --check as a subprocess, not by reading it', () => {
      const result = spawnSync(process.execPath, ['--check', path], { encoding: 'utf8' });
      expect(`${result.stdout ?? ''}${result.stderr ?? ''}`.trim()).toBe('');
      expect(result.status).toBe(0);
    });

    it('declares its defect selector, so a lost selector is caught here', () => {
      // Without this, an adapter that dropped `--defect=` would answer conformantly to
      // every arrangement, every `mustFail` case would go green, and the roster would
      // quietly stop demonstrating anything. That failure has no other symptom.
      expect(source).toContain('--defect=');
    });

    it('has every one of its planted defects documented in the directory README', () => {
      // ── THE STANDING FORM OF A CHECK THAT WAS GOING TO BE RUN ONCE ──
      //
      // `README.md` exists so that a maintainer changing a defect can see which `mustFail`
      // entry they are about to disarm. A README that can silently fall behind the adapters
      // is the same failure one level up: the roster looks complete, a defect added last
      // month is missing from it, and nothing says so.
      //
      // The plan that wrote the README specified a mechanical check over `--defect=` LITERALS
      // in the adapter sources. That grep finds four names across the whole directory, because
      // a defect name is written in a `DEFECTS` array as a bare quoted string and the
      // `--defect=` prefix appears only in the flag constant and two error messages. It would
      // have passed against a README documenting almost nothing. The property actually wanted
      // is that every member of every `DEFECTS` array is documented, and that is what this
      // asserts.
      //
      // `none` is exempt because it plants nothing — it is the conformant direction, or the
      // narrowness control, and the README says so per subject rather than in a roster row.
      const declared = codeOnly(source).match(/const DEFECTS\s*=\s*\[([^\]]*)\]/);
      expect(declared, `${name} declares no DEFECTS array`).not.toBeNull();
      const planted = [...declared[1].matchAll(/'([^']+)'/g)]
        .map(([, value]) => value)
        .filter((value) => value !== 'none');
      expect(planted.length, `${name} declares an empty DEFECTS array`).toBeGreaterThan(0);

      const undocumented = planted.filter((value) => !README.includes(`\`${value}\``));
      expect(
        undocumented,
        `planted in ${name} and absent from fixtures/wrong-host/README.md — a maintainer ` +
          'changing one of these cannot see which mustFail entry it feeds',
      ).toEqual([]);
    });

    it('writes no file, binds no port and reads no environment variable', () => {
      // WHAT THIS BUYS: N concurrent invocations are independent, so a parallel test runner
      // can spawn the whole roster at once without two arrangements contending for one
      // path, port or variable. It also bounds the blast radius of the fixture a third
      // party runs from the published tarball.
      //
      // AND WHAT IT MEANS WHEN ONE IS INTERRUPTED: there is no partial state to leave
      // behind. `callAdapter` observes the interruption as a `timeout` or `exit` fault and
      // the tier reports `cantTell` — never `pass`, never `fail`. A fixture holding state
      // could leave a later invocation answering from the earlier one's leftovers, which
      // is a `pass` or a `fail` nobody could attribute.
      //
      // ── WHY THE FILESYSTEM HALF IS NOW ONE SPECIFIER AND NOT A LIST OF FUNCTION NAMES ──
      //
      // It was a pair of named filesystem function tokens, and review finding IN-01 measured
      // what that let through: six further write, create and unlink functions, and `node:fs`
      // itself, all passed. A token list is the wrong SHAPE for this property — it is a
      // denylist, so it is complete only until somebody reaches for the next name, and the
      // next name is the one nobody thought of. Six more tokens would have been seven next
      // time. The six are named in the finding rather than here, deliberately: a list written
      // down in the assertion's own file is a list somebody maintains.
      //
      // THE PROPERTY WITH NO LIST IN IT: no string anywhere in this file is a filesystem
      // module specifier. An adapter cannot reach `fs` without naming it — there is no
      // filesystem global — and this file may carry no static import and no `require`, so a
      // dynamic `import()` of a literal is the only route left and it must name the
      // specifier to take it. Absent the specifier, every function in the module is out of
      // reach, including the ones not invented yet. It costs nothing: the adapters already
      // carry no import at all.
      //
      // THE PORT AND ENVIRONMENT CHECKS STAY AS TOKENS, and that is not an inconsistency.
      // Neither is a filesystem property and neither is covered by a specifier ban:
      // `process.env` is a global, and `.listen(` is a method on an object that could arrive
      // from anywhere.
      const quoted = [...code.matchAll(/['"`]([^'"`\n]*)['"`]/g)].map(([, value]) => value);
      // THE FLOOR. A scanner that had stopped matching would report an empty list of
      // offenders about a file full of strings, and pass forever.
      expect(
        quoted.length,
        `no quoted string was found in ${name} at all, so the specifier scan below is ` +
          'matching nothing and would report no offender whatever the source said',
      ).toBeGreaterThan(0);

      const FILESYSTEM_SPECIFIERS = ['fs', 'node:fs', 'fs/promises', 'node:fs/promises'];
      expect(
        quoted.filter((value) => FILESYSTEM_SPECIFIERS.includes(value)),
        `${name} names a filesystem module. A fixture that writes a file breaks the ` +
          'parallel-invocation independence this case exists to guarantee, and does it from ' +
          'inside a tarball a third party runs. Note the property is the SPECIFIER, not a ' +
          'list of function names — see this case for why (review finding IN-01).',
      ).toEqual([]);

      expect(code).not.toMatch(/\.listen\s*\(/);
      expect(code).not.toMatch(/\bprocess\.env\b/);
    });

    it('delivers its answer before ending, so an answer over the pipe buffer is not truncated', () => {
      // ── THE PROPERTY, AND WHY IT IS ASSERTED OVER THE SHIPPED BYTES ──
      //
      // `process.stdout` is asynchronous when it is a pipe and `process.exit()` discards the
      // pending write queue, so a write followed immediately by a zero-exit delivers only
      // what the buffer already took. `packages/conformance/bin/host-cli.js` lines 32-37
      // record the measurement that made this a rule here — 0 of 2,577 characters — and
      // review finding CR-05 found the construct reintroduced in all five of these adapters,
      // reproduced at `1000 bytes: ok len 1000`, then `FAULT json` at 60 000, 200 000 and
      // 2 000 000. Measured against the pre-fix `migrate-adapter.js` on this machine: 65 536
      // of 200 165 bytes delivered, exit 0. A truncated answer is invalid JSON, `callAdapter`
      // records a `json` fault, and a whole family's verdicts become cantTell — attributed to
      // the host under test rather than to the pipe.
      //
      // WHY HERE AND NOT WHERE THE SIBLING SCAN LIVES. `tests/protocol.spec.js` already scans
      // `bin/` for this property and is the natural place to reach for. It is the PLAYWRIGHT
      // suite: one case there is three browser tests across Chromium, Firefox and WebKit,
      // against a WebKit wall whose trigger 05.5 measured at roughly eleven more tests of any
      // shape. ROADMAP criterion 4 is what makes that a decision rather than a preference.
      // This file already reads the shipped bytes and costs one node-side case.
      //
      // THE WINDOW IS DERIVED FROM INDENTATION, on the same grounds `protocol.spec.js` gives
      // for its own: every source file here is Prettier-formatted, so a continuation line of
      // a multi-line call is indented further than the statement that opens it. The window is
      // the write statement plus its continuations plus the ONE statement after it at the
      // same indentation — which is exactly where a discarding `process.exit(0)` sits.
      //
      // AND THE WINDOW CAN ONLY BE WRONG LOUDLY: too short and it reports a delivery that is
      // there, too long and it accepts nothing it should not, because the guarantee has to be
      // present rather than absent. Neither error mode is a silent pass.
      const lines = code.split('\n');
      const indentOf = (line) => line.length - line.trimStart().length;
      const sites = [];

      for (let index = 0; index < lines.length; index += 1) {
        if (!/\bprocess\.stdout\.write\s*\(/.test(lines[index])) continue;
        const indent = indentOf(lines[index]);
        const window = [{ line: index + 1, text: lines[index].trim() }];
        for (let below = index + 1; below < lines.length; below += 1) {
          if (lines[below].trim() === '') continue;
          window.push({ line: below + 1, text: lines[below].trim() });
          if (indentOf(lines[below]) <= indent) break;
        }
        sites.push({ line: index + 1, text: lines[index].trim(), window });
      }

      // FLOOR 1, THE ANSWER SITES. Every adapter writes at least one answer — that is what
      // an adapter IS. Zero means the pattern has stopped matching and the arm below is
      // grading an empty list, which is the vacuous-green failure this phase has caught
      // seven times already.
      expect(
        sites.length,
        `no standard-output write was found in ${name}. An adapter that answers nothing is ` +
          'not an adapter, so the scan has stopped matching and the check below is measuring ' +
          'air rather than reporting zero offenders.',
      ).toBeGreaterThan(0);

      // FLOOR 2, NON-EMPTY WINDOWS. A window holding only its own write line means the
      // forward walk found nothing, so the arm below cannot see what follows the write.
      expect(
        sites.filter((site) => site.window.length < 2).map((site) => `${name}:${site.line}`),
        'the delivery window of an answer site came back with nothing after the write, so ' +
          'the forward walk found nothing and that site is being graded against nothing',
      ).toEqual([]);

      // THE ARM. A site is guaranteed when the write carries a completion callback, or sets
      // an exit code and lets Node exit naturally, or is simply not followed by an immediate
      // zero-exit at all.
      const undelivered = sites
        .filter((site) => {
          const text = site.window.map((entry) => entry.text).join(' ');
          if (/=>\s*process\.exit\s*\(/.test(text)) return false;
          if (/\bprocess\.exitCode\b/.test(text)) return false;
          return /\bprocess\.exit\s*\(\s*0\s*\)/.test(text);
        })
        .map((site) => `${name}:${site.line} — ${site.text}`);

      expect(
        undelivered,
        'an answer is written and the process then ends immediately, which discards whatever ' +
          'of it the pipe had not already taken. Measured pre-fix in this directory: 65,536 ' +
          'of 200,165 bytes delivered with exit 0 — so the tier records a `json` fault and ' +
          'grades the family cantTell, blaming the host for a truncation the transport ' +
          'caused. Exit from the write callback, or set `process.exitCode` and let Node exit.',
      ).toEqual([]);
    });

    it('sets a stdin encoding before attaching its data handler', () => {
      // THE REQUEST SIDE OF THE SAME PIPE (review finding IN-03). An accumulator built with
      // `stdin += chunk` decodes each `Buffer` on its own, so a multi-byte character split
      // across a chunk boundary becomes U+FFFD and the subject is graded against a document
      // that is not the one the tier sent. This is CR-01's defect, on the request side, and
      // it was latent only because the corpus is ASCII — which is not a property of the
      // protocol, and not one a third party's content shares.
      //
      // ASSERTED BY SOURCE POSITION rather than by presence, because an encoding set AFTER
      // the handler is attached does nothing for the chunks already flowing. Position is the
      // property; presence is only half of it.
      const encodingAt = code.indexOf('setEncoding');
      const handlerAt = code.indexOf("stdin.on('data'");

      expect(
        handlerAt,
        `no stdin data handler was found in ${name}, so this case is checking nothing — ` +
          'either the accumulator was rewritten in a shape this scan cannot see, in which ' +
          'case teach it that shape, or the adapter no longer reads its request',
      ).toBeGreaterThan(-1);
      expect(
        encodingAt,
        `${name} attaches a stdin data handler without setting an encoding first, so a ` +
          'multi-byte character split across a pipe chunk boundary reaches it as U+FFFD and ' +
          'the subject is graded against a document the tier did not send (finding IN-03)',
      ).toBeGreaterThan(-1);
      expect(
        encodingAt,
        `${name} sets its stdin encoding at offset ${encodingAt}, AFTER attaching its data ` +
          `handler at ${handlerAt}. An encoding set late does nothing for the chunks already ` +
          'flowing, so the position is the property rather than the presence.',
      ).toBeLessThan(handlerAt);
    });
  });
}
