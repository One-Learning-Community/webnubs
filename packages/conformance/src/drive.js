// The blind state walker: how the accessibility tier reaches a state a fresh mount
// never produces, without asking the widget anything.
//
// ── WHY THIS MODULE EXISTS AT ALL ──
//
// A tier that analysed only the initial render would leave the flashcard's back face
// ungraded by the suite built to prove it, and would leave the MCQ's submitted state
// ungraded too. Those are the states most likely to carry a defect (D-09): the
// initial render of a widget is the state its author looked at most and the one every
// screenshot shows. So the tier analyses at initial render, walks the page's
// focusables in document order activating each once, and re-analyses after each.
//
// ── AND WHY IT ASKS THE WIDGET NOTHING ──
//
// The obvious alternative is a widget-declared state list: an export, a static
// property, a manifest key naming the states worth inspecting. It is refused, and not
// on taste. It would let the artifact under test choose what is inspected, which is
// the defeat-device shape `spec/protocol/00-conformance.md` §7.1's tier-3 exclusion
// names by name. It would also be a new normative surface every vanilla implementer
// must implement, on a protocol whose core claim is that a third party's Lit widget
// with no knowledge of this toolchain passes the suite. The driver therefore consults
// nothing the widget declares: it reads the document's focusables, which is a fact
// about the rendered page rather than a claim the graded party makes about itself.
//
// ── THE PAGE IS NEVER RESTORED BETWEEN ACTIVATIONS, AND THAT IS THE FEATURE ──
//
// RESEARCH Open Question 4 asked whether the driver should reset between steps. It
// must not. A resetting driver only ever sees the initial render plus one step, which
// is a strictly weaker walk with more machinery. For a deck, activating Flip and then
// Next leaves it on the second card's FRONT - a state no fresh mount reaches, because
// reaching it requires two interactions in order. That is exactly the population of
// states this tier was built for. The cost is that a walk is path-dependent, which is
// why it is seeded: a path-dependent walk that cannot be replayed is a finding nobody
// can reproduce.
//
// ── NO ANALOG IN THIS TREE, SO IT IS BUILT FROM TWO MECHANISMS THAT ARE ──
//
// Nothing in `packages/conformance` drove a widget before this. Rather than invent a
// third discipline, this module takes the two that exist: the hostile host's seeded,
// per-engine reproducible derivation (`src/host/hostile-host.js`), and the single
// guarded crossing of the page boundary with its deadline
// (`src/assertions/support.js`). Every page-side call below goes through
// `evaluateGuarded`, which is what `tests/protocol.spec.js` checks structurally - an
// unguarded crossing rejects into Node, escapes `bin/cli.js`, and denies a verdict to
// every requirement in the run rather than to the one it belongs to.

import { evaluateGuarded } from './assertions/support.js';
import { deriveSeed, mulberry32 } from './host/hostile-host.js';

/**
 * How many states past the initial render one walk may reach.
 *
 * THE CAP EXISTS BECAUSE AN UNBOUNDED WALK IS A DENIAL OF SERVICE AGAINST THE SUITE
 * ITSELF. Each state costs one full axe analysis on each of three engines, so a
 * widget with fifty controls would turn one conformance run into a hundred and fifty
 * analyses - and an adversarial page can have five thousand. The tier's value is
 * REACHING post-initial states, not exhausting them: a defect that survives eight
 * interactions and appears only on the ninth is not the defect this tier was built to
 * find, and a suite people stop running finds none at all.
 *
 * EIGHT, AND THE NUMBER IS ARGUED RATHER THAN ROUND. It covers both reference widgets
 * whole with headroom - the MCQ renders four options and a submit, the flashcard a
 * flip and its deck controls - so neither of the two widgets this project must grade
 * is ever capped, and a capped run is therefore a signal about the widget's size
 * rather than about this constant being too small.
 *
 * There is deliberately no flag to raise it. A conformance tier with a knob is a
 * conformance tier somebody has already negotiated with, and this module's whole
 * premise is that the suite has nothing to configure about the tier.
 */
export const MAX_DRIVEN_STATES = 8;

/**
 * The purpose label this module hands the run seed's derivation as its third axis.
 *
 * LOWERCASE, AND NOT A REQUIREMENT IDENTIFIER, DELIBERATELY. `deriveSeed`'s third
 * argument is documented as a requirement identifier because the hostile host is its
 * only other consumer and that is what it passes. The axis is really "which
 * independent consumer is drawing", and two consumers that shared one label would
 * share one generator - so this label is spelled in a register no requirement
 * identifier in this specification can occupy (they are all upper case with a numeric
 * suffix), which makes a collision impossible rather than unlikely.
 */
export const DRIVE_STREAM_PURPOSE = 'a11y-tier-state-walk';

/**
 * How long the page is given to settle after an activation before it is analysed.
 *
 * Two animation frames, or this many milliseconds, whichever arrives first. Lit
 * updates on a microtask and paints on the next frame, so analysing synchronously
 * after a click would analyse the state BEFORE the interaction took effect - a walk
 * that reached nothing while reporting that it had. The millisecond ceiling is there
 * because a page whose frames have stopped (a widget that parked the main thread, a
 * headless engine that throttled) must not park the walk with them; the analysis then
 * runs against whatever the page currently is, which is the honest answer.
 */
const SETTLE_CEILING_MS = 200;

/**
 * Choose which focusables a walk visits, and in what order.
 *
 * SEPARATED FROM THE WALK ON `deriveObservation`'s REASONING. This half is arithmetic
 * over a count and a generator: no page, no browser, no widget. Folded into the walk,
 * the only way to reach it would be through a real activation sequence, and the
 * expected values would then be facts about a fixture's markup rather than about this
 * function.
 *
 * DOCUMENT ORDER IS PRESERVED WHATEVER THE SEED DOES. The seed decides WHICH
 * focusables a capped walk visits; it never decides the order they are visited in.
 * Walking out of document order would make two runs on one seed produce two different
 * end states for the same set - and the end state is the thing being analysed.
 *
 * WHY A CAPPED WALK SELECTS RATHER THAN TRUNCATING, WHICH IS THE ONLY INTERESTING
 * DECISION HERE. Taking the first eight is simpler, perfectly deterministic, and
 * makes the seed a decoration: a widget's ninth control could then never be walked
 * into on any run, on any engine, forever. A seeded selection means the ninth control
 * is reached by some seeds and not others, so the suite's coverage of a wide widget
 * accumulates across runs while any single run stays replayable from one printed
 * number. `test/drive.test.js` holds both halves - reproduction under one seed, and
 * an anti-vacuity control proving the selection is not constant across seeds.
 *
 * @param {number} count How many focusables the page reported.
 * @param {number} cap The bound. Callers pass `MAX_DRIVEN_STATES`.
 * @param {() => number} draw A generator in the half-open interval [0, 1).
 * @returns {number[]} Indexes into the collected list, ascending.
 */
export function selectWalkTargets(count, cap, draw) {
  const all = Array.from({ length: count }, (_unused, at) => at);
  if (count <= cap) return all;

  // A partial Fisher-Yates, drawn from the seeded generator. Partial rather than
  // whole because only the first `cap` positions are read, and a full shuffle would
  // consume `count` draws for a result that depends on `cap` of them - so two pages
  // of different widths would advance the stream by different amounts and neither
  // would be comparable with the other.
  for (let at = 0; at < cap; at += 1) {
    const pick = at + Math.floor(draw() * (count - at));
    const held = all[at];
    all[at] = all[pick];
    all[pick] = held;
  }

  // Sorted back into document order. See the paragraph above: the seed picks the set,
  // never the sequence.
  return all.slice(0, cap).sort((a, b) => a - b);
}

/**
 * A sentence naming what was activated, for a reader who has only the report.
 *
 * THE SELECTOR IS RENDERED AS A JSON ARRAY AND NOT AS A JOINED STRING, and the choice
 * is the same one pinned with an identity assertion. Each segment names a
 * selector inside ONE root; the boundary between two segments is a shadow boundary,
 * and every widget in this project renders into a shadow root. A joined string looks
 * like a selector, pastes into a console like a selector, and matches nothing. An
 * array is unmistakably not one.
 *
 * @param {{accessibleName: string, selector: string[]}} target
 * @returns {string}
 */
export function describeState({ accessibleName, selector }) {
  const named = accessibleName === '' ? 'an unnamed control' : `"${accessibleName}"`;
  return `after activating ${named} at ${JSON.stringify(selector)}`;
}

/**
 * The page-side half, as one function selected by operation name.
 *
 * SELECTED BY NAME RATHER THAN PASSED AS A FUNCTION, on `element-contract.js`'s
 * reasoning: a function crossing into `page.evaluate` arrives without its closure, and
 * the resulting reference errors are reported from inside the browser with no useful
 * position. A closed set of named operations is duller and always says what went
 * wrong.
 *
 * TOTAL BY CONSTRUCTION. Every path is inside one catch, and the catch returns
 * `driveError` rather than throwing - a throw crossing the page boundary is the one
 * failure mode this package has closed five times, and it ends the process with no
 * verdict for any requirement rather than with a verdict for this one.
 *
 * @param {{operation: string, target?: {selector: string[]}, settleMs: number}} argument
 * @returns {Promise<Record<string, unknown>>}
 */
const pageSide = async ({ operation, target, settleMs }) => {
  // Redeclared inside the page rather than shared with the rest of this module: a
  // function crossing the page boundary arrives without its closure.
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
    // WHAT COUNTS AS FOCUSABLE. The platform's own set, spelled out, with the two
    // exclusions a rendered page requires: a disabled control cannot be activated,
    // and a negative tabindex removes an element from sequential navigation, which is
    // the order this walk is defined over. It is deliberately NOT the widest possible
    // set - an element the learner cannot tab to is not a state the learner can reach.
    const FOCUSABLE =
      'a[href], area[href], button, input, select, textarea, summary, iframe, ' +
      '[tabindex], [contenteditable=""], [contenteditable="true"]';

    // INVOKED FROM THE PROTOTYPE WITH AN EXPLICIT RECEIVER, NOT LOOKED UP ON THE
    // ELEMENT. `element.matches(...)` and `element.click()` resolve through the
    // widget's own prototype chain first, so a class declaring either name is what
    // runs - and declaring one is not even adversarial (`element-contract.js` records
    // a list widget whose ordinary `remove(id)` shadowed `Element.prototype.remove`
    // and made a verdict's precondition false). The driver derives no verdict, so
    // this is about the walk reaching what it says it reached rather than about
    // soundness of a grade; it is cheap and it is taken.
    const matches = (element, selector) => Element.prototype.matches.call(element, selector);
    const activate = (element) => HTMLElement.prototype.click.call(element);

    /**
     * A selector for one element WITHIN ITS OWN ROOT. Never across a boundary.
     */
    const segmentFor = (element) => {
      const tag = element.localName;
      const id = element.getAttribute('id');
      if (typeof id === 'string' && id !== '' && /^[A-Za-z][\w-]*$/.test(id)) return `${tag}#${id}`;
      const parent = element.parentNode;
      const kin =
        parent === null ? [element] : [...parent.children].filter((s) => s.localName === tag);
      if (kin.length < 2) return tag;
      return `${tag}:nth-of-type(${kin.indexOf(element) + 1})`;
    };

    /**
     * An approximation of an accessible name, FOR TRACEABILITY AND NOTHING ELSE.
     *
     * Stated as an approximation rather than left to be assumed: this is not the
     * accessible-name computation, it does not resolve `aria-labelledby` across a
     * shadow boundary, and no verdict anywhere derives from it. Its whole job is to
     * let a reader of a finding know which control produced the state it appeared in.
     * The engine's own findings carry the engine's own naming.
     */
    const nameFor = (element) => {
      const label = element.getAttribute('aria-label');
      if (typeof label === 'string' && label.trim() !== '') return label.trim().slice(0, 120);
      const text = String(element.textContent ?? '')
        .replace(/\s+/g, ' ')
        .trim();
      if (text !== '') return text.slice(0, 120);
      const title = element.getAttribute('title');
      if (typeof title === 'string' && title.trim() !== '') return title.trim().slice(0, 120);
      const value = element.getAttribute('value');
      if (typeof value === 'string' && value.trim() !== '') return value.trim().slice(0, 120);
      return '';
    };

    const focusable = (element) => {
      if (!matches(element, FOCUSABLE)) return false;
      if (element.hasAttribute('disabled')) return false;
      if (element.getAttribute('tabindex') === '-1') return false;
      // Rendered, as the engine sees it. An element with no box is not a state a
      // learner can reach, and clicking it would produce a state the page never
      // offered.
      return element.getClientRects().length > 0;
    };

    /**
     * Every focusable in the page, in document order, piercing open shadow roots.
     *
     * SHADOW CONTENT BEFORE LIGHT CHILDREN, which is an approximation of the
     * flattened tree rather than the flattened tree itself - a slotted node appears
     * where its slot is, and this walk reports it after the shadow content instead.
     * The approximation is STABLE, and stability is what reproducibility needs; the
     * exact interleaving would change what a seed selects without changing what the
     * walk can reach.
     *
     * Closed roots are invisible here for the same reason axe-core cannot traverse
     * them at all, which is why `MODULE-020` makes an open root normative.
     */
    const collect = () => {
      const found = [];
      const walkRoot = (root, hostPath) => {
        const walkNode = (node, inRoot) => {
          for (const element of node.children) {
            const here = inRoot === '' ? segmentFor(element) : `${inRoot} > ${segmentFor(element)}`;
            const path = hostPath.concat(here);
            if (focusable(element)) {
              found.push({ selector: path, accessibleName: nameFor(element) });
            }
            if (element.shadowRoot) walkRoot(element.shadowRoot, path);
            walkNode(element, here);
          }
        };
        walkNode(root, '');
      };
      walkRoot(document.body, []);
      return found;
    };

    if (operation === 'collect') {
      return { focusables: collect() };
    }

    if (operation === 'activate') {
      const wanted = target.selector;
      // RE-COLLECTED RATHER THAN HELD AS A HANDLE, AND THE PATH IS THE IDENTITY. A
      // handle taken during collection would be stale the moment an earlier
      // activation re-rendered the subtree, which for a Lit widget is every
      // activation. Matching by path also means a control whose LABEL changed - the
      // flashcard's flip button says one thing on the front and another on the back -
      // is still found, and the name recorded below is the name it carries NOW rather
      // than the one it carried at collection.
      const current = collect();
      const found = current.find(
        (entry) =>
          entry.selector.length === wanted.length &&
          entry.selector.every((segment, at) => segment === wanted[at]),
      );

      if (found === undefined) {
        // NOT AN ERROR. A widget that removes a control in response to an
        // interaction is doing something legitimate, and reporting it as a suite
        // fault would accuse an honest widget.
        return {
          unreachable:
            'no focusable element remains at that path. It was present when the walk ' +
            'collected the page and gone by the time the walk reached it, which an ' +
            'earlier activation in this same walk is the likeliest cause of.',
        };
      }

      // Located a second time by path, because `collect` returns descriptions rather
      // than elements - the value crossing the page boundary has to be serializable.
      let element = null;
      const locate = (root, hostPath) => {
        const walkNode = (node, inRoot) => {
          for (const child of node.children) {
            if (element !== null) return;
            const here = inRoot === '' ? segmentFor(child) : `${inRoot} > ${segmentFor(child)}`;
            const path = hostPath.concat(here);
            const same =
              path.length === wanted.length && path.every((segment, at) => segment === wanted[at]);
            if (same && focusable(child)) {
              element = child;
              return;
            }
            if (child.shadowRoot) locate(child.shadowRoot, path);
            walkNode(child, here);
          }
        };
        walkNode(root, '');
      };
      locate(document.body, []);

      if (element === null) {
        return {
          unreachable:
            'a focusable element was reported at that path and could not then be reached ' +
            'to activate. Nothing was activated and the page was left as it was.',
        };
      }

      // ── NOTHING THIS WALK ACTIVATES MAY TAKE THE DOCUMENT WITH IT ──
      //
      // `FOCUSABLE` begins `a[href]`, and a link is an ordinary thing for a widget to
      // render: the reference Flashcard's own Markdown field type produces one. Left
      // alone, clicking it navigates the harness page, and every analysis the caller
      // makes after that is an analysis of somebody else's document folded into this
      // widget's verdict — published, in the machine-readable artifact, under the
      // harness page's address. A same-document fragment link is the quieter half of
      // the same defect: the execution context survives, the walk carries on, and the
      // subject of the run has changed underneath it.
      //
      // THE DEFAULT ACTION IS SUPPRESSED RATHER THAN THE CONTROL REFUSED, and the
      // difference is coverage. A capture-phase listener that calls `preventDefault`
      // cancels the navigation while every listener the widget registered still runs,
      // so a widget that uses an anchor as a control — with its own handler, which is
      // common — is still driven and the state it produces is still analysed. Refusing
      // to click any anchor would silently exclude that population from the tier.
      //
      // THIS KNOWS NOTHING ABOUT ANY WIDGET. It is a fact about a document: activating
      // a control must not replace the document the walk is defined over.
      //
      // AND IT IS NOT TOTAL, WHICH IS WHY THE CALLER STILL CHECKS. `submit` does not
      // cross a shadow boundary, and a handler that assigns to `location` never
      // dispatches a cancellable event at all. Those escape this listener; `driveStates`
      // compares the page's address after every activation and ends the walk when it
      // moved, so what escapes prevention is caught by detection rather than folded.
      let suppressedDefault = null;
      const suppress = (event) => {
        if (event.type === 'submit') {
          suppressedDefault =
            'activating it submitted a form, whose default action would have replaced ' +
            'the harness document. The submission was cancelled and the page was left ' +
            'as the widget rendered it.';
          event.preventDefault();
          return;
        }
        const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
        for (const node of path) {
          const linkish = node instanceof HTMLAnchorElement || node instanceof HTMLAreaElement;
          if (!linkish) continue;
          if (!Element.prototype.hasAttribute.call(node, 'href')) continue;
          suppressedDefault =
            'activating it followed a link, whose default action would have replaced the ' +
            'harness document with another one — and every later analysis in this walk ' +
            'would then have been of a page that is not the widget. The navigation was ' +
            "cancelled; the widget's own handlers still ran and the state they produced " +
            'was analysed.';
          event.preventDefault();
          return;
        }
      };

      window.addEventListener('click', suppress, true);
      window.addEventListener('submit', suppress, true);
      try {
        activate(element);
      } finally {
        window.removeEventListener('click', suppress, true);
        window.removeEventListener('submit', suppress, true);
      }

      // SETTLE, BOUNDED. Two frames covers a Lit update and its paint; the ceiling
      // covers a page whose frames have stopped. Whichever arrives first wins, and
      // neither can park the walk.
      await new Promise((settle) => {
        const timer = setTimeout(settle, settleMs);
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            clearTimeout(timer);
            settle();
          }),
        );
      });

      return suppressedDefault === null
        ? { activated: true, accessibleName: found.accessibleName }
        : { activated: true, accessibleName: found.accessibleName, suppressedDefault };
    }

    return { driveError: `unknown drive operation "${operation}"` };
  } catch (error) {
    return { driveError: describe(error) };
  }
};

/**
 * Walk the page's focusables, activating each once and naming the state it produced.
 *
 * NEVER REJECTS. Every crossing goes through `evaluateGuarded`, and every failure is
 * returned as a field. A driver that rejected would end the run rather than the walk.
 *
 * THE CALLER RE-ANALYSES; THIS FUNCTION DOES NOT. `afterState` is awaited after each
 * successful activation, which is what lets the tier assertion take one axe analysis
 * per state. Keeping the analysis on the caller's side is what keeps this module free
 * of any accessibility concept at all - it drives a page, and a second consumer that
 * wanted to measure something else could use it unchanged.
 *
 * IT IS NOT CALLED AFTER AN UNREACHABLE STATE, and that is a decision rather than an
 * omission: nothing was activated, so the page is the page the previous analysis
 * already looked at, and re-analysing it would put a duplicate observation into the
 * fold while costing an engine round trip.
 *
 * @param {import('@playwright/test').Page} page A page with a widget already mounted.
 * @param {object} [options]
 * @param {string} [options.seed] The run seed a report prints and accepts back.
 * @param {string} [options.engine] The browser engine name. The second axis of the
 *   derivation, so three engines draw three streams rather than sharing one.
 * @param {(state: object) => unknown} [options.afterState] Awaited after each
 *   activation, with the state that activation produced.
 * THE WALK IS DEFINED OVER ONE DOCUMENT, AND IT ENDS WHEN THAT DOCUMENT IS REPLACED.
 * The page side cancels the default action of a link or a form submission, which is
 * where a navigation ordinarily comes from — but a `submit` inside a shadow root does
 * not reach a listener on the window, and a handler that assigns to `location` never
 * dispatches a cancellable event. So the address is read before the walk and again
 * after every activation, and a walk that moved stops there and says so in
 * `navigatedAway`. Continuing would mean the caller analysing a page that is not the
 * widget and folding it into the widget's verdict, and it would also mean this walk
 * going on to click controls on a stranger's website.
 *
 * @returns {Promise<{seed: string, engine: string, cap: number, capped: boolean,
 *   focusableCount: number, states: object[], harnessError?: string,
 *   navigatedAway?: string}>}
 */
export async function driveStates(page, { seed = '0', engine = 'unknown', afterState } = {}) {
  const walk = {
    seed: String(seed),
    engine,
    cap: MAX_DRIVEN_STATES,
    capped: false,
    focusableCount: 0,
    /** @type {object[]} */
    states: [],
  };

  // READ BEFORE ANYTHING IS ACTIVATED, so the comparison below is against the document
  // the caller mounted the widget into rather than against the previous state's address.
  // Guarded because a closed page throws from a synchronous accessor, and this function
  // does not reject.
  const addressOf = () => {
    try {
      return page.url();
    } catch {
      return null;
    }
  };
  const documentUrl = addressOf();

  const collected = await evaluateGuarded(page, pageSide, {
    operation: 'collect',
    settleMs: SETTLE_CEILING_MS,
  });
  if (collected.harnessError) return { ...walk, harnessError: collected.harnessError };
  if (collected.value.driveError) return { ...walk, harnessError: collected.value.driveError };

  const focusables = collected.value.focusables;
  walk.focusableCount = focusables.length;
  walk.capped = focusables.length > MAX_DRIVEN_STATES;

  const draw = mulberry32(deriveSeed(walk.seed, engine, DRIVE_STREAM_PURPOSE));
  const chosen = selectWalkTargets(focusables.length, MAX_DRIVEN_STATES, draw);

  for (const at of chosen) {
    const target = focusables[at];
    const activated = await evaluateGuarded(page, pageSide, {
      operation: 'activate',
      target: { selector: target.selector },
      settleMs: SETTLE_CEILING_MS,
    });

    // A fault at the boundary ends the WALK rather than the run, and the states
    // already reached are kept - they were reached, and an analysis of each already
    // happened. Discarding them because a later step failed would throw away
    // observations that were made.
    if (activated.harnessError) return { ...walk, harnessError: activated.harnessError };
    if (activated.value.driveError) return { ...walk, harnessError: activated.value.driveError };

    const answer = activated.value;
    const accessibleName = answer.accessibleName ?? target.accessibleName;
    const state = {
      ordinal: walk.states.length + 1,
      accessibleName,
      selector: target.selector,
      description: describeState({ accessibleName, selector: target.selector }),
      activated: answer.activated === true,
      ...answer,
    };
    walk.states.push(state);

    // THE ADDRESS IS CHECKED BEFORE THE CALLER IS TOLD ANYTHING, and the order is the
    // point: `afterState` is where the caller analyses, so calling it after a navigation
    // is exactly how an analysis of the wrong document gets folded into the widget's
    // verdict and stamped into its artifact. A walk that moved reports the state it
    // reached and ends without offering it.
    const current = addressOf();
    if (documentUrl !== null && current !== null && current !== documentUrl) {
      walk.navigatedAway =
        `activating ${state.description} left the harness document for ${current}. ` +
        'The walk ended there and that state was not offered for analysis: every ' +
        'observation after a navigation is an observation of a page that is not the ' +
        'widget.';
      return walk;
    }

    if (state.activated && typeof afterState === 'function') await afterState(state);
  }

  return walk;
}
