// A record the widget saved restores, and a record of the earlier flat shape `{v: 1, i: <index>}`
// is discarded cleanly: nothing reads it any more. The record is built with the encoder in
// `src/state.js`, seeded into the recording host, and the visible state is read off the mounted
// element: which card is showing, which face, and the position line.
//
// THE RECORD IS `{stateVersion: 1, payload: {i: <index>}}` AND CARRIES NO FACE. Navigating always presents the front
// (N-2), so "a mid-deck record" restores to that card's FRONT, and the back is one flip away:
// the cases below assert both halves, so a restore that landed on the right index but the wrong
// face, or on the right face of the wrong card, fails.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeState } from '../../src/state.js';
import { mount, one, recordingHost, settle } from './fixture.js';

const DISCARD_EVENT = 'webnubs-state-discarded';

let host = null;
const mounted = [];
const discards = [];
const onDiscard = (event) => discards.push(event.detail.reason);
document.addEventListener(DISCARD_EVENT, onDiscard);

beforeEach(() => {
  host = recordingHost();
});

afterEach(() => {
  host?.detach();
  host = null;
  discards.length = 0;
  vi.restoreAllMocks();
  while (mounted.length > 0) mounted.pop().remove();
});

const deck = (count) => ({
  cards: Array.from({ length: count }, (_, index) => ({
    front: `Prompt ${index + 1}`,
    back: `Answer ${index + 1}`,
  })),
});

const showing = (element) => ({
  label: one(element, '.face:not([inert]) .face-label').textContent.trim(),
  text: one(element, '.face:not([inert]) .face-content').textContent.trim(),
  position: one(element, '.position').textContent.trim(),
});

describe('records the widget has saved', () => {
  for (const index of [0, 1, 4]) {
    it(`restores index ${index} onto that card's front, with no event for it`, async () => {
      host.stored = encodeState(index);
      const element = await mount(deck(5));
      mounted.push(element);
      expect(showing(element)).toEqual({
        label: 'Front',
        text: `Prompt ${index + 1}`,
        position: `${index + 1} of 5`,
      });
      expect(element.expanded).toBe(false);
      expect(host.events).toEqual([]);
      expect(host.announcements).toEqual([]);
      expect(host.writes).toEqual([]);
      expect(discards).toEqual([]);
    });
  }

  it('a mid-deck record restores to the front, and the back is that card’s own answer', async () => {
    host.stored = encodeState(2);
    // Reduced motion: the face swap is synchronous, so the back is readable at once.
    const element = await mount(deck(5), { reducedMotion: true });
    mounted.push(element);
    expect(showing(element).text).toBe('Prompt 3');

    one(element, '.flip').click();
    await settle(element);
    expect(showing(element)).toEqual({
      label: 'Back',
      text: 'Answer 3',
      position: '3 of 5',
    });
  });

  it('shows the first card when nothing was saved', async () => {
    const element = await mount(deck(5));
    mounted.push(element);
    expect(showing(element).position).toBe('1 of 5');
    expect(discards).toEqual([]);
  });

  const discarded = [
    ['an index past the last card', encodeState(5), 'index-out-of-range'],
    [
      'a version this widget does not know',
      { stateVersion: 999, payload: { i: 1 } },
      'unknown-version',
    ],
    [
      'a record with a key it never wrote',
      { stateVersion: 1, payload: { i: 1, extra: true } },
      'uninterpretable',
    ],
    ['a record that is not an object', 'card 3', 'uninterpretable'],
    // The shape earlier versions saved. An index that would address a card is still not read.
    ['a record of the earlier flat shape', { v: 1, i: 2 }, 'uninterpretable'],
    ['an earlier flat record of another version', { v: 999, i: 1 }, 'uninterpretable'],
  ];
  for (const [name, record, reason] of discarded) {
    it(`discards ${name} and starts on the first card`, async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      host.stored = record;
      const element = await mount(deck(5));
      mounted.push(element);
      expect(showing(element).position).toBe('1 of 5');
      expect(discards).toEqual([reason]);
      expect(warn).toHaveBeenCalledOnce();
    });
  }
});
