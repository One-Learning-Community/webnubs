// What the suite's own host does with a discovery event it cannot answer.
//
// `webnubs:host` is a PUBLIC, composed, bubbling event type (STANDALONE-003), so
// anything under the root this host attached to can dispatch one — including the
// harness page's own subtree, and including a graded widget behaving badly. The
// listener used to write straight through `event.detail`, so an event carrying `null`,
// carrying no detail at all, or carrying a primitive threw a `TypeError` out of the
// suite's own host. The viewer guards exactly this at `packages/viewer/src/index.js:531`
// and the studio's preview host — whose header says its discovery shape was COPIED FROM
// THIS FILE — did not, which is how the review found both at once.
//
// THE ASSERTION IS THE RECORD, NOT A THROW, AND THAT IS FORCED RATHER THAN CHOSEN.
// `dispatchEvent` does NOT rethrow a listener's exception at its caller; the platform
// reports it on the global instead. So `expect(() => dispatchEvent(…)).not.toThrow()` is
// GREEN AGAINST THE UNGUARDED HOST and is worth nothing. `records.discoveries` is where
// the two versions differ observably: the guarded host records `answered: false` and
// stops, the unguarded one records `answered: true` and then dies.
//
// AN `EventTarget` RATHER THAN AN ELEMENT. `attach` takes an `EventTarget` by contract —
// the host is outside every widget's shadow root by construction — and nothing in this
// file needs a document. The root vitest node project is where this belongs.

import { describe, expect, it } from 'vitest';

import {
  DISCOVERY_EVENT_TYPE,
  HOST_REVISION,
  createMinimalHost,
} from '../src/host/minimal-host.js';

/** Every detail shape that is not an object the host can write two fields onto. */
const UNUSABLE = [null, undefined, 'a string', 7, false];

describe('the minimal host answers only a discovery event it can answer', () => {
  it('records an unusable detail as unanswered and writes nothing to it', () => {
    const host = createMinimalHost();
    const root = new EventTarget();
    const detach = host.attach(root);

    try {
      for (const detail of UNUSABLE) {
        root.dispatchEvent(new CustomEvent(DISCOVERY_EVENT_TYPE, { detail }));
      }

      // Every one was SEEN — which is what makes the next line a statement about the
      // host's answer rather than about a listener that was never reached.
      expect(host.records.discoveries).toHaveLength(UNUSABLE.length);
      expect(host.records.discoveries.map((entry) => entry.answered)).toEqual(
        UNUSABLE.map(() => false),
      );
    } finally {
      detach();
    }
  });

  it('leaves an unusable event for a host further out rather than halting it', () => {
    // AN EVENT THIS HOST CANNOT ANSWER MUST NOT BE STOPPED. Halting it would be the
    // nearest-host-wins rule of STANDALONE-003 failing in the other direction: a widget
    // whose dispatch this host could not read would be denied the host that could.
    //
    // READ OFF `cancelBubble` RATHER THAN OFF A SECOND LISTENER. A second listener on the
    // same target is NOT a propagation test — `stopPropagation()` leaves the current
    // target's remaining listeners alone; only `stopImmediatePropagation()` does not — so
    // a listener-based version is green whether or not the host halts anything.
    // `cancelBubble` is `stopPropagation()`'s own reflection and is readable after the
    // dispatch returns, which makes it the one direct observation available on a bare
    // `EventTarget`.
    const host = createMinimalHost();
    const root = new EventTarget();
    const detach = host.attach(root);

    try {
      for (const detail of UNUSABLE) {
        const event = new CustomEvent(DISCOVERY_EVENT_TYPE, { detail });
        root.dispatchEvent(event);
        expect(event.cancelBubble).toBe(false);
      }
    } finally {
      detach();
    }
  });

  it('still answers a usable detail, and still halts it', () => {
    // THE ANTI-VACUITY HALF. Without it, a host that had stopped answering ANYTHING would
    // satisfy both cases above, and `cancelBubble: false` would be a fact about a host
    // that never calls `stopPropagation()` at all rather than about the guard.
    const host = createMinimalHost();
    const root = new EventTarget();
    const detach = host.attach(root);

    try {
      const event = new CustomEvent(DISCOVERY_EVENT_TYPE, { detail: {} });
      root.dispatchEvent(event);

      expect(event.detail.version).toBe(HOST_REVISION);
      expect(typeof event.detail.connect).toBe('function');
      expect(event.cancelBubble).toBe(true);
      expect(host.records.discoveries).toEqual([{ target: root, answered: true }]);
    } finally {
      detach();
    }
  });
});
