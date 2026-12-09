// `connectHost` is the one function a widget calls, so this is where its three outcomes
// are graded.
//
// Everything below `connectHost` — discovery, the revision check, the grant, the default
// host — is reachable only through it. That is what makes the outcomes assertable as
// three shapes rather than as a sequence of internal steps, and it is why this file
// never imports `discovery.js` or `default-host.js` directly: a test that reached past
// the entry point would keep passing after the entry point stopped calling them.
//
// The element under test is a bare `EventTarget` rather than an `HTMLElement`. There is
// no DOM in the node project, and adding a file to the browser project is a real cost
// the root config warns about — but more usefully, `EventTarget` is genuinely all
// `connectHost` needs, and using one proves that rather than claiming it. What an
// `EventTarget` cannot show is bubbling and composition across a shadow boundary; that
// is graded against a real browser by the conformance suite, where a host actually
// listens several ancestors up.
//
// IT ALSO CANNOT SHOW A MEDIA FEATURE, WHICH IS NEW AND IS WHY THIS PACKAGE NOW HAS ONE
// BROWSER FILE. The default host reads the learner's reduced-motion and contrast
// preferences from the element's own view, and an `EventTarget` has neither a document
// nor a view — so what every case below exercises, on every run, is the DEFINED
// not-preferred branch of that read. That coverage is real and it is not the whole claim:
// `test/default-host-preferences.test.js` moves the engine's own answer through
// Playwright's `emulateMedia`, and it is the only place the preferred branch means
// anything at all.

import { describe, expect, it, vi } from 'vitest';

import { connectHost } from '../src/index.js';
import { DECLARABLE, HOST_EVENT_TYPE, PROTOCOL_REVISION } from '../src/codes.js';

const SCOPE = { contentInstanceId: 'instance-1', widgetId: 'widget-1' };

/**
 * Attach a host that answers discovery with a revision and a connect function.
 *
 * @param {EventTarget} element
 * @param {{revision?: string, connect?: Function}} [answer]
 * @returns {{grants: object[]}} what the host handed out, so a test can assert the
 *   widget adopted the host's own object rather than one of its own.
 */
function attachHost(element, { revision = PROTOCOL_REVISION, connect } = {}) {
  const grants = [];

  const defaultConnect = async () => {
    const grant = {
      readState: async () => ({ ok: true, found: true, value: { answered: true } }),
      writeState: async () => ({ ok: true }),
      recordEvent: () => {},
      announce: () => {},
    };
    grants.push(grant);
    return grant;
  };

  element.addEventListener(HOST_EVENT_TYPE, (event) => {
    event.detail.version = revision;
    event.detail.connect = connect ?? defaultConnect;
    // The host halts the event here, which is its obligation and not the widget's. A
    // bare EventTarget has no ancestors, so nothing depends on it in this file — it is
    // written anyway so the fixture is a correct host rather than a convenient one.
    event.stopPropagation();
  });

  return { grants };
}

describe('a page with no host', () => {
  it('resolves the default mode with services and a close', async () => {
    const connection = await connectHost(new EventTarget(), { capabilities: ['readState'] });

    expect(connection.mode).toBe('default');
    expect(typeof connection.close).toBe('function');
    expect(typeof connection.services.readState).toBe('function');
  });

  it('reports absence from readState rather than failing', async () => {
    const connection = await connectHost(new EventTarget(), { capabilities: ['readState'] });

    // STANDALONE-007 and LIFECYCLE-019 together: a bare page is not a degraded mode, it
    // is the ordinary contract with a host that performs no effect, and a widget that
    // finds no prior state starts clean.
    await expect(connection.services.readState(SCOPE)).resolves.toEqual({
      ok: true,
      found: false,
      value: undefined,
    });
  });

  it('resolves a write successfully without performing it', async () => {
    const connection = await connectHost(new EventTarget(), { capabilities: ['writeState'] });

    await expect(connection.services.writeState(SCOPE, { a: 1 })).resolves.toEqual({ ok: true });
  });

  it('sends telemetry nowhere and returns nothing', async () => {
    const connection = await connectHost(new EventTarget(), {
      capabilities: ['recordEvent', 'announce'],
    });

    expect(connection.services.recordEvent('answered', { correct: true })).toBeUndefined();
    expect(connection.services.announce('Correct')).toBeUndefined();
  });

  it('refuses an undeclared call with a message naming the service', async () => {
    // a bare page must not be more permissive than a hosted one. The default
    // host builds the same grant a real host builds, so this is the identical refusal.
    const connection = await connectHost(new EventTarget(), {
      capabilities: ['readState'],
      name: 'acme-flashcard',
    });

    expect(() => connection.services.writeState(SCOPE, 1)).toThrow(/writeState/);
    expect(() => connection.services.writeState(SCOPE, 1)).toThrow(/acme-flashcard/);
  });

  it('keeps the preference push out of the grant, now that the push does something', async () => {
    // the reason this case exists is that the default host GREW A BEHAVIOUR.
    // `pushPreferences` used to be an empty function and is now a real delivery of the
    // content language and the two accessibility preferences — so the question "did the
    // host's new power reach the widget" became a question worth asking, where before it
    // was not.
    //
    // THE ANSWER MUST BE NO, AND IT IS STRUCTURAL RATHER THAN REMEMBERED. CHANNEL-008
    // closes the declarable set at four; `buildGrant` picks only from that closed set, so
    // a widget cannot declare the push, cannot be granted it, and cannot call it. A
    // widget that could call it could tell itself whatever preference it liked and then
    // present the result as one the host pushed — which is the one direction this
    // information must never travel.
    const connection = await connectHost(new EventTarget(), { capabilities: [...DECLARABLE] });

    expect('pushPreferences' in connection.services).toBe(false);
    expect(Object.keys(connection.services)).toEqual([...DECLARABLE]);

    // The `focus` member is host-initiated on the same terms and has always been absent.
    // Asserted alongside so that the closed set is checked as a SET rather than as one
    // name somebody thought of.
    expect('focus' in connection.services).toBe(false);
  });

  it('throws nothing anywhere on the bare path', async () => {
    // The whole of STANDALONE-007's "without throwing", asserted with no try/catch in
    // sight so that a throw is a failing test rather than a caught one.
    const connection = await connectHost(new EventTarget(), {
      capabilities: ['readState', 'writeState', 'recordEvent', 'announce'],
    });

    const results = await Promise.all([
      connection.services.readState(SCOPE),
      connection.services.writeState(SCOPE, 1),
    ]);

    expect(results.every((result) => result.ok === true)).toBe(true);
    connection.services.recordEvent('x');
    connection.services.announce('y');
    connection.close();
  });
});

describe('a page with a compatible host', () => {
  it('resolves the host mode carrying the host’s own grant', async () => {
    const element = new EventTarget();
    const { grants } = attachHost(element);

    const connection = await connectHost(element, { capabilities: ['readState'] });

    expect(connection.mode).toBe('host');
    expect(grants).toHaveLength(1);
    expect(connection.services).toBe(grants[0]);
  });

  it('routes a read to the host rather than to the default host', async () => {
    const element = new EventTarget();
    attachHost(element);

    const connection = await connectHost(element, { capabilities: ['readState'] });

    // The distinguishing observation: the default host always reports absence, so a
    // `found: true` can only have come from the real host. D-04's failure mode is
    // exactly a widget that thinks it is hosted and is not.
    await expect(connection.services.readState(SCOPE)).resolves.toEqual({
      ok: true,
      found: true,
      value: { answered: true },
    });
  });

  it('hands the host the widget’s declaration and name', async () => {
    const element = new EventTarget();
    const connect = vi.fn(async () => ({}));
    attachHost(element, { connect });

    await connectHost(element, { capabilities: ['readState'], name: 'acme-flashcard' });

    expect(connect).toHaveBeenCalledWith({
      capabilities: ['readState'],
      widgetName: 'acme-flashcard',
    });
  });

  it('adopts a host whose minor revision is ahead of the widget’s', async () => {
    const element = new EventTarget();
    attachHost(element, { revision: '0.9.0' });

    const connection = await connectHost(element, { revision: '0.3.0', capabilities: [] });

    // CHANNEL-004's asymmetry, and the boundary that gets implemented as a strict
    // comparison by someone reading quickly is covered by the equal-minor case below.
    expect(connection.mode).toBe('host');
  });

  it('adopts a host whose minor revision equals the widget’s', async () => {
    const element = new EventTarget();
    attachHost(element, { revision: '0.3.0' });

    const connection = await connectHost(element, { revision: '0.3.0', capabilities: [] });

    expect(connection.mode).toBe('host');
  });
});

describe('a page with an incompatible host', () => {
  it('refuses, naming both revisions', async () => {
    const element = new EventTarget();
    attachHost(element, { revision: '1.4.0' });

    const connection = await connectHost(element, { revision: '0.3.0', capabilities: [] });

    expect(connection.mode).toBe('incompatible');
    expect(connection.hostRevision).toBe('1.4.0');
    expect(connection.widgetRevision).toBe('0.3.0');
  });

  it('carries no services key at all', async () => {
    const element = new EventTarget();
    attachHost(element, { revision: '1.4.0' });

    const connection = await connectHost(element, { revision: '0.3.0', capabilities: [] });

    // D-04 as an assertion about the shape rather than about a value. `services`
    // being absent — rather than present and bound to the default host — is what makes
    // the substitution CHANNEL-005 forbids impossible to perform by accident: there is
    // nothing to call.
    expect('services' in connection).toBe(false);
    expect(Object.keys(connection).sort()).toEqual(['hostRevision', 'mode', 'widgetRevision']);
  });

  it('never calls the incompatible host’s connect function', async () => {
    const element = new EventTarget();
    const connect = vi.fn(async () => ({}));
    attachHost(element, { revision: '1.4.0', connect });

    await connectHost(element, { revision: '0.3.0', capabilities: [] });

    // The refusal happens before adoption, not after it. A widget that connected and
    // then refused would already have caused the host to allocate a grant and, over an
    // isolated transport, to exchange a port.
    expect(connect).not.toHaveBeenCalled();
  });

  it('refuses a host announcing an unreadable revision', async () => {
    const element = new EventTarget();
    attachHost(element, { revision: 'v2' });

    const connection = await connectHost(element, { revision: '0.3.0', capabilities: [] });

    // "I could not read what you are" is not evidence of agreement. The announced
    // string is passed through unrepaired, because a malformed revision is precisely
    // what the person who assembled the page needs to see.
    expect(connection.mode).toBe('incompatible');
    expect(connection.hostRevision).toBe('v2');
  });
});

describe('a host that answers and then fails to connect', () => {
  it('resolves unavailable rather than rejecting into the widget', async () => {
    const element = new EventTarget();
    attachHost(element, {
      connect: async () => {
        throw new Error('the host blew up while allocating a grant');
      },
    });

    const connection = await connectHost(element, { capabilities: ['readState'] });

    expect(connection.mode).toBe('unavailable');
    expect(connection.hostRevision).toBe(PROTOCOL_REVISION);
  });

  it('does not substitute the default host', async () => {
    const element = new EventTarget();
    attachHost(element, {
      connect: async () => {
        throw new Error('the host blew up while allocating a grant');
      },
    });

    const connection = await connectHost(element, { capabilities: ['readState'] });

    // The same prohibition as the incompatible case and for the same reason: a working
    // host is present on this page, so routing a learner's answers into a no-op would
    // be the failure nobody notices until a report comes back empty.
    expect('services' in connection).toBe(false);
  });

  it('carries nothing a learner should not be shown', async () => {
    const element = new EventTarget();
    attachHost(element, {
      connect: async () => {
        throw new Error('/Users/someone/secret/path.js exploded');
      },
    });

    const connection = await connectHost(element, { capabilities: [] });

    // LIFECYCLE-026. The host's own error message is deliberately not
    // carried through: whatever a widget puts on this object is a candidate for being
    // rendered, and a stack or an internal path rendered to a learner is a disclosure
    // nobody authorised.
    expect(JSON.stringify(connection)).not.toMatch(/secret|exploded|\.js/);
  });
});

describe('discovery runs once per element and the outcome is final', () => {
  it('dispatches exactly one discovery event across two calls', async () => {
    const element = new EventTarget();
    const seen = vi.fn();
    element.addEventListener(HOST_EVENT_TYPE, seen);

    await connectHost(element, { capabilities: [] });
    await connectHost(element, { capabilities: [] });

    // CHANNEL-006. The alternative is a widget that changes hosts partway through its
    // life and owes an answer for state it already read from the host it is leaving.
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it('returns the identical connection object to the second caller', async () => {
    const element = new EventTarget();

    const first = await connectHost(element, { capabilities: ['readState'] });
    const second = await connectHost(element, { capabilities: ['writeState'] });

    // Identity rather than equality, and the second call deliberately declares
    // something different: the outcome is final for the life of the element, so a
    // second declaration is ignored rather than honoured. A widget cannot widen its own
    // grant by reconnecting.
    expect(second).toBe(first);
  });

  it('calls a host’s connect function exactly once', async () => {
    const element = new EventTarget();
    const connect = vi.fn(async () => ({}));
    attachHost(element, { connect });

    await connectHost(element, { capabilities: [] });
    await connectHost(element, { capabilities: [] });

    // Over an isolated transport a second connect is a second port exchange, which is
    // two ports for one widget — and message ordering across two ports is explicitly
    // undefined, so a write followed by a read becomes a race with no fix.
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it('memoises the in-flight promise, not only the settled answer', async () => {
    const element = new EventTarget();
    const seen = vi.fn();
    element.addEventListener(HOST_EVENT_TYPE, seen);

    // Both calls issued before either has settled. Memoising on resolution rather than
    // on the call would dispatch twice here and would only ever do so under a host
    // slow enough to overlap the two — which is the failure that reproduces on one
    // machine in forty.
    const [first, second] = await Promise.all([
      connectHost(element, { capabilities: [] }),
      connectHost(element, { capabilities: [] }),
    ]);

    expect(seen).toHaveBeenCalledTimes(1);
    expect(second).toBe(first);
  });
});

describe('close is the teardown a disconnecting widget owes', () => {
  it('aborts the connection lifetime signal', async () => {
    const connection = await connectHost(new EventTarget(), { capabilities: ['readState'] });

    expect(connection.signal.aborted).toBe(false);
    connection.close();
    expect(connection.signal.aborted).toBe(true);
  });

  it('is idempotent', async () => {
    const connection = await connectHost(new EventTarget(), { capabilities: [] });

    connection.close();
    expect(() => connection.close()).not.toThrow();
    expect(connection.signal.aborted).toBe(true);
  });

  it('settles a call already waiting on the lifetime signal', async () => {
    // LIFECYCLE-014 The signal is the hook CHANNEL-013 invites a widget to
    // pass to every request/response call, and closing it is what makes a call issued
    // before disconnection stop being the widget's problem after it. The host here
    // never answers, which is the shape the whole guarantee exists for.
    const element = new EventTarget();
    attachHost(element, {
      connect: async () => ({
        readState: (_scope, options) =>
          new Promise((settle) => {
            options.signal.addEventListener('abort', () => settle({ ok: false, code: 'aborted' }));
          }),
      }),
    });

    const connection = await connectHost(element, { capabilities: ['readState'] });
    const pending = connection.services.readState(SCOPE, { signal: connection.signal });

    connection.close();

    await expect(pending).resolves.toEqual({ ok: false, code: 'aborted' });
  });
});
