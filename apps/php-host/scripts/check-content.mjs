// The author page's server-side check: grout-host's ContentCheck runs this with node before any
// save is written.
//
//   node scripts/check-content.mjs <absolute path to @webnubs/content-validate/src/index.js>
//                                  <absolute path to @webnubs/studio-editor/src/needs-attention.js>
//   stdin:  {"config": <the edited config>, "schemaText": "<the form schema's exact bytes>"}
//   stdout: {"needsAttention": [{pointer}], "valid": bool, "errors": [{pointer, keyword, message}]}
//
// WHY NODE, AND WHY THESE TWO FUNCTIONS. FORM-026 requires the same verdict at author time and
// at render time, and the browser reaches its verdict with `@webnubs/content-validate`. A PHP
// JSON-Schema validator would be a second validator and, sooner or later, a second verdict. So
// the server calls the SAME module, by path: `validate(config, schema, {metadata: undefined})`,
// exactly the call the page's validation seam and its preview make (this host keeps no envelope
// metadata). And a client gate alone is not a gate: MIGRATE-044's needs-attention question is
// asked again here with the studio's own `deriveNeedsAttention`, the function FormRoot asks it with.
//
// IT DECIDES NOTHING. It parses the schema from the bytes PHP verified against the install
// record, calls the two functions, and reports what they said. Exit 0 for every verdict; non-zero
// only when it could not run (stdin not JSON, a module that would not import). The PHP side
// fails closed on anything else. Diagnostics go to stderr; stdout carries the verdict alone.

import { pathToFileURL } from 'node:url';

console.log = console.info = console.warn = console.debug = console.error;

function fail(reason) {
  process.stderr.write(`check-content: ${reason}\n`);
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
  const [validatePath, needsAttentionPath] = process.argv.slice(2);
  if (!validatePath || !needsAttentionPath) {
    return fail('pass the absolute paths of content-validate/src/index.js and studio-editor/src/needs-attention.js');
  }

  let validate;
  let deriveNeedsAttention;
  try {
    validate = await load(validatePath, 'validate');
    deriveNeedsAttention = await load(needsAttentionPath, 'deriveNeedsAttention');
  } catch (error) {
    return fail(`could not import: ${error instanceof Error ? error.message : String(error)}`);
  }

  let input;
  let schema;
  try {
    input = JSON.parse(await readStdin());
    schema = JSON.parse(input.schemaText);
  } catch (error) {
    return fail(`stdin is not {config, schemaText}: ${error instanceof Error ? error.message : String(error)}`);
  }

  const needsAttention = deriveNeedsAttention(input.config, schema).map((entry) => ({ pointer: entry.pointer }));
  const verdict = validate(input.config, schema, { metadata: undefined });
  const errors = verdict.errors.map((error) => ({
    pointer: error.instancePath,
    keyword: error.keyword,
    message: error.message,
  }));

  process.stdout.write(JSON.stringify({ needsAttention, valid: verdict.valid, errors }));
}

await main();
