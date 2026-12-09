#!/usr/bin/env node
// `webnubs-host-conformance` -- the command a host implementer runs against their own host.
//
// -- WHY THIS IS A SECOND BINARY AND NOT A FLAG ON THE FIRST --
//
// `bin/cli.js` grades a WIDGET, and its comment about there being "deliberately NO --host
// FLAG" is about the harness server's network bind address: a listener beyond loopback would
// publish the directory holding the widget under test. Reusing that flag name for a
// host-under-test mode would make a careful comment read as a contradiction, and would put
// two unrelated subjects behind one command.
//
// -- THE TWO SUBCOMMANDS --
//
//   init <dir>          Write the probe, a descriptor template, and a README into <dir>.
//                       This is what makes the tier a shippable artifact rather than
//                       something only this repository can run.
//   run <descriptor>    Grade the host the descriptor names.
//
// -- A RUN OF ALL cantTell EXITS 0 AND SAYS SO IN WORDS --
//
// It is not a pass and it must not read like one. The summary names the undetermined count
// first when there is one, because a host implementer whose adapters are misconfigured will
// otherwise read a clean exit code as a clean bill of health.

import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium, firefox, webkit } from 'playwright';

// EVERY WRITE ON A PATH THAT REACHES `process.exit()` GOES THROUGH THIS WRITER, and the
// reason is measured rather than stylistic: `process.exit()` discards the userland write
// queue, so a refusal written with `process.stdout.write` immediately before it delivers
// nothing at all (review finding WR-02, 0 of 2,577 characters). A host implementer whose
// descriptor is wrong would be told the run failed and nothing about why.
// `tests/protocol.spec.js` asserts the property structurally over everything in `bin/`.
import { STDERR_FD, STDOUT_FD, writeAll } from '../src/write-all.js';
import { DESCRIPTOR_VERSION, loadDescriptor, runHostSuite } from '../src/host-tier/index.js';

/** The closed exit map, identical in meaning to the widget tier's. */
const EXIT = { violations: 1, usage: 2, environment: 3, internal: 4 };

const ENGINES = { chromium, firefox, webkit };
const HERE = fileURLToPath(new URL('.', import.meta.url));
const PROBE = join(HERE, '..', 'fixtures', 'host-probe', 'grout-host-probe.js');

const USAGE = `
webnubs-host-conformance <command> [options]

Grades a HOST against the Grout specification: the channel handshake, the learner-state
budget, the state key, install-time verification, envelope validation, the migration
runner, the authoring path, and the render path.

Commands
  init <dir>          Write the probe module, a grout-host.json template, and a README
                      into <dir>. Serve the probe from your host and fill in the template.
  run <descriptor>    Grade the host described by <descriptor> (a grout-host.json).

Options for run
  --json <file>       Where to write the machine-readable results.
                      Default: webnubs-host-conformance-results.json
  --engine <name>     Run one engine only. Repeatable. Default: chromium.

A verdict of "not determined" is not a pass. It means the tier could not observe the
behaviour -- usually because the host declares no adapter for it, or an adapter did not
answer. The summary always prints that count separately.
`;

const TEMPLATE = {
  descriptorVersion: DESCRIPTOR_VERSION,
  name: 'My host',
  pageUrl: 'http://localhost:8080/grout/conformance?case={case}',
  install: { command: ['./bin/my-installer', '--grout-install'] },
  validateEnvelope: { command: ['./bin/my-validator', '--grout-validate'] },
  operatorLog: { command: ['./bin/my-operator-log', '--grout-records'] },
  migrate: { command: ['./bin/my-migration-runner', '--grout-migrate'] },
  authoring: { command: ['./bin/my-authoring', '--grout-authoring'] },
  render: { command: ['./bin/my-render', '--grout-render'] },
};

const README = `# Grout host conformance

Two things are asked of your host.

## 1. Serve a page that mounts the probe

\`grout-host-probe.js\` is an ordinary widget module. Install it the way your host installs
any widget, and serve a page that mounts it:

    <grout-host-probe case="channel"></grout-host-probe>

The tier asks for several cases and substitutes each name for \`{case}\` in your
\`pageUrl\`: \`channel\`, \`state-budget\`, \`state-keying-a\`, \`state-keying-b\`.

The two \`state-keying\` cases MUST be two different content instances that mount the SAME
widget identifier. That pair is what shows whether learner state is keyed by the
(content instance, widget) tuple or by the widget alone.

The probe imports nothing. Do not split it or rewrite it -- a host may load a widget module
from an opaque-path URL, where no relative specifier resolves.

## 2. Expose your host's own commands

Each command reads a JSON request on stdin and writes a JSON response on stdout. Six are
defined. Every one is optional: a command you omit is not graded.

Commands whose request carries an \`ask\` member answer several questions on one command.
Match on \`ask\` and answer the shape for that row.

| Command | Request | Response |
| --- | --- | --- |
| \`install\` | — | \`{"outcome":"installed"}\` or \`{"outcome":"rejected","report":"..."}\` |
| \`validateEnvelope\` | — | \`{"outcome":"valid"}\` or \`{"outcome":"invalid","report":"..."}\` |
| \`operatorLog\` | — | \`{"outcome":"records","records":[{"kind":"...","detail":"..."}]}\` |
| \`migrate\` | \`{"ask":"run","recordsModule":"...","config":...,"declaredVersion":N,"targetVersion":N}\` | \`{"outcome":"migrated","config":...,"warnings":[...]}\` |
| \`authoring\` | \`{"ask":"open","widgetId":"...","envelope":...,"formSchemas":{...},"recordsModules":{...}}\` | \`{"outcome":"opened","config":...,"declaredVersion":N,"targetVersion":N,"warnings":[...],"needsAttention":[{"pointer":"..."}]}\` |
| \`authoring\` | \`{"ask":"needsAttention","widgetId":"...","envelope":...,"formSchemas":{...},"config":...}\` | \`{"outcome":"needsAttention","fields":[{"pointer":"..."}]}\` |
| \`authoring\` | \`{"ask":"publish","widgetId":"...","envelope":...,"formSchemas":{...},"config":...}\` | \`{"outcome":"published","envelope":...}\` or \`{"outcome":"refused","envelope":null,"needsAttention":[{"pointer":"..."}]}\` |
| \`render\` | \`{"ask":"render","envelope":...,"formSchemas":{...}}\` | \`{"outcome":"rendered"}\` or \`{"outcome":"invalid","report":"..."}\` |

\`migrate\`'s \`recordsModule\` is a URL your host resolves itself. It carries the widget's
migration records, which are code rather than content, and the tier never resolves it.
\`authoring\`'s \`recordsModules\` is the same kind of URL, one per widget: both it and
\`formSchemas\` are maps from a widget identifier to that widget's records module and form
schema. \`render\` carries \`formSchemas\` and no records module — the comparison it asks
about has two operands, the entry's \`configVersion\` and the form schema's own revision.

A \`migrate\` warnings entry carries two groups of members.

Required, and graded: \`kind\`, one of \`applied\`, \`failed\`, \`gap\`,
\`duplicate-version\` or \`ahead-of-schema\`; \`fromVersion\` and \`toVersion\`, both
integers, which are how an entry says which step it reports; \`changelog\` and \`lossy\` on
an \`applied\` entry, taken from the record rather than recomputed; and on a \`failed\`
entry the failing record's \`changelog\` together with a non-empty string describing the
failure, which this tier reads under \`reason\` — the specification obliges the string and
names no member for it.

This suite's wire format, required of nothing: \`declaredValue\` and \`targetValue\`. They
are names this suite invented for its own reference answers; no shipped document names
either, and an entry that omits them is not marked down. Where an entry does name the value
that caused the condition it reports, that value is read as it arrived — the obligation
binds the carrying of a value an entry names, not the naming of one.

An \`opened\` answer carries \`warnings\` of the same shape, and the tier reads its
\`applied\` entries: the \`fromVersion\` and \`toVersion\` of each step that ran, that
step's \`changelog\`, and its \`lossy\` flag as the record declared it.

A refused \`publish\` and an \`opened\` document carry their pointers in
\`needsAttention\`; the \`needsAttention\` ask carries them in \`fields\`. Both member
names are read. Within an entry only \`pointer\` is read.

\`render\` refuses with \`invalid\`, the same word \`validateEnvelope\` uses, because the
specification names that verdict for this condition: a revision disagreement found on a
render path is content to be treated as invalid and rejected under ENVELOPE-005. A second
word for one verdict would mean learning which command wanted which.

**Answer with the outcome the Response column names for that command.** The outcome word is
how the tier tells an answer from a broken adapter, and the set is shared across all six
commands so that one word means one thing: \`rejected\` is an install refusing bytes whose
digest did not match, and \`refused\` is a publish declining to commit a document while a
field needs attention. A word from outside the set is read as a broken adapter. A word from
inside it that belongs to another command is not a refusal either — the tier is looking for
the word that command is answered with.

**Exit 0 for both outcomes.** A rejection is an answer, not a failure of the command. A
non-zero exit, output that is not JSON, or no answer at all is treated as a broken adapter
and reported as "not determined" -- never as your host refusing. This matters most where it
is least obvious: a crashed installer that counted as a refusal would score a clean pass on
the two requirements that exist to make hosts fail closed.

Any command you omit is not graded, and the requirements behind it are reported as not
determined. That is not a pass.
`;

function abort(code, message) {
  writeAll(STDERR_FD, `${message}\n`);
  process.exit(code);
}

function doInit(directory) {
  if (!directory) abort(EXIT.usage, `init needs a directory.\n${USAGE}`);
  const target = resolve(directory);
  try {
    mkdirSync(target, { recursive: true });
    copyFileSync(PROBE, join(target, 'grout-host-probe.js'));
    writeFileSync(join(target, 'grout-host.json'), `${JSON.stringify(TEMPLATE, null, 2)}\n`);
    writeFileSync(join(target, 'README.md'), README);
  } catch (error) {
    abort(EXIT.environment, `Could not write into ${target}: ${String(error?.message ?? error)}`);
  }
  writeAll(
    STDOUT_FD,
    `Wrote grout-host-probe.js, grout-host.json and README.md into ${target}.\n\n` +
      `Next: serve the probe from your host, fill in grout-host.json, then run\n` +
      `  webnubs-host-conformance run ${join(directory, 'grout-host.json')}\n`,
  );
}

async function doRun(descriptorPath, values) {
  if (!descriptorPath) abort(EXIT.usage, `run needs a descriptor file.\n${USAGE}`);
  const path = resolve(descriptorPath);
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    abort(EXIT.usage, `Could not read ${path}: ${String(error?.message ?? error)}`);
  }
  const loaded = loadDescriptor(text, { path });
  if (!loaded.ok) abort(EXIT.usage, loaded.reason);

  const engines = [...new Set(values.engine?.length ? values.engine : ['chromium'])];
  for (const engine of engines) {
    if (!ENGINES[engine]) {
      abort(EXIT.usage, `Unknown engine "${engine}". Choose from: ${Object.keys(ENGINES).join(', ')}.`);
    }
  }

  const all = [];
  for (const engine of engines) {
    const browser = await ENGINES[engine].launch();
    try {
      const context = await browser.newContext();
      const results = await runHostSuite(context, loaded.descriptor);
      all.push(...results.map((result) => ({ ...result, engine })));
    } finally {
      await browser.close();
    }
  }

  const counts = { pass: 0, fail: 0, cantTell: 0 };
  for (const result of all) counts[result.outcome] += 1;

  writeFileSync(
    resolve(values.json ?? 'webnubs-host-conformance-results.json'),
    `${JSON.stringify({ host: loaded.descriptor.name, engines, results: all }, null, 2)}\n`,
  );

  for (const result of all.filter((r) => r.outcome === 'fail')) {
    writeAll(STDOUT_FD, `FAIL ${result.requirementId} [${result.engine}]\n  ${result.detail}\n\n`);
  }
  writeAll(
    STDOUT_FD,
    `${loaded.descriptor.name}: ${counts.pass} passed, ${counts.fail} failed, ` +
      `${counts.cantTell} NOT DETERMINED.\n` +
      (counts.cantTell > 0
        ? 'Not determined is not a pass: the tier could not observe those requirements.\n'
        : ''),
  );
  process.exit(counts.fail > 0 ? EXIT.violations : 0);
}

async function main() {
  const { values, positionals } = parseArgs({
    args: process.argv.slice(2),
    options: {
      json: { type: 'string' },
      engine: { type: 'string', multiple: true },
      help: { type: 'boolean', short: 'h' },
    },
    allowPositionals: true,
  });
  if (values.help) {
    writeAll(STDOUT_FD, `${USAGE}\n`);
    process.exit(0);
  }
  const [command, argument] = positionals;
  if (command === 'init') return doInit(argument);
  if (command === 'run') return await doRun(argument, values);
  abort(EXIT.usage, USAGE);
}

main().catch((error) => {
  writeAll(STDERR_FD, `webnubs-host-conformance: ${String(error?.stack ?? error)}\n`);
  process.exit(EXIT.internal);
});
