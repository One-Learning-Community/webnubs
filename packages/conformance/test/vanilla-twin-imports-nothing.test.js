// The thesis claim, enumerated from source rather than left to review.
//
// The reference vanilla twin exists to prove one thing: a developer who has never seen
// this toolchain can implement the whole contract on the platform's own element base
// class. That claim is worth exactly as much as the twin's import list is short, and
// until this file existed nothing stopped the list from growing. The scan ran once, by
// hand, at execution time.
//
// THE TWIN-EQUALITY TEST CANNOT COVER THIS, AND THAT IS WHY THIS FILE IS SEPARATE.
// `tests/protocol.spec.js` asserts the two twins reach the same verdict on every
// requirement, which is the right check for behaviour and is blind to provenance: a
// vanilla twin that started importing `@webnubs/widget-base` would still agree with its
// Lit twin on every single line, and the suite would stay green while the thing the
// twin is for had quietly stopped being true. Behavioural agreement is the property
// that survives the regression, which is precisely what makes it useless as a guard
// against it.
//
// Nor does `.dependency-cruiser.cjs` reach here. Its
// `conformance-suite-must-not-import-widget-base` rule scopes `from` to
// `src/(host|assertions)/` deliberately, because `fixtures/` must stay permitted — the
// LIT twin legitimately imports `@webnubs/widget-base/lit`, and forbidding the whole
// package would break the very fixture that proves the substrate is optional. The rule
// is scoped correctly. The vanilla twin simply falls outside it, and this is the check
// that covers the gap.
//
// The walk is over source text rather than an imported module graph, for the reason
// `packages/widget-base/test/no-lit-in-main.test.js` gives at greater length: resolving
// through Node's loader would follow a bare specifier into `node_modules` and report
// success, because the module does load. Reading the files is what makes the specifier
// itself the thing under test — and it is also what catches a bare specifier that
// dependency-cruiser could not match, since an unresolvable specifier produces no edge
// for a `to` pattern to match and a rule written against one would pass forever.
//
// The anti-vacuity assertion comes first and is not optional. A walk broken by a
// renamed directory would report an empty set and pass for as long as nobody looked.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = resolve(HERE, '../fixtures/reference-vanilla-widget/1.0.0');

/** Both entry points ship: content references the main module, pages load the sidecar. */
const ENTRIES = [resolve(FIXTURE, 'index.js'), resolve(FIXTURE, 'register.js')];

/**
 * Every specifier form that creates an edge in the module graph.
 *
 * `from '…'` covers `import … from`, `export … from`, and `export * from`; `import('…')`
 * covers the dynamic form. Both quote styles are matched because Prettier's
 * `singleQuote` is a formatting setting rather than a guarantee.
 */
const SPECIFIER_PATTERNS = [/\bfrom\s*['"]([^'"]+)['"]/g, /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g];

/** A relative specifier is one the fixture resolves itself. Everything else is bare. */
const isRelative = (specifier) => specifier.startsWith('./') || specifier.startsWith('../');

/**
 * Walk the reachable graph from the fixture's entry points, reading each module as text.
 *
 * @returns {{visited: Set<string>, bare: Map<string, string[]>, missing: string[]}} Every
 *   file reached, every non-relative specifier mapped to the files that named it, and
 *   every relative specifier that resolved to nothing on disk — the file lists are what
 *   make a failure actionable rather than merely alarming.
 */
function walkGraph() {
  const visited = new Set();
  /** @type {Map<string, string[]>} */
  const bare = new Map();
  /** @type {string[]} */
  const missing = [];
  const queue = [...ENTRIES];

  while (queue.length > 0) {
    const file = queue.pop();
    if (visited.has(file)) continue;
    visited.add(file);

    // An unreadable file is collected rather than thrown. This walk runs at describe
    // time, so letting `readFileSync` throw aborts collection and the run reports "no
    // tests" — technically red, and a far worse signal than a named assertion: it looks
    // like the file was never written rather than like the fixture has a broken import.
    let source;
    try {
      source = readFileSync(file, 'utf8');
    } catch {
      visited.delete(file);
      missing.push(file);
      continue;
    }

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

  return { visited, bare, missing };
}

describe('the vanilla twin is written against the platform and nothing else', () => {
  const { visited, bare, missing } = walkGraph();

  it('reached both entry points rather than stopping at one', () => {
    // Anti-vacuity, asserted before anything is concluded from an absence. Two files are
    // reachable today: the main module and the sidecar that imports it. Two is the floor
    // rather than the exact count, so splitting a helper out is not a failing test while
    // a walk that read nothing is.
    expect(visited.size).toBeGreaterThanOrEqual(2);
  });

  it('names no specifier it does not resolve itself', () => {
    // Over the collected set rather than a count, so the failure names the offending
    // specifier and the file that introduced it. This fails on `@webnubs/widget-base`,
    // on `lit`, and on `node:fs` alike, without anyone having had to predict which.
    expect([...bare.keys()]).toEqual([]);
  });

  it('names no WebNubs package and no framework anywhere in its graph', () => {
    // Redundant against the assertion above and kept deliberately. That one is the
    // general rule; this is the specific claim the phase goal, the fixture's own module
    // header and the conformance README all make in prose. If the general rule is ever
    // relaxed — a Node builtin admitted for some good reason nobody has thought of yet —
    // this must not be relaxed with it by accident.
    const forbidden = [
      '@webnubs/widget-base',
      '@webnubs/widget-base/lit',
      '@webnubs/protocol-types',
      '@webnubs/protocol-types/channel',
      'lit',
      'lit-html',
      'lit-element',
      '@lit/reactive-element',
    ];
    expect(forbidden.filter((specifier) => bare.has(specifier))).toEqual([]);
  });

  it('resolves every relative specifier it names', () => {
    // A broken relative import is reported here by path rather than as a crashed run.
    // It also keeps the assertion below honest: a specifier that resolved to nothing
    // would otherwise never appear in `visited`, so an escape attempt with a typo in it
    // could read as "reached nothing outside the directory".
    expect(missing).toEqual([]);
  });

  it('reaches nothing outside its own pinned build directory', () => {
    // A relative specifier is followed without complaint by the walk above, so a twin
    // that reached up into `../../../src/` for a helper would pass every assertion so
    // far. The fixture's whole distribution is the two files in this directory, and
    // reaching outside it is the same regression wearing a relative path.
    const escaped = [...visited].filter((file) => !file.startsWith(`${FIXTURE}/`));
    expect(escaped).toEqual([]);
  });
});
