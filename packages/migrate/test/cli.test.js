// The CLI is this package's conformance surface: the tier reaches it as a subprocess and
// learns nothing else about it. The exit code contract is the load-bearing part — see
// packages/conformance/src/host-tier/adapter.js's header. A migration that REPORTED failures
// exits 0 and says so in the JSON. An adapter that signalled a reported failure with a
// non-zero exit would be read as a broken adapter and would score cantTell on the very
// requirements it implements.
//
// EVERY CASE DRIVES THE REAL BIN AS A SUBPROCESS. Nothing here imports ../src/run.js: a test
// that reached into the module would prove the runner works and prove nothing about the
// adapter surface the tier actually grades, which is the only surface a host sees.
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const CLI = fileURLToPath(new URL('../bin/cli.js', import.meta.url));

const dataUrl = (source) =>
  `data:text/javascript;base64,${Buffer.from(new TextEncoder().encode(source)).toString('base64')}`;

/** Drive the bin exactly as callAdapter does: JSON on stdin, JSON on stdout, exit 0. */
async function call(request) {
  const child = execFile(process.execPath, [CLI]);
  child.stdin.end(JSON.stringify(request));
  const { stdout } = await new Promise((resolve, reject) => {
    let out = '';
    let err = '';
    child.stdout.on('data', (c) => (out += c));
    child.stderr.on('data', (c) => (err += c));
    child.on('close', (code) =>
      code === 0 ? resolve({ stdout: out }) : reject(new Error(`exit ${code}: ${err}`)),
    );
  });
  return JSON.parse(stdout);
}

/**
 * Drive the bin and return the RAW stdout text beside the parsed answer.
 *
 * `call` above parses and throws the text away, and review finding CR-05 is a BYTE COUNT
 * rather than a shape: an answer the pipe truncated is both a parse error and a short
 * length, and the large-answer case below asserts the length as a number. Nothing else in
 * this file needs the raw bytes, which is why `call` is left as it is.
 */
async function callRaw(request) {
  const child = execFile(process.execPath, [CLI], { maxBuffer: 64 * 1024 * 1024 });
  child.stdin.end(JSON.stringify(request));
  return new Promise((resolve, reject) => {
    let out = '';
    let err = '';
    child.stdout.on('data', (c) => (out += c));
    child.stderr.on('data', (c) => (err += c));
    child.on('close', (code) =>
      code === 0 ? resolve({ stdout: out }) : reject(new Error(`exit ${code}: ${err}`)),
    );
  });
}

/** Run the bin and capture its exit code and stderr, for the paths that must NOT exit 0. */
function callExpectingFailure(stdin, args = []) {
  const child = execFile(process.execPath, [CLI, ...args]);
  child.stdin.end(stdin);
  return new Promise((resolve) => {
    let err = '';
    child.stderr.on('data', (c) => (err += c));
    child.on('close', (code) => resolve({ code, stderr: err }));
  });
}

const RECORDS = dataUrl(`export const records = [
  { version: 2, changelog: 'Renamed prompt to question.', lossy: false,
    migrate: (config) => ({ question: config.prompt }) },
];
`);

const RAISING_RECORDS = dataUrl(`export const records = [
  { version: 2, changelog: 'This one raises.', lossy: false,
    migrate: () => { throw new TypeError('vendor bug'); } },
];
`);

describe('grout-migrate', () => {
  it('answers "migrated" and exits 0 for a well-formed request', async () => {
    const response = await call({
      ask: 'run',
      recordsModule: RECORDS,
      config: { prompt: 'What is a nub?' },
      declaredVersion: 1,
      targetVersion: 2,
    });
    expect(response.outcome).toBe('migrated');
    expect(response.config).toEqual({ question: 'What is a nub?' });
    expect(response.warnings).toHaveLength(1);
    expect(response.warnings[0].kind).toBe('applied');
  });

  it('returns the config unchanged with NO warnings when the window selects nothing', async () => {
    const response = await call({
      ask: 'run',
      recordsModule: RECORDS,
      config: { prompt: 'unchanged' },
      declaredVersion: 1,
      targetVersion: 1,
    });
    expect(response.outcome).toBe('migrated');
    expect(response.config).toEqual({ prompt: 'unchanged' });
    expect(response.warnings).toEqual([]);
  });

  it('answers "migrated" and STILL EXITS 0 when a record’s transform raises', async () => {
    // The runner is TOTAL: it does not propagate. A `failed` entry is the report
    // MIGRATE-022 requires, and it travels in the JSON rather than in the exit code.
    const response = await call({
      ask: 'run',
      recordsModule: RAISING_RECORDS,
      config: { prompt: 'kept' },
      declaredVersion: 1,
      targetVersion: 2,
    });
    expect(response.outcome).toBe('migrated');
    expect(response.warnings[0].kind).toBe('failed');
    expect(response.warnings[0].reason).toContain('vendor bug');
    // The config leaves as the last step produced it — here, as it arrived.
    expect(response.config).toEqual({ prompt: 'kept' });
  });

  it('carries the changelog on a failed entry, read before the transform ran', async () => {
    const response = await call({
      ask: 'run',
      recordsModule: RAISING_RECORDS,
      config: {},
      declaredVersion: 1,
      targetVersion: 2,
    });
    expect(response.warnings[0].changelog).toBe('This one raises.');
  });

  // ── THE MEASUREMENT THIS CASE EXISTS TO INVERT (review finding CR-05) ──
  //
  // `process.stdout` is asynchronous when it is a pipe and `process.exit()` discards the
  // pending write queue, so an answer larger than the pipe buffer left this bin truncated.
  // The review reproduced it against exactly the construct this file drives:
  //
  //     1000 bytes:     ok len 1000
  //     60000 bytes:    FAULT json
  //     200000 bytes:   FAULT json
  //     2000000 bytes:  FAULT json
  //
  // A migrate answer ECHOES THE CONFIG, and real content configs — Markdown bodies, inline
  // data — pass 64 KB routinely. A truncated answer is not invalid JSON to a reader, it is
  // invalid JSON to `callAdapter`, which records a `json` fault and turns every verdict in
  // the family cantTell — attributed to the host under test rather than to the transport.
  //
  // ALL FOUR SIZES ARE DRIVEN, INCLUDING THE ONE THAT ALREADY WORKED. 1 000 bytes is the
  // control: it proves the fix did not trade small answers for large ones, and it keeps the
  // case comparable to the table above line for line.
  it.each([1000, 60_000, 200_000, 2_000_000])(
    'delivers a %i-byte answer whole rather than losing it to the discarded write queue',
    async (size) => {
      const prompt = 'x'.repeat(size);
      const { stdout } = await callRaw({
        ask: 'run',
        recordsModule: RECORDS,
        config: { prompt },
        declaredVersion: 1,
        targetVersion: 2,
      });

      const response = JSON.parse(stdout);
      expect(response.outcome).toBe('migrated');
      // The payload survived whole, which a truncation cannot fake.
      expect(response.config.question).toHaveLength(size);
      // AND THE DELIVERED LENGTH EQUALS THE INTENDED LENGTH, as two numbers rather than as
      // an impression. `stdout` is what arrived; re-serialising what arrived reconstructs
      // the bytes the bin set out to print, so a short delivery names both figures here.
      const intended = JSON.stringify(response);
      expect(
        Buffer.byteLength(stdout),
        `delivered ${Buffer.byteLength(stdout)} bytes of an intended ${Buffer.byteLength(
          intended,
        )} — the answer was truncated by the pipe, which is review finding CR-05 still live`,
      ).toBe(Buffer.byteLength(intended));
    },
  );

  it('exits 2 with usage when stdin is not JSON', async () => {
    const { code, stderr } = await callExpectingFailure('not json at all');
    expect(code).toBe(2);
    expect(stderr).toContain('grout-migrate');
    expect(stderr).toContain('stdin was not JSON');
  });

  it('exits 2 for --help', async () => {
    const { code, stderr } = await callExpectingFailure('', ['--help']);
    expect(code).toBe(2);
    expect(stderr).toContain('grout-migrate');
  });

  it('exits NON-ZERO when the records module will not resolve, rather than faking an answer', async () => {
    // There is no `raised` outcome in the adapter vocabulary, by decision. An adapter that
    // cannot reach its runner has told the tier nothing, and says so the way every broken
    // adapter does — so the tier reports a fault and grades cantTell rather than pass.
    const { code } = await callExpectingFailure(
      JSON.stringify({
        ask: 'run',
        recordsModule: 'data:text/javascript;base64,dGhpcyBpcyBub3QgYSBtb2R1bGUgKCg=',
        config: {},
        declaredVersion: 1,
        targetVersion: 2,
      }),
    );
    expect(code).not.toBe(0);
  });
});
