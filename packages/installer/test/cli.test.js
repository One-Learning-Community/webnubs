// The CLI is this package's conformance surface: the tier reaches it as a subprocess and
// learns nothing else about it. The exit code contract is the load-bearing part — see
// packages/conformance/src/host-tier/adapter.js's header. A rejection EXITS 0 and says so
// in the JSON. An adapter that signalled refusal with a non-zero exit would be reported as
// a broken adapter and would score cantTell on the very requirements it implements.
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';

const CLI = fileURLToPath(new URL('../bin/cli.js', import.meta.url));
const run = promisify(execFile);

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

const bytes = new TextEncoder().encode('export const alpha = 1;\n');
const dataUrl = `data:text/javascript;base64,${Buffer.from(bytes).toString('base64')}`;
const good = `sha384-${createHash('sha384').update(bytes).digest('base64')}`;

describe('grout-install', () => {
  it('answers "installed" and exits 0 for a matching manifest', async () => {
    const response = await call({ modules: [{ id: 'alpha', url: dataUrl, integrity: good }] });
    expect(response.outcome).toBe('installed');
  });

  it('answers "rejected" and STILL EXITS 0 for a mismatch', async () => {
    const response = await call({
      modules: [{ id: 'alpha', url: dataUrl, integrity: 'sha384-d3Jvbmc=' }],
    });
    expect(response.outcome).toBe('rejected');
    expect(response.report).toContain('alpha');
  });

  it('answers "rejected" and exits 0 for an algorithm it does not implement', async () => {
    const response = await call({
      modules: [{ id: 'alpha', url: dataUrl, integrity: 'md5-YWJjZA==' }],
    });
    expect(response.outcome).toBe('rejected');
    expect(response.report).toContain('md5');
  });

  it('exits NON-ZERO when the request itself is not JSON, because that is an adapter fault', async () => {
    const child = execFile(process.execPath, [CLI]);
    child.stdin.end('{not json');
    const code = await new Promise((resolve) => child.on('close', resolve));
    expect(code).not.toBe(0);
  });

  it('prints usage to stderr and exits non-zero for --help', async () => {
    await expect(run(process.execPath, [CLI, '--help'])).rejects.toThrow();
  });
});
