// A parsed Markdown tree to Lit templates, through a closed exhaustive renderer.
//
// THIS IS THE SAME SHAPE THE STUDIO USES TO RENDER TO COMPONENT NODES, and the shape
// is the security property. The project's rich-text rule fixes it: the tree is rendered to
// templates, and NO MARKUP STRING IS FORMED AT ANY POINT on this path. There is
// nothing here for a sanitiser to have to be trusted about, because there is nothing
// to sanitise — every element in this file is written as literal template text that no
// author can reach, and every value an author supplied arrives through a `${}`
// binding, which Lit commits as a text node or through `setAttribute`. Neither parses.
//
// The forms that would break that are not listed here. They are enumerated once, in
// `packages/eslint-config`'s `BANNED_FORMS`, which lints this package along with the
// rest of the repository and ships to third parties as an installable rule. A comment
// naming them would be a second list to drift, and it would put the identifiers in a
// file where an auditor grepping the repository for a sink has to read a paragraph to
// find out it is a denial. TEXT-016.
//
// WHY IT IS A CLOSED SET AND NOT A LOOKUP WITH A FALLBACK. An unrecognised node type
// throws, loudly, naming the type. The alternative — return `nothing` for anything
// unknown — renders NOTHING for that node and its whole subtree, which is a document
// silently missing a paragraph. This project prefers loud: the exhaustive branch is
// what makes a Markdown subset extension (a new micromark sub-extension, a spec
// minor) fail at the moment it is added rather than at the moment an author uses it.
// That is TEXT-013 and TEXT-014 in `spec/protocol/08-rich-text.md`.
//
// NO `html` BRANCH EXISTS, AND THAT IS A STATEMENT RATHER THAN AN OMISSION.
// `@webnubs/markdown` disables `htmlFlow` and `htmlText` at the TOKENIZER, so no
// `html` node can exist in a tree this renderer is handed. If one ever arrives, it
// arrived from a parser this repository did not configure, and the right response is
// the loud failure rather than a branch that decides what to do with it. Do not add
// a sanitiser here: reaching for one means raw markup got into the pipeline, which
// means the parser configuration is wrong and this file is the wrong place to fix it.
//
// THE URL POLICY IS SUPPLIED BY THE CALLER AND DEFAULTS TO REFUSING EVERYTHING.
// There is no branch that emits an address the caller has not approved. That is
// deliberate: this module must not import a validator — a widget renders inside a
// CSP-constrained embedding where the browser-tier rule in `.dependency-cruiser.cjs`
// forbids this package an edge to anything that generates code, and a second answer
// to "is this link acceptable" living here would be a second answer to diverge from.
// Taking the policy as an argument keeps the renderer's guarantee structural: with no
// policy, no address is emitted at all. The check the caller supplies must be the
// TEXT-010 one — membership of the fully decoded scheme in the permitted set.
//
// AND LINK REFERENCE DEFINITIONS ARE RESOLVED THROUGH THE SAME CHECK. This is the
// bypass that was measured, carried across intact:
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
// THIS FILE IS A TRANSCRIPTION OF THE STUDIO'S RENDERER AND MUST STAY ONE. It has an
// analog in the authoring tier that renders the same closed set to that tier's
// framework, and the duplication is deliberate: the analog's package is Vue, and a
// widget with an edge to it would inherit an authoring-tier framework into an artefact
// whose entire pitch is that a third party can write one with `lit` or with nothing at
// all. `README.md` names the analog, the constraint, and the two places these two
// files deliberately differ. Read it before editing either.
//
// CHANGE ONE, CHANGE BOTH. The four properties above were each closed by a
// measurement, and a re-derived renderer is exactly how one of them re-opens.
//
// This module imports `lit` and nothing else.

import { html, nothing } from 'lit';

/** The class prefix the studio's analog hard-codes, kept as this package's default. */
const DEFAULT_CLASS_PREFIX = 'wn-md';

/** The option names {@link renderMarkdown} accepts. Closed, and enforced — see below. */
const OPTION_KEYS = Object.freeze(['urlPolicy', 'classPrefix']);

/**
 * The heading templates, indexed by depth after a range test.
 *
 * A TAG NAME BUILT FROM PARSED DATA IS A NAME THE BROWSER CONSTRUCTS AN ELEMENT
 * FROM, so the depth is checked against this array's bounds before it indexes it —
 * the ordering `packages/widget-base/src/grant.js` establishes, applied to a number
 * rather than to a string.
 *
 * Lit makes the stronger half of this structural rather than disciplined: a tag name
 * cannot be a binding at all, so the six tags are six literal templates and `'h' +
 * depth` is not an expressible mistake here even for someone who wanted to write it.
 * The bounds test survives the transcription anyway, because what it guards against —
 * an out-of-range depth reaching an index operation — is a property of the array and
 * not of the framework.
 *
 * @type {ReadonlyArray<(klass: string, kids: unknown) => unknown>}
 */
const HEADING_TEMPLATES = Object.freeze([
  (klass, kids) => html`<h1 class=${klass}>${kids}</h1>`,
  (klass, kids) => html`<h2 class=${klass}>${kids}</h2>`,
  (klass, kids) => html`<h3 class=${klass}>${kids}</h3>`,
  (klass, kids) => html`<h4 class=${klass}>${kids}</h4>`,
  (klass, kids) => html`<h5 class=${klass}>${kids}</h5>`,
  (klass, kids) => html`<h6 class=${klass}>${kids}</h6>`,
]);

/** Where an out-of-range depth goes. A paragraph, as in the analog. */
const headingFallback = (klass, kids) => html`<p class=${klass}>${kids}</p>`;

/** An ordered and an unordered list, as two templates rather than one bound tag. */
const orderedList = (klass, start, kids) =>
  html`<ol class=${klass} start=${start}>
    ${kids}
  </ol>`;
const unorderedList = (klass, kids) =>
  html`<ul class=${klass}>
    ${kids}
  </ul>`;

/** A header cell and a body cell, likewise. */
const headerCell = (kids) => html`<th>${kids}</th>`;
const bodyCell = (kids) => html`<td>${kids}</td>`;

/**
 * A live anchor and a refused one.
 *
 * ONE PAIR FOR BOTH THE DIRECT AND THE REFERENCE PATH, which is what makes "the
 * closed renderer has no branch that emits a raw address without the check" true
 * rather than nearly true. When the address is refused the anchor becomes a span
 * carrying the same text: the reader sees the words, and sees that the link is not
 * live, and nothing navigable is produced.
 */
const liveAnchor = (klass, href, kids) =>
  html`<a class=${klass} href=${href} rel="noopener noreferrer">${kids}</a>`;
const refusedAnchor = (klass, kids) => html`<span class=${klass}>${kids}</span>`;

/**
 * A live image and a refused one. Same rule, same reason.
 *
 * A refused image renders its ALT TEXT rather than a broken box, because the alt is
 * what the author wrote to describe the picture and it is the only part of the node
 * that is safe to show.
 *
 * `alt` on the live image is bound as a STRING and never as the empty-child sentinel.
 * `nothing` in an attribute position removes the attribute, and an `img` with no `alt`
 * is an accessibility defect rather than a tidier one — `alt=""` is the meaningful
 * value for a decorative image and is what an author who wrote none should get.
 */
const liveImage = (klass, src, alt) => html`<img class=${klass} src=${src} alt=${alt} />`;
const refusedImage = (klass, alt) => html`<span class=${klass}>${alt}</span>`;

/**
 * One renderer per node type the two tiers can produce.
 *
 * A MAP RATHER THAN A `switch`, so the closed set is DERIVED from the branches
 * instead of restated beside them. {@link NODE_TYPES} is this object's own keys, so
 * a branch added without a name, or a name added without a branch, is not
 * expressible.
 *
 * Null-prototype: a node's `type` is a string that came out of a parser, and even
 * with the membership test below running first, an object that could answer to
 * `constructor` is one fewer thing to reason about.
 *
 * @type {Readonly<Record<string, (node: object, ctx: object) => unknown>>}
 */
const RENDERERS = Object.freeze(
  Object.assign(Object.create(null), {
    root: (node, ctx) => html`<div class=${cls(ctx, 'md')}>${children(node, ctx)}</div>`,

    paragraph: (node, ctx) => html`<p class=${cls(ctx, 'p')}>${children(node, ctx)}</p>`,

    heading: (node, ctx) => {
      // Bounds tested before the index. See `HEADING_TEMPLATES`.
      const depth = node.depth;
      const template =
        Number.isInteger(depth) && depth >= 1 && depth <= HEADING_TEMPLATES.length
          ? HEADING_TEMPLATES[depth - 1]
          : headingFallback;
      return template(cls(ctx, 'h'), children(node, ctx));
    },

    thematicBreak: (node, ctx) => html`<hr class=${cls(ctx, 'hr')} />`,

    blockquote: (node, ctx) =>
      html`<blockquote class=${cls(ctx, 'quote')}>${children(node, ctx)}</blockquote>`,

    list: (node, ctx) =>
      node.ordered === true
        ? orderedList(cls(ctx, 'list'), node.start ?? 1, children(node, ctx))
        : unorderedList(cls(ctx, 'list'), children(node, ctx)),

    listItem: (node, ctx) => {
      // A GFM task list item. The box is disabled and hidden from the accessibility
      // tree: it is a rendering of a character the author typed, not a control, and
      // an operable checkbox in rendered content is a control that changes nothing.
      const box =
        node.checked === true || node.checked === false
          ? html`<input type="checkbox" .checked=${node.checked} disabled aria-hidden="true" />`
          : nothing;
      return html`<li class=${cls(ctx, 'item')}>${box}${children(node, ctx)}</li>`;
    },

    // A FENCED OR INDENTED CODE BLOCK. `node.value` is TEXT and is passed as a child
    // binding, which is the whole reason this renderer exists rather than a string
    // template: the contents of a code block are the one place an author most
    // plausibly types markup, and here it can only ever be characters on a screen.
    code: (node, ctx) =>
      html`<pre class=${cls(ctx, 'pre')}><code class=${cls(ctx, 'code')}>${textValue(
        node.value,
      )}</code></pre>`,

    inlineCode: (node, ctx) =>
      html`<code class=${cls(ctx, 'code')}>${textValue(node.value)}</code>`,

    text: (node) => textValue(node.value),

    emphasis: (node, ctx) => html`<em>${children(node, ctx)}</em>`,

    strong: (node, ctx) => html`<strong>${children(node, ctx)}</strong>`,

    delete: (node, ctx) => html`<del>${children(node, ctx)}</del>`,

    break: () => html`<br />`,

    link: (node, ctx) => anchor(node.url, node, ctx),

    image: (node, ctx) => picture(node.url, node, ctx),

    // A reference USE. It carries no address; the address is on the definition, which
    // is why the definitions are collected before anything is rendered. See this
    // file's header for the bypass this closes.
    linkReference: (node, ctx) => anchor(ctx.definitions.get(identifierOf(node)), node, ctx),

    imageReference: (node, ctx) => picture(ctx.definitions.get(identifierOf(node)), node, ctx),

    // A reference DEFINITION renders nothing. It is document metadata: the reader sees
    // its effect at the place the reference is used, and rendering the raw address here
    // would put an unchecked string on screen for no benefit.
    definition: () => nothing,

    table: (node, ctx) => {
      const rows = Array.isArray(node.children) ? node.children : [];
      const [head, ...body] = rows;
      return html`<table class=${cls(ctx, 'table')}>
        ${
          head === undefined
            ? nothing
            : html`<thead>
                ${render(head, { ...ctx, headerRow: true })}
              </thead>`
        }
        <tbody>
          ${body.map((row) => render(row, { ...ctx, headerRow: false }))}
        </tbody>
      </table>`;
    },

    tableRow: (node, ctx) =>
      html`<tr>
        ${children(node, ctx)}
      </tr>`,

    tableCell: (node, ctx) =>
      ctx.headerRow === true ? headerCell(children(node, ctx)) : bodyCell(children(node, ctx)),
  }),
);

/**
 * Every node type this renderer knows, derived from the branches above.
 *
 * Exported so a caller — and this package's own exhaustiveness test — can compare the
 * two tiers against the same closed set this renders, rather than against a second
 * list that would drift from it.
 *
 * @type {ReadonlyArray<string>}
 */
export const NODE_TYPES = Object.freeze(Object.keys(RENDERERS));

/** The same set for the membership test that runs before {@link RENDERERS} is indexed. */
const KNOWN_TYPES = Object.freeze(new Set(NODE_TYPES));

/**
 * Render a parsed Markdown tree to a Lit template.
 *
 * @param {unknown} tree An mdast tree from `@webnubs/markdown`.
 * @param {object} [options]
 * @param {(url: string) => boolean} [options.urlPolicy] Whether an address may be
 *   emitted. DEFAULTS TO REFUSING EVERY ONE: a caller with no policy gets content
 *   with no addresses in it, which is the safe answer and the visible one — the link
 *   text is still rendered, so a reader can see the link is not live.
 * @param {string} [options.classPrefix] The prefix every emitted class name carries.
 * @returns {unknown} A Lit `TemplateResult`, or the `nothing` sentinel.
 * @throws {Error} Naming any node type this renderer has no branch for, and naming
 *   any option key it does not accept.
 */
export function renderMarkdown(tree, options = {}) {
  assertKnownOptions(options);
  const { urlPolicy = () => false, classPrefix = DEFAULT_CLASS_PREFIX } = options;

  if (typeof urlPolicy !== 'function') {
    throw new TypeError(
      'renderMarkdown was given a `urlPolicy` that is not a function. The policy is ' +
        'called once per candidate address and must answer with a boolean; a truthy ' +
        'non-function is not a way to admit every address, and there is deliberately ' +
        'no such way.',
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
 * Reject an option key this renderer does not accept.
 *
 * WHY A TYPO HERE MUST BE LOUD. The studio's analog names the same argument
 * `isAllowedUrl`. The two files are transcriptions of one another and a call site
 * moved from one to the other is the expected way a widget author will write their
 * first one — at which point the misspelled key is silently ignored, the default
 * takes effect, and every address in the document is refused. That failure is SAFE
 * and it is INVISIBLE: content with no links in it renders perfectly, and an author
 * whose fixture happened to have no links will never see it. A closed option set
 * converts the whole class into a throw that names the key.
 *
 * @param {unknown} options
 * @returns {void}
 */
function assertKnownOptions(options) {
  if (options === null || typeof options !== 'object') {
    throw new TypeError(
      `renderMarkdown's second argument must be an options object, received ${typeof options}.`,
    );
  }
  const unknown = Object.keys(options).filter((key) => !OPTION_KEYS.includes(key));
  if (unknown.length > 0) {
    throw new Error(
      `renderMarkdown does not accept the option ${unknown.map((k) => JSON.stringify(k)).join(', ')}. ` +
        `It accepts exactly ${OPTION_KEYS.join(' and ')}. An unrecognised key would ` +
        'otherwise leave the default in place, and the default refuses every address — ' +
        'so a misspelling would render a document with no working links and no error. ' +
        "The studio's `markdown-preview.js` names the policy `isAllowedUrl`; here it is " +
        '`urlPolicy`.',
    );
  }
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
  if (node === null || typeof node !== 'object') return nothing;

  const type = /** @type {{type?: unknown}} */ (node).type;
  if (typeof type !== 'string' || !KNOWN_TYPES.has(type)) {
    throw new Error(
      `The Lit Markdown renderer has no branch for the node type ${JSON.stringify(type)}. ` +
        `The renderer is a CLOSED set over ${NODE_TYPES.length} types, deliberately: an ` +
        'unrecognised type fails here rather than rendering nothing, so widening the ' +
        'Markdown subset is a visible change. Adding a micromark sub-extension requires a ' +
        'matching branch in this file and a specification minor.',
    );
  }

  return RENDERERS[type](/** @type {object} */ (node), ctx);
}

/**
 * A node's rendered children, or the empty-content sentinel.
 *
 * `nothing` RATHER THAN AN EMPTY STRING OR AN EMPTY ARRAY, so TEXT-008 — an empty or
 * whitespace-only field renders as empty content, never an error — is structural here
 * rather than a case somebody remembered to handle.
 *
 * @param {object} node
 * @param {object} ctx
 * @returns {unknown}
 */
function children(node, ctx) {
  const list = /** @type {{children?: unknown}} */ (node).children;
  if (!Array.isArray(list) || list.length === 0) return nothing;
  return list.map((child) => render(child, ctx));
}

/**
 * A node's text as a child binding, or the empty-content sentinel. See {@link children}.
 *
 * @param {unknown} value
 * @returns {unknown}
 */
const textValue = (value) => (typeof value === 'string' && value.length > 0 ? value : nothing);

/**
 * One emitted class name.
 *
 * The prefix is bound as an attribute VALUE and never spliced into a template's
 * literal text, so the set of templates this file can produce is fixed at parse time
 * whatever a caller passes.
 *
 * @param {object} ctx
 * @param {string} suffix
 * @returns {string}
 */
const cls = (ctx, suffix) => `${ctx.classPrefix}__${suffix}`;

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
 *    popping visits them left to right. A plain `push(...children)` with `pop()` is
 *    last-in-first-out and visits a document backwards.
 *  - the write is CONDITIONAL on the identifier not already being present. An
 *    unconditional `set` makes the surviving definition a property of this walk's
 *    traversal order rather than of the document, which is a fact about the code
 *    that no author can see.
 *
 * Neither half suffices alone: with an unconditional write, document order still
 * leaves the LAST definition standing; with a conditional write over a reversed
 * walk, the first one written is the last one in the document. The three-definition
 * case in `test/url-policy.test.js` is what distinguishes them.
 *
 * The stake is not a bypass — every candidate goes through the same URL policy
 * downstream — but a widget that resolved a reference to a different target from the
 * one the studio's preview resolves, on a document that is perfectly legal Markdown,
 * shows a learner a link the author is not publishing.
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
 * A link, with or without an address. See {@link liveAnchor}.
 *
 * @param {unknown} url
 * @param {object} node
 * @param {object} ctx
 * @returns {unknown}
 */
function anchor(url, node, ctx) {
  const base = cls(ctx, 'link');
  return isAllowed(url, ctx)
    ? liveAnchor(base, url, children(node, ctx))
    : refusedAnchor(`${base} ${base}--refused`, children(node, ctx));
}

/**
 * An image, with or without an address. See {@link liveImage}.
 *
 * @param {unknown} url
 * @param {object} node
 * @param {object} ctx
 * @returns {unknown}
 */
function picture(url, node, ctx) {
  const base = cls(ctx, 'image');
  const alt = typeof node.alt === 'string' ? node.alt : '';
  return isAllowed(url, ctx)
    ? liveImage(base, url, alt)
    : refusedImage(`${base} ${base}--refused`, alt);
}

/**
 * The one place the caller's policy is consulted, for every address on both paths.
 *
 * A NON-BOOLEAN VERDICT IS AN ERROR RATHER THAN A REFUSAL, which is the same argument
 * {@link assertKnownOptions} makes one level up. `(u) => u.match(/^https:/)` is the
 * policy somebody will write, and it answers with an array or with `null` — truthy
 * and falsy respectively, so a truthiness test would give the right answer by
 * accident here and the wrong one for a policy that returns `0` or `''`. Worse, both
 * mistakes fail toward "refuse", which renders a document that looks finished and has
 * no working links in it. Demanding a boolean makes the sloppy policy fail at the
 * first address instead of at the reader.
 *
 * @param {unknown} url
 * @param {object} ctx
 * @returns {boolean}
 */
function isAllowed(url, ctx) {
  if (typeof url !== 'string') return false;
  const verdict = ctx.urlPolicy(url);
  if (typeof verdict !== 'boolean') {
    throw new TypeError(
      `The urlPolicy answered with ${typeof verdict} rather than a boolean for an address. ` +
        'The policy is a membership test — TEXT-011 — and must return true or false. A ' +
        'truthy answer is not accepted, because the mistakes that produce one also ' +
        'produce falsy answers that would silently refuse every address instead.',
    );
  }
  return verdict;
}
