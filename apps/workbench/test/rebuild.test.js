// The widget is rebuilt when its source changes and installed for the page. A build that fails
// is reported and leaves the last good module where it was.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { startRebuild } from '../src/server/rebuild.mjs';
import { copyWidget } from './helpers/widget-copy.js';

const cleanups = [];
afterEach(async () => {
  while (cleanups.length > 0) await cleanups.pop()();
});

/** Resolve with the next value `register` is called back with. */
function nextEvent() {
  let settle;
  const promise = new Promise((resolve) => {
    settle = resolve;
  });
  return { promise, settle };
}

describe('startRebuild', () => {
  it('installs each good build, reports a broken one and keeps the last good module', async () => {
    const widget = copyWidget('true-false');
    const publicRoot = mkdtempSync(join(tmpdir(), 'workbench-public-'));
    cleanups.push(() => widget.remove());
    cleanups.push(() => rmSync(publicRoot, { recursive: true, force: true }));

    let installed = nextEvent();
    let failed = nextEvent();
    const rebuild = await startRebuild({
      root: widget.dir,
      publicRoot,
      onInstalled: (entry) => installed.settle(entry),
      onError: (text) => failed.settle(text),
    });
    cleanups.push(() => rebuild.close());

    const first = await installed.promise;
    // Each build at its own address, named by its digest: a page cannot redefine a custom
    // element, so a rebuild served at the old address would keep running the old class.
    expect(first.path).toMatch(/^widgets\/[0-9a-f]{12}\/webnubs-widget-true-false\.js$/);
    expect(first.path).toContain(first.integrity.slice('sha256-'.length, 'sha256-'.length + 12));
    expect(first.integrity).toMatch(/^sha256-[0-9a-f]{64}$/);
    const record = JSON.parse(readFileSync(join(publicRoot, 'install-record.json'), 'utf8'));
    expect(record.modules).toEqual([first]);

    const source = join(widget.dir, 'src/index.js');
    const good = readFileSync(source, 'utf8');
    installed = nextEvent();
    writeFileSync(source, `${good}\nexport const broken = ;\n`);
    const error = await failed.promise;
    expect(error).toMatch(/index\.js/);
    // Plain text for the page: no terminal colour codes.
    expect(error.includes(String.fromCharCode(27))).toBe(false);
    expect(readFileSync(join(publicRoot, first.path)).length).toBeGreaterThan(0);

    writeFileSync(source, `${good}\nexport const fixedAgain = 1;\n`);
    const second = await installed.promise;
    expect(second.integrity).not.toBe(first.integrity);
    expect(second.path).not.toBe(first.path);
  }, 120_000);
});
