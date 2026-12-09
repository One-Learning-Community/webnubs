// The isolated transport does not deliver LIFECYCLE-023 preferences, and this file is
// what stops a green `--isolated` run reading as coverage of the two requirements that
// depend on them.
//
// THE GAP IS STRUCTURAL RATHER THAN INTERMITTENT. `createPortHost().push(name, value)`
// and `installFrameAgent().onPush(handler)` are the two halves of the seam. Neither is
// called by anything — the first case below asserts that against the source rather than
// asserting it in prose — so a widget graded under `--isolated` mounts with
// `contentLanguage`, `reducedMotion` and `contrast` all `undefined` and answers from its
// own defaults. That is the failure the same-realm host closed in this phase, still open
// on the other transport, and it is tracked as deferred item D5.1-1.
//
// WHY A WARNING IS THE RIGHT SIZE OF FIX HERE AND CLOSING THE SEAM IS NOT. Delivering the
// three properties across a message port BEFORE the widget first renders is an ordering
// problem rather than a wiring one: the pushes are asynchronous and the frame's mount is
// not gated on them, so a correct implementation has to make the mount wait for the three
// named pushes. That is a change to the isolated boot protocol and it needs a plan of its
// own. What costs nothing today is making the absence loud, which is what this file
// grades.
//
// A SOURCE-TEXT CASE SITS BESIDE A BEHAVIOURAL ONE, DELIBERATELY. The behavioural case
// proves the announcement happens; the source case proves the CONDITION it announces is
// still true. Without the second, this file would go on announcing a gap that somebody
// had closed — and the day the seam gains a caller, the source case goes red and whoever
// closed it is told to delete the warning.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

import { ISOLATED_PREFERENCE_GAP, createPortHost } from '../src/host/port-host.js';

/**
 * A host with the one member `createPortHost` requires. Nothing here exercises it: the
 * announcement happens before the port is wired.
 */
const STUB_HOST = { invoke: () => ({ ok: true }) };

/** @param {string} relative */
function sourceOf(relative) {
  return readFileSync(fileURLToPath(new URL(`../src/host/${relative}`, import.meta.url)), 'utf8');
}

describe('an isolated session says what it does not deliver', () => {
  it('announces the LIFECYCLE-023 gap when the session is created', () => {
    const warn = vi.fn();
    const { port1, port2 } = new MessageChannel();
    const session = createPortHost({ host: STUB_HOST, port: port1, warn });

    try {
      expect(warn).toHaveBeenCalledTimes(1);

      const [message] = warn.mock.calls[0];
      expect(message).toBe(ISOLATED_PREFERENCE_GAP);

      // NAMED REQUIREMENTS RATHER THAN A VAGUE CAUTION. A reader of a results file has to
      // be able to connect the warning to the rows it invalidates.
      expect(message).toContain('A11Y-010');
      expect(message).toContain('A11Y-011');
      expect(message).toContain('LIFECYCLE-023');
      expect(message).toContain('--isolated');
    } finally {
      session.close();
      port1.close();
      port2.close();
    }
  });

  it('says it once per session, so two graded sessions are two announcements', () => {
    // ANTI-VACUITY FOR THE COUNT ABOVE: `toHaveBeenCalledTimes(1)` alone is also satisfied
    // by a module-level latch that fires for the first session and never again, which
    // would make the announcement depend on which session happened to run first.
    const warn = vi.fn();
    const first = new MessageChannel();
    const second = new MessageChannel();

    const a = createPortHost({ host: STUB_HOST, port: first.port1, warn });
    const b = createPortHost({ host: STUB_HOST, port: second.port1, warn });

    try {
      expect(warn).toHaveBeenCalledTimes(2);
    } finally {
      a.close();
      b.close();
      for (const channel of [first, second]) {
        channel.port1.close();
        channel.port2.close();
      }
    }
  });

  it('the seam it warns about still has no caller', () => {
    // THE CONDITION, ASSERTED AGAINST THE SOURCE. `push` is declared in `port-host.js` and
    // `onPush` in `frame-agent.js`, each exactly once, and neither is invoked anywhere in
    // `src/host/`. A call would appear as `.push(` or `.onPush(` — a member call, which is
    // what distinguishes it from the declarations.
    const portHost = sourceOf('port-host.js');
    const frameAgent = sourceOf('frame-agent.js');

    // Anti-vacuity: the two files really were read, and really do declare the seam.
    expect(portHost).toContain('push(name, value) {');
    expect(frameAgent).toContain('onPush(handler) {');

    for (const source of [portHost, frameAgent]) {
      expect(source).not.toMatch(/\.push\(\s*'contentLanguage'/);
      expect(source).not.toMatch(/\.onPush\(/);
    }
  });
});
