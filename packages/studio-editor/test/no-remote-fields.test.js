// SCHEMA-02, established by reading rather than by tracing.
//
// The requirement asks for something stronger than a blocked path, and the difference is
// the whole reason this file exists. A blocked path is a CHECK — a denylist of schemes, a
// validator on a URL field, a guard somewhere in a loader — and a check is a thing that
// can be wrong, skipped on one of two code paths, or relaxed by somebody who has a
// reason. What AUTHORING-002 through AUTHORING-005 describe instead is the ABSENCE of a
// path: a host takes a string, looks it up in a set it already holds, and creates an
// element. There is no fetch in that sequence, there is no dynamic `import()`, and there
// is no URL anywhere, because no value in it is a URL and none of them is concatenated
// into one.
//
// An absence is only worth asserting if the assertion can fail, so this file is arranged
// around the two ways an absence check goes quietly wrong.
//
// THE FIRST WAY IS A WALK THAT COLLECTED NOTHING. A regular expression broken by a
// formatting change, a directory that failed to resolve, or a comment filter that emptied
// every file would each report a clean graph forever, and a clean report is exactly what
// a working check produces. So the visited-file count and the collected length are
// asserted FIRST, before anything is concluded from an absence.
// `packages/widget-base/test/no-lit-in-main.test.js` established the discipline and
// `test/no-plugin-nodes.test.js` applies it in this package; this is the third file to
// follow it, and the walker below is the substrate's, copied with its reasoning intact.
//
// THE SECOND WAY IS PARTICULAR TO THIS PACKAGE AND IT IS THE ONE THAT WOULD ACTUALLY
// HAPPEN. The walk reads source TEXT, matching specifiers with a regular expression
// rather than a parser — which is the right choice, for the reason `no-lit-in-main.test.js`
// gives: a walk that imported the modules would resolve through Node's loader, follow a
// specifier into `node_modules`, and report success, because the module loads fine.
// Reading the files is what makes the specifier itself the thing under test. The cost is
// that THE WALK CANNOT SEE INSIDE A SINGLE-FILE COMPONENT'S SCRIPT BLOCK. A future
// contributor who moved resolution logic into `src/CustomFieldSlot.vue` would move it
// into the one place this check is blind to, and the report would stay clean. The last
// block in this file is the assertion that notices, because the walk never would.
//
// HOW THIS FILE'S ASSERTION INVERTS RELATIVE TO THE SUBSTRATE'S. `no-lit-in-main.test.js`
// asserts that the set of bare specifiers is EMPTY, because `@webnubs/widget-base`'s
// headline claim is that it pulls in nothing at all. The studio legitimately imports bare
// specifiers — `vue`, `@formkit/vue`, `@webnubs/form-schema` — so an empty-set assertion
// here would be false on day one and would be widened until it said nothing. What is
// asserted instead is over the COLLECTED SOURCE TEXT: that the reachable code contains no
// call to the platform's network entry point, no dynamic module resolution with a
// non-relative specifier, and no reference to a property named for an address.
//
// MUTATION-CHECKED. Both halves were deliberately broken, observed to fail naming their
// cause, and restored. The observed messages are recorded in this plan's summary, because
// a guard nobody has watched fail is a guard nobody has evidence about.

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const MOUNT_PATH = resolve(HERE, '../src/custom-field/mount.js');
const CUSTOM_FIELD_DIR = resolve(HERE, '../src/custom-field');
const SLOT_COMPONENT = resolve(HERE, '../src/CustomFieldSlot.vue');

/**
 * Every specifier form that creates an edge in the module graph.
 *
 * `from '…'` covers `import … from`, `export … from` and `export * from`; `import('…')`
 * covers the dynamic form. Both quote styles are matched because Prettier's `singleQuote`
 * is a formatting setting rather than a guarantee — a file that arrived double-quoted must
 * not become invisible to this walk.
 */
const SPECIFIER_PATTERNS = [/\bfrom\s*['"]([^'"]+)['"]/g, /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g];

/** A relative specifier is one this package resolves itself. Everything else is bare. */
const isRelative = (specifier) => specifier.startsWith('./') || specifier.startsWith('../');

/**
 * The names by which code reaches something that is not already in the page.
 *
 * ENUMERATED RATHER THAN GUESSED AT, and split into two groups because they fail for two
 * reasons. The first group are transports: every one of them takes an address and returns
 * bytes. The second are the property names an address is carried under — a module that
 * held no transport but constructed `{url: …}` would be a module assembling something for
 * a transport somewhere else to use, which is the shape this rule exists to catch before
 * it has anywhere to go.
 */
const TRANSPORTS = Object.freeze([
  'fetch',
  'XMLHttpRequest',
  'EventSource',
  'WebSocket',
  'sendBeacon',
  'importScripts',
]);

const ADDRESS_PROPERTIES = Object.freeze([
  'url',
  'uri',
  'href',
  'src',
  'origin',
  'endpoint',
  'baseUrl',
]);

/**
 * Strip comments, so a scan runs over code.
 *
 * A COMMENT CREATES NO MODULE-GRAPH EDGE AND CALLS NOTHING, so removing comments makes
 * every scan below strictly more accurate rather than more forgiving — the only thing it
 * stops finding is a mention that was already not a call. `no-plugin-nodes.test.js`
 * carries the same function for the same reason, after the same failure: these modules
 * argue at length about fetching and dynamic imports, and prose about a hazard is not the
 * hazard.
 *
 * It assumes this repository's two comment shapes: a full-line `//`, and a block comment
 * whose body lines begin `*`. A TRAILING comment on a line of code survives, which is the
 * gap; the right response to hitting it is to move the comment onto its own line rather
 * than to widen this function.
 *
 * @param {string} source
 * @returns {string}
 */
function executableLines(source) {
  return source
    .split('\n')
    .filter((line) => {
      const trimmed = line.trimStart();
      return !(
        trimmed.startsWith('//') ||
        trimmed.startsWith('/*') ||
        trimmed.startsWith('*') ||
        trimmed.startsWith('*/')
      );
    })
    .join('\n');
}

/**
 * Strip string literals, so an identifier scan runs over identifiers.
 *
 * TWO PREPARATIONS FOR TWO QUESTIONS, AND CONFLATING THEM WOULD BREAK ONE OF THEM. The
 * dynamic-import assertion needs the literals, because the specifier IS a literal; the
 * transport and address assertions must not see them, because a quoted string cannot be a
 * call or a property reference. `registry.js` names `font-face-src` and `font-face-uri` —
 * two of the eight reserved hyphenated element names the platform will not let a custom
 * element take — and an identifier scan that read them would report an address property in
 * the one module whose job is to refuse addresses.
 *
 * @param {string} source Already comment-stripped.
 * @returns {string}
 */
function stripLiterals(source) {
  return source
    .replaceAll(/'[^']*'/g, "''")
    .replaceAll(/"[^"]*"/g, '""')
    .replaceAll(/`[^`]*`/g, '``');
}

/**
 * Walk the reachable graph from one entry, reading each module as text.
 *
 * @param {string} entry Absolute path to the entry module.
 * @returns {{visited: Set<string>, code: string, identifiers: string, bare: Map<string, string[]>,
 *   dynamic: Array<{specifier: string, file: string}>}}
 */
function walkGraph(entry) {
  const visited = new Set();
  /** @type {Map<string, string[]>} */
  const bare = new Map();
  /** @type {Array<{specifier: string, file: string}>} */
  const dynamic = [];
  /** Every file's executable text, concatenated. The corpus the assertions run over. */
  let code = '';
  const queue = [entry];

  while (queue.length > 0) {
    const file = queue.pop();
    if (visited.has(file)) continue;
    visited.add(file);

    const source = executableLines(readFileSync(file, 'utf8'));
    code += `\n/* ${file} */\n${source}`;

    for (const pattern of SPECIFIER_PATTERNS) {
      // A fresh lastIndex per file: a `g`-flagged regular expression is stateful, and
      // reusing one across files without resetting skips matches in a way that looks like
      // a clean result.
      pattern.lastIndex = 0;

      for (const [matched, specifier] of source.matchAll(pattern)) {
        if (matched.startsWith('import')) dynamic.push({ specifier, file });
        if (!isRelative(specifier)) {
          bare.set(specifier, [...(bare.get(specifier) ?? []), file]);
          continue;
        }
        queue.push(resolve(dirname(file), specifier));
      }
    }
  }

  return { visited, code, identifiers: stripLiterals(code), bare, dynamic };
}

/**
 * Every occurrence of a word, with the file it was found in, so a failure is actionable.
 *
 * @param {string} corpus A corpus whose files are separated by `/* path *\/` markers.
 * @param {ReadonlyArray<string>} words
 * @returns {string[]}
 */
function occurrences(corpus, words) {
  const found = [];
  let file = '(before the first file marker)';

  for (const line of corpus.split('\n')) {
    const marker = /^\/\* (.+) \*\/$/.exec(line);
    if (marker !== null) {
      file = relative(resolve(HERE, '..'), marker[1]);
      continue;
    }
    for (const word of words) {
      if (new RegExp(`\\b${word}\\b`).test(line)) found.push(`${word} in ${file}`);
    }
  }
  return found;
}

const walk = walkGraph(MOUNT_PATH);

describe('the walk collected something before any absence is believed', () => {
  it('reached the modules the mount path is built from rather than stopping at the entry', () => {
    // Three today: the mount path, the registry, and the schema reader the registry uses
    // to read an install record without invoking anything. Three is the floor rather than
    // the exact count so that splitting a file is not a failing test, while a walk that
    // visited only the entry is.
    expect(walk.visited.size).toBeGreaterThanOrEqual(3);
  });

  it('scanned real code rather than three files the comment filter emptied', () => {
    // THE SECOND HALF OF THE ANTI-VACUITY ASSERTION, AND THE ONE THE FILTER MADE
    // NECESSARY. Three files were visited; a filter that returned '' for each of them
    // would leave the visited count untouched and satisfy every absence below. These
    // modules carry far more comment than code, so the floor is set against what remains
    // rather than against their size on disk.
    expect(walk.code.length).toBeGreaterThan(1500);
    expect(walk.identifiers.length).toBeGreaterThan(1500);

    // And the corpus is the RIGHT code: a walk that collected three unrelated files would
    // pass everything above.
    expect(walk.code).toContain('resolveCustomField');
    expect(walk.code).toContain('createCustomFieldRegistry');
  });
});

describe('the mount path reaches nothing that is not already on the page', () => {
  it('calls no transport', () => {
    // A list rather than a count: a count says something broke, a list says what and
    // where. `fetch` is the one anybody would reach for; the other five are here so that
    // reaching for a different one is not a way around this test.
    expect(occurrences(walk.identifiers, TRANSPORTS)).toEqual([]);
  });

  it('resolves no module dynamically, by any specifier at all', () => {
    // ASSERTED OVER THE LITERAL-BEARING CORPUS, because the specifier is a literal. The
    // rule the specification states is narrower than this — AUTHORING-003 forbids
    // deriving the element from a module specifier — but a RELATIVE dynamic import in
    // this graph would still be a bundler-emitted chunk fetched at runtime, which is an
    // address, so the stricter rule is the honest one here and costs nothing.
    expect(walk.dynamic).toEqual([]);
  });

  it('constructs no object carrying a property named for an address', () => {
    // The shape that would precede a transport rather than be one. A module that held no
    // `fetch` and built `{url: …}` is a module assembling something for a fetch somewhere
    // else, and catching it here is catching it before it has anywhere to go.
    expect(occurrences(walk.identifiers, ADDRESS_PROPERTIES)).toEqual([]);
  });

  it('names the specifiers it does not resolve itself, and there are none', () => {
    // Not an inverted assertion after all: the mount path happens to import nothing bare
    // today. Written as a list rather than a length so that the first bare specifier to
    // arrive names itself in the failure, and so that whoever adds one has to decide
    // deliberately that the three assertions above still cover what it brings with it.
    expect([...walk.bare.keys()]).toEqual([]);
  });
});

describe('the whole custom-field directory holds no address either', () => {
  // The walk above starts at the mount path, which is the module SCHEMA-02 is about. The
  // sweep below covers the directory, which is the boundary a reviewer actually reads —
  // including `bindings.js` and `slot.js`, which the mount path does not import and which
  // are where a future address would most plausibly be added.
  const files = readdirSync(CUSTOM_FIELD_DIR).filter((name) => name.endsWith('.js'));
  const corpus = files
    .map((name) => {
      const path = join(CUSTOM_FIELD_DIR, name);
      return `/* ${path} */\n${executableLines(readFileSync(path, 'utf8'))}`;
    })
    .join('\n');

  it('read every module in the directory', () => {
    // Anti-vacuity: four today. A `readdirSync` that resolved the wrong directory returns
    // an empty list and every assertion below is satisfied by having nothing to read.
    expect(files.length).toBeGreaterThanOrEqual(4);
    expect(files).toContain('registry.js');
    expect(files).toContain('mount.js');
    expect(files).toContain('bindings.js');
    expect(files).toContain('slot.js');
  });

  it('calls no transport and names no address property anywhere in it', () => {
    const identifiers = stripLiterals(corpus);
    expect(occurrences(identifiers, TRANSPORTS)).toEqual([]);
    expect(occurrences(identifiers, ADDRESS_PROPERTIES)).toEqual([]);
  });

  it('contains no dynamic import anywhere in it', () => {
    expect([...corpus.matchAll(/\bimport\s*\(/g)]).toEqual([]);
  });
});

describe('the component the walk cannot read holds no logic for it to miss', () => {
  // THE ASSERTION THAT CATCHES THE STRUCTURAL MISTAKE THIS FILE IS MOST VULNERABLE TO.
  // Everything above reads plain modules. `SPECIFIER_PATTERNS` does not parse a
  // single-file component's script block, so logic moved into `src/CustomFieldSlot.vue`
  // is invisible to the walk and the report stays clean — which is worse than having no
  // check, because a clean report is what a working check produces.
  const source = readFileSync(SLOT_COMPONENT, 'utf8');
  const script = executableLines(/<script>([\s\S]*?)<\/script>/.exec(source)?.[1] ?? '');

  /**
   * Constructs that would mean a decision is being made here rather than in a module.
   *
   * Not an exhaustive list of logic — such a list does not exist — but the specific things
   * a contributor moving resolution into this file would have to write. `customElements`
   * and `createElement` are the mount path; `registry` is the membership test; the
   * control-flow keywords are what any of it would need to branch on.
   */
  const FORBIDDEN = Object.freeze([
    'fetch',
    'customElements',
    'createElement',
    'registry',
    'await',
    'if',
    'for',
    'while',
    'try',
    'switch',
  ]);

  /**
   * The statement bound.
   *
   * Five today: four imports and one default export. Twelve is the bound, which is
   * generous on purpose — this is a tripwire for a structural change and not a style
   * ruler, and a bound so tight that adding a prop trips it is a bound somebody raises
   * without reading why it was there.
   */
  const STATEMENT_BOUND = 12;

  it('found the script block and it is the right one', () => {
    // Anti-vacuity, first, and it is not ceremonial here: a regular expression that
    // matched nothing returns '' and satisfies every assertion below about what the block
    // does not contain, including the statement count.
    expect(script.length).toBeGreaterThan(100);
    expect(script).toContain('defineComponent');
    expect(script).toContain('WnCustomFieldSlot');
  });

  it('delegates to the modules the walk can read', () => {
    // The positive half. A component that imported nothing from `./custom-field/` would
    // pass every absence below by doing nothing at all.
    expect(script).toContain("from './custom-field/slot.js'");
    expect(script).toContain('useCustomFieldSlot');
  });

  it('makes no decision of its own', () => {
    const offenders = FORBIDDEN.filter((word) => new RegExp(`\\b${word}\\b`).test(script));
    expect(offenders).toEqual([]);
  });

  it('stays below the statement bound', () => {
    // Semicolons as the proxy for statements, which is exact enough under Prettier's
    // formatting and needs no parser — the same trade every scan in this file makes.
    const statements = (script.match(/;/g) ?? []).length;
    expect(statements).toBeLessThanOrEqual(STATEMENT_BOUND);
  });
});
