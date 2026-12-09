// The comment stripper the widget's source scans share.
//
// NOT A TEST FILE, AND THE DISTINCTION IS OPERATIONAL RATHER THAN TIDY. Two scans need this
// function — `no-live-region.test.js` and `flip-guards.test.js` — and a test file that
// imported another test file would REGISTER that file's describe blocks inside its own, so
// fourteen cases would run twice and a failure would name the wrong file. A plain module has
// no describes to bring with it.
//
// ONE COPY RATHER THAN TWO, because the stripper is itself a scanner with its own defects
// (its line-comment rule reaches inside string literals — found in review) and a second copy would be a second place to fix them and one place to forget.

/**
 * The source with its comments removed.
 *
 * THIS SCAN IN PARTICULAR CANNOT RUN ON RAW TEXT. `index.js` explains the prohibition in its
 * own header, in capitals, naming the attribute it must not carry — so a naive scan reports
 * the module as violating the rule it documents, which is the shape of checker that gets
 * disabled rather than fixed.
 *
 * @param {string} source
 * @returns {string}
 */
export function stripComments(source) {
  return source.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/[^\n]*/g, '');
}
