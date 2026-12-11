// A parsed Markdown tree to DOM nodes, through a closed exhaustive renderer.
//
// This is `@webnubs/markdown-lit`'s renderer transcribed branch for branch to plain DOM, so any
// framework that can hold a node (Lit, Solid, a bare HTMLElement) renders authored text the
// same way and no framework is a dependency of the security property. While both packages
// exist, `test/browser/parity.test.js` pins this file's output to markdown-lit's.
//
// NO MARKUP STRING IS FORMED AT ANY POINT ON THIS PATH. Every element is made with
// `document.createElement` from a tag name written literally in this file, every author value
// reaches the page as a text node or through `setAttribute`, and neither parses. There is
// nothing here for a sanitiser to be trusted about. The forms that would break that are listed
// once, in `packages/eslint-config`'s `BANNED_FORMS`, which lints this package. TEXT-016.
//
// THE SET IS CLOSED. An unrecognised node type throws, naming the type, rather than rendering
// nothing for it and its whole subtree. Widening the Markdown subset therefore fails here at
// the moment it is made, not when an author first uses it. TEXT-013, TEXT-014.
//
// THERE IS NO `html` BRANCH. `@webnubs/markdown` disables `htmlFlow` and `htmlText` at the
// tokenizer, so no `html` node can reach this file from a tree that package produced. One that
// arrives anyway came from a parser this repository did not configure, and the loud throw is
// the right answer. Do not add a sanitiser here.
//
// THE URL POLICY IS THE CALLER'S AND DEFAULTS TO REFUSING EVERYTHING. No branch emits an
// address the policy has not approved. Link reference definitions are collected first and
// every resolved address goes through the same check, which closes the measured bypass:
// `[x][ref]\n\n[ref]: &#106;avascript:alert(1)` puts the decoded address on the `definition`
// node and none on the `linkReference`. TEXT-010, TEXT-011.
//
// CHANGE ONE, CHANGE ALL. This file, markdown-lit's `render.js` and the studio's
// `markdown-preview.js` render the same closed set; a re-derived renderer is how a closed
// property re-opens.

import { parseBlock, parseInline } from '@webnubs/markdown';

const DEFAULT_CLASS_PREFIX = 'wn-md';
const OPTION_KEYS = Object.freeze(['urlPolicy', 'classPrefix']);
const HEADING_TAGS = Object.freeze(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const PERMITTED_SCHEMES = Object.freeze(new Set(['https:']));

/**
 * An element from a literal tag name, with literal attribute names and bound values.
 *
 * @param {string} tag Always a literal from this file, never from the tree.
 * @param {Array<[string, string]>} [attributes]
 * @param {Array<Node | null>} [kids]
 * @returns {HTMLElement}
 */
function el(tag, attributes = [], kids = []) {
  const element = document.createElement(tag);
  for (const [name, value] of attributes) element.setAttribute(name, value);
  for (const kid of kids) if (kid !== null) element.append(kid);
  return element;
}

const RENDERERS = Object.freeze(
  Object.assign(Object.create(null), {
    root: (node, ctx) => el('div', [['class', cls(ctx, 'md')]], children(node, ctx)),
    paragraph: (node, ctx) => el('p', [['class', cls(ctx, 'p')]], children(node, ctx)),
    heading: (node, ctx) => {
      const depth = node.depth;
      const tag =
        Number.isInteger(depth) && depth >= 1 && depth <= HEADING_TAGS.length
          ? HEADING_TAGS[depth - 1]
          : 'p';
      return el(tag, [['class', cls(ctx, 'h')]], children(node, ctx));
    },
    thematicBreak: (node, ctx) => el('hr', [['class', cls(ctx, 'hr')]]),
    blockquote: (node, ctx) =>
      el('blockquote', [['class', cls(ctx, 'quote')]], children(node, ctx)),
    list: (node, ctx) =>
      node.ordered === true
        ? el(
            'ol',
            [
              ['class', cls(ctx, 'list')],
              ['start', String(node.start ?? 1)],
            ],
            children(node, ctx),
          )
        : el('ul', [['class', cls(ctx, 'list')]], children(node, ctx)),
    listItem: (node, ctx) => {
      let box = null;
      if (node.checked === true || node.checked === false) {
        box = el('input', [
          ['type', 'checkbox'],
          ['disabled', ''],
          ['aria-hidden', 'true'],
        ]);
        box.checked = node.checked;
      }
      return el('li', [['class', cls(ctx, 'item')]], [box, ...children(node, ctx)]);
    },
    code: (node, ctx) =>
      el(
        'pre',
        [['class', cls(ctx, 'pre')]],
        [el('code', [['class', cls(ctx, 'code')]], [textValue(node.value)])],
      ),
    inlineCode: (node, ctx) => el('code', [['class', cls(ctx, 'code')]], [textValue(node.value)]),
    text: (node) => textValue(node.value),
    emphasis: (node, ctx) => el('em', [], children(node, ctx)),
    strong: (node, ctx) => el('strong', [], children(node, ctx)),
    delete: (node, ctx) => el('del', [], children(node, ctx)),
    break: () => el('br'),
    link: (node, ctx) => anchor(node.url, node, ctx),
    image: (node, ctx) => picture(node.url, node, ctx),
    linkReference: (node, ctx) => anchor(ctx.definitions.get(identifierOf(node)), node, ctx),
    imageReference: (node, ctx) => picture(ctx.definitions.get(identifierOf(node)), node, ctx),
    definition: () => null,
    table: (node, ctx) => {
      const rows = Array.isArray(node.children) ? node.children : [];
      const [head, ...body] = rows;
      return el(
        'table',
        [['class', cls(ctx, 'table')]],
        [
          head === undefined ? null : el('thead', [], [render(head, { ...ctx, headerRow: true })]),
          el(
            'tbody',
            [],
            body.map((row) => render(row, { ...ctx, headerRow: false })),
          ),
        ],
      );
    },
    tableRow: (node, ctx) => el('tr', [], children(node, ctx)),
    tableCell: (node, ctx) => el(ctx.headerRow === true ? 'th' : 'td', [], children(node, ctx)),
  }),
);

/** The closed set of node types this renderer has a branch for. */
export const NODE_TYPES = Object.freeze(Object.keys(RENDERERS));
const KNOWN_TYPES = Object.freeze(new Set(NODE_TYPES));

/**
 * Render a parsed tree to a DOM node.
 *
 * @param {object} tree An mdast tree from `@webnubs/markdown`.
 * @param {{urlPolicy?: (url: string) => boolean, classPrefix?: string}} [options]
 * @returns {Node | null} The rendered node, or `null` for a tree that renders nothing.
 */
export function renderMarkdown(tree, options = {}) {
  assertKnownOptions(options);
  const { urlPolicy = () => false, classPrefix = DEFAULT_CLASS_PREFIX } = options;
  if (typeof urlPolicy !== 'function') {
    throw new TypeError(
      'renderMarkdown was given a `urlPolicy` that is not a function. The policy is called ' +
        'once per candidate address and must answer with a boolean; there is deliberately no ' +
        'way to admit every address without one.',
    );
  }
  if (typeof classPrefix !== 'string') {
    throw new TypeError('renderMarkdown was given a `classPrefix` that is not a string.');
  }
  return render(tree, {
    urlPolicy,
    classPrefix,
    definitions: collectDefinitions(tree),
    headerRow: false,
  });
}

/**
 * Parse with the inline tier and render. A fresh node on every call.
 *
 * @param {string} source
 * @param {{urlPolicy?: (url: string) => boolean, classPrefix?: string}} [options]
 * @returns {Node | null}
 */
export function inline(source, options) {
  return renderMarkdown(parseInline(typeof source === 'string' ? source : ''), options);
}

/**
 * Parse with the block tier and render. A fresh node on every call.
 *
 * @param {string} source
 * @param {{urlPolicy?: (url: string) => boolean, classPrefix?: string}} [options]
 * @returns {Node | null}
 */
export function block(source, options) {
  return renderMarkdown(parseBlock(typeof source === 'string' ? source : ''), options);
}

/**
 * The `https:`-only policy (TEXT-010): membership of the decoded scheme in the permitted set.
 * An address that does not parse as an absolute URL is refused.
 *
 * @param {unknown} url
 * @returns {boolean}
 */
export function httpsOnly(url) {
  if (typeof url !== 'string') return false;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return PERMITTED_SCHEMES.has(parsed.protocol.toLowerCase());
}

function assertKnownOptions(options) {
  if (options === null || typeof options !== 'object') {
    throw new TypeError(
      `renderMarkdown's second argument must be an options object, received ${options === null ? 'null' : typeof options}.`,
    );
  }
  const unknown = Object.keys(options).filter((key) => !OPTION_KEYS.includes(key));
  if (unknown.length > 0) {
    throw new Error(
      `renderMarkdown does not accept the option ${unknown.map((k) => JSON.stringify(k)).join(', ')}. ` +
        `It accepts exactly ${OPTION_KEYS.join(' and ')}. An unrecognised key would otherwise ` +
        'leave the refuse-everything default in place, so a misspelling would render a document ' +
        'with no working links and no error.',
    );
  }
}

function render(node, ctx) {
  if (node === null || typeof node !== 'object') return null;
  const type = /** @type {{type?: unknown}} */ (node).type;
  if (typeof type !== 'string' || !KNOWN_TYPES.has(type)) {
    throw new Error(
      `The DOM Markdown renderer has no branch for the node type ${JSON.stringify(type)}. ` +
        `The renderer is a CLOSED set over ${NODE_TYPES.length} types, deliberately: an ` +
        'unrecognised type fails here rather than rendering nothing, so widening the Markdown ' +
        'subset is a visible change. Adding a micromark sub-extension requires a matching ' +
        'branch in this file and a specification minor.',
    );
  }
  return RENDERERS[type](node, ctx);
}

function children(node, ctx) {
  const list = /** @type {{children?: unknown}} */ (node).children;
  if (!Array.isArray(list)) return [];
  return list.map((child) => render(child, ctx));
}

const textValue = (value) =>
  typeof value === 'string' && value.length > 0 ? document.createTextNode(value) : null;

const cls = (ctx, suffix) => `${ctx.classPrefix}__${suffix}`;

const identifierOf = (node) => {
  const identifier = /** @type {{identifier?: unknown}} */ (node).identifier;
  return typeof identifier === 'string' ? identifier.toLowerCase() : '';
};

/** Every definition's address by identifier; the first declaration wins, as CommonMark says. */
function collectDefinitions(tree) {
  const found = new Map();
  const stack = [tree];
  while (stack.length > 0) {
    const node = stack.pop();
    if (node === null || typeof node !== 'object') continue;
    const record = /** @type {{type?: unknown, url?: unknown, children?: unknown}} */ (node);
    if (record.type === 'definition' && typeof record.url === 'string') {
      const identifier = identifierOf(node);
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

function anchor(url, node, ctx) {
  const base = cls(ctx, 'link');
  return isAllowed(url, ctx)
    ? el(
        'a',
        [
          ['rel', 'noopener noreferrer'],
          ['class', base],
          ['href', url],
        ],
        children(node, ctx),
      )
    : el('span', [['class', `${base} ${base}--refused`]], children(node, ctx));
}

function picture(url, node, ctx) {
  const base = cls(ctx, 'image');
  const alt = typeof node.alt === 'string' ? node.alt : '';
  return isAllowed(url, ctx)
    ? el('img', [
        ['class', base],
        ['src', url],
        ['alt', alt],
      ])
    : el('span', [['class', `${base} ${base}--refused`]], [textValue(alt)]);
}

function isAllowed(url, ctx) {
  if (typeof url !== 'string') return false;
  const verdict = ctx.urlPolicy(url);
  if (typeof verdict !== 'boolean') {
    throw new TypeError(
      `The urlPolicy answered with ${typeof verdict} rather than a boolean for an address. ` +
        'The policy is a membership test (TEXT-011) and must return true or false.',
    );
  }
  return verdict;
}
