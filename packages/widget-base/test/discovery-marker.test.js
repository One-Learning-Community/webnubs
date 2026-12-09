// Three absences, three behaviours — and the bare page proved unchanged rather than
// asserted unchanged.
//
// D-15 splits one existing branch in two. That is a cheap change to make and an expensive
// one to get wrong, because the branch it splits is `STANDALONE-005`'s bare page: the
// deployment with no viewer, no host, and nobody watching. A regression there is silent
// by construction. So the first block below does not restate what a bare page does — it
// asserts that this element and an element with no marker at all reach the SAME outcome,
// which is a claim that survives the outcome's shape changing later.
//
// The other three outcomes are asserted unaffected rather than assumed unaffected. A
// marker on the page must not change what a host that answers gets, what a host that
// announced an unusable revision gets, or what a host that announced and then threw gets;
// each of those is a branch the marker check sits above, and "above" is exactly where an
// accidental early return goes.
//
// `acquireHost` is imported directly here, which `connect-host.test.js` deliberately does
// not do. The reason the exception is right: what is under test is which of four outcomes
// discovery returns, and `connectHost` collapses two of them onto one path by design. A
// test that could only see the collapsed result could not tell a marker that was read
// from a marker that was ignored. The connection-level consequence is graded through the
// entry point in the last block, so both halves are covered at the layer that owns them.

import { afterEach, describe, expect, it } from 'vitest';

import { acquireHost } from '../src/discovery.js';
import { connectHost } from '../src/index.js';
import { HOST_EVENT_TYPE, HOST_EXPECTED_ATTRIBUTE, PROTOCOL_REVISION } from '../src/codes.js';

/**
 * An `EventTarget` that also has an owning page, which is all discovery reads.
 *
 * A class rather than an object literal because `ownerDocument` has to be a real property
 * on a real `EventTarget` — the production code reaches for it on the same object it
 * dispatches from, and a wrapper that kept the two apart would be testing a shape the
 * substrate never sees.
 */
class ElementLike extends EventTarget {
  /** @param {boolean|undefined} marker Whether this element's page carries the marker. */
  constructor(marker) {
    super();

    this.ownerDocument =
      marker === undefined ? undefined : { documentElement: rootElement(marker) };
  }
}

/**
 * A page root that answers `hasAttribute` and records what it was asked.
 *
 * The record is what makes the "read from the element's own page" case a real assertion
 * rather than a coincidence: a test can show the right root was consulted, not merely
 * that the answer happened to be right.
 *
 * @param {boolean} marker
 * @returns {{hasAttribute: (name: string) => boolean, asked: string[]}}
 */
function rootElement(marker) {
  /** @type {string[]} */
  const asked = [];

  return {
    asked,
    hasAttribute(name) {
      asked.push(name);
      return marker && name === HOST_EXPECTED_ATTRIBUTE;
    },
  };
}

/**
 * Attach a host that answers discovery, in one of the three ways a host can.
 *
 * @param {EventTarget} element
 * @param {{revision?: string, connect?: Function}} [answer]
 * @returns {void}
 */
function attachHost(element, { revision = PROTOCOL_REVISION, connect } = {}) {
  element.addEventListener(HOST_EVENT_TYPE, (event) => {
    event.detail.version = revision;
    event.detail.connect = connect ?? (async () => ({ readState: async () => ({ ok: true }) }));
    event.stopPropagation();
  });
}

describe('a genuinely bare page is exactly as silent as it was', () => {
  it('reaches the same outcome as an element with no page at all', () => {
    // The assertion that matters, and it is deliberately not `toEqual({kind: 'default'})`.
    // Writing the expected shape here would freeze today's answer into a second place; a
    // later change to what a bare page returns would then have to be made twice, and the
    // one nobody remembered would look like a caught regression. Comparing the two paths
    // asserts the property D-15 actually promises — the marker's absence changes nothing
    // — and keeps saying it whatever the outcome becomes.
    expect(acquireHost(new ElementLike(false))).toEqual(acquireHost(new ElementLike(undefined)));
  });

  it('is still the default outcome and carries nothing else', () => {
    // The companion to the case above rather than a duplicate of it: that one pins the
    // two paths together, this one pins them to the specification. STANDALONE-005 makes
    // a widget whose discovery goes unanswered use the no-op host, and `kind: 'default'`
    // is what the caller substitutes it on. If both were to drift to the new outcome
    // together, the comparison above would still pass and this would not.
    expect(acquireHost(new ElementLike(false))).toEqual({ kind: 'default' });
  });

  it('asks the page exactly once and asks it only about the marker', () => {
    const element = new ElementLike(false);
    acquireHost(element);

    // Anti-vacuity, and the reason it is not optional here: every assertion above is
    // about an absence. A `hasAttribute` that was never called would produce the same
    // `default` outcome and the same passing comparison, forever, while the marker went
    // entirely unread. This is the case that proves the check ran at all.
    expect(element.ownerDocument.documentElement.asked).toEqual([HOST_EXPECTED_ATTRIBUTE]);
  });
});

describe('a page that expected a host and did not get one', () => {
  it('reaches the fourth outcome rather than the bare-page one', () => {
    expect(acquireHost(new ElementLike(true))).toEqual({ kind: 'expected' });
  });

  it('is distinguishable from the bare page, which is the whole point', () => {
    expect(acquireHost(new ElementLike(true))).not.toEqual(acquireHost(new ElementLike(false)));
  });

  it('carries no revision it was never told', () => {
    // Nothing announced a revision — that is the condition itself — so there is nothing
    // honest to put in these fields. A `null` or an `'unknown'` here would be a value a
    // notice could render, and rendering a fact nobody stated is how a diagnostic starts
    // misleading the person reading it.
    const outcome = acquireHost(new ElementLike(true));

    expect(outcome).not.toHaveProperty('hostRevision');
    expect(outcome).not.toHaveProperty('widgetRevision');
  });
});

describe('the marker sits above the answered branches and disturbs none of them', () => {
  it('leaves a host that answers compatibly at the connect outcome', () => {
    const element = new ElementLike(true);
    attachHost(element);

    expect(acquireHost(element)).toMatchObject({ kind: 'connect' });
  });

  it('leaves a host announcing an unusable revision at the incompatible outcome', () => {
    const element = new ElementLike(true);
    attachHost(element, { revision: '99.0.0' });

    expect(acquireHost(element)).toMatchObject({
      kind: 'incompatible',
      hostRevision: '99.0.0',
    });
  });

  it('leaves a host that announced and then threw where it was', async () => {
    // The announced-then-threw outcome is decided one layer up, inside `connectHost`,
    // because the throw happens when the connect function is called rather than when it
    // is offered. Graded through the entry point for that reason: discovery's job here is
    // to hand back `connect`, and asserting the resulting mode is what proves the marker
    // did not intercept the call on the way.
    const element = new ElementLike(true);
    attachHost(element, {
      connect: async () => {
        throw new Error('the host fell over after announcing');
      },
    });

    await expect(connectHost(element)).resolves.toMatchObject({ mode: 'unavailable' });
  });
});

describe('the marker is read from the element own page and never from a global', () => {
  // A real ambient global, installed for the length of this block. The claim under test
  // is a negative one — the substrate does not consult the ambient page — and a negative
  // claim needs something present to not consult. Without this, "reads the element's own"
  // and "reads whatever it can find" are the same passing test, because in this project
  // there is nothing else to find.
  afterEach(() => {
    delete globalThis.document;
  });

  it('sees a marker on the element own page while the ambient one carries none', () => {
    globalThis.document = { documentElement: rootElement(false) };

    expect(acquireHost(new ElementLike(true))).toEqual({ kind: 'expected' });
  });

  it('ignores a marker on the ambient page when the element own page carries none', () => {
    // The direction that actually catches the mistake. A substrate that reached for the
    // ambient page would report `expected` here, on a page that never said any such
    // thing — which is a diagnostic fired at a widget in a frame whose own page is bare,
    // and is precisely the isolation-tier failure `ownerDocument` avoids.
    globalThis.document = { documentElement: rootElement(true) };

    expect(acquireHost(new ElementLike(false))).toEqual({ kind: 'default' });
  });

  it('had an ambient page to ignore', () => {
    // Anti-vacuity for the two cases above. If the assignment above ever stopped taking
    // effect, both would pass by describing a world with no ambient page in it.
    globalThis.document = { documentElement: rootElement(true) };

    expect(globalThis.document.documentElement.hasAttribute(HOST_EXPECTED_ATTRIBUTE)).toBe(true);
  });
});

describe('the connection the caller gets on a page that expected a host', () => {
  it('is named as such rather than passing for a bare page', async () => {
    await expect(connectHost(new ElementLike(true))).resolves.toMatchObject({
      mode: 'host-absent',
    });
  });

  it('is fully usable, because the widget is not the thing that is broken', async () => {
    const connection = await connectHost(new ElementLike(true), {
      capabilities: ['readState', 'writeState'],
    });

    // The no-op host in full. Withholding services here would take a working activity
    // away from a learner on top of not recording it — two failures where the page
    // produced one.
    expect(typeof connection.services.readState).toBe('function');
    expect(typeof connection.close).toBe('function');
    await expect(connection.services.writeState({}, {})).resolves.toEqual({ ok: true });
  });

  it('is otherwise identical to the bare-page connection', async () => {
    const absent = await connectHost(new ElementLike(true), { capabilities: ['readState'] });
    const bare = await connectHost(new ElementLike(false), { capabilities: ['readState'] });

    // Same host, same grant, same shape — the mode is the entire difference. This is the
    // assertion that stops the loud outcome drifting into a degraded mode later, where a
    // service gets withheld or stubbed on the grounds that nothing is listening anyway.
    expect(Object.keys(absent).sort()).toEqual(Object.keys(bare).sort());
    expect(absent.hostRevision).toEqual(bare.hostRevision);
    expect(Object.keys(absent.services).sort()).toEqual(Object.keys(bare.services).sort());
  });

  it('still reads as the bare page when the marker is absent', async () => {
    await expect(connectHost(new ElementLike(false))).resolves.toMatchObject({ mode: 'default' });
  });
});
