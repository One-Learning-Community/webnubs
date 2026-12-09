// Mirrors test/readme-cli-contract.test.js, which exists because a documented command that
// does not run is worse than an undocumented one: a third party types it, it fails, and the
// artifact's credibility goes with it. The same rule applies to the host tier's binary, and
// more sharply -- its whole audience is people outside this repository.
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { HOST_EMITTABLE_REQUIREMENTS, HOST_RESULT_COUNT } from '../src/host-tier/index.js';
import { OUTCOMES } from '../src/host-tier/adapter.js';
import { COMMANDS } from '../src/host-tier/descriptor.js';

const CLI = fileURLToPath(new URL('../bin/host-cli.js', import.meta.url));
const run = promisify(execFile);

/**
 * The generated README, written into a temporary directory the way a third party gets it.
 *
 * @returns {Promise<string>}
 */
async function generatedReadme() {
  const dir = mkdtempSync(join(tmpdir(), 'grout-host-'));
  await run(process.execPath, [CLI, 'init', dir]);
  return readFileSync(join(dir, 'README.md'), 'utf8');
}

/**
 * The outcome names the README documents as answers, read from where it documents them.
 *
 * NOT A SUBSTRING SCAN OF THE WHOLE DOCUMENT, and the difference was measured rather than
 * argued. `records`, `valid`, `opened`, `published` and `rendered` are ordinary English
 * words, and the README uses several of them as prose — "it carries the widget's migration
 * records". A scan for the bare word therefore reports an outcome as documented on the
 * strength of a sentence that is not about the answer shape at all: deleting `records` from
 * the response column left a scan of this kind green. The position is what carries the
 * meaning, so the position is what is read — the Response column writes every answer as
 * `{"outcome":"..."}`, which is also the one place an adapter author looks for it.
 *
 * @param {string} readme
 * @returns {Set<string>}
 */
const outcomesDocumentedIn = (readme) =>
  new Set([...readme.matchAll(/"outcome":\s*"([A-Za-z]+)"/g)].map(([, name]) => name));

/**
 * The command names the README documents, read from the Command column of its table.
 *
 * Positional for the same reason, and with a second one of its own: `render` is a substring
 * of `rendered` and `install` of `installed`, so a bare-word scan would report the command
 * `render` as documented on the strength of an outcome name three rows away.
 *
 * @param {string} readme
 * @returns {Set<string>}
 */
const commandsDocumentedIn = (readme) =>
  new Set([...readme.matchAll(/^\|\s*`([A-Za-z]+)`\s*\|/gm)].map(([, name]) => name));

describe('webnubs-host-conformance', () => {
  it('emits exactly 72 identifiers across all its assertions, with no duplicates', () => {
    const all = Object.values(HOST_EMITTABLE_REQUIREMENTS).flat();
    expect(all).toHaveLength(72);
    expect(new Set(all).size).toBe(72);
    // The declared count and the map must agree. HOST_RESULT_COUNT is a literal, so this
    // is a real comparison rather than a tautology — see its own doc comment.
    expect(HOST_RESULT_COUNT).toBe(all.length);
  });

  it('prints usage and exits 2 when given no arguments', async () => {
    await expect(run(process.execPath, [CLI])).rejects.toMatchObject({ code: 2 });
  });

  it('init writes the probe and a descriptor template into the named directory', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'grout-host-'));
    await run(process.execPath, [CLI, 'init', dir]);
    const written = readdirSync(dir);
    expect(written).toContain('grout-host-probe.js');
    expect(written).toContain('grout-host.json');
    const template = JSON.parse(readFileSync(join(dir, 'grout-host.json'), 'utf8'));
    expect(template.pageUrl).toContain('{case}');
  });

  it('the probe it writes is the probe this package ships, byte for byte', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'grout-host-'));
    await run(process.execPath, [CLI, 'init', dir]);
    const shipped = readFileSync(
      fileURLToPath(new URL('../fixtures/host-probe/grout-host-probe.js', import.meta.url)),
    );
    expect(readFileSync(join(dir, 'grout-host-probe.js')).equals(shipped)).toBe(true);
  });

  it('the README names the exit-code contract, which is the thing hosts get wrong', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'grout-host-'));
    await run(process.execPath, [CLI, 'init', dir]);
    const readme = readFileSync(join(dir, 'README.md'), 'utf8');
    expect(readme).toContain('Exit 0 for both outcomes');
    expect(readme).toContain('rejected');
    expect(readme).toContain('not determined');
  });

  it('the README names all four page cases the tier asks for', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'grout-host-'));
    await run(process.execPath, [CLI, 'init', dir]);
    const readme = readFileSync(join(dir, 'README.md'), 'utf8');
    for (const name of ['channel', 'state-budget', 'state-keying-a', 'state-keying-b']) {
      expect(readme).toContain(name);
    }
  });

  // THESE TWO CASES EXIST BECAUSE THE DOCUMENT FELL BEHIND THE VOCABULARY FOR A WHOLE
  // RELEASE. Five outcome names and three commands arrived across three successive additions while
  // the README still said `authoring` and `render` accepted no answer at all, and nothing
  // went red: the two cases above pin the exit-code contract and the four page-case names,
  // and nothing pinned the vocabulary. Both sets are IMPORTED rather than restated — a
  // restated list is a second copy of the contract, free to go stale in exactly the way the
  // README did, which is the failure being fixed rather than a second instance of it.

  it('the README names every outcome an adapter may report', async () => {
    const readme = await generatedReadme();
    // Three floors. An every-member check over an empty set passes perfectly and measures
    // nothing; so does one over a README that came back empty; and so does one whose reader
    // stopped matching, which is the failure a positional scan can have and a bare-word scan
    // cannot.
    expect(
      readme.length,
      'the generated README is empty, so this case measures nothing',
    ).toBeGreaterThan(0);
    expect(OUTCOMES.length, 'OUTCOMES is empty, so this case measures nothing').toBeGreaterThan(0);
    const documented = outcomesDocumentedIn(readme);
    expect(
      documented.size,
      'no `{"outcome":"..."}` answer was found anywhere in the generated README; the reader ' +
        'has stopped matching the document rather than the document having stopped naming ' +
        'the outcomes',
    ).toBeGreaterThan(0);
    const missing = OUTCOMES.filter((outcome) => !documented.has(outcome));
    expect(
      missing,
      `the generated README documents no answer carrying these outcomes: ${missing.join(', ')}. ` +
        `An adapter author reading their own README cannot discover an answer the tier ` +
        `accepts but the document omits`,
    ).toEqual([]);
  });

  it('the README names every command the descriptor declares', async () => {
    const readme = await generatedReadme();
    expect(
      readme.length,
      'the generated README is empty, so this case measures nothing',
    ).toBeGreaterThan(0);
    expect(COMMANDS.length, 'COMMANDS is empty, so this case measures nothing').toBeGreaterThan(0);
    const documented = commandsDocumentedIn(readme);
    expect(
      documented.size,
      'no command row was found in the generated README; the reader has stopped matching the ' +
        'table rather than the table having stopped naming the commands',
    ).toBeGreaterThan(0);
    const missing = COMMANDS.filter((command) => !documented.has(command));
    expect(
      missing,
      `the generated README's command table does not name these commands: ` +
        `${missing.join(', ')}. A command a host does not declare is not graded, and the ` +
        `requirements behind it come back as not determined`,
    ).toEqual([]);
  });

  it('refuses a descriptor that does not exist, with the path the operator typed', async () => {
    await expect(
      run(process.execPath, [CLI, 'run', '/nope/grout-host.json']),
    ).rejects.toMatchObject({ stderr: expect.stringContaining('/nope/grout-host.json') });
  });
});
