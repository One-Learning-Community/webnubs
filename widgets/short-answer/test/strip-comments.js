// The comment stripper the widget's source scans share.
//
// NOT A TEST FILE, AND THE DISTINCTION IS OPERATIONAL RATHER THAN TIDY. Two scans need this
// function — `export-contract.test.js` and `no-live-region.test.js` — and a test file that
// imported another test file would REGISTER that file's describe blocks inside its own, so
// every case in it would run twice and a failure would name the wrong file. A plain module
// has no describes to bring with it.
//
// ── THIS IS `widgets/rating/test/strip-comments.js`, AND EVERY DEPARTURE IS MARKED ──
//
// Its consumer list is the same two files, so that half is transcribed unchanged.
//
// The paragraph the Flashcard's original headed "ONE COPY RATHER THAN TWO" was already
// reworded once, because copied verbatim into a third package it stated
// something false about the repository it had arrived in. THE SCOPE OF THAT ARGUMENT IS ONE
// PACKAGE, NOT THE REPOSITORY. Within a package there is one copy, because the stripper is
// itself a scanner with its own defects — its line-comment rule reaches inside string
// literals, found in review — and a second copy inside one package
// would be a second place to fix them and one place to forget. ACROSS packages there is one
// copy each, and that is deliberate on the same terms as every other file in this battery: a
// widget package is the unit a third party copies, and a shared test helper hoisted into a
// workspace package would be a file from this repository that their project needs in order to
// run their own tests. `widgets/mcq/` does not even have this file — it inlines the same three
// lines in `export-contract.test.js` and in `keys-shape.test.js`.
//
// THIS PACKAGE NOW MAKES A FOURTH COPY, AND A FIFTH LIVES INSIDE ONE OF ITS OWN TEST FILES.
// `test/browser/learner-text.test.js` declares the same two-expression function inline rather
// than importing this one, and that is not an oversight to consolidate: it is a BROWSER-project
// file, `node:fs` does not exist there, and it reads its subject through Vite's `?raw` import.
// It could import this module — this file has no Node imports — but the two would then be one
// file shared across two Vitest projects with different resolvers, which is a coupling worth
// more than the six duplicated lines. The count is written down because a duplication nobody
// counts is a duplication somebody eventually "fixes".
//
// DO NOT CONSOLIDATE THESE INTO A WORKSPACE PACKAGE. The boundary test
// is that `npx @webnubs/conformance ./their-widget.js` passes with zero files from this
// repository present in the third party's project; a shared test util is exactly the kind of
// small convenience that leaks that boundary a file at a time.
//
// ── AND ONE THING THIS FILE IS DELIBERATELY NOT USED FOR ──
//
// `token-fallbacks.test.js` in this package carries its OWN stripper and does not import this
// one, exactly as the analog's does. The difference is not an oversight: the stylesheet
// scanner replaces each comment with a SPACE rather than with nothing, so removing a comment
// cannot weld two declarations together, and it matches a line comment only where one starts
// a line, because `//` inside a `url()` is not a comment. Pointing that file at this function
// would be a consolidation that changes what it measures.

/**
 * The source with its comments removed.
 *
 * BOTH FORMS ARE STRIPPED, AND THE LINE-COMMENT HALF IS NOT HYPOTHETICAL ON THIS PACKAGE. Writing the
 * first tests hit exactly that case: a rule named inside a `//` comment reported as a violation of
 * itself. Both expressions are therefore kept, in this order — block first, so a `//` inside a
 * block comment is already gone by the time the line rule runs.
 *
 * THIS SCAN IN PARTICULAR CANNOT RUN ON RAW TEXT, AND ON THIS WIDGET THAT IS MEASURED RATHER
 * THAN INHERITED. `src/index.js` explains in prose why the learner's own text never reaches a
 * markup sink, why it emits no scored result, and why it owns no live region — so a scan for
 * those names over the raw source matches the EXPLANATION and reports the module as violating
 * the rules it documents. Counted over `widgets/short-answer/src/index.js` at the time this
 * file was written: `result.scored` appears twice in the raw text and zero times in the
 * stripped text, `role=` once and zero, `focus()` once and zero.
 *
 * THREE RATHER THAN THE ANALOG'S FOUR, AND THE DIFFERENCE IS WORTH A SENTENCE BECAUSE IT IS
 * NOT AN IMPROVEMENT. The Rating's fourth literal is `customElements.define`, which its header
 * names while explaining that it registers nothing. This module's header makes the same
 * argument in words that do not contain the call — "THIS MODULE REGISTERS NOTHING. There is no
 * element registration in it" — so the naive scan happens to be clean for that one literal
 * here. It is clean by accident of phrasing, not by design, and the next paragraph somebody
 * writes could reintroduce it. The stripper is what makes that stop mattering.
 *
 * @param {string} source
 * @returns {string}
 */
export function stripComments(source) {
  return source.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/[^\n]*/g, '');
}
