// The subprocess transport, and the one place in this tier that decides whether a host
// answered at all.
//
// ── THE DISTINCTION THIS FILE EXISTS TO HOLD ──
//
// A host that REFUSES an install has told the tier something, and it is exactly what
// INTEGRITY-002 and INTEGRITY-003 ask to see. A host whose adapter CRASHED has told the
// tier nothing. Those two are one keystroke apart in a naive implementation — both are
// "the install did not happen" — and collapsing them would give a clean pass on the two
// requirements that exist to make hosts fail closed, awarded most reliably to the hosts
// whose install path is most broken. So:
//
//   outcome on stdout + exit 0        -> the host answered. ok: true.
//   anything else                     -> the adapter is broken. ok: false, with a fault.
//
// A fault is reported by the assertions as `cantTell` naming the fault, never as a pass
// and never as the host's refusal. `fixtures/wrong-host/migrate-adapter.js` is a wrong-host
// adapter that speaks this protocol and answers wrongly on purpose, and
// `test/host-wrong-adapters.test.js` requires its `fail` verdicts to fire.
//
// (Those two sentences previously named a crashing adapter under `fixtures/wrong-host/` and
// a requirement in `tests/host-tier.spec.js`. Neither existed: the fixture directory held
// one HTML page and no adapter of any kind, and no Playwright spec asserted any such thing.
// A comment describing a file that does not exist survived a whole phase here, so the
// replacement names files that do exist and a test that runs.)
//
// ── WHY THE PROTOCOL IS STDIN/STDOUT AND NOT HTTP ──
//
// A host implementer already has a way to run a command. Requiring them to stand up an
// HTTP endpoint to be graded adds a server, a port, a lifetime and a failure mode to the
// setup, before they have learned anything about their host. `php artisan webnubs:install`
// is a thing a PHP integrator already has.

import { spawn } from 'node:child_process';

// ── WHY THIS SET GAINED `migrated` AND DID NOT GAIN `raised` ──
//
// The set is shared by every command rather than scoped per command, so widening it is a
// change to what EVERY adapter may say — which is why a decision gate was put in front of
// it, and why the answer that came back was narrow.
//
// `migrated` was added, because the `migrate` command cannot answer without it and none of
// the five existing names describes a migration result. It is inert for every descriptor
// written before this tranche: `migrated` is only ever produced in reply to a `migrate`
// request, an older descriptor declares no `migrate` command, and an assertion handed a
// null command returns cantTell without spawning anything. No answer an existing adapter
// already gives is reinterpreted.
//
// `raised` was NOT added, and the difference is the whole reason one was taken and the
// other refused. `raised` was proposed as a SHARED residual — a way for any command,
// including `install` and `validateEnvelope`, to say "my runner caught an exception rather
// than propagating it". That would have changed the answer space of commands that already
// exist, so an adapter written against the old set would be graded against a set its author
// never saw. That is a silent misgrade rather than a loud refusal, and it is exactly the
// hazard a contract-version bump exists to make loud. The bump was declined; the outcome
// therefore stays out. A host whose migration runner dies has told the tier nothing, and
// says so the way every broken adapter does — by exiting non-zero, which lands as an `exit`
// fault and reaches the operator as cantTell.
//
// The consequence is recorded rather than absorbed: MIGRATE-017 and MIGRATE-018, which
// needed `raised` to be falsifiable at all, are out of this tranche.
//
// ── AND WHY IT THEN GAINED `opened`, `needsAttention`, `published` AND `refused` ──
//
// Four more names, added later for the `authoring` command, and they are in on exactly
// the test `migrated` passed rather than on a precedent it set. The test is not "is the
// command new". It is: CAN AN ANSWER AN EXISTING ADAPTER ALREADY GIVES BE REINTERPRETED?
//
// For all four the answer is no, and the reason is the same one, stated once. Each name is
// produced only in reply to an `authoring` request; a descriptor written before this tranche
// declares no `authoring` command; and `assertAuthoringPath` handed a null command returns
// cantTell for all twelve without spawning anything. There is no arrangement in which an
// adapter written against the old set is graded against the new one, because there is no
// request that reaches such an adapter and no answer it gives that these names describe.
//
// `refused` IS THE ONE WORTH LOOKING AT TWICE, because `rejected` already exists and the two
// words are near-synonyms in English. They are not synonyms here and the distinction is
// load-bearing: `rejected` is an INSTALL refusing bytes whose digest did not match, and
// `refused` is a PUBLISH declining to commit a document while a field needs attention
// (MIGRATE-044). One is about provenance and one is about completeness; a host that answered
// `rejected` to a publish request would be answering a question nobody asked. The set stays
// shared across commands, so the names have to be distinct even though the commands are.
//
// ── AND WHY IT THEN GAINED `rendered`, WHICH IS THE SIXTH AND THE LAST OF THIS TRANCHE ──
//
// Added later for the `render` command, and admitted on exactly the test the other five
// passed rather than on the precedent they set. The test is not "is the command new". It is:
// CAN AN ANSWER AN EXISTING ADAPTER ALREADY GIVES BE REINTERPRETED?
//
// No. `rendered` is produced only in reply to a `render` request; a descriptor written before
// this tranche declares no `render` command; and `assertRenderPath` handed a null command
// returns cantTell without spawning anything. There is no arrangement in which an adapter
// written against the old set is graded against the new one.
//
// THE REFUSAL SIDE OF `render` REUSES `invalid` RATHER THAN ADDING A SEVENTH NAME, and that
// is a decision rather than an economy. MIGRATE-035 obliges a host finding a revision
// disagreement on its render path to "treat the content as invalid and reject it under
// ENVELOPE-005" — the specification names the verdict, and it is the same verdict
// `validateEnvelope` already answers with. A `render` command that refused with a name of its
// own would be saying the same thing in a second vocabulary, and a host implementer would
// have to learn which command wanted which word for one condition. The set stays shared
// across commands precisely so that a name means one thing; here the meaning already existed.
//
// WHAT IS STILL NOT HERE, AND STAYS NOT HERE. No residual, no catch-all, nothing meaning
// "my runner caught an exception". That is `raised` under another spelling, and refusing it
// is what the paragraph above is for. A host whose authoring path dies has told the tier
// nothing and says so by exiting non-zero, which lands as an `exit` fault and reaches the
// operator as cantTell.

// ── AND WHY IT IS EXPORTED RATHER THAN MODULE-PRIVATE ──
//
// The generated `init` README is the only document a third-party host implementer ever sees,
// and it fell behind this set for a whole release: five names arrived across three successive additions
// while the README still said `authoring` and `render` accepted no answer at all, with
// every test green, because nothing derived the document's expectations from here.
// `test/host-cli-contract.test.js` now does. A test that restated the names instead would be
// a second copy of the vocabulary, free to go stale in exactly the way the README did.

/** The outcomes an adapter may report. Anything else is a `shape` fault. */
export const OUTCOMES = Object.freeze([
  'installed',
  'rejected',
  'valid',
  'invalid',
  'records',
  'migrated',
  'opened',
  'needsAttention',
  'published',
  'refused',
  'rendered',
]);

/** How much of a broken adapter's output is kept in the fault detail. */
const DETAIL_CAP = 2000;

/**
 * How much of one stream the tier will hold before it stops listening.
 *
 * THE BOUND `DETAIL_CAP` IS NOT. `DETAIL_CAP` clips what reaches a verdict's text; it bounds
 * nothing about what is held in memory, and the subject here is a command supplied by whoever
 * wrote the descriptor. The accumulators below used to grow for as long as the adapter kept
 * printing, the tier spawns more than forty of them per run, and the timeout kills the child
 * only after the memory has already been taken.
 *
 * WHY 8 MiB. The largest answer any case in `cases.js` asks a host for is 2 429 bytes — the
 * `chain-reported` authoring case, measured — so this cap sits some three thousand times above
 * the largest legitimate answer in the suite. That is deliberate: the number is not a guess at
 * where real answers stop, it is a ceiling far above them whose only job is to bound a runaway.
 *
 * THE TRADE, STATED. A host whose legitimate answer exceeds this is reported as undetermined
 * rather than graded. That direction is the correct one: an answer the transport could not hold
 * whole is an answer the tier does not have, and cantTell is what the tier says when it does not
 * have one. Grading a prefix would be a verdict about a host nobody read.
 *
 * The guard compares string length, so the bound is 8 388 608 characters — for the largely
 * ASCII JSON an adapter prints that is 8 MiB, and for the worst imaginable input it is a fixed
 * multiple of it. Bounded either way, which is the whole property.
 */
const OUTPUT_CAP = 8 * 1024 * 1024;

const clip = (text) =>
  text.length > DETAIL_CAP ? `${text.slice(0, DETAIL_CAP)}… (${text.length} bytes total)` : text;

/**
 * Invoke one adapter command and interpret what came back.
 *
 * @param {{command: string[], cwd: string|null, timeoutMs: number}} command
 * @param {object} request The JSON value written to the adapter's stdin.
 * @returns {Promise<{ok: true, response: object}|{ok: false, fault: string, detail: string}>}
 */
export async function callAdapter(command, request) {
  const [executable, ...args] = command.command;
  return await new Promise((resolve) => {
    let child;
    try {
      child = spawn(executable, args, {
        cwd: command.cwd ?? undefined,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (error) {
      resolve({
        ok: false,
        fault: 'spawn',
        detail: `Could not spawn "${executable}": ${String((error && error.message) || error)}`,
      });
      return;
    }

    let stdout = '';
    let stderr = '';
    let overflowed = false;
    let settled = false;
    const settle = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };

    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      settle({
        ok: false,
        fault: 'timeout',
        detail:
          `"${executable}" did not answer within ${command.timeoutMs}ms and was killed. ` +
          `Nothing here is a statement about the host: a hung adapter and a host that ` +
          `refuses an install are different answers.${stderr ? `\n\n${clip(stderr)}` : ''}`,
      });
    }, command.timeoutMs);

    // ── WHY THE STREAMS ARE DECODED HERE AND NOT AT THE `+=` ──
    //
    // Each `Buffer` chunk used to be decoded on its own, by the implicit `toString()` that
    // `'' + chunk` performs. A UTF-8 sequence straddling a pipe-chunk boundary is then half
    // in one chunk and half in the next, and each half decodes to U+FFFD — so the tier
    // silently substituted two replacement characters into a host's own value. Silently,
    // because the mangled text is still valid JSON: `JSON.parse` succeeded and the corrupted
    // value went on to a comparison. A host whose config or report carries non-ASCII text —
    // which is most learning content — could therefore be FAILED for a value it sent
    // correctly. Measured in an earlier review finding: 97 replacements in a 200 001-character
    // report, which came back as 200 049 characters.
    //
    // Setting the encoding hands the boundary to Node's `StringDecoder`, which holds an
    // incomplete sequence back until the rest of it arrives. Each handler below is then
    // given a `string`, and `+=` is correct. Nothing is imported for this — the decoder is
    // reached through the stream.
    //
    // `write-all.js` is the counterpart on the WRITE side: the same class of defect, where
    // what a tool said was not what a reader got.
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');

    child.stdout.on('data', (chunk) => {
      if (stdout.length < OUTPUT_CAP) stdout += chunk;
      else overflowed = true;
    });
    child.stderr.on('data', (chunk) => {
      if (stderr.length < OUTPUT_CAP) stderr += chunk;
      else overflowed = true;
    });
    child.on('error', (error) => {
      settle({
        ok: false,
        fault: 'spawn',
        detail: `Could not run "${executable}": ${String((error && error.message) || error)}`,
      });
    });

    child.on('close', (code) => {
      if (code !== 0) {
        settle({
          ok: false,
          fault: 'exit',
          detail:
            `"${executable}" exited ${code}. An adapter reports a refusal by printing ` +
            `{"outcome":"rejected"} and exiting 0 — a non-zero exit is a broken adapter, and ` +
            `the tier will not read it as the host refusing.` +
            `${stderr ? `\n\nstderr:\n${clip(stderr)}` : ''}` +
            `${stdout ? `\n\nstdout:\n${clip(stdout)}` : ''}`,
        });
        return;
      }
      // BEFORE THE PARSE, DELIBERATELY. What is held is a prefix, and a prefix that happened
      // to parse would become a verdict about a host the tier never finished reading. Settling
      // here means no `response` object is ever constructed on this path — there is no
      // arrangement in which an overflowed answer is a pass, a refusal, or a fail.
      if (overflowed) {
        settle({
          ok: false,
          fault: 'shape',
          detail:
            `"${executable}" printed more than ${OUTPUT_CAP} bytes on one stream and the tier ` +
            `stopped listening. What is held is a PREFIX of the output, not the answer, so ` +
            `nothing here is a statement about the host — a runaway adapter and a host that ` +
            `refuses an install are different answers.\n\nprefix:\n${clip(stdout)}`,
        });
        return;
      }
      let response;
      try {
        response = JSON.parse(stdout);
      } catch (error) {
        settle({
          ok: false,
          fault: 'json',
          detail:
            `"${executable}" exited 0 but did not print JSON: ` +
            `${String((error && error.message) || error)}\n\nstdout:\n${clip(stdout)}` +
            `${stderr ? `\n\nstderr:\n${clip(stderr)}` : ''}`,
        });
        return;
      }
      if (
        typeof response !== 'object' ||
        response === null ||
        Array.isArray(response) ||
        !OUTCOMES.includes(response.outcome)
      ) {
        settle({
          ok: false,
          fault: 'shape',
          detail:
            `"${executable}" printed JSON without a recognised "outcome". Expected one of: ` +
            `${OUTCOMES.join(', ')}.\n\nstdout:\n${clip(stdout)}`,
        });
        return;
      }
      settle({ ok: true, response });
    });

    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify(request));
  });
}
