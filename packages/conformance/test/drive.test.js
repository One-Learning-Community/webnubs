// The blind state walker, driven against a synthetic page.
//
// THE PAGE IS SYNTHETIC ON PURPOSE AND THAT IS THE WHOLE POINT OF THE FILE. The
// walker's entire claim is that it needs no widget knowledge - no declared state
// list, no tag name, no configuration, nothing the artifact under test supplies. A
// spec that drove it against the MCQ or the flashcard would prove the weaker thing:
// that it works on the two widgets this repository happens to own. Driving it
// against an object that implements one method proves the claim as stated, and it
// fails loudly the moment the walker starts reaching for something a real page
// happens to have.
//
// WHAT THE STUB HAS TO IMPLEMENT, AND WHY IT IS EXACTLY ONE METHOD. Every crossing
// into the page in `packages/conformance/src` goes through `evaluateGuarded`, which
// is checked structurally by `tests/protocol.spec.js`. `evaluateGuarded` reaches a
// page through `page.evaluate(body, arg)` and nothing else, so a stub with an
// `evaluate` is a complete page as far as this module can tell. If the walker ever
// acquires a second crossing, this file starts failing rather than silently grading
// a narrower thing.
//
// This spec lives in `test/` (singular). `packages/conformance/tests/` is the
// Playwright directory, and the root `vitest.config.ts` node project includes
// `packages/*/test/**/*.test.{js,ts}`. Nothing here needs a browser: the property
// under test is the walk's control flow, its bound, and its reproducibility.

import { describe, expect, it } from 'vitest';

import { MAX_DRIVEN_STATES, driveStates } from '../src/drive.js';

/** The address the synthetic page reports until a case moves it. */
const HARNESS_ADDRESS = 'http://127.0.0.1:0/harness.html';

/** The three engines the suite runs. One axis of the seed's fan-out. */
const ENGINES = ['chromium', 'firefox', 'webkit'];

/**
 * Compare two shadow-piercing selector paths element by element.
 *
 * NEVER BY JOINING THEM. A path is an array because each segment names a selector
 * inside ONE root, and the boundary between two segments is a shadow boundary.
 * Joining them produces a string that matches nothing, which is the mistake an earlier
 * change pinned with an identity assertion so that a later tidy-up would fail rather
 * than quietly stop matching.
 *
 * @param {string[]} a
 * @param {string[]} b
 * @returns {boolean}
 */
const samePath = (a, b) => a.length === b.length && a.every((segment, at) => segment === b[at]);

/**
 * A page with a fixed set of focusables and no browser behind it.
 *
 * @param {object} options
 * @param {{selector: string[], accessibleName: string}[]} options.focusables In the
 *   document order the page-side collector would have reported them in.
 * @param {(live: object[], target: object, log: string[], page: object) => void}
 *   [options.onActivate] Applied to the LIVE list when a target is activated, so a case
 *   can model a page that removes, renames or reorders a control in response to an
 *   interaction. The page itself is the fourth argument, so a case can also model one
 *   that MOVES.
 * @param {string} [options.address] The document the walk begins over.
 */
function syntheticPage({ focusables, onActivate = () => {}, address = HARNESS_ADDRESS }) {
  const live = focusables.map((entry) => ({
    selector: [...entry.selector],
    accessibleName: entry.accessibleName,
  }));
  /** Every operation the walker asked for, in order. */
  const operations = [];
  /** What the page has accumulated. The walker never resets it; that is the last case. */
  const log = [];

  const page = {
    live,
    operations,
    log,
    /**
     * The page's own address, which a case may move from inside `onActivate`.
     *
     * A FIELD RATHER THAN A FIXED STRING, because the property under test is that the
     * walk notices when the document it is walking has been replaced. A stub whose
     * address could not change would make the check unfalsifiable.
     */
    address,
    url() {
      return page.address;
    },
    /**
     * @param {Function} _body The page-side function. Never invoked here - the stub
     *   answers the protocol rather than running the body, because running it would
     *   need a document and this file deliberately has none.
     * @param {{operation: string, target?: {selector: string[]}}} argument
     */
    async evaluate(_body, argument) {
      operations.push(argument.operation);

      if (argument.operation === 'collect') {
        return {
          focusables: live.map((entry) => ({
            selector: [...entry.selector],
            accessibleName: entry.accessibleName,
          })),
        };
      }

      if (argument.operation === 'activate') {
        const found = live.find((entry) => samePath(entry.selector, argument.target.selector));
        if (found === undefined) {
          return {
            unreachable:
              'no focusable element remains at that path; it was removed between ' +
              'collection and activation',
          };
        }
        log.push(found.accessibleName);
        onActivate(live, found, log, page);
        return { activated: true, accessibleName: found.accessibleName, log: [...log] };
      }

      return { driveError: `unknown operation ${argument.operation}` };
    },
  };

  return page;
}

/**
 * A deck's controls, in the order a document would carry them.
 *
 * @returns {{selector: string[], accessibleName: string}[]}
 */
const deckControls = () => [
  { selector: ['webnubs-deck', 'button.flip'], accessibleName: 'Flip' },
  { selector: ['webnubs-deck', 'button.next'], accessibleName: 'Next' },
  { selector: ['webnubs-deck', 'button.previous'], accessibleName: 'Previous' },
];

/**
 * A page with more controls than the cap allows.
 *
 * @param {number} count
 * @returns {{selector: string[], accessibleName: string}[]}
 */
const manyControls = (count) =>
  Array.from({ length: count }, (_unused, at) => ({
    selector: ['webnubs-wide', `button:nth-of-type(${at + 1})`],
    accessibleName: `Control ${at + 1}`,
  }));

/**
 * The walk reduced to the sequence it visited, as comparable values.
 *
 * @param {{states: object[]}} walk
 * @returns {string[]}
 */
const sequenceOf = (walk) => walk.states.map((state) => state.selector.join(''));

describe('the walk reaches post-initial states in document order', () => {
  it('visits one state per focusable, in the order the page reported them', async () => {
    const page = syntheticPage({ focusables: deckControls() });
    /** @type {object[]} */
    const analysed = [];

    const walk = await driveStates(page, {
      seed: '7',
      engine: 'chromium',
      afterState: (state) => analysed.push(state),
    });

    expect(walk.harnessError, 'the walk reported a harness fault it should not have').toBe(
      undefined,
    );
    expect(walk.states.map((state) => state.accessibleName)).toEqual(['Flip', 'Next', 'Previous']);
    expect(walk.states.every((state) => state.activated)).toBe(true);
    expect(walk.capped).toBe(false);
    expect(walk.focusableCount).toBe(3);

    // The caller is handed each state as it is reached, which is what makes a
    // re-analysis per state possible at all. A walk that returned its list only at
    // the end would leave every analysis to happen against the LAST state.
    expect(analysed).toHaveLength(3);
    expect(analysed.map((state) => state.accessibleName)).toEqual(['Flip', 'Next', 'Previous']);
  });

  it('names each state by what was activated: its accessible name and its selector', async () => {
    const page = syntheticPage({ focusables: deckControls() });

    const walk = await driveStates(page, { seed: '7', engine: 'chromium' });

    const [first] = walk.states;
    expect(first.accessibleName).toBe('Flip');
    // THE SEGMENTS ARE CARRIED VERBATIM AND ARE NEVER JOINED INTO A SELECTOR. Each
    // one names a selector inside its own root; the boundary between two of them is
    // a shadow boundary, so a joined string matches nothing.
    expect(first.selector).toStrictEqual(['webnubs-deck', 'button.flip']);
    expect(Array.isArray(first.selector)).toBe(true);

    // A reader has to be able to act on it without reading this module's source.
    expect(first.description).toContain('Flip');
    expect(first.description).toContain('webnubs-deck');
  });
});

describe('the walk is bounded', () => {
  it('stops at the cap and says it was capped', async () => {
    const count = MAX_DRIVEN_STATES + 5;
    const page = syntheticPage({ focusables: manyControls(count) });

    const walk = await driveStates(page, { seed: '7', engine: 'chromium' });

    expect(walk.states).toHaveLength(MAX_DRIVEN_STATES);
    expect(walk.capped).toBe(true);
    expect(walk.focusableCount).toBe(count);
    expect(walk.cap).toBe(MAX_DRIVEN_STATES);
  });

  it('the cap is a bound rather than a default: a page under it is walked whole', async () => {
    const page = syntheticPage({ focusables: manyControls(MAX_DRIVEN_STATES) });

    const walk = await driveStates(page, { seed: '7', engine: 'chromium' });

    expect(walk.states).toHaveLength(MAX_DRIVEN_STATES);
    expect(walk.capped).toBe(false);
  });
});

describe('the walk is seeded and reproducible', () => {
  it('the same seed and page produce the same sequence, not merely the same length', async () => {
    const count = MAX_DRIVEN_STATES + 6;

    for (const engine of ENGINES) {
      const first = await driveStates(syntheticPage({ focusables: manyControls(count) }), {
        seed: 'reproduce-me',
        engine,
      });
      const second = await driveStates(syntheticPage({ focusables: manyControls(count) }), {
        seed: 'reproduce-me',
        engine,
      });

      // FULL SEQUENCES, NOT TWO LENGTHS. Two walks of equal length that visited
      // different controls are exactly the failure a length comparison cannot see,
      // and it is the failure a reported seed exists to rule out.
      expect(sequenceOf(first), `${engine} did not reproduce its own walk`).toStrictEqual(
        sequenceOf(second),
      );
      expect(sequenceOf(first)).toHaveLength(MAX_DRIVEN_STATES);
    }
  });

  it('names the seed and the engine it drew from, so a report can hand them back', async () => {
    const page = syntheticPage({ focusables: deckControls() });

    const walk = await driveStates(page, { seed: 'printed-in-the-report', engine: 'webkit' });

    expect(walk.seed).toBe('printed-in-the-report');
    expect(walk.engine).toBe('webkit');
  });

  it('a different seed may reach a different set of states', async () => {
    // THE ANTI-VACUITY CONTROL. Every assertion above is about determinism, and a
    // selection that always took the first N would satisfy all of them while making
    // the seed a decoration - a widget could then park its defect at the ninth
    // control and never be walked into it on any run.
    const count = MAX_DRIVEN_STATES + 6;
    const sequences = new Set();

    for (const seed of ['1', '2', '3', '4', '5', '6', '7', '8']) {
      const walk = await driveStates(syntheticPage({ focusables: manyControls(count) }), {
        seed,
        engine: 'chromium',
      });
      sequences.add(sequenceOf(walk).join('|'));
    }

    expect(
      sequences.size,
      'every seed walked the identical set of controls, so the seed selects nothing and a ' +
        'control past the cap can never be reached',
    ).toBeGreaterThan(1);
  });

  it('two engines on one seed draw their own streams rather than sharing one', async () => {
    const count = MAX_DRIVEN_STATES + 6;
    const walks = new Map();

    for (const engine of ENGINES) {
      const walk = await driveStates(syntheticPage({ focusables: manyControls(count) }), {
        seed: 'one-seed',
        engine,
      });
      walks.set(engine, sequenceOf(walk).join('|'));
    }

    expect(
      new Set(walks.values()).size,
      'all three engines walked the identical set, so the engine axis of the derivation is ' +
        'not reaching the generator (Pitfall 11)',
    ).toBeGreaterThan(1);
  });
});

describe('the walk survives a page that changes underneath it', () => {
  it('records a focusable that vanished as unreachable and completes the walk', async () => {
    const page = syntheticPage({
      focusables: deckControls(),
      onActivate: (live, target) => {
        // Activating Flip removes Next, which the walk was going to visit. A widget
        // that removes a control on activation is doing something legitimate and the
        // driver must not report it as a suite error.
        if (target.accessibleName !== 'Flip') return;
        const at = live.findIndex((entry) => entry.accessibleName === 'Next');
        if (at !== -1) live.splice(at, 1);
      },
    });

    const walk = await driveStates(page, { seed: '7', engine: 'chromium' });

    // THE WALK COMPLETED. Asserted as a fact about the states rather than by the
    // absence of a throw: a case that only asserted "it did not throw" is satisfied
    // by a walk that returned after one step.
    expect(walk.harnessError).toBe(undefined);
    expect(walk.states).toHaveLength(3);
    expect(walk.states.map((state) => state.accessibleName)).toEqual(['Flip', 'Next', 'Previous']);

    const [flip, next, previous] = walk.states;
    expect(flip.activated).toBe(true);
    expect(flip.unreachable).toBe(undefined);

    // AND THE ELEMENT IT WAS GOING TO VISIT IS RECORDED AS GONE, by name, rather
    // than dropped from the list. A state that silently disappeared would make the
    // walk's own report unfalsifiable.
    expect(next.activated).toBe(false);
    expect(next.unreachable).toEqual(expect.stringContaining('remains'));
    expect(next.description).toContain('Next');

    expect(previous.activated).toBe(true);
  });

  it('a page-side fault is a harness fault and is reported as one rather than as a walk', async () => {
    const page = {
      async evaluate() {
        return { driveError: 'the page-side collector threw' };
      },
    };

    const walk = await driveStates(page, { seed: '7', engine: 'chromium' });

    expect(walk.harnessError).toEqual(expect.stringContaining('the page-side collector threw'));
    expect(walk.states).toStrictEqual([]);
  });
});

describe('the walk never restores the page between activations', () => {
  it('state three follows state two rather than following the initial render', async () => {
    const page = syntheticPage({ focusables: deckControls() });
    /** @type {string[][]} */
    const accumulated = [];

    await driveStates(page, {
      seed: '7',
      engine: 'chromium',
      afterState: (state) => accumulated.push(state.log),
    });

    // THE ACCUMULATION IS THE PROPERTY. A driver that reset between activations
    // would show `['Flip']`, `['Next']`, `['Previous']` - the initial render plus
    // one step, three times over - and would never reach the state a deck is in
    // after a flip and a next, which is the state a fresh mount cannot produce and
    // the one this tier exists to inspect (RESEARCH Open Question 4).
    expect(accumulated).toStrictEqual([['Flip'], ['Flip', 'Next'], ['Flip', 'Next', 'Previous']]);

    // And structurally: one collection, then activations, and nothing else. A
    // navigation or a re-mount between steps would appear here as a fourth verb.
    expect(page.operations).toStrictEqual(['collect', 'activate', 'activate', 'activate']);
  });
});

describe('the walk is defined over one document and ends when that document is replaced', () => {
  // WHY THE CHECK LIVES IN THE DRIVER RATHER THAN IN ITS CALLER. The page side cancels the
  // default action of a link or a form submission, which is where a navigation ordinarily
  // comes from — `tests/drive-navigation.spec.js` executes that half against a real browser.
  // What it cannot reach is a handler that assigns to `location`, which dispatches no
  // cancellable event, or a `submit` inside a shadow root, which never reaches a listener on
  // the window. Those escape prevention, so they are detected: a walk that moved stops
  // there. Left running, it would hand the caller a state to analyse in a document that is
  // not the widget — and would go on clicking controls on a stranger's website.

  it('ends the walk at the activation that moved the page, and names both addresses', async () => {
    const page = syntheticPage({
      focusables: deckControls(),
      onActivate: (_live, target, _log, live) => {
        if (target.accessibleName !== 'Next') return;
        live.address = 'https://en.wiktionary.org/wiki/photosynthesis';
      },
    });

    /** @type {string[]} */
    const offered = [];
    const walk = await driveStates(page, {
      seed: '7',
      engine: 'chromium',
      afterState: (state) => offered.push(state.accessibleName),
    });

    // THE WALK STOPPED THERE. Flip and Next were activated; Previous never was, which is
    // the difference between ending a walk and truncating a report about one.
    expect(walk.states.map((state) => state.accessibleName)).toEqual(['Flip', 'Next']);
    expect(page.operations).toStrictEqual(['collect', 'activate', 'activate']);

    // AND THE CALLER WAS NEVER OFFERED THE STATE THE MOVE PRODUCED. `afterState` is where
    // the caller analyses; calling it after a navigation is precisely how an analysis of the
    // wrong document is folded into a widget's verdict and stamped into its artifact.
    expect(offered).toStrictEqual(['Flip']);

    expect(walk.navigatedAway).toEqual(expect.stringContaining('en.wiktionary.org'));
    expect(walk.navigatedAway).toEqual(expect.stringContaining('Next'));
    expect(walk.harnessError).toBe(undefined);
  });

  it('a page that never moves is walked to the end, so the check above is not the walk ending', async () => {
    // ANTI-VACUITY. Every assertion in the case above is satisfied by a driver that stopped
    // after two states for any reason at all.
    const page = syntheticPage({ focusables: deckControls() });

    /** @type {string[]} */
    const offered = [];
    const walk = await driveStates(page, {
      seed: '7',
      engine: 'chromium',
      afterState: (state) => offered.push(state.accessibleName),
    });

    expect(walk.navigatedAway).toBe(undefined);
    expect(offered).toStrictEqual(['Flip', 'Next', 'Previous']);
  });

  it('a page with no address at all is walked to the end rather than treated as moved', async () => {
    // A `page` WITHOUT `url()` IS A PAGE THIS MODULE STILL DRIVES. Every crossing goes
    // through `evaluate`, which is what makes a one-method stub a complete page here; a
    // guard that made a second method mandatory would narrow the module's own contract in
    // order to check something about the first.
    const page = syntheticPage({ focusables: deckControls() });
    delete page.url;

    const walk = await driveStates(page, { seed: '7', engine: 'chromium' });

    expect(walk.navigatedAway).toBe(undefined);
    expect(walk.states.map((state) => state.accessibleName)).toEqual(['Flip', 'Next', 'Previous']);
  });
});
