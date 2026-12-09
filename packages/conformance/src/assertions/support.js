// Shared machinery for the assertion files. Not a specification section — the
// convention in this directory is one file per section, and this is the exception
// that says so in its name.
//
// Six things live here, and each exists because getting it wrong in one assertion
// and right in the others is how a suite acquires a result nobody can reproduce:
// the result vocabulary, the page choreography, the anti-vacuity check, the total
// serializer, the single guarded crossing of the page boundary, and the deadline
// that bounds every crossing and every teardown.
//
// EVERY CROSSING OF THE PAGE BOUNDARY IN THIS PACKAGE IS A GUARDED ONE, AND THERE
// ARE THREE GUARDED SITES RATHER THAN ONE: `evaluateGuarded` for page-side
// evaluation, `acquireHarnessPage` for page creation and navigation, and
// `ensureDefineRecorder` for binding exposure. A rejection at that boundary does not
// fail an assertion: it rejects into Node, escapes `bin/cli.js`, and ends the process
// with no verdict for any requirement at all. Three rounds of this phase closed that
// failure one anticipated case at a time and it reappeared each time, because a
// property assembled from anticipated cases is not the property.
//
// THIS COMMENT USED TO SAY "EXACTLY ONE PLACE", AND THAT WAS THE DEFECT. It was true of `.evaluate(` and false of the package: `newPage`,
// `goto` and `exposeBinding` cross the same boundary, and the structural test that
// was supposed to keep the claim honest scanned only for page-side evaluation — so it
// certified a narrow property while this paragraph asserted a wide one. The 2026-08-14
// reproduction injected one navigation failure at the third assertion of a run over a
// conformant widget and got exit 4 with ALL FOURTEEN requirements marked unevaluated
// and two of the three engines never launched, including the five identifiers two
// completed assertions had already decided.
//
// The test in tests/protocol.spec.js now states the property the way this paragraph
// does: no file under packages/conformance/src crosses outside this one, and every
// crossing inside this one sits within one of the three guarded sites. A line-numbered
// inventory of guarded sites used to stand in for that test; it was accurate when
// written and wrong one edit later, which is worse than nothing because the next
// reader trusted it.

import {
  DEFINE_BINDING_NAME,
  HOSTILE_HOST_MODULE,
  MINIMAL_HOST_MODULE,
  PORT_HOST_MODULE,
  REGISTER_MODULE,
} from '../server.js';

/**
 * The three outcomes, and the reason there are three.
 *
 * `cantTell` is EARL's vocabulary — the W3C result language the accessibility tier
 * will report in — and it is here from the first assertion even though most runs
 * never produce it. Retrofitting a third outcome into a two-outcome reporter is a
 * change to every consumer of the JSON: every switch, every count, every exit-code
 * rule. It costs nothing now and it is expensive later.
 *
 * It is also not decoration. An assertion that cannot observe the thing it is
 * about must say so rather than pass. A suite whose unobservable checks report
 * `pass` is a suite that gets greener as it gets less able to see, which is the
 * exact failure the controls guard against.
 */
export const OUTCOMES = Object.freeze(['pass', 'fail', 'cantTell']);

/** The harness page. Served by src/server.js; imports no widget of its own. */
export const HARNESS_PATH = '/harness.html';

/**
 * The suite's own host, served as real ES modules. Never the reference viewer.
 *
 * RE-EXPORTED RATHER THAN SPELLED HERE. src/server.js owns the `/host/` route and
 * now names three modules under it — the frame document's boot script imports the
 * agent as well as these two — so a literal kept here would have been the second of
 * three copies of a path. A route rename would then 404 in one document and load in
 * another, which is not a type error anywhere. Every existing consumer imports these
 * from this file and is unaffected.
 */
export { HOSTILE_HOST_MODULE, MINIMAL_HOST_MODULE, PORT_HOST_MODULE, REGISTER_MODULE };

/**
 * Build a result.
 *
 * Exactly three fields, always all three, `detail` present as `undefined` when
 * there is nothing to say. A shape that varies by outcome is a shape every consumer
 * has to test before reading.
 *
 * @param {string} requirementId The identifier in spec/requirements.json. This is
 *   the join key between an assertion and the sentence it enforces, and it is the
 *   first thing a failure line prints — "failed MODULE-010" tells a developer which
 *   paragraph to open, where "expected 0 to equal 1" tells them nothing.
 * @param {'pass'|'fail'|'cantTell'} outcome
 * @param {string|object} [detail]
 * @returns {{requirementId: string, outcome: string, detail: string|object|undefined}}
 */
export function result(requirementId, outcome, detail) {
  if (!OUTCOMES.includes(outcome)) {
    throw new Error(`"${outcome}" is not one of the three outcomes: ${OUTCOMES.join(', ')}`);
  }
  return { requirementId, outcome, detail };
}

/** @type {(id: string, detail?: string|object) => object} */
export const pass = (id, detail) => result(id, 'pass', detail);
/** @type {(id: string, detail?: string|object) => object} */
export const fail = (id, detail) => result(id, 'fail', detail);
/** @type {(id: string, detail?: string|object) => object} */
export const cantTell = (id, detail) => result(id, 'cantTell', detail);

/**
 * How much of a thrown value's description is kept.
 *
 * A hostile value can be made arbitrarily large as easily as it can be made
 * unreadable, and a report nobody can read is denied as surely as a report nobody
 * received. The cap is generous enough that no genuine error message is truncated
 * in practice and small enough that a megabyte of adversarial text cannot bury the
 * summary.
 */
const MAX_DESCRIPTION = 400;

/** What is left to say when a value refuses to describe itself. */
const UNDESCRIBABLE =
  'a thrown value whose own description could not be read: reading its message threw, ' +
  'and so did coercing it to a string';

/**
 * Turn a thrown value into text. Never throws. Always returns a non-empty string.
 *
 * THE ONLY THING IN THIS PACKAGE THAT DESCRIBES A THROWN VALUE ON THE NODE SIDE.
 * Every catch block routes through it, which is the whole point: the defect this
 * closes is not that some catch block was missing, it is that the FORMATTER every
 * catch block called was itself unguarded, so a value whose inspection throws
 * turned every recovery path into a second crash.
 *
 * THE OUTER TRY IS NOT REDUNDANT WITH THE INNER ONE, AND DELETING IT AS A TIDY-UP
 * WOULD REOPEN THE EXACT DEFECT. Coercion is a property access in disguise:
 * `String(value)` performs a [[Get]] of `Symbol.toPrimitive`, then of `toString`,
 * then of `valueOf`. A serializer that guarded only `value.message` and left the
 * coercion outside its try still dies on a proxy whose `get` trap throws. The
 * phase-01 verification of 2026-08-14 reproduced that live through `bin/cli.js`
 * — the fixture is
 * packages/conformance/fixtures/hostile-throw-widget/index.js.
 *
 * Nothing here touches a property of the value outside a try, and nothing here
 * interpolates the value into a message except as the string one of the two
 * attempts produced.
 *
 * @param {unknown} error Any thrown value, including one that is hostile to being
 *   read.
 * @returns {string} A non-empty description, capped at {@link MAX_DESCRIPTION}.
 */
export function describeThrown(error) {
  let text = null;

  try {
    const message = error === null || error === undefined ? null : error.message;
    if (typeof message === 'string' && message.trim() !== '') text = message;
  } catch {
    // The value's own `message` accessor threw. That is a fact about the value and
    // not an error in this function, so there is nothing to report and nothing to
    // rethrow — the coercion attempt below is the next thing to try.
  }

  if (text === null) {
    try {
      const coerced = String(error);
      if (typeof coerced === 'string' && coerced.trim() !== '') text = coerced;
    } catch {
      // The value refuses to become a string. Both attempts are now spent.
    }
  }

  if (text === null) return UNDESCRIBABLE;
  const capped = text.length > MAX_DESCRIPTION ? `${text.slice(0, MAX_DESCRIPTION)}…` : text;
  // Belt and braces: a string that was non-empty before slicing stays non-empty
  // after it, but a caller of this function is entitled to a guarantee rather than
  // an argument.
  return capped === '' ? UNDESCRIBABLE : capped;
}

/**
 * How long a page-side evaluation is given before the harness stops waiting.
 *
 * Thirty seconds, and the number is argued rather than asserted. Every page-side
 * evaluation in this package is a module import, a property read, or a mount, and
 * all three complete in milliseconds for any widget that completes at all. So this
 * is not a performance budget and nothing is being rationed: it is the point past
 * which "slow" and "never" stop being distinguishable, and a suite that must always
 * produce a verdict has to choose one. Thirty seconds is far past every real
 * evaluation and far short of a person's patience with a command that has stopped
 * printing.
 *
 * `--timeout` moves it. Nothing in the suite depends on the default being this
 * number; what the suite depends on is a bound existing.
 */
export const DEFAULT_EVALUATION_TIMEOUT_MS = 30_000;

/**
 * The largest deadline this runtime can actually hold, in milliseconds.
 *
 * NOT A POLICY ABOUT HOW LONG A RUN MAY TAKE. Nothing is being rationed here and this
 * number is not argued the way the default above is — it is not chosen at all. It is
 * the 32-bit signed maximum, which is the width of the platform timer's delay
 * argument, and the reason it has to be enforced is what the platform does past it:
 * it does not fail. It silently substitutes a delay of ONE MILLISECOND and prints a
 * `TimeoutOverflowWarning` on a stream nothing in this package reads.
 *
 * A one-millisecond deadline expires every page-side evaluation in the run, which is
 * the single outcome `setEvaluationTimeout`'s refusal exists to prevent — reached
 * from the end that looks like caution rather than from the end that looks like a
 * mistake. `--timeout 3000000` is about thirty-four days and is the shape of a "just
 * don't time out" argument; before this constant existed it produced a run in which a
 * conformant widget was reported as having failed to evaluate.
 *
 * EXPORTED FOR THE SAME REASON `MAX_LEVELS_ABOVE_WIDGET` IS: two enforcement points,
 * one number. `bin/cli.js` refuses `--timeout` against it before a browser launches,
 * and the setter below refuses against it for an embedder who reaches this module
 * without passing through the command line at all. A literal spelled twice is a
 * literal that drifts, and this drift would be silent in a particularly bad way — a
 * command line whose ceiling sat above the setter's would accept a value the setter
 * then threw on, after argument parsing, reaching the top-level backstop and
 * reporting a usage mistake as an internal fault.
 */
export const MAX_EVALUATION_TIMEOUT_MS = 2_147_483_647;

/**
 * The deadline in force for this process.
 *
 * MODULE-LEVEL RATHER THAN THREADED THROUGH EVERY SIGNATURE, AND THE ALTERNATIVE
 * WAS REJECTED FOR A REASON. The deadline is a property of the run, not of a call:
 * `runProtocolSuite` is sequential within one process, so there is never a moment
 * when two different deadlines are meaningfully in force. A per-call option would
 * have to be plumbed through nine assertions to reach this function, and every
 * point of that plumbing is a place where one call site can quietly opt out of the
 * guarantee — which is exactly how a bound that exists in the source stops being a
 * bound that holds.
 *
 * @type {number}
 */
let evaluationDeadlineMs = DEFAULT_EVALUATION_TIMEOUT_MS;

/**
 * Set the deadline every page-side evaluation in this process is bounded by.
 *
 * Refuses an unusable value rather than coercing it. A zero or a `NaN` here would
 * expire every evaluation instantly and turn a whole run into `cantTell` with
 * nothing in the output saying why — a silent, total loss of grading that looks
 * exactly like a browser that stopped answering.
 *
 * THE CEILING BELONGS TO THE SAME RULE, AND IT IS ONE CONDITION RATHER THAN TWO
 * BECAUSE IT IS ONE FAILURE. A value above `MAX_EVALUATION_TIMEOUT_MS` produces the
 * identical outcome the paragraph above describes — every evaluation expiring, a run
 * that determines nothing, and no line anywhere saying why — by the route the
 * platform chose rather than the route the caller did. The only difference between
 * the two ends is how they look to the person typing them: a zero looks like an
 * obviously wrong number and thirty-four days looks like caution. That difference is
 * a reason to name the limit in the message, not a reason to treat the ends as
 * separate concerns.
 *
 * WHAT MAKES IT A DEFECT RATHER THAN A PREFERENCE: past the ceiling the runtime
 * applies a value other than the one it was given. A deadline that is small but
 * honoured is out of scope here — it is a bad idea faithfully carried out, and the
 * operator can see the number they typed.
 *
 * @param {number} milliseconds A finite number greater than zero and no greater than
 *   `MAX_EVALUATION_TIMEOUT_MS`.
 * @returns {void}
 */
export function setEvaluationTimeout(milliseconds) {
  if (
    typeof milliseconds !== 'number' ||
    !Number.isFinite(milliseconds) ||
    milliseconds <= 0 ||
    milliseconds > MAX_EVALUATION_TIMEOUT_MS
  ) {
    throw new Error(
      `A page-side evaluation deadline must be a finite number of milliseconds greater than ` +
        `zero and no greater than ${MAX_EVALUATION_TIMEOUT_MS}; got ${String(milliseconds)}.`,
    );
  }
  evaluationDeadlineMs = milliseconds;
}

/**
 * The deadline currently in force, in milliseconds.
 *
 * @returns {number}
 */
export function evaluationTimeoutMs() {
  return evaluationDeadlineMs;
}

/**
 * The sentence fragment every deadline-expiry message contains.
 *
 * ONE CONSTANT, THREE CONSUMERS: this file writes it, `bin/cli.js` branches on it,
 * and the controls assert it. It is a constant for the same reason
 * `DEFINE_BINDING_NAME` is one — the propagation path crosses a helper
 * (`describeExportsOnPage`) that forwards the string unchanged, so a literal that
 * drifted on one side would not be a type error anywhere. It would be a branch in
 * the command line that silently never fires again, which is indistinguishable
 * from a deadline that never expires.
 */
export const EVALUATION_DEADLINE_MARKER =
  'the page did not return from a harness evaluation within the deadline';

/**
 * The sentence fragment every acquisition-deadline message contains.
 *
 * ITS OWN CONSTANT, NOT THE EVALUATION MARKER, because the two mean different things to
 * the caller. An evaluation that never returned is a page that is stuck; a page that never
 * loaded is a BROWSER that has stopped loading pages (F-99), and only a new browser
 * recovers from it. `runProtocolSuiteInBrowser` branches on this string to decide whether a
 * run is repeated, so a literal that drifted would be a recovery that silently never fires.
 */
export const ACQUISITION_DEADLINE_MARKER =
  'the browser did not open and load the harness page within the deadline';

/**
 * A deadline as a reader says it: whole seconds when it is whole seconds.
 *
 * @param {number} deadlineMs
 * @returns {string}
 */
function describeElapsed(deadlineMs) {
  return deadlineMs % 1000 === 0 ? `${deadlineMs / 1000} seconds` : `${deadlineMs} milliseconds`;
}

/**
 * The deadline-expiry text, in the register `harnessError` consumers already use.
 *
 * @param {number} deadlineMs
 * @returns {string}
 */
function describeDeadlineExpiry(deadlineMs) {
  return (
    `${EVALUATION_DEADLINE_MARKER} of ${describeElapsed(deadlineMs)}, so the harness stopped waiting. Nothing ` +
    'about the widget was observed on this evaluation: this is a harness observability fault ' +
    'and not a statement about the widget. Raise the deadline with --timeout <seconds> if the ' +
    'evaluation is merely slow rather than stuck.'
  );
}

/**
 * Evaluate a body in the page and return a graded result rather than rejecting.
 *
 * THE ONE PLACE THIS PACKAGE EVALUATES IN THE PAGE. Every assertion reaches the
 * page's script context through this function, and the structural test in
 * tests/protocol.spec.js fails the build if any other file under
 * packages/conformance/src acquires a page-side evaluation call of its own. It is one
 * of three guarded crossings rather than the only crossing — see the file header, and
 * `acquireHarnessPage` below, which holds the same contract for page creation and
 * navigation.
 *
 * WHAT REACHING THE CATCH MEANS, AND WHY IT CAN ONLY EVER BE `cantTell`. Three
 * things put a rejection here and none of them is an observation about the widget:
 * a page-side catch block threw (the formatter it called was not total, or the
 * value it was handed is hostile), the execution context went away mid-call, or the
 * target closed. A widget that caused any of those did so by making the harness
 * unable to see, which the specification already distinguishes from a violation —
 * a fail the widget did not earn is as corrosive to a conformance claim as a pass
 * it did not earn. Callers map `harnessError` to `cantTell` and say in the detail
 * that this is a harness or browser fault.
 *
 * THERE IS A FOURTH THING, AND IT REACHES NO CATCH AT ALL: the page never came
 * back. `page.evaluate` has no default timeout, so an ordinary widget bug — a
 * module-scope loop, a `connectedCallback` that never returns — parks this await
 * forever. Nothing rejects, so no guard fires, so `main()` never settles, so the
 * top-level backstop in `bin/cli.js` never runs and no results file is written: one
 * stuck page denying every unrelated requirement's verdict, which is the outcome
 * §7.1's tier-1 row and CONFORM-006 rule out. The race below is the bound. Its
 * expiry produces a `harnessError` like every other unobservable case, so no
 * consumer needs a new branch and no widget is failed for it.
 *
 * @template T
 * @param {import('@playwright/test').Page} page
 * @param {Function} body The page-side function. It arrives without its closure.
 * @param {unknown} [arg] The single serializable argument Playwright passes through.
 * @returns {Promise<{value: T}|{harnessError: string}>} Exactly one of the two
 *   fields. A caller must branch on `harnessError` before reading `value`.
 */
export async function evaluateGuarded(page, body, arg) {
  // Read once, so a deadline changed mid-flight cannot make one call's timer and
  // one call's message disagree about which number elapsed.
  const deadlineMs = evaluationDeadlineMs;
  let timer = null;

  try {
    const evaluation = page.evaluate(body, arg);

    return await new Promise((settle) => {
      // EXPIRY RESOLVES, IT DOES NOT REJECT. The entire contract of this function is
      // that it does not reject — a deadline that threw would end the process by the
      // exact route the wrapper exists to close, which is the one way a fix for this
      // defect could reintroduce it while looking correct.
      timer = setTimeout(
        () => settle({ harnessError: describeDeadlineExpiry(deadlineMs) }),
        deadlineMs,
      );

      // Unref'd so a finished run is not held open by a pending timer: without it a
      // fast suite would sit out its own deadline before the process could exit.
      // Optional-called because a timer handle has `unref` in Node and does not in a
      // browser, and this file must stay loadable in both.
      timer?.unref?.();

      // THE REJECTION ARM IS LOAD-BEARING AND IS NOT A TIDY-UP. After the deadline
      // settles the race nothing is waiting on `evaluation` any more — but it is
      // still pending, and it rejects when the page or the browser closes underneath
      // it. An abandoned promise whose rejection has no handler is an unhandled
      // rejection, and an unhandled rejection ends the Node process: the deadline
      // would then kill the run it was added to save. This handler is attached
      // before the timer can fire and stays attached afterwards, and `settle` is a
      // no-op once the race is decided, so a late rejection is absorbed rather than
      // reported. The control that proves it lives in
      // test/evaluation-deadline.test.js and waits past the rejection, not merely
      // past the deadline.
      evaluation.then(
        (value) => settle({ value }),
        (error) => settle({ harnessError: describeThrown(error) }),
      );
    });
  } catch (error) {
    return { harnessError: describeThrown(error) };
  } finally {
    // Cleared on every settled path, including the fast one, so a run that finished
    // in milliseconds does not carry a live timer for the rest of the deadline.
    if (timer !== null) clearTimeout(timer);
  }
}

/**
 * How long a close is given before the harness stops waiting for it.
 *
 * Shorter than the evaluation deadline on purpose. A close is reached only when the
 * work is over, so waiting on it buys nothing a verdict depends on, and the page
 * this is most likely to be called on is one whose main thread is still spinning.
 */
const CLOSE_TIMEOUT_MS = 5_000;

/**
 * Close a page, a context, or a browser without letting it park the process.
 *
 * IT LOOKS LIKE DEFENSIVE NOISE AND IT IS NOT. The deadline above bounds the
 * evaluation, but it does not stop the page: when it fires, the widget's loop is
 * still running. A `finally` that awaits `page.close()` on a page whose main thread
 * is spinning is a SECOND unbounded wait on the exact fault the first bound just
 * recovered from — and a recovery path that can fail in the same way as the failure
 * it recovers from is not a recovery path. A guarantee that a run always produces a
 * verdict is not a guarantee if teardown can hang before the file is written.
 *
 * A page that will not close is a leaked target inside a browser this process is
 * about to close anyway, and a browser that will not close is a process the
 * operating system reaps when this one exits. Both cost nothing a report depends
 * on. A parked `finally` costs the whole run.
 *
 * @param {{close: () => Promise<unknown>}} closable
 * @param {string} label What is being closed, e.g. `'page'`. It names the thing in
 *   the returned note; a helper that swallowed a failure anonymously would leave a
 *   later debugging session with nothing to go on.
 * @returns {Promise<string|null>} `null` when the close completed, otherwise a short
 *   note. Never rejects. Every call site in this package ignores the value — the
 *   note exists so that a caller which wants it is not forced to reimplement this.
 */
export async function closeQuietly(closable, label) {
  let timer = null;

  try {
    const closing = closable.close();

    return await new Promise((settle) => {
      timer = setTimeout(
        () => settle(`the harness gave up waiting for the ${label} to close`),
        CLOSE_TIMEOUT_MS,
      );
      timer?.unref?.();

      // Both arms, for the same reason the evaluation race needs both: an abandoned
      // close rejects later, and an abandoned rejection with no handler ends the
      // process.
      Promise.resolve(closing).then(
        () => settle(null),
        (error) => settle(`the ${label} did not close: ${describeThrown(error)}`),
      );
    });
  } catch (error) {
    // `close()` threw synchronously rather than returning a rejected promise.
    return `the ${label} did not close: ${describeThrown(error)}`;
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

/**
 * How many streamed registrations one page's log will hold.
 *
 * A widget that calls the wrapped registry method in a loop is calling a Node-side
 * function in a loop, and an unbounded log is a memory-exhaustion channel handed to
 * the party being graded. A capped log is still enough to fail a widget that
 * registered anything at all, which is the only question any consumer asks of it, so
 * the cap costs nothing a verdict depends on.
 */
const MAX_STREAMED_DEFINES = 64;

/** How much of a page-supplied element name is kept. Names are short; this is slack. */
const MAX_DEFINE_NAME_LENGTH = 200;

/**
 * Registrations streamed out of each page, keyed by the page they came from.
 *
 * Weak, so a closed page's log is collectable and one long run cannot accumulate the
 * logs of every page it opened.
 *
 * @type {WeakMap<import('@playwright/test').Page, {names: string[], overflowed: boolean}>}
 */
const definesByPage = new WeakMap();

/**
 * The binding attachment for each context, held as the promise rather than the
 * result so that a second caller awaits the first attachment instead of registering
 * a second binding under the same name — which Playwright rejects.
 *
 * @type {WeakMap<import('@playwright/test').BrowserContext,
 *   Promise<{attached?: true, attachError?: string}>>}
 */
const recorderByContext = new WeakMap();

/**
 * Attach the registration binding to a browser context. Idempotent, and safe to
 * await as often as anyone likes.
 *
 * THE CALLBACK IS A TRUST BOUNDARY AND IS WRITTEN AS ONE. Its argument comes from
 * arbitrary third-party code running in the page, so it is required to be a string,
 * truncated, and appended to an in-memory list — and nothing else. It reaches no
 * filesystem call, no shell, no evaluation, and no interpolation into anything that
 * would treat it as code. A widget that floods it harms only its own verdict, and a
 * widget that sends it something other than a string is ignored.
 *
 * @param {import('@playwright/test').BrowserContext} context
 * @returns {Promise<{attached?: true, attachError?: string}>} Never rejects. A
 *   caller that cannot attach the recorder degrades to `cantTell` rather than dying:
 *   a third party embedding `runProtocolSuite` may already have claimed the name.
 */
export function ensureDefineRecorder(context) {
  const already = recorderByContext.get(context);
  if (already) return already;

  const attaching = context
    .exposeBinding(DEFINE_BINDING_NAME, (source, elementName) => {
      // Not a string: ignored outright. Nothing downstream has to defend itself
      // against a shape, because no other shape is ever recorded.
      if (typeof elementName !== 'string') return;

      let log = definesByPage.get(source.page);
      if (!log) {
        log = { names: [], overflowed: false };
        definesByPage.set(source.page, log);
      }
      if (log.names.length >= MAX_STREAMED_DEFINES) {
        log.overflowed = true;
        return;
      }
      log.names.push(elementName.slice(0, MAX_DEFINE_NAME_LENGTH));
    })
    .then(
      () => /** @type {{attached: true}} */ ({ attached: true }),
      (error) => ({
        attachError:
          `the harness could not attach its registration recorder to this browser context: ` +
          `${describeThrown(error)}. Nothing a widget registered during its own evaluation ` +
          'can be observed without it.',
      }),
    );

  recorderByContext.set(context, attaching);
  return attaching;
}

/**
 * The registrations one page streamed out, and whether the log filled up.
 *
 * @param {import('@playwright/test').Page} page
 * @returns {{names: string[], overflowed: boolean}}
 */
export function streamedDefinesFor(page) {
  const log = definesByPage.get(page);
  return log
    ? { names: [...log.names], overflowed: log.overflowed }
    : { names: [], overflowed: false };
}

/**
 * The browsers that ran out the acquisition deadline (F-99).
 *
 * A WebKit browser can stop sending navigations altogether: the page is created, `goto` is
 * issued, and the server never sees a request. Every later navigation in that browser hangs
 * the same way, in a fresh context too, so after one expiry the browser joins this set and
 * later acquisitions in it return at once. Only an expired deadline marks a browser — a
 * thrown error is a fault of one page, not of the browser, and marking on it would turn
 * MODULE-020's injected fault into a browser-wide one. Weak, so a closed browser is not kept.
 */
const wedgedBrowsers = new WeakSet();

/**
 * Whether this browser ran out the acquisition deadline, and so is failed fast.
 *
 * FOR A CALLER THAT KEEPS ONE BROWSER ACROSS MANY RUNS. A marked browser stays marked —
 * the probes found no way back for a wedged browser — so such a caller replaces it once
 * this answers `true`, instead of paying a fail-fast pass and a relaunch on every run.
 *
 * @param {import('@playwright/test').Browser} browser
 * @returns {boolean}
 */
export function isBrowserWedged(browser) {
  return wedgedBrowsers.has(browser);
}

/**
 * The detail every harness-page fault carries, in the register the callers already map.
 *
 * @param {string} reason
 * @returns {string}
 */
function couldNotOpen(reason) {
  return `the harness could not open the page it grades this requirement on: ${reason}`;
}

/**
 * Open a harness page and navigate it, reporting a fault rather than rejecting.
 *
 * THE SECOND GUARDED CROSSING, AND IT HOLDS THE SAME CONTRACT AS `evaluateGuarded`
 * ABOVE: exactly one of `{page}` and `{harnessError}`, and it never rejects. The
 * sentinel is deliberately the shape `evaluateGuarded` already returns rather than a
 * second convention invented for this one case — a caller maps `harnessError` to
 * `cantTell` by the path it already has, and no consumer of this package learns a new
 * word for the same condition.
 *
 * WHAT REACHING THE CATCH MEANS. `context.newPage()` fails when the browser is out of
 * targets or has gone away; `page.goto()` fails when the harness server refuses the
 * connection, when the navigation is superseded, or when the engine tears the frame
 * down mid-load. None of the three is an observation about the widget, so none of them
 * can be a `fail` — and, until this guard existed, none of them was a verdict at all:
 * the rejection escaped the assertion, escaped `runProtocolSuite`, escaped `runEngine`
 * and landed in the top-level backstop.
 *
 * THE PAGE IS CLOSED ON THE FAILURE PATH, WHICH IS THE HALF THAT IS EASY TO MISS. A
 * navigation failure happens on a page that was created successfully, so an early
 * return without the close leaks a target for the life of the browser. `closeQuietly`
 * is used rather than an awaited `page.close()` for the reason its own docstring
 * gives: the page this is most likely to be reached on is one that is misbehaving.
 *
 * BOUNDED BY THE EVALUATION DEADLINE, AND A BROWSER THAT RAN OUT THE BOUND IS NOT ASKED
 * AGAIN (F-99). The bound is this function's own race around `newPage()` and `goto()`
 * together: `newPage()` takes no timeout, and a navigation that never starts would
 * otherwise wait for the test or the process to give up. See `wedgedBrowsers`.
 *
 * @param {import('@playwright/test').BrowserContext} context
 * @returns {Promise<{page?: import('@playwright/test').Page, harnessError?: string}>}
 *   Exactly one of the two fields. Never rejects.
 */
async function acquireHarnessPage(context) {
  // `null` for a persistent context, which has no browser to mark.
  const browser = context.browser();
  if (browser !== null && wedgedBrowsers.has(browser)) {
    return {
      harnessError: couldNotOpen(
        `${ACQUISITION_DEADLINE_MARKER} earlier in this browser, so the harness did not ask ` +
          'it again: a browser that stops loading pages does not recover. If --timeout is ' +
          'shorter than a page takes to load, the browser is healthy and the deadline is the ' +
          'cause; raise it',
      ),
    };
  }

  // Read once, for the reason `evaluateGuarded` reads it once.
  const deadlineMs = evaluationDeadlineMs;
  let page = null;
  let expired = false;
  let timer = null;

  const expire = async () => {
    if (browser !== null) wedgedBrowsers.add(browser);
    if (page !== null) await closeQuietly(page, 'harness page');
    return {
      harnessError: couldNotOpen(
        `${ACQUISITION_DEADLINE_MARKER} of ${describeElapsed(deadlineMs)}, so the harness ` +
          'stopped waiting. This is a harness or browser fault and not a statement about the ' +
          'widget; raise the deadline with --timeout <seconds> if the page is merely slow',
      ),
    };
  };

  try {
    const opening = (async () => {
      const opened = await context.newPage();
      // A PAGE THAT ARRIVES AFTER THE DEADLINE IS CLOSED HERE, because nothing else will:
      // the caller has already been told the acquisition failed.
      if (expired) {
        await closeQuietly(opened, 'harness page');
        return null;
      }
      page = opened;
      await opened.goto(HARNESS_PATH, { timeout: deadlineMs });
      return opened;
    })();

    const outcome = await new Promise((settle) => {
      timer = setTimeout(() => {
        expired = true;
        settle({ expired: true });
      }, deadlineMs);
      timer?.unref?.();
      // Both arms, for the reason the evaluation race has both: `opening` rejects later
      // when the page or browser closes under it, and an unhandled rejection ends the run.
      opening.then(
        (opened) => settle({ page: opened }),
        (error) => settle({ error }),
      );
    });

    if (outcome.expired) return await expire();
    // Playwright's own navigation timeout is the same deadline arriving by another route.
    if (outcome.error?.name === 'TimeoutError') return await expire();
    if (outcome.error !== undefined) throw outcome.error;
    return { page: outcome.page };
  } catch (error) {
    // Rendered through `describeThrown` for the reason that function exists: a
    // rejection at this boundary arrives without a guaranteed shape, and a formatter
    // that read `.message` outside a try would turn this recovery into a second crash.
    if (page !== null) await closeQuietly(page, 'harness page');
    return { harnessError: couldNotOpen(describeThrown(error)) };
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

/**
 * Open a page on a HOST UNDER TEST and navigate to it, under the same contract.
 *
 * THE THIRD GUARDED CROSSING, AND IT EXISTS BECAUSE THE HOST TIER GRADES SOMEBODY ELSE'S
 * SERVER. `acquireHarnessPage` above navigates to this package's own harness document,
 * served by this package's own listener; the failures it anticipates are local. A host
 * under test is a URL a third party typed into a descriptor: it may not be listening, may
 * answer 404, may redirect, may be an https origin with a certificate this browser
 * refuses. None of those is an observation about the host's CONFORMANCE, and every one of
 * them arrives as a rejection at exactly this boundary.
 *
 * The status is returned alongside the page rather than judged here, because "the host
 * answered 404 for the page the tier asked for" is a different sentence to the caller than
 * "the browser could not reach it at all", and the caller is the one writing the sentence.
 *
 * Bounded by the evaluation deadline like `acquireHarnessPage`, but a timeout here never
 * marks the browser and never carries the acquisition marker: it grades somebody else's
 * server, and a silent server says nothing about the browser. The message blames the host.
 *
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} url The page URL, already substituted from the descriptor.
 * @returns {Promise<{page?: import('@playwright/test').Page, status?: number|null,
 *   harnessError?: string}>} Exactly one of `page` and `harnessError`. Never rejects.
 */
export async function acquireHostPage(context, url) {
  // Read once, for the reason `evaluateGuarded` reads it once.
  const deadlineMs = evaluationDeadlineMs;
  let page = null;
  try {
    page = await context.newPage();
    const response = await page.goto(url, { waitUntil: 'load', timeout: deadlineMs });
    return { page, status: response ? response.status() : null };
  } catch (error) {
    if (page !== null) await closeQuietly(page, 'host page');
    const reason =
      error?.name === 'TimeoutError'
        ? `the host did not answer within the deadline of ${describeElapsed(deadlineMs)}, so ` +
          "the tier stopped waiting; nothing about the host's conformance was observed"
        : describeThrown(error);
    return { harnessError: `the tier could not open the host's page at ${url}: ${reason}` };
  }
}

/**
 * Wait for a probe to finish inside a host's page and read what it recorded.
 *
 * THE FOURTH GUARDED CROSSING. It is separate from `acquireHostPage` because the two fail
 * for unrelated reasons and the caller says different things about them: a page that never
 * opened is a host that is not serving, and a page that opened but whose probe never
 * finished is a host that did not mount the probe — or mounted it and threw. Collapsing
 * them would hand a host implementer one message for two different mistakes.
 *
 * A TIMEOUT HERE IS NOT A FAILING HOST. It is the tier saying it could not observe, which
 * the assertions turn into `cantTell`. That distinction is the whole discipline of the host
 * tier and it has to survive the one place where the waiting actually happens.
 *
 * @param {import('@playwright/test').Page} page
 * @param {number} timeoutMs How long to wait for the probe to report itself done.
 * @returns {Promise<{value?: object, harnessError?: string}>} Exactly one. Never rejects.
 */
export async function readProbeRecord(page, timeoutMs) {
  try {
    await page.waitForFunction(() => globalThis.__groutHostProbe?.done === true, null, {
      timeout: timeoutMs,
    });
    return { value: await page.evaluate(() => globalThis.__groutHostProbe) };
  } catch (error) {
    return {
      harnessError:
        `the probe did not report itself finished within ${timeoutMs}ms: ` +
        `${describeThrown(error)}`,
    };
  }
}

/**
 * Run a body against a page that has never navigated, and close it afterwards.
 *
 * Assertions take a browser context rather than a page on purpose. Several of them
 * measure *when* something happened relative to page load, and a page handed in by
 * a caller may already have navigated, may already have a widget registered, and
 * may already have run the code the assertion is about. That would make the
 * assertion's ordering guarantee a caller obligation nobody can see in the
 * assertion's own source. Owning the page makes it visible and unconditional.
 *
 * It is also what lets an assertion open two pages — the standalone pair needs
 * one page per direction, because a host and a sidecar registering the same build
 * in one document collide on the duplicate constructor.
 *
 * THE REQUIREMENT IDENTIFIER IS A PARAMETER, AND THE ALTERNATIVE WAS WEIGHED AND
 * REJECTED. Page acquisition can fail, and a fault there owes
 * the requirement a `cantTell` rather than owing the process a rejection. There were
 * two ways to deliver that: this wrapper returns a sentinel and all nine call sites
 * branch on it, or this wrapper is told which requirement it is grading and builds the
 * verdict itself. The second is taken because it is the one that cannot go stale. A
 * sentinel is a convention, and a convention is a thing the tenth call site's author
 * has to know about; the identifier is a required argument, so a call site that
 * omitted it would not compile past its first run. The staleness this file's other
 * structural tests exist to prevent is exactly the staleness a hand-copied branch at
 * nine call sites would reintroduce.
 *
 * The cost is that the wrapper now knows about the result vocabulary. That is a real
 * coupling and it is the cheaper one: `cantTell` is already defined four lines from
 * `pass` in this same file, and the alternative coupling — nine call sites that must
 * each remember to branch — is the one this phase has watched break five times.
 *
 * @template T
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} requirementId The requirement the caller is grading. Used only on
 *   the fault path, to build the `cantTell` this function returns in place of the
 *   body's value when no page could be acquired.
 * @param {(page: import('@playwright/test').Page) => Promise<T>} body
 * @returns {Promise<T|object>} The body's value, or a `cantTell` result for
 *   `requirementId` when the harness page could not be opened or navigated.
 */
export async function withHarnessPage(context, requirementId, body) {
  // REFUSED RATHER THAN COERCED, AND LOUDLY. A call site written against the old
  // two-argument signature passes the body where the identifier belongs, which would
  // otherwise produce a result keyed to a stringified function on the fault path and
  // behave correctly everywhere else — a defect that appears only when something else
  // has already gone wrong, which is the worst time to discover one.
  if (typeof requirementId !== 'string' || requirementId.trim() === '') {
    throw new TypeError(
      'withHarnessPage needs the requirement identifier it is grading as its second ' +
        `argument, so that a page it cannot open is a cantTell for that requirement; got ` +
        `${typeof requirementId}.`,
    );
  }
  if (typeof body !== 'function') {
    throw new TypeError(
      `withHarnessPage takes the page body as its third argument; got ${typeof body}.`,
    );
  }

  // BEFORE THE PAGE IS CREATED, AND THE ORDER IS THE REQUIREMENT. A context binding
  // is installed into pages made after it, so attaching afterwards would leave this
  // page's wrapped registry calling a function that is not there — silently, and only
  // for the assertions that happened to run first. Attaching here rather than in each
  // assertion is also what gives a third-party caller of `runProtocolSuite` the
  // recorder without an API change. A failure to attach is recorded rather than
  // thrown; `readRegisteredNames` reports it as unreadable, which is `cantTell`.
  await ensureDefineRecorder(context);

  const acquired = await acquireHarnessPage(context);
  if (acquired.harnessError) {
    // The same register the three `harnessError` mappings in this file already use: a
    // harness or browser fault, named as such, with an explicit sentence saying it is
    // not a statement about the widget. A reader of the results file must not have to
    // infer that from the absence of one.
    // "THE REST OF THE RUN IS UNAFFECTED" ONLY WHEN IT IS TRUE. A thrown open is confined to
    // its own assertion; an expired acquisition marks the browser, and every later
    // assertion in it is then failed fast (F-99), so saying otherwise would be false.
    const confined = !acquired.harnessError.includes(ACQUISITION_DEADLINE_MARKER);
    return cantTell(
      requirementId,
      `${acquired.harnessError}. This is a harness or browser fault rather than a widget ` +
        'fault — nothing about the widget was observed on this assertion' +
        (confined ? ', and the rest of the run is unaffected.' : '.'),
    );
  }

  const page = acquired.page;
  try {
    return await body(page);
  } finally {
    // Bounded, because this `finally` is reached on the failure path too — including
    // the one where an evaluation just hit its deadline and the page's main thread is
    // still spinning. An awaited `page.close()` there would park the run at the exact
    // moment it was recovering.
    await closeQuietly(page, 'harness page');
  }
}

/**
 * Confirm the registry recorder is installed and has seen nothing.
 *
 * This is the anti-vacuity check, and it runs before every assertion that measures
 * registration. The recorder is installed by a blocking classic script in the
 * harness page's head, before any module on the page can run — that ordering is the
 * whole reason the page never imports a widget itself. But an assertion that
 * *assumed* the recorder was there would report `pass` on a page where the
 * instrumentation had silently failed to load, which is indistinguishable from a
 * widget that behaved. So the assertion asks, and reports `cantTell` when the
 * answer is no.
 *
 * The page-side body is guarded because a throw crossing `page.evaluate` ends the
 * Node process rather than producing a verdict — the verification of 2026-08-13
 * reproduced exactly that against this file. The catch returns the same null
 * sentinel the not-armed branch already handles, which is the honest answer: a
 * recorder whose state cannot be read is a recorder that cannot be trusted to have
 * been armed. This function runs on a page that has never imported a widget, so
 * nothing it sees is attributable to the widget under test.
 *
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<{ready: boolean, reason?: string}>}
 */
export async function recorderIsArmed(page) {
  const evaluated = await evaluateGuarded(page, () => {
    try {
      const harness = window.__webnubs;
      if (!harness || !Array.isArray(harness.defineCalls)) return null;
      return { seen: harness.defineCalls.map((call) => call.name) };
    } catch {
      return null;
    }
  });

  if (evaluated.harnessError) {
    return {
      ready: false,
      reason:
        'the harness could not ask the page whether its registry recorder was armed: ' +
        `${evaluated.harnessError}. This is a harness or browser fault rather than a widget ` +
        'fault — the page went away, or the evaluation never completed — so nothing about ' +
        'the widget was observed.',
    };
  }

  const state = evaluated.value;

  if (state === null) {
    return {
      ready: false,
      reason:
        'the harness page did not install its customElements.define recorder, or installed ' +
        'one whose state could not be read back, so nothing on this page can be observed. ' +
        'This is a harness fault, not a widget fault.',
    };
  }
  if (state.seen.length > 0) {
    return {
      ready: false,
      reason:
        'something registered an element before the assertion imported anything: ' +
        `${state.seen.join(', ')}. The measurement window was already contaminated.`,
    };
  }
  return { ready: true };
}

/**
 * What was registered on this page, taken from the Node-side log, plus whether the
 * page's own bookkeeping still agrees with it.
 *
 * THE NAMES DO NOT COME FROM THE PAGE, AND THAT IS THE CHANGE THAT MATTERS. Until
 * they stopped doing so, `window.__webnubs.defineCalls` was the record, and a widget
 * could register during its own evaluation and then empty that array: the readback
 * saw an armed, well-formed, empty recorder, reported `pass`, and the run exited 0
 *. Each call is now streamed to
 * the Node process at the moment it happens, so what is returned here left the page
 * before any widget code could reach it. The page-side array and its closure-private
 * counter are cross-checks: a disagreement between them is not an ambiguity, it is an
 * observed rewrite of the instrumentation.
 *
 * THE INVARIANT OVER EVERY EXIT, WHICH IS WHAT THE ORDERING ARGUMENT BELOW EXISTS TO
 * SERVE. Every return from this function carries the record as it stood at the latest
 * moment this function could observe it, and no return carries less than the record
 * held when the function was entered. That is one rule with no exceptions rather than
 * three cases and a footnote, and it is enforced by a structural check over this
 * function's own return statements in tests/protocol.spec.js — a check whose two
 * failure modes have both been watched to fire. The rule matters because the `names`
 * field decides which branch of the consumers' three-step verdict rule runs: an
 * emptied list silently converts an observed violation into `cantTell` without
 * changing a line in any consumer, and `cantTell` does not fail a run.
 *
 * THE SETTLING ROUND TRIP IS NECESSARY AND ONE IS SUFFICIENT. Necessary, because a
 * binding call is a message the page posts and does not wait for, so a comparison
 * made without one could see the counter at two and the streamed log at zero purely
 * because nothing had been delivered yet — and would report interference where none
 * occurred. Sufficient, because the binding invocation and this evaluation's reply
 * travel the same connection in order: a call made before the evaluation was issued
 * has been delivered by the time its reply comes back.
 *
 * THAT ARGUMENT IS ABOUT THE SETTLE REPLY, AND THE VALUE COMPARED BELOW IS TAKEN
 * AFTER A LATER ONE. The stream is read after the cross-check evaluation's reply
 * rather than before that evaluation was issued, so the ordering guarantee the
 * settling round trip supplies is a floor and not the whole of it: what is compared
 * is everything delivered up to the last crossing this function makes, which is a
 * superset of what the settle reply guaranteed. Keeping the settling call is
 * therefore belt and braces — see the comment at its own branch — and removing it
 * would be a behaviour change to a function four verdict consumers depend on.
 *
 * Every interference sentence names the recorder, because a consumer's message must
 * send a developer to the side effect rather than to a search.
 *
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<{names: string[], interference: string|null, unreadable?: string}>}
 *   `names` is what the page streamed out, and is trustworthy whatever the page did
 *   afterwards. `interference` is non-null when the page-side cross-check disagreed.
 *   `unreadable` is present when the question could not be put to the page at all,
 *   which is a harness or browser fault rather than anything the widget did.
 */
export async function readRegisteredNames(page) {
  const attachment = await ensureDefineRecorder(page.context());
  if (attachment.attachError) {
    // BEHAVIOUR-PRESERVING, AND WORTH DOING ANYWAY. Nothing can stream without an
    // attached binding — `definesByPage` is written only from the exposed binding's
    // callback, and the attachment is memoised per browser context, so a context
    // whose attachment failed has no log and this read returns the same empty list
    // the literal used to. What changes is not the value but the rule: every exit of
    // this function now returns the record as this function could observe it, with
    // no exceptions. An exception is where the next reader puts the next one, and
    // five rounds of this phase were each lost one property over from the last.
    return {
      names: streamedDefinesFor(page).names,
      interference: null,
      unreadable: attachment.attachError,
    };
  }

  // The settling round trip. Deliberately trivial: what is wanted from it is the
  // ordering guarantee of the reply, not anything it returns.
  //
  // KEPT DELIBERATELY, HAVING BEEN WEIGHED. With the stream read moved below the
  // cross-check's reply it is arguably redundant, and removing it would remove one
  // page crossing and one opportunity for a harness fault. It stays because it is the
  // only thing that makes THIS branch's own ordering argument hold — the branch has
  // to be able to say what it knows at the moment it fires — and because removing a
  // crossing from a function four verdict consumers derive from is a behaviour change
  // rather than a tidy-up.
  const settled = await evaluateGuarded(page, () => true);
  if (settled.harnessError) {
    // THE RECORD IS WHAT LEFT THE PAGE, AND IT LEFT BEFORE THIS CALL WAS ISSUED.
    // A failure to settle means the cross-check cannot be run. It does not mean
    // nothing was seen: every name in the streamed log crossed into Node at the
    // moment of its own registration, which was during the import that happened
    // before this function was entered. Returning an empty list here answered a
    // later fault by discarding an earlier observation, which is precisely what
    // CONFORM-008's second half forbids — "a violation that *was* observed is a
    // `fail` no matter what happened afterwards". The 2026-08-14 verification
    // reproduced the consequence live: a module registering during evaluation and
    // then reloading its own page got `cantTell` for MODULE-010, and `cantTell`
    // does not fail a run, so the command line exited 0 over an observed
    // violation. The fixture is fixtures/reloading-widget/index.js.
    //
    // `unreadable` stays, and so does its sentence: the settling call genuinely
    // did not complete, so the observation genuinely is unverified as undisturbed.
    // The consumers' three-step rule handles the combination correctly — step 1
    // judges the names it has, and `unreadable` decides the verdict only when
    // there are none.
    //
    // THE TWO HARNESS-FAULT BRANCHES IN THIS FUNCTION MUST AGREE. This one and the
    // cross-check-evaluation-failure branch below are the same situation reached by
    // two routes, and for five rounds they disagreed about whether an
    // already-streamed observation survives. The structural check over this
    // function's return statements in tests/protocol.spec.js is what keeps them
    // agreeing: a branch that reintroduces the discard fails the build rather than
    // the next verification round.
    return {
      names: streamedDefinesFor(page).names,
      interference: null,
      unreadable:
        "the harness could not reach the page to settle its registry recorder's stream: " +
        `${settled.harnessError}. This is a harness or browser fault rather than a widget fault.`,
    };
  }

  const evaluated = await evaluateGuarded(page, () => {
    // Redeclared inside the page rather than shared with the rest of this file: a
    // function crossing into the page arrives without its closure. Total for the
    // same reason `describeThrown` is — this call happens inside a catch block, and
    // a throw from here has nowhere left to land.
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
      const harness = window.__webnubs;
      if (!harness || !Array.isArray(harness.defineCalls)) {
        return { handleGone: true };
      }
      const count = harness.defineCount;
      return {
        arrayLength: harness.defineCalls.length,
        count: typeof count === 'number' ? count : null,
      };
    } catch (error) {
      return { crossCheckThrew: describe(error) };
    }
  });

  // READ AFTER THE CROSS-CHECK'S REPLY, NOT BEFORE THE CROSS-CHECK WAS ISSUED, AND
  // THE POSITION OF THIS LINE IS THE PROPERTY. Taken above the evaluation, this
  // snapshot excluded any registration that streamed during the crossing — a widget
  // registering from a microtask, a `queueMicrotask`, or the tail of a dynamic import
  // chain. Two things followed from that and both were defects. The page-side counter
  // saw the registration and this list did not, so the terminal comparison below
  // accused the page of rewriting the harness's bookkeeping when nothing had, degrading an honest widget to `cantTell`. And if the evaluation
  // then failed, the branch below returned the stale snapshot — discarding a
  // registration that had already reached Node, which is the same CONFORM-008 failure
  // the settling branch above was just fixed for, one property over.
  //
  // One read, taken at the last moment this function can observe anything, feeding
  // both the harness-fault branch and the comparison. The value a verdict is derived
  // from and the value it is checked against are now the same value.
  const streamed = streamedDefinesFor(page);

  if (evaluated.harnessError) {
    return {
      names: streamed.names,
      interference: null,
      unreadable:
        "the harness could not ask the page for its registry recorder's cross-check: " +
        `${evaluated.harnessError}. This is a harness or browser fault rather than a widget ` +
        'fault.',
    };
  }

  const crossCheck = evaluated.value;
  let interference = null;

  if (crossCheck.handleGone) {
    interference =
      "the harness's registry recorder is no longer reachable from the page: window.__webnubs " +
      'no longer holds an object with a defineCalls array. Something on this page replaced or ' +
      'destroyed the instrumentation handle after it was installed.';
  } else if (crossCheck.crossCheckThrew) {
    interference =
      `reading the harness's registry recorder for a cross-check threw: ` +
      `${crossCheck.crossCheckThrew}. Something on this page made the instrumentation ` +
      'unreadable after it was installed.';
  } else if (crossCheck.count === null) {
    interference =
      "the harness's registry recorder no longer exposes its registration count, which is " +
      'defined as a getter with no setter, so something on this page replaced the recorder ' +
      'object rather than merely writing to it.';
  } else if (crossCheck.arrayLength !== crossCheck.count) {
    interference =
      `the harness's registry recorder recorded ${crossCheck.count} registration` +
      `${crossCheck.count === 1 ? '' : 's'} but its array now holds ${crossCheck.arrayLength} ` +
      'entr' +
      `${crossCheck.arrayLength === 1 ? 'y' : 'ies'}. The count is closure-private and cannot ` +
      'be written from the page, so the two disagreeing is an observed rewrite of the array ' +
      'after a registration occurred.';
  } else if (streamed.names.length > crossCheck.count && !streamed.overflowed) {
    // THE TWO DIRECTIONS OF THIS DISAGREEMENT ARE TWO DIFFERENT OBSERVATIONS, AND ONE
    // SENTENCE FOR BOTH WAS WRONG IN THIS ONE. The comparison was
    // written as `!==` under the message below, which explains the disagreement as
    // "part of it did not leave the page" — an explanation that cannot be true when
    // MORE left the page than the page itself counts.
    //
    // `crossCheck.count` is closure-private to THE CURRENT DOCUMENT's instrumentation
    // and starts at zero every time the blocking script runs. `definesByPage` is keyed
    // by the Playwright `Page`, which survives navigation. So a page that registers
    // and then replaces its own document yields `count === 0` beside a non-empty
    // stream, and the old sentence sent a developer looking for a stream that dropped
    // a message when nothing had been dropped. `fixtures/reloading-widget/index.js`
    // produces exactly this state whenever the settling round trip wins the race
    // against the reload rather than losing it.
    interference =
      `the harness streamed ${streamed.names.length} registration` +
      `${streamed.names.length === 1 ? '' : 's'} out of this page, and the page's own registry ` +
      `recorder now counts ${crossCheck.count}. That count is per-document and cannot be ` +
      'written from the page, so a lower one means the page replaced its document — a ' +
      'navigation or a reload — after the registrations the stream is holding. Nothing was ' +
      'lost: the stream is the record, and every name in it crossed into the harness at the ' +
      'moment of its own registration.';
  } else if (streamed.names.length < crossCheck.count && !streamed.overflowed) {
    // The original sentence, kept unchanged and now reachable only in the direction it
    // describes. Fewer names outside the page than the page counted is a stream that
    // dropped something, and the stream is what a verdict is derived from.
    interference =
      `the harness's registry recorder recorded ${crossCheck.count} registration` +
      `${crossCheck.count === 1 ? '' : 's'} on the page but streamed ` +
      `${streamed.names.length} to the harness. The stream is what a verdict is derived ` +
      'from, and a disagreement means part of it did not leave the page.';
  }

  return { names: streamed.names, interference };
}

/**
 * Import a module in the page and report the failure rather than throwing it.
 *
 * A module that will not load is not a conformance failure of the requirement under
 * test — it is a reason the requirement could not be observed. Distinguishing the
 * two is the difference between telling a developer their widget violates
 * MODULE-010 and telling them their widget has a syntax error.
 *
 * RENAMED FROM THE FORMER STRING-OR-NULL HELPER, AND THE RENAME IS LOAD-BEARING
 * RATHER THAN COSMETIC. Its old contract could not express the difference between a
 * module that failed to load and an evaluation that never completed, and a call site
 * left treating the answer as "message or null" would read a harness fault as a
 * widget's load failure. An ES module importing a name its source no longer exports
 * fails at import time, so the rename makes a stale call site a startup error rather
 * than a wrong verdict discovered later by an unlucky widget.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} url
 * @returns {Promise<{loaded?: true, loadError?: string, harnessError?: string}>}
 *   Exactly one field. `{loaded}` on success; `{loadError}` when the module itself
 *   would not load, which is a fact about the module; `{harnessError}` when the
 *   evaluation never completed, which is a fact about the harness or the browser.
 */
export async function importModuleInPage(page, url) {
  const evaluated = await evaluateGuarded(
    page,
    async (target) => {
      // Redeclared inside the page rather than shared with the rest of this file: a
      // function crossing into the page arrives without its closure.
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
        await import(target);
        return { loaded: true };
      } catch (error) {
        return { loadError: describe(error) };
      }
    },
    url,
  );

  if (evaluated.harnessError) {
    return {
      harnessError:
        `the harness could not ask the page to import ${url}: ${evaluated.harnessError}. ` +
        'This is a harness or browser fault rather than a widget fault.',
    };
  }

  return evaluated.value;
}

/**
 * How long the page waits for a frame it posted down a real port to come back.
 *
 * Two seconds, and the number is not a performance budget: a message posted down
 * an entangled port is delivered on the next task, so a working transport answers
 * in under a millisecond and a broken one never answers at all. What is being
 * bounded is the distance between those two, and every value between them is
 * equally right. It sits well inside the page-side evaluation deadline on purpose,
 * so a failure of this preflight reports the transport rather than the harness's
 * own patience.
 */
const PORT_ROUND_TRIP_TIMEOUT_MS = 2_000;

/**
 * Prove the suite's own message-port transport works, before any widget is graded.
 *
 * THIS IS NOT AN ASSERTION AND IT RETURNS NO VERDICT, WHICH IS THE WHOLE REASON IT
 * IS HERE RATHER THAN IN AN ASSERTION MODULE. What it exists to distinguish is a
 * defect in this suite from a defect in a widget, and those two are otherwise
 * indistinguishable in exactly the case that matters most.
 *
 * A `MessagePort` starts with its message queue DISABLED. A port whose handler is
 * attached with `addEventListener` and never explicitly started queues every
 * message forever, with no error anywhere, on every engine — so every call over the
 * channel simply never settles. That is bit-for-bit the signature the uncooperative
 * host of CHANNEL-022 exists to produce: a host that answers nothing, every
 * request/response call expiring at its own deadline, every verdict degrading the
 * same way. The double run compares the isolated run
 * against the same-realm run and reports a divergence — and in this failure the two
 * runs AGREE, because the suite is broken in the way the widget is being tested for.
 * Nothing would look wrong. The port host assigns `onmessage` for precisely this
 * reason, and this preflight is what turns that discipline from a comment into a
 * measurement.
 *
 * THE FAILURE IS AN ENVIRONMENT FAULT, NEVER A WIDGET VIOLATION. Whoever calls this
 * — the command line's preflight — must exit with the environment code and must
 * deliver its message through the hardened writer rather than the console, because
 * the immediate exit discards userland write queues and this package learned that
 * the expensive way.
 *
 * IT ALSO SETTLES ONE RESEARCH ASSUMPTION RATHER THAN INFERRING IT FROM A TIMEOUT
 * LATER. `AbortSignal.any` is the newest primitive the channel design rests on —
 * Baseline since March 2024 — and the cost of measuring it is one line on a page
 * that is already open. Without this, an engine that lacked it would surface as a
 * `TypeError` inside a widget's first cancellable call, attributed to the widget.
 *
 * IT LIVES IN THIS FILE DELIBERATELY. This package's structural tests require every
 * crossing into the page to sit inside one of the three guarded sites; this function
 * crosses twice, through `acquireHarnessPage` and `evaluateGuarded`, and adds no
 * crossing of its own. `GUARDED_CROSSING_SITES` is unchanged by design.
 *
 * @param {import('@playwright/test').BrowserContext} context
 * @returns {Promise<{ok: boolean, roundTripped: boolean, abortSignalAny: boolean|null,
 *   reason: string|null}>} A plain report, never a conformance result. `ok` is the
 *   one field a caller needs; `reason` says what went wrong when it is false, and is
 *   `null` when nothing did. Never rejects.
 */
export async function assertPortTransportRoundTrips(context) {
  const acquired = await acquireHarnessPage(context);
  if (acquired.harnessError) {
    return {
      ok: false,
      roundTripped: false,
      abortSignalAny: null,
      reason:
        'the suite could not open a page to prove its own message-port transport on: ' +
        `${acquired.harnessError} This is an environment fault: no widget was graded, and ` +
        'nothing here is a statement about one.',
    };
  }

  const page = acquired.page;

  try {
    const evaluated = await evaluateGuarded(
      page,
      async (timeoutMs) => {
        // Redeclared inside the page rather than shared with the rest of this file: a
        // function crossing into the page arrives without its closure. Total for the
        // same reason `describeThrown` is — it is called from inside a catch block,
        // and a throw from there has nowhere left to land.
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

        const report = { roundTripped: false, abortSignalAny: false, reason: null };

        try {
          report.abortSignalAny =
            typeof AbortSignal === 'function' && typeof AbortSignal.any === 'function';
        } catch (error) {
          report.reason = `asking this engine whether AbortSignal.any exists threw: ${describe(error)}`;
          return report;
        }

        let channel = null;
        try {
          if (typeof MessageChannel !== 'function') {
            report.reason =
              'this engine has no MessageChannel constructor, so the isolated transport cannot ' +
              'be built here at all';
            return report;
          }

          channel = new MessageChannel();

          const delivered = new Promise((settle) => {
            // ATTACHED BY ASSIGNING `onmessage`, WHICH IS THE PORT HOST'S OWN
            // DISCIPLINE AND THE ENTIRE POINT OF THIS CHECK. Assigning the handler
            // implicitly starts the port; `addEventListener` does not, and a port that
            // was never started queues everything in silence. Written the same way here
            // as in the host being proved, because a preflight that used a different
            // attachment would prove a transport nobody ships.
            channel.port1.onmessage = (event) => settle({ frame: event.data });
            window.setTimeout(() => settle(null), timeoutMs);
          });

          channel.port2.postMessage({ kind: 'preflight', id: 1 });

          const arrived = await delivered;

          if (arrived === null) {
            report.reason =
              'a frame posted down one end of a real MessageChannel did not arrive at the other ' +
              `within ${timeoutMs} ms. Every host-services call over the isolated transport would ` +
              'hang the same way, and would look exactly like a host that never answers';
            return report;
          }

          const frame = arrived.frame;
          if (frame === null || typeof frame !== 'object') {
            report.reason =
              'something arrived over the port that was not the frame that was posted';
            return report;
          }
          if (frame.kind !== 'preflight' || frame.id !== 1) {
            report.reason =
              `a frame arrived over the port carrying kind "${String(frame.kind)}" and id ` +
              `"${String(frame.id)}", which is not what was posted`;
            return report;
          }

          report.roundTripped = true;
          return report;
        } catch (error) {
          report.reason = `building or exercising a real MessageChannel threw: ${describe(error)}`;
          return report;
        } finally {
          // Both ends, on every path. An entangled pair left open holds this page's
          // task source alive for as long as the page is, and this preflight runs once
          // per engine on a page nobody else is watching.
          try {
            if (channel !== null) {
              channel.port1.close();
              channel.port2.close();
            }
          } catch {
            // A port that will not close is a leak inside a page about to be closed.
          }
        }
      },
      PORT_ROUND_TRIP_TIMEOUT_MS,
    );

    if (evaluated.harnessError) {
      return {
        ok: false,
        roundTripped: false,
        abortSignalAny: null,
        reason:
          'the suite could not ask the page to exercise its own message-port transport: ' +
          `${evaluated.harnessError} This is an environment fault, not a widget fault.`,
      };
    }

    const report = evaluated.value;

    if (!report.roundTripped) {
      return { ok: false, ...report };
    }
    if (!report.abortSignalAny) {
      return {
        ok: false,
        ...report,
        reason:
          'a real message port round-tripped, but this engine has no AbortSignal.any. The ' +
          'channel cancels a call by composing the caller’s signal with the connection’s ' +
          'lifetime, so every cancellable host-services call would throw a TypeError inside ' +
          'the widget and be attributed to it.',
      };
    }

    return { ok: true, ...report };
  } finally {
    // Bounded, because this is reached on the failure path too — including the one
    // where the page's main thread is still spinning.
    await closeQuietly(page, 'transport preflight page');
  }
}
