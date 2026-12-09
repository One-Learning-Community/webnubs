// `grout-needs-attention` is this package's conformance surface: a host reaches it as a
// subprocess and learns nothing else about it. So this file drives the real bin with
// `execFile` and imports NOTHING from `src/` — importing the derivation to check the bin
// would assert that a function this file already trusts still returns what it returns, and
// would say nothing about whether a host can spawn the command at all.
//
// The exit-code contract is the load-bearing part. A config full of holes EXITS 0 and says
// so in the JSON; see `packages/conformance/src/host-tier/adapter.js`'s header. An adapter
// that signalled "fields need attention" with a non-zero exit would be reported as a broken
// adapter and would score cantTell on the very requirements it implements — MIGRATE-040 and
// MIGRATE-044, the two it exists to answer.
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const CLI = fileURLToPath(new URL('../bin/cli.js', import.meta.url));
const PACKAGES = fileURLToPath(new URL('../..', import.meta.url));

/**
 * Drive the real bin and return the parsed answer. Rejects on any non-zero exit, so a test
 * that expects an answer cannot silently pass against a command that died.
 *
 * @param {unknown} request
 * @returns {Promise<{outcome: string, fields: Array<object>}>}
 */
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
 * length, and the large-answer case below asserts the length as a number.
 *
 * @param {unknown} request
 * @returns {Promise<{stdout: string}>}
 */
async function callRaw(request) {
  const child = execFile(process.execPath, [CLI], { maxBuffer: 64 * 1024 * 1024 });
  child.stdin.end(JSON.stringify(request));
  return new Promise((resolve_, reject) => {
    let out = '';
    let err = '';
    child.stdout.on('data', (c) => (out += c));
    child.stderr.on('data', (c) => (err += c));
    child.on('close', (code) =>
      code === 0 ? resolve_({ stdout: out }) : reject(new Error(`exit ${code}: ${err}`)),
    );
  });
}

/**
 * Drive the bin and report how it exited, whatever that was.
 *
 * @param {string} stdin Raw bytes, not necessarily JSON.
 * @param {string[]} argv
 * @returns {Promise<{code: number, stderr: string}>}
 */
async function attempt(stdin, argv = []) {
  const child = execFile(process.execPath, [CLI, ...argv]);
  child.stdin.end(stdin);
  return new Promise((resolve) => {
    let err = '';
    child.stderr.on('data', (c) => (err += c));
    child.on('close', (code) => resolve({ code, stderr: err }));
  });
}

/** A field that is required, carries no `default`, and is therefore reportable. */
const HOLE = { type: 'string', 'x-grout': { label: 'promptCard.title.label', field: 'string' } };

const SCHEMA = Object.freeze({
  type: 'object',
  required: ['title'],
  properties: { title: HOLE, shuffle: { type: 'boolean' } },
});

describe('grout-needs-attention', () => {
  it('reports a required defaultless field that is absent, and exits 0', async () => {
    const response = await call({ ask: 'needsAttention', config: {}, formSchema: SCHEMA });

    expect(response.outcome).toBe('needsAttention');
    expect(response.fields).toHaveLength(1);
    expect(response.fields[0].pointer).toBe('/title');
    // The catalog key comes back UNRESOLVED — this command has no locale and no opinion
    // about display, and a resolved string would have to be re-derived when a preference
    // changed.
    expect(response.fields[0].labelKey).toBe('promptCard.title.label');
  });

  // MIGRATE-042, and the requirement most likely to be implemented as a one-character
  // shortcut. `!config.title` and `!('title' in config)` agree on almost every fixture
  // anybody writes and disagree on exactly these three values — the ones an author can see
  // filled in on screen and would be given nothing to do about.
  it.each([
    ['false', false],
    ['zero', 0],
    ['the empty string', ''],
  ])('treats %s as a VALUE and reports nothing', async (_label, value) => {
    const response = await call({
      ask: 'needsAttention',
      config: { title: value },
      formSchema: { type: 'object', required: ['title'], properties: { title: HOLE } },
    });

    expect(response.fields).toStrictEqual([]);
  });

  it('answers for a config that is not an object at all, reporting every top-level hole', async () => {
    // TOTAL, per `deriveNeedsAttention`'s own contract: every input returns a list and none
    // throws. A string config has no value anywhere, so every required defaultless
    // top-level field is honestly absent — and a field carrying a `default` still is not a
    // hole, because the schema says what it is.
    const response = await call({
      ask: 'needsAttention',
      config: 'not an object',
      formSchema: {
        type: 'object',
        required: ['title', 'shuffle'],
        properties: {
          title: HOLE,
          shuffle: { type: 'boolean', default: false },
          optional: { type: 'string' },
        },
      },
    });

    expect(response.outcome).toBe('needsAttention');
    expect(response.fields.map((entry) => entry.pointer)).toStrictEqual(['/title']);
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
  // AN ANSWER THIS SIZE IS NOT CONTRIVED HERE. A catalog key is a key and not a label, so
  // it travels unresolved and it travels once per hole; a content type with a few hundred
  // reportable fields and namespaced keys reaches six figures without anything unusual
  // happening. When it does, `callAdapter` reads the truncation as a `json` fault and every
  // verdict in the family becomes cantTell — attributed to the host, not to the pipe.
  //
  // THE SIZE IS BUILT FROM ONE REPEATED STRING AND A FIELD COUNT, so the payload is
  // predictable and the assertion below can name two numbers. 1 000 bytes is the control:
  // it already worked and it must keep working.
  it.each([1, 60, 200, 2_000])(
    'delivers an answer over %i holes whole rather than losing it to the discarded write queue',
    async (holes) => {
      const labelKey = `promptCard.${'x'.repeat(1000)}.label`;
      const required = [];
      const properties = {};
      for (let index = 0; index < holes; index += 1) {
        required.push(`hole${index}`);
        properties[`hole${index}`] = {
          type: 'string',
          'x-grout': { label: labelKey, field: 'string' },
        };
      }

      const { stdout } = await callRaw({
        ask: 'needsAttention',
        config: {},
        formSchema: { type: 'object', required, properties },
      });

      const response = JSON.parse(stdout);
      expect(response.outcome).toBe('needsAttention');
      // Every hole came back, which a truncation cannot fake.
      expect(response.fields).toHaveLength(holes);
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

  it('exits 2 with usage on stderr when stdin is not JSON', async () => {
    const { code, stderr } = await attempt('not json');

    expect(code).toBe(2);
    expect(stderr).toContain('grout-needs-attention');
    expect(stderr).toContain('stdin was not JSON');
  });

  it('exits 2 for --help', async () => {
    const { code, stderr } = await attempt('', ['--help']);

    expect(code).toBe(2);
    expect(stderr).toContain('Exit 0 however many fields come back');
  });
});

// ── THE CLOSURE WALK, AND WHY A TEST ASSERTS WHAT A FILE IMPORTS ──
//
// D-07 keeps the needs-attention derivation inside a Vue form editor on COST grounds rather
// than on principle, and the cost is only low while this bin's transitive closure stays a
// handful of plain-Node modules wide. RESEARCH measured that once, by running it. A
// measurement somebody took once is not a property of the repository.
//
// A Vue import would arrive the ordinary way: somebody adds a convenience import to
// `needs-attention.js` for the editor's benefit, and the bin inherits it silently. Nothing
// in this package's own tests would go red — the editor's tests run in a browser project
// where Vue resolves fine. What breaks is a host spawning this command under plain Node,
// and the failure surfaces to the conformance tier as a `spawn` fault, reported as "not
// determined" and BLAMED ON THE HOST UNDER TEST. That is the hardest class of failure to
// attribute, which is why it is worth a walk rather than a comment.
//
// The walk follows relative specifiers by path and workspace `@webnubs/*` specifiers
// through the target package's `exports` map, and stops at Node built-ins. It fails if it
// visits ZERO files: a walk that resolved nothing and reported green is the same defect
// class the citation checker's floor exists to catch, and it is the failure mode a closure
// walk reaches first, because every assertion in it is inside a loop.

/** Static imports, re-exports, and dynamic imports with a literal specifier. */
const SPECIFIER_PATTERNS = [
  /(?:^|\n)\s*import\s+(?:[^'"]*?from\s*)?['"]([^'"]+)['"]/g,
  /(?:^|\n)\s*export\s+[^'"]*?\bfrom\s*['"]([^'"]+)['"]/g,
  /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
];

/**
 * Every workspace package name under `packages/`, mapped to its directory.
 *
 * Built by reading the directory rather than from a list written here, so a package added
 * later is resolvable without editing this file — the alternative is a walk that silently
 * stops at the first specifier nobody remembered to register.
 *
 * @returns {Map<string, string>}
 */
function workspacePackages() {
  const found = new Map();
  for (const entry of readdirSync(PACKAGES, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const manifest = resolve(PACKAGES, entry.name, 'package.json');
    if (!existsSync(manifest)) continue;
    const { name } = JSON.parse(readFileSync(manifest, 'utf8'));
    if (typeof name === 'string') found.set(name, resolve(PACKAGES, entry.name));
  }
  return found;
}

/**
 * Resolve one subpath through a package's `exports` map.
 *
 * @param {object} manifest
 * @param {string} subpath `.` or `./something`.
 * @returns {string | undefined} The package-relative target.
 */
function throughExports(manifest, subpath) {
  const target = manifest.exports?.[subpath];
  if (typeof target === 'string') return target;
  // Conditional exports, in the order Node would try them for this walk's environment.
  for (const condition of ['node', 'import', 'default']) {
    const candidate = target?.[condition];
    if (typeof candidate === 'string') return candidate;
  }
  return undefined;
}

/**
 * Walk the transitive import closure of one entry file.
 *
 * @param {string} entry An absolute path.
 * @returns {{files: string[], specifiers: string[]}} Every file visited, and every
 *   specifier seen anywhere in the closure — including the ones the walk stopped at, so a
 *   banned name is caught whether or not it resolves to a file this walk can read.
 */
function closureOf(entry) {
  const packages = workspacePackages();
  const files = [];
  const specifiers = [];
  const queue = [entry];
  const seen = new Set();

  while (queue.length > 0) {
    const file = queue.shift();
    if (seen.has(file)) continue;
    seen.add(file);

    // A specifier that resolved to a path which is not on disk is a BROKEN WALK, not an
    // absent import. Reporting it as "nothing to visit" is how a walk quietly narrows to
    // one file and keeps passing.
    expect(existsSync(file), `closure member does not exist: ${file}`).toBe(true);
    files.push(file);

    const source = readFileSync(file, 'utf8');
    for (const pattern of SPECIFIER_PATTERNS) {
      pattern.lastIndex = 0;
      for (const [, specifier] of source.matchAll(pattern)) {
        specifiers.push(specifier);

        if (specifier.startsWith('node:')) continue;

        if (specifier.startsWith('.')) {
          queue.push(resolve(dirname(file), specifier));
          continue;
        }

        const scoped = specifier.match(/^(@[^/]+\/[^/]+)(\/.*)?$/);
        const name = scoped ? scoped[1] : specifier.split('/')[0];
        const directory = packages.get(name);
        // A bare specifier that is not a workspace package is an EXTERNAL dependency. The
        // walk stops rather than descending into `node_modules`, and the assertions below
        // run over `specifiers` precisely so that stopping does not mean not looking.
        if (directory === undefined) continue;

        const manifest = JSON.parse(readFileSync(resolve(directory, 'package.json'), 'utf8'));
        const target = throughExports(manifest, scoped?.[2] ? `.${scoped[2]}` : '.');
        expect(target, `no exports entry for ${specifier}`).toBeTruthy();
        queue.push(resolve(directory, target));
      }
    }
  }

  return { files, specifiers };
}

describe("the adapter CLI's transitive import closure", () => {
  const { files, specifiers } = closureOf(CLI);

  it('visits a non-empty closure, so a walk that resolved nothing is red rather than silent', () => {
    expect(files.length).toBeGreaterThan(0);
    // The entry itself, at minimum, plus the derivation it exists to expose.
    expect(files).toContain(CLI);
    expect(files.some((file) => file.endsWith('needs-attention.js'))).toBe(true);
  });

  it('reports how wide the closure is, so a later reader sees it narrow or widen', () => {
    // NOT a floor and not a ceiling — an exact count, deliberately. D-07's cost argument is
    // about this number, so a change to it is a change to the argument and should be read
    // rather than absorbed. The five: the bin, `src/needs-attention.js`, its two imports
    // (`src/adapt/builtins.js` and `src/schema/read.js`), and `@webnubs/form-schema`'s
    // `vocabulary.js`, which `builtins.js` reaches through that package's exports map.
    expect(files.length).toBe(5);
  });

  it('carries no .vue file and no vue specifier — a CLI needing a browser is one no host can spawn', () => {
    expect(files.filter((file) => extname(file) === '.vue')).toStrictEqual([]);
    expect(specifiers.filter((one) => one === 'vue' || one.startsWith('vue/'))).toStrictEqual([]);
  });
});
