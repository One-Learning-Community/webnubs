#!/usr/bin/env node
// The adapter-protocol entry point for the needs-attention derivation: JSON in on stdin,
// JSON out on stdout.
//
// ── WHY A FORM EDITOR SHIPS A PROTOCOL CLI ──
//
// The needs-attention derivation is PROTOCOL behaviour stated as a host obligation —
// MIGRATE-038 through MIGRATE-043 — and not editor behaviour. MIGRATE-040 is the whole of
// it: a field needs attention when, and only when, it is required by its parent subschema,
// carries no `default` of its own, and is absent from the config. A host that answers that
// question differently has a publish gate a widget author cannot predict from their own
// schema, whatever editor it is wearing.
//
// So a reader asking what implements MIGRATE-040 lands in a form editor, which is the wrong
// place to land, and this paragraph is that reader's answer. Lifting `needs-attention.js`
// into a package of its own was considered and rejected as disproportionate: a new package,
// an export map, publint/attw/determinism enrolment, and five call sites re-pointed, to
// relocate one function. The cost of keeping it here is exactly the confusion this comment
// is paying off. IF A SECOND CONSUMER EVER APPEARS, LIFTING IT BECOMES CORRECT — the
// decision was taken on cost, not on principle.
//
// ── WHY THIS BIN HAS NO CALLER INSIDE THIS REPOSITORY ──
//
// The conformance tier's `authoring` command groups open, needs-attention and publish into
// ONE command, and in this repository that command is `apps/studio-harness/bin/cli.js`. So
// the tier does not spawn this file; it calls `deriveNeedsAttention` through that harness.
//
// This bin exists anyway, for two reasons. The derivation is a host obligation with a
// protocol surface of its own, so a host implementing only that half has something to point
// at and something to compare against. And a published package whose conformance surface is
// reachable only through another package's harness has no surface at all — `@webnubs/
// studio-editor` publishes; the harness is `private: true` and never will.
//
// What keeps a CLI with no in-repo caller from rotting is `test/cli.test.js`, which drives
// this file as a real subprocess and imports nothing from `src/`.
//
// ── THE EXIT CODE CONTRACT, AND WHY IT LOOKS BACKWARDS ──
//
// A CONFIG FULL OF HOLES EXITS 0. The exit code reports whether the ADAPTER ran, not what
// the answer was. The answer is in the JSON, where it can carry the list with it.
//
// The alternative — non-zero when fields need attention — would make a reported hole
// indistinguishable from a crash to anything reading the process, and a conformance tier
// grading this derivation could not tell "the host correctly refused to publish" from "the
// host's derivation fell over". Those are opposite verdicts on MIGRATE-044.
//
// A HOST IMPLEMENTING THIS PROTOCOL IN ANY LANGUAGE OWES THE SAME CONTRACT.
//
// ── THE IMPORT SURFACE IS THE COST ARGUMENT ──
//
// Two Node built-ins and one relative import, and nothing else, ever. D-07's whole case for
// leaving the derivation inside a Vue package rests on that file's transitive closure being
// three modules with no browser in it. A convenience import added to `needs-attention.js`
// for the editor's benefit is inherited here silently, and the failure surfaces as a spawn
// fault reported as "not determined" and blamed on the host under test — the hardest class
// of failure to attribute. `test/cli.test.js` walks the closure and asserts it over the
// bytes rather than leaving it as a measurement somebody took once.

import { Buffer } from 'node:buffer';
import process from 'node:process';

import { deriveNeedsAttention } from '../src/needs-attention.js';

const USAGE = `grout-needs-attention

Reads a needs-attention request as JSON on stdin and writes the answer as JSON on stdout.

  echo '{"ask":"needsAttention","config":{},"formSchema":{…}}' | grout-needs-attention

Response: {"outcome":"needsAttention","fields":[{"pointer":"/a","labelKey":…,"field":…,
           "itemPointer":…,"itemIndex":…}]}
Exit 0 however many fields come back, including none. A non-zero exit means this command
failed, not that fields need attention — see MIGRATE-044 and the conformance tier's adapter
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
      `grout-needs-attention: stdin was not JSON: ${String((error && error.message) || error)}\n\n${USAGE}`,
    );
    process.exit(2);
  }

  // `ask` is not branched on: this command answers one question and the discriminator is
  // carried so that a request written for the grouped `authoring` command is accepted here
  // unchanged. Refusing an `ask` this file does not implement would be a second failure mode
  // for an integrator to discover, and there is nothing else it could mean.
  const fields = deriveNeedsAttention(request.config, request.formSchema);

  // THE EXIT WAITS FOR THE DELIVERY. A piped `process.stdout` is asynchronous and
  // `process.exit()` discards the pending write queue, so an answer over the pipe buffer
  // used to leave here truncated — `packages/conformance/bin/host-cli.js` lines 32-37 record
  // the measurement that made this a rule in this repository, 0 of 2,577 characters
  // delivered. For this file the consequence is specific: a catalog key travels unresolved
  // and travels once per hole, a truncated list is not valid JSON, and `callAdapter` reads it
  // as a `json` fault and turns MIGRATE-040 and MIGRATE-044 into cantTell — attributed to the
  // host under test rather than to the pipe that lost the bytes. The two stderr aborts above
  // keep the immediate exit deliberately: their messages are the usage text, far under any
  // pipe buffer, and widening this fix to them would make a delivery repair a refactor of
  // error handling.
  process.stdout.write(JSON.stringify({ outcome: 'needsAttention', fields }), () =>
    process.exit(0),
  );
}

main().catch((error) => {
  process.stderr.write(`grout-needs-attention: ${String((error && error.stack) || error)}\n`);
  process.exit(1);
});
