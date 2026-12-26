// The learner leaves at card seven and comes back — and every record that is not that one is
// thrown away whole.
//
// ── THE SUBJECT IS THE ELEMENT'S USE OF THE CODEC, NOT THE CODEC ──
//
// `widgets/flashcard/test/state.test.js` already tests `decodeState` and `encodeState` as
// pure functions, at every shape, with the out-of-range index checked against the last card as
// well as the first. Repeating that here would be a second copy of an argument that is already
// made. What is NOT settled there is whether the ELEMENT reads storage, hands the codec the
// deck it actually has, and shows the learner the answer the codec returned — so every case
// below drives the real element through the fixture's host and asserts what is on screen.
//
// ── THE ROUND TRIP IS A ROUND TRIP ──
//
// The record restored from is the one the encoder produced during a real navigation, taken off
// the host that stored it, never a literal typed into this file. A literal keeps passing after
// the encoder changes, which is the failure shape this phase keeps finding. The first element
// is then genuinely removed from the document and a fresh one is mounted, because "restores"
// is a claim about a NEW element reading storage rather than about a field surviving a
// re-render.
//
// ── DISCARD IS WHOLE, AND THE CASE THAT MATTERS IS THE ONE WHOSE WRONG ANSWER IS FRIENDLY ──
//
// An author shortens a twenty-card deck to eight; a learner returns holding index 14. Clamping
// to card 8 looks like a courtesy and is a second, undocumented behaviour sitting beside a
// documented one — the learner is placed on a card they never reached, told nothing, and
// neither they nor anybody they ask can tell that apart from where they actually stopped.
// `SPEC-08` and UI-SPEC E5's `partial` row both say discard, and a discard is VISIBLE: the
// learner sees card 1 and knows something was lost. Between a failure a learner can see and
// one nobody can see, this project takes the visible one every time.
//
// So the out-of-range case asserts the FIRST card by name and asserts the last card is not
// showing, in the same case. Both directions, because a deck short enough for the two answers
// to coincide would let a clamp pass a test that only named one of them.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { all, mount, one, recordingHost, settle } from './fixture.js';

/** The composed event the element dispatches when a stored record is discarded (STATE-006). */
const DISCARD_EVENT = 'webnubs-state-discarded';

let host = null;
const mounted = [];
const discards = [];
const strays = [];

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
  while (strays.length > 0) strays.pop().remove();
  vi.restoreAllMocks();
});

/**
 * A deck of any length, every card a front and a back, as the published schema requires.
 *
 * BUILT HERE RATHER THAN ADDED TO THE SHARED FIXTURE. The two decks this file needs are a
 * seven-card one and a five-hundred-card one, and both exist to make ONE argument — that the
 * stored record does not grow with the deck. A fixture module is where a deck goes when more
 * than one file has a use for it; these two do not.
 *
 * @param {number} count
 * @returns {{cards: Array<{front: string, back: string}>}}
 */
function deckOf(count) {
  const cards = [];
  for (let index = 0; index < count; index += 1) {
    cards.push({
      front: `Prompt ${index + 1}`,
      back: `Answer ${index + 1}`,
    });
  }
  return { cards };
}

/**
 * The bytes a host stores: the record, encoded exactly once, by the host.
 *
 * MEASURED IN ENCODED BYTES RATHER THAN IN OBJECT KEYS, because bytes are what the whole-attempt
 * budget in `spec/protocol/06-state.md` §6.1 is denominated in and the host is its allocator.
 * `TextEncoder` rather than `String.length` for the same reason: the budget counts what crosses
 * the wire, and a record carrying a non-ASCII character would count differently in the two.
 *
 * @param {unknown} value
 * @returns {number}
 */
const storedBytes = (value) => new TextEncoder().encode(JSON.stringify(value)).length;

/**
 * A real focusable control outside the widget, so "focus did not move" has somewhere to be.
 *
 * @returns {HTMLButtonElement}
 */
function outsideControl() {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'outside';
  document.body.append(button);
  strays.push(button);
  return button;
}

/**
 * Step forward through the deck, one activation at a time.
 *
 * @param {HTMLElement} element
 * @param {number} steps
 * @returns {Promise<void>}
 */
async function advance(element, steps) {
  for (let step = 0; step < steps; step += 1) {
    one(element, '.next').click();
    await settle(element);
  }
}

/** The face that is showing: the one without the inert attribute. */
const showingLabel = (element) => one(element, '.face:not([inert]) .face-label').textContent.trim();

describe('state-roundtrip', () => {
  it('restores card seven with its front face onto a fresh element', async () => {
    const config = deckOf(10);

    const first = track(await mount(config));
    await advance(first, 6);

    expect(one(first, '.position').textContent.trim()).toBe('7 of 10');
    const written = host.stored;

    first.remove();
    mounted.pop();

    const second = track(await mount(config));

    // The record was not rewritten on the way back in: the restore is a READ.
    expect(host.stored).toBe(written);
    expect(one(second, '.position').textContent.trim()).toBe('7 of 10');
    expect(one(second, '.face--front').hasAttribute('inert')).toBe(false);
    expect(one(second, '.face--back').hasAttribute('inert')).toBe(true);
    expect(showingLabel(second)).toBe('Front');
    expect(one(second, '.flip').textContent.trim()).toBe('Show back');
    expect(discards).toEqual([]);
  });

  it('announces nothing and emits nothing when it restores', async () => {
    // A RESTORE IS NOT AN ATTEMPT. A returning learner sees their position and hears nothing;
    // a page carrying six widgets would otherwise open with six position announcements, all
    // queued into the host's single live region, and the learner would hear the last one.
    const config = deckOf(10);

    const first = track(await mount(config));
    await advance(first, 6);

    first.remove();
    mounted.pop();
    host.announcements.length = 0;
    host.events.length = 0;

    const second = track(await mount(config));

    expect(one(second, '.position').textContent.trim()).toBe('7 of 10');
    expect(host.announcements).toEqual([]);
    expect(host.events).toEqual([]);
  });

  it('writes the envelope around one index and no card content, flip state or scroll position', async () => {
    // The three things this record deliberately does not carry are each the thing somebody
    // will eventually add, so each is asserted absent by name rather than by a size bound: a
    // record that grew with the author's prose would fit in one deployment and not in another
    // purely because somebody wrote a longer answer.
    const config = deckOf(10);

    const element = track(await mount(config));
    await advance(element, 6);
    one(element, '.flip').click();
    await settle(element);

    const written = host.stored;
    expect(typeof written).toBe('object');
    expect(written).not.toBeNull();
    expect(Object.keys(written).sort()).toEqual(['payload', 'stateVersion']);
    expect(written.stateVersion).toBe(1);
    expect(written.payload).toEqual({ i: 6 });

    const encoded = JSON.stringify(written);
    expect(encoded).not.toContain('Prompt');
    expect(encoded).not.toContain('Answer');
    expect(encoded).not.toContain('card-7');
    expect(encoded).not.toMatch(/flip|expand|facing|scroll|seen/i);

    // Flipping wrote nothing new: the record is a position in the deck, and per-card flip
    // state is not part of it (N-2).
    expect(host.writes.at(-1)).toEqual(written);
  });

  it('writes the same number of bytes for a five-card deck and a five-hundred-card deck', async () => {
    // EQUALITY, NOT A BOUND. A bound is satisfied by a record that grows and happens to stay
    // under it today; equality is the claim D-12 actually makes, which is that the cost of
    // this record is independent of the deck. The index is held at the same card in both so
    // that deck size is the only thing that differs — an index with more digits does cost
    // more bytes, and that is a property of the number rather than of the deck.
    const small = track(await mount(deckOf(5)));
    await advance(small, 1);
    const smallRecord = host.stored;
    const smallBytes = storedBytes(smallRecord);

    small.remove();
    mounted.pop();
    host.detach();
    host = recordingHost();

    const large = track(await mount(deckOf(500)));
    await advance(large, 1);
    const largeRecord = host.stored;

    expect(one(small, '.position')).not.toBeNull();
    expect(one(large, '.position').textContent.trim()).toBe('2 of 500');
    expect(storedBytes(largeRecord)).toBe(smallBytes);
    expect(largeRecord).toEqual(smallRecord);

    // One card is on screen at any deck size (N-1), which is the other half of the same
    // decision: neither the record nor the tree grows with the deck.
    expect(all(large, '.card')).toHaveLength(1);
    expect(all(large, '.face')).toHaveLength(2);
  });

  it('moves no focus when it restores', async () => {
    // F-11. The widget moves focus on nobody's initiative but the caller's, and a restore has
    // no caller — it happens because the element connected. A widget that focused itself on
    // restore would take a returning learner's focus out of whatever they were doing, and on
    // a page of several widgets the last one to finish reading storage would win.
    const config = deckOf(10);

    const first = track(await mount(config));
    await advance(first, 6);
    first.remove();
    mounted.pop();

    const anchor = outsideControl();
    anchor.focus();
    expect(document.activeElement).toBe(anchor);

    const second = track(await mount(config));

    expect(one(second, '.position').textContent.trim()).toBe('7 of 10');
    expect(document.activeElement).toBe(anchor);
    expect(second.renderRoot.activeElement).toBeNull();
  });
});

describe('state-discard', () => {
  it('starts at the first card when the version stamp is unrecognised', async () => {
    // STATE-003 and SPEC-08. The version is checked before the payload is looked at: a
    // well-formed payload under an unknown stamp is still unreadable, and reading it because
    // it happens to parse is the first step of the guessing this refuses to do.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    host.detach();
    host = recordingHost({ stored: { stateVersion: 99, payload: { i: 3 } } });

    const element = track(await mount(deckOf(10)));

    expect(discards).toEqual(['unknown-version']);
    expect(one(element, '.position').textContent.trim()).toBe('1 of 10');
    expect(showingLabel(element)).toBe('Front');

    // NO ERROR IS RENDERED. Discarding an unreadable record is the conformant behaviour, not
    // a fault, and a learner shown the error notice for it would be told the deck is broken
    // when the deck is fine.
    expect(one(element, '.notice')).toBeNull();
    expect(one(element, '.deck')).not.toBeNull();
  });

  it('discards an index beyond the deck rather than clamping to the last card', async () => {
    // THE CASE THAT MATTERS. Both answers are asserted — the first card by name AND the last
    // card by name — because a clamp and a discard are two behaviours that both look like
    // they work, and a test that only named the one it expected would pass against either on
    // a deck short enough for them to coincide.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    host.detach();
    host = recordingHost({ stored: { stateVersion: 1, payload: { i: 14 } } });

    const element = track(await mount(deckOf(5)));

    // THE OBSERVABLE OUTCOME FIRST, AND THE REPORTED REASON SECOND. What a learner can see is
    // the claim; the discard reason is the operator's copy of it. A case that checked the flag
    // first would report a clamp as "the wrong reason was reported" rather than as "the
    // learner is on a card they never reached".
    expect(one(element, '.position').textContent.trim()).toBe('1 of 5');
    expect(one(element, '.position').textContent.trim()).not.toBe('5 of 5');
    expect(one(element, '.face--front .face-content').textContent).toContain('Prompt 1');
    expect(discards).toEqual(['index-out-of-range']);
    expect(one(element, '.previous').getAttribute('aria-disabled')).toBe('true');
    expect(one(element, '.next').getAttribute('aria-disabled')).toBe('false');
  });

  it('starts at the first card when the stored value is null', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    host.detach();
    host = recordingHost({ stored: null });

    const element = track(await mount(deckOf(10)));

    expect(discards).toEqual(['uninterpretable']);
    expect(one(element, '.position').textContent.trim()).toBe('1 of 10');
    expect(one(element, '.notice')).toBeNull();
  });

  it('starts at the first card when the stored value is a string', async () => {
    // A STRING IS THE SHAPE THIS ARRIVES IN WHEN SOMEBODY STRINGIFIES ON THE WRITE PATH. The
    // widget hands the host a VALUE and the host performs the only encoding; a record that
    // comes back as text says one of the two parties encoded twice, and guessing at what is
    // inside it is exactly the repair STATE-005 forbids.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    host.detach();
    host = recordingHost({ stored: '{"stateVersion":1,"payload":{"i":3}}' });

    const element = track(await mount(deckOf(10)));

    expect(discards).toEqual(['uninterpretable']);
    expect(one(element, '.position').textContent.trim()).toBe('1 of 10');
    expect(one(element, '.notice')).toBeNull();
  });

  it('starts at the first card when the record carries a version but no index', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    host.detach();
    host = recordingHost({ stored: { stateVersion: 1, payload: {} } });

    const element = track(await mount(deckOf(10)));

    expect(discards).toEqual(['uninterpretable']);
    expect(one(element, '.position').textContent.trim()).toBe('1 of 10');
    expect(showingLabel(element)).toBe('Front');
    expect(one(element, '.notice')).toBeNull();
  });

  it('starts at the first card when the record is of the earlier flat shape', async () => {
    // `{v: 1, i: 3}` addressed card 4 of this deck in earlier versions. It is not read now.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    host.detach();
    host = recordingHost({ stored: { v: 1, i: 3 } });

    const element = track(await mount(deckOf(10)));

    expect(discards).toEqual(['uninterpretable']);
    expect(one(element, '.position').textContent.trim()).toBe('1 of 10');
    expect(one(element, '.notice')).toBeNull();
  });
});
