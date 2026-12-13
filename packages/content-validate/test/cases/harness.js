// Reads the shared validation cases in `spec/cases/` and decides whether an
// implementation's verdict agrees with one. The rule is the one `spec/cases/README.md`
// states for implementers in any language:
//
//   1. `valid` matches;
//   2. the implementation's error pointers, reduced to the deepest (any pointer that is an
//      ancestor of another is dropped), equal the case's pointers as a set;
//   3. at each pointer, the protocol check names (settings) or fault codes (envelope)
//      equal the case's as a set.
//
// Order, repeats and message wording never count. Libraries disagree on wrapper errors,
// which is why only the deepest locations are compared.

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

/** The repository root, found from this file rather than from the process's cwd. */
export const REPO_ROOT = resolve(HERE, '../../../..');

/** The absolute path of `spec/cases`. Read by path: `spec/` is not a workspace package. */
export const CASES_ROOT = join(REPO_ROOT, 'spec', 'cases');

/** @typedef {'settings' | 'envelope' | 'form-schema'} CaseKind */

/**
 * Every case file of one kind, sorted by name, parsed.
 *
 * @param {CaseKind} kind
 * @returns {Array<{file: string, groups: Array<any>}>}
 */
export function readCaseFiles(kind) {
  const folder = join(CASES_ROOT, kind);
  return readdirSync(folder)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => ({
      file: `${kind}/${name}`,
      groups: JSON.parse(readFileSync(join(folder, name), 'utf8')),
    }));
}

/**
 * Whether `ancestor` is a strict ancestor of `pointer`.
 *
 * @param {string} ancestor
 * @param {string} pointer
 */
function isAncestor(ancestor, pointer) {
  if (ancestor === pointer) return false;
  return ancestor === '' || pointer.startsWith(`${ancestor}/`);
}

/**
 * The deepest pointers: every pointer that is not an ancestor of another.
 *
 * @param {Iterable<string>} pointers
 * @returns {Set<string>}
 */
export function deepest(pointers) {
  const all = [...new Set(pointers)];
  return new Set(all.filter((p) => !all.some((q) => isAncestor(p, q))));
}

/**
 * A case's expected errors as pointer → set of check names or fault codes.
 *
 * @param {Array<{pointer: string, check?: string, code?: string}>} errors
 * @returns {Map<string, Set<string>>}
 */
export function toExpectedMap(errors) {
  /** @type {Map<string, Set<string>>} */
  const out = new Map();
  for (const error of errors) {
    const names = out.get(error.pointer) ?? new Set();
    const name = error.check ?? error.code;
    if (name !== undefined) names.add(name);
    out.set(error.pointer, names);
  }
  return out;
}

/** @param {Set<string>} set */
const show = (set) => `[${[...set].sort().join(', ')}]`;

/**
 * Compare an implementation's errors with a case's, by the rule in the header.
 *
 * @param {Map<string, Set<string>>} actual Every pointer the implementation reported,
 *   ancestors included, each with the protocol check names or codes reported there.
 * @param {Map<string, Set<string>>} expected
 * @returns {{ok: boolean, detail: string}}
 */
export function agree(actual, expected) {
  const kept = deepest(actual.keys());
  for (const pointer of kept) {
    if (!expected.has(pointer)) {
      return { ok: false, detail: `reported at "${pointer}", which the case does not expect` };
    }
  }
  for (const [pointer, names] of expected) {
    if (!kept.has(pointer)) {
      return {
        ok: false,
        detail: `the case expects an error at "${pointer}", and none was reported there`,
      };
    }
    const got = /** @type {Set<string>} */ (actual.get(pointer));
    if (got.size !== names.size || [...names].some((name) => !got.has(name))) {
      return { ok: false, detail: `at "${pointer}" expected ${show(names)}, got ${show(got)}` };
    }
  }
  return { ok: true, detail: '' };
}
