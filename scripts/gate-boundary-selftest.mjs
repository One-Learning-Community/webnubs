#!/usr/bin/env node
// Negative proof that the CONF-01 boundary rules actually fire.
//
// `pnpm gate:boundary-depcruise` passing tells you one of two things and does not
// distinguish them: either no file violates the boundary, or the forbidden rule's
// `from`/`to` patterns match nothing and it is incapable of reporting anything.
// A rule in the second state reports success forever. This script rules it out by
// manufacturing a violation and requiring depcruise to catch it.
//
// FOURTEEN PROBES COVERING EIGHT OF THE NINE RULES, AND THE ARITHMETIC IS STATED HERE
// RATHER THAN LEFT TO BE INFERRED FROM THE ARRAY'S LENGTH. Each probe runs on its
// own, with only its own violating file on disk, because a single run carrying two
// violations would pass even if one rule caught the other's file — which is the
// failure a self-test is least able to afford being blind to.
//
// That sentence read "ten probes covering six of the seven rules" until 2026-09-15,
// while the array held eleven and `.dependency-cruiser.cjs` held eight. It is the
// defect this file is about, committed by this file: a number stated in prose and
// checked by nobody. The final line prints both counts from the roster itself, which
// is what a reader should settle it against — this paragraph is orientation, and the
// constant below is the only one of the two that fails a build.
//
// The count is ASSERTED against `EXPECTED_PROBE_COUNT` rather than merely printed,
// and the number that ran is asserted separately from the number declared. Printing
// `PROBES.length` proves only that the array is as long as itself; a probe deleted
// in a hurry would take the printed number down with it and the summary would read
// as green. The two assertions are the difference between "fourteen probes ran" and
// "some probes ran".
//
// `conformance-must-not-import-implementation` gets THREE probes because its `to`
// is an alternation and an alternation is not one claim: a probe against the
// viewer says nothing about the branch naming the studio, and nothing at all about
// the branch naming a telemetry adapter. That last branch is not hypothetical
// caution. On 2026-08-17 the branch read `telemetry-[a-z]+` and the phase about to
// land was adding `packages/telemetry-scorm12` — the digits meant the rule would
// not have matched it, and the rule would have reported success forever exactly as
// this file's opening paragraph describes. It was found by executing the pattern.
// It was not found by this script, because this script had no probe for that
// branch. That is the whole argument for the probe below, made once, in the place
// where the omission happened.
//
// `spec-tools-may-read-only-the-conformance-registry` gets ONE, and it is the first
// probe here written against a rule whose `to` carries a `pathNot`. That changes what
// the probe has to prove. The other rules forbid a whole directory, so any module under
// it manufactures the violation; this one PERMITS exactly `src/index.js` and forbids the
// rest, which means there are two ways for it to be silently useless rather than one.
// It could match nothing — the failure this whole script exists for — or its exception
// could be so wide that nothing is forbidden, which reports success just as forever and
// looks even more deliberate in a diff. The probe imports `src/server.js` because that
// is the nearest module the exception does not cover: an exception widened from one file
// to `src/` fails here, and so does a `from` that stopped matching the tooling package.
// The permitted read is proven by the other half of the pair, `gate:boundary-depcruise`
// itself, which cruises the real `packages/spec-tools/src/coverage.js` on every run and
// must stay green while this probe stays red.
//
// `conformance-suite-must-not-import-markdown` and
// `conformance-suite-must-not-import-widget-base` get TWO EACH, and the second of each
// pair is there because the first pair proved a scope that had a hole in it. Their shared
// argument is D-14's — the suite serves these modules and must not import them — and a
// generalised argument is exactly the kind that gets a rule written and never checked,
// because the reasoning was already believed before the pattern was typed. The probe is
// what separates "the argument is sound" from "the rule fires".
//
// The second of each pair sits under `src/host-tier/` and was added
// alongside the widening of both rules from `src/(host|assertions)/` to all of `src/`.
// The `src/host/` probes went on passing for a whole phase while the directory holding
// this tranche's entire implementation was outside both rules. See the comment on the
// pair itself for the measurement.
//
// `spec-dir-has-no-code-deps` gets NONE, and the omission is recorded rather than
// left to be noticed. Manufacturing its violation means writing a `.js` file under
// `spec/`, whose entire property is that it holds no code — the D-13 repo-split
// check and this script would then have to know about each other, and a self-test
// that made another gate fragile would be buying its own evidence with somebody
// else's. It is the one rule here whose `from` is a directory nobody imports from
// by accident, which is the weakest reason of the six to distrust it and still a
// reason. Recorded as unproven.
//
// The final line reports the probe count, not a rule count, for the same reason.
//
// Every temporary file is removed in a `finally` block so a thrown error cannot
// leave a violating file behind for the next `gate:boundary-depcruise` to trip on.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEPCRUISE_BIN = join(REPO_ROOT, 'node_modules/.bin/depcruise');

// The roots must be the same three the root `gate:boundary-depcruise` script passes.
// A rule whose `from` names a directory the validator is not pointed at cannot fire,
// and a probe cruising fewer roots than the gate would report a rule broken that the
// gate is enforcing — or, far worse the other way round, would prove a rule against a
// root the gate never looks at. `widgets` joined the list on 2026-08-17 with the
// widget-tier probe below; if you change one, change the other in the same commit.
const CRUISE_ROOTS = ['packages', 'spec', 'widgets'];

// Asserted, not merely printed — see the header. Bump this only alongside a probe.
const EXPECTED_PROBE_COUNT = 14;

const PREAMBLE =
  '// Written and deleted by scripts/gate-boundary-selftest.mjs. Never commit this file.';

// Every import below is workspace-relative rather than a bare `@webnubs/*`
// specifier, on purpose: dependency-cruiser cannot match a `to` path pattern against a
// module it failed to resolve, it reports `couldNotResolve: true` for a bare specifier,
// and so a bare-specifier probe here would produce zero violations and this script would
// report that a rule is broken when it is not. A relative path resolves to a real module,
// which is what each rule's `to` pattern is written against.
//
// READ THIS BEFORE TRUSTING THE PARAGRAPH ABOVE TO MEAN THE RULES ARE COVERED.
// This comment used to add "`packages/conformance` has no `package.json` yet, so pnpm has
// linked no workspace dependency for a bare specifier to resolve through". That was true
// when written and IS NO LONGER TRUE. `packages/conformance/package.json` now declares
// `@webnubs/markdown` and `@webnubs/widget-base` as `workspace:*`, and pnpm has linked
// both under the package's own `node_modules/@webnubs/`. The bare form is therefore the
// form that RESOLVES at runtime, and the relative form probed below — three directory
// levels up — is the one nobody would ever write.
//
// The consequence, stated plainly because it was live for the length of one phase:
// `conformance-suite-must-not-import-markdown` and
// `conformance-suite-must-not-import-widget-base` fire ONLY on the form nobody writes.
// dependency-cruiser structurally cannot cover the other form, so this is not a defect to
// fix here — the probes below are correct for what depcruise can see, and the missing half
// is covered by a different mechanism rather than by a probe this script cannot express:
//
//   - `eslint.config.js` → `webnubs/conformance-suite-must-not-import-what-it-serves`
//     bans the bare AND sub-path specifiers across `packages/conformance/src/**`, which is
//     exactly the scope of the two depcruise rules. `no-restricted-imports` matches on the
//     written specifier and so does not care whether it resolves.
//     That glob read `src/host/**, src/assertions/**` until the widening, mirroring the
//     two depcruise rules — and both halves shared one hole, so the mechanism described
//     here as covering the other form did not cover it under `src/host-tier/` either.
//     Widening one half without the other would have left the bare form — the form that
//     actually resolves at runtime — unbanned in the directory that had just been proved
//     reachable, so both moved in the same commit.
//   - `packages/conformance/test/suite-must-not-import-what-it-serves.test.js` watches that
//     ban fire against the REAL repo-root config, and watches the negative cases stay clean
//     so the scope is proved right rather than merely strict.
//
// `gate-boundary-why.mjs` remains the check for a manifest-only leak, but note what it
// does NOT cover: its forbidden set is derived from
// `conformance-must-not-import-implementation` alone, and `@webnubs/markdown` is absent
// from that set by design, because the suite legitimately DECLARES the parser in order to
// serve it. It was never going to catch this.
//
// THE THREE `ajv` PROBES ARE THE DELIBERATE EXCEPTION TO EVERY WORD OF THAT
// PARAGRAPH, AND THEIR OWN COMMENTS SAY WHY. Read those before "fixing" one of them
// to match the others.
/**
 * `expectedFragment` is the string the violation report must contain. For five probes
 * it is a directory under `packages/`, because the import resolves. For the three
 * targeting the code-generating validator it is a bare specifier, because the import
 * deliberately does not resolve — see those probes' comments. `resolves` records which
 * of the two a probe is, so the failure message can say the right thing rather than
 * accusing the pattern of the exact property the probe was written to exercise.
 *
 * `expectedFromFragment` asserts WHICH `from` branch fired. It matters once a rule's
 * `from` is an alternation covering separate tiers: three probes below target
 * `browser-tier-must-not-import-code-generating-validator`, and the rule name alone
 * cannot tell `^widgets/` matching from `^packages/(…)/` matching. Running each probe
 * alone already makes a false PASS impossible — no other violating file is on disk, so
 * a branch that failed to match yields no violation and the run exits 0 — but without
 * this field the FAILURE arrives as "the rule did not fire" with no indication of
 * which branch is the broken one. The five older probes predate the field and do not
 * need it: each is the only probe for its `from`.
 *
 * `extraFiles` exists for a probe whose TARGET does not exist either. Some rules point
 * at packages this repository has not written yet, and a probe that waited for the
 * package would be a probe added after the first opportunity to cross the boundary.
 * Each such probe manufactures its own target and removes it in the same `finally`
 * block that removes the importer, so the two halves cannot get separated.
 *
 * @type {ReadonlyArray<{
 *   ruleName: string,
 *   tmpFile: string,
 *   violatingSource: string,
 *   extraFiles?: ReadonlyArray<{ path: string, source: string }>,
 *   expectedFragment: string,
 *   expectedFromFragment?: string,
 *   resolves: boolean,
 *   what: string,
 * }>}
 */
const PROBES = [
  {
    ruleName: 'conformance-must-not-import-implementation',
    tmpFile: join(REPO_ROOT, 'packages/conformance/src/boundary-selftest.tmp.js'),
    violatingSource: `${PREAMBLE}\nimport '../../viewer/src/index.js';\n`,
    expectedFragment: 'packages/viewer/',
    resolves: true,
    what: 'the suite importing the reference viewer',
  },
  {
    // THE SECOND PROBE FOR THE SAME RULE, AND IT IS NOT REDUNDANT. That rule's `to`
    // is an alternation; the probe above exercises the `viewer` branch and says
    // nothing at all about the `studio-editor` branch. A branch added to an
    // alternation and never probed is the same "reports success forever" state the
    // header describes, wearing a rule name that has already been proven once.
    //
    // `focus-field.js` is named rather than the package entry point because it is a
    // plain module with a small graph — the entry point pulls in every component and
    // makes this probe's cruise the slowest of the five for no gain in what it
    // proves. Named because it exists today, which is the precedent the widget-base
    // probe below set.
    ruleName: 'conformance-must-not-import-implementation',
    tmpFile: join(REPO_ROOT, 'packages/conformance/src/boundary-selftest-studio.tmp.js'),
    violatingSource: `${PREAMBLE}\nimport '../../studio-editor/src/focus-field.js';\n`,
    expectedFragment: 'packages/studio-editor/',
    resolves: true,
    what: 'the suite importing the studio editor',
  },
  {
    // THE THIRD PROBE FOR THAT RULE, AND THE ONE WHOSE ABSENCE COST SOMETHING.
    // The branch it exercises is `telemetry-[a-z0-9]+`. Until 2026-08-17 that class
    // was `[a-z]+`, which matches `telemetry-scorm` and does not match
    // `telemetry-scorm12` — so the first adapter named for the specification version
    // it targets would have sat outside the CONF-01 boundary while this script went
    // on printing that the rule was proven. It was proven: against `viewer` and
    // `studio-editor`. An alternation is not one claim, and two thirds of one is not
    // evidence about the third.
    //
    // BOTH SIDES OF THIS EDGE ARE MANUFACTURED, which is the point rather than a
    // compromise. When this probe was written `packages/telemetry-scorm12` did not
    // exist; it was written afterwards. A probe deferred until the package lands
    // is a probe added after the first opportunity to cross the boundary, and the
    // pattern it would then be checking is the pattern somebody already had to get
    // right without it. Manufacturing the target costs one more temporary file and
    // buys the check on the day the pattern is written.
    //
    // THE MANUFACTURED TARGET IS A `.tmp.js` FILE AND MUST NEVER BE A REAL SOURCE PATH.
    // It was originally `src/index.js`, on the reasoning that this is the shape the real
    // package would have "so when it lands this probe keeps working". It does not keep
    // working — it OVERWRITES the real file with a stub, cruises against the stub, and
    // then deletes the real file in cleanup, while this script prints PASSED. The day
    // `packages/telemetry-scorm12/src/index.js` landed, one run of this gate removed
    // it from the working tree, silently, with a green line on the console. Every other
    // probe in this roster already uses a `.tmp.js` name for exactly this reason; this
    // entry was the one that did not.
    //
    // The rename costs the probe nothing. The rule's `to.path` matches on the DIRECTORY
    // — `telemetry-[a-z0-9]+` — so what is asserted is the digit-carrying package name,
    // and `expectedFragment` below is the directory too. The file name was never part of
    // the claim.
    //
    // The digits in the directory name are the entire assertion. Renaming this to
    // `telemetry-scorm` would make the probe pass against the old broken pattern.
    ruleName: 'conformance-must-not-import-implementation',
    tmpFile: join(REPO_ROOT, 'packages/conformance/src/boundary-selftest-telemetry.tmp.js'),
    violatingSource: `${PREAMBLE}\nimport '../../telemetry-scorm12/src/boundary-selftest-target.tmp.js';\n`,
    extraFiles: [
      {
        path: join(REPO_ROOT, 'packages/telemetry-scorm12/src/boundary-selftest-target.tmp.js'),
        source: `${PREAMBLE}\nexport const SELFTEST_TARGET = true;\n`,
      },
    ],
    expectedFragment: 'packages/telemetry-scorm12/',
    resolves: true,
    what: 'the suite importing a telemetry adapter whose name carries digits',
  },
  {
    // Any module under `packages/widget-base/` serves as the target, because the
    // rule matches on the path pattern rather than on an entry point. `codes.js`
    // is named because it exists today; `src/index.js` does not yet.
    ruleName: 'conformance-suite-must-not-import-widget-base',
    tmpFile: join(REPO_ROOT, 'packages/conformance/src/host/boundary-selftest.tmp.js'),
    violatingSource: `${PREAMBLE}\nimport '../../../widget-base/src/codes.js';\n`,
    expectedFragment: 'packages/widget-base/',
    resolves: true,
    what: 'a suite host importing the widget substrate',
  },
  {
    // THE PROBE FOR THE SECOND HOST-PROVIDED MODULE, ADDED IN THE SAME COMMIT AS ITS
    // RULE, because .dependency-cruiser.cjs's header says a rule without a probe is a
    // rule nobody has evidence about and the diff is where that omission is visible.
    //
    // `src/tiers.js` is the target rather than `src/parse.js`, on the precedent the
    // studio probe above set: it is a real module that exists today with a small
    // graph, and the rule matches on the directory rather than on an entry point, so
    // what is asserted is `packages/markdown/` either way. The import is relative for
    // the reason the paragraph above the array gives.
    ruleName: 'conformance-suite-must-not-import-markdown',
    tmpFile: join(REPO_ROOT, 'packages/conformance/src/host/boundary-selftest-markdown.tmp.js'),
    violatingSource: `${PREAMBLE}\nimport '../../../markdown/src/tiers.js';\n`,
    expectedFragment: 'packages/markdown/',
    resolves: true,
    what: 'a suite host importing the reference Markdown parser',
  },
  // THE NEXT TWO PROBES ARE NOT REDUNDANT WITH THE TWO ABOVE, AND THE DIFFERENCE IS A
  // MEASURED HOLE RATHER THAN A PRECAUTION.
  //
  // The two probes above sit under `src/host/` and prove the scope those rules USED to
  // have: `^packages/conformance/src/(host|assertions)/`. They proved it correctly and
  // went on proving it while `src/host-tier/` — the directory Phase 05.6 wrote the entire
  // host tier into, band A and band B both — matched NEITHER branch, because `host-tier`
  // does not match `host/`. A probe that proves the branch a rule has says nothing about
  // the directory the rule was supposed to reach, which is this file's opening paragraph
  // applied to a `from` pattern instead of a `to` pattern.
  //
  // The hole was MEASURED, not inferred. A planted `import '@webnubs/markdown'` in
  // `packages/conformance/src/host-tier/render.js` passed `depcruise --validate` across
  // 675 modules with no violations, and passed eslint silently. The fix widened both
  // rules to `^packages/conformance/src/` and added these two probes in the same commit,
  // because `.dependency-cruiser.cjs`'s header says a rule without a probe is a rule
  // nobody has evidence about — and a rule WIDENED without a probe is worse, since the
  // widening is the part that has never been observed to do anything.
  //
  // Both carry `expectedFromFragment: 'host-tier'`. These two probes exist to prove ONE
  // DIRECTORY rather than a pattern, so a failure must say which `from` branch is broken
  // instead of reporting that the rule did not fire; the `src/host/` probes above would
  // still pass against a scope that had been narrowed back, and that asymmetry is the
  // whole point of running both pairs.
  //
  // Targets match the `src/host/` probes deliberately — `markdown/src/tiers.js` and
  // `widget-base/src/codes.js` — so the only variable between the pairs is the directory
  // the importer sits in. Imports are workspace-relative for the reason the long
  // paragraph above this array gives.
  {
    ruleName: 'conformance-suite-must-not-import-markdown',
    tmpFile: join(
      REPO_ROOT,
      'packages/conformance/src/host-tier/boundary-selftest-markdown.tmp.js',
    ),
    violatingSource: `${PREAMBLE}\nimport '../../../markdown/src/tiers.js';\n`,
    expectedFragment: 'packages/markdown/',
    expectedFromFragment: 'host-tier',
    resolves: true,
    what: 'the host tier importing the reference Markdown parser it serves',
  },
  {
    ruleName: 'conformance-suite-must-not-import-widget-base',
    tmpFile: join(
      REPO_ROOT,
      'packages/conformance/src/host-tier/boundary-selftest-widget-base.tmp.js',
    ),
    violatingSource: `${PREAMBLE}\nimport '../../../widget-base/src/codes.js';\n`,
    expectedFragment: 'packages/widget-base/',
    expectedFromFragment: 'host-tier',
    resolves: true,
    what: 'the host tier importing the widget substrate it serves',
  },
  {
    // THE HOST TIER'S BOUNDARY, AND THE ONE WHOSE ABSENCE WOULD BE HARDEST TO NOTICE.
    //
    // `conformance-suite-must-not-import-installer` is what keeps the host tier honest:
    // it GRADES the reference installer, over a subprocess, exactly as it would grade one
    // written in PHP. An import would make the tier unable to fail an installer that was
    // wrong, and — worse than the other rules here — it would ALSO make the tier pass on a
    // machine where the subprocess contract was broken, because it would never exercise it.
    //
    // The probe file sits under `src/host-tier/` because that is where an import would
    // actually be written. The rule's `from` is the whole package, deliberately, so this
    // probe proves the branch that matters rather than the whole pattern; a second probe
    // under `test/` would assert the same single-path `from` twice.
    ruleName: 'conformance-suite-must-not-import-installer',
    tmpFile: join(REPO_ROOT, 'packages/conformance/src/host-tier/boundary-selftest-installer.tmp.js'),
    violatingSource: `${PREAMBLE}\nimport '../../../installer/src/integrity.js';\n`,
    expectedFragment: 'packages/installer/',
    resolves: true,
    what: 'the host tier importing the reference installer it grades',
  },
  {
    // THE HOST TIER'S SECOND GRADED SUBJECT, ADDED IN THE SAME COMMIT AS ITS RULE
    // because .dependency-cruiser.cjs's header says a rule without a probe is a rule
    // nobody has evidence about, and the diff is where that omission is visible.
    //
    // WHAT IT PROVES: the rule named below fires when the host tier imports the
    // migration runner it grades. The tier reaches that runner as a subprocess over the
    // adapter protocol, exactly as it would reach one written in PHP, and an import
    // would make the tier unable to fail a runner that was wrong.
    //
    // WHY ITS ABSENCE WOULD BE HARD TO NOTICE, which is the reason it exists rather
    // than a reason it is nice to have. The rule's failure mode is silence: nothing in
    // this repository imports the runner from the suite today, so a rule whose `to`
    // pattern matched nothing — a package renamed, a pattern mistyped — would report
    // success on every run and go on reporting it for as long as the suite stayed
    // well-behaved. The moment the suite stopped being well-behaved is precisely the
    // moment nobody would be watching, because fifteen MIGRATE assertions would still
    // be green: they would be grading the runner against itself.
    //
    // `src/run.js` is the target rather than `src/record.js`: it is the runner's only
    // entry point, so it is the module an import written in earnest would actually
    // reach, and it is the same module `viewer-must-not-import-migrate`'s probe names.
    // The importer sits under `src/host-tier/` because that is where such an import
    // would be written, on the installer probe's precedent directly above. The rule's
    // `from` is the whole conformance package deliberately, so this probe proves the
    // branch that matters; a second probe under `test/` would assert the same
    // single-path `from` twice.
    //
    // The specifier is workspace-relative, not a bare `@webnubs/migrate`, for the
    // reason the long paragraph above this array gives: dependency-cruiser cannot match
    // a `to` pattern against a module it failed to resolve, so a bare-specifier probe
    // would collect zero violations and this script would report a working rule broken.
    ruleName: 'conformance-suite-must-not-import-migrate',
    tmpFile: join(REPO_ROOT, 'packages/conformance/src/host-tier/boundary-selftest-migrate.tmp.js'),
    violatingSource: `${PREAMBLE}\nimport '../../../migrate/src/run.js';\n`,
    expectedFragment: 'packages/migrate/',
    expectedFromFragment: 'packages/conformance/',
    resolves: true,
    what: 'the host tier importing the migration runner it grades',
  },
  {
    // THE FIRST PROBE AGAINST A RULE THAT PERMITS ONE MODULE AND FORBIDS THE REST, so
    // read the header paragraph about it before changing anything here.
    //
    // `src/server.js` is the target rather than an arbitrary file under the package,
    // and the choice is the assertion. It is a SIBLING of the one permitted module, so
    // an exception accidentally widened from `src/index.js` to `src/` — the most likely
    // way this rule gets weakened, because it is the edit that makes an inconvenient
    // failure go away — leaves this probe collecting no violation and fails the gate
    // here, in the one place that names the reason. A probe against, say,
    // `fixtures/` would survive that widening and go on printing PASSED.
    //
    // The import is workspace-relative for the reason the paragraph above the array
    // gives, and here it is doubly load-bearing: the rule's `pathNot` is written
    // against a RESOLVED path, so a probe whose import did not resolve would exercise
    // neither the rule nor its exception.
    ruleName: 'spec-tools-may-read-only-the-conformance-registry',
    tmpFile: join(REPO_ROOT, 'packages/spec-tools/src/boundary-selftest.tmp.js'),
    violatingSource: `${PREAMBLE}\nimport '../../conformance/src/server.js';\n`,
    expectedFragment: 'packages/conformance/src/server.js',
    expectedFromFragment: 'packages/spec-tools/',
    resolves: true,
    what: 'the spec tooling reaching past the conformance registry into the suite itself',
  },
  {
    // `run.js` is the runner's only entry point, so this probe targets the module a
    // render path would actually have to reach rather than an arbitrary file that
    // happens to sit under the same directory.
    ruleName: 'viewer-must-not-import-migrate',
    tmpFile: join(REPO_ROOT, 'packages/viewer/src/boundary-selftest.tmp.js'),
    violatingSource: `${PREAMBLE}\nimport '../../migrate/src/run.js';\n`,
    expectedFragment: 'packages/migrate/',
    resolves: true,
    what: 'the viewer importing the migration runner',
  },
  {
    // TWO THINGS ABOUT THIS PROBE ARE DELIBERATE AND BOTH LOOK LIKE MISTAKES.
    //
    // FIRST, IT IS A SINGLE-FILE COMPONENT RATHER THAN A PLAIN MODULE, AND THAT IS
    // THE POINT OF PUTTING IT HERE. Every rule in .dependency-cruiser.cjs is only
    // worth its severity if the walk sees inside a `<script>` block. An earlier change moved
    // a dynamic import of a widget-supplied address into `CustomFieldSlot.vue`'s
    // setup and twelve of thirteen cases in that change's own source walk stayed green,
    // because that walker reads text and does not know what a component is. This
    // probe converts "dependency-cruiser handles .vue" from a claim measured once
    // into a property re-proven on every run: if a future toolchain change stops the
    // cruise resolving `.vue`, this probe collects no violation and the gate fails
    // here — loudly, in the one place that names the reason — rather than everywhere
    // silently.
    //
    // SECOND, THE IMPORT IS A BARE SPECIFIER, WHICH THE PARAGRAPH ABOVE THE ARRAY
    // FORBIDS FOR EVERY OTHER PROBE. It is bare because it must be: this rule exists
    // to catch a browser-tier package reaching Ajv, and no browser-tier package
    // declares Ajv, so `import 'ajv'` from here CANNOT resolve — that is the whole
    // condition being guarded, not an accident of the probe. Measured 2026-08-16:
    // dependency-cruiser reports a module whose `source` is the string `ajv` with
    // `couldNotResolve: true`. A relative path to some file inside `node_modules`
    // would resolve, would fire, and would prove the rule against a shape that can
    // never occur — which is worse than no probe, because it would read as evidence.
    // If a later reader "fixes" this to a relative path, the rule reverts to matching
    // nothing on the only import anyone would actually write.
    ruleName: 'browser-tier-must-not-import-code-generating-validator',
    tmpFile: join(REPO_ROOT, 'packages/studio-editor/src/BoundarySelftest.tmp.vue'),
    violatingSource: [
      '<!-- Written and deleted by scripts/gate-boundary-selftest.mjs. Never commit this file. -->',
      '<script setup>',
      PREAMBLE,
      "import 'ajv';",
      '</script>',
      '',
      '<template><span /></template>',
      '',
    ].join('\n'),
    expectedFragment: 'ajv',
    resolves: false,
    what: 'a studio component importing the code-generating validator, from inside a .vue script block',
  },
  {
    // THE WIDGET TIER, WHICH THIS RULE COULD NOT SEE AT ALL UNTIL 2026-08-17.
    // `from` was four packages under `packages/`; `widgets/` was not among them and
    // is not under it. A widget is the artifact loaded into a CSP-constrained LMS
    // iframe — the exact deployment the no-`unsafe-eval` claim is made about — so the
    // one tier where an Ajv edge does the most damage was the one tier unenforced.
    //
    // Two things had to move together for this probe to mean anything, and if either
    // is reverted the probe fails rather than degrading quietly: the rule's `from`
    // gained `^widgets/`, and `CRUISE_ROOTS` gained `widgets`. Pointing the validator
    // at a directory and matching a pattern against it are separate conditions, and
    // failing the second silently is how the first one gets mistaken for enforcement.
    //
    // The import is bare for the same reason the probe above it is bare — read that
    // comment before changing this one. No browser-tier package declares Ajv, so
    // `import 'ajv'` cannot resolve, and that unresolvability IS the guarded
    // condition rather than a defect in the probe.
    ruleName: 'browser-tier-must-not-import-code-generating-validator',
    tmpFile: join(REPO_ROOT, 'widgets/boundary-selftest/src/index.tmp.js'),
    violatingSource: `${PREAMBLE}\nimport 'ajv';\n`,
    expectedFragment: 'ajv',
    expectedFromFragment: 'widgets/boundary-selftest/',
    resolves: false,
    what: 'a widget importing the code-generating validator',
  },
  {
    // `packages/markdown-lit` does not exist yet either; it is written later. It
    // renders Markdown into a widget's shadow root, so it ships to a browser for the
    // same reason `packages/markdown` does — and `^packages/(…|markdown)/` does not
    // match `packages/markdown-lit/`, because the alternation is followed by a `/`
    // and the name continues past it. That is the same class of defect as the
    // telemetry probe's: a pattern that looks like it covers a name and does not.
    // Both were found by execution. Both now have a probe.
    ruleName: 'browser-tier-must-not-import-code-generating-validator',
    tmpFile: join(REPO_ROOT, 'packages/markdown-lit/src/render.tmp.js'),
    violatingSource: `${PREAMBLE}\nimport 'ajv';\n`,
    expectedFragment: 'ajv',
    expectedFromFragment: 'packages/markdown-lit/',
    resolves: false,
    what: 'the Lit Markdown renderer importing the code-generating validator',
  },
];

function fail(message) {
  console.error(`gate:boundary-selftest FAILED — ${message}`);
  process.exit(1);
}

if (PROBES.length !== EXPECTED_PROBE_COUNT) {
  fail(
    `the roster declares ${PROBES.length} probes, but EXPECTED_PROBE_COUNT is ` +
      `${EXPECTED_PROBE_COUNT}. A probe was added or removed without the count moving with ` +
      'it. If the removal was deliberate, say so in the header and change the constant in ' +
      'the same commit — the constant exists so that deleting a probe costs a decision ' +
      'rather than a keystroke.',
  );
}

// NOTHING THIS SCRIPT MANUFACTURES MAY ALREADY EXIST, AND THE CHECK RUNS BEFORE ANY
// FILE IS WRITTEN. Every probe writes its files and then removes them unconditionally,
// which is correct for a file this script created and catastrophic for one it did not:
// the run overwrites committed source with a stub, cruises against the stub, deletes the
// real file, and prints PASSED. That is not hypothetical — probe 3 manufactured
// `packages/telemetry-scorm12/src/index.js`, and the day that file landed, one
// run of this gate removed it from the working tree with a green line on the console.
//
// The probe was renamed to a `.tmp.js` path, which fixes that instance. THIS CHECK IS
// WHAT FIXES THE CLASS. A future probe that names a real path fails here, loudly, before
// it can destroy anything — and the failure names the file, so the fix is obvious. It is
// deliberately a hard failure rather than a skip: a gate that quietly declined to run a
// probe is the "reports success forever" state this whole script exists to make
// impossible.
const collisions = PROBES.flatMap((probe) => filesFor(probe))
  .map((file) => file.path)
  .filter((path) => existsSync(path));
if (collisions.length > 0) {
  fail(
    'a probe would overwrite a file that already exists, and cleanup would then DELETE ' +
      'it:\n' +
      collisions.map((path) => `  ${path}`).join('\n') +
      '\nManufactured probe files must use a `.tmp.js` name that no real source file can ' +
      'take. If one of these is genuinely a leftover from an interrupted run, remove it by ' +
      'hand and run again.',
  );
}

// AND NOTHING AN EARLIER RUN LEFT BEHIND MAY BE SITTING THERE EITHER, WHICH IS A
// DIFFERENT FAILURE FROM THE ONE ABOVE AND NEEDS ITS OWN CHECK. The collision check
// covers paths the CURRENT roster names. It is blind to a probe file whose roster entry
// was later renamed or removed, and blind to one this script never wrote at all — and
// the `finally` that removes each probe is not reached by a SIGKILL, a `kill -9`, or a
// cancelled CI job, which is how a probe actually survives a run.
//
// WHY A STRAY PROBE IS WORSE THAN AN UNTIDY TREE, which is the reason this check is a
// hard failure: `packages/conformance/package.json` ships `src` in its `files` array,
// and every probe this script writes under the suite goes to
// `packages/conformance/src/`. A run killed mid-probe therefore leaves a DELIBERATE
// boundary violation inside the publishable source tree, and the next `pnpm pack` would
// carry it into a third party's `node_modules`. The next invocation of this gate is the
// first moment any process is in a position to notice, so it refuses here — by name —
// rather than writing fresh probes on top of the wreckage and reporting PASSED.
//
// THIS IS ONE OF TWO GUARDS, DELIBERATELY IN DIFFERENT PROCESSES. The failure is an
// interrupted process, and a guard that runs inside the process that gets interrupted
// cannot be the whole answer. The other is a negation entry for this same suffix in that
// `files` array, so a tree that IS poisoned still cannot publish a probe.
const PROBE_FILE_SUFFIX = /\.tmp\.[a-z]+$/;
const probeDirs = [
  ...new Set(PROBES.flatMap((probe) => filesFor(probe)).map((file) => dirname(file.path))),
];
const strays = probeDirs
  .filter((dir) => existsSync(dir))
  .flatMap((dir) =>
    readdirSync(dir)
      .filter((entry) => PROBE_FILE_SUFFIX.test(entry))
      .map((entry) => join(dir, entry)),
  );
if (strays.length > 0) {
  fail(
    'a temporary probe file from an earlier run is still on disk:\n' +
      strays.map((path) => `  ${path}`).join('\n') +
      '\nA previous run of this gate was interrupted before its `finally` block could ' +
      'remove it. That matters because `packages/conformance/package.json` ships `src` ' +
      'in its `files` array, so a probe left under `packages/conformance/src/` is a ' +
      'deliberate boundary violation sitting in the PUBLISHABLE source tree. Delete the ' +
      'file(s) listed above and run this gate again. Nothing was written on this run.',
  );
}

if (!existsSync(DEPCRUISE_BIN)) {
  fail(`dependency-cruiser is not installed at ${DEPCRUISE_BIN}. Run \`pnpm install\`.`);
}

/**
 * Every file a probe puts on disk: the violating importer, plus any target it had to
 * manufacture because the real package does not exist yet. Ordered importer-first so
 * the survivor report names the file a reader will recognise.
 *
 * @param {(typeof PROBES)[number]} probe
 * @returns {ReadonlyArray<{ path: string, source: string }>}
 */
function filesFor(probe) {
  return [{ path: probe.tmpFile, source: probe.violatingSource }, ...(probe.extraFiles ?? [])];
}

/**
 * Write one probe's files, cruise, and remove them again.
 *
 * Cleanup covers the directories this script had to create as well as the files
 * themselves, innermost first, so a probe whose target directory does not exist yet
 * leaves nothing behind either. `createdDirs` records only directories this call
 * actually made, which is what keeps a probe under `widgets/` from removing the
 * committed `widgets/` directory the whole gate depends on existing.
 *
 * @param {(typeof PROBES)[number]} probe
 * @returns {{status: number | null, output: string}}
 */
function cruiseAgainst(probe) {
  /** @type {string[]} */
  const createdDirs = [];

  const ensureDir = (path) => {
    if (existsSync(path)) return;
    ensureDir(dirname(path));
    mkdirSync(path);
    createdDirs.unshift(path);
  };

  const files = filesFor(probe);

  let result;
  try {
    for (const file of files) {
      ensureDir(dirname(file.path));
      writeFileSync(file.path, file.source, 'utf8');
    }

    result = spawnSync(DEPCRUISE_BIN, ['--validate', '.dependency-cruiser.cjs', ...CRUISE_ROOTS], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    });
  } finally {
    for (const file of files) rmSync(file.path, { force: true });
    for (const dir of createdDirs) rmSync(dir, { recursive: true, force: true });
  }

  if (result.error) {
    fail(`could not run dependency-cruiser for "${probe.ruleName}": ${result.error.message}`);
  }

  return { status: result.status, output: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

let probesFired = 0;

for (const probe of PROBES) {
  const { status, output } = cruiseAgainst(probe);

  if (status === 0) {
    console.error(output.trim());
    fail(
      `depcruise exited 0 against a file representing ${probe.what}. The ` +
        `"${probe.ruleName}" rule is not matching, so that half of the conformance ` +
        'boundary is unenforced and every future green run of gate:boundary-depcruise ' +
        "is meaningless. Check the rule's `from` and `to` path patterns in " +
        '.dependency-cruiser.cjs.',
    );
  }

  if (!output.includes(probe.ruleName)) {
    console.error(output.trim());
    fail(
      `depcruise exited ${status} but its output never names "${probe.ruleName}". ` +
        'Something else failed the run — that boundary rule itself is still unproven.',
    );
  }

  if (!output.includes(probe.expectedFragment)) {
    console.error(output.trim());
    fail(
      probe.resolves
        ? `the violation reported for "${probe.ruleName}" does not name a module under ` +
            `${probe.expectedFragment}, so the rule's \`to\` pattern matched an ` +
            'unresolved specifier rather than a real module.'
        : `the violation reported for "${probe.ruleName}" does not name "${probe.expectedFragment}". ` +
            "This probe's import is UNRESOLVABLE on purpose — see its comment — so the rule's " +
            '`to` pattern must have an alternative matching the raw specifier. A pattern ' +
            'written only against a node_modules path matches nothing here, and this rule ' +
            'then reports success forever against the one import anyone would write.',
    );
  }

  if (probe.expectedFromFragment && !output.includes(probe.expectedFromFragment)) {
    console.error(output.trim());
    fail(
      `"${probe.ruleName}" fired, but the violation never names ` +
        `"${probe.expectedFromFragment}" — so some OTHER branch of the rule's \`from\` ` +
        'matched, and the branch this probe exists to prove is still unproven. Check that ' +
        "the branch is present in the rule's `from` and that its directory is one of the " +
        `roots the cruise is pointed at (${CRUISE_ROOTS.join(', ')}).`,
    );
  }

  probesFired += 1;
  console.log(
    `gate:boundary-selftest — "${probe.ruleName}" fired against ${probe.what} ` +
      `(depcruise exited ${status}, violation named "${probe.expectedFragment}"` +
      `${probe.expectedFromFragment ? ` from "${probe.expectedFromFragment}"` : ''}).`,
  );
}

// THE LOOP RAN AS MANY TIMES AS THERE ARE PROBES. Asserted rather than assumed:
// `continue`, a filter, or an early `break` added later would each skip a probe while
// leaving every other line of output looking exactly as it does on a good run, which
// is the failure mode named in this file's first paragraph wearing this file's own
// clothes. The roster length was checked before the loop; this checks the loop.
if (probesFired !== EXPECTED_PROBE_COUNT) {
  fail(
    `${probesFired} of ${EXPECTED_PROBE_COUNT} probes ran. Some probe was skipped without ` +
      'failing, so the boundaries it covers are unproven and this run proves less than it ' +
      'appears to.',
  );
}

// Checked after every probe rather than inside each one, so a file a `finally`
// block failed to remove is caught even if a later probe recreated its own. Covers
// manufactured TARGETS as well as importers: a probe that leaves
// `packages/telemetry-scorm12/src/index.js` behind has fabricated a package, and the
// next `gate:boundary-why` run would derive a forbidden-package list from a directory
// this script invented — a false green built out of a false red's leftovers.
const survivors = PROBES.flatMap((probe) => filesFor(probe))
  .map((file) => file.path)
  .filter((path) => existsSync(path));
if (survivors.length > 0) {
  fail(`temporary files survived cleanup:\n${survivors.map((path) => `  ${path}`).join('\n')}`);
}

// PROBES, THEN DISTINCT RULES, AND BOTH NUMBERS RATHER THAN THE FLATTERING ONE.
// The array's length is the number of manufactured violations; it is not the number
// of rules proven, because two rules carry several probes each and one rule carries
// none. A line reading "8 boundary rules fired" would be a small lie in exactly the
// direction this whole script exists to make impossible.
const rulesProven = new Set(PROBES.map((probe) => probe.ruleName)).size;
console.log(
  `gate:boundary-selftest PASSED — ${probesFired} manufactured violations, each caught by ` +
    `the rule it targets, covering ${rulesProven} distinct boundary rules ` +
    `across roots [${CRUISE_ROOTS.join(', ')}] ` +
    '(spec-dir-has-no-code-deps has no probe; see the header). Every temporary file removed.',
);
