// The keys this container does not take, and the two stops that are its whole tab surface.
//
// ── WHY A TEST FILE FOR AN ABSENCE, AND WHY IT EARNS THE BROWSER COST ──
//
// Every other keyboard file in this line asserts what a widget DOES with a key. This one asserts
// that a widget does nothing with eight of them, which is a harder claim to keep true than to
// make: nothing here fails if somebody adds an arrow-key shortcut next year, unless something
// looks. And it cannot be looked at anywhere but a real engine. A synthesised event in a
// simulated DOM is dispatched by the test, so its default action is the test's fiction; the
// question `A11Y-029` frames — did the widget prevent a default the platform had attached — has
// no meaning outside a browser that attached one.
//
// ── WHAT IS AT STAKE IS NOT THIS WIDGET (UI-SPEC KB-3, REASON 3) ──
//
// The slot holds a THIRD-PARTY widget with its own keyboard surface. A container that bound the
// Right arrow to `next step` would take that key from every child it will ever hold — including
// an MCQ, whose single-answer pattern `A11Y-013` REQUIRES to move between options with the
// arrow keys. The child would become non-conformant through no act of its own, and the author
// who composed the two would have no way to see it coming. No earlier widget in this line has
// ever been in a position to do that to another widget.
//
// ── AND A MEASUREMENT RESTS ON THESE THREE CASES ──
//
// The UI-SPEC measured that no fourth `07-accessibility.md` keyboard pattern is owed for this
// stepper, and the measurement holds only while KB-1 (two tab stops, nothing else focusable),
// KB-2 (the position line is not interactive) and KB-3 (no key acted on, no default prevented)
// all hold. Breaking any of the three reopens the question and owes a specification minor.
// `src/index.js`'s header carries the argument; this file is the part that would go red.
//
// ── THE EIGHT KEYS ARE ASSERTED ONE AT A TIME, ON PURPOSE ──
//
// A loop over an array is one test whose failure names the array. Eight named cases cost eight
// lines and tell whoever broke it WHICH key stopped being the learner's — which is the whole
// content of the report, because the eight keys are not interchangeable: PageDown belongs to the
// page, End belongs to the reading cursor, and the arrows belong to whatever is in the slot.
//
// ── TWO DELIVERY MECHANISMS, AND NEITHER ALONE IS ENOUGH ──
//
// `userEvent.keyboard` presses through Playwright's own keyboard, so the browser dispatches the
// event with its real default action attached — that is the only delivery that can show a key
// doing nothing to this widget while still doing its ordinary job. But a real press gives the
// test no handle on the event object, so it cannot answer "was `defaultPrevented` set". A
// synthesised cancelable event does give that handle. Both are used, for the halves each can
// see, and the file says which is which at every case.

import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import {
  boot,
  containerElement,
  containerEnvelope,
  settle,
  teardown,
} from './fixture.js';

import containerSource from '../../src/index.js?raw';

afterEach(teardown);

/**
 * The eight keys a stepper is most likely to claim, named individually.
 *
 * NOT A CONFIGURATION AND NOT AN INVITATION. This is the candidate sweep `A11Y-029`'s rationale
 * describes — "an assertion can sweep a candidate set wider than any one widget's answer" — and
 * the expected answer for every member is the same: this container claims none of them.
 */
const ARROW_LEFT = 'ArrowLeft';
const ARROW_RIGHT = 'ArrowRight';
const ARROW_UP = 'ArrowUp';
const ARROW_DOWN = 'ArrowDown';
const HOME = 'Home';
const END = 'End';
const PAGE_UP = 'PageUp';
const PAGE_DOWN = 'PageDown';

/** The container's two controls, by the parts the contract names. */
const control = (container, which) => container.renderRoot.querySelector(`[part="${which}"]`);

/** The deepest focused node, across every open shadow root on the way down. */
function deepActive() {
  let node = document.activeElement;
  while (node?.shadowRoot?.activeElement != null) node = node.shadowRoot.activeElement;
  return node;
}

/**
 * Every write to the host's one live region, so a key that moved nothing can be shown to have
 * announced nothing either.
 *
 * A container that acted on a key and then declined the move would still ANNOUNCE the refusal —
 * `A11Y-029`'s rationale is explicit that refusing is a form of acting — so a case that only
 * checked the step number would pass against exactly the implementation this file exists to
 * catch.
 *
 * @param {any} viewer
 * @returns {string[]}
 */
function announcements(viewer) {
  /** @type {string[]} */
  const said = [];
  viewer.internals.announcer.onWrite((text) => {
    if (text !== '') said.push(text);
  });
  return said;
}

/**
 * Boot one container and give back the pieces every case below needs.
 *
 * @returns {Promise<{container: any, said: string[], root: HTMLElement}>}
 */
async function stepper() {
  const { root, viewer } = await boot(containerEnvelope());
  const container = containerElement(root);
  const said = announcements(viewer);
  return { container, said, root };
}

/**
 * Deliver one key through the real engine to three places in turn: the container element, then
 * each of its two controls with focus on it.
 *
 * THREE DELIVERIES RATHER THAN ONE, because a listener on the container and a listener on a
 * control are different mistakes and a test that only pressed at one of them would miss the
 * other. Focus is moved to each control first, since a key press goes to what has focus.
 *
 * @param {any} container
 * @param {string} key
 * @returns {Promise<void>}
 */
async function pressEverywhere(container, key) {
  container.renderRoot.getElementById('step-heading').focus();
  await userEvent.keyboard(`{${key}}`);

  control(container, 'previous').focus();
  await userEvent.keyboard(`{${key}}`);

  control(container, 'next').focus();
  await userEvent.keyboard(`{${key}}`);

  await settle();
}

/**
 * Dispatch one CANCELABLE key event at the container and at each control, and report whether
 * anything cancelled it.
 *
 * `cancelable: true` and `composed: true` because a listener that cancelled would do so on an
 * event that crossed the shadow boundary, which is the shape a real press has.
 *
 * @param {any} container
 * @param {string} key
 * @returns {boolean[]} One entry per target, in delivery order.
 */
function cancellationsFor(container, key) {
  const targets = [container, control(container, 'previous'), control(container, 'next')];
  return targets.map((target) => {
    const event = new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      composed: true,
    });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  });
}

describe('container-no-keyboard-interception', () => {
  it('container-no-keyboard-interception has no key handler in its source at all (KB-3)', () => {
    // ── THE SOURCE HALF, AND IT IS NOT A SUBSTITUTE FOR THE BEHAVIOURAL HALF ──
    //
    // The behavioural cases below can only see the code paths they happen to drive; this sees
    // every line, including a handler attached on a branch no test reaches. It cannot see a
    // handler composed from a variable or attached through a computed name, which is what the
    // behavioural cases are for. Deleting either loses something — the same division
    // `widgets/ordering/test/browser/notices.test.js` states for the live-region check.
    //
    // COMMENTS ARE STRIPPED FIRST, because prose about a rule is not an instance of it. The
    // container's header nonetheless declines to spell these tokens even in comments, so this
    // scan would pass over the raw text too; the stripping is here so that it keeps passing if
    // a later reader decides the header should name them after all.
    const code = containerSource.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/.*$/gm, ' ');

    for (const forbidden of ['keydown', 'keyup', 'keypress', 'preventDefault', 'KeyboardEvent']) {
      expect(code).not.toContain(forbidden);
    }
    // `.key ===` and `.code ===` are the two comparisons a handler makes once it has an event.
    // The bare word `key` is deliberately NOT swept: `describeStep` and `isMissing` take a catalog
    // key by that name, and a scan that flagged a comparison on it would be a scan somebody
    // turns off.
    expect(code).not.toMatch(/\.key\s*[=!]==/);
    expect(code).not.toMatch(/\.code\s*[=!]==/);
    expect(code).not.toContain('keyCode');

    // ANTI-VACUITY. A comment-stripper with an over-greedy pattern could return an empty string
    // and satisfy every assertion above.
    expect(code).toContain('renderControls');
    // The module is smaller since the catalog lookup moved into the base; the bound is still
    // far above what an over-greedy stripper would leave.
    expect(code.length).toBeGreaterThan(5000);
  });

  it('container-no-keyboard-interception has exactly two tab stops in its own root (KB-1)', async () => {
    // ── THE FULL TRAVERSAL, RECORDED RATHER THAN SAMPLED ──
    //
    // Tab is pressed from an anchor placed before the viewer's root and every landing is
    // recorded until focus leaves the container's root. The claim is about what the traversal
    // VISITS, so a case that focused the two controls directly and checked they can hold focus
    // would be asserting something else entirely.
    const { container, root } = await stepper();

    const anchor = document.createElement('button');
    anchor.type = 'button';
    anchor.textContent = 'a control before the container';
    root.before(anchor);
    anchor.focus();

    /** @type {Element[]} */
    const inRoot = [];
    for (let press = 0; press < 4; press += 1) {
      await userEvent.keyboard('{Tab}');
      const landed = deepActive();
      if (container.renderRoot.contains(landed)) inRoot.push(landed);
    }
    anchor.remove();

    // TWO STOPS, IN AUTHORED ORDER, AND NOTHING ELSE.
    expect(inRoot).toEqual([control(container, 'previous'), control(container, 'next')]);
    expect(inRoot[0].textContent.trim()).toBe('Previous step');
    expect(inRoot[1].textContent.trim()).toBe('Next step');
  });

  it('container-no-keyboard-interception never visits the step heading, which is programmatic-only (KB-1)', async () => {
    // THE HEADING IS FOCUSABLE AND IS NOT A TAB STOP, AND BOTH HALVES ARE ASSERTED. It carries
    // `tabindex="-1"` so FD-3's terminal focus candidate exists; a heading that had become a tab
    // stop would put a paragraph in the learner's Tab sequence between the content and the
    // controls, and a heading that had stopped being focusable would break the focus chain
    // silently. One assertion alone permits the other failure.
    const { container, root } = await stepper();
    const heading = container.renderRoot.getElementById('step-heading');

    const anchor = document.createElement('button');
    anchor.type = 'button';
    anchor.textContent = 'a control before the container';
    root.before(anchor);
    anchor.focus();

    const visited = [];
    for (let press = 0; press < 4; press += 1) {
      await userEvent.keyboard('{Tab}');
      visited.push(deepActive());
    }
    anchor.remove();

    expect(heading.getAttribute('tabindex')).toBe('-1');
    expect(visited).not.toContain(heading);

    // AND IT REALLY TAKES FOCUS WHEN ASKED, so the absence above is about the tab order rather
    // than about an element nothing can focus.
    heading.focus();
    expect(container.renderRoot.activeElement).toBe(heading);
  });

  it('container-no-keyboard-interception ignores Arrow Left', async () => {
    const { container, said } = await stepper();
    await pressEverywhere(container, ARROW_LEFT);
    expect(container.currentStep).toBe(0);
    expect(said).toEqual([]);
  });

  it('container-no-keyboard-interception ignores Arrow Right', async () => {
    // THE ONE AN IMPLEMENTER WOULD BIND FIRST, and the one an MCQ in the slot needs most.
    const { container, said } = await stepper();
    await pressEverywhere(container, ARROW_RIGHT);
    expect(container.currentStep).toBe(0);
    expect(said).toEqual([]);
  });

  it('container-no-keyboard-interception ignores Arrow Up', async () => {
    const { container, said } = await stepper();
    await pressEverywhere(container, ARROW_UP);
    expect(container.currentStep).toBe(0);
    expect(said).toEqual([]);
  });

  it('container-no-keyboard-interception ignores Arrow Down', async () => {
    const { container, said } = await stepper();
    await pressEverywhere(container, ARROW_DOWN);
    expect(container.currentStep).toBe(0);
    expect(said).toEqual([]);
  });

  it('container-no-keyboard-interception ignores Home', async () => {
    // Home and End are the reading cursor's, which is `A11Y-018`'s rationale exactly: taking
    // them over breaks reading navigation to provide movement the learner already has.
    const { container, said } = await stepper();
    await pressEverywhere(container, HOME);
    expect(container.currentStep).toBe(0);
    expect(said).toEqual([]);
  });

  it('container-no-keyboard-interception ignores End', async () => {
    // The obvious binding for "go to the last step", and the one that would silently stop a
    // learner reaching the end of the child's own content.
    const { container, said } = await stepper();
    await pressEverywhere(container, END);
    expect(container.currentStep).toBe(0);
    expect(said).toEqual([]);
  });

  it('container-no-keyboard-interception ignores PageUp', async () => {
    const { container, said } = await stepper();
    await pressEverywhere(container, PAGE_UP);
    expect(container.currentStep).toBe(0);
    expect(said).toEqual([]);
  });

  it('container-no-keyboard-interception ignores PageDown', async () => {
    // The page's own key, measured across three engines as a page scroll. A
    // container that bound it would move the step AND leave the page scrolling underneath.
    const { container, said } = await stepper();
    await pressEverywhere(container, PAGE_DOWN);
    expect(container.currentStep).toBe(0);
    expect(said).toEqual([]);
  });

  it('container-no-keyboard-interception cancels the default action of nothing (A11Y-029)', async () => {
    // ── THE HALF A REAL PRESS CANNOT SEE ──
    //
    // A cancelable event is dispatched at the container and at each control for each of the
    // eight keys — twenty-four events — and every one must come back uncancelled. Prevention
    // without action is the direction `A11Y-029`'s rationale calls "takes keys away from the
    // learner's assistive technology", and it is completely invisible to a case that only
    // checks the step number, because a widget that cancels and does nothing else changes
    // nothing this widget renders.
    const { container, said } = await stepper();
    const keys = [ARROW_LEFT, ARROW_RIGHT, ARROW_UP, ARROW_DOWN, HOME, END, PAGE_UP, PAGE_DOWN];

    /** @type {Array<[string, boolean[]]>} */
    const results = keys.map((key) => [key, cancellationsFor(container, key)]);
    await settle();

    for (const [key, cancelled] of results) {
      expect(cancelled, `${key} was cancelled by the container`).toEqual([false, false, false]);
    }
    expect(results).toHaveLength(8);
    expect(container.currentStep).toBe(0);
    expect(said).toEqual([]);
  });

  it('container-no-keyboard-interception moves on Enter and Space because the platform does, not because it does', async () => {
    // ── THE POSITIVE CASE, AND IT IS WHAT MAKES THE EIGHT NEGATIVES MEAN ANYTHING ──
    //
    // Eight keys doing nothing would also be the report from a container nobody wired up, a
    // fixture that never booted, or a page where focus was elsewhere the whole time. Enter and
    // Space arriving at the same controls through the same delivery, and moving the step, is
    // what rules all three out.
    //
    // AND THE MOVE IS THE PLATFORM'S. `<button>` activates on both keys with no code from this
    // widget; the source case above is the assertion that no code here is responsible, and the
    // two together are the claim. A widget-owned Enter handler would pass this case and fail
    // that one, which is the point of having both.
    const { container, said } = await stepper();

    control(container, 'next').focus();
    await userEvent.keyboard('{Enter}');
    await settle();
    expect(container.currentStep).toBe(1);

    control(container, 'previous').focus();
    await userEvent.keyboard('{ }');
    await settle();
    expect(container.currentStep).toBe(0);

    expect(said).toEqual([
      'Step 2 of 2: The real question',
      'Step 1 of 2: Warm up',
    ]);
  });
});
