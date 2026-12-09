// The form schema install gate's transport: grout-host's FormSchemaGate runs this with node.
//
//   node scripts/check-form-schema.mjs <absolute path to @webnubs/form-schema/src/verify.js>
//   stdin:  a JSON array of { label, text }, one per form-schema.json, `text` the exact bytes
//   stdout: a JSON array of { label, ok, configVersion, problems: [{ rule, path, message }] }
//
// WHERE THE RULES LIVE, AND WHY ONLY THERE. Every install rule for a form schema runs in
// `verifyFormSchema` from the workspace's @webnubs/form-schema:
//   - a total key walk refusing $dynamicRef/$dynamicAnchor (FORM-019) and pattern /
//     patternProperties (FORM-041) at any depth;
//   - the meta-schema, covering the configVersion stamp (FORM-004), the closed section 8.1
//     format set (FORM-020) and the x-grout vocabulary (FORM-006);
//   - an Ajv 2020-12 strict compile (FORM-005).
// It is the tested reference gate, and its walk cannot miss an applicator position. A PHP copy
// would be a second implementation of the same rules to keep in step. So this script DECIDES
// NOTHING: it parses each document, calls that function, and labels each problem it reports
// with the FORM rule it belongs to. The PHP side transports bytes and formats the refusal.
//
// WHAT IT NEVER DOES. It never runs a document's regular expression against any input (the
// gate compiles schemas; nothing here validates data against one), touches no network and
// writes no file. Its only output is stdout, and diagnostics go to stderr.
//
// Plain ESM with no dependencies of its own: the verifier is imported by file URL, so Ajv
// resolves from the form-schema package's own node_modules.

import { pathToFileURL } from 'node:url';

// Ajv reports strict-mode warnings through console. Keep stdout for the verdicts alone.
console.log = console.info = console.warn = console.debug = console.error;

function fail(reason) {
  process.stderr.write(`check-form-schema: ${reason}\n`);
  process.exitCode = 1;
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * The FORM rule a verifyFormSchema problem belongs to. The FIRST matching row wins.
 *
 * @param {{instancePath: string, message: string}} problem
 * @returns {string}
 */
function ruleFor(problem) {
  const { instancePath: path, message } = problem;
  const named = /\((FORM-\d{3})\)/.exec(message);
  if (named) return named[1]; // the walk's FORM-019 / FORM-041, the compile stage's FORM-005
  if (path.split('/').at(-1) === 'format') return 'FORM-020';
  if (path === '/configVersion' || (path === '' && message.includes("'configVersion'"))) return 'FORM-004';
  if (path.includes('/x-grout')) return 'FORM-006';
  // The meta-schema's only `not` clause is the dynamic-keyword one.
  if (message === 'must NOT be valid') return 'FORM-019';
  return 'FORM-005';
}

async function main() {
  const verifierPath = process.argv[2];
  if (!verifierPath) return fail('pass the absolute path of @webnubs/form-schema/src/verify.js');

  let verifyFormSchema;
  try {
    ({ verifyFormSchema } = await import(pathToFileURL(verifierPath).href));
  } catch (error) {
    return fail(`could not import ${verifierPath}: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (typeof verifyFormSchema !== 'function') return fail(`${verifierPath} exports no verifyFormSchema`);

  let items;
  try {
    items = JSON.parse(await readStdin());
  } catch (error) {
    return fail(`stdin is not JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (
    !Array.isArray(items) ||
    !items.every((item) => item !== null && typeof item === 'object' && typeof item.label === 'string' && typeof item.text === 'string')
  ) {
    return fail('stdin must be a JSON array of { label: string, text: string }');
  }

  const verdicts = items.map(({ label, text }) => {
    let document;
    try {
      document = JSON.parse(text);
    } catch (error) {
      return {
        label,
        ok: false,
        configVersion: null,
        problems: [{ rule: 'FORM-005', path: '', message: `not valid JSON: ${error instanceof Error ? error.message : String(error)}` }],
      };
    }

    const verdict = verifyFormSchema(document);
    if (verdict.ok) return { label, ok: true, configVersion: document.configVersion, problems: [] };

    const labelled = verdict.problems.map((problem) => ({
      rule: ruleFor(problem),
      path: problem.instancePath,
      message: problem.message,
      notClause: problem.message === 'must NOT be valid',
    }));
    // Ajv's `must NOT be valid` says what the walk's FORM-019 line already says, less legibly.
    const walkReported019 = labelled.some((p) => p.rule === 'FORM-019' && !p.notClause);
    const problems = labelled
      .filter((p) => !(p.notClause && walkReported019))
      .map(({ rule, path, message }) => ({ rule, path, message }));

    return { label, ok: false, configVersion: null, problems };
  });

  process.stdout.write(JSON.stringify(verdicts));
}

await main();
