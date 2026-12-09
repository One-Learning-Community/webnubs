// The automated accessibility tier: one analysis, five numbers, three outcomes.
//
// ── ONE ANALYSIS, TWO CONSUMERS, AND THAT IS THE WHOLE ARCHITECTURE ──
//
// The pass/fail verdict and the EARL artifact derive from the SAME observation. Not from
// two analyses of the same page, which is the arrangement this file exists to avoid: a
// second `analyze()` is a second observation of a page that may have moved between them,
// and `CONFORM-007` argues against reporting a result assembled from an observation that
// was disturbed. `reporter: 'raw'` is what makes one serve both — `@axe-core/reporter-earl`
// consumes `RawResult[]`, and every count the aggregate `AxeResults` shape offers is
// derivable from the raw array.
//
// `tests/raw-reporter-shape.spec.js` is where that reporter option is EXECUTED rather than
// assumed, and it is worth reading before touching this file. Two things it establishes:
// the return value is an ARRAY with one entry per rule, and a node's selector lives at
// `node.node.selector` — NOT at the aggregate shape's `node.target`, which is what the two
// existing analysers in `tests/` read.
//
// ── WHY THE TYPE SYSTEM CANNOT HELP HERE ──
//
// `AxeBuilder.analyze()` is typed `Promise<AxeResults>` and that type does not narrow under
// the raw reporter option. A helper written against the wrong shape therefore compiles
// cleanly and returns `undefined` for everything it touches at runtime — a finding that
// looks empty rather than one that looks wrong. Only the executed assertion in
// `tests/raw-reporter-shape.spec.js` catches that, which is why it is a committed test
// rather than a note.

import { AxeBuilder } from '@axe-core/playwright';

import { driveStates } from '../drive.js';
import {
  MINIMAL_HOST_MODULE,
  REGISTER_MODULE,
  cantTell,
  describeThrown,
  evaluateGuarded,
  fail,
  pass,
  withHarnessPage,
} from './support.js';

// ONE IDENTIFIER FOR THE WHOLE TIER, WRITTEN ONCE. Every violation the engine reports lands
// on `A11Y-020` (D-07). The identifier already exists in the specification, so the tier
// needs no new requirement and no spec minor — and a tier that minted an identifier per axe
// rule would be publishing a requirement set that changes whenever a dependency does.
//
// THE `// Covers:` COMMENT THAT USED TO SIT ABOVE THIS CONSTANT NOW SITS ABOVE THE EXPORTED
// ASSERTION AT THE BOTTOM OF THIS FILE, AND MOVING IT WAS NOT COSMETIC. `tests/protocol.spec.js`
// splits an assertion file at that marker and attributes the chunk to the first
// `export async function` inside it; with the marker up here, the chunk's owner was
// `analyseRaw` — a helper that emits no result and therefore has no entry in the
// emittable-requirement map. The marker belongs above the function that returns the verdict.
export const A11Y_TIER_REQUIREMENT = 'A11Y-020';

/**
 * Fold one raw analysis into the five numbers the verdict and the artifact need.
 *
 * SEPARATED FROM THE ANALYSIS DELIBERATELY. This half is arithmetic over an array of plain
 * objects and needs no browser, no served widget and no rendered document, so
 * `test/a11y-observation.test.js` drives it directly with manufactured results that put a
 * known number on the other side of every branch. Folded into `analyseRaw`, the only way to
 * reach this arithmetic would be through a real analysis, and the expected numbers would
 * then be facts about the MCQ's markup rather than about this function.
 *
 * ONE PASS. Five values, one traversal — not because the array is large, but because five
 * traversals are five places for a later edit to land in four of them.
 *
 * @param {any[]} raw The raw reporter's per-rule array. Typed `any[]` for the reason in
 *   this file's header: the published `analyze()` signature does not describe this shape.
 * @returns {{raw: any[], violations: number, violatingRules: {id: string, selectors: string[]}[],
 *   incompleteRules: string[], passedNodes: number, contrastNodes: number|null}}
 */
export function deriveObservation(raw) {
  let violations = 0;
  let passedNodes = 0;
  /** @type {number|null} */
  let contrastNodes = null;
  /** @type {string[]} */
  const incompleteRules = [];
  /** @type {{id: string, selectors: string[]}[]} */
  const violatingRules = [];

  for (const entry of raw) {
    const ruleViolations = entry.violations ?? [];
    const rulePasses = entry.passes ?? [];
    const ruleIncomplete = entry.incomplete ?? [];

    passedNodes += rulePasses.length;

    if (ruleViolations.length > 0) {
      violations += ruleViolations.length;
      violatingRules.push({
        id: entry.id,
        // THE SELECTOR IS AT `node.node.selector` AND NOT AT `node.target`. Under the
        // AGGREGATE shape it is `node.target`, an array, and that is the field
        // `describeViolations` in `tests/mcq-a11y.spec.js` reads. Under the RAW shape the
        // node object wraps another node object. Reading the familiar field here yields
        // `undefined` for every selector, SILENTLY — the finding still has a rule id and a
        // count, so it looks like a real violation with nothing to point at rather than
        // like a bug. `tests/raw-reporter-shape.spec.js` asserts both halves of this: that
        // the nested path exists, and that the aggregate field does not.
        //
        // AND THE VALUE IS OFTEN NOT A STRING. Measured against the built MCQ, a node's
        // `selector` came back as `[["#question", ".options"]]` — a nested array naming the
        // shadow-piercing path, because the element is inside a shadow root. Every widget
        // in this project renders into one, so the array form is the ordinary case. It is
        // carried VERBATIM: joining the segments produces a selector that matches nothing,
        // because each segment crosses a shadow boundary.
        selectors: ruleViolations.map((violatingNode) => violatingNode.node?.selector),
      });
    }

    if (ruleIncomplete.length > 0) incompleteRules.push(entry.id);

    // NULL RATHER THAN ZERO WHEN THE RULE PRODUCED NO ENTRY, and the two are different
    // claims. Zero says `color-contrast` ran and inspected nothing. Null says it did not
    // run at all. It needs computed style and layout and is therefore the first check to
    // vanish when an analysis is not really looking at a rendered document, so collapsing
    // the two would let the tier report a clean contrast result for a run in which contrast
    // was never checked — a hole wearing the shape of a pass.
    if (entry.id === 'color-contrast') contrastNodes = rulePasses.length;
  }

  return { raw, violations, violatingRules, incompleteRules, passedNodes, contrastNodes };
}

/**
 * One analysis of the current page, in the raw reporter shape, folded.
 *
 * NO `withTags`. NO `disableRules`. NO `include()`. The two existing analysers state the
 * principle and it holds here unchanged: restricting to a tag set narrows what can fail,
 * and a gate that runs fewer rules than it could is a gate somebody has already negotiated
 * with. Subtree scoping is the same move spelled differently — it narrows what can be
 * looked at rather than what can be reported, and the result reads identically.
 *
 * ONE ANALYSIS RATHER THAN TWO. The verdict and the EARL artifact derive from the same
 * observation, because a second analysis is a second observation of a page that may have
 * moved between them; `CONFORM-007` is the rule against reporting a result assembled that
 * way. The raw array is carried through in the return value for exactly that reason.
 *
 * A `const` BINDING RATHER THAN A FUNCTION DECLARATION, AND THE DIFFERENCE IS STRUCTURAL
 * RATHER THAN STYLISTIC. DO NOT TIDY IT BACK. `tests/protocol.spec.js` requires an assertion
 * file to carry exactly one `// Covers:` comment per `export async function`, because a
 * covers comment that drifted off an export is how a result ends up keyed to the requirement
 * above it. This file has one covers comment — the tier owns one identifier — and this helper
 * emits no result at all, so it must not present itself to that scan as a second assertion.
 * Rewriting it as `export async function analyseRaw` makes the parity check fail with a
 * message about covers comments, which reads as though the comment were wrong rather than
 * this line.
 *
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<ReturnType<typeof deriveObservation>>}
 */
export const analyseRaw = async (page) => {
  /**
   * @type {any} The published `analyze(): Promise<AxeResults>` type does NOT describe the
   *   raw shape, and it does not narrow under the reporter option either. So the type
   *   system will not catch a helper written against the aggregate shape — the code would
   *   compile and every selector would come back `undefined`. The only thing that catches
   *   it is the executed assertion in `tests/raw-reporter-shape.spec.js`, which is why that
   *   spec is committed rather than run once and discarded.
   */
  const raw = await new AxeBuilder({ page }).options({ reporter: 'raw' }).analyze();

  return deriveObservation(raw);
};

/**
 * The three-way outcome mapping (D-08).
 *
 * ── THE BRANCH ORDER IS THE CONTRACT, NOT AN IMPLEMENTATION DETAIL ──
 *
 * Violations, then the node floor, then the contrast check, then incomplete, then pass. `CONFORM-008` reserves
 * `fail` for an OBSERVED violation, so the observed-violation branch sits ABOVE the two
 * disturbed-observation branches: a run that both found a violation and inspected too
 * little still found the violation, and grading it `cantTell` would discard a real finding
 * on the grounds that the analysis was thin. The reverse order is a silent downgrade, which
 * is why `test/a11y-verdict.test.js` asserts the ordering case by name.
 *
 * ── THERE IS NO IMPACT THRESHOLD ANYWHERE IN THIS FUNCTION ──
 *
 * A violation at `minor` is a violation. An impact filter is a `withTags` filter with a
 * different spelling: both narrow what can fail while leaving the report's wording
 * untouched, and both produce a gate that is greener than the artifact it grades.
 *
 * ── ONE RESULT OBJECT, HOWEVER MANY STATES WERE FOLDED ──
 *
 * `mergeAcrossEngines` throws when one engine reports one identifier twice, and the driver
 * analyses several states of the widget. So the states are folded into a single result
 * before this function is called, and the detail carries what was reached. One result per
 * state would be a collision, and the collision throw exists because a silent overwrite once
 * produced `pass` and exit 0 for a widget the suite had already failed.
 *
 * ── THE FLOOR IS A PARAMETER RATHER THAN A CONSTANT ──
 *
 * A number baked in here would be a claim about every widget that will ever be graded, made
 * on the evidence of the one it was calibrated against. The caller supplies it, so it can be
 * derived per run from that run's own negative control.
 *
 * ── AND THE CONTRAST CHECK IS ONE OR MORE NODES, NEVER "NOT NULL" ──
 *
 * `contrastNodes` was computed on every analysis and read by nothing, so the hole
 * `deriveObservation`'s own comment describes at length was open: a run in which
 * `color-contrast` never executed reports no contrast violations, which is indistinguishable
 * from a clean contrast result. Colour contrast is the one rule this tier's own reason for
 * running on three engines names, and it is the first to vanish when an analysis is not
 * really looking at a rendered document.
 *
 * THE TEST IS `>= 1`, AND WRITING IT AS `!== null` WOULD BE VACUOUS. Measured
 * against the committed harness on all three engines: under the RAW reporter every
 * REGISTERED rule gets an array entry whether or not it applied, so `color-contrast` on an
 * empty page comes back `0` and not `null`. A presence check would therefore be true on
 * every raw run ever made, including one in which the rule inspected nothing whatsoever.
 * `test/a11y-verdict.test.js` carries the `0` case by name for exactly that reason.
 *
 * @param {object} observation
 * @param {{id: string, selectors: string[]}[]} observation.violatingRules
 * @param {string[]} observation.incompleteRules
 * @param {number} observation.passedNodes
 * @param {number|null|undefined} observation.contrastNodes Nodes the `color-contrast` rule
 *   inspected, folded across states. `null` when no state produced an entry for the rule.
 * @param {string[]} observation.statesReached The widget states this observation folded.
 * @param {number} floor The inspected-node count at or below which nothing is concluded.
 * @returns {{requirementId: string, outcome: string, detail: string|object|undefined}}
 */
export function verdictFor(
  { violatingRules, incompleteRules, passedNodes, contrastNodes, statesReached },
  floor,
) {
  // The two facts every branch reports, whatever it concludes. A `pass` that does not say
  // how much was looked at is indistinguishable from a `pass` over nothing.
  const detail = { passedNodes, contrastNodes: contrastNodes ?? null, statesReached };

  // 1. ANY violation, at ANY impact grade. Above the two branches below because
  //    `CONFORM-008` reserves `fail` for an observed violation, and this one was observed.
  if (violatingRules.length > 0) {
    return fail(A11Y_TIER_REQUIREMENT, { ...detail, violations: violatingRules });
  }

  // 2. An observation that barely happened. `CONFORM-007`'s disturbed-observation rule
  //    reaches this case too: an analysis that ran against almost nothing is not a
  //    different KIND of event from one that was interfered with, only a quieter one.
  if (passedNodes <= floor) {
    return cantTell(A11Y_TIER_REQUIREMENT, {
      ...detail,
      why:
        `the analysis inspected ${passedNodes} nodes, at or below the floor of ${floor}. ` +
        'An analysis that ran against almost nothing reports no violations, which is ' +
        'indistinguishable from a clean pass unless this is reported as unmade.',
    });
  }

  // 3. THE ONE RULE THIS TIER NAMES AS ITS REASON FOR EXISTING DID NOT INSPECT ANYTHING.
  //    Below the floor branch and above the incomplete one, on the floor's own reasoning: a
  //    rule that examined no node reports no violation, and reporting that as a clean
  //    contrast result is a hole wearing the shape of a pass. `undefined` counts as unmade
  //    too — a caller that folded the observation and dropped this field has not established
  //    that contrast was checked, and defaulting it to "checked" is how the value came to be
  //    computed and discarded in the first place.
  if (typeof contrastNodes !== 'number' || !(contrastNodes >= 1)) {
    return cantTell(A11Y_TIER_REQUIREMENT, {
      ...detail,
      why:
        contrastNodes === 0
          ? 'the color-contrast rule inspected no node in any analysed state, so contrast ' +
            'was not checked. A run in which the rule examined nothing reports no contrast ' +
            'violations, which is indistinguishable from a clean contrast result unless it ' +
            'is reported as unmade.'
          : 'the color-contrast rule produced no entry in any analysed state, so contrast ' +
            'was not checked at all. A run in which the rule never executed reports no ' +
            'contrast violations, which is indistinguishable from a clean contrast result ' +
            'unless it is reported as unmade.',
    });
  }

  // 4. The engine itself said it could not decide. Reporting `pass` here would exonerate a
  //    widget precisely to the extent that the engine failed to look at it.
  if (incompleteRules.length > 0) {
    return cantTell(A11Y_TIER_REQUIREMENT, { ...detail, incomplete: incompleteRules });
  }

  // 5. Nothing found, enough looked at, nothing undecided. Reported EXPLICITLY with the node
  //    count and the states reached, because silence is not a result (`CONFORM-006`) and a
  //    bare `pass` is a claim nobody can size.
  return pass(A11Y_TIER_REQUIREMENT, detail);
}

/**
 * How many passed nodes past the empty page a widget must contribute to be graded.
 *
 * ── A MARGIN, NOT A FLOOR, AND THE DISTINCTION IS THE WHOLE DESIGN ──
 *
 * The tier's floor is `this margin plus the passed-node count of an analysis of the
 * harness page with NOTHING MOUNTED, taken on the same page, on the same engine, in the same
 * run`. There is no absolute node count anywhere in this module, and there is deliberately no
 * per-widget floor file.
 *
 * An absolute number would be a claim about every widget that will ever be graded, made on
 * the evidence of the one it was calibrated against. The two per-widget floors that exist in
 * this repository (`tests/mcq-a11y.spec.js`, `tests/studio-a11y.spec.js`) are legitimate
 * because each grades a subject the author had in front of them. This tier grades a stranger's
 * widget — possibly a minimal one, possibly one in a language nobody here has read — so the
 * only question it can honestly ask is whether the widget CONTRIBUTED ANYTHING, not whether
 * it is big enough.
 *
 * ── FIVE, AND THE NUMBER IS MEASURED RATHER THAN CHOSEN ──
 *
 * Measured 2026-08-20 against the harness as committed, through `analyseRaw`, identically on
 * chromium, firefox and webkit:
 *
 *   | Subject                                             | passedNodes | contribution |
 *   | --------------------------------------------------- | ----------- | ------------ |
 *   | nothing mounted (the control)                       | 16          | —            |
 *   | a custom element with an open root and nothing in it | 17          | 1            |
 *   | the reference Flashcard with NO configuration        | 21          | 5            |
 *   | a paragraph and a button in an open shadow root      | 23          | 7            |
 *   | the reference twins and the trivial fixture          | 24          | 8            |
 *   | the reference MCQ at initial render                  | 108         | 92           |
 *   | the reference MCQ after a submit                     | 121         | 105          |
 *
 * The margin has to sit above every render-nothing case and below the minimal-real case.
 *
 * ── IT WAS FOUR UNTIL A WIDGET THAT RENDERED NOTHING LANDED IN THE GAP ──
 *
 * Four gave a floor of 20, and the reference Flashcard was graded `pass` at 21 passed nodes
 * over a document in which it had rendered ONE `div`, no text and no focusable control —
 * because its `renderWidget()` returns an empty wrapper until a configuration is assigned and
 * this tier assigns none, for the reason `mountForAnalysis` gives. The false pass turned on a
 * single node, and it was the precise failure this floor exists to prevent.
 *
 * Five gives a floor of 21. `21 <= 21` is true, so that render is reported `cantTell`, which
 * is what it is. Measured through `bin/cli.js` on chromium after the change, against every
 * subject in the table above that the tier can reach: the Flashcard `cantTell` at 21, the
 * reference Lit twin, the reference vanilla twin and the trivial fixture all still `pass` at
 * 24, and the closed-shadow-root fixture still `cantTell` for its own unrelated reason. No
 * other calibrated outcome moved. (A deferred item, raised by human decision
 * at a checkpoint.)
 *
 * A widget must therefore contribute six nodes to be graded at all, and a widget that
 * rendered nothing is reported `cantTell` rather than `pass` — because an analysis that ran
 * against almost nothing reports no violations, which is indistinguishable from a clean pass
 * unless it is reported as unmade.
 *
 * ── AND IT IS NOT CONFIGURABLE ──
 *
 * No flag, no environment variable, no per-widget file. A tier with a knob is a tier somebody
 * has already negotiated with, and the documentation's promise that there is nothing to
 * configure about this tier is what this constant's absence from any options object keeps
 * true.
 */
export const DERIVED_FLOOR_MARGIN = 5;

/**
 * One analysis, with the axe call itself guarded.
 *
 * `analyseRaw` REJECTS AND THIS DOES NOT, WHICH IS WHY BOTH EXIST. Until this assertion,
 * `analyseRaw`'s only callers were Playwright specs, where a rejection is a failing test with
 * a stack trace. Inside an assertion it is the failure mode this package has closed five
 * times: it escapes `runProtocolSuite`, escapes `bin/cli.js`, and ends the process with no
 * results file — one engine's axe injection failing would deny a verdict to every unrelated
 * requirement in the run rather than to this one.
 *
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<{observation?: ReturnType<typeof deriveObservation>, harnessError?: string}>}
 *   Exactly one of the two fields. Never rejects.
 */
async function analyseGuarded(page) {
  try {
    return { observation: await analyseRaw(page) };
  } catch (error) {
    return {
      harnessError:
        'the accessibility engine could not complete an analysis of this page: ' +
        describeThrown(error),
    };
  }
}

/**
 * Bring the widget into existence on a page that has already been analysed empty.
 *
 * THE SAME MOUNT PATH EVERY OTHER ASSERTION USES: the host's `resolveElement` for the tag
 * name, the minimal host's `mount` for the element. Not a second one written here, because a
 * tier that mounted differently from the rest of the suite would grade a document the rest of
 * the suite never sees.
 *
 * THE CONFIGURATION IS OPTIONAL AND THE TIER SUPPLIES NONE OF ITS OWN. A caller grading a
 * reference widget can hand one in; `runProtocolSuite` does not, because it knows nothing
 * about any widget's configuration shape and inventing one would be widget knowledge by
 * another name. A widget mounted without configuration renders whatever it renders with none,
 * which is a state its author is responsible for and the derived floor grades honestly.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} widgetUrl
 * @param {unknown} [config]
 * @returns {Promise<{mounted?: true, mountError?: string, harnessError?: string}>}
 */
async function mountForAnalysis(page, widgetUrl, config) {
  const evaluated = await evaluateGuarded(
    page,
    async ({ url, registerModule, hostModule, widgetConfig }) => {
      // Redeclared inside the page: a function crossing the boundary arrives without its
      // closure. Total, for the reason `element-contract.js` states at length — a formatter
      // that threw from inside a catch block would cross the boundary with nothing left to
      // catch it.
      const describe = (error) => {
        try {
          const message = error === null || error === undefined ? null : error.message;
          if (typeof message === 'string' && message !== '') return message.slice(0, 400);
        } catch {
          // The value's own accessor threw; try coercion.
        }
        try {
          const coerced = String(error);
          if (typeof coerced === 'string' && coerced !== '') return coerced.slice(0, 400);
        } catch {
          // Coercion is a property access in disguise, and it threw too.
        }
        return 'a thrown value whose own description could not be read';
      };

      try {
        const { resolveElement } = await import(registerModule);
        const { createMinimalHost } = await import(hostModule);
        const host = createMinimalHost();
        window.__webnubs.host = host;

        try {
          const tagName = await resolveElement(url);
          const element = host.mount(
            tagName,
            window.__webnubs.mount,
            widgetConfig === null ? undefined : widgetConfig,
          );
          if (element.updateComplete) await element.updateComplete;
        } catch (error) {
          return { mountError: describe(error) };
        }

        return { mounted: true };
      } catch (error) {
        return { probeError: describe(error) };
      }
    },
    {
      url: widgetUrl,
      registerModule: REGISTER_MODULE,
      hostModule: MINIMAL_HOST_MODULE,
      widgetConfig: config === undefined ? null : config,
    },
  );

  if (evaluated.harnessError) return { harnessError: evaluated.harnessError };
  if (evaluated.value.probeError) return { harnessError: evaluated.value.probeError };
  if (evaluated.value.mountError) return { mountError: evaluated.value.mountError };
  return { mounted: true };
}

// Covers: A11Y-020
//
// THE SHIPPABLE AUTOMATED ACCESSIBILITY TIER. It analyses the harness page empty, mounts,
// analyses at initial render, walks the widget's focusables activating each once, re-analyses
// after each, folds every analysis into ONE observation, and grades it ONCE.
//
// ── WHY IT DRIVES AT ALL, WHICH IS THE DECISION EVERYTHING ELSE FOLLOWS FROM ──
//
// A tier that analysed only the initial render would leave the flashcard's back face ungraded
// by the suite built to prove it, and the MCQ's submitted state too. Measured today: the MCQ
// yields 108 passed nodes at initial render and 127 after a submit. Nineteen nodes of the
// widget — the feedback region, the per-option state markers, the score — never existed at
// the moment the undriven tier looked. That is D-09 as a number rather than an argument.
//
// ── ONE RESULT PER IDENTIFIER, HOWEVER MANY STATES ──
//
// `mergeAcrossEngines` throws when one engine reports one identifier twice. That guard was
// added after a silent overwrite produced a `pass` and exit 0 for a widget the suite had
// already failed. This assertion is the first in the package with a real opportunity to
// collide with itself, so the states are FOLDED — the union of every state's findings, in one
// result — rather than enumerated. `test/merge-runs.test.js` exercises the guard from both
// sides, including the arrangement this fold exists to prevent.
//
// ── AND A RUN THAT COULD NOT COMPLETE IS NOT A RUN THAT FOUND NOTHING ──
//
// A widget that never registered, an evaluation that hit its deadline, an axe injection that
// failed: none of those is an observed violation, so none earns a `fail`, and none earns a
// `pass` either. They are routed to `cantTell` the way every other assertion in this package
// routes a harness fault. The outcome vocabulary is closed at three and this tier does not
// open it.
//
// ── EVERY PROHIBITION FROM THE EARLIER SELECTOR WORK STANDS ──
//
// No `withTags`. No `disableRules`. No `include()`. No impact threshold. They are argued in
// `analyseRaw` and `verdictFor` above and nothing here relaxes any of them.
/**
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} widgetUrl The widget's main module, as served by the harness.
 * @param {object} [run]
 * @param {string} [run.seed] The run seed a report prints and accepts back. Reaches the
 *   state walker, which is the only part of this assertion that draws from it.
 * @param {string} [run.engine] The browser engine name. The walker's second derivation axis.
 * @param {unknown} [run.config] Optional widget configuration. See `mountForAnalysis`.
 * @param {(observed: {url: string, raw: any[], state: string}) => void} [run.onRawAnalysis]
 *   Where each analysis of the MOUNTED widget goes, so the standards-vocabulary artifact
 *   can be built from the SAME observation the verdict came from rather than from a second
 *   one. `CONFORM-007` is the rule against reporting a result assembled from an observation
 *   that was disturbed, and a second `analyze()` for the artifact would be a second
 *   observation of a page that may have moved between them. See the sink's own note below
 *   for why the pre-mount control is not offered to it and why a throwing sink is absorbed.
 * @returns {Promise<object>} Exactly one result, for `A11Y-020`.
 */
export async function assertAutomatedAccessibility(
  context,
  widgetUrl,
  { seed = '0', engine = 'unknown', config, onRawAnalysis } = {},
) {
  const id = A11Y_TIER_REQUIREMENT;

  return withHarnessPage(context, id, async (page) => {
    /**
     * Offer one analysis of the mounted widget to the artifact sink.
     *
     * THE PRE-MOUNT CONTROL IS NOT OFFERED. That analysis exists to derive the floor and
     * its subject is a page with no widget on it; publishing it as part of a claim about
     * the widget would attribute the harness page's own passing nodes to a third party's
     * work.
     *
     * A THROWING SINK IS ABSORBED RATHER THAN ALLOWED TO END THE TIER. This is the failure
     * mode this package has closed six times: a fault on the reporting path escapes the
     * assertion, escapes `runProtocolSuite`, and denies a verdict to every unrelated
     * requirement in the run. A caller who cannot write an artifact must not thereby
     * destroy the verdict the artifact was going to describe.
     *
     * THE ADDRESS COMES FROM THE PAGE THAT WAS ANALYSED, not from a base URL reassembled
     * by the caller. The vocabulary's subject is a web page and its identity is that page's
     * own address; a reconstruction is a second source of truth for a field whose whole job
     * is to be checkable.
     *
     * @param {ReturnType<typeof deriveObservation>} observation
     * @param {string} state What the widget had been driven to when this was taken.
     */
    const offer = (observation, state) => {
      if (typeof onRawAnalysis !== 'function') return;
      try {
        onRawAnalysis({ url: page.url(), raw: observation.raw, state });
      } catch {
        // Deliberately silent, and it is the caller's fault rather than the widget's. The
        // artifact is a second output shape; the verdict is the first, and it is not owed
        // to whether the second could be assembled.
      }
    };

    // 1. THE PAGE, EMPTY. This is the run's own negative control and the basis of its floor.
    //    Taken on THIS page, on THIS engine, in THIS run — not read from a summary, not
    //    imported from a constant. `tests/harness-negative-control.spec.js` is what makes it
    //    a meaningful zero; this call is what makes the floor a measurement.
    const control = await analyseGuarded(page);
    if (control.harnessError) {
      return cantTell(
        id,
        `the harness page could not be analysed before the widget was mounted, so this run ` +
          `has no floor to grade against and nothing about the widget was observed: ` +
          `${control.harnessError}`,
      );
    }
    const floor = control.observation.passedNodes + DERIVED_FLOOR_MARGIN;

    // 2. MOUNT, AFTER THE CONTROL AND NEVER BEFORE IT. The order is the whole of what makes
    //    the floor a measurement of the widget's contribution rather than of the page's size.
    const mounted = await mountForAnalysis(page, widgetUrl, config);
    if (mounted.harnessError) {
      return cantTell(
        id,
        `nothing about the widget was observed, because the harness could not complete the ` +
          `mount: ${mounted.harnessError}. This is a harness or browser fault rather than a ` +
          'widget fault.',
      );
    }
    if (mounted.mountError) {
      // NOT A `fail`. A widget that will not mount has not been observed to violate an
      // accessibility rule; it has not been observed at all, and MODULE-011 and the element
      // contract are where a widget that cannot be brought into existence is graded.
      return cantTell(
        id,
        `the widget could not be mounted, so no state of it was analysed: ${mounted.mountError}`,
      );
    }

    // 3. THE INITIAL RENDER.
    const initial = await analyseGuarded(page);
    if (initial.harnessError) {
      return cantTell(
        id,
        `the widget mounted and its initial render could not then be analysed, so nothing ` +
          `about it was observed: ${initial.harnessError}`,
      );
    }

    /** @type {ReturnType<typeof deriveObservation>[]} */
    const observations = [initial.observation];
    const statesReached = ['initial render'];
    offer(initial.observation, 'initial render');

    // 4. DRIVE, RE-ANALYSING AFTER EACH STATE. The walker consults nothing the widget
    //    declares; see `../drive.js` for why that is structural rather than a preference.
    //    A failure to analyse a driven state is recorded and the walk continues: an
    //    observation that was made is not discarded because a later one could not be.
    /** @type {string[]} */
    const unanalysed = [];
    const walk = await driveStates(page, {
      seed,
      engine,
      afterState: async (state) => {
        const analysed = await analyseGuarded(page);
        if (analysed.harnessError) {
          unanalysed.push(`${state.description}: ${analysed.harnessError}`);
          return;
        }
        observations.push(analysed.observation);
        statesReached.push(state.description);
        offer(analysed.observation, state.description);
      },
    });

    for (const state of walk.states) {
      if (state.activated) {
        // A CANCELLED NAVIGATION IS A FACT ABOUT THE WALK AND THE READER IS ENTITLED TO IT.
        // The control was driven and the state it produced WAS analysed and folded; what
        // did not happen is the default action that would have replaced the document. Left
        // unsaid, a reader comparing this report against the page by hand would follow the
        // link, see a different document, and have no way to know the tier did not.
        if (typeof state.suppressedDefault === 'string') {
          statesReached.push(`${state.description}: ${state.suppressedDefault}`);
        }
        continue;
      }
      // Recorded rather than dropped. A control that vanished is a fact about the walk and a
      // reader is entitled to it; a state that silently disappeared would make the tier's own
      // report unfalsifiable.
      statesReached.push(`${state.description}: not reached (${state.unreachable})`);
    }
    if (walk.capped) {
      statesReached.push(
        `the walk stopped at its cap of ${walk.cap}: this widget offers ${walk.focusableCount} ` +
          `focusable controls and a seeded selection of ${walk.cap} of them was driven. ` +
          `Re-running with a different seed drives a different selection.`,
      );
    }
    if (typeof walk.navigatedAway === 'string') {
      // NOT A WIDGET FAULT AND NOT A `fail`. Nothing was observed to violate anything; the
      // walk simply stopped being a walk over this widget. Every state folded above was
      // reached before the move and is still an observation of the right document, which is
      // why the verdict stands on them rather than being discarded — and why the truncation
      // is named here rather than left to be inferred from a short state list.
      statesReached.push(walk.navigatedAway);
    }
    if (walk.harnessError) {
      // The walk ended early. Every state it DID reach was analysed and is folded below, so
      // this is a note on the observation's reach rather than a reason to discard it.
      statesReached.push(`the walk ended early: ${walk.harnessError}`);
    }
    for (const note of unanalysed) statesReached.push(note);

    // 5. FOLD, THEN GRADE ONCE.
    //
    // The union of every state's violations, keyed by rule so a rule firing in three states
    // is one finding with three states named rather than three findings. The node count is
    // the LARGEST any single analysis inspected, not the sum: the floor asks how much
    // document one analysis looked at, and summing five analyses of one page would clear any
    // floor by re-counting the same nodes five times — which is the floor defeating itself.
    /** @type {Map<string, {id: string, selectors: unknown[], states: string[]}>} */
    const byRule = new Map();
    let passedNodes = 0;
    /**
     * Nodes `color-contrast` inspected, at its best across the states.
     *
     * NULL UNTIL SOME STATE PRODUCES AN ENTRY, and the largest thereafter. A rule that ran
     * in one state ran; a widget whose front face carries text and whose back face is blank
     * has had its contrast checked. Summing would re-count the same nodes once per state and
     * turn a floor into a formality, which is the mistake `passedNodes` above documents.
     *
     * @type {number|null}
     */
    let contrastNodes = null;
    const incompleteRules = new Set();

    for (const [at, observation] of observations.entries()) {
      const state = statesReached[at] ?? `state ${at}`;
      passedNodes = Math.max(passedNodes, observation.passedNodes);
      if (typeof observation.contrastNodes === 'number') {
        contrastNodes = Math.max(contrastNodes ?? 0, observation.contrastNodes);
      }
      for (const rule of observation.incompleteRules) incompleteRules.add(rule);
      for (const rule of observation.violatingRules) {
        const held = byRule.get(rule.id) ?? { id: rule.id, selectors: [], states: [] };
        // SELECTORS CARRIED VERBATIM. A raw node's selector is a nested ARRAY naming the
        // shadow-piercing path, and every widget in this project renders into a shadow root.
        // Joining the segments produces a selector that matches nothing.
        held.selectors.push(...rule.selectors);
        held.states.push(state);
        byRule.set(rule.id, held);
      }
    }

    return verdictFor(
      {
        violatingRules: [...byRule.values()],
        incompleteRules: [...incompleteRules],
        passedNodes,
        contrastNodes,
        statesReached,
      },
      floor,
    );
  });
}

// ═══ §5.2 — A LIST THE LEARNER ARRANGES: THE THIRD KEYBOARD PATTERN, GRADED ═══
//
// ── WHY THIS LIVES IN THIS FILE RATHER THAN IN A NEW ONE ──
//
// This directory's convention is ONE FILE PER SPECIFICATION SECTION, stated in
// `telemetry.js`'s header and followed by every file here. The seven requirements below are
// `spec/protocol/07-accessibility.md` §5.2, which is the same document `A11Y-020` comes
// from, so a new file would be a second accessibility file and the convention would then
// mean nothing. It also keeps the three structural scans in `tests/protocol.spec.js` — the
// ownership check, the covers-comment parity check and the emittable-map comparison —
// pointed at a file they already read, rather than at a hand-maintained list somebody has to
// remember to extend, which that list's own docstring names as the way all three go
// silently narrower.
//
// The cost is that this file now carries TWO covers comments where the list's docstring used
// to say it carried one. That sentence is corrected in the same commit; the scan itself
// splits on the marker and loops, so it needed no change.
//
// ── THE DESIGN PROBLEM, WHICH IS NOT THE VERDICTS ──
//
// This assertion will grade widgets nobody here has seen, and §5.2 deliberately fixes no
// keys: `A11Y-023`'s rationale says in as many words that this document fixes no tab-order
// model for the pattern and that the absence is a decision rather than an omission.
// `packages/widget-base/src/keys-single.js` states the consequence verbatim — a conformance
// assertion that pinned the technique would fail a CORRECT widget — and a failure like that is
// indistinguishable, in a third party's results file, from a real one.
//
// So the operation is DISCOVERED rather than pressed:
//
//   1. THE CONTROL ROUTE, FIRST AND PREFERRED. `A11Y-024` requires each move operation to be
//      exposed as an activatable control, so a conformant widget always has one. Every
//      control in the shadow root is activated once, each on its own fresh mount, and the
//      rendering is compared before and after. A move is recognised by its SHAPE — the same
//      texts in a different order — rather than by any knowledge of what the widget renders.
//      This route needs no key at all and it reaches six of the seven clauses.
//
//   2. THE CHORD ROUTE, AS DISCOVERY AND AS THE SUBJECT OF `A11Y-029`. A candidate set wider
//      than any one widget's answer is swept and the assertions are written over the
//      resulting SETS. That is what makes `A11Y-029` gradable at all, and the requirement's
//      own rationale says so: the equality "is what makes the requirement gradable without
//      naming a key. An assertion can sweep a candidate set wider than any one widget's
//      answer and check that the two sets coincide; the candidates the widget does not claim
//      are the control in the same run."
//
// ── THE SIMPLER ASSERTION THAT WAS REJECTED, RECORDED WITH ITS REASON ──
//
// The obvious implementation presses the vertical arrows with the alternate modifier — the
// chord `widgets/ordering` happens to choose — and grades what happens. It is shorter, it is
// faster, and it would pass every check in this repository.
//
// It is refused because it would FAIL A CORRECT WIDGET. The reference implementation's own
// Choice 6 says "NOTHING DOWNSTREAM MAY ASSERT THAT IT DID", and the ordering-widget work constructed a
// conformant alternative — a vanilla list whose move is a native button opening a direction
// menu — that claims no chord whatsoever and satisfies all seven clauses, `A11Y-029`
// vacuously. Against a pinned assertion that widget fails requirements it plainly meets, and
// the results file it hands a procurement officer says so with nothing in it to distinguish
// that from a widget which is genuinely broken. The whole thesis of this project is a third
// party's widget passing cold; an assertion that can only pass the reference widget is the
// defeat device `00-conformance.md` §7.1 names, wearing a green tick.
//
// ── AND THE ROUTE THAT LOOKS BETTER AND IS WORSE ──
//
// Asking the widget which keys it handles — an export, a static property, an advertised
// handled-key surface — was considered and refused on `drive.js`'s reasoning, which applies
// here unchanged: it would let the artefact under test choose what is inspected, and it
// would be a new normative surface every vanilla implementer must implement, on a protocol
// whose core claim is that a third party's widget with no knowledge of this toolchain
// passes. Reading the keys out of the widget's own instruction text was refused too:
// `A11Y-010` puts the content language in the host's hands, so that parse would be an
// English-only assertion pretending to be a general one.
//
// ── OUTCOMES, USED HONESTLY ──
//
// `pass` when the widget has a learner-arranged list and does the required thing. `fail`
// when it has one and does not. `cantTell` when it has none — a widget with no reorderable
// list cannot be graded on how it reorders, and `support.js`'s OUTCOMES docstring is
// explicit that an assertion which cannot observe its subject must say so rather than pass,
// because a suite whose unobservable checks report `pass` gets greener as it gets less able
// to see.
//
// THIS IS THE ORDINARY OUTCOME FOR EVERY REFERENCE WIDGET UNDER `runProtocolSuite`, AND IT
// IS SAID HERE SO NOBODY READS IT AS A GAP. `runProtocolSuite` mounts a widget with NO
// CONFIGURATION — `mountForAnalysis` above argues why, and inventing one would be widget
// knowledge by another name — so `widgets/ordering` renders nothing at all under it and has
// no list to be graded on. A repository run therefore produces seven `cantTell`s against
// each reference widget, honestly. The GRADING evidence lives in `tests/protocol.spec.js`
// against the purpose-built controls in `fixtures/reorder-controls/`, exactly as the
// telemetry tier's does; the reference widget's own compliance is established on three
// engines by `tests/ordering-a11y.spec.js`.
//
// ── THE PAGE BOUNDARY ──
//
// One crossing, through `evaluateGuarded`, like every other assertion here. Every mount,
// every activation, every dispatch and every comparison happens inside that one crossing:
// the sweeps need a fresh mount per candidate, and a crossing per mount would be dozens of
// crossings and dozens of chances for a page to go away mid-run.
//
// ── WHAT CROSSES BACK ──
//
// NOT THE WIDGET'S TEXT. An announcement is widget-authored and reaches a learner; an item's
// label is authored content. Both are under the graded party's control, and `telemetry.js`
// makes the same refusal at its own `safeName` for the same reason. What crosses back is the
// ARITHMETIC computed in the page — whether an announcement contained the moved item's
// label, whether two announcements differed, how many were enqueued — plus short sanitised
// samples, so that a reader who has to act on a failure has something to act on.

/**
 * The seven identifiers §5.2 publishes, in the order every path out of this assertion
 * returns them.
 *
 * Held as a constant rather than spelled at each `return`, on `telemetry.js`'s reasoning:
 * "always seven, always in this order" is then one line a reader can check rather than a
 * claim about a dozen branches. The order is the specification's.
 */
const REORDER_IDENTIFIERS = Object.freeze([
  'A11Y-023',
  'A11Y-024',
  'A11Y-025',
  'A11Y-026',
  'A11Y-027',
  'A11Y-028',
  'A11Y-029',
]);

/**
 * The identifier this assertion opens a page for, and therefore the one that owns the
 * harness fault path.
 *
 * `A11Y-024` rather than any of the other six, because it is the one whose subject — whether
 * an activatable control exists that performs the move — is decided entirely by the first
 * observation this page makes. Every other verdict here depends on that one having been
 * made.
 */
const REORDER_PAGE_FAULT_ID = 'A11Y-024';

/**
 * The candidate chords the keyboard sweep probes.
 *
 * THIS IS THE SEARCH SPACE AND IT IS NOT AN ASSERTION ABOUT ANY WIDGET. No branch below
 * requires a particular member of it to work, and no verdict below is derived from a
 * member's identity — only from SET MEMBERSHIP, in comparisons where both sides are computed
 * from this same list. A widget that chose entirely different keys is graded identically,
 * which `fixtures/reorder-controls/different-keys/` exists to prove by behaviour rather than
 * by argument: it shares no chord with the conformant control and produces the same seven
 * verdicts.
 *
 * THE UNCLAIMED MEMBERS ARE THE ANTI-VACUITY CONTROL AND THEY RUN IN THE SAME SWEEP, which
 * is why the list has to be wider than any one widget's answer. `A11Y-029` is an equality
 * between two sets; without members a widget does NOT answer to, one side of that comparison
 * is a statement about the empty set and a widget that consumed everything would pass. The
 * list spans the plausible space rather than the implemented one: bare directional keys,
 * each of the four modifiers over a vertical arrow, the horizontal arrows, the extremity
 * keys, and the two activation keys.
 *
 * INHERITED FROM `tests/ordering-a11y.spec.js` RATHER THAN REINVENTED. That file swept these
 * eighteen on chromium, firefox and webkit and established the set-equality property against
 * a real widget with sixteen unclaimed members serving as the control in the same run. This
 * is that search space promoted from one widget's spec to the protocol tier.
 *
 * EXPORTED so a report — and the tests that grade this assertion — can print the space that
 * was actually searched. A `cantTell` saying only "no chord moved anything" would leave a
 * reader unable to tell a silent widget from a narrow sweep.
 */
export const REORDER_CANDIDATE_CHORDS = Object.freeze([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Alt+ArrowUp',
  'Alt+ArrowDown',
  'Alt+ArrowLeft',
  'Alt+ArrowRight',
  'Control+ArrowUp',
  'Control+ArrowDown',
  'Meta+ArrowUp',
  'Shift+ArrowUp',
  'Alt+Home',
  'Alt+End',
  'Home',
  'End',
  'PageDown',
  'Enter',
]);

/**
 * How many of a widget's controls the discovery sweep activates.
 *
 * A CAP FOR `MAX_DRIVEN_STATES`'S REASON AND NOT A DIFFERENT ONE: each probe is a fresh
 * mount, and an adversarial page can render five thousand controls. Twenty-four covers a
 * ten-item list with two move controls a row and a submit, which is more than any reference
 * widget in this repository renders, so a capped run is a signal about the widget's size
 * rather than about this constant being too small.
 */
const MAX_PROBED_CONTROLS = 24;

/**
 * How many times one item may be moved in one direction before the walk gives up.
 *
 * The walk exists to reach an extremity, and an extremity is at most one move per item away.
 * Twelve therefore covers any list this assertion can usefully grade. A walk that has not
 * stopped by then is either wrapping — which is `A11Y-026`'s failure and is detected by a
 * repeated arrangement long before this cap — or doing something this assertion cannot
 * describe, which is a `cantTell` rather than a verdict.
 */
const MAX_WALK_STEPS = 12;

/**
 * The same sentence for all seven identifiers, when nothing about any of them was observed.
 *
 * @param {string} detail
 * @returns {object[]}
 */
function allReorderUnobserved(detail) {
  return REORDER_IDENTIFIERS.map((id) => cantTell(id, detail));
}

/**
 * Mount the widget repeatedly, discover its move operation, drive it, and report arithmetic.
 *
 * ONE CROSSING FOR THE WHOLE INVESTIGATION. A fresh mount per probe is not optional — a move
 * is not idempotent, so reusing one document would make every probe's result depend on every
 * probe before it, and the second activation of a working control against an item now at the
 * extremity is a refusal rather than a move. `tests/ordering-a11y.spec.js` states the same
 * rule at its own sweep. Doing all of those mounts inside one `evaluateGuarded` is what keeps
 * the boundary crossing count at one.
 *
 * THE HOST IS ATTACHED BEFORE THE ELEMENT EXISTS, for `telemetry.js`'s reason: CHANNEL-006
 * makes a widget's discovery attempt final for the life of the element and STANDALONE-011
 * requires a host to be listening before it connects one. A harness that listened afterwards
 * would grade every widget as having permanently adopted the default no-op host, which
 * records no announcement — and `A11Y-027` and `A11Y-028` are entirely about announcements,
 * so every verdict here would be about the harness.
 *
 * `host.attach` RATHER THAN A HAND-BUILT GRANT. The minimal host's own `connect` already
 * refuses a service the widget did not declare, which is CHANNEL-009's shape, so a widget
 * that never declared `announce` experiences here exactly what it would experience in a real
 * host: a refusal. That is a fact about the widget and it is reported as one.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} widgetUrl
 * @param {unknown} config Optional widget configuration. See `mountForAnalysis`.
 * @returns {Promise<Record<string, unknown>>} The probe's findings, or exactly one of the
 *   three error fields the rest of this package uses with the same meanings: `{mountError}`,
 *   `{widgetProbeThrew}`, `{probeError}`.
 */
async function withReorderProbe(page, widgetUrl, config) {
  const evaluated = await evaluateGuarded(
    page,
    async ({ url, registerModule, hostModule, widgetConfig, chords, maxControls, maxSteps }) => {
      // Redeclared inside the page rather than shared with the rest of this file: a function
      // crossing the page boundary arrives without its closure. Total for the reason every
      // page-side describer in this package is total — it is called from inside a catch
      // block, so a throw from here has nowhere left to land, and coercion is a property
      // access in disguise so one guard is not enough.
      const describe = (error) => {
        try {
          const message = error === null || error === undefined ? null : error.message;
          if (typeof message === 'string' && message !== '') return message.slice(0, 400);
        } catch {
          // The value's own accessor threw; try coercion.
        }
        try {
          const coerced = String(error);
          if (typeof coerced === 'string' && coerced !== '') return coerced.slice(0, 400);
        } catch {
          // Coercion is a property access in disguise, and it threw too.
        }
        return 'a thrown value whose own description could not be read';
      };

      // WIDGET-AUTHORED TEXT NEVER REACHES A REPORT UNTRANSFORMED, on `telemetry.js`'s rule.
      // A rendered label and an announcement are both written by the party being graded, and
      // interpolating one into a conformance report puts a string under an adversary's
      // control on a reader's terminal. Short, alphanumeric-and-punctuation only, and a
      // refusal to render anything else.
      const safeText = (value) => {
        try {
          if (typeof value !== 'string') return `<${typeof value}>`;
          const trimmed = value.slice(0, 60).replace(/[^A-Za-z0-9 _.,:;()[\]-]/g, '?');
          return trimmed === '' ? '<empty>' : trimmed;
        } catch {
          return '<unreadable>';
        }
      };

      // Macrotasks rather than microtasks, for the reason `channel.js` gives at its own: a
      // connection resolves across at least one task, and a probe that waited only for
      // microtasks would read a widget that had not connected yet.
      //
      // BUT NOT `setTimeout`, AND THIS DEPARTURE FROM THE SIBLING ASSERTIONS IS MEASURED
      // RATHER THAN PREFERRED. This probe waits for a task dozens of times in one crossing —
      // once per mount and once per candidate chord — where `telemetry.js` waits three times
      // in total. A user agent clamps timers on a page it considers hidden, and a suite run
      // holds many pages open at once, so a wait that costs four milliseconds when this file
      // is the only thing running costs about a second under a full parallel run. Measured on
      // WebKit: the whole cross-engine matrix test went from thirteen seconds to over five
      // minutes and timed out, while this same assertion took 738ms when run alone. A message
      // posted through a channel is a genuine macrotask and is NOT subject to timer clamping,
      // so it costs the same under load as it does in isolation.
      //
      // The timer is kept as the fallback, because a task source that does not exist is worse
      // than a slow one: without it this function would resolve immediately and every
      // observation below would read a page that had not settled.
      const nextTask = () =>
        new Promise((resolve) => {
          try {
            const channel = new MessageChannel();
            channel.port1.onmessage = () => {
              try {
                channel.port1.close();
                channel.port2.close();
              } catch {
                // A port that refuses to close is not this assertion's finding.
              }
              resolve();
            };
            channel.port2.postMessage(0);
          } catch {
            window.setTimeout(resolve, 0);
          }
        });
      const nextTasks = async (times) => {
        for (let index = 0; index < times; index += 1) await nextTask();
      };

      // ── THE RENDERING SIGNATURE: HOW THIS ASSERTION SEES AN ORDER WITHOUT KNOWING THE
      //    MARKUP ──
      //
      // The sequence of visible text a widget renders, in document order, one entry per
      // element that holds text of its own. Nothing here knows about lists, rows, positions
      // or labels: it is the text a sighted learner reads, in the order they read it.
      //
      // A MOVE IS THEN RECOGNISED BY ITS SHAPE RATHER THAN BY ITS MARKUP: the same texts, in
      // a different order. That is the definition of a reorder and it is the only thing this
      // assertion needs in order to see one. A state change — a submission, a revealed
      // answer, a validation message — adds or removes text, so the sorted sequences differ
      // and it is correctly not a move. A widget that renders its positions as separate text
      // (`1`, `2`, `3`) and one that renders them joined to the label are both handled,
      // because in each case the multiset survives the swap and the sequence does not.
      const holdsOwnText = (node) => {
        try {
          return [...node.childNodes].some(
            (child) => child.nodeType === Node.TEXT_NODE && child.textContent.trim() !== '',
          );
        } catch {
          return false;
        }
      };
      const isVisible = (node) => {
        try {
          const style = getComputedStyle(node);
          return style.display !== 'none' && style.visibility !== 'hidden';
        } catch {
          return true;
        }
      };
      const signature = (root) => {
        const texts = [];
        if (root === null || root === undefined) return texts;
        let nodes;
        try {
          nodes = [...root.querySelectorAll('*')];
        } catch {
          return texts;
        }
        for (const node of nodes) {
          if (!isVisible(node)) continue;
          if (!holdsOwnText(node)) continue;
          try {
            texts.push(node.textContent.trim().slice(0, 160));
          } catch {
            texts.push('<unreadable>');
          }
        }
        return texts;
      };
      const asSequence = (texts) => texts.join('\u0000');
      const asMultiset = (texts) => [...texts].sort().join('\u0000');
      const isReorder = (before, after) =>
        before.length === after.length &&
        before.length > 1 &&
        asSequence(before) !== asSequence(after) &&
        asMultiset(before) === asMultiset(after);

      /** The texts that changed places, as the pair a swap produces. */
      const swappedTexts = (before, after) => {
        const moved = [];
        for (let index = 0; index < before.length; index += 1) {
          if (before[index] !== after[index]) moved.push(before[index]);
        }
        return moved;
      };

      // WHICH OF THE TWO SWAPPED TEXTS BELONGS TO THE ITEM THAT MOVED, DECIDED BY WHAT WAS
      // ACTIVATED RATHER THAN BY THE ORDER OF THE DIFF.
      //
      // THIS IS NOT A REFINEMENT AND THE NAIVE FORM IS WRONG HALF THE TIME. A swap changes
      // exactly two slots, and reading "the first slot that changed" as the moved item is
      // correct when the item moved LATER and wrong when it moved EARLIER — the first
      // changed slot then belongs to the neighbour it displaced. `A11Y-025` is the
      // requirement that would suffer: a conformant widget keeping focus on the item it
      // moved would be failed for keeping focus on the wrong one, in every widget whose
      // discovered control happens to move things toward the start of the list. The item is
      // therefore identified by the text that was inside the thing this probe ACTIVATED,
      // which is the item the operation addressed by construction.
      const pickAddressed = (swapped, activatedText) => {
        const first = swapped[0] ?? '';
        const second = swapped[1] ?? '';
        const text = typeof activatedText === 'string' ? activatedText : '';
        const holdsFirst = first !== '' && text.includes(first);
        const holdsSecond = second !== '' && text.includes(second);
        // Exactly one is the answer. Both or neither means the activated subtree was not the
        // item — a global control, or a probe that could not read it — and the diff order is
        // then the only thing left, recorded as a guess rather than presented as a fact.
        if (holdsFirst && !holdsSecond) return { moved: first, other: second, certain: true };
        if (holdsSecond && !holdsFirst) return { moved: second, other: first, certain: true };
        return { moved: first, other: second, certain: false };
      };

      // ── THE STRUCTURE, DERIVED FROM THE MOVE RATHER THAN ASSUMED ──
      //
      // Once a move has happened this assertion knows two texts that changed places. The
      // ITEM carrying one of them is the smallest element that contains it and does NOT
      // contain the other, whose parent does contain both — which is the definition of "one
      // of a set of siblings arranged in a container", written without naming a tag, a class
      // or a role. The container is that element's parent.
      //
      // WHY IT IS DERIVED AND NOT MATCHED. Requiring `ol`/`li`, or a list role, or any
      // attribute, would be pinning a technique in the other direction: §5.2 fixes no markup
      // for this pattern any more than it fixes a key, and a widget rendering its list as
      // divs with a grid role is neither forbidden nor rare.
      const deepestHolder = (root, text) => {
        let best = null;
        let nodes;
        try {
          nodes = [...root.querySelectorAll('*')];
        } catch {
          return null;
        }
        for (const node of nodes) {
          let content;
          try {
            content = node.textContent ?? '';
          } catch {
            content = '';
          }
          if (text === '' || !content.includes(text)) continue;
          if (best === null || best.contains(node)) best = node;
        }
        return best;
      };
      const rowFor = (root, movedText, otherText) => {
        let node = deepestHolder(root, movedText);
        for (let step = 0; step < 20 && node !== null && node !== root; step += 1) {
          // `parentNode` as the fallback for the same reason `pathTo` needs it below: the
          // parent of the element directly beneath a shadow root is a DocumentFragment, and
          // `parentElement` is `null` there.
          const parent = node.parentElement ?? node.parentNode;
          if (parent === null || parent === undefined) return null;
          let own;
          let above;
          try {
            own = node.textContent ?? '';
            above = parent.textContent ?? '';
          } catch {
            return null;
          }
          if (!own.includes(otherText) && above.includes(otherText)) return node;
          node = parent;
        }
        return null;
      };

      // ── WHAT A ROW MAY BE CALLED, WHEN THE WORDS BELONG TO THE HOST ──
      //
      // `A11Y-028` requires an announcement to convey WHICH ITEM the operation addressed. The
      // measurement used to be `announcement.includes(row.textContent)`, and that is a
      // containment test against a string the widget did not choose and cannot see: a row
      // written as `<li>Alpha <button>Move up</button></li>` has `textContent` of
      // "Alpha Move up", so the perfectly good announcement "Alpha moved to position 2 of 5"
      // did not contain it and the widget was FAILED for naming its item correctly. The
      // reference implementation passed only because it happens to put its label in a leaf
      // span with nothing else in it — which is a technique, and no requirement names it.
      //
      // WHAT IS COLLECTED IS EVERY NAME THE ROW COULD BE CALLED BY, and the controls are
      // removed first. A control's text is the operation's name ("Move earlier"), never the
      // item's, and an announcement echoing it would otherwise count as naming the item.
      // Individual words are collected alongside whole strings, because a row that renders
      // "1. Alpha" as one node is named by "Alpha" and an announcement has no obligation to
      // repeat the author's punctuation.
      //
      // PURELY NUMERIC CANDIDATES ARE DROPPED, AND THE REASON IS THAT THE OTHER HALF OF THIS
      // REQUIREMENT GRADES THEM. A position is not a name. Letting "3" satisfy the naming
      // clause would let one string satisfy both clauses of a requirement that deliberately
      // asks for two facts, and it would let an announcement that says only "moved to
      // position 3" pass a check that exists to catch exactly that sentence.
      const CANDIDATE_EDGE_PUNCTUATION = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;
      const HAS_A_LETTER = /\p{L}/u;
      const namesOf = (row) => {
        const names = new Set();
        let clone;
        try {
          clone = row.cloneNode(true);
        } catch {
          return names;
        }
        try {
          for (const control of clone.querySelectorAll(CONTROL_SELECTOR)) control.remove();
        } catch {
          return names;
        }
        const consider = (raw) => {
          const whole = (raw ?? '').trim().slice(0, 160);
          if (whole === '') return;
          for (const piece of [whole, ...whole.split(/\s+/)]) {
            const trimmed = piece.replace(CANDIDATE_EDGE_PUNCTUATION, '');
            // A name has a letter in it. A bare number is a position, and a run of
            // punctuation is not a name in any language.
            if (trimmed !== '' && HAS_A_LETTER.test(trimmed)) names.add(trimmed);
          }
        };
        try {
          if (holdsOwnText(clone)) consider(clone.textContent);
          for (const node of clone.querySelectorAll('*')) {
            if (holdsOwnText(node)) consider(node.textContent);
          }
        } catch {
          return names;
        }
        return names;
      };

      // ONLY THE NAMES NO SIBLING ROW ALSO RENDERS COUNT. "Conveys which item" is a claim
      // about DISCRIMINATION: a word every row renders — a shared unit, a common article, the
      // widget's own chrome — appears in an announcement about any item and therefore
      // identifies none of them. Subtracting the siblings is what turns a containment test
      // into a measurement of the property the requirement actually states.
      const discriminatingNames = (row, rows) => {
        const mine = namesOf(row);
        for (const sibling of rows) {
          if (sibling === row) continue;
          for (const shared of namesOf(sibling)) mine.delete(shared);
        }
        return [...mine];
      };

      // `parentNode` AND NOT ONLY `parentElement`, WHICH IS THE WHOLE OF WHETHER THIS
      // FUNCTION WORKS. A shadow root is a DocumentFragment, so the `parentElement` of the
      // element directly beneath it is `null` — not the root. Walking with `parentElement`
      // alone therefore fails at the very last step of every path, on every widget, and
      // returns `null` for a node that is plainly a descendant. Measured: the whole reorder
      // investigation reported "no learner-arranged list" against a fixture whose list it had
      // already rearranged, because the container's path could not be taken.
      /** The index path from a root to one of its descendants, stable across re-renders. */
      const pathTo = (root, node) => {
        const path = [];
        let current = node;
        for (let step = 0; step < 30 && current !== null && current !== root; step += 1) {
          const parent = current.parentElement ?? current.parentNode;
          if (parent === null || parent === undefined) return null;
          path.unshift([...(parent.children ?? [])].indexOf(current));
          current = parent;
        }
        return current === root ? path : null;
      };
      const nodeAt = (root, path) => {
        let current = root;
        for (const index of path) {
          current = current?.children?.[index];
          if (current === null || current === undefined) return null;
        }
        return current ?? null;
      };

      // Wide enough to reach a control a widget built from a div and a role, because that is
      // exactly the shape `A11Y-023` is about — it looks operable and is not.
      const CONTROL_SELECTOR = 'button, a, input, select, textarea, summary, [tabindex], [role]';
      const controlsIn = (node) => {
        try {
          return node === null || node === undefined
            ? []
            : [...node.querySelectorAll(CONTROL_SELECTOR)];
        } catch {
          return [];
        }
      };

      // ── WHAT "OPERABLE WITHOUT A POINTER GESTURE" MEANS TO A KEY-BLIND ASSERTION ──
      //
      // An element whose ACTIVATION BEHAVIOUR IS THE PLATFORM'S — a native button, a link
      // with a destination, a summary, an activatable input — is keyboard-operable because
      // the user agent makes it so, and the widget requires no pointer gesture to reach it.
      // That is `A11Y-024`'s rationale in code: "wording the pattern as an operation rather
      // than as a key yields the pointer-alternative property anyway".
      //
      // A DIV WITH A BUTTON ROLE IS NOT ON THIS LIST AND THE OMISSION IS THE POINT. The
      // platform synthesises no activation for it, so a learner pressing the platform's own
      // activation key gets nothing unless the widget handled the key itself — which the
      // chord sweep is what discovers. A widget with neither is pointer-only, which is what
      // `A11Y-023` forbids.
      const NATIVE_ACTIVATION = ['button', 'summary'];
      const ACTIVATABLE_INPUT = ['button', 'submit', 'reset', 'checkbox', 'radio', 'image'];
      const nativelyOperable = (node) => {
        try {
          const name = node.localName;
          if (NATIVE_ACTIVATION.includes(name)) return true;
          if (name === 'a') return node.hasAttribute('href');
          if (name === 'input') return ACTIVATABLE_INPUT.includes(node.type);
          return false;
        } catch {
          return false;
        }
      };

      const deepActiveElement = () => {
        let node = document.activeElement;
        for (let step = 0; step < 20; step += 1) {
          const inner = node?.shadowRoot?.activeElement;
          if (inner === null || inner === undefined) break;
          node = inner;
        }
        return node ?? null;
      };

      // `A11Y-025` says WITHIN the item that moved, not on it — the spec relaxed the
      // wording precisely because a conformant widget may return focus to a control inside
      // the item. So the walk goes up from whatever holds focus and asks which it reaches
      // first: an element carrying the moved item's text and not its neighbour's — the item
      // or something inside it — or an element carrying both, which is the container and
      // means focus was NOT within the item. Landing on the neighbour, on the container or
      // on nothing all reach `false`, and those are the three failures the requirement's own
      // rationale names.
      const focusIsWithinMovedItem = (movedText, otherText) => {
        let node = deepActiveElement();
        if (node === null || node === document.body || node === document.documentElement) {
          return false;
        }
        for (let step = 0; step < 20 && node !== null; step += 1) {
          let content;
          try {
            content = node.textContent ?? '';
          } catch {
            content = '';
          }
          const carriesMoved = movedText !== '' && content.includes(movedText);
          const carriesOther = otherText !== '' && content.includes(otherText);
          if (carriesMoved && !carriesOther) return true;
          if (carriesMoved && carriesOther) return false;
          node = node.parentElement ?? node.parentNode ?? node.getRootNode?.().host ?? null;
        }
        return false;
      };

      // A chord is a string; the modifiers are named, the key is whatever is left. Nothing
      // reads the key's identity — it is handed to the platform's own event constructor.
      const chordEvent = (chord) => {
        const parts = String(chord).split('+');
        const key = parts[parts.length - 1];
        const modifiers = parts.slice(0, -1);
        return new KeyboardEvent('keydown', {
          key,
          altKey: modifiers.includes('Alt'),
          ctrlKey: modifiers.includes('Control'),
          metaKey: modifiers.includes('Meta'),
          shiftKey: modifiers.includes('Shift'),
          bubbles: true,
          composed: true,
          cancelable: true,
        });
      };

      try {
        const { resolveElement } = await import(registerModule);
        const { createMinimalHost } = await import(hostModule);

        let tagName;
        try {
          tagName = await resolveElement(url);
        } catch (error) {
          return { mountError: describe(error) };
        }

        const mountPoint = window.__webnubs.mount;

        // THREE TASKS AT A MOUNT AND ONE AFTER AN INTERACTION, AND THE ASYMMETRY IS THE
        // DIFFERENCE BETWEEN THE TWO SITUATIONS. A connection resolves across at least one
        // task and possibly several, and a probe that read the page too early would grade a
        // widget that had not connected — so a mount waits three, which is the number
        // `telemetry.js` and `channel.js` settled on for the same event. An interaction is a
        // different shape: the widget is already connected, its update promise is awaited on
        // both sides of the wait, and what remains is one task for a handler that deferred
        // its work. Waiting three there would triple the cost of the eighteen-candidate sweep
        // to buy nothing, and that sweep is where this assertion's whole running time is.
        const settle = async (element, tasks = 3) => {
          try {
            if (element.updateComplete) await element.updateComplete;
          } catch {
            // A widget whose update promise rejects is still graded on what it rendered.
          }
          await nextTasks(tasks);
          try {
            if (element.updateComplete) await element.updateComplete;
          } catch {
            // As above.
          }
        };

        const freshMount = async () => {
          try {
            mountPoint.replaceChildren();
          } catch {
            // Nothing to clear.
          }
          const host = createMinimalHost();
          window.__webnubs.host = host;
          const detach = host.attach(mountPoint);
          let element;
          try {
            element = host.mount(
              tagName,
              mountPoint,
              widgetConfig === null ? undefined : widgetConfig,
            );
          } catch (error) {
            detach();
            return { mountError: describe(error) };
          }
          await settle(element);
          return { element, host, detach, root: element.shadowRoot ?? null };
        };

        const spokenSince = (host, from) => {
          try {
            return host.records.announcements.slice(from).map((entry) => String(entry ?? ''));
          } catch {
            return [];
          }
        };
        const spokenCount = (host) => {
          try {
            return host.records.announcements.length;
          } catch {
            return 0;
          }
        };

        // ── PHASE 1: THE CONTROL SWEEP ──
        const opening = await freshMount();
        if (opening.mountError) return { mountError: opening.mountError };
        const openingSignature = signature(opening.root);
        const openingControls = controlsIn(opening.root).length;
        const declaredAnnounce = (() => {
          try {
            return opening.host.records.connects.some((entry) =>
              (entry.declared ?? []).includes('announce'),
            );
          } catch {
            return false;
          }
        })();
        const connected = (() => {
          try {
            return opening.host.records.connects.length > 0;
          } catch {
            return false;
          }
        })();
        opening.detach();

        /** @type {null | Record<string, unknown>} */
        let control = null;
        const probeCount = Math.min(openingControls, maxControls);
        for (let index = 0; index < probeCount; index += 1) {
          const mounted = await freshMount();
          if (mounted.mountError) return { mountError: mounted.mountError };
          const controls = controlsIn(mounted.root);
          const candidate = controls[index];
          if (candidate === undefined) {
            mounted.detach();
            continue;
          }
          const before = signature(mounted.root);
          const from = spokenCount(mounted.host);

          // WHERE THIS CONTROL SITS AMONG ITS OWN ANCESTORS' CONTROLS, MEASURED BEFORE THE
          // ACTIVATION AND NOT AFTER. A widget that re-renders replaces the nodes, so this
          // element is detached by the time the move has happened and `indexOf` against the
          // new tree answers −1 — which would silently make every extremity walk address the
          // wrong control. The index at the depth the item turns out to sit at is read out
          // of this table once that depth is known.
          const candidatePath = pathTo(mounted.root, candidate);
          const controlIndexAtDepth = [];
          const controlCountAtDepth = [];
          const textAtDepth = [];
          if (candidatePath !== null) {
            for (let depth = 0; depth <= candidatePath.length; depth += 1) {
              const ancestor = nodeAt(mounted.root, candidatePath.slice(0, depth));
              const siblings = controlsIn(ancestor);
              controlIndexAtDepth[depth] = siblings.indexOf(candidate);
              controlCountAtDepth[depth] = siblings.length;
              try {
                textAtDepth[depth] = ancestor?.textContent ?? '';
              } catch {
                textAtDepth[depth] = '';
              }
            }
          }

          try {
            candidate.focus?.();
          } catch {
            // A control that refuses focus is still activated; the refusal is not this
            // assertion's finding.
          }
          try {
            candidate.click();
          } catch {
            mounted.detach();
            continue;
          }
          await settle(mounted.element, 1);
          const after = signature(mounted.root);
          if (!isReorder(before, after)) {
            mounted.detach();
            continue;
          }

          const swapped = swappedTexts(before, after);
          // THE DEPTH FIRST, THE IDENTITY SECOND, AND THE ORDER IS FORCED. Which of the two
          // swapped texts belongs to the moved item is decided by the text that was inside
          // the activated control's own item — and finding that item's depth needs a row,
          // which needs a text. The two assignments produce two DIFFERENT rows at the SAME
          // depth, because the rows of one list are siblings, so the depth can be taken from
          // either and the identity settled afterwards.
          const provisionalRow = rowFor(mounted.root, swapped[0] ?? '', swapped[1] ?? '');
          const provisionalPath =
            provisionalRow === null ? null : pathTo(mounted.root, provisionalRow);
          const addressed = pickAddressed(
            swapped,
            provisionalPath === null ? '' : (textAtDepth[provisionalPath.length] ?? ''),
          );
          const movedText = addressed.moved;
          const otherText = addressed.other;
          const row = rowFor(mounted.root, movedText, otherText);
          const rowPath = row === null ? null : pathTo(mounted.root, row);
          const containerPath =
            row === null ? null : pathTo(mounted.root, row.parentElement ?? row.parentNode ?? row);
          // The item's depth from the shadow root is the depth at which this control's own
          // ancestor is the item that carries it, because the rows of a list are homogeneous
          // — which is what makes the pre-activation table above readable by depth.
          const itemDepth = rowPath === null ? -1 : rowPath.length;
          control = {
            index,
            localName: (() => {
              try {
                return candidate.localName;
              } catch {
                return '<unreadable>';
              }
            })(),
            native: nativelyOperable(candidate),
            withinRow: itemDepth < 0 ? -1 : (controlIndexAtDepth[itemDepth] ?? -1),
            rowControlCount: itemDepth < 0 ? 0 : (controlCountAtDepth[itemDepth] ?? 0),
            containerPath,
            movedText,
            otherText,
            movedEarlier: after.indexOf(movedText) < before.indexOf(movedText),
            focusWithinItem: focusIsWithinMovedItem(movedText, otherText),
            announced: spokenSince(mounted.host, from).length,
          };
          mounted.detach();
          break;
        }

        // ── PHASE 2: THE CHORD SWEEP ──
        //
        // Every candidate, each against its own fresh mount, dispatched at an interior item
        // of the list the control sweep found — or, when it found none, at the first control
        // the widget renders, which is the only target a key-blind assertion has left. Two
        // facts are recorded per chord and nothing else: whether the arrangement changed or
        // the widget spoke (it ACTED), and whether the widget cancelled the event's default
        // (it PREVENTED). `A11Y-029` is written over those two sets.
        //
        // ACTING INCLUDES REFUSING, WHICH IS WHY `spoke` IS IN THE FIRST SET. `A11Y-029`'s
        // rationale settles that reading explicitly: a widget that declines a move at an
        // extremity and announces the refusal HAS acted on the event and must prevent its
        // default like any other it acted on. Reading "acts on" as "changed the order" would
        // put the refusal outside both halves of the equality — which is where a page scrolls
        // underneath a learner who has just been told nothing moved.
        //
        // THE EVENT IS SYNTHESISED RATHER THAN TYPED, AND THAT IS BETTER HERE RATHER THAN
        // MERELY CHEAPER. `defaultPrevented` is exactly as true of a dispatched event as of a
        // typed one, so the set equality is measured at full strength; what a synthetic event
        // does not do is run the platform's own default, which on this pattern means the
        // sweep cannot scroll the page out from under its own next observation. The
        // earlier measurement is why that matters: the modified vertical arrows are the
        // macOS page-scroll binding on all three engines.
        // A FRESH MOUNT IS REQUIRED AFTER A CHORD THAT DID SOMETHING, AND ONLY THEN. A move
        // is not idempotent, so a document that has been rearranged cannot be the input to
        // the next candidate — the second press of a working chord against an item now at
        // the extremity is a refusal rather than a move, and the sweep would be measuring
        // its own history. A chord the widget ignored leaves the document exactly as it
        // found it, so the next candidate may have it.
        //
        // THE TEST FOR "DID SOMETHING" IS DELIBERATELY WIDER THAN "REARRANGED". A chord that
        // announced, or whose default the widget cancelled, is a chord the widget handled,
        // and a handler that ran may have changed state this probe cannot see. Remounting on
        // any of the three is the conservative reading; the saving is in the ordinary case,
        // where a widget answers to none of the eighteen and the whole sweep costs one mount
        // instead of eighteen. That case is every widget in this repository under
        // `runProtocolSuite`, and it is what keeps this assertion from adding a mount storm
        // to every run of the suite against a widget that arranges nothing.
        // A CHORD IS AIMED AT EVERY PLACE THE OPERATION COULD BE LISTENING FOR IT, AND THE
        // MOVE CONTROL IS ONE OF THOSE PLACES. Aiming only at the row is aiming at exactly
        // one of the two ordinary techniques. A widget that listens on the list or on the row
        // — the delegated shape, and the one this directory's own fixtures use — sees an
        // event dispatched at a row. A widget whose move control is a non-native element
        // carrying its own key handler, which is the single most common custom-control
        // technique on the web, does NOT: events propagate up and not down, so a keydown on
        // the row never reaches a listener on a control INSIDE the row. Sweeping only the row
        // recorded `acted: []` for such a widget and `verdictForPointerFreeOperation` then
        // reported that the only route to its move operation is a pointer — a false accusation
        // against a conformant widget, arriving through the very mechanism built to avoid
        // pinning a technique. The requirement is about what the widget requires; "no chord
        // acted at the one place we chose to aim" is not "no keyboard route exists".
        //
        // THE CONTROL IS THE ONE THE SWEEP DISCOVERED, NOT ONE NAMED BY A SELECTOR. It is
        // located by the path and the within-row index that phase 1 recorded from a control
        // that actually performed a move, so this stays a discovery and adds no knowledge of
        // any widget's markup. A widget that renders no move control contributes no second
        // target and is swept exactly as it was before.
        //
        // THE ROW IS TRIED FIRST AND THE SEARCH STOPS AT THE FIRST TARGET THAT DID SOMETHING.
        // Order matters twice. It makes the change strictly additive — every widget the sweep
        // already reached is observed at the same target, in the same document state, and its
        // verdicts cannot move. And it keeps the mount reusable: a target that did not move,
        // speak or cancel left the document exactly as it found it, which is the same argument
        // this loop already makes for reusing one mount across candidates. A target that DID
        // something ends the chord, because the two facts recorded per chord are about the
        // widget and not about where the event entered it.
        const sweep = [];
        let sweepTarget = null;
        /** Whether the sweep ever located the discovered move control to aim at it. */
        let sweepReachedControl = control === null ? null : false;
        /** A mount no candidate has disturbed, reused until one does. */
        let held = null;
        for (const chord of chords) {
          if (held === null) {
            held = await freshMount();
            if (held.mountError) return { mountError: held.mountError };
          }
          const mounted = held;
          const container =
            control === null || control.containerPath === null
              ? null
              : nodeAt(mounted.root, control.containerPath);
          const rows = container === null ? [] : [...container.children];
          const interiorRow = rows.length > 0 ? (rows[1] ?? rows[0]) : null;
          const controlInRow =
            interiorRow === null || control === null || control.withinRow < 0
              ? null
              : (controlsIn(interiorRow)[control.withinRow] ?? null);
          if (controlInRow !== null && controlInRow !== undefined) sweepReachedControl = true;
          const targets = (
            interiorRow === null
              ? [controlsIn(mounted.root)[0] ?? mounted.root?.firstElementChild ?? null]
              : [interiorRow, controlInRow]
          ).filter((node) => node !== null && node !== undefined);
          if (targets.length === 0) {
            mounted.detach();
            held = null;
            break;
          }
          sweepTarget =
            interiorRow === null
              ? 'the first control the widget renders, because no control performed a move'
              : targets.length > 1
                ? 'an interior item of the list the control sweep found, and then — for any ' +
                  'chord the item did not answer — the move control inside that item, so a ' +
                  'control carrying its own key handler is not missed'
                : 'an interior item of the list the control sweep found';

          /** The observation for this chord: the last target tried, or the one that acted. */
          let observed = null;
          for (const target of targets) {
            const before = signature(mounted.root);
            const from = spokenCount(mounted.host);
            // Read before the dispatch, for `pickAddressed`: the item a chord addresses is the
            // one the event was aimed at, and after a re-render this node is gone.
            let targetText = '';
            try {
              targetText = target.textContent ?? '';
            } catch {
              targetText = '';
            }
            try {
              target.focus?.();
            } catch {
              // A target that refuses focus still receives the event; a delegated listener
              // does not care where focus is.
            }
            const event = chordEvent(chord);
            let dispatched = true;
            try {
              target.dispatchEvent(event);
            } catch {
              dispatched = false;
            }
            await settle(mounted.element, 1);
            const after = signature(mounted.root);
            const spoke = spokenSince(mounted.host, from).length > 0;
            const moved = isReorder(before, after);
            const prevented = event.defaultPrevented === true;
            const swapped = moved ? swappedTexts(before, after) : [];
            const addressed = moved ? pickAddressed(swapped, targetText) : null;
            const row =
              addressed === null ? null : rowFor(mounted.root, addressed.moved, addressed.other);
            observed = {
              chord,
              dispatched,
              moved,
              spoke,
              prevented,
              movedText: addressed === null ? '' : addressed.moved,
              otherText: addressed === null ? '' : addressed.other,
              containerPath:
                row === null
                  ? null
                  : pathTo(mounted.root, row.parentElement ?? row.parentNode ?? row),
              movedEarlier:
                addressed === null
                  ? null
                  : after.indexOf(addressed.moved) < before.indexOf(addressed.moved),
              focusWithinItem:
                addressed === null
                  ? null
                  : focusIsWithinMovedItem(addressed.moved, addressed.other),
            };
            if (moved || spoke || prevented) break;
          }
          sweep.push(observed);

          if (observed.moved || observed.spoke || observed.prevented) {
            mounted.detach();
            held = null;
          }
        }
        if (held !== null) {
          held.detach();
          held = null;
        }

        // ── THE ROUTE THE REMAINING CLAUSES ARE GRADED THROUGH ──
        //
        // The control route when there is one, because `A11Y-024` requires it to exist and a
        // conformant widget therefore always offers it. The chord route only when no control
        // performed a move — which is a widget that has FAILED `A11Y-024` and is still owed
        // an honest verdict on the other six, rather than six `cantTell`s that would let a
        // keyboard-only widget off every clause but the one it broke.
        const movingChords = sweep.filter((entry) => entry.moved && entry.containerPath !== null);
        const route =
          control !== null && control.containerPath !== null
            ? {
                kind: 'control',
                containerPath: control.containerPath,
                movedText: control.movedText,
                otherText: control.otherText,
                focusWithinItem: control.focusWithinItem,
              }
            : movingChords.length > 0
              ? {
                  kind: 'chord',
                  containerPath: movingChords[0].containerPath,
                  movedText: movingChords[0].movedText,
                  otherText: movingChords[0].otherText,
                  focusWithinItem: movingChords[0].focusWithinItem,
                }
              : null;

        // ── PHASE 3: WALK ONE ITEM TO EACH EXTREMITY ──
        //
        // The same item, moved again and again in one direction until the widget stops
        // moving it. Three requirements are decided by what happens at the end of that walk
        // and by what was said along the way:
        //
        //   `A11Y-026` — the arrangement is unchanged at the extremity (a refusal), rather
        //     than the item reappearing at the far end (a wrap, detected as an arrangement
        //     the walk has already seen).
        //   `A11Y-027` — every move enqueued an announcement, and so did the refusal.
        //   `A11Y-028` — every announcement named the item, and the announcements for one
        //     item at successive positions DIFFER from one another. Distinguishability is
        //     the language-blind form of "conveys the position": the words belong to the
        //     host under `A11Y-010`, so no assertion can parse a sentence, but an
        //     announcement that is byte-identical at position two and at position four
        //     conveys no position in any language. The two refusals are compared for the
        //     same reason — "you are at the first position" and "you are at the last" cannot
        //     be one string.
        //
        // THE ITEM IS RE-FOUND BY ITS OWN TEXT AFTER EVERY STEP, never by index. Re-finding
        // by index is the exact defect `A11Y-025`'s rationale describes on the widget's side
        // — it addresses whatever item landed where the last one was — and an assertion that
        // made it would silently grade a different item each step and call the result a wrap.
        const walkOnce = async (direction) => {
          const mounted = await freshMount();
          if (mounted.mountError) return { error: mounted.mountError };
          const seenArrangements = [];
          const moveAnnouncements = [];
          let refusalAnnouncements = null;
          let moves = 0;
          let movesWithoutAnnouncement = 0;
          let movesNotNamingItem = 0;
          /** Moves whose row rendered no name no sibling also rendered. See `namesOf`. */
          let movesWithNoNameToLookFor = 0;
          /** A sample of what the row could have been called, for the verdict to print. */
          let nameSample = null;
          let outcome = 'exhausted';

          for (let step = 0; step < maxSteps; step += 1) {
            const container = nodeAt(mounted.root, route.containerPath);
            const rows = container === null ? [] : [...container.children];
            const row =
              rows.find((candidate) => {
                try {
                  return (candidate.textContent ?? '').includes(route.movedText);
                } catch {
                  return false;
                }
              }) ?? null;
            if (row === null) {
              outcome = 'lost';
              break;
            }

            // READ BEFORE THE MOVE, because after it the row has been re-rendered and, on a
            // widget that renders its position, says something different.
            const names = discriminatingNames(row, rows);
            if (nameSample === null && names.length > 0) nameSample = names[0];

            const before = signature(mounted.root);
            if (seenArrangements.length === 0) seenArrangements.push(asSequence(before));
            const from = spokenCount(mounted.host);

            if (direction.kind === 'control') {
              const rowControls = controlsIn(row);
              const target = rowControls[direction.within];
              if (target === undefined) {
                outcome = 'lost';
                break;
              }
              try {
                target.focus?.();
              } catch {
                // As above: activation does not depend on focus having moved.
              }
              try {
                target.click();
              } catch {
                outcome = 'lost';
                break;
              }
            } else {
              try {
                row.focus?.();
              } catch {
                // As above.
              }
              try {
                row.dispatchEvent(chordEvent(direction.chord));
              } catch {
                outcome = 'lost';
                break;
              }
            }

            await settle(mounted.element);
            const after = signature(mounted.root);
            const spoken = spokenSince(mounted.host, from);

            if (asSequence(before) === asSequence(after)) {
              refusalAnnouncements = spoken;
              outcome = 'refused';
              break;
            }
            if (seenArrangements.includes(asSequence(after))) {
              outcome = 'wrapped';
              break;
            }

            moves += 1;
            seenArrangements.push(asSequence(after));
            if (spoken.length === 0) movesWithoutAnnouncement += 1;
            else if (names.length === 0) {
              // The row renders nothing that distinguishes it from its siblings, so there is
              // no name for an announcement to carry and no way to decide this clause from
              // outside the widget. That is a `cantTell` and never a `fail`.
              movesWithNoNameToLookFor += 1;
            } else if (!spoken.some((text) => names.some((name) => text.includes(name)))) {
              movesNotNamingItem += 1;
            }
            for (const text of spoken) moveAnnouncements.push(text);
          }

          mounted.detach();
          return {
            outcome,
            moves,
            movesWithoutAnnouncement,
            movesNotNamingItem,
            movesWithNoNameToLookFor,
            nameSample: nameSample === null ? null : safeText(nameSample),
            announcedOnRefusal: refusalAnnouncements === null ? null : refusalAnnouncements.length,
            moveAnnouncementCount: moveAnnouncements.length,
            distinctMoveAnnouncements: new Set(moveAnnouncements).size,
            samples: moveAnnouncements.slice(0, 3).map(safeText),
            refusalSample:
              refusalAnnouncements === null
                ? null
                : (refusalAnnouncements[0] ?? null) === null
                  ? null
                  : safeText(refusalAnnouncements[0]),
            refusalRaw: refusalAnnouncements === null ? null : refusalAnnouncements.join('\u0000'),
          };
        };

        let walks = null;
        let refusalsDiffer = null;
        if (route !== null) {
          const directions =
            route.kind === 'control'
              ? control.rowControlCount === 2 && control.withinRow >= 0
                ? [
                    { kind: 'control', within: control.withinRow },
                    { kind: 'control', within: 1 - control.withinRow },
                  ]
                : control.withinRow >= 0
                  ? [{ kind: 'control', within: control.withinRow }]
                  : []
              : (() => {
                  const forward = movingChords[0];
                  const back = movingChords.find(
                    (entry) => entry.movedEarlier !== forward.movedEarlier,
                  );
                  return back === undefined
                    ? [{ kind: 'chord', chord: forward.chord }]
                    : [
                        { kind: 'chord', chord: forward.chord },
                        { kind: 'chord', chord: back.chord },
                      ];
                })();

          walks = [];
          for (const direction of directions) {
            const walked = await walkOnce(direction);
            if (walked.error) return { mountError: walked.error };
            walks.push(walked);
          }
          if (walks.length === 2 && walks[0].refusalRaw !== null && walks[1].refusalRaw !== null) {
            refusalsDiffer = walks[0].refusalRaw !== walks[1].refusalRaw;
          }
          for (const walked of walks) delete walked.refusalRaw;
        }

        // NOTHING WIDGET-AUTHORED CROSSES BACK UNSANITISED. Every raw label and every raw
        // announcement stays in the page; what leaves is the arithmetic computed above and
        // the short sanitised samples a reader needs in order to act on a failure.
        return {
          rendered: openingSignature.length > 0 || openingControls > 0,
          connected,
          declaredAnnounce,
          controlCount: openingControls,
          probedControls: probeCount,
          route: route === null ? null : route.kind,
          movedItemSample: route === null ? null : safeText(route.movedText),
          focusWithinItem: route === null ? null : route.focusWithinItem,
          control:
            control === null
              ? null
              : {
                  index: control.index,
                  localName: control.localName,
                  native: control.native,
                  withinRow: control.withinRow,
                  rowControlCount: control.rowControlCount,
                  movedEarlier: control.movedEarlier,
                  announced: control.announced,
                },
          sweep: sweep.map((entry) => ({
            chord: entry.chord,
            dispatched: entry.dispatched,
            moved: entry.moved,
            spoke: entry.spoke,
            prevented: entry.prevented,
          })),
          sweepTarget,
          sweepReachedControl,
          walks,
          refusalsDiffer,
        };
      } catch (error) {
        return { probeError: describe(error) };
      }
    },
    {
      url: widgetUrl,
      registerModule: REGISTER_MODULE,
      hostModule: MINIMAL_HOST_MODULE,
      widgetConfig: config === undefined ? null : config,
      chords: [...REORDER_CANDIDATE_CHORDS],
      maxControls: MAX_PROBED_CONTROLS,
      maxSteps: MAX_WALK_STEPS,
    },
  );

  // A rejection at the page boundary is folded into `probeError`, which the caller maps to
  // `cantTell` on all seven identifiers. It belongs there rather than in a widget-facing
  // field: what reaches here is the page having gone away or an evaluation that never
  // completed, and the widget authored neither.
  if (evaluated.harnessError) {
    return { probeError: `${evaluated.harnessError} (the page-side evaluation never completed)` };
  }
  return evaluated.value;
}

/**
 * How this file describes what a run actually exercised, said on every graded path.
 *
 * SAID IN FULL ON THE PASSES TOO, on `telemetry.js`'s reasoning: a reader of a `cantTell`
 * needs to know whether the widget had no list or merely was never reached, and a reader of a
 * `pass` needs to know how much of the widget the run got to. A pass earned from one
 * activation is a smaller claim than the identifier alone conveys.
 *
 * @param {Record<string, any>} probe
 * @returns {string}
 */
function reorderExercisedBy(probe) {
  const swept = Array.isArray(probe.sweep) ? probe.sweep.length : 0;
  const parts = [
    `${probe.probedControls ?? 0} of the ${probe.controlCount ?? 0} control(s) in the shadow ` +
      'root were activated, each on its own fresh mount',
    `${swept} of the ${REORDER_CANDIDATE_CHORDS.length} candidate chords were dispatched at ` +
      `${probe.sweepTarget ?? 'no target, because the widget rendered nothing to aim at'}`,
  ];
  if (Array.isArray(probe.walks)) {
    parts.push(
      `${probe.walks.length} extremity walk(s) were run, moving one item repeatedly in one ` +
        'direction until the widget stopped moving it',
    );
  }
  return parts.join('; ');
}

/** The chords a widget acted on: it changed the arrangement, or it spoke, or both. */
function chordsActedOn(sweep) {
  return sweep.filter((entry) => entry.moved || entry.spoke).map((entry) => entry.chord);
}

/** The chords whose default action a widget cancelled. */
function chordsPrevented(sweep) {
  return sweep.filter((entry) => entry.prevented).map((entry) => entry.chord);
}

/**
 * The sentence a verdict gives when the control sweep ran out of budget rather than out of
 * controls.
 *
 * "WE ACTIVATED EVERY CONTROL AND NONE MOVED ANYTHING" AND "WE RAN OUT OF BUDGET" ARE
 * DIFFERENT MEASUREMENTS AND ONLY ONE OF THEM IS A FINDING. `MAX_PROBED_CONTROLS` caps the
 * control sweep, so a widget whose first move control sits past that index in document order
 * produces exactly the same `control === null` as a widget that has no move control at all.
 * Grading them alike reports a definite failure from evidence that was never gathered, and
 * the cap is reachable in ordinary shapes: `CONTROL_SELECTOR` counts `[tabindex]` and
 * `[role]` as controls, so a list whose rows carry a programmatic focus target and any
 * decorative role apiece exhausts twenty-four inside the first few rows.
 *
 * The sentence names both numbers, because an author who is told only "the sweep was capped"
 * cannot tell whether their widget is two controls over the line or two hundred.
 *
 * @param {Record<string, any>} probe
 * @param {string} exercised
 * @returns {string}
 */
function sweepWasTruncated(probe, exercised) {
  return (
    `the control sweep stopped at its cap of ${MAX_PROBED_CONTROLS} of the ` +
    `${probe.controlCount} control(s) this widget renders, so whether an activatable control ` +
    'performs a move was not established — no move control was found among the ones probed, ' +
    'and the ones past the cap were never activated. This is a limit of the probe rather ' +
    'than a finding about the widget. A widget that renders fewer controls before its move ' +
    `controls, in document order, is graded rather than reported this way. ${exercised}`
  );
}

/** The sentence every `cantTell` in this assertion ends with when there is no list at all. */
function noArrangeableList(probe) {
  return (
    'no learner-arranged list was found in this widget. Activating each control in turn ' +
    'produced no rearrangement of the text it renders, and neither did any candidate chord ' +
    '— so there is nothing here for §5.2 to be about. That is not a finding against the ' +
    'widget: most widgets arrange nothing, and this requirement does not apply to them. It ' +
    'is also not a pass, because nothing was observed. ' +
    reorderExercisedBy(probe)
  );
}

// Covers: A11Y-023, A11Y-024, A11Y-025, A11Y-026, A11Y-027, A11Y-028, A11Y-029
//
// SEVEN IDENTIFIERS FROM ONE INVESTIGATION, AND THE ARRAY IS UNCONDITIONAL. Every path out of
// this function returns seven results in `REORDER_IDENTIFIERS` order, so a caller never has
// to ask which it got — the discipline `assertSingleSubstrateCopy` states for its pair and
// `assertUnscoredResult` for its triple, and for the same sharpening reason: all seven
// questions are asked of ONE discovered operation on ONE widget, and seven assertions that
// each rediscovered it would be seven chances to discover something different.
//
// `runProtocolSuite` spreads the array.
/**
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} widgetUrl The widget's main module, as served by the harness.
 * @param {object} [options]
 * @param {unknown} [options.config] Optional widget configuration. `runProtocolSuite` supplies
 *   none, for `mountForAnalysis`'s reason; a caller grading a reference widget may hand one
 *   in, and `tests/protocol.spec.js` is the caller that does.
 * @returns {Promise<object[]>} Seven results, always, in REORDER_IDENTIFIERS order.
 */
export async function assertReorderOperation(context, widgetUrl, { config } = {}) {
  const graded = await withHarnessPage(context, REORDER_PAGE_FAULT_ID, async (page) => {
    const probe = await withReorderProbe(page, widgetUrl, config);

    if (probe.mountError) {
      return allReorderUnobserved(`the widget could not be mounted: ${probe.mountError}`);
    }
    if (probe.probeError) {
      return allReorderUnobserved(
        'the widget mounted, but the reorder probe itself threw, so nothing about how it ' +
          `arranges anything was observed: ${probe.probeError}`,
      );
    }
    if (probe.rendered !== true) {
      return allReorderUnobserved(
        'this widget rendered no visible text and no control at all in its shadow root, so ' +
          'there was nothing to discover an operation in. Under `runProtocolSuite` that is ' +
          'the ordinary result for a widget mounted with no configuration, which is what the ' +
          'suite does deliberately — see this assertion’s header. Nothing was observed, ' +
          'which is not the same as having observed that the widget arranges nothing.',
      );
    }

    const sweep = Array.isArray(probe.sweep) ? probe.sweep : [];
    const walks = Array.isArray(probe.walks) ? probe.walks : [];
    const exercised = reorderExercisedBy(probe);

    return [
      verdictForPointerFreeOperation(probe, sweep, exercised),
      verdictForActivatableControl(probe, exercised),
      verdictForFocusAfterMove(probe, exercised),
      verdictForBoundaryRefusal(probe, walks, exercised),
      verdictForMoveAnnouncement(probe, walks, exercised),
      verdictForAnnouncementContent(probe, walks, exercised),
      verdictForCancellationSetEquality(probe, sweep, exercised),
    ];
  });

  // THE HARNESS FAULT PATH. `withHarnessPage` returns a single `cantTell` for the identifier
  // it was handed when no page could be opened, and this function's contract is seven
  // results. Mapping its sentence onto the other six here rather than leaving them to the
  // completion pass keeps the shape unconditional — the move `module-topology.js` makes for
  // MODULE-028 and `telemetry.js` for its pair. The array is the discriminator, because a
  // result object is not one.
  if (!Array.isArray(graded)) {
    return REORDER_IDENTIFIERS.map((id) =>
      id === REORDER_PAGE_FAULT_ID ? graded : cantTell(id, graded.detail),
    );
  }
  return graded;
}

/**
 * A11Y-023: the move operation is reachable and operable without a pointer gesture.
 *
 * TWO WITNESSES, EITHER OF WHICH SUFFICES, AND NEITHER NAMES A KEY. The first is that the
 * control which performed the move has the platform's own activation behaviour — a native
 * button, a link with a destination, a summary, an activatable input — so a keyboard learner
 * reaches it with the platform's own activation and the widget requires no pointer gesture of
 * them. The second is that some candidate chord did the work, which is a pointer-free route
 * whatever key it was.
 *
 * THE FAILURE IS THE DIV-BUTTON, AND IT IS A REAL WIDGET RATHER THAN A CONSTRUCTED ONE: an
 * element that looks like a control, carries a role saying so, moves the item when clicked,
 * and answers no key. `A11Y-023`'s obligation is on what the WIDGET requires rather than on
 * what a platform offers — which is why its rationale refuses a tab-stop count — and this
 * widget requires a pointer.
 *
 * @param {Record<string, any>} probe
 * @param {Array<Record<string, any>>} sweep
 * @param {string} exercised
 * @returns {object}
 */
function verdictForPointerFreeOperation(probe, sweep, exercised) {
  const id = 'A11Y-023';
  if (probe.route === null) return cantTell(id, noArrangeableList(probe));

  const acted = chordsActedOn(sweep);
  const native = probe.control !== null && probe.control.native === true;

  if (native) {
    return pass(
      id,
      `the move operation is performed by a <${probe.control.localName}>, whose activation ` +
        'behaviour is the platform’s own, so a learner reaches and operates it with no ' +
        `pointer gesture. ${acted.length} of the ${sweep.length} candidate chords also did ` +
        `work. ${exercised}`,
    );
  }
  if (acted.length > 0) {
    // WHAT IS SAID ABOUT THE CONTROL DEPENDS ON WHETHER ONE WAS FOUND. When the control sweep
    // found no move control — because the widget renders none, or because the sweep ran out of
    // budget before reaching it — there is no element to describe, and describing one anyway
    // put "its move control is a <unknown element>, which the platform does not activate from
    // the keyboard" into a pass detail as a claim about something never observed.
    const aboutTheControl =
      probe.control === null
        ? 'No control the sweep activated performed a move, so the keyboard route is the only ' +
          'one this run observed.'
        : `Its move control is a <${probe.control.localName}>, which the platform does not ` +
          'activate from the keyboard on its own, so the keyboard handling is what carries ' +
          'this requirement here.';
    return pass(
      id,
      `the widget performs or refuses a move in response to ${acted.length} of the ` +
        `${sweep.length} candidate chords, which is a route to the operation that needs no ` +
        `pointer. ${aboutTheControl} ${exercised}`,
    );
  }
  // THE SWEEP MUST HAVE AIMED AT THE CONTROL BEFORE THIS MAY BE A FAILURE. A widget whose
  // move control carries its own key handling is only observable by dispatching AT that
  // control, so if the sweep could not locate it in a fresh mount, "no chord acted" is a
  // statement about the probe and not about the widget. Reporting `fail` from it would
  // accuse a conformant widget of requiring a pointer on evidence that was never gathered,
  // and the accusation would be unfalsifiable from the report — which is the failure mode
  // this whole assertion was built to avoid.
  if (probe.probedControls < probe.controlCount) {
    return cantTell(id, sweepWasTruncated(probe, exercised));
  }
  if (probe.control !== null && probe.sweepReachedControl === false) {
    return cantTell(
      id,
      `this widget's move control is a <${probe.control?.localName ?? 'unknown element'}>, ` +
        'which the platform does not activate from the keyboard on its own, so a keyboard ' +
        'route would have to come from the control handling a key itself. The sweep could ' +
        'not locate that control in a fresh mount, so no candidate chord was ever aimed at ' +
        'it and none of the ' +
        `${sweep.length} candidates acted where they were aimed. Whether a learner can reach ` +
        `this operation without a pointer was therefore not established. ${exercised}`,
    );
  }
  return fail(
    id,
    `the only route to this widget’s move operation is a pointer. Its move control is a ` +
      `<${probe.control?.localName ?? 'unknown element'}>, which the platform does not ` +
      'activate from the keyboard — an element is keyboard-operable by the platform only ' +
      'when its activation behaviour is the platform’s, which for a div carrying a ' +
      'button role it is not — and none of the ' +
      `${sweep.length} candidate chords produced a move or an announcement, dispatched at the ` +
      'item and at that control itself. Give the ' +
      'operation a natively activatable control, or handle a key for it. ' +
      `A11Y-023 is about what the widget requires, not about what a user agent offers. ${exercised}`,
  );
}

/**
 * A11Y-024: each move operation is exposed as an activatable control.
 *
 * THE DISCOVERY IS THE VERDICT. The control sweep activates every control the widget renders
 * and looks for a rearrangement; if one produced it, the operation is exposed as an
 * activatable control by definition. If none did and a chord did, the widget has a move
 * operation and no control for it, which is exactly what this requirement forbids — and a
 * learner who uses a pointer but cannot perform a dragging gesture has no route to it.
 *
 * @param {Record<string, any>} probe
 * @param {string} exercised
 * @returns {object}
 */
function verdictForActivatableControl(probe, exercised) {
  const id = 'A11Y-024';
  if (probe.route === null) return cantTell(id, noArrangeableList(probe));

  if (probe.route === 'control') {
    return pass(
      id,
      `activating control ${probe.control.index} of the ${probe.controlCount} this widget ` +
        `renders — a <${probe.control.localName}> — rearranged the list, so the move ` +
        'operation is reachable by activating a control and not only by a gesture or a key. ' +
        `${exercised}`,
    );
  }
  // A BUDGET THAT RAN OUT IS NOT A CONTROL THAT IS ABSENT. `probedControls` is capped at
  // `MAX_PROBED_CONTROLS`, so a widget whose first move control sits past that index in
  // document order reaches this line having had its move control never activated. The
  // measurement that would distinguish the two was not made, and a `fail` here would tell
  // an author their widget exposes no control for an operation whose control the probe
  // simply never got to.
  if (probe.probedControls < probe.controlCount) {
    return cantTell(id, sweepWasTruncated(probe, exercised));
  }
  return fail(
    id,
    'this widget has a move operation and no activatable control for it. A candidate chord ' +
      `rearranged the list, and all ${probe.probedControls} of the control(s) this widget ` +
      'renders were activated and none of them rearranged it ' +
      '— so the operation exists and the only way to reach it is the keyboard. A learner who ' +
      'uses a pointer and cannot drag has no route to it at all, and the keyboard route and ' +
      'a control route added later would be two implementations of one move, which is what ' +
      `this requirement exists to prevent. ${exercised}`,
  );
}

/**
 * A11Y-025: focus remains within the item that moved.
 *
 * WITHIN, NOT ON, AND THE WORD IS LOAD-BEARING. The requirement was relaxed from
 * "on" to "within" during its readback, because a conformant widget may return focus to a
 * control inside the item and the strict wording would have failed it for meeting the rule.
 * So the check walks up from whatever holds focus — through shadow roots — and asks which it
 * reaches first: an element carrying the moved item's text and not its neighbour's, or one
 * carrying both. The first is the item or something inside it. The second is the container,
 * which means focus was not within the item.
 *
 * @param {Record<string, any>} probe
 * @param {string} exercised
 * @returns {object}
 */
function verdictForFocusAfterMove(probe, exercised) {
  const id = 'A11Y-025';
  if (probe.route === null) return cantTell(id, noArrangeableList(probe));
  if (probe.focusWithinItem === null || probe.focusWithinItem === undefined) {
    return cantTell(
      id,
      'the list rearranged, but the item that moved could not be located in the rendering ' +
        'afterwards, so where focus landed relative to it could not be determined. ' +
        `${exercised}`,
    );
  }
  if (probe.focusWithinItem === true) {
    return pass(
      id,
      `after the move, focus was within the item that moved (${probe.movedItemSample}) rather ` +
        'than on a neighbour, on the container, or nowhere — so a second invocation of the ' +
        `same operation addresses the same item. ${exercised}`,
    );
  }
  return fail(
    id,
    `after the move, focus was NOT within the item that moved (${probe.movedItemSample}). It ` +
      'reached the container, a neighbouring item, or nothing at all. A learner who invokes ' +
      'the same operation twice then moves two different items, and the list scrambles under ' +
      'someone who cannot see it happening. Restore focus to the moved item BY ITS IDENTITY ' +
      'rather than by the position it moved to: the two are the same element only once the ' +
      `widget has re-rendered. ${exercised}`,
  );
}

/**
 * A11Y-026: a move past either extremity leaves the order unchanged.
 *
 * THE WALK IS THE MEASUREMENT. One item is moved in one direction until the widget stops
 * moving it. Stopping is the refusal this requirement asks for. An arrangement the walk has
 * already seen coming back is the wrap it forbids — the first item carried past the nearest
 * extremity landing at the far one, which `A11Y-027`'s rationale calls the most destructive
 * single edit this pattern offers.
 *
 * @param {Record<string, any>} probe
 * @param {Array<Record<string, any>>} walks
 * @param {string} exercised
 * @returns {object}
 */
function verdictForBoundaryRefusal(probe, walks, exercised) {
  const id = 'A11Y-026';
  if (probe.route === null) return cantTell(id, noArrangeableList(probe));
  if (walks.length === 0) {
    return cantTell(
      id,
      `the list rearranged, but no extremity walk could be run against it. ${exercised}`,
    );
  }

  const wrapped = walks.filter((walk) => walk.outcome === 'wrapped');
  if (wrapped.length > 0) {
    return fail(
      id,
      'moving one item repeatedly in one direction brought the arrangement back to one this ' +
        'walk had already seen, which means the item was carried past an extremity and ' +
        'reappeared at the other end. A11Y-026 requires the order to be left unchanged ' +
        'instead. Wrapping a selection moves the learner’s attention; wrapping a reorder ' +
        'moves their answer, from one end of the list to the other, with no undo, triggered ' +
        'by the learner who by construction could not see it happen. Refuse the move and ' +
        `announce the refusal. ${exercised}`,
    );
  }

  const refused = walks.filter((walk) => walk.outcome === 'refused');
  if (refused.length > 0) {
    return pass(
      id,
      `${refused.length} of ${walks.length} extremity walk(s) ended in a refusal: the ` +
        'operation was invoked at the end of the list and the arrangement did not change. No ' +
        `wrap was observed in any walk. ${exercised}`,
    );
  }
  return cantTell(
    id,
    `no walk reached an extremity within ${MAX_WALK_STEPS} moves and none wrapped, so ` +
      'whether this widget refuses at the boundary was not observed. ' +
      `Outcomes: ${walks.map((walk) => walk.outcome).join(', ')}. ${exercised}`,
  );
}

/**
 * A11Y-027: an announcement is enqueued for every move performed and every one refused.
 *
 * THE HOST IS THE OBSERVER, WHICH IS THE ONE THING THIS TIER HAS THAT A PAGE-SIDE TEST DOES
 * NOT. A11Y-004 puts the live region in the host's tree and A11Y-005 forbids a widget owning
 * one, so the announcement is something a widget HANDS OVER — and this suite is the host it
 * hands it to. Counting the calls the host received is a direct observation rather than an
 * inference from the DOM.
 *
 * THE REFUSAL COUNTS AS MUCH AS THE MOVE, AND THAT IS THE POINT OF THE REQUIREMENT. A11Y-026
 * chooses stopping over wrapping, and A11Y-027 is what stops the stopping being silent —
 * which is the objection A11Y-015's own rationale raises against doing nothing at the end of
 * a list. Silence at the boundary is this pattern's version of that failure.
 *
 * @param {Record<string, any>} probe
 * @param {Array<Record<string, any>>} walks
 * @param {string} exercised
 * @returns {object}
 */
function verdictForMoveAnnouncement(probe, walks, exercised) {
  const id = 'A11Y-027';
  if (probe.route === null) return cantTell(id, noArrangeableList(probe));
  if (probe.connected !== true) {
    return cantTell(
      id,
      'this widget never connected to the host, so it had no announcement service to enqueue ' +
        'through. Nothing about what it announces was observed on this run — which is not ' +
        `the same as having observed that it announces nothing. ${exercised}`,
    );
  }
  if (walks.length === 0) {
    return cantTell(id, `no extremity walk could be run against the list. ${exercised}`);
  }

  const silentMoves = walks.reduce((total, walk) => total + walk.movesWithoutAnnouncement, 0);
  const refusals = walks.filter((walk) => walk.outcome === 'refused');
  const silentRefusals = refusals.filter((walk) => walk.announcedOnRefusal === 0);
  const moves = walks.reduce((total, walk) => total + walk.moves, 0);

  if (silentMoves > 0 || silentRefusals.length > 0) {
    const declared = probe.declaredAnnounce
      ? 'This widget declares the announcement service, so the service was granted and the ' +
        'calls simply were not made.'
      : 'This widget does not declare the announcement service in its `capabilities` export, ' +
        'so the host refused it — which is CHANNEL-009 working, and it is also why nothing ' +
        'was announced. Declare `announce`.';
    return fail(
      id,
      `${silentMoves} move(s) and ${silentRefusals.length} refusal(s) were performed with no ` +
        'announcement enqueued. A11Y-027 requires one for every move a widget performs AND ' +
        'for every one it refuses. The announcement is the only channel through which a ' +
        'learner who cannot see the list learns that their answer changed, or did not. ' +
        `${declared} ${exercised}`,
    );
  }
  if (moves === 0 && refusals.length === 0) {
    return cantTell(
      id,
      `no move and no refusal was completed in any walk, so no announcement was owed. ${exercised}`,
    );
  }
  return pass(
    id,
    `every one of the ${moves} move(s) and ${refusals.length} refusal(s) this run performed ` +
      `enqueued at least one announcement. Samples: ${
        walks
          .flatMap((walk) => walk.samples)
          .slice(0, 3)
          .join(' | ') || 'none recorded'
      }. ${exercised}`,
  );
}

/**
 * A11Y-028: an announcement names the item it addressed and that item's position.
 *
 * GRADED IN TWO PARTS, AND THE SECOND IS THE ONE THAT NEEDED AN ARGUMENT. The item half is
 * direct: the suite knows which item moved, because it computed the rearrangement, so it can
 * ask whether the announced string contains that item's own rendered text. The position half
 * cannot be read at all — A11Y-010 puts the words in the host's hands, so there is no
 * sentence to parse in any language an assertion could know — and it is graded by
 * DISTINGUISHABILITY instead: the announcements for one item at successive positions must
 * differ from one another, and the refusal at one extremity must differ from the refusal at
 * the other. An announcement that is byte-identical at position two and at position four
 * conveys no position in any language, and one that is identical at both ends of the list is
 * telling a learner nothing about where they are.
 *
 * THAT ROUTE WAS ARGUED IN THE ORDERING WORK AND MEASURED HERE. It called this the clause with the
 * least-proven assertion route and said the correct escalation, if it proved ungradable, was
 * a checkpoint rather than a quiet register entry. It did not prove ungradable.
 *
 * WHAT DISTINGUISHABILITY ESTABLISHES IS NARROWER THAN THE REQUIREMENT, AND THE PASS DETAIL
 * SAYS SO. The test is sound in one direction only: an announcement that is byte-identical at
 * two positions conveys no position in any language, so a FAILURE here is a finding. A pass is
 * weaker. An announcement carrying a move counter, a timestamp, or the name of the displaced
 * neighbour differs at every position while conveying no position at all, and satisfies it.
 * The check is kept because it is the right falsifier for the failure it catches, and the
 * verdict is worded to claim only the measurement that was made — a report that asserted "the
 * position is being conveyed" would be claiming more than the evidence supports, and a
 * conformance claim is read by people who cannot re-run it.
 *
 * @param {Record<string, any>} probe
 * @param {Array<Record<string, any>>} walks
 * @param {string} exercised
 * @returns {object}
 */
function verdictForAnnouncementContent(probe, walks, exercised) {
  const id = 'A11Y-028';
  if (probe.route === null) return cantTell(id, noArrangeableList(probe));

  const announced = walks.reduce((total, walk) => total + walk.moveAnnouncementCount, 0);
  const refusals = walks.filter((walk) => walk.announcedOnRefusal !== null);
  if (announced === 0 && refusals.every((walk) => walk.announcedOnRefusal === 0)) {
    return cantTell(
      id,
      'this widget enqueued no announcement at all, so there is no announced content for this ' +
        'requirement to be about. A11Y-027 is where the silence is reported; this identifier ' +
        `grades what an announcement says, and nothing was said. ${exercised}`,
    );
  }

  // A ROW THAT RENDERS NOTHING ITS SIBLINGS DO NOT IS A ROW WITH NO NAME TO LOOK FOR, and
  // that is a limit of what can be decided from outside the widget rather than a defect. It
  // is checked before the failure, because a run in which no name could be isolated has no
  // evidence on which to fail anything.
  const nameless = walks.reduce((total, walk) => total + (walk.movesWithNoNameToLookFor ?? 0), 0);
  if (nameless > 0) {
    return cantTell(
      id,
      `${nameless} move(s) were performed on a row that renders no text its sibling rows do ` +
        'not also render, once the move controls’ own labels are set aside. There is ' +
        'therefore no name an announcement could carry that would distinguish this item from ' +
        'any other, and whether the announcement conveys which item was addressed is not ' +
        `decidable from outside the widget. ${exercised}`,
    );
  }

  const unnamed = walks.reduce((total, walk) => total + walk.movesNotNamingItem, 0);
  if (unnamed > 0) {
    const called = walks.find((walk) => walk.nameSample !== null && walk.nameSample !== undefined);
    return fail(
      id,
      `${unnamed} move announcement(s) carried none of the text the moved item renders — ` +
        `not "${called?.nameSample ?? probe.movedItemSample}", and not any other word the ` +
        'row renders that its siblings do not. An announcement that something moved, ' +
        'without saying what, tells a learner their answer changed and leaves them to find ' +
        'out how by reading the whole list again. The words are the host’s under A11Y-010; ' +
        'what is required is that they carry the item. Any string the row renders will do, ' +
        `and a single word of one is enough. ${exercised}`,
    );
  }

  const indistinct = walks.filter(
    (walk) =>
      walk.moveAnnouncementCount > 1 && walk.distinctMoveAnnouncements < walk.moveAnnouncementCount,
  );
  if (indistinct.length > 0) {
    return fail(
      id,
      'the same item at two different positions produced the same announcement, word for ' +
        'word. The position is therefore not being conveyed: whatever the sentence says, it ' +
        'says the same thing at position two as at position four, so a learner who cannot see ' +
        'the list has no way to tell where their item now is. ' +
        `Observed ${indistinct[0].moveAnnouncementCount} announcements with only ` +
        `${indistinct[0].distinctMoveAnnouncements} distinct value(s). ${exercised}`,
    );
  }
  if (probe.refusalsDiffer === false) {
    return fail(
      id,
      'the refusal at one extremity of the list and the refusal at the other produced the ' +
        'same announcement, word for word. A refusal owes the same two facts a move does — ' +
        '"that did not move, and you are still at position one of five" is a signal, where a ' +
        `bare refusal is a puzzle — and identical text at both ends carries no position. ${exercised}`,
    );
  }

  const testedDistinctness = walks.some((walk) => walk.moveAnnouncementCount > 1);
  if (!testedDistinctness && probe.refusalsDiffer !== true) {
    return cantTell(
      id,
      'every announcement this run observed named the moved item, but the run never reached ' +
        'two announcements it could compare — one item at two positions, or two refusals at ' +
        'opposite ends — so whether the position is conveyed was not observed. A list long ' +
        `enough for two successive moves is what this check needs. ${exercised}`,
    );
  }
  return pass(
    id,
    'every move announcement carried text the moved item renders and its sibling rows do ' +
      `not (${walks.find((walk) => walk.nameSample)?.nameSample ?? probe.movedItemSample}), ` +
      'so each names which item was addressed; and the announcements this widget produced ' +
      'for one item at successive positions differ from one another' +
      (probe.refusalsDiffer === true ? ', as do its refusals at the two extremities' : '') +
      '. WHAT THAT SECOND HALF ESTABLISHES IS NARROWER THAN THE REQUIREMENT. The words are ' +
      'the host’s under A11Y-010, so no assertion can read this sentence in a language it ' +
      'does not know; what was measured is that the sentence CHANGES when the position ' +
      'changes, which an announcement conveying no position at all cannot do. Whether what ' +
      'differs between them is the position — rather than a move counter, a timestamp, or ' +
      'the name of the displaced neighbour — is not decidable from outside the widget, and ' +
      `this pass does not claim it. ${exercised}`,
  );
}

/**
 * A11Y-029: the events acted on are exactly the events whose default is prevented.
 *
 * THE ONE CLAUSE HERE WHOSE ASSERTION ROUTE WAS PROVEN BEFORE IT WAS SPECIFIED.
 * `tests/ordering-a11y.spec.js` swept these same eighteen candidates on chromium, firefox and
 * webkit with no assertion naming a key, and the sixteen the reference widget does not claim
 * were the anti-vacuity control in the same run. This is that property at the protocol tier.
 *
 * BOTH DIRECTIONS FAIL AND THEY FAIL DIFFERENTLY, which is why the requirement is an equality
 * rather than an implication. A widget that acts without preventing leaves the platform's own
 * behaviour running underneath its own — and that is not hypothetical for this pattern:
 * measured on all three engines, a plausible keyboard route for a move is already bound to
 * scrolling by about one viewport, so the learner's item moves and the page leaps together. A
 * widget that prevents without acting takes keys away from the learner's assistive
 * technology, which uses them for reading and for navigating the surrounding content.
 *
 * THE EMPTY CASE IS A PASS AND NOT A DODGE. A widget that claims no chord at all — the
 * conformant alternative constructed during the ordering work is one — satisfies the equality vacuously,
 * and it must: the clause must not force a widget to claim a chord it does not want. The
 * detail says so, and says how many candidates were swept, so nobody reads the pass as
 * evidence of keyboard support it never claimed.
 *
 * @param {Record<string, any>} probe
 * @param {Array<Record<string, any>>} sweep
 * @param {string} exercised
 * @returns {object}
 */
function verdictForCancellationSetEquality(probe, sweep, exercised) {
  const id = 'A11Y-029';
  if (probe.route === null) return cantTell(id, noArrangeableList(probe));
  if (sweep.length === 0) {
    return cantTell(
      id,
      'no candidate chord could be dispatched at this widget, so neither set exists and the ' +
        `equality was not observed. ${exercised}`,
    );
  }

  const acted = chordsActedOn(sweep);
  const prevented = chordsPrevented(sweep);
  const actedOnly = acted.filter((chord) => !prevented.includes(chord));
  const preventedOnly = prevented.filter((chord) => !acted.includes(chord));

  if (actedOnly.length === 0 && preventedOnly.length === 0) {
    return pass(
      id,
      acted.length === 0
        ? `this widget acted on none of the ${sweep.length} candidate chords and cancelled ` +
            'none of them. The equality holds vacuously, which is correct and is not a gap: a ' +
            'widget whose move operation is reached by an activatable control rather than by a ' +
            'chord claims no keyboard events here, and this requirement must not force it to. ' +
            `${exercised}`
        : `the ${acted.length} chord(s) this widget acted on are exactly the ` +
            `${prevented.length} whose default action it cancelled, out of ${sweep.length} ` +
            'candidates swept. The ' +
            `${sweep.length - acted.length} it does not claim were dispatched in the same run ` +
            'and were left alone, which is what makes this a measurement rather than a ' +
            `restatement. Claimed: ${acted.join(', ')}. ${exercised}`,
    );
  }

  const problems = [];
  if (actedOnly.length > 0) {
    problems.push(
      `it acts on ${actedOnly.join(', ')} without cancelling the default action. The ` +
        'platform’s own behaviour for those keys runs underneath the widget’s: ' +
        'measured on all three supported engines, a plausible keyboard route for a move is ' +
        'already bound to scrolling by roughly one viewport, so the item moves and the page ' +
        'leaps at the same moment. Acting includes REFUSING — a move declined at an ' +
        'extremity and announced has been acted on and owes the same cancellation',
    );
  }
  if (preventedOnly.length > 0) {
    problems.push(
      `it cancels the default action of ${preventedOnly.join(', ')} without acting on them. ` +
        'Those keys belong to the learner and to their assistive technology, which uses them ' +
        'for reading and for navigating the surrounding content; taking one away without ' +
        'doing anything with it is a key the learner has simply lost',
    );
  }
  return fail(
    id,
    `the set of keyboard events this widget acts on is not the set whose default action it ` +
      `prevents. Over ${sweep.length} candidate chords: ${problems.join('. Separately, ')}. ` +
      `${exercised}`,
  );
}
