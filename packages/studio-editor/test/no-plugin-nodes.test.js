// The structural guard: what the adapter cannot emit, and what it cannot import.
//
// EVERY ASSERTION HERE IS AN ABSENCE, WHICH IS WHY EVERY BLOCK BEGINS BY PROVING
// IT FOUND SOMETHING. A tree walk that stopped at the root reports no forbidden
// node. A module walk that failed to resolve a directory reports no forbidden
// import. Both pass forever, and both look exactly like a guard doing its job.
// `packages/widget-base/test/no-lit-in-main.test.js` established the discipline
// and this file follows it: prove the scan found something before believing what
// it did not find.
//
// The three properties, and why each one is a security property rather than a
// tidiness one:
//
//  1. NO NODE KIND REQUIRES THE RENDER LIBRARY'S PLUGIN. `$formkit` is desugared
//     into `{$cmp: 'FormKit'}`, and that component only works once
//     `app.use(plugin, defaultConfig())` has wired the library's input, rule,
//     theme and validation packages into the render path. One such node would
//     re-import the validation engine D-16 requires to be ABSENT rather than
//     disabled, and the studio would then have two validators with two opinions —
//     an author told their content is valid by one and a learner shown a failure
//     by the other, which is the divergence SCHEMA-03 exists to prevent.
//
//  2. NO STRING REACHES A POSITION THE LIBRARY COMPILES. The six compiled
//     positions were read out of `@formkit/vue@2.1.2` and `@formkit/core@2.1.2`
//     source and are enumerated in `src/adapt/layout.js`. The one that surprises
//     people is `props`: `parseAttrs` compiles any string value beginning with
//     `$`. The adapter's answer is the library's own `__raw__` prefix, applied to
//     every key without exception, and the assertion below is over the KEYS rather
//     than over the values — so it holds whatever a fixture happens to contain and
//     cannot be satisfied by a fixture that avoids the dangerous strings.
//
//  3. THE ADAPTER IMPORTS NO VIEW FRAMEWORK. Asserted from source text over the
//     reachable graph rather than by importing the module, for the reason
//     `no-lit-in-main.test.js` gives: a dynamic import resolves through Node's
//     loader, which would follow a `vue` specifier into `node_modules` and report
//     success, because the module does load fine. Reading the files is what makes
//     the specifier itself the thing under test.
//
// MUTATION-CHECKED. Each of the three was deliberately broken and observed to
// fail, naming the cause, before this file was believed: an emitted node was given
// a `$formkit` key, a `props` key was written without the prefix, and `layout.js`
// was given an `import { h } from 'vue'`. Restored and re-verified in all three
// cases.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { COMPONENT_NAMES, ELEMENT_TAGS, RAW } from '../src/adapt/builtins.js';
import { adapt } from '../src/adapt/layout.js';
import { completeSchema, hostileStringSchema } from './fixtures/schema.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ADAPTER = resolve(HERE, '../src/adapt/layout.js');

/**
 * The keys a render-library schema node can carry that are evaluated rather than
 * displayed, plus the node kind that requires the plugin.
 *
 * Read out of the library's source, not its documentation. `if`/`then`/`else` are
 * the conditional forms, `for` is the iterator, `bind` is an attribute object
 * resolved through the same compiler, and `$formkit` is the sugar that becomes the
 * plugin-requiring component.
 */
const FORBIDDEN_NODE_KEYS = Object.freeze(['$formkit', 'if', 'then', 'else', 'for', 'bind']);

/**
 * Every specifier form that creates an edge in the module graph.
 *
 * A REGULAR EXPRESSION OVER TEXT AND NOT A PARSER, for the reason in this file's
 * header: reading the files is what makes the specifier itself the thing under
 * test. The cost is that the scan cannot tell code from prose, and the word "from"
 * immediately before a quote is a perfectly ordinary thing for an English sentence
 * to contain. This walk hit it twice while being written — once on an error message
 * in `builtins.js`, then again on the comment added to explain the first — which is
 * why {@link executableLines} exists.
 */
const SPECIFIER_PATTERNS = [/\bfrom\s*['"]([^'"]+)['"]/g, /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g];

const isRelative = (specifier) => specifier.startsWith('./') || specifier.startsWith('../');

/**
 * Strip comments, so the scan runs over code.
 *
 * A COMMENT CREATES NO MODULE-GRAPH EDGE, so removing comments makes this walk
 * strictly more accurate rather than more forgiving — the only thing it stops
 * finding is an import that was already not an import. `packages/studio-editor`
 * already established the technique: `formkit-layout-engine.test.js` filters its
 * own comments out before searching its own source, for exactly this reason and
 * after exactly this failure.
 *
 * It assumes this repository's two comment shapes: a full-line `//`, and a block
 * comment formatted with each body line beginning `*`. A TRAILING comment on a line
 * of code survives the filter — stated because it is the gap, and because the right
 * response to hitting it is to move the comment onto its own line rather than to
 * widen this function.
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
 * Walk the reachable graph from one entry, reading each module as text.
 *
 * @param {string} entry
 * @returns {{visited: Set<string>, bare: Map<string, string[]>}}
 */
function walkGraph(entry) {
  const visited = new Set();
  /** @type {Map<string, string[]>} */
  const bare = new Map();
  /** Total length of the code actually scanned, so a filter that ate a file shows. */
  let scanned = 0;
  const queue = [entry];

  while (queue.length > 0) {
    const file = queue.pop();
    if (visited.has(file)) continue;
    visited.add(file);

    const source = executableLines(readFileSync(file, 'utf8'));
    scanned += source.length;

    for (const pattern of SPECIFIER_PATTERNS) {
      // A fresh lastIndex per file: a `g`-flagged regular expression is stateful,
      // and reusing one across files without resetting skips matches in a way that
      // looks like a clean result.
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

  return { visited, bare, scanned };
}

/**
 * Every node of an emitted tree, in document order.
 *
 * It descends through `children` only, which is the sole nesting position the
 * adapter emits. If a future node kind nested elsewhere, this walk would miss it —
 * so the visited-count assertion below is not merely anti-vacuity for a broken
 * walk, it is also the thing that notices a new nesting position was added and
 * this walk was not taught about it.
 */
function flatten(nodes, out = []) {
  for (const node of nodes) {
    out.push(node);
    if (Array.isArray(node.children)) flatten(node.children, out);
  }
  return out;
}

/** Every `attrs` and `props` object in a tree, paired with its node. */
const propertyBags = (nodes) =>
  flatten(nodes).flatMap((node) =>
    [node.attrs, node.props].filter((bag) => bag !== undefined).map((bag) => ({ node, bag })),
  );

describe('the emitted tree carries no node kind that would require the plugin', () => {
  const tree = adapt(completeSchema());
  const nodes = flatten(tree);

  it('visited at least one node per field of the fixture before concluding anything', () => {
    // The fixture declares fourteen top-level fields, two inside an object group,
    // and four inside a repeatable group's item template — twenty field nodes, plus
    // the stack element. Twenty is the floor rather than the exact count so that
    // adding a field to the fixture is not a failing test here, while a walk that
    // visited only the root is.
    expect(nodes.length).toBeGreaterThanOrEqual(20);
  });

  it('names no forbidden key on any node', () => {
    // A list rather than a count: a count says something broke, a list says what
    // and where.
    const offenders = nodes.flatMap((node) =>
      FORBIDDEN_NODE_KEYS.filter((key) => key in node).map(
        (key) => `${key} on ${node.$el ?? node.$cmp}`,
      ),
    );

    expect(offenders).toEqual([]);
  });

  it('emits element nodes only with tags this repository chose', () => {
    const tags = nodes.filter((node) => '$el' in node).map((node) => node.$el);

    expect(tags.length).toBeGreaterThanOrEqual(1);
    expect(tags.filter((tag) => !ELEMENT_TAGS.includes(tag))).toEqual([]);
  });

  it('emits component nodes only with names from the closed built-in map', () => {
    const names = nodes.filter((node) => '$cmp' in node).map((node) => node.$cmp);

    expect(names.length).toBeGreaterThanOrEqual(20);
    expect(names.filter((name) => !COMPONENT_NAMES.includes(name))).toEqual([]);
  });

  it('gives every node exactly one kind, so nothing is both an element and a component', () => {
    expect(nodes.filter((node) => '$el' in node && '$cmp' in node)).toEqual([]);
    expect(nodes.filter((node) => !('$el' in node) && !('$cmp' in node))).toEqual([]);
  });

  it('nests only through an array of children, never through a string', () => {
    // A string `children` beginning with `$` is compiled by the library. Emitting
    // arrays only closes that position by construction rather than by inspecting
    // what the strings happen to be.
    const stringChildren = nodes.filter((node) => typeof node.children === 'string');
    expect(stringChildren).toEqual([]);
  });
});

describe('no schema-supplied string can reach a compiled position', () => {
  // The hostile fixture's labels and descriptions are expression fragments the
  // library's compiler would accept. They must appear in the tree — the author has
  // to see what their catalog key is — and they must appear only where the library
  // takes a value literally.
  const tree = adapt(hostileStringSchema());
  const bags = propertyBags(tree);
  const hostile = ['$__proto__.constructor', '$get(1).value', '$slots.default'];

  it('found the hostile strings in the tree at all', () => {
    // Anti-vacuity. An adapter that dropped these strings entirely would satisfy
    // every absence assertion below while rendering a form with no labels.
    const values = bags.flatMap(({ bag }) => Object.values(bag));
    expect(hostile.filter((value) => values.includes(value))).toEqual(hostile);
  });

  it('prefixes every attrs and props key, in every tree, without exception', () => {
    // OVER THE KEYS, NOT OVER THE VALUES, and that is the whole strength of it.
    // A check that looked for `$`-leading values would pass on any fixture that
    // happened not to contain one, and would keep passing after a future edit
    // started routing a widget string through an unprefixed key. This one cannot
    // be satisfied by a lucky fixture.
    const everyBag = [...propertyBags(adapt(completeSchema())), ...bags];

    expect(everyBag.length).toBeGreaterThanOrEqual(21);

    const unprefixed = everyBag.flatMap(({ node, bag }) =>
      Object.keys(bag)
        .filter((key) => !key.startsWith(RAW))
        .map((key) => `${key} on ${node.$el ?? node.$cmp}`),
    );

    expect(unprefixed).toEqual([]);
  });
});

describe('the adapter reaches no view framework', () => {
  const { visited, bare, scanned } = walkGraph(ADAPTER);

  it('reached the modules the adapter is built from rather than stopping at the entry', () => {
    // Three today: the adapter, the built-in map, and the schema reader. Three is
    // the floor rather than the exact count so that splitting a file is not a
    // failing test, while a walk that visited only the entry is.
    expect(visited.size).toBeGreaterThanOrEqual(3);
  });

  it('scanned real code rather than three files the comment filter emptied', () => {
    // The second half of the anti-vacuity assertion, and the one the filter made
    // necessary. Three files were visited; a filter that returned '' for each of
    // them would leave the visited count untouched and every absence below
    // satisfied. These modules carry more comment than code, so the floor is set
    // against what remains rather than against their size on disk.
    expect(scanned).toBeGreaterThan(2000);
  });

  it('names exactly one specifier it does not resolve itself, and it is the vocabulary', () => {
    // An enumerated set rather than a substring search for `vue`, for the reason
    // `no-lit-in-main.test.js` gives about searching for `lit`: a substring check is
    // noisy from the first day and a noisy check is one people widen until it says
    // nothing. This fails on `vue`, on `@formkit/vue`, and on `node:fs` alike,
    // without anyone having had to predict which one would turn up.
    expect([...bare.keys()]).toEqual(['@webnubs/form-schema/vocabulary']);
  });

  it('names no Vue or render-library entry point anywhere in the graph', () => {
    // Redundant against the assertion above and kept deliberately. That one is the
    // general rule; this is the specific claim the module header, the package
    // description and D-16 all make in prose. If the general rule is ever relaxed
    // for some good reason nobody has thought of yet, this must not be relaxed with
    // it by accident.
    const framework = ['vue', '@formkit/vue', '@formkit/core', 'vitest-browser-vue'];
    expect(framework.filter((entry) => bare.has(entry))).toEqual([]);
  });

  it('names no single-file component anywhere in the graph', () => {
    // The source-text walker does not parse a `.vue` file's `<script>` block, so a
    // graph that reached one would be a graph this walk under-reports. Keeping
    // adapter logic in plain modules is what makes the walk complete, and this is
    // the assertion that keeps it that way.
    const components = [...visited, ...bare.keys()].filter((path) => path.endsWith('.vue'));
    expect(components).toEqual([]);
  });
});
