// The standards-native accessibility artifact, from the published vocabulary.
//
// ── WHY THIS FILE IS FOUR SHORT FUNCTIONS AND NOT A RULE-TO-OUTCOME MAP ──
//
// EARL is the W3C's own evaluation-and-report vocabulary, and the reporter imported below
// is the axe project's own emitter for it. Both were version-locked into this package's
// dependency set at phase 01, before there was a tier to emit anything, for exactly this
// moment. Rolling a bespoke `{rule → outcome}` document instead would lose three things
// that are the whole reason a registry can display a conformance claim: the `@context`
// that makes the document interpretable without reading this repository, the assertor
// identity that says WHICH tool at WHICH version made the claim, and the
// `earl:cantTell` / `earl:inapplicable` distinctions — without which a rule that did not
// apply is indistinguishable from a rule that passed.
//
// So this module adds nothing to the vocabulary. It adds a refusal, a fold, and a write.
//
// ── HAZARD ONE: THE PAGE ADDRESS IS NOT OPTIONAL, AND THE PUBLISHED SIGNATURE SAYS IT IS ──
//
// `createEarlReport(rawResults, url?)` is typed with `url` optional and implemented as
// `url ? url : window.location.href`. There is no `window` in this process, so an omitted
// address is a `ReferenceError` thrown from inside a dependency — a stack trace pointing
// at somebody else's code, at the moment an operator is trying to find out what they did
// wrong. And the fallback is wrong in the other realm too: `AxeBuilder.finishRun` folds
// the analysis on a FRESHLY CREATED BLANK PAGE, so a caller who "solved" this by running
// the reporter in-page would publish a machine-readable claim whose subject is
// `about:blank`. There is no realm in which the library's own default is right, which is
// why `toEarl` refuses rather than defaults.
//
// ── HAZARD TWO: A `debugger;` STATEMENT SHIPS IN THE LIBRARY'S BUILT MODULE ──
//
// `dist/axeReporterEarl.js` opens `createEarlReport` with a bare `debugger;`. It is a
// no-op without an attached inspector and it is not a security finding. It is recorded
// here because `PWDEBUG=1`, `node --inspect-brk`, or an editor's "break on debugger"
// will pause inside a dependency with nothing on screen explaining why, and naming it
// here is cheaper than the hour somebody would otherwise spend bisecting their own code.
// Neither hazard is a reason to vendor a vocabulary the standard already defines; the
// version trio (`axe-core`, `@axe-core/playwright`, and the reporter) is pinned and moves
// together.
//
// ── AND THE INPUT IS THE RAW SHAPE, NEVER THE AGGREGATE ──
//
// The reporter consumes `RawResult[]` — one entry PER RULE, each carrying node arrays.
// `AxeBuilder.analyze()` returns `AxeResults` — one entry per OUTCOME GROUP. The two
// carry the same words and different structures, the published `analyze()` type does not
// narrow under the raw reporter option, and passing the wrong one fails silently in the
// worse of the two directions: handed `analyze().violations`, every rule comes out
// `earl:inapplicable` and the document is a clean bill of health nobody asked for. So the
// shape is asserted at this boundary rather than trusted from the caller.

import { writeFileSync } from 'node:fs';

import { createEarlReport } from '@axe-core/reporter-earl';

/**
 * The published vocabulary, with the argument the library is willing to guess at refused.
 *
 * @param {any[]} rawResults The raw reporter's per-rule array — `deriveObservation`'s
 *   `raw` field, or a fold of several of them. Typed `any[]` because the published
 *   `analyze()` signature does not describe this shape.
 * @param {string} pageUrl The address of the page that was analysed. Required.
 * @returns {object} An EARL `WebPage` document with one assertion per rule outcome.
 * @throws {Error} When the address is absent or empty, or when the analysis is not the
 *   raw shape. Both messages say what the library would otherwise have done, because a
 *   reader told only that an argument is missing goes looking for a default.
 */
export function toEarl(rawResults, pageUrl) {
  // FIRST, BEFORE THE SHAPE CHECK AND BEFORE THE LIBRARY. This is the refusal the wrapper
  // exists for; a caller who got both arguments wrong should hear about this one, because
  // it is the one with no recoverable default anywhere in either realm.
  if (typeof pageUrl !== 'string' || pageUrl === '') {
    throw new Error(
      'toEarl requires the address of the page that was analysed, as a non-empty string; ' +
        `got ${pageUrl === '' ? 'an empty string' : typeof pageUrl}. createEarlReport ` +
        'falls back to window.location.href when the address is omitted, which does not ' +
        'exist in this process — so the failure would have been a ReferenceError thrown ' +
        'from inside a dependency rather than this message. There is no default to supply ' +
        'on your behalf: the address differs per run because the harness server binds an ' +
        'ephemeral port, and running the reporter in-page instead would report about:blank, ' +
        'because axe folds its analysis on a freshly created page.',
    );
  }

  assertRawShape(rawResults);

  return createEarlReport(rawResults, pageUrl);
}

/**
 * Refuse anything that is not the raw reporter's per-rule array.
 *
 * WHY THIS IS A GUARD AND NOT A TYPE. `AxeBuilder.analyze()` is typed
 * `Promise<AxeResults>` and that type does not narrow under `options({reporter: 'raw'})`,
 * so a caller written against the aggregate shape COMPILES. The two failure directions
 * are not equally safe: the whole aggregate object throws inside `rawResults.reduce`,
 * which is loud, but one of its arms is an array of per-rule objects with `id` and
 * `helpUrl` and a `nodes` field instead of node arrays — and that produces a document in
 * which every rule reports `earl:inapplicable`. A silently empty conformance artifact is
 * the repudiation risk this whole file is built around, so the aggregate's per-rule field
 * is named specifically rather than left to a generic type check.
 *
 * @param {unknown} rawResults
 * @throws {Error}
 */
function assertRawShape(rawResults) {
  if (!Array.isArray(rawResults)) {
    throw new Error(
      'toEarl was handed something that is not the raw analysis array. The reporter ' +
        'consumes RawResult[] — one entry per RULE, each carrying violations/passes/' +
        'incomplete node arrays — and AxeBuilder.analyze() returns AxeResults, which is ' +
        'one entry per OUTCOME GROUP. Use analyseRaw from src/assertions/accessibility.js, ' +
        "which sets options({reporter: 'raw'}); the published analyze() type does not " +
        'narrow under that option, so nothing else will catch this.',
    );
  }

  for (const entry of rawResults) {
    if (entry === null || typeof entry !== 'object') {
      throw new Error(
        'toEarl was handed a raw analysis array containing something that is not a per-rule ' +
          `object: ${entry === null ? 'null' : typeof entry}.`,
      );
    }
    if (Array.isArray(entry.nodes)) {
      throw new Error(
        `toEarl was handed the aggregate rule shape for "${entry.id}": it carries a "nodes" ` +
          "array, which is what AxeResults uses, rather than the raw shape's separate " +
          'violations/passes/incomplete arrays. This is the silent direction of the mistake — ' +
          'the reporter reads none of those fields, every rule comes out earl:inapplicable, ' +
          'and the document is a clean bill of health assembled from an analysis it never ' +
          'read. Pass the raw array from analyseRaw instead.',
      );
    }
    if (typeof entry.helpUrl !== 'string') {
      throw new Error(
        `toEarl was handed a raw entry for "${entry.id ?? '(no id)'}" with no helpUrl. The ` +
          'reporter reads the axe version out of that URL to build the assertor identity, ' +
          'and an entry without one throws from inside the dependency.',
      );
    }
  }
}

/**
 * Fold several raw analyses of one page into one.
 *
 * ── WHY A FOLD IS NEEDED AT ALL ──
 *
 * The tier drives the widget: it analyses the initial render, activates each focusable in
 * turn, and re-analyses after each. That is several raw arrays. EARL's subject is a WEB
 * PAGE — one document, one `url` — so several analyses of one page have to become one
 * per-rule array before the vocabulary sees them. This is the same argument the tier's own
 * verdict fold makes one layer up, applied to the other output shape.
 *
 * ── AND WHY IT DEDUPLICATES ──
 *
 * A node that passed `region` at the initial render and again after a flip is ONE fact
 * about the page, not two. Without deduplication the reference twins' two states would
 * publish 48 assertions for 24 nodes, and a consumer counting assertions would be reading
 * the length of the state walk as the size of the page. Identity is the rule, the outcome
 * kind, and the selector — serialised, because a raw selector is a nested array naming a
 * shadow-piercing path and two equal paths are two distinct array objects.
 *
 * ── A RULE THAT PRODUCED NO NODE AT ALL IS KEPT ──
 *
 * That is what makes the document say `earl:inapplicable` for it. Dropping empty entries
 * would silently convert "this rule did not apply to this widget" into "this rule was
 * never run", which is the distinction the vocabulary was chosen for.
 *
 * @param {any[][]} analyses One raw array per analysed state, in the order they were taken.
 * @returns {any[]} One raw array, in first-seen rule order.
 */
export function foldRawAnalyses(analyses) {
  /** @type {Map<string, any>} */
  const byRule = new Map();
  /** @type {Map<string, Set<string>>} rule id → identities already carried */
  const seen = new Map();

  for (const analysis of analyses) {
    for (const entry of analysis ?? []) {
      if (entry === null || typeof entry !== 'object') continue;

      if (!byRule.has(entry.id)) {
        // The rule's own metadata comes from the first analysis that reported it, and the
        // node arrays start empty so that the union below is the only thing that fills
        // them. Copying the entry wholesale here would carry that first state's nodes in
        // without passing them through the identity check.
        byRule.set(entry.id, {
          ...entry,
          violations: [],
          passes: [],
          incomplete: [],
        });
        seen.set(entry.id, new Set());
      }

      const held = byRule.get(entry.id);
      const identities = seen.get(entry.id);
      for (const kind of ['violations', 'passes', 'incomplete']) {
        for (const nodeResult of entry[kind] ?? []) {
          const identity = `${kind}\u001f${JSON.stringify(nodeResult?.node?.selector ?? null)}`;
          if (identities.has(identity)) continue;
          identities.add(identity);
          held[kind].push(nodeResult);
        }
      }
    }
  }

  return [...byRule.values()];
}

/**
 * Write one EARL document.
 *
 * THE WHOLE DOCUMENT IN ONE CALL, FOLLOWING `writeResults` IN src/reporter.js AND FOR ITS
 * REASON. A file assembled in pieces is a partial claim whenever the run ends between two
 * of them, and a truncated machine-readable claim is worse than an absent one, because a
 * consumer will parse whatever is there rather than notice that it stopped.
 *
 * @param {object} report What `toEarl` returned.
 * @param {string} filePath
 * @returns {string} The path written.
 */
export function writeEarlReport(report, filePath) {
  writeFileSync(filePath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  return filePath;
}
