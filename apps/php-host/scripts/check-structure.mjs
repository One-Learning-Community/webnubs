// The composition page's structure check: grout-host's StructureCheck runs this with node on the
// WHOLE resulting widget list before any composition write, inside the write's transaction.
//
//   node scripts/check-structure.mjs <absolute path to @webnubs/content-validate/src/envelope-structure.js>
//                                    <absolute path to @webnubs/viewer/src/gating.js>
//   stdin:  {"widgets": [ ...the whole widget list, as it would be stored... ]}
//   stdout: {"faults": [{code, pointer, message}]}
//
// WHY NODE, AND WHY THESE TWO FUNCTIONS. One rule set, not two (the FORM-026 principle, applied
// to structure; quick task 260928-g4h, L1 and R5). `validateEnvelopeStructure` is the
// workspace's own cross-entry check (ENVELOPE-007, ENVELOPE-031, the one-level bound), and
// `checkGates` is the reference viewer's own gate grammar (ENVELOPE-035, CONTAINER-028), the
// function a learner's page refuses a gate with. A PHP copy of either would be a second verdict
// that drifts. The composer then refuses exactly what the learner page would refuse.
//
// The order of `faults`: every structure fault in the module's own order, then, for each entry
// whose `slots` is an array, in entry order, the first gate fault `checkGates` throws for it.
//
// IT DECIDES NOTHING. It reports what the two functions said. Exit 0 for every verdict; non-zero
// only when it could not run (a module that would not import, stdin not JSON, or a throw that is
// not one of checkGates' coded refusals). The PHP side fails closed on anything else.
// Diagnostics go to stderr; stdout carries the verdict alone.

import { pathToFileURL } from 'node:url';

console.log = console.info = console.warn = console.debug = console.error;

function fail(reason) {
  process.stderr.write(`check-structure: ${reason}\n`);
  process.exitCode = 1;
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

async function load(path, name) {
  const module = await import(pathToFileURL(path).href);
  if (typeof module[name] !== 'function') throw new Error(`${path} exports no ${name}`);
  return module[name];
}

async function main() {
  const [structurePath, gatingPath] = process.argv.slice(2);
  if (!structurePath || !gatingPath) {
    return fail('pass the absolute paths of content-validate/src/envelope-structure.js and viewer/src/gating.js');
  }

  let validateEnvelopeStructure;
  let checkGates;
  try {
    validateEnvelopeStructure = await load(structurePath, 'validateEnvelopeStructure');
    checkGates = await load(gatingPath, 'checkGates');
  } catch (error) {
    return fail(`could not import: ${error instanceof Error ? error.message : String(error)}`);
  }

  let widgets;
  try {
    const input = JSON.parse(await readStdin());
    widgets = input.widgets;
    if (!Array.isArray(widgets)) throw new Error('"widgets" is not an array');
  } catch (error) {
    return fail(`stdin is not {widgets: [...]}: ${error instanceof Error ? error.message : String(error)}`);
  }

  const faults = validateEnvelopeStructure({ widgets }).faults.map((fault) => ({
    code: fault.code,
    pointer: fault.pointer,
    message: fault.message,
  }));

  for (const [index, entry] of widgets.entries()) {
    if (!Array.isArray(entry?.slots)) continue;
    const slotIds = entry.slots.filter((slot) => typeof slot?.slotId === 'string').map((slot) => slot.slotId);
    try {
      checkGates({ containerWidgetId: String(entry.widgetId), slotIds, gates: entry.gates });
    } catch (error) {
      if (typeof error?.code !== 'string') throw error;
      faults.push({ code: error.code, pointer: `/widgets/${index}/gates`, message: String(error.message) });
    }
  }

  process.stdout.write(JSON.stringify({ faults }));
}

try {
  await main();
} catch (error) {
  fail(`could not check: ${error instanceof Error ? error.message : String(error)}`);
}
