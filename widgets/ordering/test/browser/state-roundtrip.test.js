// The learner arranges, leaves, comes back — and every record that is not that arrangement is
// thrown away whole rather than repaired.
//
// ── THE SUBJECT IS THE ELEMENT'S USE OF THE CODEC, NOT THE CODEC ──
//
// `widgets/ordering/test/state.test.js` already sweeps `decodeState` and `encodeState` as
// pure functions, at every shape, with each discard reason checked against its own case.
// Repeating that here would be a second copy of an argument already made. What is NOT settled
// there is whether the ELEMENT reads storage, hands the codec the items it actually has, and
// renders what the codec returned — three things a correct codec cannot make true on its own. So
// every case below drives the real element through the fixture's host and asserts what is on
// screen.
//
// THE CODEC BEING CORRECT AND THE ELEMENT HANDLING ITS VERDICT CORRECTLY ARE TWO DIFFERENT FACTS,
// and the gap between them is where the friendly repair lives. `decodeState` returning
// `{discarded: true, reason: 'unknown-item'}` costs a learner nothing; an element that read that
// verdict and then rendered the readable half of the record would have performed exactly the
// partial reconciliation the codec refused, one layer up, and every test in `state.test.js` would
// still pass.
//
// ── THE ROUND TRIP IS A ROUND TRIP ──
//
// The record restored from is the one the encoder produced during a real sequence of moves, taken
// off the host that stored it, never a literal typed into this file. A literal keeps passing after
// the encoder changes. The first element is then genuinely REMOVED from the document and a fresh
// one mounted, because "restores" is a claim about a new element reading storage rather than about
// a field surviving a re-render.
//
// ── A RESTORE IS NOT AN INTERACTION, AND THE TELEMETRY IS WHERE THAT IS OBSERVABLE ──
//
// A restored arrangement was already reported when the learner made it. Emitting it again on the
// remount would make one attempt look like two, in a report nobody would have reason to doubt —
// the second event is well-formed, correctly attributed and completely false. The restoring mount
// therefore asserts an EMPTY event list rather than merely a scored-result-free one.
//
// ── WHY A HALF-RESTORED ARRANGEMENT IS THE WORST AVAILABLE OUTCOME ON THIS WIDGET ──
//
// On the Rating a corrupted record loses one identifier. Here the record IS an order, so the
// friendly repairs are worse than the loss they avoid: dropping an item the author deleted
// silently renumbers everything after it, and appending an item the author added puts it at a
// position the learner never chose and presents it as one they did. Both look like courtesies and
// both change the learner's answer with nobody told. So every discard case below asserts the
// STARTING order exactly — not merely that the stored order is absent, because "not the stored
// order" is also true of every partial reconciliation.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { decodeState } from '../../src/state.js';
import {
  all,
  controlsAt,
  mount,
  one,
  orderingConfig,
  recordingHost,
  renderedLabels,
  settle,
  targetIds,
  targetLabels,
} from './fixture.js';

/** The composed event the element dispatches when a stored record is discarded (STATE-006). */
const DISCARD_EVENT = 'webnubs-state-discarded';

/** The arrangement a learner is shown before they have touched anything: the author's, reversed. */
const STARTING_LABELS = Object.freeze([...targetLabels(orderingConfig())].reverse());

/** The same, as identifiers. */
const STARTING_IDS = Object.freeze([...targetIds(orderingConfig())].reverse());

let host = null;
const mounted = [];
const discards = [];

const onDiscard = (event) => discards.push(event.detail.reason);
document.addEventListener(DISCARD_EVENT, onDiscard);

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
  discards.length = 0;
  while (mounted.length > 0) mounted.pop().remove();
  vi.restoreAllMocks();
});

/** @param {HTMLElement} element */
const rows = (element) => all(element, 'li.item');

/**
 * @param {HTMLElement} element
 * @param {string} label
 * @returns {number}
 */
const indexOfLabel = (element, label) => renderedLabels(element).indexOf(label);

/**
 * Move an item one place earlier, through its own control.
 *
 * @param {HTMLElement} element
 * @param {string} label
 * @returns {Promise<void>}
 */
async function moveEarlierByLabel(element, label) {
  controlsAt(element, indexOfLabel(element, label)).earlier.click();
  await settle(element);
}

/**
 * Mount one element against a host holding `stored`, with the console quietened.
 *
 * The console warning is the element's own discard diagnostic and is deliberate — an operator
 * has to be able to find out — so it is silenced rather than treated as a failure.
 *
 * @param {unknown} stored
 * @param {object} [config]
 * @returns {Promise<HTMLElement>}
 */
async function mountWithStored(stored, config = orderingConfig()) {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  host.detach();
  host = recordingHost({ stored });
  return track(await mount(config));
}

describe('ordering-state-roundtrip', () => {
  it('ordering-state-roundtrip restores the arrangement a learner made, into a freshly mounted element', async () => {
    const config = orderingConfig();

    const first = track(await mount(config));
    await moveEarlierByLabel(first, 'Boil the water');
    await moveEarlierByLabel(first, 'Boil the water');
    await moveEarlierByLabel(first, 'Boil the water');
    const arranged = renderedLabels(first);
    expect(arranged).toEqual([
      'Boil the water',
      'Strain into a cup',
      'Wait three minutes',
      'Pour it over the leaves',
    ]);
    expect(arranged).not.toEqual([...STARTING_LABELS]);

    // GENUINELY REMOVED, not merely re-rendered. "Restores" is a claim about a NEW element reading
    // storage, and an element left in the document would let a surviving field pass for a
    // successful read.
    first.remove();
    mounted.pop();

    // The record the second element reads is the one the first element's encoder wrote, taken off
    // the host that stored it — never a literal typed into this file.
    const stored = host.stored;
    expect(stored).toEqual({
      stateVersion: 1,
      payload: { o: ['step-boil', 'step-strain', 'step-wait', 'step-pour'] },
    });

    const second = track(await mount(config));

    expect(renderedLabels(second)).toEqual(arranged);
    expect(host.reads.length).toBeGreaterThan(0);
  });

  it('ordering-state-roundtrip emits nothing at all for a restoration', async () => {
    const config = orderingConfig();

    const first = track(await mount(config));
    await moveEarlierByLabel(first, 'Boil the water');
    const arranged = renderedLabels(first);
    first.remove();
    mounted.pop();

    const stored = host.stored;
    host.detach();
    const quietHost = recordingHost({ stored });
    host = quietHost;

    const second = track(await mount(config));

    expect(renderedLabels(second)).toEqual(arranged);
    // The whole list, not a filter for one verb. "No scored result" would be satisfied by a
    // duplicated `attempt.started` or `item.responded`, and those are the events that corrupt the
    // report.
    expect(quietHost.events).toEqual([]);
    expect(quietHost.announcements).toEqual([]);
  });

  it('ordering-state-roundtrip keeps the learner rearranging after a restore, and stores the result', async () => {
    // A restore is only worth having if the list is operable afterwards. A restore path that left
    // the element half-initialised would satisfy every assertion above and fail the learner at
    // their next press.
    const config = orderingConfig();
    host.detach();
    host = recordingHost({
      stored: {
        stateVersion: 1,
        payload: { o: ['step-boil', 'step-strain', 'step-wait', 'step-pour'] },
      },
    });

    const element = track(await mount(config));
    expect(renderedLabels(element)[0]).toBe('Boil the water');

    await moveEarlierByLabel(element, 'Wait three minutes');

    expect(renderedLabels(element)).toEqual([
      'Boil the water',
      'Wait three minutes',
      'Strain into a cup',
      'Pour it over the leaves',
    ]);
    expect(host.stored).toEqual({
      stateVersion: 1,
      payload: { o: ['step-boil', 'step-wait', 'step-strain', 'step-pour'] },
    });
  });

  it('ordering-state-roundtrip does not land a late read on top of work already in progress', async () => {
    // THE LEARNER'S OWN WORK WINS. A read has a five-second deadline, and a learner who gave up
    // waiting and started rearranging must not have their sequence replaced by the one they made
    // last week — that is the widget overwriting the learner's work with the learner's older work,
    // which is data loss wearing a helpful expression.
    const config = orderingConfig();
    host.detach();
    host = recordingHost({
      stored: {
        stateVersion: 1,
        payload: { o: ['step-boil', 'step-strain', 'step-wait', 'step-pour'] },
      },
      read: 'held',
    });

    // The read is held open by the host for as long as this test says, so the in-flight window
    // is one this test opens and closes rather than one it races.
    const element = track(await mount(config));
    // The read was issued and is being held: without this the case passes with no read at all.
    expect(host.reads).toHaveLength(1);

    await moveEarlierByLabel(element, 'Boil the water');
    const theirs = renderedLabels(element);

    host.releaseRead();
    await settle(element);

    expect(renderedLabels(element)).toEqual(theirs);
  });

  it('ordering-state-roundtrip DOES land a late read when the learner has not touched anything', async () => {
    // ANTI-VACUITY FOR THE CASE ABOVE, AND IT IS NOT OPTIONAL. "The learner's arrangement
    // survived" is also true of a harness whose released value never reached the element at all —
    // a wrong answer shape, a promise nobody awaited, a `readState` replaced too late. This drives
    // the IDENTICAL machinery with the one difference that matters, the intervening move, removed,
    // and requires the late value to arrive. Together the two cases say the guard is what decided
    // the outcome rather than the plumbing.
    const config = orderingConfig();
    host.detach();
    host = recordingHost({
      stored: {
        stateVersion: 1,
        payload: { o: ['step-boil', 'step-strain', 'step-wait', 'step-pour'] },
      },
      read: 'held',
    });

    const element = track(await mount(config));
    expect(host.reads).toHaveLength(1);

    expect(renderedLabels(element)).toEqual([...STARTING_LABELS]);

    host.releaseRead();
    await settle(element);

    expect(renderedLabels(element)).toEqual([
      'Boil the water',
      'Strain into a cup',
      'Wait three minutes',
      'Pour it over the leaves',
    ]);
  });
});

describe('ordering-state-race', () => {
  it('ordering-state-race keeps the submitted starting order when a held read lands after a submit with no move', async () => {
    // THE RACE OUTCOME THE CORE CHANGED. Before the core a read landing after a submit with no
    // move was applied, because only a move counted as "the learner has arranged"; the core's
    // learnerActed rule counts the submit too, so a late stored order never replaces an
    // arrangement the learner has already committed to.
    host.detach();
    host = recordingHost({
      stored: {
        stateVersion: 1,
        payload: { o: ['step-boil', 'step-strain', 'step-wait', 'step-pour'] },
      },
      read: 'held',
    });
    const element = track(await mount(orderingConfig()));
    // The read was issued and is being held: without this the case passes with no read at all.
    expect(host.reads).toHaveLength(1);

    one(element, 'button.submit').click();
    await settle(element);
    expect(one(element, '.recorded')).not.toBeNull();
    expect(renderedLabels(element)).toEqual([...STARTING_LABELS]);

    host.releaseRead();
    await settle(element);

    expect(renderedLabels(element)).toEqual([...STARTING_LABELS]);
    expect(one(element, '.recorded')).not.toBeNull();
    expect(host.writes).toEqual([]);
  });
});

describe('ordering-state-discard', () => {
  it('ordering-state-discard renders the STARTING order for a record naming an item the content no longer has', async () => {
    // THE CASE THIS FILE EXISTS FOR: an author edited the content between terms. The stored
    // arrangement names `step-steep`, which no longer exists.
    const element = await mountWithStored({
      stateVersion: 1,
      payload: { o: ['step-boil', 'step-steep', 'step-wait', 'step-strain'] },
    });

    // ASSERTED AS THE WHOLE STARTING ORDER, not merely as "the stored order is absent". The
    // friendly repair — drop the item that is gone, keep the other three where they were — would
    // also satisfy "not the stored order", and it is the specific failure being ruled out here.
    expect(renderedLabels(element)).toEqual([...STARTING_LABELS]);
    expect(discards).toEqual(['unknown-item']);
  });

  it('ordering-state-discard renders the STARTING order for a record that omits an item the content has', async () => {
    // The other half of an author's edit, and the other friendly wrong answer: appending the new
    // item to one end is a position the learner never chose, presented as one they did.
    const element = await mountWithStored({
      stateVersion: 1,
      payload: { o: ['step-boil', 'step-pour', 'step-wait'] },
    });

    expect(renderedLabels(element)).toEqual([...STARTING_LABELS]);
    expect(discards).toEqual(['missing-item']);
  });

  it('ordering-state-discard renders the STARTING order for a record naming one item twice', async () => {
    // Not something a reorder control can produce, so the record did not come from this widget.
    const element = await mountWithStored({
      stateVersion: 1,
      payload: { o: ['step-boil', 'step-boil', 'step-wait', 'step-strain'] },
    });

    expect(renderedLabels(element)).toEqual([...STARTING_LABELS]);
    expect(discards).toEqual(['duplicate-item']);
  });

  it('ordering-state-discard discards a record LONGER than the content, under the reason that is actually true of it', async () => {
    // THE PLAN ASKED FOR A "WRONG LENGTH" CASE AND THERE IS DELIBERATELY NO SUCH REASON. The
    // codec's closed set carries `duplicate-item`, `unknown-item` and `missing-item` and its
    // header states why a fourth would be unreachable: with every member distinct and known, an
    // arrangement can be no LONGER than the content's list, so a length that differs downward is
    // `missing-item` and can be nothing else.
    //
    // An over-long record therefore has to fail on something else first, and WHICH something is
    // worth pinning rather than leaving to a length comparison nobody wrote — because a reason
    // sends an operator looking somewhere. Both routes to over-length are driven:
    //
    //   * a fifth member the content does not have -> `unknown-item`, which points at the
    //     author's edit, where the fault actually is;
    //   * five members drawn only from the four the content has, which must repeat ->
    //     `duplicate-item`, which points at the record rather than at the content.
    const withStranger = await mountWithStored({
      stateVersion: 1,
      payload: { o: ['step-boil', 'step-pour', 'step-wait', 'step-strain', 'step-extra'] },
    });
    expect(renderedLabels(withStranger)).toEqual([...STARTING_LABELS]);
    expect(discards).toEqual(['unknown-item']);

    discards.length = 0;
    const withRepeat = await mountWithStored({
      stateVersion: 1,
      payload: { o: ['step-boil', 'step-pour', 'step-wait', 'step-strain', 'step-boil'] },
    });
    expect(renderedLabels(withRepeat)).toEqual([...STARTING_LABELS]);
    expect(discards).toEqual(['duplicate-item']);

    // And the codec agrees with the element about both, so the element is reporting the verdict it
    // was given rather than one of its own.
    expect(
      decodeState(
        {
          stateVersion: 1,
          payload: { o: ['step-boil', 'step-pour', 'step-wait', 'step-strain', 'step-extra'] },
        },
        targetIds(),
      ).reason,
    ).toBe('unknown-item');
  });

  it('ordering-state-discard discards a record at an unrecognised version, under its own reason', async () => {
    // STATE-003. "Something was discarded" is a report nobody can act on: `unknown-item` says the
    // author edited the content, and `unknown-version` says the record predates a shape
    // change. Those are different conversations.
    const element = await mountWithStored({ stateVersion: 999, payload: { o: [...STARTING_IDS] } });

    expect(renderedLabels(element)).toEqual([...STARTING_LABELS]);
    expect(discards).toEqual(['unknown-version']);
  });

  it('ordering-state-discard discards a value that is not a record at all', async () => {
    const element = await mountWithStored('not a record at all');

    expect(renderedLabels(element)).toEqual([...STARTING_LABELS]);
    expect(discards).toEqual(['uninterpretable']);
  });

  it('ordering-state-discard discards a record carrying a key this version does not know', async () => {
    // STATE-005. Ignoring the unknown key is how a record written by a newer shape gets
    // half-adopted at the old version: the keys the old widget knows are read, the ones carrying
    // the new meaning are dropped, and nothing says the meaning changed.
    const element = await mountWithStored({
      stateVersion: 1,
      payload: { o: [...STARTING_IDS], pinned: 'step-boil' },
    });

    expect(renderedLabels(element)).toEqual([...STARTING_LABELS]);
    expect(discards).toEqual(['uninterpretable']);
  });

  it('ordering-state-discard discards a record of the earlier flat shape, good arrangement and all', async () => {
    // The shape stored before the shared envelope is not read. The arrangement in it is a valid
    // one, and a widget that restored it would show Boil first.
    const element = await mountWithStored({
      v: 1,
      o: ['step-boil', 'step-strain', 'step-wait', 'step-pour'],
    });

    expect(renderedLabels(element)).toEqual([...STARTING_LABELS]);
    expect(renderedLabels(element)[0]).not.toBe('Boil the water');
    expect(discards).toEqual(['uninterpretable']);
  });

  it('ordering-state-discard renders the list rather than a notice when a record is thrown away', async () => {
    // A DISCARDED RECORD IS NOT BROKEN CONTENT. The question is fine; only the learner's saved
    // arrangement was unreadable, and the correct outcome is a question they can answer again. A
    // widget that showed the error notice here would tell an author their content is faulty
    // because somebody else's stored state went stale.
    const element = await mountWithStored({ stateVersion: 1, payload: { o: ['step-gone'] } });

    expect(one(element, '.notice')).toBeNull();
    expect(one(element, 'ol.items')).not.toBeNull();
    expect(rows(element)).toHaveLength(4);
    expect(discards).toEqual(['unknown-item']);
  });

  it('ordering-state-discard lets the learner arrange again after a discard, and stores that arrangement', async () => {
    // The discard is only harmless if the list is operable afterwards, and if what the learner
    // does next is stored as a clean record rather than merged into the one that was thrown away.
    const element = await mountWithStored({
      stateVersion: 1,
      payload: { o: ['step-boil', 'step-gone'] },
    });

    expect(renderedLabels(element)).toEqual([...STARTING_LABELS]);

    await moveEarlierByLabel(element, 'Boil the water');

    expect(renderedLabels(element)).toEqual([
      'Strain into a cup',
      'Wait three minutes',
      'Boil the water',
      'Pour it over the leaves',
    ]);
    expect(host.stored).toEqual({
      stateVersion: 1,
      payload: { o: ['step-strain', 'step-wait', 'step-boil', 'step-pour'] },
    });
  });
});
