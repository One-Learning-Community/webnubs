#!/usr/bin/env node
// The adapter-protocol entry point: JSON in on stdin, JSON out on stdout.
//
// ── THE EXIT CODE CONTRACT, AND WHY IT LOOKS BACKWARDS ──
//
// A REJECTED INSTALL EXITS 0. That reads wrong to anyone used to exit codes meaning
// success, and it is deliberate: the exit code here reports whether the ADAPTER ran, not
// whether the install was accepted. The install's answer is in the JSON, where it can carry
// the administrator's report with it.
//
// The alternative — non-zero for a rejection — would make a rejection indistinguishable
// from a crash to anything reading the process, and the conformance tier that grades this
// installer would then be unable to tell "the host correctly refused tampered bytes" from
// "the host's installer fell over". Those are opposite verdicts on INTEGRITY-002.
//
// A HOST IMPLEMENTING THIS PROTOCOL IN ANY LANGUAGE OWES THE SAME CONTRACT, and it is
// stated in the tier's generated `grout-host.json` template rather than only here.

import { Buffer } from 'node:buffer';
import process from 'node:process';

import { install } from '../src/install.js';

const USAGE = `grout-install

Reads an install request as JSON on stdin and writes the decision as JSON on stdout.

  echo '{"modules":[{"id":"w","url":"https://…/w.js","integrity":"sha384-…"}]}' | grout-install

Response: {"outcome":"installed"|"rejected","report":"…","findings":[…]}
Exit 0 for BOTH outcomes. A non-zero exit means this command failed, not that the
install was refused — see INTEGRITY-002 and the conformance tier's adapter contract.
`;

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * Fetch a module's bytes.
 *
 * `fetch` handles https: and data: alike, which is what lets the conformance tier hand this
 * installer self-contained cases with no network at all — the corpus travels in the request
 * rather than requiring the suite to stand up an origin.
 */
async function readModule(ref) {
  const response = await fetch(ref.url);
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${ref.url}`);
  return new Uint8Array(await response.arrayBuffer());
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
      `grout-install: stdin was not JSON: ${String((error && error.message) || error)}\n\n${USAGE}`,
    );
    process.exit(2);
  }
  // `commit` is a no-op here. This reference installer is the DECISION, not a deployment's
  // file layout: what a host does with bytes it has accepted is the host's business, and a
  // reference that invented a directory structure would be read as part of the protocol.
  const result = await install(request, { readModule, commit: async () => {} });
  process.stdout.write(JSON.stringify(result));
  process.exit(0);
}

main().catch((error) => {
  process.stderr.write(`grout-install: ${String((error && error.stack) || error)}\n`);
  process.exit(1);
});
