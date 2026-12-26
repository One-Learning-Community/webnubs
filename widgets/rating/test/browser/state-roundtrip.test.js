// The learner answers, leaves, comes back — and every record that is not that one is thrown
// away whole.
//
// ── THE SUBJECT IS THE ELEMENT'S USE OF THE CODEC, NOT THE CODEC ──
//
// `widgets/rating/test/state.test.js` already tests `decodeState` and `encodeState` as
// pure functions, at every shape, with the unknown-point case checked against every surviving
// point rather than only against the stored one. Repeating that here would be a second copy of
// an argument that is already made. What is NOT settled there is whether the ELEMENT reads
// storage, hands the codec the scale it actually has, and shows the learner the answer the
// codec returned — so every case below drives the real element through the fixture's host and
// asserts what is on screen.
//
// ── THE ROUND TRIP IS A ROUND TRIP ──
//
// The record restored from is the one the encoder produced during a real selection, taken off
// the host that stored it, never a literal typed into this file. A literal keeps passing after
// the encoder changes, which is the failure shape this phase keeps finding. The first element
// is then genuinely removed from the document and a fresh one is mounted, because "restores"
// is a claim about a NEW element reading storage rather than about a field surviving a
// re-render.
//
// ── A RESTORE IS NOT AN INTERACTION, AND THE TELEMETRY IS WHERE THAT IS OBSERVABLE ──
//
// A restored answer was already reported when the learner gave it. Emitting it again on the
// remount would make one survey response look like two, in a report nobody would have reason
// to doubt — the second event is well-formed, correctly attributed and completely false. So
// the restoring mount asserts an EMPTY event list rather than merely a scored-result-free one.
//
// ── DISCARD IS WHOLE, AND THE CASE THAT MATTERS IS THE ONE WHOSE WRONG ANSWER IS FRIENDLY ──
//
// An author replaces a five-point agreement scale with a three-point one; a learner returns
// holding `agree-strong`. Snapping to the nearest survivor looks like a courtesy and IS A
// CHANGED ANSWER — the learner is shown, and the report records, something they did not say,
// and nobody is told. On this widget the stored value IS the datum the whole thing exists to
// collect, so the corruption is of the primary record rather than of a position in one.
//
// So the discard case asserts NOTHING is checked, and separately that no surviving point is
// checked either. Both directions, because "the stored point is not selected" is also true of
// a snap to its neighbour.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { all, mount, one, recordingHost, scaleConfig, settle } from './fixture.js';

/** The composed event the element dispatches when a stored record is discarded (STATE-006). */
const DISCARD_EVENT = 'webnubs-state-discarded';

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

/**
 * The bytes a host stores: the record, encoded exactly once, by the host.
 *
 * MEASURED IN ENCODED BYTES RATHER THAN IN OBJECT KEYS, because bytes are what the
 * whole-attempt budget in `spec/protocol/06-state.md` §6.1 is denominated in and the host is
 * its allocator. `TextEncoder` rather than `String.length` for the same reason: the budget
 * counts what crosses the wire, and a record carrying a non-ASCII identifier would count
 * differently in the two.
 *
 * @param {unknown} value
 * @returns {number}
 */
const storedBytes = (value) => new TextEncoder().encode(JSON.stringify(value)).length;

/**
 * @param {HTMLElement} element
 * @returns {string|null} The identifier of the point that is checked, or null if none is.
 */
function checkedPointId(element) {
  const checked = all(element, 'input[type="radio"]').find((input) => input.checked);
  return checked === undefined ? null : checked.value;
}

/**
 * Answer the question, through the platform's own change event.
 *
 * @param {HTMLElement} element
 * @param {number} index
 * @returns {Promise<void>}
 */
async function choose(element, index) {
  all(element, 'input[type="radio"]')[index].click();
  await settle(element);
}

describe('rating-state-roundtrip', () => {
  it('rating-state-roundtrip restores the point a learner chose, into a freshly mounted element', async () => {
    const config = scaleConfig();

    const first = track(await mount(config));
    await choose(first, 3);
    expect(checkedPointId(first)).toBe('agree');
    expect(host.writes).toHaveLength(1);

    // GENUINELY REMOVED, not merely re-rendered. "Restores" is a claim about a new element
    // reading storage, and an element left in the document would let a surviving field pass
    // for a successful read.
    first.remove();
    mounted.pop();

    // The record the SECOND element reads is the one the FIRST element's encoder wrote, taken
    // off the host that stored it — never a literal typed into this file.
    const stored = host.stored;
    expect(stored).toEqual({ stateVersion: 1, payload: { p: 'agree' } });

    const second = track(await mount(config));

    expect(checkedPointId(second)).toBe('agree');
    expect(host.reads.length).toBeGreaterThan(0);
  });

  it('rating-state-roundtrip emits nothing at all for a restoration', async () => {
    // A RESTORE IS NOT AN INTERACTION. The response was already reported when the learner gave
    // it; a second event would make one survey response look like two, and the duplicate would
    // be well-formed, correctly attributed and completely false.
    const config = scaleConfig();

    const first = track(await mount(config));
    await choose(first, 3);
    first.remove();
    mounted.pop();

    const stored = host.stored;
    host.detach();
    const quietHost = recordingHost({ stored });
    host = quietHost;

    const second = track(await mount(config));

    expect(checkedPointId(second)).toBe('agree');
    // The whole list, not a filter for one verb. "No scored result" would be satisfied by a
    // duplicated `item.responded`, which is the event that actually corrupts the report.
    expect(quietHost.events).toEqual([]);
    expect(quietHost.announcements).toEqual([]);
  });

  it('rating-state-roundtrip writes a record whose size does not grow with the scale', async () => {
    // The record is one identifier either way, so a two-point scale and a fifty-point scale
    // cost the same at the same answer. Measured against the 4096-byte whole-attempt budget
    // rather than asserted as small: the number that matters is the distance.
    const short = track(await mount(scaleConfig()));
    await choose(short, 3);
    const shortRecord = host.stored;

    host.detach();
    host = recordingHost();

    const long = track(
      await mount(
        scaleConfig({
          points: Array.from({ length: 50 }, (_, index) => ({
            id: index === 3 ? 'agree' : `point-${index}`,
            label: `A deliberately long label for point number ${index}`,
          })),
        }),
      ),
    );
    await choose(long, 3);

    expect(host.stored).toEqual(shortRecord);
    expect(storedBytes(host.stored)).toBe(storedBytes(shortRecord));
    // 42 bytes for `agree` in the `{stateVersion, payload}` envelope (the flat record before
    // it was 20, under a bound of a hundredth). Still about a hundredth of the budget.
    expect(storedBytes(host.stored)).toBe(42);
    expect(storedBytes(host.stored)).toBeLessThan(4096 / 50);
  });

  it('rating-state-roundtrip leaves the answer showing when the write fails', async () => {
    // The learner chose the point they chose, and only the saving of that fact failed. A
    // widget that cleared the selection would misreport which of the two happened.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    host.detach();
    host = recordingHost();
    const element = track(await mount(scaleConfig()));

    const services = element.services;
    services.writeState = async () => ({ ok: false, code: 'quota' });

    await choose(element, 3);

    expect(checkedPointId(element)).toBe('agree');
    expect(host.events.some((event) => event.verb === 'item.responded')).toBe(true);
  });
});

describe('rating-state-discard', () => {
  it('rating-state-discard renders unanswered for a record naming a point the content no longer has', async () => {
    // THE CASE THIS FILE EXISTS FOR. The stored answer is `agree-strong`; the author has since
    // published a three-point scale that does not contain it.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    host.detach();
    host = recordingHost({ stored: { stateVersion: 1, payload: { p: 'agree-strong' } } });

    const survivors = [
      { id: 'disagree', label: 'Disagree' },
      { id: 'neutral-point', label: 'Neither agree nor disagree' },
      { id: 'agree', label: 'Agree' },
    ];
    const element = track(await mount(scaleConfig({ points: survivors })));

    expect(checkedPointId(element)).toBeNull();
    // Asserted against EVERY survivor rather than against the stored identifier, because "the
    // stored point is not selected" is also true of a snap to its neighbour — which is the
    // failure this case is actually about.
    for (const point of survivors) {
      expect(all(element, `input[value="${point.id}"]`)[0].checked, point.id).toBe(false);
    }
    expect(all(element, 'input[type="radio"]')).toHaveLength(survivors.length);
  });

  it('rating-state-discard reports the discard with the reason that tells the two causes apart', async () => {
    // STATE-006. "Something was discarded" is a report nobody can act on: `unknown-point` says
    // the author edited the scale, and `unknown-version` says the record is of another
    // version. Those are different conversations.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    host.detach();
    host = recordingHost({ stored: { stateVersion: 1, payload: { p: 'agree-strong' } } });

    track(
      await mount(
        scaleConfig({
          points: [
            { id: 'no', label: 'No' },
            { id: 'yes', label: 'Yes' },
          ],
        }),
      ),
    );

    expect(discards).toEqual(['unknown-point']);
  });

  it('rating-state-discard discards a record at an unrecognised version, under its own reason', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    host.detach();
    host = recordingHost({ stored: { stateVersion: 999, payload: { p: 'agree' } } });

    const element = track(await mount(scaleConfig()));

    expect(checkedPointId(element)).toBeNull();
    expect(discards).toEqual(['unknown-version']);
  });

  it('rating-state-discard renders the scale rather than a notice when a record is thrown away', async () => {
    // A DISCARDED RECORD IS NOT BROKEN CONTENT. The question is fine; only the learner's saved
    // answer was unreadable, and the correct outcome is a question they can answer again. A
    // widget that showed the error notice here would tell an author their content is faulty
    // because somebody else's stored state went stale.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    host.detach();
    host = recordingHost({ stored: 'not a record at all' });

    const element = track(await mount(scaleConfig()));

    expect(one(element, '.notice')).toBeNull();
    expect(one(element, '.scale')).not.toBeNull();
    expect(all(element, 'input[type="radio"]')).toHaveLength(5);
    expect(discards).toEqual(['uninterpretable']);
  });

  it('rating-state-discard lets the learner answer again after a discard, and stores that answer', async () => {
    // The discard is only harmless if the question is still operable afterwards. A restore
    // path that left the element in a half-initialised state would satisfy every assertion
    // above and fail the learner at the first click.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    host.detach();
    host = recordingHost({ stored: { stateVersion: 1, payload: { p: 'gone' } } });

    const element = track(await mount(scaleConfig()));
    expect(checkedPointId(element)).toBeNull();

    await choose(element, 1);

    expect(checkedPointId(element)).toBe('disagree');
    expect(host.stored).toEqual({ stateVersion: 1, payload: { p: 'disagree' } });
  });

  it('rating-state-roundtrip does not overwrite a live answer with a slow read', async () => {
    // THE READ HAS A DEADLINE AND THE LEARNER DOES NOT WAIT FOR IT. `READ_DEADLINE_MS` is five
    // seconds, so on any host that is not instantaneous — which is every LMS-backed one — the
    // window between the read starting and the read resolving is wide enough to answer in.
    //
    // The failure this pins is worse than a stale render. `choosePoint` has already emitted
    // `item.responded`, `progress.changed` and `result.unscored` for the newer answer and has
    // already written it; the restore path emits nothing and writes nothing. So an unguarded
    // restore leaves the STORE holding the newer value and the SCREEN showing the older one,
    // with no announcement and no warning — the learner and the report disagreeing, and the
    // disagreement invisible to both. Hence the two assertions at the end rather than one.
    //
    // Both siblings guard the same race and both are tested for it; this widget was the one
    // the template's guard did not travel to.
    host.detach();
    host = recordingHost({
      stored: { stateVersion: 1, payload: { p: 'disagree-strong' } },
      read: 'held',
    });

    // The read is held open by the host for as long as this test says, so the in-flight window
    // is one this test opens and closes rather than one it races.
    const element = track(await mount(scaleConfig(), {}));

    // The learner gives up waiting and answers.
    await choose(element, 3);
    expect(checkedPointId(element)).toBe('agree');

    // The stale read now lands.
    host.releaseRead();
    await settle(element);

    // What the learner sees is still what the learner chose...
    expect(checkedPointId(element)).toBe('agree');
    // ...and it still agrees with what was reported and stored. Asserted separately because a
    // restore that replaced only the screen would satisfy neither the learner nor the report,
    // and asserting one of them would leave the other free to drift.
    expect(host.stored).toEqual({ stateVersion: 1, payload: { p: 'agree' } });
  });
});
