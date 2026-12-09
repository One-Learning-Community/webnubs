// F-90: a read that answers after the learner has already acted must not move the deck.
//
// The siblings each guard on their own state (Rating `selectedId`, Short Answer `fieldTouched`,
// Ordering `arrangement`). A deck cannot: card one is both the default and a place the learner
// can navigate back to, so the guard is on whether the learner has acted at all.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { PROTOCOL_REVISION } from '@webnubs/widget-base';

import { encodeStateValue } from '../../src/state.js';
import { mount, one, settle, threeCardDeck } from './fixture.js';

/** A host whose read is held until the test releases it. The grant is frozen, so it is built here. */
function heldHost(stored) {
  let release = () => {};
  const services = {
    readState: () =>
      new Promise((resolve) => {
        release = () => resolve({ ok: true, found: true, value: stored });
      }),
    async writeState() {
      return { ok: true };
    },
    recordEvent() {},
    announce() {},
  };
  const listener = (event) => {
    event.detail.version = PROTOCOL_REVISION;
    event.detail.connect = () => services;
    event.stopPropagation();
  };
  document.addEventListener('webnubs:host', listener);
  return {
    release: () => release(),
    detach: () => document.removeEventListener('webnubs:host', listener),
  };
}

let host = null;
const mounted = [];
afterEach(() => {
  vi.restoreAllMocks();
  while (mounted.length > 0) mounted.pop().remove();
  host?.detach();
  host = null;
});

/** Mount a three-card deck whose stored record, still in flight, points at card three. */
async function mountWithHeldRead() {
  host = heldHost(encodeStateValue(2));
  const element = await mount(threeCardDeck(), {}, { deadlineMs: 60_000 });
  mounted.push(element);
  return element;
}

describe('F-90: a late restore never lands on live work', () => {
  it('after a navigation, the deck stays where the learner put it', async () => {
    const element = await mountWithHeldRead();
    one(element, '.next').click();
    await settle(element);
    expect(element.cardIndex).toBe(1);

    host.release();
    await settle(element);
    expect(element.cardIndex).toBe(1);
  });

  it('after a flip on the first card, the deck stays on the first card', async () => {
    const element = await mountWithHeldRead();
    one(element, '.flip').click();
    await settle(element);

    host.release();
    await settle(element);
    expect(element.cardIndex).toBe(0);
  });

  it('with no action, the late restore still lands', async () => {
    const element = await mountWithHeldRead();

    host.release();
    await settle(element);
    expect(element.cardIndex).toBe(2);
  });
});
