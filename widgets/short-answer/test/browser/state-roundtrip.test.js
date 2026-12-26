// The learner types, leaves, comes back — and every record that is not what they typed is
// thrown away whole.
//
// ── THE SUBJECT IS THE ELEMENT'S USE OF THE CODEC, NOT THE CODEC ──
//
// `widgets/short-answer/test/state.test.js` already tests `decodeState` and `encodeState`
// as pure functions, at every shape, with the prefix case checked against every cut of the
// stored draft rather than only against the whole of it. Repeating that here would be a second
// copy of an argument that is already made. What is NOT settled there is whether the ELEMENT
// reads storage, writes what is actually in the box, and shows the learner the draft the codec
// returned — so every case below drives the real element through the fixture's host and asserts
// what is on screen.
//
// ── THE ROUND TRIP IS A ROUND TRIP ──
//
// The record restored from is the one the encoder produced during real typing, taken off the
// host that stored it, never a literal typed into this file. A literal keeps passing after the
// encoder changes, which is the failure shape this phase keeps finding. The first element is
// then genuinely removed from the document and a fresh one is mounted, because "restores" is a
// claim about a NEW element reading storage rather than about a field surviving a re-render.
//
// ── THE DRAFT IS THE SUBJECT, NOT THE SUBMISSION ──
//
// This widget is the first in the line where the interaction has two steps, and the interesting
// state lives in the gap: a learner who wrote three sentences and closed the tab has not
// submitted anything and has certainly done work. So the cases below type WITHOUT submitting,
// and the restored element is asserted to show the draft in the field and NOT to show the
// confirmation — because the confirmation is a claim about a submission this mount never saw
// and never reported.
//
// ── A RESTORE IS NOT AN INTERACTION, AND ON THIS WIDGET THAT IS SHARPER THAN ELSEWHERE ──
//
// `attempt.started` fires on the FIRST KEYSTROKE here, not on the first submission. Filling the
// field from storage is not a keystroke. An element is connected whenever it is rendered, which
// happens on a reload and on any DOM move, so a restore that counted as an interaction would
// report an attempt for every learner who reopened a page and did nothing — invisibly, because
// nothing failed. The restoring mount therefore asserts an EMPTY event list rather than merely
// one with no response in it.
//
// ── DISCARD IS WHOLE, AND THE FRIENDLY WRONG ANSWER HERE IS A PREFIX ──
//
// The Rating's dangerous repair is a snap to a neighbouring point. There is no neighbour for a
// sentence. The dangerous repair here is a PREFIX: a truncated draft is still prose, it reads
// like something a learner might have stopped writing, and it will be submitted. So the discard
// cases assert the field is EMPTY and, separately, that it holds no prefix of the stored draft —
// because "does not show the whole thing" is also true of showing most of it.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mount, one, questionConfig, recordingHost, settle, submit, type } from './fixture.js';

/** The composed event the element dispatches when a stored record is discarded (STATE-006). */
const DISCARD_EVENT = 'webnubs-state-discarded';

/**
 * A draft with angle brackets and an ampersand in it, which is the markup-sink hazard.
 *
 * IT CARRIES TWO TAG-SHAPED RUNS AND ONE BARE COMPARISON, because they fail differently. A
 * `<b>` that became an element is a rendering path that parsed; a `< 1` that became one is a
 * parser that guessed. Both are asserted against by NAME below rather than by reading markup —
 * `innerHTML` is banned repository-wide by `packages/eslint-config`, and reading it here to
 * check for markup would be this file breaking the rule it is checking.
 */
const MARKUP_DRAFT = 'pressure < 1 atm & <b>bold</b> <script>alert(1)</script> boils sooner';

/** A draft in a script where the byte count and the character count are far apart. */
const MULTIBYTE_DRAFT = '気圧が低いので、水はより低い温度で沸騰します。';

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
 * MEASURED IN ENCODED BYTES RATHER THAN IN CHARACTERS, because bytes are what the whole-attempt
 * budget in `spec/protocol/06-state.md` §5 is denominated in and the host is its allocator.
 * `TextEncoder` rather than `String.length` for the same reason, and on this widget the two
 * genuinely disagree — the multi-byte case below is where.
 *
 * @param {unknown} value
 * @returns {number}
 */
const storedBytes = (value) => new TextEncoder().encode(JSON.stringify(value)).length;

/**
 * What is in the box.
 *
 * READ OFF THE LIVE CONTROL rather than off a property, because the control IS the record on
 * this widget — the element deliberately keeps no mirrored copy, and a test that read a
 * property would be asserting the copy this design does not have.
 *
 * @param {HTMLElement} element
 * @returns {string}
 */
const fieldValue = (element) => one(element, 'input.field').value;

describe('short-answer-state-roundtrip', () => {
  it('short-answer-state-roundtrip restores an unsubmitted draft into a freshly mounted element', async () => {
    const config = questionConfig();

    const first = track(await mount(config));
    await type(first, 'because the air pressure is lower up there');
    expect(fieldValue(first)).toBe('because the air pressure is lower up there');
    expect(host.writes.length).toBeGreaterThan(0);

    // GENUINELY REMOVED, not merely re-rendered. "Restores" is a claim about a new element
    // reading storage, and an element left in the document would let a surviving field pass for
    // a successful read.
    first.remove();
    mounted.pop();

    // The record the SECOND element reads is the one the FIRST element's encoder wrote, taken
    // off the host that stored it — never a literal typed into this file.
    const stored = host.stored;
    expect(stored).toEqual({
      stateVersion: 1,
      payload: { a: 'because the air pressure is lower up there' },
    });

    const second = track(await mount(config));

    expect(fieldValue(second)).toBe('because the air pressure is lower up there');
    expect(host.reads.length).toBeGreaterThan(0);
  });

  it('short-answer-state-roundtrip restores a draft containing angle brackets as characters', async () => {
    // THE MARKUP-SINK HAZARD, ASSERTED ON THE RESTORE PATH RATHER THAN ONLY ON THE INPUT PATH.
    // `learner-text.test.js` proves the submitted answer is rendered as text; this proves the
    // STORED one survives the round trip as text too. They are different paths — one goes
    // through the confirmation region, the other through a control's value — and a change that
    // satisfies one can break the other.
    const config = questionConfig();

    const first = track(await mount(config));
    await type(first, MARKUP_DRAFT);
    first.remove();
    mounted.pop();

    const second = track(await mount(config));

    expect(fieldValue(second)).toBe(MARKUP_DRAFT);
    // NO ELEMENT WAS CREATED FROM THE CHARACTERS, asserted by tag name over the whole root
    // rather than by reading markup. The field's value is a string property on a control, so
    // there is nothing for a parser to have run on — which is the claim, and querying for the
    // elements a parser would have produced is how it fails if that ever stops being true.
    expect(one(second, 'script')).toBeNull();
    expect(one(second, 'b')).toBeNull();
    // And the control holds no child nodes at all: an input cannot have element children, so a
    // non-empty child list would mean the value took a route other than the value property.
    expect(one(second, 'input.field').childNodes).toHaveLength(0);
  });

  it('short-answer-state-roundtrip restores a multi-byte draft unchanged, and stores more bytes than characters', async () => {
    const config = questionConfig();

    const first = track(await mount(config));
    await type(first, MULTIBYTE_DRAFT);
    first.remove();
    mounted.pop();

    const stored = host.stored;
    expect(stored).toEqual({ stateVersion: 1, payload: { a: MULTIBYTE_DRAFT } });
    // `STATE-008`/`STATE-009` in the place they actually bite: the draft is three times bigger
    // in the unit the host enforces than in the unit it is forbidden to use, and the record
    // carries every one of those bytes. Measured: 23 characters, 69 bytes; the record is 60
    // characters and 106 bytes. (The record as a whole was more than twice its character count
    // while the envelope was 14 ASCII bytes. At 37 it is not, so the claim is stated on the
    // draft, exactly.)
    const draftCharacters = MULTIBYTE_DRAFT.length;
    expect(storedBytes(MULTIBYTE_DRAFT) - 2).toBe(draftCharacters * 3);
    expect(storedBytes(stored)).toBe(JSON.stringify(stored).length + draftCharacters * 2);
    expect(storedBytes(stored)).toBe(106);

    const second = track(await mount(config));

    // Character for character, with no normalisation applied anywhere on the path.
    expect(fieldValue(second)).toBe(MULTIBYTE_DRAFT);
    expect([...fieldValue(second)]).toEqual([...MULTIBYTE_DRAFT]);
  });

  it('short-answer-state-roundtrip emits nothing at all for a restoration', async () => {
    // A RESTORE IS NOT AN INTERACTION, and `attempt.started` fires on the first KEYSTROKE here.
    // A restore that counted as one would report an attempt for a learner who reopened a page
    // and did nothing.
    const config = questionConfig();

    const first = track(await mount(config));
    await type(first, 'a draft nobody has submitted');
    first.remove();
    mounted.pop();

    const stored = host.stored;
    host.detach();
    const quietHost = recordingHost({ stored });
    host = quietHost;

    const second = track(await mount(config));

    expect(fieldValue(second)).toBe('a draft nobody has submitted');
    // The whole list, not a filter for one verb. "No response event" would be satisfied by a
    // duplicated `attempt.started`, which is the event that actually corrupts the report.
    expect(quietHost.events).toEqual([]);
    expect(quietHost.announcements).toEqual([]);
  });

  it('short-answer-state-roundtrip restores the draft without claiming it was submitted', async () => {
    // The confirmation region says a submission happened. This mount never saw one and never
    // reported one, so re-asserting it would be a claim about a telemetry event that does not
    // exist for this attempt.
    const config = questionConfig();

    const first = track(await mount(config));
    await type(first, 'water boils sooner because the pressure is lower');
    await submit(first);
    expect(one(first, '.recorded')).not.toBeNull();
    first.remove();
    mounted.pop();

    const stored = host.stored;
    host.detach();
    host = recordingHost({ stored });

    const second = track(await mount(config));

    expect(fieldValue(second)).toBe('water boils sooner because the pressure is lower');
    expect(one(second, '.recorded')).toBeNull();
  });

  it('short-answer-state-roundtrip stores an emptied draft rather than resurrecting the old one', async () => {
    // A learner who selects their draft and deletes it has done something. A codec that refused
    // the empty record would leave the previous one standing, and the next mount would hand back
    // text the learner deliberately removed.
    const config = questionConfig();

    const first = track(await mount(config));
    await type(first, 'a first attempt they thought better of');
    await type(first, '');
    expect(host.stored).toEqual({ stateVersion: 1, payload: { a: '' } });
    first.remove();
    mounted.pop();

    const second = track(await mount(config));

    expect(fieldValue(second)).toBe('');
  });

  it('short-answer-state-roundtrip leaves the draft in the box when the write fails', async () => {
    // `STATE-019`: a widget must not present work as saved after a write it was told failed.
    // This widget presents nothing as saved at any point, so there is nothing to withdraw — and
    // critically, it does not respond to a refusal by shortening what the learner wrote, which
    // is the operation `STATE-016` exists to forbid one layer down.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const element = track(await mount(questionConfig()));

    element.services.writeState = async () => ({ ok: false, code: 'quota' });

    const long = 'a deliberately long answer that a constrained host refuses to store '.repeat(8);
    await type(element, long);

    expect(fieldValue(element)).toBe(long);
    expect(one(element, '.recorded')).toBeNull();
  });

  it('short-answer-state-roundtrip does not overwrite live typing with a slow read', async () => {
    // The read has a deadline, and a learner who gave up waiting and started writing must not
    // have their sentence replaced by the one they wrote last week. That is the widget
    // overwriting the learner's work with the learner's older work.
    host.detach();
    host = recordingHost({
      stored: { stateVersion: 1, payload: { a: 'the draft from last week' } },
      read: 'held',
    });

    // The read is held open by the host for as long as this test says, so the in-flight window
    // is one this test opens and closes rather than one it races.
    const element = track(await mount(questionConfig(), {}));
    // The read was issued and is being held: without this the case passes with no read at all.
    expect(host.reads).toHaveLength(1);

    await type(element, 'what they are writing right now');
    host.releaseRead();
    await settle(element);

    expect(fieldValue(element)).toBe('what they are writing right now');
  });

  it('short-answer-state-roundtrip renders an empty field for a record the codec rejects', async () => {
    // NOT A PARTIAL ONE. A truncated draft is still prose and would be submitted; an empty field
    // is a visible loss the learner can act on.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const stale = 'water boils at a lower temperature because the air pressure is lower';
    host.detach();
    host = recordingHost({ stored: { stateVersion: 999, payload: { a: stale } } });

    const element = track(await mount(questionConfig()));

    expect(fieldValue(element)).toBe('');
    // Asserted against EVERY prefix rather than against the whole stored draft, because "the
    // stored draft is not showing" is also true of showing most of it — which is the failure
    // this case is actually about.
    for (let cut = 1; cut <= stale.length; cut += 1) {
      expect(fieldValue(element), `prefix of length ${cut}`).not.toBe(stale.slice(0, cut));
    }
    expect(discards).toEqual(['unknown-version']);
  });

  it('short-answer-state-roundtrip renders the question rather than a notice when a record is thrown away', async () => {
    // A DISCARDED RECORD IS NOT BROKEN CONTENT. The question is fine; only the learner's saved
    // draft was unreadable, and the correct outcome is a field they can type into again. A
    // widget that showed the error notice here would tell an author their content is faulty
    // because somebody else's stored state went stale.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    host.detach();
    host = recordingHost({ stored: 'not a record at all' });

    const element = track(await mount(questionConfig()));

    expect(one(element, '.notice')).toBeNull();
    expect(one(element, 'input.field')).not.toBeNull();
    expect(fieldValue(element)).toBe('');
    expect(discards).toEqual(['uninterpretable']);
  });

  it('short-answer-state-roundtrip lets the learner write again after a discard, and stores that', async () => {
    // The discard is only harmless if the field is still operable afterwards. A restore path
    // that left the element half-initialised would satisfy every assertion above and fail the
    // learner at the first keystroke.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    host.detach();
    host = recordingHost({ stored: { stateVersion: 1, payload: { a: 42 } } });

    const element = track(await mount(questionConfig()));
    expect(fieldValue(element)).toBe('');
    expect(discards).toEqual(['uninterpretable']);

    await type(element, 'a fresh answer');

    expect(fieldValue(element)).toBe('a fresh answer');
    expect(host.stored).toEqual({ stateVersion: 1, payload: { a: 'a fresh answer' } });
  });
});
