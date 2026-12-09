// Whether a refused run always ends, and always ends with its exit code.
//
// REVIEW FINDING WR-03. `abort` is the one path in this package whose entire job is to
// finish: it is reached when the command line has already decided the run cannot
// proceed, and the only two things it owes anybody are a message and a status. Its
// retry loop had no cap, no back-off, and no guard against a write that reports no
// progress, so a reader that stopped draining could keep the process alive forever —
// the §7.1 tier-1 outcome this phase has removed everywhere else.
//
// WHAT WAS MEASURED BEFORE THE FIX, on this tree, on Node 24.19.0. Two experiments,
// because the first one alone would have been misread.
//
//   1. THE LOOP, ISOLATED, against a non-blocking descriptor whose reader had stopped:
//      878,141 EAGAIN retries in 3,000 ms, 8,192 bytes delivered, still going when the
//      probe cut it off. Roughly 293,000 spins a second on one core, and no exit code
//      ever reached anybody.
//
//   2. THE REAL BINARY, driven the same way — `node bin/cli.js /definitely/not/a/file.js`
//      with its standard error on a FIFO opened O_NONBLOCK and pre-filled to capacity —
//      NEVER EXITED. It was killed at 15,000 ms. After the fix the same invocation
//      exits 2 in 2,181 ms.
//
// The second experiment is what this spec automates, because the exit code is the part
// of a refusal a continuous-integration job actually reads, and "the process ended" is
// the property, not "the loop iterated a bounded number of times".
//
// THE DESCRIPTOR IS A FIFO AND THAT IS NOT INCIDENTAL. A pipe's blocking mode is chosen
// by the platform, not by this process, and it decides which failure is reachable:
// measured here, a piped standard error on macOS is BLOCKING, a 4 MiB message goes out
// in one writeSync call with no partial write and no EAGAIN — and against a stalled
// reader that one call parks inside the kernel where no userland bound can reach it.
// A FIFO opened O_NONBLOCK is how the non-blocking case is put under a test
// deterministically rather than waited for on whichever machine happens to produce it.
// `writeAll`'s docstring records both, including the blocking case it cannot fix.
//
// THE BOUND IS ASSERTED FROM BOTH SIDES, and the lower one is the half that is easy to
// leave out. An upper bound alone is satisfied by an `abort` that gave up on its first
// EAGAIN and wrote nothing — which would trade this defect for the opposite one, since
// retrying is genuinely right at the moment a process is about to end. So the stalled
// case pins that the binary persisted, and the case beside it pins that a message
// reaches a reader that is listening. Neither alone says the writer is correct.

import { execFileSync, spawn } from 'node:child_process';
import { Buffer } from 'node:buffer';
import { closeSync, constants, mkdtempSync, openSync, readSync, rmSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const CLI = join(HERE, '..', 'bin', 'cli.js');

/**
 * An argument that reaches `abort` immediately and cheaply.
 *
 * `resolveModulePath` refuses a path that does not exist, before a browser is launched
 * and before a listener is started, so this exercises the abort path and nothing else.
 */
const MISSING_WIDGET = '/definitely/not/a/file/for/the/abort/control.js';

/** The exit code `resolveModulePath`'s refusal carries. */
const EXIT_USAGE = 2;

/** A phrase from that refusal's message, used to prove it was delivered. */
const REFUSAL_PHRASE = 'No such file';

/**
 * How long the parent waits before killing a child it has decided is not going to end.
 *
 * Far above the ~2,200 ms the fixed binary takes and far below "forever", so the
 * distinction this spec exists to draw is not a question of machine speed.
 */
const KILL_AFTER_MS = 20_000;

/**
 * The floor the stalled case must clear to have persisted rather than given up at once.
 *
 * `writeAll`'s wall-clock bound is 2,000 ms. Node's own start-up is several hundred
 * milliseconds on top of that, so a binary that honoured the bound cannot come in
 * under this; a binary that returned on its first EAGAIN would finish in a few tens of
 * milliseconds and fail here.
 */
const PERSISTED_FLOOR_MS = 1_500;

/**
 * A FIFO with a reader attached that never reads a byte, filled to capacity.
 *
 * The reader is opened `O_RDONLY | O_NONBLOCK` and left alone. It exists only so that
 * opening the write end does not fail with ENXIO — a FIFO with no reader cannot be
 * opened for writing without blocking — and it is never drained, which is the whole
 * point: every subsequent write refuses with EAGAIN.
 *
 * @param {string} path
 * @returns {{fds: number[], filled: number}}
 */
function fillFifo(path) {
  const reader = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK);
  const filler = openSync(path, constants.O_WRONLY | constants.O_NONBLOCK);
  const block = Buffer.alloc(4096, 'f');
  let filled = 0;

  for (;;) {
    try {
      filled += writeSync(filler, block);
    } catch (error) {
      if (error?.code === 'EAGAIN') break;
      throw error;
    }
  }

  return { fds: [filler, reader], filled };
}

/**
 * Run the binary to completion, or report that it would not complete.
 *
 * @param {string[]} args
 * @param {{stdout?: number|'pipe'|'ignore', stderr?: number|'pipe'|'ignore'}} [streams]
 * @returns {Promise<{code: number|null, signal: string|null, elapsed: number,
 *   stdout: string, stderr: string, killed: boolean}>}
 */
function runCli(args, { stdout = 'ignore', stderr = 'ignore' } = {}) {
  const started = Date.now();
  const child = spawn(process.execPath, [CLI, ...args], {
    stdio: ['ignore', stdout, stderr],
  });

  let outText = '';
  let errText = '';
  child.stdout?.on('data', (chunk) => (outText += chunk));
  child.stderr?.on('data', (chunk) => (errText += chunk));

  return new Promise((resolve) => {
    let killed = false;
    const timer = setTimeout(() => {
      killed = true;
      child.kill('SIGKILL');
    }, KILL_AFTER_MS);
    timer.unref?.();

    child.on('exit', (code, signal) => {
      clearTimeout(timer);
      resolve({
        code,
        signal,
        elapsed: Date.now() - started,
        stdout: outText,
        stderr: errText,
        killed,
      });
    });
  });
}

/**
 * Read everything currently in a non-blocking descriptor, without blocking on it.
 *
 * @param {number} fd
 * @param {Buffer} scratch
 * @returns {string}
 */
function drainNonBlocking(fd, scratch) {
  let text = '';
  for (;;) {
    let read;
    try {
      read = readSync(fd, scratch, 0, scratch.length, null);
    } catch {
      // EAGAIN: nothing available right now. Anything else: the descriptor is gone.
      return text;
    }
    if (read <= 0) return text;
    text += scratch.subarray(0, read).toString('utf8');
  }
}

// POSIX only. `mkfifo` has no Windows equivalent and this project's CI is
// ubuntu-latest, so the skip costs nothing that is currently checked anywhere.
describe.skipIf(process.platform === 'win32')(
  'a refused run always ends, and ends with its code',
  () => {
    it(
      'delivers its exit code even when standard error has stopped accepting the message',
      { timeout: 90_000 },
      async () => {
        const dir = mkdtempSync(join(tmpdir(), 'webnubs-abort-'));
        const fifo = join(dir, 'stderr.fifo');
        execFileSync('mkfifo', [fifo]);

        const { fds, filled } = fillFifo(fifo);
        const childStderr = openSync(fifo, constants.O_WRONLY | constants.O_NONBLOCK);

        try {
          // ANTI-VACUITY, AND IT COMES FIRST. If the FIFO were not actually full, the
          // child's message would go out on the first writeSync and this case would be
          // measuring an ordinary refusal — it would pass against the unbounded loop,
          // which is the vacuous version of this control. The fill loop above ends only
          // on EAGAIN, so reaching here at all means the descriptor is refusing; the
          // assertion states the size so a platform with a surprisingly large buffer is
          // visible rather than silent.
          expect(
            filled,
            'the FIFO accepted nothing, so it was never in the state under test',
          ).toBeGreaterThan(0);

          const run = await runCli([MISSING_WIDGET], { stderr: childStderr });

          // 1. IT ENDED. This is the half that was false before the fix: the same
          //    invocation had to be killed at 15,000 ms, and would have run forever.
          expect(
            run.killed,
            `the binary never exited; it was killed after ${KILL_AFTER_MS}ms with its ` +
              'standard error refusing every byte',
          ).toBe(false);

          // 2. WITH ITS CODE, not on a signal and not on some other code. The exit code
          //    is the entire remaining value of a refusal whose message could not be
          //    delivered, so an equality rather than "non-zero".
          expect(run.signal, `the binary ended on signal ${run.signal}`).toBeNull();
          expect(run.code, 'the refusal did not carry its usage code').toBe(EXIT_USAGE);

          // 3. AND IT TRIED. Without this, an `abort` that returned on its first EAGAIN
          //    would satisfy everything above while dropping the diagnostic — the
          //    opposite defect, and the reason the original loop retried at all.
          expect(
            run.elapsed,
            `the binary gave up after ${run.elapsed}ms, which is too fast to have honoured ` +
              "writeAll's bound; it appears not to have retried at all",
          ).toBeGreaterThanOrEqual(PERSISTED_FLOOR_MS);
        } finally {
          closeSync(childStderr);
          for (const fd of fds) closeSync(fd);
          rmSync(dir, { recursive: true, force: true });
        }
      },
    );

    it(
      'delivers the whole message when standard error is being read',
      { timeout: 60_000 },
      async () => {
        // THE OTHER SIDE OF THE BOUND. Giving up is only correct when delivery is
        // impossible; a writer that gave up always would pass the case above and be
        // useless. This one holds `writeAll` to its actual job.
        const run = await runCli([MISSING_WIDGET], { stderr: 'pipe' });

        expect(run.killed, 'the binary never exited against an ordinary reader').toBe(false);
        expect(run.code, 'the refusal did not carry its usage code').toBe(EXIT_USAGE);
        expect(run.stderr, 'the refusal message was not delivered').toContain(REFUSAL_PHRASE);
        expect(run.stderr, 'the message was delivered truncated').toContain(MISSING_WIDGET);
      },
    );
  },
);

// The usage and help exits, which are the two this file's `abort` did not cover.
//
// REVIEW FINDING WR-02, raised as the unfinished half of an earlier round's WR-07.
// `abort` was rewritten to write synchronously and whole, with a forty-line argument
// that the change "removes the class rather than a reproduction". The sibling exit
// fifteen lines below it was left as `console.log(USAGE); process.exit(...)` — and it
// is the path a third party meets on their very first invocation, `npx
// @webnubs/conformance` with no arguments or with `--help`. `USAGE` is also the
// largest message the file prints.
//
// THE REVIEW SAID NOTHING IS LOST AT TODAY'S MESSAGE SIZE AND THAT IS NOT WHAT WAS
// MEASURED. Both this round's review and the earlier `abort` docstring reason from the
// message being 2,729 bytes against a pipe buffer of 64 KiB, and conclude that no
// control over this path could be made to fail before the change. That reasoning holds
// only while the buffer has room in it. Driving the real binary on Node 24.19.0 with
// standard output on a FIFO that was momentarily full and a reader that began draining
// 300 ms later:
//
//     console.log + process.exit    exit 0, ZERO bytes of usage text delivered
//     writeAll                      exit 0, all 2,577 characters delivered, intact
//
// Not a truncated message — none of it. The asynchronous writer queues in userland and
// `process.exit` discards the queue, and the size of the message has nothing to do with
// it. A reader briefly behind is the ordinary case under continuous-integration log
// capture and behind an output tee, which is where a first-time user is most likely to
// be running this.
//
// WHY THE READER RESUMES RATHER THAN STAYING STOPPED. A reader that never drains is the
// subject of the block above, and against it the correct behaviour is to give up. Here
// the reader is merely late, so the correct behaviour is to still be trying when it
// returns — which is the property `writeAll`'s retry exists for and the one a bare
// synchronous write would also fail.
describe.skipIf(process.platform === 'win32')('the usage and help exits deliver their text', () => {
  it(
    'delivers all of --help to a reader that was briefly not draining',
    { timeout: 90_000 },
    async () => {
      // The authority for what should arrive, taken from the same binary over an
      // ordinary pipe. Comparing against a hand-copied string would let the two drift
      // and would turn a usage-text edit into a failure here.
      const expected = execFileSync(process.execPath, [CLI, '--help'], { encoding: 'utf8' });

      // ANTI-VACUITY ON THE REFERENCE ITSELF. If `--help` printed nothing at all, the
      // comparison below would be an empty string against an empty string and would
      // pass while the binary was completely broken.
      expect(expected.length, 'the reference --help output is implausibly short').toBeGreaterThan(
        2_000,
      );
      expect(expected, 'the reference --help output is not the usage text').toContain(
        'webnubs-conformance <widget-module.js>',
      );

      const dir = mkdtempSync(join(tmpdir(), 'webnubs-help-'));
      const fifo = join(dir, 'stdout.fifo');
      execFileSync('mkfifo', [fifo]);

      const { fds, filled } = fillFifo(fifo);
      const [, reader] = fds;
      const childStdout = openSync(fifo, constants.O_WRONLY | constants.O_NONBLOCK);
      const scratch = Buffer.alloc(65_536);
      let ticker = null;

      try {
        // ANTI-VACUITY, AS IN THE BLOCK ABOVE. A FIFO with room in it would take the
        // usage text on the child's first write, and this case would then pass against
        // `console.log` — measuring nothing.
        expect(filled, 'the FIFO accepted nothing, so it was never full').toBeGreaterThan(0);

        let seen = '';
        const started = runCli(['--help'], { stdout: childStdout });

        // The reader comes back after a pause shorter than `writeAll`'s 2,000 ms bound.
        // Long enough that a writer which does not retry has already given up.
        await new Promise((settle) => setTimeout(settle, 300));
        ticker = setInterval(() => (seen += drainNonBlocking(reader, scratch)), 10);

        const run = await started;

        // A final pass after the child is gone, so nothing still buffered is counted as
        // lost. Without it this case could fail for a reason that is about the reader.
        await new Promise((settle) => setTimeout(settle, 500));
        clearInterval(ticker);
        ticker = null;
        seen += drainNonBlocking(reader, scratch);

        expect(run.killed, '--help never exited').toBe(false);
        expect(run.code, '--help did not exit successfully').toBe(0);

        // THE ASSERTION IS ON THE WHOLE TEXT, NOT ON A PHRASE FROM IT. A partial write
        // that delivered the first line and dropped the rest would satisfy a `toContain`
        // on the headline, and a truncated usage message is the defect one step along
        // from the missing one.
        const delivered = seen.slice(filled);
        expect(
          delivered,
          `${delivered.length} of ${expected.length} characters of usage text arrived`,
        ).toBe(expected);
      } finally {
        if (ticker !== null) clearInterval(ticker);
        closeSync(childStdout);
        for (const fd of fds) closeSync(fd);
        rmSync(dir, { recursive: true, force: true });
      }
    },
  );

  it('puts the usage text on standard error when it is a refusal', async () => {
    // THE STREAM IS PART OF THE FIX AND IS PINNED HERE. Invoked with no arguments the
    // binary is refusing, not answering, so the usage text is a diagnostic: it belongs
    // on standard error with the usage code, where every other refusal in the file
    // already goes. Before the fix this went to standard output, so
    // `webnubs-conformance > out.txt` left the operator with an empty terminal and the
    // reason for the failure in a file they had no reason to open.
    const run = await runCli([], { stdout: 'pipe', stderr: 'pipe' });

    expect(run.killed, 'the binary never exited').toBe(false);
    expect(run.code, 'a bare invocation did not carry the usage code').toBe(EXIT_USAGE);
    expect(run.stderr, 'the usage text did not reach standard error').toContain(
      'webnubs-conformance <widget-module.js>',
    );
    expect(run.stdout, 'a refusal wrote to standard output').toBe('');
  });

  it('keeps --help on standard output, because it was asked for', async () => {
    // The counterpart, and the reason the previous case is not just "everything goes to
    // standard error". `--help` is output the operator requested; piping it somewhere
    // is the ordinary thing to do with it, and a success code is what makes that work.
    const run = await runCli(['--help'], { stdout: 'pipe', stderr: 'pipe' });

    expect(run.code, '--help did not exit successfully').toBe(0);
    expect(run.stdout, 'the usage text did not reach standard output').toContain(
      'webnubs-conformance <widget-module.js>',
    );
    expect(run.stderr, '--help wrote to standard error').toBe('');
  });
});
