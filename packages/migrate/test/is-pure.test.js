// The package's headline claim, enumerated from source rather than asserted in prose.
//
// MIG-01 says the runner is a zero-dependency module that runs unchanged in a studio and
// in a continuous-integration job, and MIGRATE-006 says a migration produces the same
// value in every environment it is evaluated in. Neither is checkable by reading the
// `dependencies` key: a package can declare nothing and still name a specifier, and it
// can name no specifier and still reach for an ambient global. This file is the check.
//
// IT ASSERTS AGAINST AN ENUMERATED SET AND NOT AGAINST A SUBSTRING, AND THE DIFFERENCE
// IS THE WHOLE VALUE OF THE FILE. A grep for a package name matches every comment that
// says the word — so the obvious test is noisy from the first day, and a noisy check is
// a check people widen until it says nothing. What is collected instead is every
// specifier the reachable graph actually names, and the assertion is that the set of
// non-relative ones is empty. That fails on `lit`, on `@webnubs/protocol-types`, and on
// `node:fs` alike, without anyone having had to predict which one would show up.
//
// The walk is over source text rather than over an imported module graph on purpose. A
// dynamic `import()` of the entry point would resolve through Node's loader, which
// applies this package's own `exports` map and would report success — the module does in
// fact load, which is the one thing a loader can tell you and the one thing that is not
// in question. Reading the files is what makes the specifier itself the thing under
// test.
//
// The anti-vacuity assertion comes first and is not optional. An extraction that
// stopped matching — a regular expression broken by a formatting change, a walk that
// failed to resolve a directory — would report an empty set of bare specifiers and pass
// forever. `packages/widget-base/test/no-lit-in-main.test.js` applies the same discipline
// to the substrate's equivalent claim, and the walker below is that file's, copied rather
// than rewritten: two walkers that agree today are two walkers, and the substrate's
// version already carries the reasoning for every choice in it.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const MAIN_ENTRY = resolve(HERE, '../src/run.js');

/**
 * Every specifier form that creates an edge in the module graph.
 *
 * `from '…'` covers `import … from`, `export … from`, and `export * from`; `import('…')`
 * covers the dynamic form. Both quote styles are matched because Prettier's
 * `singleQuote` is a formatting setting and not a guarantee — a file that arrived
 * double-quoted must not become invisible to this walk.
 */
const SPECIFIER_PATTERNS = [/\bfrom\s*['"]([^'"]+)['"]/g, /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g];

/** A relative specifier is one this package resolves itself. Everything else is bare. */
const isRelative = (specifier) => specifier.startsWith('./') || specifier.startsWith('../');

/**
 * Walk the reachable graph from one entry, reading each module as text.
 *
 * @param {string} entry Absolute path to the entry module.
 * @returns {{visited: Set<string>, bare: Map<string, string[]>}} Every file reached, and
 *   every non-relative specifier found mapped to the files that named it — the file
 *   list is what makes a failure actionable rather than merely alarming.
 */
function walkGraph(entry) {
  const visited = new Set();
  /** @type {Map<string, string[]>} */
  const bare = new Map();
  const queue = [entry];

  while (queue.length > 0) {
    const file = queue.pop();
    if (visited.has(file)) continue;
    visited.add(file);

    const source = readFileSync(file, 'utf8');

    for (const pattern of SPECIFIER_PATTERNS) {
      // A fresh lastIndex per file: a `g`-flagged regular expression is stateful, and
      // reusing one across files without resetting skips matches in a way that looks
      // like a clean result.
      pattern.lastIndex = 0;

      for (const [, specifier] of source.matchAll(pattern)) {
        if (!isRelative(specifier)) {
          bare.set(specifier, [...(bare.get(specifier) ?? []), file]);
          continue;
        }
        queue.push(resolve(dirname(file), specifier));
      }
    }
  }

  return { visited, bare };
}

/**
 * The ambient names a determinism claim cannot survive, enumerated.
 *
 * A module can name no bare specifier at all and still reach the network, still read a
 * clock through a timer, and still climb out to whatever the host happens to have hung
 * on the global object. MIGRATE-006 requires the same input to produce the same output
 * in a browser and under Node, and MIGRATE-007 forbids input, output, and reading state
 * that is not reachable from the argument — so the specifier assertion above is
 * necessary and is not sufficient.
 *
 * Three groups, and the grouping is the argument for the membership. The first four
 * reach the network. The next four are the platform's timers, which are how a
 * transform reads a clock without naming one and how a hanging record arrives — the
 * failure MIGRATE-007's rationale says the totality rules in §7 do not cover, because
 * it comes through a door those rules never see. The last is the accessor for the
 * global object itself, which is how every one of the others is reached under a name
 * this list does not contain.
 */
const AMBIENT_REACH = Object.freeze([
  'fetch',
  'XMLHttpRequest',
  'WebSocket',
  'sendBeacon',
  'setTimeout',
  'setInterval',
  'setImmediate',
  'queueMicrotask',
  'globalThis',
]);

/** Every ambient name the given source text mentions, as whole words. */
const ambientNamesIn = (source) =>
  AMBIENT_REACH.filter((name) => new RegExp(`\\b${name}\\b`).test(source));

describe('the runner names no package and reaches for no ambient', () => {
  const { visited, bare } = walkGraph(MAIN_ENTRY);
  const collected = [...visited].map((file) => readFileSync(file, 'utf8')).join('\n');

  it('reached the whole runner rather than stopping at the entry point', () => {
    // Anti-vacuity, asserted before anything is concluded from an absence. Two modules
    // are reachable — `run.js` and the `record.js` it imports. Two is the floor rather
    // than the exact count so that splitting a file in two is not a failing test, while
    // a walk that visited only the entry point is: if the walk stopped there, both
    // assertions below are statements about one file and neither means what it says.
    expect(visited.size).toBeGreaterThanOrEqual(2);
  });

  it('names no specifier it does not resolve itself', () => {
    // The assertion is over the collected set, so the failure message names the
    // offending specifier and the file that introduced it. `toEqual([])` rather than a
    // length check for exactly that reason: a count tells you something broke, a list
    // tells you what.
    expect([...bare.keys()]).toEqual([]);
  });

  it('reaches for no network entry point, no timer, and no global object accessor', () => {
    // The matcher is proved to fire before its silence is believed. `ambientNamesIn`
    // is a regular expression over text, and a regular expression that stopped matching
    // reports a clean result indistinguishable from a clean file — the same vacuity the
    // walk above guards against, arriving one layer down. A control string carrying two
    // of the enumerated names must produce both.
    expect(ambientNamesIn('const t = setTimeout(() => fetch(url), 0);')).toEqual([
      'fetch',
      'setTimeout',
    ]);

    expect(ambientNamesIn(collected)).toEqual([]);
  });
});
