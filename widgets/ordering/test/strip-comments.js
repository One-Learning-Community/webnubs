// The comment stripper the widget's source scans share.
//
// NOT A TEST FILE, AND THE DISTINCTION IS OPERATIONAL RATHER THAN TIDY. Two scans need this
// function — `export-contract.test.js` and `no-live-region.test.js` — and a test file that
// imported another test file would REGISTER that file's describe blocks inside its own, so
// every case in it would run twice and a failure would name the wrong file. A plain module
// has no describes to bring with it.
//
// ── THIS IS `widgets/short-answer/test/strip-comments.js`, AND EVERY DEPARTURE IS MARKED ──
//
// Its consumer list is the same two files, so that half is transcribed unchanged.
//
// The paragraph headed "ONE COPY RATHER THAN TWO" in the Flashcard's original was reworded
// once already, already, because copied verbatim into a third package it stated
// something false about the repository it had arrived in. THE SCOPE OF THAT ARGUMENT IS ONE
// PACKAGE, NOT THE REPOSITORY. Within a package there is meant to be one copy, because the
// stripper is itself a scanner with its own defects — its line-comment rule reaches inside
// string literals, found in an earlier review — and a second copy inside one
// package would be a second place to fix them and one place to forget. ACROSS packages there
// is one copy each, and that is deliberate on the same terms as every other file in this
// battery: a widget package is the unit a third party copies, and a shared test helper
// hoisted into a workspace package would be a file from this repository that their project
// needs in order to run their own tests.
//
//   AND ON THIS PACKAGE THE ONE-COPY-PER-PACKAGE HALF IS ALREADY FALSE, WHICH IS RECORDED
//   HERE RATHER THAN QUIETLY INHERITED. `widgets/ordering/test/keys-shape.test.js` declares
//   the same two-expression function inline, at its line 121, and it did so three plans before
//   this module existed. IT HAS NO ENVIRONMENT REASON TO. The Short Answer's second copy lives
//   in `test/browser/learner-text.test.js`, which is a BROWSER-project file where `node:fs`
//   does not exist and which reads its subject through Vite's `?raw` import — a real coupling
//   worth more than six duplicated lines. `keys-shape.test.js` is a NODE test that reads its
//   sources with `readFileSync`, so it could import this module today with no cost at all.
//   It is not changed because it is not this plan's file to change, and a scan helper is not
//   worth reaching outside a plan's declared surface for. THE COUNT IS WRITTEN DOWN BECAUSE A
//   DUPLICATION NOBODY COUNTS IS A DUPLICATION SOMEBODY EVENTUALLY "FIXES" — and here the fix
//   is genuinely available, which is exactly the case that gets done half-way. Whoever owns
//   `keys-shape.test.js` next should point it at this file and delete its inline copy.
//
// This is the FOURTH `strip-comments.js` in `widgets/` — the Flashcard's, the Rating's, the
// Short Answer's and this one. `widgets/mcq/` has none and inlines the same three lines twice,
// in `export-contract.test.js` and in `keys-shape.test.js`. Counted on disk while this file was
// written rather than transcribed from a sibling's note, on the Short Answer's own instruction
// about copied counts.
//
// DO NOT CONSOLIDATE THESE INTO A WORKSPACE PACKAGE. The boundary test is
// that `npx @webnubs/conformance ./their-widget.js` passes with zero files from this
// repository present in the third party's project; a shared test util is exactly the kind of
// small convenience that leaks that boundary a file at a time.
//
// ── AND ONE THING THIS FILE IS DELIBERATELY NOT USED FOR ──
//
// `token-fallbacks.test.js` in this package carries its OWN stripper and does not import this
// one, exactly as every analog's does. The difference is not an oversight: the stylesheet
// scanner replaces each comment with a SPACE rather than with nothing, so removing a comment
// cannot weld two declarations together, and it matches a line comment only where one starts
// a line, because `//` inside a `url()` is not a comment. Pointing that file at this function
// would be a consolidation that changes what it measures.

/**
 * The source with its comments removed.
 *
 * BOTH FORMS ARE STRIPPED, AND THE LINE-COMMENT HALF IS NOT HYPOTHETICAL ANYWHERE IN THIS
 * PHASE. The Rating hit exactly that case — a rule named inside a `//` comment reported as a
 * violation of itself — and this package hit the raw-grep version of it again. Both expressions are therefore kept, in this order: block first, so a `//` inside a
 * block comment is already gone by the time the line rule runs.
 *
 * THIS SCAN IN PARTICULAR CANNOT RUN ON RAW TEXT, AND ON THIS WIDGET THAT IS MEASURED RATHER
 * THAN INHERITED. `src/index.js` explains in prose why there is no drag mechanism, why the
 * element counts no inversions of its own, and why it moves focus nowhere — so a scan for those
 * names over the raw source matches the EXPLANATION and reports the module as violating the
 * rules it documents. Counted over `widgets/ordering/src/index.js` at the time this file was
 * written: `dragstart` appears once in the raw text and zero times in the stripped text,
 * `inversion` four times and zero, `focus()` twice and zero.
 *
 * AND ONE MEASUREMENT THAT RUNS THE OTHER WAY, WHICH IS THIS PACKAGE'S OWN AND MATTERS MORE
 * THAN THE THREE ABOVE. `result.scored` appears TWICE in the raw text and ONCE in the stripped
 * text, because this widget genuinely emits it. The Rating's and the Short Answer's copies of
 * this docstring both cite that literal as an example of prose the stripper removes, and on
 * this package that reading is FALSE: an ordering's score is derivable by construction, so
 * `result.scored` is a live call site here rather than an absence being argued for. A scan
 * transcribed from a sibling that asserted the literal away would go red against a correct
 * module — which is the failure this note exists to stop somebody spending an afternoon on.
 *
 * @param {string} source
 * @returns {string}
 */
export function stripComments(source) {
  return source.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/[^\n]*/g, '');
}
