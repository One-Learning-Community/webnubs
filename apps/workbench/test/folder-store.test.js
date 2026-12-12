// The page's copy of the widget folder. Edits are saved a moment after typing stops, one file
// at a time, each against the text it started from. The disk wins: a file changed elsewhere
// replaces the page's edit and the page says so. A file that is not valid JSON on disk is not
// written over.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFolder } from '../src/folder-store.js';

const snapshot = (files, extra = {}) => ({
  name: 'acme-w',
  files: Object.fromEntries(
    Object.entries(files).map(([path, text]) => [path, { text, hash: `h:${text}` }]),
  ),
  problems: {},
  checks: { schema: [], examples: {} },
  module: null,
  buildError: null,
  ...extra,
});

/** A transport that records each request and answers from a script. */
function fakeTransport(initial) {
  const puts = [];
  let answer = (path, text) => ({ ok: true, hash: `h:${text}` });
  return {
    puts,
    answerWith(fn) {
      answer = fn;
    },
    get: async () => initial,
    put: async (path, text, baseHash) => {
      puts.push({ path, text, baseHash });
      return answer(path, text, baseHash);
    },
    remove: async () => ({ ok: true }),
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

async function loaded(files, extra) {
  const transport = fakeTransport(snapshot(files, extra));
  const folder = createFolder({ transport, delay: 300 });
  await folder.load();
  return { folder, transport };
}

describe('the folder store', () => {
  it('saves each file once, with its last text, after typing stops', async () => {
    const { folder, transport } = await loaded({ 'a.json': '{}', 'b.json': '[]' });
    folder.write('a.json', '{"x":1}');
    folder.write('a.json', '{"x":2}');
    folder.write('b.json', '[1]');
    expect(transport.puts).toEqual([]);
    await vi.advanceTimersByTimeAsync(300);
    expect(transport.puts).toEqual([
      { path: 'a.json', text: '{"x":2}', baseHash: 'h:{}' },
      { path: 'b.json', text: '[1]', baseHash: 'h:[]' },
    ]);
  });

  it('saves the next edit against the hash the last save returned', async () => {
    const { folder, transport } = await loaded({ 'a.json': '{}' });
    folder.write('a.json', '{"x":1}');
    await vi.advanceTimersByTimeAsync(300);
    folder.write('a.json', '{"x":2}');
    await vi.advanceTimersByTimeAsync(300);
    expect(transport.puts.map((put) => put.baseHash)).toEqual(['h:{}', 'h:{"x":1}']);
  });

  it("takes the disk's text when a save is refused, and says so", async () => {
    const { folder, transport } = await loaded({ 'form-schema.json': '{}' });
    transport.answerWith(() => ({
      ok: false,
      reason: 'conflict',
      current: { text: '{"disk":true}', hash: 'h:disk' },
    }));
    folder.write('form-schema.json', '{"mine":true}');
    await vi.advanceTimersByTimeAsync(300);
    expect(folder.state.files['form-schema.json']).toEqual({
      text: '{"disk":true}',
      hash: 'h:disk',
    });
    expect(folder.state.notice).toBe(
      'form-schema.json changed on disk; your last edit was not saved.',
    );
  });

  it('does not write over a file that is not valid JSON on disk', async () => {
    const { folder, transport } = await loaded(
      { 'form-schema.json': '{' },
      { problems: { 'form-schema.json': "Can't read form-schema.json: Unexpected end" } },
    );
    folder.write('form-schema.json', '{}');
    await vi.advanceTimersByTimeAsync(300);
    expect(transport.puts).toEqual([]);
    expect(folder.state.notice).toMatch(/form-schema\.json isn't valid JSON on disk/);
  });

  it('takes a change from disk for a file with no edit waiting', async () => {
    const { folder } = await loaded({ 'a.json': '{}' });
    folder.apply(snapshot({ 'a.json': '{"y":1}' }));
    expect(folder.state.files['a.json'].text).toBe('{"y":1}');
    expect(folder.state.notice).toBe('');
  });

  it('drops a waiting edit when the disk moved under it, and says so', async () => {
    const { folder, transport } = await loaded({ 'a.json': '{}' });
    folder.write('a.json', '{"mine":1}');
    folder.apply(snapshot({ 'a.json': '{"disk":1}' }));
    await vi.advanceTimersByTimeAsync(300);
    expect(transport.puts).toEqual([]);
    expect(folder.state.files['a.json'].text).toBe('{"disk":1}');
    expect(folder.state.notice).toBe('a.json changed on disk; your last edit was not saved.');
  });

  it("keeps a waiting edit when the disk's push is the page's own last save", async () => {
    const { folder } = await loaded({ 'a.json': '{}' });
    folder.write('a.json', '{"mine":1}');
    folder.apply(snapshot({ 'a.json': '{}' }));
    expect(folder.state.files['a.json'].text).toBe('{"mine":1}');
  });

  it('knows the echo of its own save, even when it arrives before the reply', async () => {
    const { folder, transport } = await loaded({ 'a.json': '{}' });
    let reply;
    transport.put = async (path, text, baseHash) => {
      transport.puts.push({ path, text, baseHash });
      return new Promise((resolve) => {
        reply = () => resolve({ ok: true, hash: `h:${text}` });
      });
    };
    folder.write('a.json', '{"one":1}');
    await vi.advanceTimersByTimeAsync(300);
    folder.write('a.json', '{"two":2}');
    // The watcher's push of the first save lands before the server's reply to it.
    folder.apply(snapshot({ 'a.json': '{"one":1}' }));
    reply();
    await vi.advanceTimersByTimeAsync(300);
    reply();
    await vi.advanceTimersByTimeAsync(0);
    expect(folder.state.notice).toBe('');
    expect(transport.puts.map(({ text, baseHash }) => [text, baseHash])).toEqual([
      ['{"one":1}', 'h:{}'],
      ['{"two":2}', 'h:{"one":1}'],
    ]);
    expect(folder.state.files['a.json'].text).toBe('{"two":2}');
  });

  it('neither shows old text nor drops an edit when the echo of save 1 lands after save 2 starts', async () => {
    const { folder, transport } = await loaded({ 'a.json': '{}' });
    const replies = [];
    transport.put = async (path, text, baseHash) => {
      transport.puts.push({ path, text, baseHash });
      return new Promise((resolve) => replies.push(() => resolve({ ok: true, hash: `h:${text}` })));
    };
    folder.write('a.json', '{"one":1}');
    await vi.advanceTimersByTimeAsync(300);
    replies[0]();
    await vi.advanceTimersByTimeAsync(0);
    folder.write('a.json', '{"two":2}');
    await vi.advanceTimersByTimeAsync(300);
    // Save 2 is in flight; the watcher's push of save 1 arrives late.
    folder.apply(snapshot({ 'a.json': '{"one":1}' }));
    expect(folder.state.files['a.json'].text).toBe('{"two":2}');
    replies[1]();
    await vi.advanceTimersByTimeAsync(0);
    expect(folder.state.files['a.json']).toEqual({ text: '{"two":2}', hash: 'h:{"two":2}' });
    // And once more after the reply, as a watcher that fires twice would.
    folder.apply(snapshot({ 'a.json': '{"one":1}' }));
    expect(folder.state.files['a.json'].text).toBe('{"two":2}');
    folder.write('a.json', '{"three":3}');
    await vi.advanceTimersByTimeAsync(300);
    expect(transport.puts.at(-1)).toEqual({
      path: 'a.json',
      text: '{"three":3}',
      baseHash: 'h:{"two":2}',
    });
    expect(folder.state.notice).toBe('');
  });

  it('still takes a change made elsewhere while a save was in flight', async () => {
    const { folder, transport } = await loaded({ 'a.json': '{}' });
    let reply;
    transport.put = async (path, text, baseHash) => {
      transport.puts.push({ path, text, baseHash });
      return new Promise((resolve) => {
        reply = () => resolve({ ok: true, hash: `h:${text}` });
      });
    };
    folder.write('a.json', '{"one":1}');
    await vi.advanceTimersByTimeAsync(300);
    folder.apply(snapshot({ 'a.json': '{"elsewhere":1}' }));
    reply();
    await vi.advanceTimersByTimeAsync(0);
    expect(folder.state.files['a.json'].text).toBe('{"elsewhere":1}');
  });

  it("keeps an edit the server couldn't receive, says so, and saves it when it's back", async () => {
    const { folder, transport } = await loaded({ 'a.json': '{}' });
    const answer = transport.put;
    let down = true;
    transport.put = async (...args) => {
      if (down) throw new TypeError('Failed to fetch');
      return answer(...args);
    };
    folder.write('a.json', '{"x":1}');
    await vi.advanceTimersByTimeAsync(300);
    expect(folder.state.notice).toBe(
      "Couldn't reach the workbench; your edit is kept and will be saved when it's back.",
    );
    expect(folder.state.files['a.json'].text).toBe('{"x":1}');
    down = false;
    await vi.advanceTimersByTimeAsync(5000);
    expect(transport.puts).toEqual([{ path: 'a.json', text: '{"x":1}', baseHash: 'h:{}' }]);
    expect(folder.state.files['a.json']).toEqual({ text: '{"x":1}', hash: 'h:{"x":1}' });
    expect(folder.state.notice).toBe('');
  });

  it('creates a file against no base, and deletes against its hash', async () => {
    const { folder, transport } = await loaded({ 'examples/a.json': '{}' });
    const removed = vi.spyOn(transport, 'remove');
    await folder.create('examples/b.json', '{"label":"B"}');
    expect(transport.puts.at(-1)).toEqual({
      path: 'examples/b.json',
      text: '{"label":"B"}',
      baseHash: null,
    });
    expect(folder.state.files['examples/b.json'].text).toBe('{"label":"B"}');
    await folder.remove('examples/a.json');
    expect(removed).toHaveBeenCalledWith('examples/a.json', 'h:{}');
    expect(folder.state.files['examples/a.json']).toBeUndefined();
  });
});
