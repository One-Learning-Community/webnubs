// The interference sentence `readRegisteredNames` reports, tested without a browser.
//
// WHY THIS IS A STUBBED CONTROL RATHER THAN A FIXTURE RUN, AND WHY THAT IS THE
// STRONGER CHOICE HERE. The state under test — more registrations streamed out of a
// page than the page's own recorder counts — is produced in a real run by
// `fixtures/reloading-widget/index.js`, but only when the settling round trip wins
// the race against the reload rather than losing it. A control whose subject appears
// only when a race falls one way is a control that reports success most of the time
// for reasons unrelated to the property, which is this project's recurring defect
// class rather than a way of avoiding it. Every input below is chosen outright.
//
// `readRegisteredNames` touches its page argument through exactly three doors —
// `page.context()`, `page.evaluate()`, and the module-private log the exposed
// binding writes — so a stub context, a scripted `evaluate`, and one call to the
// captured binding callback drive every branch of it deterministically.
//
// This spec lives in `test/` (singular). `packages/conformance/tests/` is the
// Playwright directory, and the root `vitest.config.ts` node project includes
// `packages/*/test/**/*.test.{js,ts}`. `package.json` `files` lists `tests` and not
// `test`, so this file is repository-only and never ships.
//
// WHAT IS BEING HELD DOWN (review WR-07). The comparison was `!==` under a single
// sentence: "a disagreement means part of it did not leave the page." The inequality
// is symmetric and the sentence is not. `defineCount` is closure-private to the
// CURRENT DOCUMENT's instrumentation and starts at zero every time the blocking
// script runs; the streamed log is keyed by the Playwright `Page` and survives
// navigation. So a page that registers and then reloads produces a stream of one
// beside a count of zero — more streamed than counted, which cannot mean the stream
// dropped anything — and the message sent a developer to look for a lost message
// instead of at the navigation that actually happened.

import { describe, expect, it } from 'vitest';

import { ensureDefineRecorder, readRegisteredNames } from '../src/assertions/support.js';

/**
 * A page, its context, and the binding callback the recorder attached to it.
 *
 * `evaluate` is scripted rather than general: `readRegisteredNames` crosses twice —
 * once to settle the stream, once for the cross-check — and only the second reply
 * carries anything this file cares about.
 *
 * @param {{arrayLength: number, count: number}} crossCheck What the page's own
 *   recorder reports when asked.
 * @returns {{page: object, stream: (name: string) => void}}
 */
function stubPage(crossCheck) {
  /** @type {(source: {page: object}, elementName: unknown) => void} */
  let record = () => {};

  const context = {
    exposeBinding: (_name, callback) => {
      record = callback;
      return Promise.resolve();
    },
  };

  let crossings = 0;
  const page = {
    context: () => context,
    evaluate: () => {
      crossings += 1;
      // 1 is the settling round trip, whose reply is wanted for its ordering and not
      // for its value. 2 is the cross-check.
      return Promise.resolve(crossings === 1 ? true : crossCheck);
    },
  };

  // ATTACHED HERE, BEFORE ANY CASE STREAMS ANYTHING, WHICH IS THE ORDER A REAL RUN
  // HAS TOO. The recorder is what captures the callback, and a registration streams
  // through that callback — so a case that streamed before attaching would seed
  // nothing and then assert against an empty log. `ensureDefineRecorder` invokes
  // `exposeBinding` synchronously and memoises the attachment per context, so this
  // call both arms the stub and is the same attachment `readRegisteredNames` awaits.
  ensureDefineRecorder(context);

  return { page, stream: (name) => record({ page }, name) };
}

describe('the registry readback names the direction of a stream/count disagreement', () => {
  it('reports a page that replaced its own document, not a stream that dropped a message', async () => {
    // THE RELOAD DIRECTION. One registration left the page; the page then replaced
    // its document, so the recorder now running counts zero and holds an empty array.
    const { page, stream } = stubPage({ arrayLength: 0, count: 0 });
    stream('webnubs-registered-before-the-reload');

    const readback = await readRegisteredNames(page);

    // The record itself is unaffected and must stay so — this branch is about the
    // sentence, and a fix that dropped the name would be a far worse defect than the
    // one it closed.
    expect(readback.names).toEqual(['webnubs-registered-before-the-reload']);

    expect(
      readback.interference,
      'no interference was reported at all, so this case is exercising nothing and the ' +
        'assertions below would pass against a function that had stopped comparing',
    ).not.toBeNull();

    // THE FINDING, STATED AS THE THING THAT MUST NOT BE SAID. The old sentence
    // explained the disagreement as a stream that lost part of itself, which is the
    // one explanation this direction rules out.
    expect(
      readback.interference,
      'the message still explains a stream longer than the count as a stream that dropped ' +
        'something. Nothing was dropped: the count is per-document and the page replaced its ' +
        'document, so this sends a developer to debug the harness instead of their reload.',
    ).not.toContain('did not leave the page');

    // And the thing that must be said, so the assertion is not satisfied by any
    // rewording whatever.
    expect(readback.interference).toContain('replaced its document');
    expect(readback.interference).toContain('Nothing was lost');
  });

  it('still reports a stream that dropped a registration in the other direction', async () => {
    // THE ORIGINAL DIRECTION, WHICH THE FIX MUST NOT COST. The page counted one
    // registration and nothing reached the harness, which genuinely does mean part of
    // the record did not leave the page.
    const { page } = stubPage({ arrayLength: 1, count: 1 });

    const readback = await readRegisteredNames(page);

    expect(readback.names).toEqual([]);
    expect(readback.interference).toContain('did not leave the page');
  });

  it('reports no interference when the stream and the count agree', async () => {
    // THE ANTI-VACUITY CASE, AND IT IS NOT A FORMALITY. Both cases above assert on a
    // non-null `interference`, and both would pass against a function that reported
    // interference unconditionally — the two sentences differ, so each would find its
    // own substring in a concatenation, and neither would notice. This is the case
    // that requires the comparison to still be a comparison.
    const { page, stream } = stubPage({ arrayLength: 1, count: 1 });
    stream('webnubs-registered-once');

    const readback = await readRegisteredNames(page);

    expect(readback.names).toEqual(['webnubs-registered-once']);
    expect(
      readback.interference,
      'interference was reported for a page whose stream and count agree. Every other case ' +
        'in this file asserts on a non-null value, so a function that reported interference ' +
        'unconditionally would satisfy all of them and only this one says so.',
    ).toBeNull();
  });
});
