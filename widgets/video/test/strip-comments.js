// The comment stripper the widget's source scans share.
//
// NOT A TEST FILE, AND THE DISTINCTION IS OPERATIONAL RATHER THAN TIDY. Three scans need this
// function — `no-arithmetic.test.js`, `no-child-reach.test.js` and `no-live-region.test.js` —
// and a test file that imported another test file would REGISTER that file's describe blocks
// inside its own, so every case in it would run twice and a failure would name the wrong file.
// A plain module has no describes to bring with it.
//
// ── THIS IS `widgets/ordering/test/strip-comments.js`, AND EVERY DEPARTURE IS MARKED ──
//
// The consumer list is the FIRST departure and it is a three rather than a two. Every earlier
// copy in the line serves `export-contract.test.js` and `no-live-region.test.js`; this package's
// export-contract scan is not a consumer of this file, and the three
// consumers above are the absence scans. The count is stated rather than
// transcribed because a consumer list copied from a sibling is a list that describes the
// sibling.
//
// The paragraph headed "ONE COPY RATHER THAN TWO" in the Flashcard's original was reworded
// once already, because copied verbatim into a third package it stated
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
//   AND ON THIS PACKAGE THE ONE-COPY-PER-PACKAGE HALF IS ALREADY FALSE TOO, WITH AN
//   ENVIRONMENT REASON RATHER THAN THE ORDERING'S NONE. `widgets/container/test/browser/
//   keyboard.test.js` declares the same two-expression function inline, at its line 184, and it
//   arrived in an earlier wave than this module. It is a BROWSER-project file where `node:fs`
//   does not exist and which reads its subject through Vite's `?raw` import — the Short
//   Answer's `test/browser/learner-text.test.js` case exactly, and a real coupling worth more
//   than two duplicated lines. IT IS ALSO NOT THE SAME FUNCTION, WHICH THE SHORT ANSWER'S NOTE
//   DID NOT HAVE TO SAY AND THIS ONE DOES: it substitutes a SPACE rather than nothing, and its
//   line rule is `/\/\/.*$/gm` rather than `/\/\/[^\n]*/g`. The second difference is cosmetic —
//   `.` does not match a newline, so the two match the same text — and THE FIRST IS NOT. A
//   stripper that substitutes nothing can weld the token before a comment to the token after
//   it; one that substitutes a space cannot. That is the same distinction the Ordering's header
//   draws about `token-fallbacks.test.js`, arriving here on a file nobody would think to
//   compare, and it is written down so the next reader who "unifies" the two knows they are
//   changing what one of them measures.
//
//   THE ORDERING'S OWN OPEN ITEM IS STILL OPEN AND IS RE-MEASURED HERE RATHER THAN REPEATED
//   ON TRUST. `widgets/ordering/test/keys-shape.test.js` still declares the function inline, at
//   its line 122, and it is still a NODE test that could import its package's copy today at no
//   cost. Counted on disk while this file was written.
//
// This is the FIFTH `strip-comments.js` in `widgets/` — the Flashcard's, the Rating's, the
// Short Answer's, the Ordering's and this one. `widgets/mcq/` still has none and still inlines
// the same lines twice, in `export-contract.test.js` at line 51 and in `keys-shape.test.js` at
// line 93, plus a third and DIFFERENT stylesheet stripper in `token-fallbacks.test.js` at line
// 166. Counted on disk while this file was written rather than transcribed from a sibling's
// note, on the Short Answer's own instruction about copied counts.
//
// DO NOT CONSOLIDATE THESE INTO A WORKSPACE PACKAGE. The boundary test is
// that `npx @webnubs/conformance ./their-widget.js` passes with zero files from this
// repository present in the third party's project; a shared test util is exactly the kind of
// small convenience that leaks that boundary a file at a time.
//
// ── AND TWO THINGS THIS FILE IS DELIBERATELY NOT USED FOR ──
//
// THE FIRST IS THE ANALOG'S AND IS TRANSCRIBED. A `token-fallbacks.test.js` carries its OWN
// stripper and does not import this one, exactly as every analog's does. The difference is not
// an oversight: the stylesheet scanner replaces each comment with a SPACE rather than with
// nothing, so removing a comment cannot weld two declarations together, and it matches a line
// comment only where one starts a line, because `//` inside a `url()` is not a comment.
// Pointing that file at this function would be a consolidation that changes what it measures.
// On this package `token-fallbacks.test.js` applies the rule above to a different file, so the
// sentence is the rule it is held to rather than a separate measurement.
//
// THE SECOND IS THIS PACKAGE'S OWN AND IS NEW TO THE LINE. `no-live-region.test.js` imports
// this module and then scans the RAW source with it held in reserve — the reverse of every
// sibling, and not a lapse. `widgets/container/src/index.js` says so at `renderScore`: "The
// three literals are deliberately not spelled here: a source scan for them runs over this
// file's RAW text, comments included, and a scan that had to exempt the paragraph explaining
// the rule is a scan with a hole in it." A raw scan is STRICTLY STRONGER than a stripped one —
// it sees everything the stripped scan sees and also anything hidden in a comment — so where a
// module has arranged to survive it, taking the weaker scan buys nothing and inherits the
// caveat below for free. This function is still imported there, to assert that the stripped
// scan agrees, which is what makes the choice a measured one rather than a preference.

/**
 * The source with its comments removed.
 *
 * BOTH FORMS ARE STRIPPED, AND THE LINE-COMMENT HALF IS NOT HYPOTHETICAL ANYWHERE IN THIS
 * PHASE. The Rating hit exactly that case — a rule named inside a `//` comment reported as a
 * violation of itself — and the Ordering hit the raw-grep version of it again.
 * Both expressions are therefore kept, in this order: block first, so a `//` inside a block
 * comment is already gone by the time the line rule runs.
 *
 * AND THE ORDER HAS A PRICE THAT THE SCANS IMPORTING THIS FUNCTION MUST KNOW ABOUT RATHER THAN
 * DISCOVER. THE LINE RULE REACHES INSIDE STRING LITERALS (found in an earlier review). It does not
 * parse; it deletes from any `//` to the end of that line wherever it appears, including inside
 * a quoted string and inside a template literal's static text. A source containing `'https://x'`
 * would come back holding an UNTERMINATED string, and a scanner that then tried to reason about
 * where strings begin and end would be reasoning about damaged input. Two consequences are
 * live here and both are handled at the call site instead of by changing this function:
 * `no-arithmetic.test.js` and `no-child-reach.test.js` mask string literals AFTER this runs and
 * assert that the mask terminated in code state, which is the check that would go red if this
 * defect ever bit; and `no-live-region.test.js` scans raw text, where the defect cannot apply
 * at all. Counted over all three modules of `widgets/container/src/` at the time this file was
 * written: `://` appears ZERO times, so the defect is latent here rather than active.
 *
 * THIS SCAN IN PARTICULAR CANNOT RUN ON RAW TEXT, AND ON THIS WIDGET THAT IS MEASURED RATHER
 * THAN INHERITED. `src/index.js` spends its header explaining which reaches into a child are
 * forbidden and which arithmetic is not there — so a scan for those names over the raw source
 * matches the EXPLANATION and reports the module as violating the rules it documents. Counted
 * over `widgets/container/src/index.js` at the time this file was written: `assignedNodes`
 * appears once in the raw text and zero times in the stripped text, `slotchange` twice and
 * zero, `createElement` once and zero, `customElements.define` once and zero, `child.hidden`
 * once and zero, and the word `accumulat`ion twice and zero. Six rules whose scans would each
 * have reported a false violation on their first run.
 *
 * AND TWO MEASUREMENTS THAT RUN THE OTHER WAY, WHICH ARE THIS PACKAGE'S OWN AND MATTER MORE
 * THAN THE SIX ABOVE.
 *
 *   `assignedElements` APPEARS EIGHT TIMES IN THE RAW TEXT AND TWICE IN THE STRIPPED TEXT,
 *   because this widget genuinely calls it. This widget narrowed `CONTAINER-017`'s claim
 *   deliberately: `CONTAINER-026` requires a container that moves focus into a child to call
 *   `FOCUS-001`'s method ON IT, so a container forbidden to name the element in its slot cannot
 *   satisfy the requirement at all. What remains forbidden is the property read, any other
 *   method, and any traversal. A scan transcribed from a sibling that asserted the literal away
 *   ENTIRELY would go red against a correct module — and unlike the Ordering's version of this
 *   note, the trap here is not a coincidence of vocabulary but a requirement pulling the other
 *   way, so it will still be there for whoever writes the sixth copy.
 *
 *   `reduce` APPEARS SEVEN TIMES IN THE RAW TEXT AND THREE TIMES IN THE STRIPPED TEXT, AND ALL
 *   THREE SURVIVORS ARE `reducedMotion`. The bare substring is a false positive against a
 *   reactive property this element genuinely declares, which is why `no-arithmetic.test.js`
 *   bans the CALL form `reduce(` and asserts by name that `reducedMotion` is not reported. This
 *   phase has already lost an afternoon to a scan whose regex matched a catalogue key;
 *   this is the same failure waiting one file away.
 *
 * @param {string} source
 * @returns {string}
 */
export function stripComments(source) {
  return source.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/[^\n]*/g, '');
}
