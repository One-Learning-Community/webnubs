// The file a browser's production build loads for a bare specifier: the package's `exports`
// entry for the subpath, under the conditions browser, import, module and default, in the
// package's own key order. Never `node`, whose @lit/reactive-element build carries
// @lit-labs/ssr-dom-shim (F-93), and never `development`, Lit's dev build.
//
// Lit's exports are plain condition objects, so exact subpaths are all this needs; anything else
// throws, naming the specifier. grout-host has a fuller resolver (apps/php-host/scripts/
// resolve-browser.mjs); one sample app does not import another.
import { findPackageJSON } from 'node:module';
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const CONDITIONS = new Set(['browser', 'import', 'module', 'default']);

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

/**
 * @param {string} specifier a bare specifier, e.g. `@lit/reactive-element`
 * @param {string} from the file it is resolved from
 * @returns {string} the absolute real path of the file a browser would load
 */
export function browserEntry(specifier, from) {
  const parts = specifier.split('/');
  const length = specifier.startsWith('@') ? 2 : 1;
  const name = parts.slice(0, length).join('/');
  const subpath = ['.', ...parts.slice(length)].join('/');
  const manifestPath = findPackageJSON(name, pathToFileURL(from));
  if (manifestPath === undefined)
    throw new Error(`browserEntry: no package.json for "${specifier}"`);
  const { exports } = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const entries = typeof exports === 'string' ? { '.': exports } : (exports ?? {});
  const target = Object.hasOwn(entries, subpath) ? pick(entries[subpath]) : null;
  if (typeof target !== 'string') {
    throw new Error(`browserEntry: "${specifier}" has no browser export for "${subpath}"`);
  }
  return realpathSync(join(dirname(manifestPath), target));
}
