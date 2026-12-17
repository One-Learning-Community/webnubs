// `grout-authoring` is this application's conformance surface, and the only one it has: a
// conformance tier spawns it, writes a JSON request on its stdin, and learns nothing about
// this repository except what comes back on stdout. So every case here drives the REAL bin
// with `execFile` and imports nothing from `../src/` — importing `openContent` to check the
// bin would assert that a function this file already trusts still returns what it returns,
// and would say nothing about whether a host can spawn the command at all.
//
// TWO PROPERTIES ARE LOAD-BEARING AND BOTH LOOK LIKE MISTAKES TO SOMEBODY TIDYING UP.
//
// A REFUSAL EXITS 0. MIGRATE-044 makes refusing the CORRECT behaviour while a field needs
// attention, so a non-zero exit would have the tier read a conformant host as a broken
// adapter and score "not determined" on the requirement the refusal satisfies. That is a
// clean escape from the publish gate produced entirely by an exit code, which is why the
// `refused` case asserts the exit status explicitly rather than only the JSON.
//
// THE REQUEST CARRIES DOCUMENTS, NOT REVISION NUMBERS. MIGRATE-013 makes the declared
// revision the ENTRY's `configVersion` and MIGRATE-014 makes the target the SCHEMA's. A
// request that supplied either would be handing the subject the thing under test, so the
// `open` cases assert that the two numbers that come back are the two that were written in
// two different documents.
//
// IT DRIVES THE REAL FIXTURE WIDGET, on `open-and-publish.test.js`'s argument: it is a
// vendor's artifact with four schema revisions and content authored at each one, and a
// schema written here to make a test pass would have deleted the thing being demonstrated.
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const CLI = resolve(HERE, '../bin/cli.js');
const FIXTURE = resolve(HERE, '../../../packages/migrate/test/fixtures/widget');

/** @param {string} path @returns {object} */
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

const SCHEMA_V2 = readJson(join(FIXTURE, 'schemas/v2.form-schema.json'));
const SCHEMA_V4 = readJson(join(FIXTURE, 'schemas/v4.form-schema.json'));
const CONTENT_V1 = readJson(join(FIXTURE, 'content/v1.json'));
const ATTENDED_V4 = readJson(join(FIXTURE, 'content/attended-v4.json'));

const WIDGET_ID = 'prompt-card-1';

// The records travel as a module URL because a record carries a `migrate` FUNCTION by
// specification and a function does not survive `JSON.stringify`. This is a `data:` module
// re-exporting the fixture's records under the binding the protocol names, which is the same
// mechanism the conformance corpus uses — and it keeps this file's own import list free of
// the fixture's code, so nothing here can accidentally grade an in-process call.
const RECORDS_MODULE = `data:text/javascript;base64,${Buffer.from(
  `export { migrations as records } from ${JSON.stringify(
    pathToFileURL(join(FIXTURE, 'migrations.js')).href,
  )};`,
).toString('base64')}`;

/**
 * @param {unknown} config
 * @param {number} configVersion
 * @returns {object} An envelope holding one widget entry.
 */
function envelopeAt(config, configVersion) {
  return {
    schemaVersion: 1,
    contentInstanceId: 'grout-authoring-cli-test',
    widgets: [{ widgetId: WIDGET_ID, config, configVersion }],
  };
}

/**
 * Drive the real bin and return both the exit status and the parsed answer.
 *
 * The status is returned rather than asserted inside, because the whole point of several
 * cases below is WHICH status a particular answer comes back with.
 *
 * @param {unknown} request
 * @returns {Promise<{code: number, stderr: string, response: object}>}
 */
async function call(request) {
  const child = execFile(process.execPath, [CLI]);
  child.stdin.end(JSON.stringify(request));
  return new Promise((resolve_, reject) => {
    let out = '';
    let err = '';
    child.stdout.on('data', (c) => (out += c));
    child.stderr.on('data', (c) => (err += c));
    child.on('close', (code) => {
      if (code !== 0) return resolve_({ code, stderr: err, response: {} });
      try {
        resolve_({ code, stderr: err, response: JSON.parse(out) });
      } catch (error) {
        reject(new Error(`exit 0 but stdout was not JSON: ${String(error)}\n${out}\n${err}`));
      }
    });
  });
}

/**
 * Drive the real bin and return the RAW stdout text beside the exit status.
 *
 * `call` above parses and throws the text away, and review finding CR-05 is a BYTE COUNT
 * rather than a shape: an answer the pipe truncated is both a parse error and a short
 * length, and the large-answer case below asserts the length as a number.
 *
 * @param {unknown} request
 * @returns {Promise<{code: number, stderr: string, stdout: string}>}
 */
async function callRaw(request) {
  const child = execFile(process.execPath, [CLI], { maxBuffer: 64 * 1024 * 1024 });
  child.stdin.end(JSON.stringify(request));
  return new Promise((resolve_) => {
    let out = '';
    let err = '';
    child.stdout.on('data', (c) => (out += c));
    child.stderr.on('data', (c) => (err += c));
    child.on('close', (code) => resolve_({ code, stderr: err, stdout: out }));
  });
}

/**
 * @param {string} stdin Raw bytes, not necessarily JSON.
 * @param {string[]} argv
 * @returns {Promise<{code: number, stderr: string}>}
 */
async function attempt(stdin, argv = []) {
  const child = execFile(process.execPath, [CLI, ...argv]);
  child.stdin.end(stdin);
  return new Promise((resolve_) => {
    let err = '';
    child.stderr.on('data', (c) => (err += c));
    child.on('close', (code) => resolve_({ code, stderr: err }));
  });
}

describe('grout-authoring — open', () => {
  it('resolves both revisions from the two documents and runs the chain between them', async () => {
    const { code, response } = await call({
      ask: 'open',
      envelope: envelopeAt(CONTENT_V1, 1),
      formSchemas: { [WIDGET_ID]: SCHEMA_V2 },
      recordsModules: { [WIDGET_ID]: RECORDS_MODULE },
      widgetId: WIDGET_ID,
    });

    expect(code).toBe(0);
    expect(response.outcome).toBe('opened');

    // NEITHER NUMBER WAS IN THE REQUEST. `1` is the entry's `configVersion` (MIGRATE-013)
    // and `2` is the schema's (MIGRATE-014), and they were written in two different
    // documents by two different parties.
    expect(response.declaredVersion).toBe(1);
    expect(response.targetVersion).toBe(2);

    // A CHAIN RAN, and the evidence is in the config rather than in a count: revision 2
    // renames `heading` to `title`, so a host that resolved the window and applied nothing
    // comes back with the key it was handed.
    expect(response.config.title).toBe('Photosynthesis');
    expect(response.config.heading).toBeUndefined();
  });

  it('opens content that needs attention, and reports the holes without gating on them', async () => {
    const { code, response } = await call({
      ask: 'open',
      envelope: envelopeAt(CONTENT_V1, 1),
      formSchemas: { [WIDGET_ID]: SCHEMA_V4 },
      recordsModules: { [WIDGET_ID]: RECORDS_MODULE },
      widgetId: WIDGET_ID,
    });

    expect(code).toBe(0);
    // MIGRATE-045: opening MUST NOT be gated on a field needing attention, because opening
    // is how the hole gets filled. The config comes back, AND the holes are reported — a
    // host that returned one without the other fails this in one direction or the other.
    expect(response.outcome).toBe('opened');
    expect(response.config.title).toBe('Photosynthesis');
    expect(response.needsAttention.length).toBeGreaterThan(0);

    // MIGRATE-043's nested target, on real items rather than an empty array that would
    // report nothing: revision 4 adds a required defaultless `weight` inside each hint.
    expect(response.needsAttention.map((entry) => entry.pointer)).toContain('/hints/0/weight');
  });
});

describe('grout-authoring — needsAttention', () => {
  it('derives the holes against the target schema for the config it is handed', async () => {
    const { code, response } = await call({
      ask: 'needsAttention',
      envelope: envelopeAt(CONTENT_V1, 1),
      formSchemas: { [WIDGET_ID]: SCHEMA_V4 },
      widgetId: WIDGET_ID,
      config: { title: 'Photosynthesis', shuffle: false },
    });

    expect(code).toBe(0);
    expect(response.outcome).toBe('needsAttention');
    expect(response.fields.map((entry) => entry.pointer)).toStrictEqual(['/audience']);
  });

  it('reports nothing for a config with every required defaultless field filled in', async () => {
    const { code, response } = await call({
      ask: 'needsAttention',
      envelope: envelopeAt(ATTENDED_V4, 4),
      formSchemas: { [WIDGET_ID]: SCHEMA_V4 },
      widgetId: WIDGET_ID,
      config: ATTENDED_V4,
    });

    expect(code).toBe(0);
    expect(response.fields).toStrictEqual([]);
  });
});

describe('grout-authoring — publish', () => {
  it('REFUSES while a field needs attention, writes nothing, and STILL EXITS 0', async () => {
    const { code, response } = await call({
      ask: 'publish',
      envelope: envelopeAt(CONTENT_V1, 1),
      formSchemas: { [WIDGET_ID]: SCHEMA_V4 },
      widgetId: WIDGET_ID,
      config: { title: 'Photosynthesis', shuffle: false },
    });

    // THE EXIT STATUS IS THE ASSERTION THIS CASE EXISTS FOR. See the header.
    expect(code).toBe(0);
    expect(response.outcome).toBe('refused');
    expect(response.needsAttention.length).toBeGreaterThan(0);

    // MIGRATE-044: a refusal writes NOTHING. Not an unchanged envelope, not a draft — a
    // partial write on the refusal path is the mechanism by which a gate becomes advisory.
    expect(response.envelope).toBeNull();
  });

  it('publishes an attended config, moving the entry config and its revision together', async () => {
    const { code, response } = await call({
      ask: 'publish',
      envelope: envelopeAt(CONTENT_V1, 1),
      formSchemas: { [WIDGET_ID]: SCHEMA_V4 },
      widgetId: WIDGET_ID,
      config: ATTENDED_V4,
    });

    expect(code).toBe(0);
    expect(response.outcome).toBe('published');

    // ONE ENTRY, BOTH MEMBERS, ASSERTED TOGETHER. ENVELOPE-029 makes `configVersion` the
    // revision the entry's `config` was authored against; two assertions about two objects
    // are exactly what a transaction that had come apart would still satisfy.
    const entry = response.envelope.widgets.find((one) => one.widgetId === WIDGET_ID);
    expect(entry).toStrictEqual({
      widgetId: WIDGET_ID,
      config: ATTENDED_V4,
      configVersion: 4,
    });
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
  // A PUBLISH ANSWER ECHOES THE WHOLE ENVELOPE, which makes this the largest answer any
  // command in this repository gives and the one most certain to meet the buffer in
  // practice: a content instance with a Markdown body or inline data passes 64 KB without
  // anything unusual happening. When it does, `callAdapter` reads the truncation as a `json`
  // fault and every verdict in the family becomes cantTell — attributed to the host under
  // test rather than to the pipe that lost the bytes.
  //
  // 1 000 bytes is the control: it already worked and it must keep working.
  it.each([1000, 60_000, 200_000, 2_000_000])(
    'delivers a published envelope carrying %i bytes whole rather than losing it to the discarded write queue',
    async (size) => {
      // A long title on an attended config. The bytes ride in a field the schema allows
      // (FORM-055 refuses a key the schema forbids, which this once used), so this publishes
      // exactly as the case above does and comes back echoed at the size asked for.
      const config = { ...ATTENDED_V4, title: 'x'.repeat(size) };
      const { code, stdout, stderr } = await callRaw({
        ask: 'publish',
        envelope: envelopeAt(CONTENT_V1, 1),
        formSchemas: { [WIDGET_ID]: SCHEMA_V4 },
        widgetId: WIDGET_ID,
        config,
      });

      expect(code, stderr).toBe(0);
      const response = JSON.parse(stdout);
      expect(response.outcome).toBe('published');
      // The payload survived whole, which a truncation cannot fake.
      const entry = response.envelope.widgets.find((one) => one.widgetId === WIDGET_ID);
      expect(entry.config.title).toHaveLength(size);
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
});

describe('grout-authoring — adapter faults', () => {
  it('exits 2 with usage on stderr when stdin is not JSON', async () => {
    const { code, stderr } = await attempt('not json');

    expect(code).toBe(2);
    expect(stderr).toContain('grout-authoring');
    expect(stderr).toContain('stdin was not JSON');
  });

  it('exits 2 for --help', async () => {
    const { code, stderr } = await attempt('', ['--help']);

    expect(code).toBe(2);
    expect(stderr).toContain('Exit 0 for every answer, a refusal included');
  });

  // ── A BODY THAT PARSED AND IS NOT AN OBJECT (review finding WR-07) ──
  //
  // `JSON.parse` returns any JSON value, `null`, a number and a string included. Every read
  // in the bin goes through `readOwn` specifically because of that, and one did not: an
  // `Object.hasOwn` on the raw request threw `TypeError: Cannot convert undefined or null to
  // object` and ended the process with a stack on stderr.
  //
  // WHY A STACK IS THE WRONG ANSWER AND NOT MERELY AN UGLY ONE. The tier reads a crash as an
  // `exit` fault and reports the host as undeterminable — so a caller who sent a malformed
  // body is told this host cannot be graded, rather than that the body was wrong. Those are
  // different findings and only one of them is true. A body that is not an object is a BAD
  // REQUEST, which this command already has a vocabulary for: exit 2 with the usage text, the
  // same answer `stdin was not JSON` gets.
  it.each([
    ['null', 'null'],
    ['a number', '5'],
    ['a string', '"x"'],
  ])('answers a body that is %s as a bad request rather than dying on it', async (_label, body) => {
    const { code, stderr } = await attempt(body);

    expect(code).toBe(2);
    expect(stderr).toContain('grout-authoring');
    expect(stderr).toContain('stdin was not a JSON object');
    // THE POINT OF THE CASE, ASSERTED DIRECTLY. A stack here is the finding still live.
    expect(stderr).not.toContain('TypeError');
  });

  it('exits non-zero for an ask it does not implement — a fault, not an outcome', async () => {
    // The vocabulary is closed, and the alternative — answering something for an `ask` this
    // command does not implement — would have the tier grade a verdict nobody produced.
    const { code } = await call({ ask: 'reticulate' });

    expect(code).not.toBe(0);
  });
});
