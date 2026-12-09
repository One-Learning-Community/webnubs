// The learner leaves and comes back: what survives, and what is thrown away whole.
//
// THE ROUND TRIP IS RUN AS A ROUND TRIP RATHER THAN AS TWO HALVES. The record this file
// restores from is the one the encoder actually produced during a real answer-and-commit,
// never a literal typed into the test — a literal would keep passing after the encoder
// changed, which is the failure shape this phase keeps finding. The element is then genuinely
// torn out of the document and a fresh one is mounted, because "restores" is a claim about a
// new element reading storage rather than about a field surviving a re-render.
//
// DISCARD IS WHOLE, AND THE CASE THAT MATTERS IS THE ONE THAT LOOKS SALVAGEABLE. A record
// naming one option the content no longer has still names three the content does, and
// keeping those three is the tempting, tidy, wrong answer: it hands a learner a partial
// answer they never gave, attached to a question they cannot re-answer into the shape they
// left it in, with nothing on screen to say it was trimmed. `STATE-005` forbids exactly that
// — no partial adoption, no repair, no inference — and the assertion below is written against
// the surviving subset by name so a failure says which bug arrived.

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  DISCARD_EVENT,
  all,
  chosenIndexes,
  mount,
  multipleAnswerConfig,
  one,
  recordingHost,
  settle,
} from './fixture.js';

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

afterEach(() => {
  host?.detach();
  host = null;
  discards.length = 0;
  while (mounted.length > 0) mounted.pop().remove();
  vi.restoreAllMocks();
});

/**
 * A stored record at the shape this widget writes, for the discard cases only.
 *
 * The positive case never uses this — it restores from what the encoder produced.
 *
 * A VALUE RATHER THAN A STRING NOW. The widget hands the host a record and the
 * host performs the only encoding on the path; the adapter's `parseState` hands a
 * parsed record back. A fixture that stored text would be feeding the widget something no
 * host produces, and every discard case below would report `not-a-record` before reaching
 * the structural guard it was written to exercise.
 *
 * @param {number} v The version stamp.
 * @param {object} payload The record's own fields, which are INLINE as of 2026-09-15 —
 *   this widget wrote `{stateVersion, payload:{…}}` until the wrapper was dropped for the
 *   `{v, …}` shape the four widgets built after it already used.
 * @returns {object}
 */
const record = (v, payload) => ({ v, ...payload });

describe('state-roundtrip', () => {
  it('restores the selection and the post-commit view onto a fresh element', async () => {
    host = recordingHost();
    const config = multipleAnswerConfig({ passThreshold: 0.5, maxAttempts: 3 });

    const first = track(await mount(config));
    all(first, '.option')[0].click();
    await settle(first);
    all(first, '.option')[1].click();
    await settle(first);
    one(first, '.submit').click();
    await settle(first);

    const before = {
      chosen: chosenIndexes(first),
      score: one(first, '.score-line').textContent.trim(),
      verdict: one(first, '.verdict').textContent.trim(),
      meta: one(first, '.meta').textContent.trim(),
    };
    expect(before.chosen).toEqual([0, 1]);
    expect(before.verdict).toBe('Passed');

    // The record under test is the encoder's own output, taken from the host that stored it.
    //
    // IT IS A VALUE AND NOT A STRING, WHICH IS THE DOUBLE-ENCODING FIX ASSERTED AT THE WIDGET'S OWN TIER. A
    // widget that stringified before calling `writeState` would have the host stringify it
    // again, so the bytes measured and stored would be a doubly-escaped string that this
    // widget's own measured table never described.
    expect(typeof host.stored).toBe('object');
    expect(host.stored).not.toBeNull();
    expect(Object.keys(host.stored)).toContain('v');
    const written = host.stored;

    first.remove();
    mounted.pop();

    const second = track(await mount(config));

    expect(host.stored).toBe(written);
    expect(chosenIndexes(second)).toEqual(before.chosen);
    expect(one(second, '.score-line').textContent.trim()).toBe(before.score);
    expect(one(second, '.verdict').textContent.trim()).toBe(before.verdict);
    expect(one(second, '.meta').textContent.trim()).toBe(before.meta);
    expect(all(second, '.option').map((option) => option.getAttribute('aria-disabled'))).toEqual([
      'true',
      'true',
      'true',
      'true',
    ]);
    expect(discards).toEqual([]);
  });

  it('restores an unsubmitted selection without restoring a verdict', async () => {
    host = recordingHost();
    const config = multipleAnswerConfig();

    const first = track(await mount(config));
    all(first, '.option')[2].click();
    await settle(first);

    first.remove();
    mounted.pop();

    const second = track(await mount(config));
    expect(chosenIndexes(second)).toEqual([2]);
    expect(one(second, '.feedback')).toBeNull();
    expect(one(second, '.submit')).not.toBeNull();
  });

  it('starts clean and reports the discard when the version is unrecognised', async () => {
    // STATE-003 and STATE-006. The version is checked BEFORE the payload is looked at: a
    // well-formed payload under an unknown stamp is still unreadable, and reading it because
    // it happens to parse is the first step of the guessing this refuses to do.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    host = recordingHost({ stored: record(99, { s: ['a'], a: 4 }) });

    const element = track(await mount(multipleAnswerConfig({ maxAttempts: 5 })));

    expect(discards).toEqual(['unrecognised-version']);
    expect(chosenIndexes(element)).toEqual([]);
    expect(one(element, '.feedback')).toBeNull();
    expect(one(element, '.meta').textContent).toContain('Attempt 1 of 5');
  });

  it('discards the whole record when it names an option the content no longer has', async () => {
    // The surviving subset is named in the assertion rather than merely avoided, so a failure
    // says which bug arrived: `[0]` here would mean the record was filtered and the learner
    // was handed part of an answer they never gave.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    host = recordingHost({ stored: record(1, { s: ['a', 'removed-option'], a: 3 }) });

    const element = track(await mount(multipleAnswerConfig({ maxAttempts: 5 })));

    expect(discards).toEqual(['unknown-option']);
    expect(chosenIndexes(element)).not.toEqual([0]);
    expect(chosenIndexes(element)).toEqual([]);
    expect(one(element, '.meta').textContent).toContain('Attempt 1 of 5');
  });

  it('starts clean on an uninterpretable structure rather than repairing it', async () => {
    // STATE-004 and STATE-005. An unrecognised payload key is an uninterpretable structure
    // and not a field to ignore: ignoring it is how a record written by a newer shape gets
    // half-adopted at the old version, with nothing anywhere saying the meaning changed.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    host = recordingHost({ stored: record(1, { s: ['a'], a: 1, unexpected: true }) });

    const element = track(await mount(multipleAnswerConfig()));

    expect(discards).toEqual(['uninterpretable']);
    expect(chosenIndexes(element)).toEqual([]);
  });

  it('renders normally and reports nothing when there is no stored record', async () => {
    // The complement, so an empty discard list in the cases above is a fact about the widget
    // rather than about a listener that never fires.
    host = recordingHost();
    const element = track(await mount(multipleAnswerConfig()));

    expect(discards).toEqual([]);
    expect(host.reads).toHaveLength(1);
    expect(all(element, '.option')).toHaveLength(4);
    expect(chosenIndexes(element)).toEqual([]);
  });
});
