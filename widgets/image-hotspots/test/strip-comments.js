// The comment stripper the widget's source scans share.
//
// NOT A TEST FILE, AND THE DISTINCTION IS OPERATIONAL RATHER THAN TIDY. Two scans need this
// function — `export-contract.test.js` and `no-live-region.test.js` — and a test file that
// imported another test file would REGISTER that file's describe blocks inside its own, so
// every case in it would run twice and a failure would name the wrong file. A plain module
// has no describes to bring with it.
//
// ── TWO LINES OF THE ANALOG'S HEADER ARE CHANGED HERE, AND BOTH CHANGES ARE MARKED ──
//
// This file is `widgets/flashcard/test/strip-comments.js`, transcribed. Its consumer list
// named `no-live-region.test.js` and `flip-guards.test.js`; this package has no flip, and
// the second consumer here is the export-contract scan instead. That is the first change.
//
// The second is the paragraph the analog heads "ONE COPY RATHER THAN TWO", and it needed
// rewording rather than copying, because copied verbatim into a third package it would state
// something false about the repository it now sits in. THE SCOPE OF THAT ARGUMENT IS ONE
// PACKAGE, NOT THE REPOSITORY. Within a package there is one copy, because the stripper is
// itself a scanner with its own defects — its line-comment rule reaches inside string
// literals, found in review — and a second copy inside one package
// would be a second place to fix them and one place to forget. ACROSS packages there is one
// copy each, and that is deliberate on the same terms as every other file in this battery: a
// widget package is the unit a third party copies, and a shared test helper hoisted into a
// workspace package would be a file from this repository that their project needs in order to
// run their own tests. `widgets/mcq/` does not even have this file — it inlines the same three
// lines in `export-contract.test.js` and in `keys-shape.test.js`, which is the third copy of
// the same function and the reason the duplication is worth stating rather than assuming.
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
 * THIS SCAN IN PARTICULAR CANNOT RUN ON RAW TEXT, AND ON THIS WIDGET THAT IS MEASURED RATHER
 * THAN INHERITED. `src/index.js` explains in prose why it never overrides the shadow root
 * mode, why the markup-parsing directives are banned, and why it emits no scored result — so a
 * scan for those names over the raw source matches the EXPLANATION and reports the module as
 * violating the rules it documents. Counted over `widgets/image-hotspots/src/index.js` at the time
 * this file was written: `customElements.define` appears once in the raw text and zero times
 * in the stripped text, `import(` once and zero, `role=` twice and zero, `result.scored` three
 * times and zero. Four rules whose scans would each have reported a false violation on their
 * first run. A file that describes its own constraints is the normal case in this repository,
 * so the naive scan is wrong here in general and not just once.
 *
 * @param {string} source
 * @returns {string}
 */
export function stripComments(source) {
  return source.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/[^\n]*/g, '');
}
