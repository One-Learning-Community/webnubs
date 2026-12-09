// The hardened writer both binaries deliver their last words through.
//
// -- WHY THIS IS A MODULE AND NOT A CONVENTION --
//
// `process.exit()` discards the userland write queue. Measured in review finding WR-02:
// a 2,577-character message written with `process.stdout.write` immediately before
// `process.exit()` delivered ZERO characters — not a truncation, nothing. A conformance
// tool whose refusal message is silently dropped tells a third party that the run failed
// and nothing about why, which is the one failure mode this whole package exists to avoid.
//
// `bin/cli.js` carried this as a private function and a docstring. That held for as long as
// there was one binary; `bin/host-cli.js` is the second, and a convention carried by a
// docstring in a file the next author may not open is the exact shape of hole WR-02 was.
// `tests/protocol.spec.js` asserts the property structurally over everything in `bin/` —
// every write on a path reaching `process.exit()` goes through this function.
//
// THE RETRY LOOP IS NOT DECORATION. A descriptor can report a partial write, can raise
// EINTR, and can raise EAGAIN when the reader is slow; each needs a different response and
// none of them is "give up". The bounds exist so that a reader which never drains cannot
// hang a command-line tool forever.

import { Buffer } from 'node:buffer';
import { writeSync } from 'node:fs';

/** Standard output and standard error, by descriptor rather than by stream object. */
export const STDOUT_FD = 1;
export const STDERR_FD = 2;

/**
 * How long `writeAll` may spend delivering one message, in milliseconds.
 *
 * THE LOAD-BEARING BOUND, AND IT IS WALL-CLOCK RATHER THAN A RETRY COUNT because
 * wall-clock is the thing that has to be bounded: the harm is a process that never
 * ends, not a loop that iterates often. Two seconds is far longer than any delivery
 * this package has ever needed — 4 MiB to a draining reader took 2 ms, measured — and
 * far shorter than a person or a continuous-integration job waits before deciding the
 * suite is broken.
 */
const MAX_WRITE_MS = 2_000;

/**
 * How many `writeSync` calls one message may take.
 *
 * A second, independent bound, for the arm that costs no measurable time: `EINTR` is
 * retried immediately and without a back-off, so a signal storm is the one way to
 * iterate without advancing the clock. It cannot realistically outrun `MAX_WRITE_MS`,
 * and it is one line to make that not need arguing.
 */
const MAX_WRITE_ATTEMPTS = 10_000;

/** How long to wait after `EAGAIN` before offering the descriptor another byte. */
const EAGAIN_BACKOFF_MS = 1;

/**
 * The word `sleepSync` blocks on. Never written, so the wait always runs to its timeout.
 */
const BACKOFF_SLOT = new Int32Array(new SharedArrayBuffer(4));

/**
 * Wait, without a promise and without burning the processor.
 *
 * `Atomics.wait` is the only synchronous sleep the platform has, and a synchronous
 * sleep is what this needs: the caller is between a `writeSync` that refused and the
 * `process.exit` that must still happen, and there is no event loop turn available to
 * defer into.
 *
 * @param {number} ms
 */
function sleepSync(ms) {
  Atomics.wait(BACKOFF_SLOT, 0, 0, ms);
}

/**
 * Write a whole string to a descriptor, synchronously, and give up rather than hang.
 *
 * ONE HARDENED WRITER FOR EVERY EXIT IN THIS FILE (review findings WR-02 and WR-03).
 * It was previously the body of `abort`, which meant the usage and help exits fifteen
 * lines below did not have it — they used `console.log` and `process.exit`, so the two
 * exits in one file disagreed about whether any of this mattered, and the one that did
 * not was the one a third party meets on their first invocation. A property that lives
 * in a helper is a property the next exit gets for free; a property that lives in one
 * function's body is a property the next exit has to remember.
 *
 * WHY A LOOP AT ALL. `writeSync` is not obliged to take the whole buffer. On a
 * descriptor the platform has put in non-blocking mode it takes what fits and returns,
 * or refuses outright with `EAGAIN`, and a single call would then deliver a truncated
 * diagnostic as silently as the asynchronous writer this replaced. Writing from the
 * returned offset until the buffer is exhausted delivers all of it.
 *
 * WHY THE LOOP IS BOUNDED, MEASURED ON THIS MACHINE ON NODE 24.19.0 RATHER THAN
 * REASONED ABOUT. Against a non-blocking descriptor whose reader had stopped — a FIFO
 * opened `O_NONBLOCK` with a reader that never reads — the unbounded form took
 * 878,141 `EAGAIN` retries in 3,000 ms, delivered 8,192 bytes, and was still going:
 * roughly 293,000 spins a second, a whole core, no yield, no cap, and no exit code
 * ever delivered. Driving the real binary the same way, with its standard error on a
 * pre-filled non-blocking FIFO, `node bin/cli.js /definitely/not/a/file.js` never
 * exited at all and had to be killed. The abort path is the one path in this package
 * whose entire job is to finish.
 *
 * SO THE THREE MISSING PROPERTIES ARE HERE, AND THE THIRD IS WHY THE OTHER TWO WORK.
 * A cap, so a reader that stopped draining cannot keep this process alive. A back-off,
 * so waiting costs a sleeping thread rather than a spinning one. And `EAGAIN` and
 * `EINTR` told apart: `EINTR` is a signal interruption and retrying at once is exactly
 * right, whereas `EAGAIN` means the pipe is full, and retrying at once is the one
 * response guaranteed to fail again — which is what those 878,141 retries were.
 *
 * THE RESIDUAL, STATED BECAUSE IT IS NOT FIXABLE HERE AND A LATER READER IS ENTITLED
 * TO KNOW IT WAS FOUND RATHER THAN MISSED. Whether any of this is reachable depends on
 * a descriptor flag this process does not choose. Measured here: a piped standard error
 * on macOS is BLOCKING, and a 4 MiB message went out in one `writeSync` call with no
 * partial write and no `EAGAIN` at all — but against a reader that had stopped, that
 * one call parked inside the kernel and the loop's own conditions never ran again. No
 * cap in userland can bound a blocking write; interrupting one needs a signal, and
 * there is no JavaScript on a stalled synchronous call to receive it. What the bounds
 * below cover is the non-blocking case, which is the one that spins. The blocking case
 * waits, quietly, for as long as the reader takes.
 *
 * NEITHER CASE IS REACHABLE AT THE SIZES THIS PACKAGE PRINTS. The largest message here
 * is 2,729 bytes against a pipe buffer of 8 KiB or more, so a first `writeSync` takes
 * all of it. This removes a class rather than a reproduction, and says so rather than
 * implying a bug was caught in the act.
 *
 * @param {number} fd
 * @param {string} text
 * @returns {number} How many bytes were delivered. Less than the message's length means
 *   the descriptor stopped accepting it; there is nowhere left to report that, and the
 *   caller's exit code still carries the verdict.
 */
export function writeAll(fd, text) {
  const bytes = Buffer.from(text, 'utf8');
  const deadline = Date.now() + MAX_WRITE_MS;
  let written = 0;
  let attempts = 0;

  while (written < bytes.length) {
    if (attempts >= MAX_WRITE_ATTEMPTS || Date.now() >= deadline) break;
    attempts += 1;
    try {
      const delivered = writeSync(fd, bytes, written);
      // NO PROGRESS AND NO THROW. A `writeSync` that reports zero bytes written cannot
      // be made to report more by being asked again, so the original condition — which
      // tested only the offset — looped on it forever.
      if (!(delivered > 0)) break;
      written += delivered;
    } catch (error) {
      if (error?.code === 'EINTR') continue;
      if (error?.code === 'EAGAIN') {
        sleepSync(EAGAIN_BACKOFF_MS);
        continue;
      }
      // Standard error is gone — closed, or a full disk. There is nowhere left to say
      // so, and the caller's exit code still carries the verdict.
      break;
    }
  }

  return written;
}
