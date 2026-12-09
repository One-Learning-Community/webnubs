// How long the harness listener may take to go away, and what it does when it cannot.
//
// REVIEW FINDING WR-01. Every teardown in this package is bounded and each carries a
// paragraph saying why — `closeQuietly`'s is the canonical statement: "a recovery path
// that can fail in the same way as the failure it recovers from is not a recovery path.
// A guarantee that a run always produces a verdict is not a guarantee if teardown can
// hang before the file is written." `runEngine` closes its context and its browser
// through it. The preflight closes its context through it. The HTTP listener did not:
// `bin/cli.js`'s `finally` was a bare `await server.close()`.
//
// WHAT WAS MEASURED, on this tree, on Node 24.19.0, against a real listener started by
// `startServer` with one socket that sent
//
//     GET /harness.html HTTP/1.1\r\nHost: 127.0.0.1\r\n
//
// and then never sent the terminating blank line:
//
//     as shipped     close() still pending at 330,000 ms — every checkpoint from
//                    1,000 ms onwards reported PENDING, including 75,000 ms, which is
//                    past Node's 60,000 ms headersTimeout, and 330,000 ms, which is
//                    past its 300,000 ms requestTimeout
//     with the fix   close() resolved in single-digit milliseconds
//
// THE REVIEW EXPECTED `headersTimeout` TO REAP IT AND IT DOES NOT, which is the part
// worth recording because it is the difference between a long wait and an unbounded
// one. `http.Server.close()` clears the connections-checking interval that enforces
// `headersTimeout` and `requestTimeout`. Calling `close` therefore switches off the
// only mechanism that would have reaped the connection that `close` is waiting for.
// Nothing arrives later to break the tie.
//
// WHY THIS IS A NODE SPEC AND NOT A PLAYWRIGHT ONE. The subject is a listener and a
// raw socket. No browser is involved, and the case needs a socket held deliberately
// half-open — something no page can be made to do on purpose.
//
// WHY IT DOES NOT DRIVE `bin/cli.js`. The defect has two consequences and only one of
// them is reachable from outside. The parked run is fixed at the source and is what
// the first case below measures. The second — a rejecting `close` converting a graded
// run into the backstop's exit 4 — cannot be induced through the binary without
// injecting a fault into the server, so it is pinned here at the seam instead: the
// value `startServer` hands back is fed to the same `closeQuietly` the binary now
// uses, in the state that makes the raw `close` reject.

import { connect } from 'node:net';
import { describe, expect, it } from 'vitest';

// `startServer` through the published specifier, because that is the entry point a
// caller outside this package reaches. `closeQuietly` by relative path, as
// `evaluation-deadline.test.js` takes it: it is internal machinery rather than a
// published surface, and the exports map deliberately does not name it.
import { startServer } from '@webnubs/conformance/server';
import { closeQuietly } from '../src/assertions/support.js';

/**
 * How long a close is allowed to take here.
 *
 * Two orders of magnitude above the measured post-fix figure and two orders of
 * magnitude below the pre-fix one, so neither a slow machine nor a fast defect can
 * decide the outcome. The pre-fix value was not "slower than this"; it was never.
 */
const CLOSE_BOUND_MS = 2_000;

/**
 * Open a socket to a listener and send a request that is never finished.
 *
 * A well-formed request line and one header, with no terminating blank line. The
 * server has begun parsing and is waiting for the rest, which is the state
 * `http.Server.close` treats as "a request is in flight" and declines to interrupt.
 *
 * @param {number} port
 * @returns {Promise<import('node:net').Socket>}
 */
function connectAndStall(port) {
  return new Promise((resolve, reject) => {
    const socket = connect({ host: '127.0.0.1', port });
    socket.once('error', reject);
    socket.once('connect', () => {
      socket.write(`GET /harness.html HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\n`);
      // A short settle, so the bytes are demonstrably at the server before the close
      // is issued. Without it the test could pass by racing past the state it means to
      // create, which is the vacuous version of this control.
      setTimeout(() => resolve(socket), 250);
    });
  });
}

describe('the harness listener closes within a bound even with a request in flight', () => {
  it('resolves promptly while a socket holds an unfinished request', async () => {
    const started = await startServer({ port: 0, widget: null });
    const socket = await connectAndStall(started.port);

    // ANTI-VACUITY, AND IT COMES FIRST. If the socket never reached the server, or the
    // server closed it before the close was issued, then there is no in-flight request
    // and the bound below is met by a listener that had nothing to wait for — this
    // control would then pass against the unfixed source. The socket must still be
    // open and unanswered at the moment `close` is called.
    expect(socket.destroyed, 'the stalled socket was closed before the close was issued').toBe(
      false,
    );
    expect(socket.bytesRead, 'the server answered a request that was never finished').toBe(0);

    const started_at = Date.now();
    const outcome = await Promise.race([
      started.close().then(
        () => 'closed',
        (error) => `rejected: ${error?.code ?? error}`,
      ),
      new Promise((resolve) => {
        const timer = setTimeout(() => resolve('still pending'), CLOSE_BOUND_MS);
        timer.unref?.();
      }),
    ]);
    const elapsed = Date.now() - started_at;

    socket.destroy();

    expect(outcome, `close() did not settle within ${CLOSE_BOUND_MS}ms`).toBe('closed');
    expect(elapsed).toBeLessThan(CLOSE_BOUND_MS);
  });

  it('is closed quietly rather than awaited, so a rejecting close cannot end a graded run', async () => {
    const started = await startServer({ port: 0, widget: null });
    expect(await closeQuietly(started, 'harness server')).toBeNull();

    // THE STATE THAT MAKES THE RAW CLOSE REJECT. A second close on a listener that is
    // already down calls back with ERR_SERVER_NOT_RUNNING, and the returned promise
    // rejects. `bin/cli.js` awaited that promise in the `finally` every path passes
    // through — including the path where the results have been written, the summary
    // printed and the exit code set — so the rejection escaped `main()`, reached the
    // top-level backstop, rewrote the results file and reported exit 4.
    await expect(started.close()).rejects.toThrow();

    // Through `closeQuietly` the same rejection becomes a note nobody has to catch.
    // A string rather than null, because something did go wrong and a teardown that
    // reported success here would be lying in the other direction.
    const note = await closeQuietly(started, 'harness server');
    expect(typeof note, 'closeQuietly swallowed the fault without reporting it').toBe('string');
    expect(note).toContain('harness server');
  });
});
