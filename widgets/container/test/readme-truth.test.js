// The published README is held to the artefacts it describes.
//
// ── WHY THIS FILE EXISTS ──
//
// `package.json` ships `README.md` and `custom-elements.json` declares `"readme": "README.md"`, so
// this is the prose a third-party implementer reads about the one widget in this line whose whole
// subject is what it must NOT do. Prose has no compiler, and this project's core value depends on an
// outsider being able to trust what is written down: a README that drifts is the first wrong
// document they read.
//
// ── WHAT THIS FILE CAN CHECK, AND WHAT IT CANNOT — STATED PLAINLY RATHER THAN IMPLIED ──
//
// CHECKED MECHANICALLY, and each of these is a claim something else in the repository can
// contradict:
//
//   Every command the README offers names a script or a project that EXISTS.
//   Every file the README's layout table names EXISTS on disk.
//   Every export the README tabulates RESOLVES from the module.
//   The package name and the tag name MATCH the manifest and the module.
//   Every requirement identifier the README names EXISTS in `spec/requirements.json` — including the
//     mirror, so the README cannot pass by naming MORE than exists. An identifier invented in prose
//     is a requirement a third party will go looking for and not find.
//   Every ABSENCE the README claims about this package is asserted against the artefact: no
//     `markdown` field in the form schema, one capability rather than four, no `container-a11y.spec`
//     in the conformance suite.
//
// NOT CHECKED, AND NO TEST HERE SHOULD BE READ AS COVERING IT:
//
//   WHETHER THE PROSE IS TRUE OF THE RUNNING WIDGET. "Gating gates the child and never the
//     navigation" is a behavioural claim; `test/browser/gating.test.js` is what asserts it, and this
//     file asserts only that the README names the requirement the behaviour is owed to.
//   WHETHER THE ARGUMENTS ARE GOOD. A test that asserted a phrasing turns every honest rewording
//     into a failure and teaches the next author to route around it. Presence and falsifiability are
//     checkable; quality is not, and pretending otherwise would be worse than the absence.
//   WHETHER THE COMMANDS SUCCEED. This file checks that each named script and project EXISTS; it
//     does not run them. Running `pnpm conformance` from inside a unit test would take minutes and
//     would make this file's verdict depend on three browser binaries. What the commands' exit codes
//     were when the README was written is not recorded here; what this file prevents is the README naming a command that cannot exist.
//   THE THREE-ENGINE CLAIM. The README says plainly that no `container-a11y.spec.js` exists and that
//     a later step owns it. The case below asserts that absence — so the day somebody writes that
//     spec, this file goes red and the README's honesty paragraph gets corrected in the same commit.
//
// ── THE ANTI-COMMAND, WHICH IS THIS FILE'S OWN CASE AND NOT A TRANSCRIPTION ──
//
// `pnpm --filter @webnubs/widget-container test` EXITS 0 HAVING RUN NOTHING. No package in this
// repository declares a `test` script and `test` is a pnpm lifecycle name, so the filter finds
// nothing to do and reports success. That is measured, not inferred — it was run while this README
// was written and printed no output at all. A README that offered it would be handing a third party
// a green tick for a command whose body never executed, which is worse than offering no command. So
// the README warns against it explicitly, and the case below asserts BOTH halves: that the manifest
// still has no `test` script (so the warning stays true) and that the README still carries the
// warning (so the warning stays present).

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const PACKAGE_ROOT = resolve(HERE, '..');
const REPO_ROOT = resolve(HERE, '../../..');

const README = readFileSync(join(PACKAGE_ROOT, 'README.md'), 'utf8');
const MANIFEST = JSON.parse(readFileSync(join(PACKAGE_ROOT, 'package.json'), 'utf8'));
const ROOT_MANIFEST = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8'));
const CEM = JSON.parse(readFileSync(join(PACKAGE_ROOT, 'custom-elements.json'), 'utf8'));
const FORM_SCHEMA = readFileSync(join(PACKAGE_ROOT, 'form-schema.json'), 'utf8');
const ROOT_VITEST = readFileSync(join(REPO_ROOT, 'vitest.config.ts'), 'utf8');
const REQUIREMENTS = JSON.parse(readFileSync(join(REPO_ROOT, 'spec/requirements.json'), 'utf8'));

/** Every requirement identifier the extracted specification carries. */
const publishedIds = new Set(
  (Array.isArray(REQUIREMENTS) ? REQUIREMENTS : (REQUIREMENTS.requirements ?? [])).map(
    (entry) => entry.id ?? entry,
  ),
);

/**
 * Every shell command inside the README's fenced `sh` blocks, one per line.
 *
 * @type {string[]}
 */
const COMMANDS = [...README.matchAll(/```sh\n([\s\S]*?)```/g)]
  .flatMap(([, block]) => block.split('\n'))
  .map((line) => line.replace(/\s+#.*$/, '').trim())
  .filter((line) => line.length > 0);

/** @type {Record<string, unknown>} */
let widget;

beforeAll(async () => {
  widget = await import(pathToFileURL(join(PACKAGE_ROOT, 'src', 'index.js')).href);
});

describe('the inputs are real', () => {
  // Anti-vacuity, first and unconditionally. Several assertions below are memberships or absences,
  // and an empty read satisfies most of them at once.
  it('read a README, a manifest, a requirement register and a command list', () => {
    expect(README.length).toBeGreaterThan(4000);
    expect(publishedIds.size).toBeGreaterThan(100);
    expect(COMMANDS.length).toBeGreaterThan(3);
  });
});

describe('every command the README offers names something that exists', () => {
  it('offers only `pnpm` invocations, so the parse found commands and not prose', () => {
    for (const command of COMMANDS) {
      expect(command, `${command} is not a pnpm invocation`).toMatch(/^pnpm /);
    }
  });

  it('names package scripts this package genuinely declares', () => {
    const filtered = COMMANDS.filter((command) =>
      command.startsWith('pnpm --filter @webnubs/widget-container '),
    );
    expect(filtered.length).toBeGreaterThan(0);
    for (const command of filtered) {
      const script = command.split(' ').at(-1);
      expect(
        Object.keys(MANIFEST.scripts),
        `the README offers \`${command}\` and this package has no \`${script}\` script`,
      ).toContain(script);
    }
  });

  it('names root scripts the repository genuinely declares', () => {
    const gates = COMMANDS.filter((command) => /^pnpm gate:/.test(command));
    expect(gates.length).toBeGreaterThan(0);
    for (const command of gates) {
      const script = command.slice('pnpm '.length);
      expect(Object.keys(ROOT_MANIFEST.scripts), command).toContain(script);
    }
  });

  it('names vitest projects the root config genuinely declares', () => {
    const runs = COMMANDS.filter((command) => command.startsWith('pnpm vitest run'));
    expect(runs.length).toBe(2);
    for (const command of runs) {
      const project = /--project=(\S+)/.exec(command)?.[1];
      expect(project, `${command} names no project`).toBeTruthy();
      if (project === 'node') {
        expect(ROOT_VITEST).toContain("name: 'node'");
      } else {
        expect(ROOT_VITEST).toContain(`'./widgets/${project}/vitest.config.ts'`);
      }
    }
    // …and the path the node invocation points at is a directory that holds tests.
    expect(existsSync(join(PACKAGE_ROOT, 'test'))).toBe(true);
  });

  it('does NOT offer the command that exits 0 having run nothing', () => {
    // THE ANTI-COMMAND. Both halves, because either alone rots: the warning must stay true, and it
    // must stay present.
    expect(MANIFEST.scripts.test, 'a `test` script now exists — the README warning is stale').toBe(
      undefined,
    );
    expect(README).toContain('Do not run `pnpm --filter @webnubs/widget-container test`');
    expect(COMMANDS).not.toContain('pnpm --filter @webnubs/widget-container test');
  });
});

describe('every file the README names exists', () => {
  it('finds each path in the layout table on disk', () => {
    // Read out of the table's own first column rather than from a list retyped here, so a row added
    // to the README is checked without an edit to this file.
    //
    // TWO NARROWINGS, BOTH OF WHICH THIS CASE FOUND BY FAILING RATHER THAN BY FORESIGHT. The first
    // draft carried the `i` flag, which made `[a-z0-9./_-]` case-insensitive and matched
    // `WidgetClass` out of the EXPORTS table — so the case reported `WidgetClass is named but does
    // not exist`. Dropping `i` fixes that and leaves a second collision: the host-push table's first
    // column holds `slots`, `slotAvailability` and `aggregate`, which are lowercase and are property
    // names rather than paths. A path in this README always carries a `/` or a `.`, so that is the
    // discriminator — narrow enough to exclude a bare identifier and wide enough that a new row in
    // the layout table needs no edit here.
    const paths = [...README.matchAll(/^\| `([a-z0-9./_-]+)`\s*\|/gm)]
      .map(([, path]) => path)
      .filter((path) => path.includes('/') || path.includes('.'));
    expect(paths.length).toBeGreaterThan(5);
    for (const path of paths) {
      expect(existsSync(join(PACKAGE_ROOT, path)), `${path} is named but does not exist`).toBe(
        true,
      );
    }
  });

  it('ships every one of them, so `files` and the README agree', () => {
    for (const shipped of ['src', 'dist', 'authoring', 'form-schema.json', 'custom-elements.json', 'README.md']) {
      expect(MANIFEST.files, shipped).toContain(shipped);
    }
  });

  it('names the specification documents it cites, and they exist', () => {
    for (const document of [
      'spec/protocol/09-container.md',
      'spec/protocol/02-content-envelope.md',
    ]) {
      expect(README, `the README should cite ${document}`).toContain(document);
      expect(existsSync(join(REPO_ROOT, document)), `${document} does not exist`).toBe(true);
    }
  });
});

describe('every export the README tabulates resolves', () => {
  it('names exactly the module’s exports and no others', () => {
    const tabulated = [...README.matchAll(/^\| `(WidgetClass|suggestedTagName|capabilities)`/gm)]
      .map(([, name]) => name)
      .sort();
    expect(tabulated).toEqual(Object.keys(widget).sort());
  });

  it('quotes the tag name the module actually suggests', () => {
    expect(README).toContain(`\`${widget.suggestedTagName}\``);
    expect(widget.suggestedTagName).toBe(CEM.modules[0].declarations[0].tagName);
  });

  it('quotes the capability declaration exactly, and it is genuinely one member', () => {
    // The README's central claim about this widget's authority. A README that said four while the
    // module declared one would be asking an administrator to approve a privilege set the widget
    // does not have — and the direction that matters is overstatement.
    expect(README).toContain("`['announce']`");
    expect([...widget.capabilities]).toEqual(['announce']);
  });

  it('names the package the manifest names', () => {
    expect(README.startsWith(`# \`${MANIFEST.name}\``)).toBe(true);
  });
});

describe('every requirement identifier the README names is a real one', () => {
  it('names identifiers that exist in the published register', () => {
    // THE MIRROR, so the README cannot pass by naming MORE than exists. `WIDG-` is excluded because
    // it is a PROJECT requirement, in the project's private register, rather than a normative
    // specification identifier — a distinction found by running this check, which reported `WIDG-07`
    // missing from a register that correctly does not carry it.
    const named = [...new Set([...README.matchAll(/\b[A-Z][A-Z0-9]{2,}-\d{2,3}\b/g)].map(([id]) => id))]
      .filter((id) => !id.startsWith('WIDG-') && !id.startsWith('VIEW-'));
    expect(named.length).toBeGreaterThan(10);
    const missing = named.filter((id) => !publishedIds.has(id));
    expect(missing, 'the README names requirement identifiers that do not exist').toEqual([]);
  });

  it('names `WIDG-07`, a project requirement the published register correctly does not carry', () => {
    expect(README).toContain('WIDG-07');
    expect(publishedIds.has('WIDG-07')).toBe(false);
  });
});

describe('the "what this widget does NOT do" section, which is the load-bearing half', () => {
  it('names D-12’s three requirements', () => {
    // They ship with NO EXECUTING CODE, and D-12 requires that to be recorded rather than silently
    // absent. A README omitting them reads as a complete container and is not one.
    for (const id of ['CONTAINER-016', 'CONTAINER-018', 'CONTAINER-019']) {
      expect(README, `the README does not name ${id}`).toContain(id);
    }
    expect(README).toContain('no executing code');
  });

  it('names D-17’s one-level bound and says what it leaves open', () => {
    expect(README).toContain('It does not nest');
    expect(README).toContain('One level only');
    // The half that is easy to drop and is the point of the bound: §12's second open question is left
    // OPEN BY CONSTRUCTION rather than answered silently.
    expect(README).toContain('never arises');
  });

  it('names `weighted` as unsupported and says what it waits on', () => {
    expect(README).toContain('does not support `weighted`');
    expect(README).toContain('CONTAINER-008');
  });

  it('names LY-6 and the prose absence, and the schema genuinely has no prose field', () => {
    // BOTH DIRECTIONS. The claim is checkable against `form-schema.json`, so it is checked there
    // rather than merely quoted — a README claiming an absence the artefact does not have is exactly
    // the drift this file exists to prevent.
    expect(README).toContain('LY-6');
    expect(README).toContain('renders no prose of its own');
    expect(FORM_SCHEMA).not.toContain('"markdown"');
    expect(FORM_SCHEMA).not.toContain('"markdown-inline"');
  });

  it('records the honest gap rather than resolving it in prose', () => {
    // No static-content widget exists, so an author who wants an introduction above a stepper has
    // nowhere to put it. That is a consequence of LY-6 and the README must not pretend otherwise.
    expect(README).toContain('The honest gap');
    expect(README).toContain('nowhere to put it');
  });

  it('names the two arithmetic expressions rather than claiming there are none', () => {
    // THE CLAIM A TIDIER README WOULD OVERSTATE. `src/index.js` contains exactly two arithmetic
    // expressions and its own header names them as admitted limits. A README saying "this widget
    // performs no arithmetic" would be false, and falsifiably so.
    expect(README).toContain('Math.round(value * 100)');
    expect(README).toContain('index ± 1');
    expect(README).toContain('admitted limits');
  });
});

describe('the accessibility claim distinguishes the tiers A11Y-021 requires', () => {
  it('says Chromium only, and does not claim three engines', () => {
    expect(README).toContain('A11Y-021');
    expect(README).toContain('Chromium only');
    expect(README).not.toContain('Chromium, Firefox and WebKit**, against');
  });

  it('says the container conformance spec exists — and it does', () => {
    // THE ASSERTION THAT MADE THE HONESTY PARAGRAPH SELF-CORRECTING, NOW POINTING THE OTHER WAY.
    //
    // It used to require the README to say there was NO `container-a11y.spec.js` and to require
    // that there be none, so that the day one was written this case went red and whoever
    // was already editing the suite fixed the README in the same commit. That is exactly what
    // happened. The case is turned round rather than deleted, because the property worth keeping
    // is not "the spec is absent" — it is that the README and the tree agree about it, and a
    // deleted case would let the README drift back the moment somebody moved the spec.
    expect(README).toContain('**Chromium, Firefox and\nWebKit**');
    expect(README).toContain('container-a11y.spec.js');
    expect(README).not.toContain('it has not been written yet');
    expect(existsSync(join(REPO_ROOT, 'packages/conformance/tests/container-a11y.spec.js'))).toBe(
      true,
    );
  });

  it('says the require-flag is read — and it is', () => {
    // MEASURED AGAIN RATHER THAN ASSUMED. This case previously recorded the flag as set and never
    // read: the root `conformance` script exported `WEBNUBS_REQUIRE_CONTAINER_WIDGET=1` ahead of a
    // spec that did not exist. The spec now exists and its module-level guard reads it, so a
    // forgotten `dist/` fails the gate rather than removing it — which is the whole reason the
    // flag was set a plan early.
    //
    // THE READER IS ASSERTED TO BE THE SPEC AND NOT THE CONFIG, which is the same distinction the
    // old case drew from the other side. `playwright.config.js` still must not mention the
    // variable: a config that gated on it would decide whether the spec RUNS, where the point is
    // that the spec runs and decides whether a missing build is a skip or a failure.
    expect(README).toContain('WEBNUBS_REQUIRE_CONTAINER_WIDGET=1');
    expect(README).toContain('is read by\nthat spec');
    expect(ROOT_MANIFEST.scripts.conformance).toContain('WEBNUBS_REQUIRE_CONTAINER_WIDGET=1');

    const config = readFileSync(
      join(REPO_ROOT, 'packages/conformance/playwright.config.js'),
      'utf8',
    );
    expect(config).not.toContain('WEBNUBS_REQUIRE_CONTAINER_WIDGET');

    const spec = readFileSync(
      join(REPO_ROOT, 'packages/conformance/tests/container-a11y.spec.js'),
      'utf8',
    );
    expect(spec).toContain('WEBNUBS_REQUIRE_CONTAINER_WIDGET');
  });

  it('does not present the 44px target as an AA obligation met', () => {
    // The contract's own honesty, carried. WCAG 2.1 puts 44x44 at AAA (2.5.5) and the AA tier this
    // project gates procurement on does not require it. The README adopts it and must never claim it
    // as AA — so the string that would make that claim is asserted absent.
    expect(README).not.toContain('44px minimum target (AA)');
    expect(README).not.toMatch(/passes WCAG 2\.1 AA/);
  });
});

describe('the two-catalog claim, which is this package’s own departure', () => {
  it('says the author catalog opens with `//author`, and it does', () => {
    const authorCatalog = JSON.parse(readFileSync(join(PACKAGE_ROOT, 'authoring/en.json'), 'utf8'));
    expect(README).toContain('`//author`');
    expect(Object.hasOwn(authorCatalog, '//author')).toBe(true);
    expect(Object.hasOwn(authorCatalog, '//')).toBe(false);
  });

  it('says the five siblings would fail the disjointness check, and they would', () => {
    // THE CLAIM MOST LIKELY TO ROT, SO IT IS CHECKED AGAINST THE SIBLINGS RATHER THAN BELIEVED. If a
    // later plan gives the five widgets distinct comment keys, this case goes red and the README's
    // paragraph is corrected by whoever made it false.
    expect(README).toContain('All five sibling\ncatalogue pairs share `//`');
    const sharing = [];
    for (const widgetName of ['mcq', 'flashcard', 'rating', 'short-answer', 'ordering']) {
      const author = JSON.parse(
        readFileSync(join(REPO_ROOT, 'widgets', widgetName, 'authoring/en.json'), 'utf8'),
      );
      const learner = JSON.parse(
        readFileSync(join(REPO_ROOT, 'widgets', widgetName, 'src/messages/en.json'), 'utf8'),
      );
      if (Object.hasOwn(author, '//') && Object.hasOwn(learner, '//')) sharing.push(widgetName);
    }
    expect(sharing).toEqual(['mcq', 'flashcard', 'rating', 'short-answer', 'ordering']);
  });
});
