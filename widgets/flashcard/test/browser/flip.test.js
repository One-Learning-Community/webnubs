// The race between a timer and a transition, at three moments on one path and at one on the
// other — plus the two structural facts that would pass today and catch the refactor.
//
// WHY THIS FILE EARNS THE BROWSER COST, AND IT IS NOT THE USUAL REASON. Almost every other
// browser test in this repository is here because the DOM is the subject. This one is here
// because TIME is: the whole behaviour under test is the relationship between a `setTimeout`
// the widget owns and a CSS transition the engine owns, and neither an approximated DOM nor a
// faked clock has the second one at all. `flip.js` deliberately shipped with no test
// of its own for exactly this reason — a node-tier test with a hand-stubbed computed style
// would have asserted the stub — and left the behavioural proof here.
//
// ── THE ASSERTIONS READ THE `inert` ATTRIBUTE AND NEVER THE PROPERTY ──
//
// `inert` reflects, so the IDL property and the attribute normally agree, and that agreement is
// exactly what makes the property assertion look equivalent and be worse. The analysis engine
// the accessibility tier runs reads the ATTRIBUTE: its focus-disabled check walks for a node
// carrying `inert` or having an inert ancestor. A widget that set inertness through a
// non-reflecting path — a property assignment on a class that shadowed the accessor, a
// framework binding that chose the property over the attribute, `Object.defineProperty` on the
// instance — would behave inertly to a click, satisfy a property assertion, and leave the
// attribute absent. That is a passing widget and a failing gate for one tree, and the
// `?inert=` boolean-attribute binding plus `styles.css`'s `.card.card--static .face[inert]`
// selector are two independent consumers of the attribute's presence. Neither can see a
// property. Do not "simplify" these into a property read — and note that the check which says
// so is `test/flip-guards.test.js`, a scan over this file's RAW source for the property form,
// so naming that form here in prose would satisfy the very check this paragraph exists to
// explain. That file holds the element's own binding to the same rule, and has been seen to
// fail against both halves.
//
// ── THREE MOMENTS, NOT ONE ──
//
// `F-6` requires the swap asserted before activation, after the midpoint and after completion,
// because there is exactly one window in which the accessibility state and the screen can
// disagree and it is bounded by the first two. A test written against the end state alone
// passes against a widget that swaps at `t=0`, which exposes the back face to a screen reader
// for half the animation while the front is still painted. A test written against the
// activation alone passes against a widget that never swaps at all.
//
// ── NOTHING HERE IS STUBBED, AND NO DURATION IS WRITTEN DOWN ──
//
// The element is real, the transition is real, and every wait is derived from
// `resolveFlipDurationMs` reading the page the widget reads. A hard-coded delay in this file
// would be the second copy of the number that `flip.js` exists to prevent, arriving in the one
// place that is supposed to catch it.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import enCatalog from '../../src/messages/en.json' with { type: 'json' };
import { cancelPendingSwap, pendingSwap, resolveFlipDurationMs } from '../../src/flip.js';
import {
  all,
  mountWithMotion,
  one,
  recordingHost,
  revealedTextDeck,
  threeCardDeck,
} from './fixture.js';

let host = null;
const mounted = [];

/** @param {HTMLElement} element */
function track(element) {
  mounted.push(element);
  return element;
}

beforeEach(() => {
  host = recordingHost();
});

afterEach(() => {
  host?.detach();
  host = null;
  while (mounted.length > 0) mounted.pop().remove();
});

/** How long a poll may run before the environment, rather than the widget, is the problem. */
const POLL_CEILING_MS = 3000;

/** @param {number} ms */
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Watch the rotation container's own two transition outcomes.
 *
 * Filtered on `event.target` and `propertyName` for the same reason `attachFlipReconcilers`
 * filters: transition events bubble, and the flip control's colour fade is a transition on a
 * descendant of the same subtree.
 *
 * @param {HTMLElement} card
 * @returns {{end: number, cancel: number}}
 */
function watchTransition(card) {
  const seen = { end: 0, cancel: 0 };
  /** @param {TransitionEvent} event */
  const record = (event, key) => {
    if (event.target !== card) return;
    if (event.propertyName !== 'transform') return;
    seen[key] += 1;
  };
  card.addEventListener('transitionend', (event) => record(event, 'end'));
  card.addEventListener('transitioncancel', (event) => record(event, 'cancel'));
  return seen;
}

/**
 * Run until a condition holds, or until the environment has clearly stopped running timers.
 *
 * A POLL RATHER THAN A SLEEP OF HALF THE DURATION. The moment being waited for is "the
 * midpoint timer has fired", and the honest way to wait for it is to watch the window
 * `pendingSwap` publishes rather than to write down a delay that would have to agree with a
 * number this file is forbidden to contain.
 *
 * @param {() => boolean} condition
 * @returns {Promise<number>} Milliseconds actually waited.
 */
async function until(condition) {
  const start = performance.now();
  while (!condition()) {
    if (performance.now() - start > POLL_CEILING_MS) {
      throw new Error('until: the condition never held; the browser is not running the flip');
    }
    await wait(2);
  }
  return performance.now() - start;
}

/**
 * Wait until the rotation is genuinely running, in two stages, and both are load-bearing.
 *
 * A TRANSITION THAT HAS BEEN CREATED IS NOT A TRANSITION THAT IS RUNNING, and withdrawing the
 * property from one that has not started yet cancels nothing and fires nothing — measured: an
 * interrupt issued on the first poll after the class landed produced neither outcome event and
 * hung the wait. Stage one waits for a transform to exist at all; stage two waits for it to
 * have MOVED since, which is the only observation that says a frame of the animation has been
 * produced.
 *
 * @param {HTMLElement} card
 * @returns {Promise<void>}
 */
async function rotationUnderway(card) {
  await until(() => getComputedStyle(card).transform !== 'none');
  const first = getComputedStyle(card).transform;
  await until(() => getComputedStyle(card).transform !== first);
}

/**
 * Interrupt a running rotation the way a restyle does, and wait for the engine to say so.
 *
 * `transitioncancel` IS NOT REACHABLE BY FLIPPING TWICE. Chromium reverses a running transform
 * transition rather than cancelling it — measured, and it is why this helper exists instead of
 * a second click. Withdrawing `transform` from the element's transition list is one of the
 * causes `flip.js`'s header names ("a stylesheet change, the element being restyled"), it
 * leaves the element rendered rather than removing it, and it fires the event the reconciler
 * is wired to.
 *
 * @param {HTMLElement} card
 * @param {{end: number, cancel: number}} seen
 * @returns {Promise<void>}
 */
async function interruptTransition(card, seen) {
  card.style.transitionProperty = 'none';
  await until(() => seen.cancel > 0 || seen.end > 0);
  card.style.removeProperty('transition-property');
}

describe('inert-swap-animated', () => {
  it('has the front face live and the back face inert and hidden before activation', async () => {
    const element = track(await mountWithMotion(threeCardDeck(), false));
    const front = one(element, '.face--front');
    const back = one(element, '.face--back');

    // THE ATTRIBUTE, NEVER THE PROPERTY. See this file's header: the analysis engine reads the
    // attribute, so a widget that set inertness through a non-reflecting path would satisfy a
    // property assertion and fail the gate on the same tree.
    expect(front.hasAttribute('inert')).toBe(false);
    expect(back.hasAttribute('inert')).toBe(true);
    expect(front.getAttribute('aria-hidden')).toBeNull();
    expect(back.getAttribute('aria-hidden')).toBe('true');
    expect(one(element, 'button.flip').textContent.trim()).toBe('Show back');
  });

  it('names the next side in the activation task, before the faces swap', async () => {
    const element = track(await mountWithMotion(threeCardDeck(), false));
    const card = one(element, '.card');
    const front = one(element, '.face--front');
    const back = one(element, '.face--back');
    const flip = one(element, 'button.flip');

    expect(resolveFlipDurationMs(card)).toBeGreaterThan(0);

    // NOT AWAITED, AND THAT IS THE ASSERTION. `F-1` makes the expanded state the state of the
    // learner's REQUEST, so it must be readable in the DOM the moment the request is made —
    // one microtask later is invisible in every manual test and is precisely the gap where a
    // screen reader reads the old value.
    flip.click();

    expect(flip.textContent.trim()).toBe('Show front');
    expect(card.classList.contains('card--flipped')).toBe(true);
    expect(front.hasAttribute('inert')).toBe(false);
    expect(back.hasAttribute('inert')).toBe(true);
    expect(pendingSwap(card)).toEqual({ pending: true, target: 'back' });
  });

  it('swaps the inert attribute at the midpoint, while the rotation is still running', async () => {
    const element = track(await mountWithMotion(threeCardDeck(), false));
    const card = one(element, '.card');
    const front = one(element, '.face--front');
    const back = one(element, '.face--back');
    const seen = watchTransition(card);

    one(element, 'button.flip').click();
    await until(() => !pendingSwap(card).pending);

    expect(front.hasAttribute('inert')).toBe(true);
    expect(back.hasAttribute('inert')).toBe(false);
    expect(front.getAttribute('aria-hidden')).toBe('true');
    expect(back.getAttribute('aria-hidden')).toBeNull();

    // THE MOMENT IS DISTINCT FROM THE NEXT ONE, and this is what says so. The swap landed
    // while the transition was still running, which is the whole of `F-2`: the midpoint is
    // when `backface-visibility` changes which face is painted, so it is the only moment at
    // which the accessibility state and the screen agree.
    expect(seen.end).toBe(0);
    expect(seen.cancel).toBe(0);
  });

  it('holds the swap through completion and leaves no timer pending', async () => {
    const element = track(await mountWithMotion(threeCardDeck(), false));
    const card = one(element, '.card');
    const front = one(element, '.face--front');
    const back = one(element, '.face--back');
    const seen = watchTransition(card);

    one(element, 'button.flip').click();
    await until(() => seen.end > 0 || seen.cancel > 0);

    expect(seen.end).toBe(1);
    expect(front.hasAttribute('inert')).toBe(true);
    expect(back.hasAttribute('inert')).toBe(false);
    expect(pendingSwap(card).pending).toBe(false);
  });

  it('keeps both faces in the DOM in both states', async () => {
    // `D-13`. The face that is not showing is inert, not absent: removing it would make the
    // card's block size jump on every flip, and it would make the answer unreachable to a
    // learner reading the tree rather than looking at it.
    const element = track(await mountWithMotion(threeCardDeck(), false));
    const card = one(element, '.card');

    expect(all(element, '.face')).toHaveLength(2);

    one(element, 'button.flip').click();
    await until(() => !pendingSwap(card).pending);

    expect(all(element, '.face')).toHaveLength(2);
    expect(one(element, '.face--front')).not.toBeNull();
    expect(one(element, '.face--back')).not.toBeNull();
  });

  it('keeps the flip control outside both faces, by DOM ancestry', async () => {
    // `G-1`, AND IT PASSES TODAY ON PURPOSE. The assertion exists for the refactor that tidies
    // the control inside the card "so it turns with it": name-from-contents would then make the
    // control's accessible name the entire answer text, which is the unbounded announcement the
    // whole announcement design exists to prevent, arriving through the name computation
    // instead. Ancestry is the subject because that is the thing such a refactor changes.
    const element = track(await mountWithMotion(revealedTextDeck(), false));
    const flip = one(element, 'button.flip');
    const front = one(element, '.face--front');
    const back = one(element, '.face--back');

    expect(front.contains(flip)).toBe(false);
    expect(back.contains(flip)).toBe(false);
    expect(flip.contains(front)).toBe(false);
    expect(flip.contains(back)).toBe(false);
    expect(one(element, '.card').contains(flip)).toBe(false);
  });

  it('names the flip control for the next side, and never with card text', async () => {
    // `G-2`, and `C-5` as revised in the widget polish (2026-12-14): the name says what the
    // control does next ("Show back", then "Show front") and the expanded state is gone, so there
    // is one channel and nothing to contradict it. It still never carries card text.
    const element = track(await mountWithMotion(revealedTextDeck(), false));
    const card = one(element, '.card');
    const flip = one(element, 'button.flip');
    const label = enCatalog['flashcard.flip.show.back'];

    // No hidden name to diverge from the visible one: the accessible name is computed from
    // contents, so the visible text IS the name.
    expect(flip.getAttribute('aria-label')).toBeNull();
    expect(flip.getAttribute('aria-labelledby')).toBeNull();
    expect(flip.textContent.trim()).toBe(label);

    flip.click();
    await until(() => !pendingSwap(card).pending);

    expect(flip.textContent.trim()).toBe(enCatalog['flashcard.flip.show.front']);
    expect(flip.textContent).not.toContain('zarquon');
    expect(flip.textContent).not.toContain('What is the marker?');
  });
});

describe('inert-swap-reduced', () => {
  it('changes the flip label, the visible face and the inert attribute in one task', async () => {
    // CRITERION 2 OF THIS PHASE, FIRST HALF: the swap is SYNCHRONOUS, and that is a different
    // path rather than the same path with a zero delay — `setTimeout(fn, 0)` is still a task
    // boundary, and this assertion would fail against one.
    const element = track(await mountWithMotion(threeCardDeck(), true));
    const card = one(element, '.card');
    const front = one(element, '.face--front');
    const back = one(element, '.face--back');
    const flip = one(element, 'button.flip');

    expect(resolveFlipDurationMs(card)).toBe(0);
    expect(card.classList.contains('card--static')).toBe(true);
    expect(pendingSwap(card).pending).toBe(false);

    flip.click();

    expect(flip.textContent.trim()).toBe('Show front');
    expect(front.hasAttribute('inert')).toBe(true);
    expect(back.hasAttribute('inert')).toBe(false);
    expect(front.getAttribute('aria-hidden')).toBe('true');
    expect(back.getAttribute('aria-hidden')).toBeNull();

    // NO TIMER WAS EVER SET. The three moments of the animated path collapse into one here,
    // and the honest way to say "collapse" is that the window `pendingSwap` publishes never
    // opened at all.
    expect(pendingSwap(card).pending).toBe(false);
    await wait(50);
    expect(pendingSwap(card).pending).toBe(false);
  });

  it('applies no rotation transform to the card at any point', async () => {
    // `A-18`, AND THE DISTINCTION IS NOT PEDANTRY. The requirement is that the rotation is not
    // applied AT ALL, rather than applied over zero duration: a zero-duration rotation still
    // produces a repaint at a transformed position on some engines, which is the flicker a
    // learner who asked for no motion asked not to see. `none` is the computed value that says
    // no transform was applied; a matrix — even the identity — says one was.
    const element = track(await mountWithMotion(threeCardDeck(), true));
    const card = one(element, '.card');
    const flip = one(element, 'button.flip');

    expect(getComputedStyle(card).transform).toBe('none');

    flip.click();
    expect(getComputedStyle(card).transform).toBe('none');

    await wait(50);
    expect(getComputedStyle(card).transform).toBe('none');

    flip.click();
    await wait(50);
    expect(getComputedStyle(card).transform).toBe('none');
  });

  it('still flips: the visible face, the face label and the announcement all change', async () => {
    // CRITERION 2, SECOND HALF, AND IT IS THE HALF THAT IS EASY TO LOSE. Removing the animation
    // is trivial; removing it without removing the flip is the requirement. Under
    // `card--static` the face that is not showing is hidden by `visibility` instead of by a
    // backface, so "which face a learner can see" is a computed style rather than a class.
    const element = track(await mountWithMotion(threeCardDeck(), true));
    const front = one(element, '.face--front');
    const back = one(element, '.face--back');
    const flip = one(element, 'button.flip');

    expect(getComputedStyle(front).visibility).toBe('visible');
    expect(getComputedStyle(back).visibility).toBe('hidden');
    expect(one(element, '.face:not([inert]) .face-label').textContent.trim()).toBe(
      enCatalog['flashcard.face.front'],
    );
    expect(host.announcements).toHaveLength(0);

    flip.click();

    expect(getComputedStyle(front).visibility).toBe('hidden');
    expect(getComputedStyle(back).visibility).toBe('visible');
    expect(one(element, '.face:not([inert]) .face-label').textContent.trim()).toBe(
      enCatalog['flashcard.face.back'],
    );
    expect(host.announcements).toHaveLength(1);
    expect(host.announcements[0]).toBe('Back, card 1 of 3');
  });
});

describe('inert-swap-cancelled', () => {
  it('lands the correct face inert when the transition is cancelled mid-flight', async () => {
    // `F-4`. THE TIMER IS AN OPTIMISATION OF *WHEN*; THE HANDLER IS THE GUARANTEE OF *WHAT*.
    // The timer is cancelled here before it can fire, so the only thing left that can land the
    // accessibility state is the unconditional reconciler on the transition's own outcome — and
    // it must run on the CANCEL outcome as well as the end one, because an interrupted
    // transition never fires the end event at all.
    const element = track(await mountWithMotion(threeCardDeck(), false));
    const card = one(element, '.card');
    const front = one(element, '.face--front');
    const back = one(element, '.face--back');
    const seen = watchTransition(card);

    one(element, 'button.flip').click();
    await rotationUnderway(card);

    expect(cancelPendingSwap(card)).toBe(true);
    expect(pendingSwap(card).pending).toBe(false);
    expect(front.hasAttribute('inert')).toBe(false);

    await interruptTransition(card, seen);

    expect(seen.cancel).toBe(1);
    expect(seen.end).toBe(0);
    expect(front.hasAttribute('inert')).toBe(true);
    expect(back.hasAttribute('inert')).toBe(false);
  });

  it('leaves exactly one timer pending across two activations and lands the right face', async () => {
    // `F-5`. A queued second timer would let a learner who flips four times fast land on the
    // face the third activation asked for — a defect whose only symptom is an accessibility
    // tree describing the wrong side of a card nobody is looking at any more.
    const element = track(await mountWithMotion(threeCardDeck(), false));
    const card = one(element, '.card');
    const front = one(element, '.face--front');
    const back = one(element, '.face--back');
    const flip = one(element, 'button.flip');

    flip.click();
    expect(pendingSwap(card)).toEqual({ pending: true, target: 'back' });

    flip.click();
    expect(pendingSwap(card)).toEqual({ pending: true, target: 'front' });
    expect(flip.textContent.trim()).toBe('Show back');

    await until(() => !pendingSwap(card).pending);

    expect(front.hasAttribute('inert')).toBe(false);
    expect(back.hasAttribute('inert')).toBe(true);
  });

  it('cancels a pending swap on disconnection and writes nothing to the detached tree', async () => {
    // `F-5`, THE OTHER HALF. A timer that outlives its element wakes up and writes to a tree
    // nothing is rendering: nobody sees it, and the write cannot be observed to have gone
    // wrong. The assertion is therefore both directions — the timer is gone, AND the state it
    // would have written is absent from the detached root a full flip later.
    const element = track(await mountWithMotion(threeCardDeck(), false));
    const card = one(element, '.card');
    const front = one(element, '.face--front');
    const raised = [];
    const onError = (event) => raised.push(event.message);
    window.addEventListener('error', onError);

    one(element, 'button.flip').click();
    expect(pendingSwap(card).pending).toBe(true);

    element.remove();
    expect(pendingSwap(card).pending).toBe(false);

    await wait(500);

    expect(front.hasAttribute('inert')).toBe(false);
    expect(raised).toEqual([]);
    window.removeEventListener('error', onError);
  });
});

// ── The authored text on a face is built once, and a link in it survives a re-render ──
//
// A face's Markdown is memoised per card and face, so flipping, moving between cards and a
// pushed preference change never re-create the node of text that did not change. A recreated
// node would drop the focus of a learner who has tabbed to a link in the back face.

const linkedDeck = () => ({
  cards: [
    {
      id: 'linked-1',
      front: 'What is **bold** here?',
      back: 'Read [the docs](https://example.org/docs) first.',
    },
    { id: 'linked-2', front: 'Second prompt', back: 'Second answer' },
  ],
});

describe('authored text on a face', () => {
  it('keeps the node of each face across a flip and a pushed preference change', async () => {
    const element = track(await mountWithMotion(linkedDeck(), true));
    const strong = one(element, '.face--front strong');
    const link = one(element, '.face--back a');
    expect(strong).not.toBeNull();
    expect(link).not.toBeNull();

    one(element, 'button.flip').click();
    await element.updateComplete;
    expect(one(element, '.face--front strong')).toBe(strong);
    expect(one(element, '.face--back a')).toBe(link);

    element.contrast = 'more';
    await element.updateComplete;
    expect(one(element, '.face--front strong')).toBe(strong);
    expect(one(element, '.face--back a')).toBe(link);

    // Moving to the next card shows that card's own text, in new nodes.
    one(element, 'button.next').click();
    await element.updateComplete;
    expect(one(element, '.face--front').textContent).toContain('Second prompt');
    expect(one(element, '.face--front strong')).toBeNull();
  });

  it('keeps a focused link in the back face when reduced motion changes after the swap', async () => {
    const element = track(await mountWithMotion(linkedDeck(), false));
    const card = one(element, '.card');
    one(element, 'button.flip').click();
    await until(() => !pendingSwap(card).pending);

    const link = one(element, '.face--back a');
    link.focus();
    expect(element.renderRoot.activeElement).toBe(link);

    element.reducedMotion = true;
    await element.updateComplete;
    expect(one(element, '.face--back a')).toBe(link);
    expect(element.renderRoot.activeElement).toBe(link);
  });

  it('keeps the back face link when reduced motion changes in the middle of the flip', async () => {
    const element = track(await mountWithMotion(linkedDeck(), false));
    const link = one(element, '.face--back a');

    one(element, 'button.flip').click();
    element.reducedMotion = true;
    await element.updateComplete;
    await until(() => !pendingSwap(one(element, '.card')).pending);

    expect(one(element, '.face--back a')).toBe(link);
    expect(one(element, '.face--back').hasAttribute('inert')).toBe(false);
    link.focus();
    expect(element.renderRoot.activeElement).toBe(link);
  });
});
