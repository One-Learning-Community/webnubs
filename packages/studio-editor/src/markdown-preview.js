// A parsed Markdown tree to component nodes, through a closed exhaustive renderer.
//
// THIS IS THE SAME SHAPE THE VIEWER USES TO RENDER TO TEMPLATES, and the shape is
// the security property. The project's rich-text rule fixes it: the tree is rendered to nodes,
// never to `unsafeHTML`, never to `v-html`, and no markup STRING is formed at any
// point on this path. There is nothing here for a sanitiser to have to be trusted
// about, because there is nothing to sanitise — `h()` builds elements through the
// framework's own node constructor and text is text.
//
// WHY IT IS A CLOSED SET AND NOT A LOOKUP WITH A FALLBACK. An unrecognised node type
// throws, loudly, naming the type. The alternative — return `null` for anything
// unknown — renders NOTHING for that node and its whole subtree, which is a document
// silently missing a paragraph. This project prefers loud: the exhaustive branch is
// what makes a Markdown subset extension (a new micromark sub-extension, a spec
// minor) fail at the moment it is added rather than at the moment an author uses it.
//
// NO `html` BRANCH EXISTS, AND THAT IS A STATEMENT RATHER THAN AN OMISSION.
// `@webnubs/markdown` disables `htmlFlow` and `htmlText` at the TOKENIZER, so no
// `html` node can exist in a tree this renderer is handed. If one ever arrives, it
// arrived from a parser this repository did not configure, and the right response is
// the loud failure rather than a branch that decides what to do with it.
//
// THE URL POLICY IS SUPPLIED BY THE CALLER AND DEFAULTS TO REFUSING EVERYTHING.
// There is no branch that emits an address the caller has not approved. That is
// deliberate: this module must not import `@webnubs/content-validate` — the studio
// has exactly one call site into the validator (`validate-field.js`) and a second
// one here would be a second answer to "is this link acceptable". Taking the policy
// as an argument keeps the renderer's guarantee structural: with no policy, no
// address is emitted at all.
//
// AND LINK REFERENCE DEFINITIONS ARE RESOLVED THROUGH THE SAME CHECK. This is the
// bypass that was measured, in the renderer rather than in the validator:
//
//     parseBlock('[x][ref]\n\n[ref]: &#106;avascript:alert(1)')
//
// produces a `linkReference` that carries NO url and a `definition` that carries the
// decoded one. A renderer that checked `link` and `image` nodes and rendered
// `linkReference` by looking the definition up would emit the address without ever
// having tested it. The definitions are collected first and every resolved address
// goes through the caller's policy on the way out, so the reference path and the
// direct path have exactly one check between them.
//
// This module imports `vue`.

import { h } from 'vue';

/**
 * The heading tags, indexed by depth after a range test.
 *
 * A TAG NAME BUILT FROM PARSED DATA IS A NAME THE BROWSER CONSTRUCTS AN ELEMENT
 * FROM, so the depth is checked against this array's bounds before it indexes it —
 * the ordering `packages/widget-base/src/grant.js` establishes, applied to a number
 * rather than to a string. `'h' + depth` would be a template that produces whatever
 * the parser happened to put there.
 *
 * @type {ReadonlyArray<string>}
 */
const HEADING_TAGS = Object.freeze(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

/**
 * One renderer per node type the two tiers can produce.
 *
 * A MAP RATHER THAN A `switch`, so the closed set is DERIVED from the branches
 * instead of restated beside them. {@link NODE_TYPES} is this object's own keys, so
 * a branch added without a name, or a name added without a branch, is not
 * expressible. `adapt/builtins.js` makes the same argument about its component map.
 *
 * Null-prototype: a node's `type` is a string that came out of a parser, and even
 * with the membership test below running first, an object that could answer to
 * `constructor` is one fewer thing to reason about.
 *
 * @type {Readonly<Record<string, (node: object, ctx: object) => unknown>>}
 */
const RENDERERS = Object.freeze(
  Object.assign(Object.create(null), {
    root: (node, ctx) => h('div', { class: 'wn-md' }, children(node, ctx)),

    paragraph: (node, ctx) => h('p', { class: 'wn-md__p' }, children(node, ctx)),

    heading: (node, ctx) => {
      // Bounds tested before the index. See `HEADING_TAGS`.
      const depth = node.depth;
      const tag =
        Number.isInteger(depth) && depth >= 1 && depth <= 6 ? HEADING_TAGS[depth - 1] : 'p';
      return h(tag, { class: 'wn-md__h' }, children(node, ctx));
    },

    thematicBreak: () => h('hr', { class: 'wn-md__hr' }),

    blockquote: (node, ctx) => h('blockquote', { class: 'wn-md__quote' }, children(node, ctx)),

    list: (node, ctx) =>
      h(
        node.ordered === true ? 'ol' : 'ul',
        { class: 'wn-md__list', start: node.ordered === true ? (node.start ?? 1) : undefined },
        children(node, ctx),
      ),

    listItem: (node, ctx) => {
      // A GFM task list item. The box is disabled and hidden from the accessibility
      // tree: it is a rendering of a character the author typed, not a control, and
      // an operable checkbox in a preview is a control that changes nothing.
      const box =
        node.checked === true || node.checked === false
          ? [
              h('input', {
                type: 'checkbox',
                checked: node.checked,
                disabled: true,
                'aria-hidden': 'true',
              }),
            ]
          : [];
      return h('li', { class: 'wn-md__item' }, [...box, ...children(node, ctx)]);
    },

    // A FENCED OR INDENTED CODE BLOCK. `node.value` is TEXT and is passed as a text
    // child, which is the whole reason this renderer exists rather than a string
    // template: the contents of a code block are the one place an author most
    // plausibly types markup, and here it can only ever be characters on a screen.
    code: (node) =>
      h('pre', { class: 'wn-md__pre' }, [h('code', { class: 'wn-md__code' }, textOf(node.value))]),

    inlineCode: (node) => h('code', { class: 'wn-md__code' }, textOf(node.value)),

    text: (node) => textOf(node.value),

    emphasis: (node, ctx) => h('em', null, children(node, ctx)),

    strong: (node, ctx) => h('strong', null, children(node, ctx)),

    delete: (node, ctx) => h('del', null, children(node, ctx)),

    break: () => h('br'),

    link: (node, ctx) => anchor(node.url, node, ctx),

    image: (node, ctx) => picture(node.url, node, ctx),

    // A reference USE. It carries no address; the address is on the definition, which
    // is why the definitions are collected before anything is rendered. See this
    // file's header for the bypass this closes.
    linkReference: (node, ctx) => anchor(ctx.definitions.get(identifierOf(node)), node, ctx),

    imageReference: (node, ctx) => picture(ctx.definitions.get(identifierOf(node)), node, ctx),

    // A reference DEFINITION renders nothing. It is document metadata: the author
    // sees its effect at the place the reference is used, and rendering the raw
    // address here would put an unchecked string on screen for no benefit.
    definition: () => null,

    table: (node, ctx) => {
      const rows = Array.isArray(node.children) ? node.children : [];
      const [head, ...body] = rows;
      return h('table', { class: 'wn-md__table' }, [
        head === undefined ? null : h('thead', null, [render(head, { ...ctx, headerRow: true })]),
        h(
          'tbody',
          null,
          body.map((row) => render(row, { ...ctx, headerRow: false })),
        ),
      ]);
    },

    tableRow: (node, ctx) => h('tr', null, children(node, ctx)),

    tableCell: (node, ctx) => h(ctx.headerRow === true ? 'th' : 'td', null, children(node, ctx)),
  }),
);

/**
 * Every node type this renderer knows, derived from the branches above.
 *
 * Exported so `flattening.js` can compare the two tiers against the same closed set
 * this renders, rather than against a second list that would drift from it.
 *
 * @type {ReadonlyArray<string>}
 */
export const NODE_TYPES = Object.freeze(Object.keys(RENDERERS));

/** The same set for the membership test that runs before {@link RENDERERS} is indexed. */
const KNOWN_TYPES = Object.freeze(new Set(NODE_TYPES));

/**
 * Render a parsed Markdown tree to component nodes.
 *
 * @param {unknown} tree An mdast tree from `@webnubs/markdown`.
 * @param {object} [options]
 * @param {(url: string) => boolean} [options.isAllowedUrl] Whether an address may be
 *   emitted. DEFAULTS TO REFUSING EVERY ONE: a caller with no policy gets a document
 *   with no addresses in it, which is the safe answer and the loud one — the link
 *   text is still rendered, so an author can see the link is not live.
 * @returns {unknown} A vnode.
 * @throws {Error} Naming any node type this renderer has no branch for.
 */
export function renderMarkdown(tree, options = {}) {
  const { isAllowedUrl = () => false } = options;
  return render(tree, {
    isAllowedUrl,
    definitions: collectDefinitions(tree),
    headerRow: false,
  });
}

/**
 * Dispatch one node.
 *
 * MEMBERSHIP FIRST, INDEX SECOND, THROW LAST. The type is a string a parser put
 * there; testing it against the closed set before it reaches an index operation is
 * the ordering `grant.js` establishes, and the throw is what makes an omission fail
 * visibly instead of rendering nothing.
 *
 * @param {unknown} node
 * @param {object} ctx
 * @returns {unknown}
 */
function render(node, ctx) {
  if (node === null || typeof node !== 'object') return null;

  const type = /** @type {{type?: unknown}} */ (node).type;
  if (typeof type !== 'string' || !KNOWN_TYPES.has(type)) {
    throw new Error(
      `The Markdown preview has no branch for the node type ${JSON.stringify(type)}. ` +
        `The renderer is a CLOSED set over ${NODE_TYPES.length} types, deliberately: an ` +
        'unrecognised type fails here rather than rendering nothing, so widening the ' +
        'Markdown subset is a visible change. Adding a micromark sub-extension requires a ' +
        'matching branch in this file and a specification minor.',
    );
  }

  return RENDERERS[type](/** @type {object} */ (node), ctx);
}

/**
 * @param {object} node
 * @param {object} ctx
 * @returns {unknown[]}
 */
function children(node, ctx) {
  const list = /** @type {{children?: unknown}} */ (node).children;
  return Array.isArray(list) ? list.map((child) => render(child, ctx)) : [];
}

/**
 * A node's text, as a string, whatever the parser put in `value`.
 *
 * @param {unknown} value
 * @returns {string}
 */
const textOf = (value) => (typeof value === 'string' ? value : '');

/**
 * The identifier a reference node resolves through.
 *
 * mdast normalises `identifier` to lower case; the definitions map is keyed the same
 * way, so a reference written in a different case still resolves — and resolves to
 * the same address the renderer would otherwise emit unchecked.
 *
 * @param {object} node
 * @returns {string}
 */
const identifierOf = (node) => {
  const identifier = /** @type {{identifier?: unknown}} */ (node).identifier;
  return typeof identifier === 'string' ? identifier.toLowerCase() : '';
};

/**
 * Every reference definition in the tree, keyed by identifier.
 *
 * Collected in a pass of its own, before rendering, because a definition may appear
 * anywhere in the document — including after the reference that uses it, which is
 * the ordinary way people write them.
 *
 * WHEN ONE IDENTIFIER IS DECLARED TWICE THE FIRST DECLARATION WINS. That is
 * CommonMark's rule, not a preference, and both halves of the code below are needed
 * to implement it:
 *
 *  - the walk proceeds in DOCUMENT ORDER, by pushing children reversed so that
 *    popping visits them left to right. This is the idiom `flattening.js` already
 *    uses for the same reason; a plain `push(...children)` with `pop()` is
 *    last-in-first-out and visits a document backwards.
 *  - the write is CONDITIONAL on the identifier not already being present. An
 *    unconditional `set` makes the surviving definition a property of this walk's
 *    traversal order rather than of the document, which is a fact about the code
 *    that no author can see.
 *
 * Neither half suffices alone: with an unconditional write, document order still
 * leaves the LAST definition standing; with a conditional write over a reversed
 * walk, the first one written is the last one in the document. The three-definition
 * case in `test/markdown-field.test.js` is what distinguishes them.
 *
 * The stake is not a bypass — every candidate goes through the same allowed-URL test
 * downstream — but a preview that resolved a reference to a different target from the
 * one the viewer resolves, on a document that is perfectly legal Markdown, shows an
 * author a link they are not publishing.
 *
 * @param {unknown} tree
 * @returns {Map<string, string>}
 */
function collectDefinitions(tree) {
  /** @type {Map<string, string>} */
  const found = new Map();
  /** @type {unknown[]} */
  const stack = [tree];

  while (stack.length > 0) {
    const node = stack.pop();
    if (node === null || typeof node !== 'object') continue;

    const record = /** @type {{type?: unknown, url?: unknown, children?: unknown}} */ (node);
    if (record.type === 'definition' && typeof record.url === 'string') {
      const identifier = identifierOf(/** @type {object} */ (node));
      if (!found.has(identifier)) found.set(identifier, record.url);
    }
    if (Array.isArray(record.children)) {
      for (let index = record.children.length - 1; index >= 0; index -= 1) {
        stack.push(record.children[index]);
      }
    }
  }

  return found;
}

/**
 * A link, with or without an address.
 *
 * ONE FUNCTION FOR BOTH THE DIRECT AND THE REFERENCE PATH, which is what makes "the
 * closed renderer has no branch that emits a raw address without the check" true
 * rather than nearly true. When the address is refused the anchor becomes a span
 * carrying the same text: the author sees their words, and sees that the link is not
 * live, and nothing navigable is produced.
 *
 * @param {unknown} url
 * @param {object} node
 * @param {object} ctx
 * @returns {unknown}
 */
function anchor(url, node, ctx) {
  const allowed = typeof url === 'string' && ctx.isAllowedUrl(url);
  return allowed
    ? h('a', { class: 'wn-md__link', href: url, rel: 'noopener noreferrer' }, children(node, ctx))
    : h('span', { class: 'wn-md__link wn-md__link--refused' }, children(node, ctx));
}

/**
 * An image, with or without an address. Same rule, same reason.
 *
 * A refused image renders its ALT TEXT rather than a broken box, because the alt is
 * what the author wrote to describe the picture and it is the only part of the node
 * that is safe to show.
 *
 * @param {unknown} url
 * @param {object} node
 * @param {object} ctx
 * @returns {unknown}
 */
function picture(url, node, ctx) {
  const alt = typeof node.alt === 'string' ? node.alt : '';
  return typeof url === 'string' && ctx.isAllowedUrl(url)
    ? h('img', { class: 'wn-md__image', src: url, alt })
    : h('span', { class: 'wn-md__image wn-md__image--refused' }, alt);
}
