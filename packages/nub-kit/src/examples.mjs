// A widget's examples: `examples/<id>.json`, one file per variation of the widget.
//
// Each file is a plain JSON object a developer can write by hand:
//
//   {
//     "label": "Answered: wrong",
//     "config": { ... },                                    the widget's config
//     "savedState": { ... },     optional: the record the widget saved, restored as it is
//     "expect": { ... },                                    optional: what a page should show
//     "credits": { "media/a.svg": { "title": "…", "author": "…", "license": "…" } }   optional
//   }
//
// `examples/default.json` is the one the distribution checks grade the widget with. The gallery
// shows a widget's examples, grout-host seeds its demos from them, and the workbench edits them.
// The id is the file's base name. Asset paths in `config` and `credits` are relative to the
// `examples/` folder.
//
// This module reads files and checks shapes. It imports no test runner, so a server can use it.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { validate } from '@webnubs/content-validate';
import { SYNTAX_OF, resolveTokens } from '@webnubs/content-validate/tokens';

/**
 * @typedef {{
 *   label: string,
 *   config: Record<string, unknown>,
 *   savedState?: unknown,
 *   expect?: Record<string, unknown>,
 *   credits?: Record<string, {title: string, author: string, license: string}>,
 * }} Example
 */

/** @param {string | URL} dir */
const toPath = (dir) => (dir instanceof URL ? fileURLToPath(dir) : dir);

/** An example id: lower-case words joined by hyphens, the file's base name. */
export const EXAMPLE_ID = /^[a-z0-9][a-z0-9-]*$/;

/**
 * Every example in a widget folder, sorted by id. A folder with no `examples/` has none.
 *
 * @param {string | URL} dir The widget's folder.
 * @returns {Array<{id: string, file: string, example: Example}>} `file` is relative to `dir`.
 */
export function readExamples(dir) {
  const folder = join(toPath(dir), 'examples');
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map((entry) => entry.name.slice(0, -'.json'.length))
    .filter((id) => EXAMPLE_ID.test(id))
    .sort()
    .map((id) => ({ id, file: `examples/${id}.json`, example: readExample(dir, id) }));
}

/**
 * One example by id.
 *
 * @param {string | URL} dir The widget's folder.
 * @param {string} id
 * @returns {Example}
 */
export function readExample(dir, id) {
  const file = join(toPath(dir), 'examples', `${id}.json`);
  if (!existsSync(file)) throw new Error(`examples/${id}.json is missing.`);
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(
      `examples/${id}.json is not valid JSON: ${error instanceof Error ? error.message : error}`,
      { cause: error },
    );
  }
}

/**
 * Where a page would serve this example's assets from, for checking only. An asset path is
 * relative to `examples/`; a page resolves it against its own address before the widget sees
 * it, and a form schema asks for an absolute one.
 */
const CHECK_BASE = 'https://assets.example.invalid/examples/';

/**
 * A copy of `config` with every string that names a credited asset resolved against
 * {@link CHECK_BASE}. Strings that are not credited stay as written, so an uncredited relative
 * path still fails the schema.
 *
 * @param {unknown} config
 * @param {Record<string, unknown>} credits
 * @returns {unknown}
 */
export function resolveCreditedAssets(config, credits) {
  if (typeof config === 'string') {
    return Object.hasOwn(credits, config) ? new URL(config, CHECK_BASE).href : config;
  }
  if (Array.isArray(config)) return config.map((item) => resolveCreditedAssets(item, credits));
  if (config === null || typeof config !== 'object') return config;
  return Object.fromEntries(
    Object.entries(config).map(([key, value]) => [key, resolveCreditedAssets(value, credits)]),
  );
}

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * What is wrong with an example: its shape, then its config against the form schema.
 *
 * @param {unknown} example A parsed example file.
 * @param {unknown} schema The widget's parsed `form-schema.json`.
 * @param {string} label Where it came from, for the messages (`examples/default.json`).
 * @param {unknown} [tokens] The widget's parsed `tokens.json`, against which `example.tokens` is checked.
 * @returns {string[]} Each problem starts with `label`.
 */
export function checkExample(example, schema, label, tokens) {
  if (!isPlainObject(example)) return [`${label}: an example must be a JSON object.`];
  const problems = [];
  const say = (text) => problems.push(`${label}: ${text}`);

  if (typeof example.label !== 'string' || example.label.trim() === '') {
    say('"label" must be a non-empty string, the name the example is shown under.');
  }
  if (!isPlainObject(example.config)) {
    say('"config" must be an object, the widget config this example shows.');
  }
  // The saved record is the widget's own: the protocol never looks inside it, so neither does
  // this check. It must only be something a widget could have saved.
  if (Object.hasOwn(example, 'savedState') && example.savedState === null) {
    say('"savedState" must be the record the widget saved, not null. Leave it out for none.');
  }
  if (example.expect !== undefined && !isPlainObject(example.expect)) {
    say('"expect" must be an object.');
  }
  if (example.credits !== undefined) {
    if (!isPlainObject(example.credits)) {
      say('"credits" must map each asset path to its title, author and license.');
    } else {
      for (const [path, credit] of Object.entries(example.credits)) {
        for (const member of ['title', 'author', 'license']) {
          if (typeof credit?.[member] !== 'string' || credit[member].trim() === '') {
            say(`"credits" for "${path}" needs a ${member}.`);
          }
        }
      }
    }
  }

  if (example.tokens !== undefined) {
    if (!isPlainObject(example.tokens)) {
      say('"tokens" must map each token name to its value, as an author would set it.');
    } else {
      const declared = Object.entries(isPlainObject(tokens) ? tokens : {}).map(([name, entry]) => ({
        name,
        syntax: SYNTAX_OF[entry?.type],
      }));
      for (const diagnostic of resolveTokens(declared, { author: example.tokens }).diagnostics) {
        say(diagnostic);
      }
    }
  }

  if (isPlainObject(example.config)) {
    const credited = isPlainObject(example.credits) ? example.credits : {};
    // The attribution a page would put in the envelope's `metadata.assets`, one record per
    // credited asset, so an asset reference validates exactly as it would on that page.
    const assets = Object.entries(credited).map(([path, credit]) => ({
      source: new URL(path, CHECK_BASE).href,
      ...(isPlainObject(credit) ? credit : {}),
    }));
    const verdict = validate(resolveCreditedAssets(example.config, credited), schema, {
      metadata: { assets },
    });
    if (!verdict.valid) {
      for (const error of verdict.errors) say(`config${error.instancePath}: ${error.message}`);
    }
  }
  return problems;
}
