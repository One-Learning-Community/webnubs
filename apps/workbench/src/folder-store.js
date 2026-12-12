// The page's copy of the widget folder, kept in step with the disk.
//
// AN EDIT IS SAVED A MOMENT AFTER TYPING STOPS, ONE FILE AT A TIME, against the hash of the
// text the page last knew was on disk. The server refuses a save whose base moved, and then
// the disk's text replaces the page's: the files are the source of truth, and a save in another
// editor is never overwritten. The page says so in `notice`.
//
// A FILE THAT IS NOT VALID JSON ON DISK IS NOT WRITTEN OVER: someone is half way through
// editing it somewhere else.
//
// The transport is the server's three routes; a fake one makes this testable under Node.

import { reactive } from 'vue';

/**
 * @typedef {{text: string, hash: string}} FileState
 * @typedef {{
 *   name: string,
 *   files: Record<string, FileState>,
 *   problems: Record<string, string>,
 *   checks: {schema: Array<{file: string, pointer: string, text: string}>, examples: Record<string, Array<{file: string, pointer: string, text: string}>>},
 *   module: {path: string, integrity: string, title: string} | null,
 *   buildError: string | null,
 * }} Snapshot
 * @typedef {{
 *   get: () => Promise<Snapshot>,
 *   put: (path: string, text: string, baseHash: string | null) => Promise<{ok: true, hash: string} | {ok: false, reason: string, current?: FileState | null}>,
 *   remove: (path: string, baseHash: string) => Promise<{ok: boolean, reason?: string}>,
 * }} Transport
 */

/** The message for an edit the disk overtook. */
const overtaken = (path) => `${path} changed on disk; your last edit was not saved.`;

/**
 * @param {{transport: Transport, delay?: number}} options
 */
export function createFolder({ transport, delay = 300 }) {
  const state = reactive({
    ready: false,
    name: '',
    /** @type {Record<string, FileState>} */
    files: {},
    /** @type {Record<string, string>} */
    problems: {},
    checks: { schema: [], examples: {} },
    /** @type {Snapshot['module']} */
    module: null,
    /** @type {string | null} */
    buildError: null,
    notice: '',
  });

  /** Edits not yet saved: the hash each started from, and its timer. */
  const pending = new Map();
  /** Files with a save in flight. */
  const inFlight = new Set();
  /** The text of each file's latest save, so the watcher's echo of it is known as the page's own. */
  const sent = new Map();

  /**
   * Take a snapshot from the server: on load, and on every change on disk.
   *
   * @param {Snapshot} snapshot
   */
  function apply(snapshot) {
    state.name = snapshot.name;
    state.problems = snapshot.problems;
    state.checks = snapshot.checks;
    state.module = snapshot.module;
    state.buildError = snapshot.buildError;
    const files = { ...snapshot.files };
    for (const [path, edit] of pending) {
      const disk = snapshot.files[path];
      if (disk !== undefined && disk.text === sent.get(path)) {
        // The page's own save, seen by the watcher before the server's reply arrived: the
        // waiting edit now builds on it.
        edit.baseHash = disk.hash;
        files[path] = { text: state.files[path]?.text ?? disk.text, hash: disk.hash };
      } else if (disk?.hash === edit.baseHash) {
        // The disk is still what the edit started from: keep the page's text.
        files[path] = { text: state.files[path]?.text ?? disk.text, hash: disk.hash };
      } else {
        clearTimeout(edit.timer);
        pending.delete(path);
        state.notice = overtaken(path);
      }
    }
    state.files = files;
    state.ready = true;
  }

  async function load() {
    apply(await transport.get());
  }

  /** Save one file's waiting edit. */
  async function flush(path) {
    const edit = pending.get(path);
    if (edit === undefined) return;
    if (inFlight.has(path)) {
      edit.timer = setTimeout(() => flush(path), delay);
      return;
    }
    pending.delete(path);
    const text = state.files[path].text;
    sent.set(path, text);
    inFlight.add(path);
    try {
      const result = await transport.put(path, text, edit.baseHash);
      if (result.ok) {
        const now = state.files[path];
        // A later edit may have been typed while this one was in flight; it keeps its text
        // and saves against the hash this save returned.
        state.files[path] = { text: now?.text ?? text, hash: result.hash };
        const next = pending.get(path);
        if (next !== undefined) next.baseHash = result.hash;
      } else if (result.reason === 'conflict') {
        clearTimeout(pending.get(path)?.timer);
        pending.delete(path);
        if (result.current) state.files[path] = result.current;
        else delete state.files[path];
        state.notice = overtaken(path);
      } else {
        state.notice = `${path} could not be saved (${result.reason}).`;
      }
    } finally {
      inFlight.delete(path);
    }
  }

  /**
   * Change a file's text; it is saved a moment after the last change.
   *
   * @param {string} path
   * @param {string} text
   */
  function write(path, text) {
    if (state.problems[path] !== undefined) {
      state.notice = `${path} isn't valid JSON on disk. Fix it in your editor first; the workbench won't write over it.`;
      return;
    }
    const known = state.files[path];
    if (known === undefined) throw new Error(`${path} is not in the folder; create it first.`);
    const edit = pending.get(path) ?? { baseHash: known.hash, timer: undefined };
    clearTimeout(edit.timer);
    edit.timer = setTimeout(() => flush(path), delay);
    pending.set(path, edit);
    state.files[path] = { text, hash: known.hash };
  }

  /**
   * Create a file that does not exist yet, now.
   *
   * @param {string} path
   * @param {string} text
   * @returns {Promise<boolean>} Whether it was created.
   */
  async function create(path, text) {
    const result = await transport.put(path, text, null);
    if (result.ok) {
      state.files[path] = { text, hash: result.hash };
      return true;
    }
    state.notice =
      result.reason === 'conflict' ? `${path} already exists.` : `${path} could not be created.`;
    return false;
  }

  /**
   * Delete a file (an example), now.
   *
   * @param {string} path
   * @returns {Promise<boolean>}
   */
  async function remove(path) {
    const known = state.files[path];
    if (known === undefined) return false;
    clearTimeout(pending.get(path)?.timer);
    pending.delete(path);
    const result = await transport.remove(path, known.hash);
    if (result.ok) {
      delete state.files[path];
      return true;
    }
    state.notice = `${path} changed on disk, so it was not deleted.`;
    return false;
  }

  const dismiss = () => {
    state.notice = '';
  };

  return { state, load, apply, write, create, remove, dismiss };
}

/** The transport the page uses: the workbench server's routes. */
export const httpTransport = {
  async get() {
    const response = await fetch('/__workbench/folder');
    return response.json();
  },
  async put(path, text, baseHash) {
    const response = await fetch(`/__workbench/file?path=${encodeURIComponent(path)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, baseHash }),
    });
    return response.json();
  },
  async remove(path, baseHash) {
    const query = `path=${encodeURIComponent(path)}&base=${encodeURIComponent(baseHash)}`;
    const response = await fetch(`/__workbench/file?${query}`, { method: 'DELETE' });
    return response.json();
  },
};
