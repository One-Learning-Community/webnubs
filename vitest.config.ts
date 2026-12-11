import { defineConfig } from 'vitest/config';

// Root test config, discovered by every package's tests.
//
// Two projects, and the split is deliberate rather than incidental.
//
// `node` is where almost everything lives, because almost everything this repo
// tests — the spec requirement extractor, the Markdown tier configuration, the
// envelope validators — is plain data transformation. A tree of objects needs
// no browser, and running one would only make the suite slower and flakier.
//
// `browser` is scoped as narrowly as it can be: the math rendering test, and
// nothing else. That test asserts a real DOM node comes out of the renderer,
// so approximating the DOM would remove the only thing under test. JSDOM and
// happy-dom are not options here — they approximate shadow DOM and cannot do
// colour contrast at all, and this repo's accessibility claims are gated on
// real-browser behaviour.
//
// Adding a file to the browser project is a real cost — it makes the suite
// depend on a downloaded browser binary. Add one only when DOM fidelity is the
// property being asserted.
//
// `studio` is the third project and the second browser one. It is separate from
// `browser` rather than folded into it because it needs the Vue plugin, and a
// project that transforms single-file components is a different environment from
// one that does not. Its tests earn the browser cost on the same terms: schema
// rendering, reactivity, and event delivery are properties of a live document,
// and an approximated one would satisfy them by construction.
//
// Both browser projects are defined in the packages that own them
// (`packages/markdown/vitest.config.ts`, `packages/studio-editor/vitest.config.ts`)
// rather than inline here. Vitest 4.1 takes `browser.provider` as a factory
// imported from `@vitest/browser-playwright`, and under pnpm only a package that
// declares that dependency can resolve it — so each project config sits next to
// the package that owns the dependency. See those files for the rest.
//
// `BROWSER_INCLUDE` must mirror those projects' `include` arrays exactly. It is
// the `node` project's exclude list, so a file listed in one and missing here
// runs twice — once in the wrong environment, silently.
// `apps/*` is here because `apps/studio-harness` is the first member of a directory
// this repository has never had, and the workspace globs it. Its tests are pure
// logic — which config comes back from the runner, and whether an envelope was
// written — so they belong in the fast project; the visual half of that application
// is asserted against the same components in `packages/studio-editor`'s browser
// tests. Nothing under `apps/` is in `BROWSER_INCLUDE`, so nothing runs twice.
//
// `widgets/*` IS THE THIRD ENTRY IN `NODE_INCLUDE` AND ITS ABSENCE WAS A REAL HOLE.
// `widgets/` is globbed by `pnpm-workspace.yaml` and is where the reference widgets
// live, but neither `packages/*` nor `apps/*` matches `widgets/mcq/test/score.test.js`.
// Every node test written under `widgets/` therefore ran nowhere at all, reported
// nothing, and looked in the repository exactly like a test that passes. Verified by
// executing both globs against that path before the entry was added.
//
// `packages/viewer/test/browser/**/*.test.js` IS A GLOB RATHER THAN A FILE, AND SO
// WILL THE MCQ'S ENTRY BE. The two entries above it name single files because the
// projects that own them enumerate their files; the viewer project instead decides
// membership by DIRECTORY, so there is nothing to enumerate and nothing to forget to
// enumerate. `packages/viewer/vitest.config.ts` carries the same string, character for
// character, and `packages/viewer/test/browser-include-mirror.test.js` asserts the two
// are equal rather than leaving this comment to be believed. See that config's header
// for why the explicit-list precedent is not followed.
//
// `widgets/mcq/test/browser/**/*.test.js` IS THE MCQ'S ENTRY AND IT IS THE SAME SHAPE. The
// widget tier is not under `packages/`, which is why `widgets/*` had to be added to
// `NODE_INCLUDE` above before any of this could run at all. `widgets/mcq/vitest.config.ts`
// carries this string character for character and
// `widgets/mcq/test/browser-include-mirror.test.js` asserts it.
//
// `widgets/flashcard/test/browser/**/*.test.js` IS THE SECOND WIDGET'S ENTRY, ADDED AFTER
// THE FIRST, AND THE THIRD PROJECT TO DECIDE MEMBERSHIP BY DIRECTORY. Its arrival is what turns
// the widget-tier glob from a one-off into a convention, and the two prefixes are asserted
// non-colliding by `widgets/flashcard/test/browser-include-mirror.test.js` — if either were
// ever widened to cover the other's tree, both projects would claim the same files and every
// one of them would run twice. `NODE_INCLUDE` needed NO edit for it: `widgets/*` already
// covers `widgets/flashcard/test/*.test.js`, which is the whole point of the glob added earlier.
//
// `widgets/rating/test/browser/**/*.test.js` AND `widgets/short-answer/test/browser/**/*.test.js`
// ARE THE THIRD AND FOURTH WIDGET ENTRIES, ADDED WITH THE RATING AND SHORT ANSWER WIDGETS. FOUR PREFIXES UNDER
// ONE DIRECTORY IS WHERE THE COLLISION RISK STOPS BEING HYPOTHETICAL: `widgets/*/test/browser/
// **/*.test.js` is what somebody writes when they notice they have typed nearly the same
// string four times, and it swallows all four trees at once so every widget browser file is
// claimed by two projects and runs twice. Each widget's own `browser-include-mirror.test.js`
// now compares against EVERY other widget's convention rather than only against the ones that
// existed when it was written, which is the only arrangement where removing a prefix is
// visible from any of the four files rather than from whichever one happened to name it.
//
// `widgets/ordering/test/browser/**/*.test.js` IS THE FIFTH WIDGET ENTRY, ADDED WITH THE ORDERING WIDGET.
// It was written as the LAST — "five is the final count", on the Rating's note having
// predicted two further growths in phase 05.3 and both having happened — and that sentence
// was true of the phase it was written in and is no longer true of this repository. It is
// corrected here rather than deleted, because a reader who arrives at any of the five widget
// mirror tests still finds the old wording and is owed the reason it moved.
//
// `widgets/container/test/browser/**/*.test.js` IS THE SIXTH, ADDED WITH THE CONTAINER, and the
// container is a widget in a sense the other five are not: it holds them. PROJECT.md's
// seventeenth key decision admits it to v1 as `WIDG-07` and `VIEW-06`, which is what struck
// the clause saying the container section was specified with nothing implementing it.
//
// SIX PREFIXES UNDER ONE DIRECTORY, AND THE COLLISION RISK THE FIFTH ENTRY NAMED IS
// UNCHANGED BY THE SIXTH: `widgets/*/test/browser/**/*.test.js` is what somebody writes when
// they notice they have typed nearly the same string six times, and it swallows all six trees
// at once so every widget browser file is claimed by two projects and runs twice. The five
// existing mirror tests each compare against every OTHER widget's convention as it stood when
// the fifth landed; a sixth mirror file, and the sixth entry in each of their neighbour lists,
// is owed and is deferred rather than done here — the five
// files are outside the scope of the change this comment sits in, and a partial edit across them would leave
// the twenty-five comparisons in a state no one file could describe.
//
// THIS ENTRY MATCHES NO FILE ON DISK AS OF THE PLAN THAT ADDED IT, and that is deliberate
// rather than premature. The Ordering widget starts with two pure modules — a score model and a
// state codec, neither of which has a DOM — and its browser files arrive later, which touch no config because membership is a directory. The entry is here now
// because the alternative is a root array that lags the project by several steps, and a lagging
// exclude list is exactly how a browser file ends up running under `node` as well.
//
// THE THREE KIT-GENERATED WIDGETS ARE NAMED HERE TOO, AND THEY ARE ROOTED DIFFERENTLY.
// `widgets/fill-blanks`, `widgets/matching` and `widgets/true-false` were generated by
// `@webnubs/nub-kit`, whose template roots each widget's project at ITSELF (see the kit
// template's `vitest.config.ts`): its include is `test/browser/**/*.test.js` relative to its own
// directory, so the same file works in a temporary probe or in somebody else's repository. Each
// is still named in `BROWSER_INCLUDE`, so the node project never claims its browser files, and
// in `projects`, so they run at all. A widget generated into `widgets/` later is added to both
// the same way; until it is, its browser files run under `node` and fail, loudly. A kit
// widget's distribution suite is `test/distribution.test.mjs` under `node --test`, which no
// include pattern matches, and runs from the widget's own `test` script.
const NODE_INCLUDE = [
  'packages/*/test/**/*.test.{js,ts}',
  'apps/*/test/**/*.test.{js,ts}',
  'widgets/*/test/**/*.test.{js,ts}',
];
// `packages/widget-base/test/default-host-preferences.test.js` IS A SINGLE FILE RATHER
// THAN A DIRECTORY GLOB, AND THE ASYMMETRY WITH THE THREE ENTRIES BELOW IT IS DELIBERATE.
// The viewer and the two widget projects expect to grow browser tests, so they decide
// membership by directory and there is nothing to forget to enumerate. `widget-base`
// expects not to: `test/connect-host.test.js` argues at length that an `EventTarget` is
// all `connectHost` needs, and the one exception is the default host's media-feature read,
// which has no meaning outside an engine that has one. Naming the file keeps a second
// browser test here an argument somebody has to make rather than a file dropped in a
// directory. `packages/widget-base/vitest.config.ts` carries this string character for
// character and `packages/widget-base/test/browser-include-mirror.test.js` asserts it.
//
// `packages/markdown/test/no-html.test.js` IS THE SECOND MARKDOWN ENTRY AND IT IS HERE FOR A
// REASON THAT IS NOT THE ONE STATED ABOVE, WHICH IS WHY IT IS WRITTEN DOWN RATHER THAN LEFT TO
// LOOK LIKE THE RULE LOOSENING. DOM fidelity is not what that file asserts — it asserts that no
// raw-markup node can exist in a parsed tree, over the set of node types present. What put it
// here is that the artefact it now covers, `packages/markdown/dist/parse.js`, CANNOT BE IMPORTED
// WHERE THERE IS NO DOM: it resolves `decode-named-character-reference`'s `browser` condition to
// a module that runs `document.createElement('i')` at module scope. A stubbed `document` was
// rejected rather than overlooked — that file's character-reference case puts the decoder on the
// path being asserted, so a stub would prove a lookup table in a test file decodes `lt` to `<`.
// `packages/markdown/test/registry-in-built-bytes.test.js` DOES stub `document` and stays in the
// `node` project, because nothing in it parses and so nothing in it decodes. The two files
// together are the distinction, and `packages/markdown/vitest.config.ts` carries the same
// argument.
//
// THAT SECOND ENTRY IS ALSO WHAT GAVE `packages/markdown` A MIRROR TEST AND A REPO-ROOTED
// PROJECT. Until it arrived, that project used package-relative include paths, so its string
// and this one could not be compared at all, and nothing asserted they agreed. One file made
// that survivable; two double the drift surface.
//
// `packages/markdown-lit/test/rendering-stability.test.js` IS THE SEVENTH PROJECT'S ONE ENTRY,
// AND IT IS HERE FOR THE SAME REASON `no-html.test.js` IS — NOT FOR DOM FIDELITY. It asserts on
// template statics and bound values, exactly as `packages/markdown-lit/test/render.test.js` does,
// and `render.test.js` stays in `node`. What put this one here is the artefact it compares
// against: it parses one corpus through `packages/markdown/src/parse.js` AND through
// `packages/markdown/dist/parse.js`, and the built form cannot be imported where there is no
// `document`. A stub was rejected on `no-html.test.js`'s argument, transferred — the corpus puts
// the character-reference decoder on the path being compared, so a stub would make "the two
// resolutions agree" partly a statement about the stub. The plan that commissioned the file
// predicted it would need no browser; that prediction was measured and was wrong, and the
// measurement is recorded in `packages/markdown-lit/vitest.config.ts` beside the include.
const BROWSER_INCLUDE = [
  'packages/widget-base/test/default-host-preferences.test.js',
  'packages/widget-base/test/lit-adapter.test.js',
  'packages/widget-base/test/solid-adapter.test.js',
  'packages/viewer/test/browser/**/*.test.js',
  'widgets/mcq/test/browser/**/*.test.js',
  'widgets/flashcard/test/browser/**/*.test.js',
  'widgets/rating/test/browser/**/*.test.js',
  'widgets/short-answer/test/browser/**/*.test.js',
  'widgets/ordering/test/browser/**/*.test.js',
  'widgets/container/test/browser/**/*.test.js',
  // The kit-generated widgets: see the note above `NODE_INCLUDE`. No apostrophe in a comment
  // inside this array: the mirror tests read it with a quote-pair regex.
  'widgets/fill-blanks/test/browser/**/*.test.js',
  'widgets/matching/test/browser/**/*.test.js',
  'widgets/true-false/test/browser/**/*.test.js',
  // The Solid build of true-false, which also runs the Lit build tests against itself.
  'widgets/true-false-solid/test/browser/**/*.test.js',
  'packages/markdown/test/math.test.js',
  'packages/markdown/test/no-html.test.js',
  'packages/markdown-lit/test/rendering-stability.test.js',
  'packages/markdown-dom/test/browser/**/*.test.js',
  'packages/studio-editor/test/browser-project.test.js',
  'packages/studio-editor/test/formkit-layout-engine.test.js',
  'packages/studio-editor/test/render-builtins.test.js',
  'packages/studio-editor/test/chrome-builtin.test.js',
  'packages/studio-editor/test/repeat-group.test.js',
  'packages/studio-editor/test/live-region.test.js',
  'packages/studio-editor/test/markdown-field.test.js',
  'packages/studio-editor/test/custom-field.test.js',
  'packages/studio-editor/test/chrome-custom.test.js',
  'packages/studio-editor/test/migration-notice.test.js',
  'packages/studio-editor/test/publish-gate.test.js',
  'packages/studio-editor/test/preview.test.js',
];

export default defineConfig({
  test: {
    // F-89: a default-parallel run on a loaded machine timed out importing whole widget
    // modules in files no change touched. Four workers passed 5198/5198 on 2026-09-29.
    maxWorkers: 4,
    projects: [
      {
        test: {
          name: 'node',
          include: NODE_INCLUDE,
          exclude: BROWSER_INCLUDE,
          environment: 'node',
          // F-89: a case that import()s a whole widget can take seconds under contention;
          // five is a budget for the code, not for the machine.
          testTimeout: 30_000,
          hookTimeout: 30_000,
          // F-89, measured 2026-09-30: under load the node cases starve beside the browser
          // projects' Chromium instances, not beside each other; alone they pass at a load
          // average of 80. So the node project runs as its own group, after the browser ones.
          sequence: { groupOrder: 1 },
        },
      },
      './packages/widget-base/vitest.config.ts',
      './packages/markdown/vitest.config.ts',
      './packages/markdown-lit/vitest.config.ts',
      './packages/markdown-dom/vitest.config.ts',
      './packages/studio-editor/vitest.config.ts',
      './packages/viewer/vitest.config.ts',
      './widgets/mcq/vitest.config.ts',
      './widgets/flashcard/vitest.config.ts',
      './widgets/rating/vitest.config.ts',
      './widgets/short-answer/vitest.config.ts',
      './widgets/ordering/vitest.config.ts',
      './widgets/container/vitest.config.ts',
      // The kit-generated widgets, each rooted at itself.
      './widgets/fill-blanks/vitest.config.ts',
      './widgets/matching/vitest.config.ts',
      './widgets/true-false/vitest.config.ts',
      './widgets/true-false-solid/vitest.config.ts',
    ],
  },
});
