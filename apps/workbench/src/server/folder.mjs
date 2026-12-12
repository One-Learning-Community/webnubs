// The widget folder's files, as the workbench server sees them.
//
// THE FILES ARE THE SOURCE OF TRUTH. The page edits a copy and sends each change back with the
// hash of the text it started from; a write whose base is no longer what is on disk is refused
// and the disk's text returned, so a save in another editor is never overwritten.
//
// ONLY THREE KINDS OF FILE ARE EVER WRITTEN: the form schema, an authoring locale and an
// example. Everything else in the folder (source, package.json, tests) is out of reach, and a
// path is matched whole against an allow-list rather than cleaned up, so `..` cannot slip in.

import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

import { checkCatalog, checkCatalogKeys, checkFormSchema } from '@webnubs/nub-kit/checks';
import { checkExample } from '@webnubs/nub-kit/examples';

import { plainMessage } from '../model/messages.js';

/** The files the workbench may write, matched against the whole relative path. */
export const ALLOWED =
  /^(form-schema\.json|tokens\.json|authoring\/[a-z]{2,3}(-[A-Za-z0-9]+)*\.json|examples\/[a-z0-9][a-z0-9-]*\.json)$/;

/** The files the workbench may delete: examples only. */
const DELETABLE = /^examples\/[a-z0-9][a-z0-9-]*\.json$/;

/** @param {string} text */
export const hashOf = (text) => createHash('sha256').update(text).digest('hex');

/** The allowed files that exist in `root`, relative, sorted. */
function presentFiles(root) {
  const list = (folder) =>
    existsSync(join(root, folder))
      ? readdirSync(join(root, folder)).map((name) => `${folder}/${name}`)
      : [];
  return ['form-schema.json', 'tokens.json', ...list('authoring'), ...list('examples')]
    .filter((path) => ALLOWED.test(path) && existsSync(join(root, path)))
    .sort();
}

/**
 * Every file the workbench edits, with a hash of each, and the ones that are not JSON.
 *
 * @param {string} root The widget folder.
 * @returns {{name: string, files: Record<string, {text: string, hash: string}>, problems: Record<string, string>}}
 */
export function readFolder(root) {
  const { name } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  /** @type {Record<string, {text: string, hash: string}>} */
  const files = {};
  /** @type {Record<string, string>} */
  const problems = {};
  for (const path of presentFiles(root)) {
    const text = readFileSync(join(root, path), 'utf8');
    files[path] = { text, hash: hashOf(text) };
    try {
      JSON.parse(text);
    } catch (error) {
      problems[path] = `Can't read ${path}: ${error instanceof Error ? error.message : error}`;
    }
  }
  return { name, files, problems };
}

/** The hash of what is on disk at `path`, or null when nothing is. */
const diskHash = (root, path) =>
  existsSync(join(root, path)) ? hashOf(readFileSync(join(root, path), 'utf8')) : null;

/**
 * Write one file, if `baseHash` is still what is on disk (`null`: create, only if absent).
 *
 * @param {string} root
 * @param {string} path Relative to `root`.
 * @param {string} text
 * @param {string | null} baseHash
 * @returns {{ok: true, hash: string} | {ok: false, reason: 'conflict', current: {text: string, hash: string} | null} | {ok: false, reason: 'not-allowed'}}
 */
export function writeFile(root, path, text, baseHash) {
  if (typeof path !== 'string' || !ALLOWED.test(path) || typeof text !== 'string') {
    return { ok: false, reason: 'not-allowed' };
  }
  const current = diskHash(root, path);
  if (current !== baseHash) {
    return {
      ok: false,
      reason: 'conflict',
      current:
        current === null ? null : { text: readFileSync(join(root, path), 'utf8'), hash: current },
    };
  }
  const target = join(root, path);
  mkdirSync(dirname(target), { recursive: true });
  // Written beside the target and renamed over it, so a watcher never sees half a file.
  const temporary = join(dirname(target), `.${path.split('/').at(-1)}.workbench-${process.pid}`);
  writeFileSync(temporary, text);
  renameSync(temporary, target);
  return { ok: true, hash: hashOf(text) };
}

/**
 * Delete an example, if `baseHash` is still what is on disk.
 *
 * @param {string} root
 * @param {string} path
 * @param {string} baseHash
 * @returns {{ok: true} | {ok: false, reason: 'conflict' | 'not-allowed'}}
 */
export function deleteFile(root, path, baseHash) {
  if (typeof path !== 'string' || !DELETABLE.test(path))
    return { ok: false, reason: 'not-allowed' };
  if (diskHash(root, path) !== baseHash) return { ok: false, reason: 'conflict' };
  rmSync(join(root, path));
  return { ok: true };
}

/** Parse a file in the folder, or undefined when it is missing or not JSON. */
function parsed(root, path) {
  try {
    return JSON.parse(readFileSync(join(root, path), 'utf8'));
  } catch {
    return undefined;
  }
}

/**
 * What the kit's checks say about the folder, in plain words: the form schema and its labels,
 * and each example by id. An example with nothing wrong is left out.
 *
 * @param {string} root
 * @returns {{schema: Array<{file: string, pointer: string, text: string}>, examples: Record<string, Array<{file: string, pointer: string, text: string}>>}}
 */
export function checkFolder(root) {
  const folder = readFolder(root);
  const schema = parsed(root, 'form-schema.json');
  if (schema === undefined) {
    return {
      schema: [
        {
          file: 'form-schema.json',
          pointer: '',
          text: folder.problems['form-schema.json'] ?? 'form-schema.json is missing.',
        },
      ],
      examples: {},
    };
  }

  const lines = [...checkFormSchema(schema)];
  for (const path of Object.keys(folder.files).filter((file) => file.startsWith('authoring/'))) {
    const catalog = parsed(root, path);
    if (catalog !== undefined) lines.push(...checkCatalog(catalog, path));
  }
  const english = parsed(root, 'authoring/en.json');
  if (english !== undefined) lines.push(...checkCatalogKeys(schema, english));

  /** @type {Record<string, Array<{file: string, pointer: string, text: string}>>} */
  const examples = {};
  for (const path of Object.keys(folder.files).filter((file) => file.startsWith('examples/'))) {
    const id = path.slice('examples/'.length, -'.json'.length);
    const example = parsed(root, path);
    const problems =
      example === undefined
        ? [`${path}: ${folder.problems[path] ?? 'cannot be read.'}`]
        : checkExample(example, schema, path, parsed(root, 'tokens.json') ?? {});
    if (problems.length > 0) examples[id] = problems.map(plainMessage);
  }

  return { schema: lines.map(plainMessage), examples };
}
