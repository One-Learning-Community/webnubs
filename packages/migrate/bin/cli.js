#!/usr/bin/env node
// The adapter-protocol entry point: JSON in on stdin, JSON out on stdout.
//
// ── THE EXIT CODE CONTRACT, AND WHY IT LOOKS BACKWARDS ──
//
// A MIGRATION THAT REPORTED FAILURES EXITS 0. That reads wrong to anyone used to exit codes
// meaning success, and it is deliberate: the exit code here reports whether the ADAPTER ran,
// not whether the migration went well. The migration's answer is in the JSON, where it can
// carry the chain of warnings with it.
//
// The alternative — non-zero when a record's transform raised — would make a reported
// failure indistinguishable from a crash to anything reading the process, and the
// conformance tier grading this runner would then be unable to tell "the runner is TOTAL and
// reported the failure as MIGRATE-022 requires" from "the runner fell over". Those are
// opposite verdicts on MIGRATE-017 and MIGRATE-018.
//
// ── WHAT A NON-ZERO EXIT MEANS HERE, GIVEN THERE IS NO `raised` OUTCOME ──
//
// `run()` never throws, for any arguments — that is the property its own header exists to
// defend, and a transform that raises comes back as a `failed` warnings entry rather than as
// an exception. So the only way out of this file that is not `{"outcome":"migrated"}` is a
// failure to even reach the runner: stdin that is not JSON, or a `recordsModule` URL that
// will not resolve. Those are adapter faults, not host answers, and they exit non-zero so
// the tier reports them as faults and grades cantTell. The adapter vocabulary has no
// outcome for "my runner died", by decision — see the outcome-set note in the conformance
// tier's adapter.js.
//
// A HOST IMPLEMENTING THIS PROTOCOL IN ANY LANGUAGE OWES THE SAME CONTRACT, and it is
// stated in the tier's generated `grout-host.json` README rather than only here.

import { Buffer } from 'node:buffer';
import process from 'node:process';

import { run } from '../src/run.js';

const USAGE = `grout-migrate

Reads a migration request as JSON on stdin and writes the result as JSON on stdout.

  echo '{"ask":"run","recordsModule":"data:text/javascript;base64,…","config":{},
         "declaredVersion":1,"targetVersion":2}' | grout-migrate

Response: {"outcome":"migrated","config":…,"warnings":[…]}
Exit 0 whatever the warnings say. A non-zero exit means this command failed, not that the
migration reported a failure — see MIGRATE-017/-018 and the conformance tier's adapter
contract.
`;

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

async function main() {
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    process.stderr.write(USAGE);
    process.exit(2);
  }
  const text = await readStdin();
  let request;
  try {
    request = JSON.parse(text);
  } catch (error) {
    process.stderr.write(
      `grout-migrate: stdin was not JSON: ${String((error && error.message) || error)}\n\n${USAGE}`,
    );
    process.exit(2);
  }

  // The records arrive as a module URL rather than as data, because a record carries a
  // `migrate` function by specification and a function does not survive JSON. Resolving it
  // is the HOST's job and is part of what is being graded — the tier never imports it.
  const module = await import(request.recordsModule);
  const result = run(
    module.records,
    request.config,
    request.declaredVersion,
    request.targetVersion,
  );

  // THE EXIT WAITS FOR THE DELIVERY. A piped `process.stdout` is asynchronous and
  // `process.exit()` discards the pending write queue, so an answer over the pipe buffer
  // used to leave here truncated — `packages/conformance/bin/host-cli.js` lines 32-37 record
  // the measurement that made this a rule in this repository, 0 of 2,577 characters
  // delivered. For this file the consequence is specific: a migrate answer ECHOES THE
  // CONFIG, a truncated one is not valid JSON, and `callAdapter` reads it as a `json` fault
  // and turns every MIGRATE verdict in the family into cantTell — attributed to the host
  // under test rather than to the pipe that lost the bytes. The two stderr aborts above keep
  // the immediate exit deliberately: their messages are the usage text, far under any pipe
  // buffer, and widening this fix to them would make a delivery repair a refactor of error
  // handling.
  process.stdout.write(
    JSON.stringify({ outcome: 'migrated', config: result.config, warnings: result.warnings }),
    () => process.exit(0),
  );
}

main().catch((error) => {
  process.stderr.write(`grout-migrate: ${String((error && error.stack) || error)}\n`);
  process.exit(1);
});
