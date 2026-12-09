// Resolve a bare specifier the way a browser loading production code resolves it.
//
// The runtime build must not use createRequire().resolve for this: Node applies its own `node`
// export condition, and @lit/reactive-element's node build carries @lit-labs/ssr-dom-shim, whose
// Window shim copies every global onto itself at load. That shipped to browsers in every runtime
// build until 2026-09-30; in-page it merely cost bytes, but in a sandboxed frame reading
// `localStorage` throws, so `lit` never loaded (tests/js/runtime-resolve.test.mjs).
//
// Conditions, in a package's own key order: browser, import, module, default. Never `node`, and
// never `development`, which selects Lit's dev build.
import { findPackageJSON } from 'node:module';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const CONDITIONS = new Set(['browser', 'import', 'module', 'default']);

/** The first target an export's conditions select, or null. */
function pick(target) {
  if (typeof target === 'string') return target;
  if (target === null || typeof target !== 'object' || Array.isArray(target)) return null;
  for (const [condition, next] of Object.entries(target)) {
    if (!CONDITIONS.has(condition)) continue;
    const chosen = pick(next);
    if (chosen !== null) return chosen;
  }
  return null;
}

/** Node's PATTERN_KEY_COMPARE: the longer prefix before `*` first; on a tie, the longer key. */
function patternOrder(a, b) {
  return b.indexOf('*') - a.indexOf('*') || b.length - a.length;
}

/** The target an exports map gives a subpath: an exact key, or the best-matching `*` pattern with its match substituted. */
function exportTarget(exports, subpath) {
  if (Object.hasOwn(exports, subpath)) return pick(exports[subpath]);
  // Node stops at the first matching key in this order, even when its conditions select nothing.
  const patterns = Object.keys(exports).filter((key) => key.includes('*')).sort(patternOrder);
  for (const key of patterns) {
    const star = key.indexOf('*');
    const [prefix, suffix] = [key.slice(0, star), key.slice(star + 1)];
    if (!subpath.startsWith(prefix) || !subpath.endsWith(suffix) || subpath.length < key.length - 1) continue;
    const match = subpath.slice(prefix.length, subpath.length - suffix.length);
    const chosen = pick(exports[key]);
    return chosen === null ? null : chosen.replaceAll('*', match);
  }
  return null;
}

/** A `main` written without its extension: the path, then `.js`, then `/index.js`. */
function existingEntry(directory, target) {
  const base = join(directory, target);
  for (const candidate of [base, `${base}.js`, join(base, 'index.js')]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

/**
 * @param {string} specifier a bare specifier, e.g. `@lit/reactive-element` or `@webnubs/widget-base/state`
 * @param {string} from the file the specifier is resolved from, as node would resolve it
 * @returns {string} the absolute path of the file a browser would load
 */
export function resolveForBrowser(specifier, from) {
  const scoped = specifier.startsWith('@');
  const parts = specifier.split('/');
  const name = parts.slice(0, scoped ? 2 : 1).join('/');
  const subpath = ['.', ...parts.slice(scoped ? 2 : 1)].join('/');

  let manifestPath;
  try {
    manifestPath = findPackageJSON(name, pathToFileURL(from));
  } catch (error) {
    throw new Error(`resolveForBrowser: cannot find the package "${name}" for "${specifier}": ${error.message}`, {
      cause: error,
    });
  }
  if (manifestPath === undefined) throw new Error(`resolveForBrowser: no package.json for "${specifier}"`);

  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  let target;
  if (manifest.exports !== undefined) {
    const exports = typeof manifest.exports === 'string' || Object.keys(manifest.exports)[0]?.startsWith('.') === false
      ? { '.': manifest.exports }
      : manifest.exports;
    target = exportTarget(exports, subpath);
  } else if (subpath === '.') {
    // No exports: `module` names the ESM entry by convention. A legacy string `browser` field
    // predates ESM and often names a CommonJS or UMD bundle, so it is used only without `module`.
    target = manifest.module ?? (typeof manifest.browser === 'string' ? manifest.browser : null) ?? manifest.main ?? './index.js';
  }
  if (typeof target !== 'string') {
    throw new Error(`resolveForBrowser: "${specifier}" has no browser export for "${subpath}"`);
  }
  const file = manifest.exports === undefined ? existingEntry(dirname(manifestPath), target) : join(dirname(manifestPath), target);
  if (file === null) throw new Error(`resolveForBrowser: "${specifier}" names "${target}", which does not exist`);
  return realpathSync(file);
}
