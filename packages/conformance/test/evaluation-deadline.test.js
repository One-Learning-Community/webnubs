// The deadline on the one page-crossing point, tested without a browser.
//
// `evaluateGuarded` calls exactly one method on its page argument — `evaluate` — so
// a stub object with an `evaluate` method exercises every branch of it in
// milliseconds. A real browser would add tens of seconds to a control whose whole
// subject is how long the harness is willing to wait, which is the one property a
// slow test cannot be trusted to measure.
//
// This spec lives in `test/` (singular). `packages/conformance/tests/` is the
// Playwright directory, and the root `vitest.config.ts` node project includes
// `packages/*/test/**/*.test.{js,ts}`. `package.json` `files` lists `tests` and not
// `test`, so this file is repository-only and never ships.
//
// WHAT IS BEING HELD DOWN. Playwright's `page.evaluate` has no default timeout. An
// ordinary widget bug — a module-scope loop, a `connectedCallback` that never
// returns — parks the awaited evaluation forever. The top-level backstop in
// `bin/cli.js` runs only when `main()`'s promise settles, and a hung `await` never
// settles: no results file is written, no requirement gets a verdict, and the
// process sits there. That is the outcome spec/protocol/00-conformance.md §7.1's
// tier-1 row rules out. Against the unmodified wrapper the first case below failed
// by the runner's own bound — "Test timed out in 2000ms" — which is the
// reproduction: the awaited call did not return.

import process from 'node:process';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  DEFAULT_EVALUATION_TIMEOUT_MS,
  EVALUATION_DEADLINE_MARKER,
  MAX_EVALUATION_TIMEOUT_MS,
  closeQuietly,
  evaluateGuarded,
  evaluationTimeoutMs,
  setEvaluationTimeout,
} from '../src/assertions/support.js';

/**
 * The deadline every case below runs under.
 *
 * Short enough that the whole file costs a fraction of a second, and long enough
 * that a machine under load cannot expire it before a promise that settles
 * immediately has been delivered — which would turn the fast-path case into a
 * flake that looks like a finding.
 */
const SHORT_DEADLINE_MS = 60;

/** A page whose evaluation never settles: the ordinary infinite-loop widget, stubbed. */
const neverSettlingPage = { evaluate: () => new Promise(() => {}) };

/** Resolve after `ms`, for waiting past something rather than racing it. */
const after = (ms) => new Promise((settle) => setTimeout(settle, ms));

beforeEach(() => {
  setEvaluationTimeout(SHORT_DEADLINE_MS);
});

afterEach(() => {
  // Restored rather than left short, so no case inherits another's state and nothing
  // outside this file runs under a deadline it did not choose.
  setEvaluationTimeout(DEFAULT_EVALUATION_TIMEOUT_MS);
});

describe('a page-side evaluation is bounded by a deadline', () => {
  it(
    'resolves as a harness error once the deadline elapses rather than awaiting forever',
    { timeout: 2_000 },
    async () => {
      // The per-case bound is the test runner's, not the subject's. Before the
      // deadline existed this case failed by that bound — the reproduction. Now the
      // call returns on its own well inside it, and the bound is never reached.
      const evaluated = await evaluateGuarded(neverSettlingPage, () => true);

      expect(evaluated.value).toBeUndefined();
      expect(typeof evaluated.harnessError).toBe('string');
    },
  );

  it('says what expired, by how much, how to raise it, and that the widget was not observed', async () => {
    const evaluated = await evaluateGuarded(neverSettlingPage, () => true);

    // The marker is what `bin/cli.js` branches on through `describeExportsOnPage`'s
    // unchanged forwarding, so a drift here is a branch that silently stops firing.
    expect(evaluated.harnessError).toContain(EVALUATION_DEADLINE_MARKER);
    expect(evaluated.harnessError).toContain(`${SHORT_DEADLINE_MS} milliseconds`);
    expect(evaluated.harnessError).toContain('--timeout');
    expect(evaluated.harnessError).toContain('not a statement about the widget');
  });

  it('returns a fast evaluation unchanged, and long before the deadline would have fired', async () => {
    const started = Date.now();
    const evaluated = await evaluateGuarded({ evaluate: async (_body, arg) => arg * 2 }, null, 21);
    const elapsed = Date.now() - started;

    expect(evaluated).toEqual({ value: 42 });
    // The adjacency check in miniature: a conformant evaluation is untouched by the
    // deadline. Half the deadline is slack enough not to flake and tight enough that
    // a call which had actually waited it out would fail here.
    expect(elapsed).toBeLessThan(SHORT_DEADLINE_MS / 2);
  });

  it('describes a rejection as it always did, without the deadline marker', async () => {
    const evaluated = await evaluateGuarded({
      evaluate: () => Promise.reject(new Error('the execution context was destroyed')),
    });

    expect(evaluated.value).toBeUndefined();
    expect(evaluated.harnessError).toBe('the execution context was destroyed');
    // A rejection is not a deadline expiry, and the command line must not read it as
    // one: exit code 3 and exit code 4 are different claims about what happened.
    expect(evaluated.harnessError).not.toContain(EVALUATION_DEADLINE_MARKER);
  });

  it('absorbs the abandoned evaluation when it rejects after its deadline has passed', async () => {
    // THE CONTROL THAT STOPS THE FIX REINTRODUCING THE DEFECT. When the deadline
    // fires, the real `page.evaluate` is still pending; it rejects later, when the
    // page or the browser closes. Unhandled, that rejection ends the Node process —
    // the deadline would kill the run it exists to save.
    const seen = [];
    const record = (reason) => seen.push(reason);
    process.on('unhandledRejection', record);

    try {
      const rejectsLate = {
        evaluate: () =>
          new Promise((_settle, reject) => {
            const timer = setTimeout(
              () => reject(new Error('Target page, context or browser has been closed')),
              SHORT_DEADLINE_MS * 3,
            );
            timer?.unref?.();
          }),
      };

      const evaluated = await evaluateGuarded(rejectsLate, () => true);
      expect(evaluated.harnessError).toContain(EVALUATION_DEADLINE_MARKER);

      // THE WAIT MUST OUTLAST THE REJECTION, NOT MERELY THE DEADLINE, AND THAT IS
      // THE WHOLE DIFFERENCE BETWEEN A CONTROL AND A DECORATION. An unhandled
      // rejection is reported on a later turn than the rejection itself, so a case
      // that stopped at the deadline would observe an empty list whether or not the
      // handler was ever attached — a check that cannot fail. Waiting past the
      // rejection and then past several timer turns is what makes it able to.
      await after(SHORT_DEADLINE_MS * 4);
      await after(0);
      await after(0);

      expect(seen).toEqual([]);
    } finally {
      process.off('unhandledRejection', record);
    }
  });
});

describe('the deadline is the run’s, and it is readable', () => {
  it('reports the documented default in a process that has not changed it', () => {
    setEvaluationTimeout(DEFAULT_EVALUATION_TIMEOUT_MS);
    expect(evaluationTimeoutMs()).toBe(DEFAULT_EVALUATION_TIMEOUT_MS);
    expect(DEFAULT_EVALUATION_TIMEOUT_MS).toBe(30_000);
  });

  it('refuses a deadline that is not a positive finite number, or is one the runtime cannot hold', () => {
    for (const bad of [
      0,
      -1,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      '5000',
      null,
      // ONE STEP ABOVE THE CEILING, AND THE INFINITE VALUE ABOVE DOES NOT REACH IT.
      // `Number.POSITIVE_INFINITY` is refused for not being finite. This value is
      // finite, positive, and looks like ordinary caution — and the platform answers
      // it not by refusing but by silently substituting a one-millisecond delay,
      // which expires every evaluation in the run.
      MAX_EVALUATION_TIMEOUT_MS + 1,
    ]) {
      expect(() => setEvaluationTimeout(bad)).toThrow();
    }
    // The refusal left the deadline alone rather than half-applying it.
    expect(evaluationTimeoutMs()).toBe(SHORT_DEADLINE_MS);
  });

  it('accepts the largest deadline the runtime can hold, and refuses one step above it', () => {
    // BOTH HALVES OR NEITHER. A refusal case with no acceptance case beside it cannot
    // tell a correct bound from one set far too low: an implementation that refused
    // everything above a thousand milliseconds would pass the refusal half and break
    // every real run. The pair is what pins the boundary exactly.
    //
    // The literals are spelled out rather than derived from the constant, on the same
    // reasoning that makes the default-value case above assert `30_000`: a case that
    // only ever compared the constant with itself would pass with the bound set
    // anywhere at all.
    expect(MAX_EVALUATION_TIMEOUT_MS).toBe(2_147_483_647);

    setEvaluationTimeout(MAX_EVALUATION_TIMEOUT_MS);
    expect(evaluationTimeoutMs()).toBe(2_147_483_647);

    // The message names the number supplied, so an operator can compute one that will
    // be accepted rather than guess at the limit.
    expect(() => setEvaluationTimeout(2_147_483_648)).toThrow(/2147483648/);

    // Refused, and the value it refused was not half-applied on the way out.
    expect(evaluationTimeoutMs()).toBe(2_147_483_647);
  });
});

describe('teardown cannot park the process', () => {
  it('returns after its own deadline when close() never settles', async () => {
    const started = Date.now();
    const note = await closeQuietly({ close: () => new Promise(() => {}) }, 'harness page');
    const elapsed = Date.now() - started;

    expect(typeof note).toBe('string');
    expect(note).toContain('harness page');
    // The close deadline is five seconds and this file's whole budget is ten, so a
    // bound that had not fired would show up here as a failure rather than as a
    // hang — but the case is written to prove it returns AT ALL, which is the
    // property. Sixty seconds is far past the close deadline and far short of
    // forever.
    expect(elapsed).toBeLessThan(60_000);
  }, 20_000);

  it('does not propagate a rejection from close()', async () => {
    const note = await closeQuietly(
      { close: () => Promise.reject(new Error('browser has disconnected')) },
      'browser',
    );

    expect(note).toContain('browser');
    expect(note).toContain('browser has disconnected');
  });
});
