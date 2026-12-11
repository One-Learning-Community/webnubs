// The third keyboard pattern, driven by a real engine against real focus.
//
// WHY THIS FILE EARNS THE BROWSER COST. Every claim here is about which element actually holds
// focus after the widget moved it, and about what a real key delivery does to a real document.
// `../keys-shape.test.js` sweeps the module against a bare stub and can say that `performMove`
// asked an object to focus itself; it cannot say a learner is there. The distance between "the
// module called `focus()`" and "the learner's next press moves the same item" is the whole of
// this pattern, because that distance is exactly what consecutive movement depends on.
//
// THE KEYS ARE DELIVERED BY THE ENGINE AND NOT SYNTHESISED. `userEvent.keyboard` presses through
// Playwright's own keyboard, so the chord below is dispatched by the browser with its real
// modifier state and its real default action attached — which matters more on this widget than on
// the two selection patterns, for the reason the measurement block below records.
//
// ══ BEHAVIOUR IS WHAT CONFORMS. THE CHORD IS THIS WIDGET'S CHOICE AND IS NOT NORMATIVE ══
//
// `spec/protocol/07-accessibility.md` §5's preamble specifies the keyboard model as BEHAVIOUR —
// what a learner asks for and what happens — and explicitly not as an implementation.
// `packages/widget-base/src/keys-single.js` states the consequence verbatim: a conformance
// assertion that pinned the technique would fail a correct widget. This is a PACKAGE test rather than a
// conformance assertion, so it may drive a key; what it must not do is read as a statement about
// what any conformant widget's keys are. Every test below therefore names the chord in ONE place
// — {@link MOVE_CHORD} — and asserts nothing but arrangements, focus and announcements.
//
// The conformance assertion has to grade this behaviour WITHOUT KNOWING THE KEY, and
// this file is where that separation is rehearsed. If a test here cannot be restated as a
// sentence about what a learner did and what happened, it is pinning a technique.
//
// ══ THE TAB-ORDER MODEL IS DELIBERATELY NOT ASSERTED ANYWHERE IN THIS FILE ══
//
// `keys-reorder.js`'s Choice 7 writes no tab index and RECOMMENDS the independently-tabbable
// model to the blocking specification checkpoint rather than performing it. `src/index.js` renders
// `tabindex="-1"` on each row solely because `performMove` restores focus there, and says in
// source that this is an implementation choice pending that checkpoint and not a tab-order model.
// A test here that traversed with Tab and asserted where focus landed would SETTLE that question
// by the back door, in a file nobody would think to look in — which is the exact failure Choice 7
// exists to prevent, arriving one layer down. So: no `tabIndex` assertion, no `userEvent.tab()`,
// no claim about how many stops the list has. The specification decides.
//
// ══ THE THREE-ENGINE MEASUREMENT DEFERRED EARLIER, AND WHAT IT FOUND ══
//
// `keys-reorder.js`'s Choice 6 makes two engine-level claims and its own "what is not verified
// here" block says both are documentary, read from platform documentation, and owed a
// three-engine measurement. **Both were measured on chromium 151, firefox 153
// and webkit 26.5, and BOTH ARE FALSE AS WRITTEN.** The two results, because they change what
// the normative text may say:
//
//   1. "The alternate modifier with the HORIZONTAL arrows is the browser's own history
//      navigation on two of the three engines." NOT ON ANY OF THE THREE, on macOS. The chord
//      navigated no history on chromium, firefox or webkit; it reached the page uncancelled and
//      did nothing. The claim is a PLATFORM fact wearing an ENGINE fact's clothes — that binding
//      is Windows and Linux, and the macOS history chord is the platform modifier, which this
//      module already lets through. THE REJECTION OF THE HORIZONTAL PAIR IS STILL RIGHT; its
//      stated reason is wrong on this platform and must not be restated as an engine property.
//   2. "The alternate modifier with the VERTICAL arrows is not already claimed." IT IS CLAIMED,
//      identically, on ALL THREE ENGINES. It is the macOS page-scroll binding: the chord scrolled
//      680, 688 and 680 pixels respectively, against 40, 48 and 40 for the unmodified arrow. The
//      modifier does not free the key — it upgrades a line scroll to a PAGE scroll.
//
// WHAT SAVES THE DESIGN IS THAT THE DEFAULT IS SUPPRESSIBLE, AND THAT IS NOW ASSERTED RATHER THAN
// ASSUMED. The chord reaches the page, is cancelable, and cancelling it suppressed the scroll on
// all three engines. `keys-reorder.js` calls `preventDefault` on a handled chord, so the page does
// not scroll out from under a learner who is arranging a list. That is a behaviour, it is the
// mitigation for a real default this widget would otherwise inherit, and it is asserted below.
//
// THIS FILE CANNOT ITSELF ASSERT ANY OF THAT ON THREE ENGINES, AND SAYING SO IS THE HONEST
// POSITION RATHER THAN A GAP. `widgets/ordering/vitest.config.ts` is chromium-only, by the same
// rule as all six browser projects: a claim about what three engines do cannot be made by one, and
// `packages/conformance` is what asserts it. The durable three-engine assertion is owed to the
// conformance spec. This file was once named as the natural home for the
// measurement, which it could not be — recorded as a planning defect rather than worked around.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import enCatalog from '../../src/messages/en.json' with { type: 'json' };
import {
  all,
  controlsAt,
  mount,
  one,
  orderingConfig,
  recordingHost,
  renderedLabels,
  settle,
  targetLabels,
} from './fixture.js';

/**
 * The chord this widget happens to answer to, named ONCE.
 *
 * NOT NORMATIVE, AND THE SINGLE DEFINITION IS WHAT MAKES THAT CHECKABLE RATHER THAN PROMISED. A
 * reader auditing this file for a pinned technique has one place to look, and a widget that
 * changed its chord changes one constant here — which is precisely the property a conformance
 * assertion cannot have, because it does not get to know the constant at all.
 */
const MOVE_CHORD = Object.freeze({ earlier: 'ArrowUp', later: 'ArrowDown' });

/** A key this widget does not answer to, used to prove it lets somebody else's key through. */
const UNCLAIMED_KEY = 'Escape';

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

/** @param {HTMLElement} element */
const rows = (element) => all(element, 'li.item');

/**
 * The row a label is currently rendered in.
 *
 * BY LABEL RATHER THAN BY INDEX, because every operation below is "move THIS item" and an index
 * is only the item until the first move lands. A helper taking an index would make each test a
 * sequence of numbers nobody could check against the arrangement it claims to produce.
 *
 * @param {HTMLElement} element
 * @param {string} label
 * @returns {HTMLElement}
 */
function rowFor(element, label) {
  const found = rows(element).find(
    (row) => row.querySelector('.item-label').textContent.trim() === label,
  );
  if (found === undefined) throw new Error(`no row is labelled "${label}"`);
  return found;
}

/**
 * The element that actually holds focus, resolved through the open shadow root.
 *
 * Read inside the root, because focus inside a shadow tree reports the HOST at the document
 * level — `document.activeElement` would be the widget for every row and for none of them.
 *
 * @param {HTMLElement} element
 * @returns {Element|null}
 */
const focusedRow = (element) => element.renderRoot.activeElement;

/**
 * The label rendered in whichever row holds focus.
 *
 * WHY THE LABEL AND NOT THE NODE. `src/index.js` renders its rows with an unkeyed map, so Lit
 * reuses the row NODES positionally and rewrites their text: after a move, the node that was the
 * moved item's row is now its neighbour's. Asserting DOM-node identity would therefore assert the
 * OPPOSITE of the behaviour wanted here — it would pass exactly when focus had stayed on the
 * position and failed to follow the item. What a learner perceives, and what consecutive movement
 * depends on, is which ITEM is focused, and that is what this reads.
 *
 * @param {HTMLElement} element
 * @returns {string|null}
 */
function focusedLabel(element) {
  const row = focusedRow(element);
  return row === null ? null : (row.querySelector('.item-label')?.textContent.trim() ?? null);
}

/**
 * Ask, by keyboard, for one item to move one place.
 *
 * @param {HTMLElement} element
 * @param {string} label
 * @param {'earlier'|'later'} direction
 * @returns {Promise<void>}
 */
async function moveByKey(element, label, direction) {
  rowFor(element, label).focus();
  await userEvent.keyboard(`{Alt>}{${MOVE_CHORD[direction]}}{/Alt}`);
  await settle(element);
}

/**
 * Ask, by pressing the row's own control, for one item to move one place.
 *
 * @param {HTMLElement} element
 * @param {string} label
 * @param {'earlier'|'later'} direction
 * @returns {Promise<void>}
 */
async function moveByControl(element, label, direction) {
  const index = rows(element).indexOf(rowFor(element, label));
  controlsAt(element, index)[direction].click();
  await settle(element);
}

/**
 * Watch what the list does with a key it was handed, from a listener added AFTER the widget's.
 *
 * Both listeners sit on the same `ol.items` node and the widget's was attached during its own
 * `updated`, so this one runs second and sees the widget's verdict rather than racing it.
 *
 * @param {HTMLElement} element
 * @returns {Array<{key: string, alt: boolean, prevented: boolean}>}
 */
function watchKeys(element) {
  const seen = [];
  one(element, 'ol.items').addEventListener('keydown', (event) => {
    seen.push({ key: event.key, alt: event.altKey, prevented: event.defaultPrevented });
  });
  return seen;
}

/**
 * One announcement, resolved from the catalogue the widget ships.
 *
 * BUILT FROM THE CATALOGUE RATHER THAN WRITTEN OUT, so a translator editing the sentence edits
 * this expectation with it. The fixture has four items, so the plural category is `other`.
 *
 * @param {'moved'|'refused'} outcome
 * @param {{label: string, n: number, total: number}} values
 * @returns {string}
 */
function expectedAnnouncement(outcome, values) {
  return enCatalog[`ordering.announce.${outcome}.other`]
    .replaceAll('{label}', values.label)
    .replaceAll('{n}', String(values.n))
    .replaceAll('{total}', String(values.total));
}

/** The arrangement a learner is shown before they have touched anything: the author's, reversed. */
const STARTING_LABELS = Object.freeze([...targetLabels(orderingConfig())].reverse());

describe('reorder-keyboard-move', () => {
  it('reorder-keyboard-move moves an item by keyboard alone, from a known arrangement', async () => {
    const element = track(await mount(orderingConfig()));

    // The starting arrangement is asserted rather than assumed, so a failure below is legible as
    // a move that went wrong rather than as a list that started somewhere else.
    expect(renderedLabels(element)).toEqual([
      'Strain into a cup',
      'Wait three minutes',
      'Pour it over the leaves',
      'Boil the water',
    ]);
    expect(renderedLabels(element)).toEqual([...STARTING_LABELS]);

    await moveByKey(element, 'Boil the water', 'earlier');

    expect(renderedLabels(element)).toEqual([
      'Strain into a cup',
      'Wait three minutes',
      'Boil the water',
      'Pour it over the leaves',
    ]);
  });

  it('reorder-keyboard-move moves the SAME item again without focus being re-established', async () => {
    // THE PROPERTY THE WHOLE MODEL IS BUILT AROUND, AND THE ONE A SINGLE MOVE CANNOT SEE. The
    // second press below is delivered with no `focus()` call in front of it: whatever the widget
    // left focused after the first move is what receives it. A widget that restored focus to the
    // POSITION rather than to the ITEM passes the test above and fails this one, and the list
    // scrambles under a learner who pressed one key twice.
    const element = track(await mount(orderingConfig()));

    await moveByKey(element, 'Boil the water', 'earlier');

    // No `rowFor(...).focus()` here. This is the whole point of the case.
    await userEvent.keyboard(`{Alt>}{${MOVE_CHORD.earlier}}{/Alt}`);
    await settle(element);

    expect(renderedLabels(element)).toEqual([
      'Strain into a cup',
      'Boil the water',
      'Wait three minutes',
      'Pour it over the leaves',
    ]);
    // Said the other way, so the assertion is about the ITEM rather than about a literal that
    // happens to have it in the right place: one item travelled two places and nothing else moved
    // relative to the rest.
    expect(renderedLabels(element).indexOf('Boil the water')).toBe(1);
    expect(renderedLabels(element).filter((label) => label !== 'Boil the water')).toEqual([
      'Strain into a cup',
      'Wait three minutes',
      'Pour it over the leaves',
    ]);
  });

  it('reorder-keyboard-move leaves focus on the control the learner pressed', async () => {
    // ── THE ROUTE THAT HAD NO FOCUS ASSERTION AT ALL, WHICH IS WHY THIS WAS WRONG ──
    //
    // Every focus case in this file drove the CHORD route, where focus starts on the row and
    // ending on the row is exactly right. `performMove` restored focus to the row unconditionally,
    // so the CONTROL route silently took a learner's focus off the button they pressed and put it
    // on a container with `tabindex="-1"` that answers nothing.
    //
    // `A11Y-025` is satisfied either way — the row IS within the item that moved — so no
    // conformance assertion could have caught it. What it costs is `2.4.3 Focus Order` and the
    // usability of the whole pattern: a second press does nothing, and moving an item two places
    // means tabbing back into the row's controls after every single move, through the very
    // controls `A11Y-024` requires the widget to expose.
    const element = track(await mount(orderingConfig()));

    await moveByControl(element, 'Boil the water', 'earlier');

    const focused = element.renderRoot.activeElement;
    expect(focused, 'nothing holds focus after a move through a control').not.toBeNull();
    expect(
      focused.classList.contains('move'),
      'focus landed somewhere other than a move control after a move through one',
    ).toBe(true);
    // THE SAME control, not merely a control. Landing on "Move later" after pressing "Move
    // earlier" would satisfy the assertion above and reverse the learner's next press.
    const movedIndex = renderedLabels(element).indexOf('Boil the water');
    expect(focused).toBe(controlsAt(element, movedIndex).earlier);
    // AND IT IS STILL INSIDE THE ITEM THAT MOVED, which is the requirement the module owns and
    // must not have lost while gaining the improvement.
    expect(focusedLabel(element)).toBe(null);
    expect(rows(element)[movedIndex].contains(focused)).toBe(true);
  });

  it('reorder-keyboard-move moves the same item again from the control, with no re-focus', async () => {
    // THE CONSEQUENCE, STATED AS BEHAVIOUR RATHER THAN AS A FOCUS ASSERTION. The second press is
    // delivered as the platform's own activation of whatever holds focus, with no `focus()` call
    // and no second `click()` on a node this test looked up. If focus were on the row, Enter would
    // reach nothing and the item would not move.
    const element = track(await mount(orderingConfig()));

    await moveByControl(element, 'Boil the water', 'earlier');
    await userEvent.keyboard('{Enter}');
    await settle(element);

    expect(renderedLabels(element)).toEqual([
      'Strain into a cup',
      'Boil the water',
      'Wait three minutes',
      'Pour it over the leaves',
    ]);
  });

  it('reorder-keyboard-move still lands on the row when the move came from a chord', async () => {
    // THE OTHER HALF, ASSERTED SO THE FIX ABOVE IS A CHANGE TO ONE ROUTE AND NOT TO BOTH. Focus
    // after a chord belongs on the row: that is where it was, and it is where the learner's next
    // chord has to be delivered. A hint that leaked into this route would break every consecutive
    // keyboard move in this file — but it would break them by moving focus to a BUTTON, which
    // still sits inside the row, so `focusedLabel` alone would not see it.
    const element = track(await mount(orderingConfig()));

    await moveByKey(element, 'Boil the water', 'earlier');

    const focused = element.renderRoot.activeElement;
    expect(focused.tagName.toLowerCase()).toBe('li');
    expect(focusedLabel(element)).toBe('Boil the water');
  });

  it('reorder-keyboard-move cancels the default action of the chord it handles', async () => {
    // THE MITIGATION FOR A MEASURED DEFAULT, ASSERTED RATHER THAN ASSUMED. The three-engine
    // measurement in this file's header found the modifier-qualified vertical arrows are NOT
    // unclaimed: on all three engines they are the platform's page-scroll binding, roughly a
    // viewport per press against forty pixels for the unmodified key. A widget that moved the
    // item and left the default alone would move the item AND throw the page a screenful, which
    // is worst for exactly the learner this pattern exists for.
    //
    // Stated as behaviour: what the learner asked for happens, and what they did not ask for does
    // not. The chord is named in one constant and is this widget's choice.
    const element = track(await mount(orderingConfig()));
    const seen = watchKeys(element);

    await moveByKey(element, 'Boil the water', 'earlier');

    const handled = seen.filter((event) => event.key === MOVE_CHORD.earlier);
    expect(handled).toHaveLength(1);
    expect(handled[0].prevented).toBe(true);
  });

  it('reorder-keyboard-move leaves a key it does not answer to alone, and moves nothing', async () => {
    // ANTI-VACUITY FOR THE ASSERTION ABOVE. "The event was cancelled" is also true of a widget
    // that cancelled everything, and a widget that swallowed keys it does not use would be taking
    // them from the learner's assistive technology — which is `A11Y-018`'s reason, and the reason
    // `keys-reorder.js` compares against its map and does nothing else.
    const element = track(await mount(orderingConfig()));
    const seen = watchKeys(element);
    const before = renderedLabels(element);

    rowFor(element, 'Boil the water').focus();
    await userEvent.keyboard(`{${UNCLAIMED_KEY}}`);
    await settle(element);

    const ignored = seen.filter((event) => event.key === UNCLAIMED_KEY);
    expect(ignored).toHaveLength(1);
    expect(ignored[0].prevented).toBe(false);
    expect(renderedLabels(element)).toEqual(before);
    expect(host.announcements).toEqual([]);
  });
});

describe('reorder-focus-retained', () => {
  it('reorder-focus-retained leaves focus on the moved item, at its new index', async () => {
    // ASSERTED AS THE IDENTITY OF THE FOCUSED ITEM AND ONLY THEN AS ITS POSITION. "The third row
    // is focused" would pass for a widget that focused whatever happened to be third — which is
    // the failure this rule exists to prevent, and it is invisible in a screenshot.
    const element = track(await mount(orderingConfig()));

    await moveByKey(element, 'Boil the water', 'earlier');

    expect(focusedLabel(element)).toBe('Boil the water');
    expect(rows(element).indexOf(focusedRow(element))).toBe(2);
    expect(renderedLabels(element).indexOf('Boil the water')).toBe(2);
  });

  it('reorder-focus-retained keeps focus with the item across a run of moves', async () => {
    // Four presses, no `focus()` between them, one item walking the length of the list. The
    // arrangement and the focused item are checked after EVERY press rather than at the end,
    // because a widget that lost focus at press two and regained it at press three would arrive
    // at the right final arrangement having scrambled the list on the way.
    const element = track(await mount(orderingConfig()));

    rowFor(element, 'Boil the water').focus();

    for (const expectedIndex of [2, 1, 0]) {
      await userEvent.keyboard(`{Alt>}{${MOVE_CHORD.earlier}}{/Alt}`);
      await settle(element);

      expect(focusedLabel(element), `after moving to ${expectedIndex}`).toBe('Boil the water');
      expect(renderedLabels(element).indexOf('Boil the water')).toBe(expectedIndex);
      expect(rows(element).indexOf(focusedRow(element))).toBe(expectedIndex);
    }

    expect(renderedLabels(element)).toEqual([
      'Boil the water',
      'Strain into a cup',
      'Wait three minutes',
      'Pour it over the leaves',
    ]);
  });

  it('reorder-focus-retained moves no focus of its own when nothing has been asked for', async () => {
    // The widget never moves focus on its own initiative. Mounting is its own initiative, and a
    // widget that grabbed focus while rendering would produce exactly the race `A11Y-008` exists
    // to sequence, while being invisible to the host doing the sequencing.
    const element = track(await mount(orderingConfig()));

    expect(focusedRow(element)).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });
});

describe('reorder-boundary-refusal', () => {
  it('reorder-boundary-refusal refuses at the START, announces the refusal, and does not wrap', async () => {
    const element = track(await mount(orderingConfig()));
    const before = renderedLabels(element);
    const first = before[0];

    rowFor(element, first).focus();
    const focusedBefore = focusedRow(element);

    await userEvent.keyboard(`{Alt>}{${MOVE_CHORD.earlier}}{/Alt}`);
    await settle(element);

    // (1) The arrangement is unchanged.
    expect(renderedLabels(element)).toEqual(before);

    // (2) Focus has not moved. Node identity is the right assertion HERE and nowhere else in this
    // file: a refusal re-renders nothing, so the row node is the same node — unlike after a move,
    // where Lit's unkeyed map reuses row nodes positionally.
    expect(focusedRow(element)).toBe(focusedBefore);
    expect(focusedLabel(element)).toBe(first);

    // (3) THE HALF THAT MATTERS, AND THE REASON THIS TEST IS NOT SATISFIED BY (1) ALONE. A refusal
    // that silently does nothing and a refusal that announces produce IDENTICAL arrangements, and
    // the silent one is the failure `A11Y-015`'s stated rationale exists to prevent: at the end of
    // a list, a learner using a screen reader gets no signal that anything happened at all.
    // Exactly one call, because `A11Y-007` forbids two in one task.
    expect(host.announcements).toHaveLength(1);
    expect(host.announcements[0]).toBe(
      expectedAnnouncement('refused', { label: first, n: 1, total: 4 }),
    );

    // (4) NOTHING WRAPPED, said explicitly rather than left to follow from (1). Wrapping a
    // REORDER moves the learner's answer: the first item pressed toward the start would land
    // LAST, which is the most destructive single edit this widget has, produced by the key a
    // learner presses when they have already arrived.
    expect(renderedLabels(element)[0]).toBe(first);
    expect(renderedLabels(element).at(-1)).not.toBe(first);
  });

  it('reorder-boundary-refusal refuses at the END, announces the refusal, and does not wrap', async () => {
    const element = track(await mount(orderingConfig()));
    const before = renderedLabels(element);
    const last = before.at(-1);

    rowFor(element, last).focus();
    const focusedBefore = focusedRow(element);

    await userEvent.keyboard(`{Alt>}{${MOVE_CHORD.later}}{/Alt}`);
    await settle(element);

    expect(renderedLabels(element)).toEqual(before);
    expect(focusedRow(element)).toBe(focusedBefore);
    expect(focusedLabel(element)).toBe(last);

    expect(host.announcements).toHaveLength(1);
    expect(host.announcements[0]).toBe(
      expectedAnnouncement('refused', { label: last, n: 4, total: 4 }),
    );

    expect(renderedLabels(element).at(-1)).toBe(last);
    expect(renderedLabels(element)[0]).not.toBe(last);
  });

  it('reorder-boundary-refusal records no attempt for a move that did not happen', async () => {
    // A refused press changed nothing, so there is nothing to report and nothing to store. The
    // attempt begins on the learner's first RECORDED action, and `TELEMETRY`'s most likely
    // implementation mistake is starting one for something that was not one.
    const element = track(await mount(orderingConfig()));

    rowFor(element, renderedLabels(element)[0]).focus();
    await userEvent.keyboard(`{Alt>}{${MOVE_CHORD.earlier}}{/Alt}`);
    await settle(element);

    expect(host.events).toEqual([]);
    expect(host.writes).toEqual([]);
    // The refusal WAS announced. Both halves in one case, so "nothing was recorded" cannot be
    // satisfied by a widget that did nothing at all.
    expect(host.announcements).toHaveLength(1);
  });

  it('reorder-boundary-refusal still refuses at the ends after the learner has rearranged', async () => {
    // The boundary is a property of the CURRENT arrangement rather than of the starting one. A
    // widget that computed its ends once would refuse the wrong rows the moment anything moved,
    // and it would do so in the state a learner is actually in.
    const element = track(await mount(orderingConfig()));

    await moveByKey(element, 'Boil the water', 'earlier');
    await moveByKey(element, 'Boil the water', 'earlier');
    await moveByKey(element, 'Boil the water', 'earlier');
    const arranged = renderedLabels(element);
    expect(arranged[0]).toBe('Boil the water');

    const announcementsSoFar = host.announcements.length;
    await userEvent.keyboard(`{Alt>}{${MOVE_CHORD.earlier}}{/Alt}`);
    await settle(element);

    expect(renderedLabels(element)).toEqual(arranged);
    expect(host.announcements).toHaveLength(announcementsSoFar + 1);
    expect(host.announcements.at(-1)).toBe(
      expectedAnnouncement('refused', { label: 'Boil the water', n: 1, total: 4 }),
    );
  });
});

describe('reorder-move-control', () => {
  it('reorder-move-control reaches the same arrangement the key path reached, from the same start', async () => {
    // ASSERTED AGAINST THE KEYBOARD RUN'S RECORDED RESULT RATHER THAN AGAINST A LITERAL. The two
    // paths are compared TO EACH OTHER, so a change that moved both of them together still shows
    // them agreeing, and a change that moved one of them fails here — which is the divergence
    // `keys-reorder.js`'s Choice 1 exists to prevent, and it is invisible in review because both
    // paths still work.
    //
    // The sequence is a list of (item, direction) operations rather than of indices, so the two
    // runs are asking for the same MOVES rather than for the same numbers.
    const sequence = [
      ['Boil the water', 'earlier'],
      ['Boil the water', 'earlier'],
      ['Pour it over the leaves', 'earlier'],
      ['Strain into a cup', 'later'],
    ];

    const byKey = track(await mount(orderingConfig()));
    const startingByKey = renderedLabels(byKey);
    for (const [label, direction] of sequence) await moveByKey(byKey, label, direction);
    const keyboardResult = renderedLabels(byKey);

    host.detach();
    host = recordingHost();

    const byControl = track(await mount(orderingConfig()));
    expect(renderedLabels(byControl)).toEqual(startingByKey);
    for (const [label, direction] of sequence) await moveByControl(byControl, label, direction);

    expect(renderedLabels(byControl)).toEqual(keyboardResult);
    // Anti-vacuity: two paths that both did nothing would also agree.
    expect(keyboardResult).not.toEqual(startingByKey);
  });

  it('reorder-move-control announces the same sentence the key path announces', async () => {
    // ONE OPERATION, SO ONE ANNOUNCEMENT, whichever way it was asked for. A control wired to the
    // move but not to the announcement is a silent widget for exactly the learner the
    // announcement exists for, and it is the failure a comparison of ARRANGEMENTS alone would
    // miss entirely — both paths would still produce the same list.
    const byKey = track(await mount(orderingConfig()));
    await moveByKey(byKey, 'Boil the water', 'earlier');
    const keyboardAnnouncements = [...host.announcements];

    host.detach();
    host = recordingHost();

    const byControl = track(await mount(orderingConfig()));
    await moveByControl(byControl, 'Boil the water', 'earlier');

    expect(host.announcements).toEqual(keyboardAnnouncements);
    expect(host.announcements).toHaveLength(1);
    expect(host.announcements[0]).toBe(
      expectedAnnouncement('moved', { label: 'Boil the water', n: 3, total: 4 }),
    );
  });

  it('reorder-move-control refuses at the ends exactly as the key path does', async () => {
    // The boundary rule belongs to the operation and not to the listener. `src/index.js` renders
    // no disabled control at the ends deliberately — a disabled control cannot take focus and
    // announces nothing about why it is unavailable — so pressing one at the end must produce the
    // refusal rather than nothing at all.
    const element = track(await mount(orderingConfig()));
    const before = renderedLabels(element);
    const first = before[0];

    await moveByControl(element, first, 'earlier');

    expect(renderedLabels(element)).toEqual(before);
    expect(host.announcements).toHaveLength(1);
    expect(host.announcements[0]).toBe(
      expectedAnnouncement('refused', { label: first, n: 1, total: 4 }),
    );
  });
});
