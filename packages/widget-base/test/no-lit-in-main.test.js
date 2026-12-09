// The package's headline claim, enumerated from source rather than asserted in prose.
//
// D-12 says a vanilla `HTMLElement` implementer gets the entire host-services channel
// without inheriting a framework, and that the claim is checkable: import the main
// entry and assert nothing pulled Lit in. This file is that check.
//
// IT ASSERTS AGAINST AN ENUMERATED SET AND NOT AGAINST A SUBSTRING, AND THE DIFFERENCE
// IS THE WHOLE VALUE OF THE FILE. A grep for `lit` matches `split`, `quality`,
// `implicit`, and every comment that says the word — so the obvious test is noisy from
// the first day, and a noisy check is a check people widen until it says nothing. What
// is collected instead is every specifier the reachable graph actually names, and the
// assertion is that the set of non-relative ones is empty. That fails on `lit`, on
// `@webnubs/protocol-types`, and on `node:fs` alike, without anyone having had to
// predict which one would show up.
//
// The walk is over source text rather than over an imported module graph on purpose. A
// dynamic `import()` of the barrel would resolve through Node's loader, which applies
// this package's own `exports` map and would silently follow a `lit` specifier into
// `node_modules` and report success — the module loads fine, after all. Reading the
// files is what makes the specifier itself the thing under test.
//
// THE EMPTY SET IS ALSO WHY THIS PACKAGE HAS NO BUILD, AND THAT IS WORTH KNOWING HERE
// BECAUSE IT IS THE CONSEQUENCE A READER WIDENING THIS CHECK WOULD NOT SEE. A host with no
// bundler can serve this package's `src/` verbatim precisely because the reachable graph
// names nothing it does not resolve itself: there is no transitive package to find, no
// `exports` map to honour, and no non-JS asset to serve with a particular content type.
// `src/lit.js` names `lit` and is deliberately outside that graph — and `lit` costs a host
// ZERO additional entries anyway, because MODULE-005 already obliges a host to supply the
// substrate as a host-provided runtime module and MODULE-023 already obliges an import-map
// entry for it. This is demonstrated rather than argued: `HOST_SUPPLIED_SPECIFIERS` in
// `packages/conformance/src/server.js:240` already serves this package and its `lit` subpath
// FROM SOURCE, so the suite a third party runs proves the property on every run.
//
// So the assertion below is load-bearing twice over. Widening it — admitting one bare
// specifier for some good reason — would silently make a build NECESSARY for this package,
// and nothing anywhere would say so: `pnpm test` would stay green, the package would keep
// publishing `src/`, and the first symptom would be a host whose import map is short by an
// entry it was never told about. `packages/viewer/vite.config.js` records the other half of
// this finding, which is that the viewer does need a build, for a reason that is the
// specification rather than the module count.
//
// The anti-vacuity assertion comes first and is not optional. An extraction that
// stopped matching — a regular expression broken by a formatting change, a walk that
// failed to resolve a directory — would report an empty set of bare specifiers and pass
// forever. `tests/protocol.spec.js` applies the same discipline to its source scans:
// prove the scan found something before believing what it did not find.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const MAIN_ENTRY = resolve(HERE, '../src/index.js');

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

describe('the main entry pulls in no framework and no package', () => {
  const { visited, bare } = walkGraph(MAIN_ENTRY);

  it('reached the whole substrate rather than stopping at the barrel', () => {
    // Anti-vacuity, asserted before anything is concluded from an absence. Nine modules
    // are reachable today — the barrel, the six sources it gathers, and the two
    // transports. Eight is the floor rather than the exact count so that splitting one
    // file in two is not a failing test, while a walk that visited only the entry is.
    expect(visited.size).toBeGreaterThanOrEqual(8);
  });

  it('names no specifier it does not resolve itself', () => {
    // The assertion is over the collected set, so the failure message names the
    // offending specifier and the file that introduced it. `toEqual([])` rather than a
    // length check for exactly that reason: a count tells you something broke, a list
    // tells you what.
    expect([...bare.keys()]).toEqual([]);
  });

  it('names no Lit entry point anywhere in the graph', () => {
    // Redundant against the assertion above and kept deliberately. That one is the
    // general rule and this one is the specific claim the package's README, its
    // `package.json` description, and D-12 all make in prose. If the general rule is
    // ever relaxed — a Node builtin admitted for some good reason nobody has thought of
    // yet — this must not be relaxed with it by accident.
    const litEntries = ['lit', 'lit-html', 'lit-element', '@lit/reactive-element'];
    expect(litEntries.filter((entry) => bare.has(entry))).toEqual([]);
  });

  it('reaches the Lit entry point from nowhere in the main graph', () => {
    // `src/lit.js` is a sibling file in the same package and would be reached by a
    // relative specifier, so the walk above would follow it without complaint and only
    // then trip over its `lit` import. Naming it directly makes the diagnosis one step
    // shorter: the mistake is almost always a barrel that re-exported the Lit entry for
    // convenience, and the two entry points are the boundary rather than a layout.
    const litEntrySource = resolve(HERE, '../src/lit.js');
    expect(visited.has(litEntrySource)).toBe(false);
  });
});
