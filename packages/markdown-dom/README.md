# @webnubs/markdown-dom

A parsed Markdown tree to DOM nodes, through a closed exhaustive renderer that imports no
framework.

`@webnubs/markdown` produces the tree; this package renders it. Any framework that can hold a
DOM node renders the result: a Lit child expression, a Solid JSX expression, or `append` on a
plain element. That is why it exists: the security property of rendering authored text belongs
to no framework, and a second framework does not mean a second copy of it.

```js
import { httpsOnly, inline } from '@webnubs/markdown-dom';

// In a WebNubsElement:
html`<p>${this.memo('statement', source, () => inline(source, { urlPolicy: httpsOnly }))}</p>`;
```

Each call returns new nodes. In Lit, keep them with the base class's `memo(key, input, make)`
until the source text changes, so focus on a link inside authored text survives an unrelated
re-render. Give each place in a template its own key: one node cannot sit in two places. (Lit's
`guard` directive does the same job, but it lives under `lit/directives/`, which a host is not
obliged to serve.) In Solid, compute the node inside a memo of the source signal.

## Exports

- `renderMarkdown(tree, { urlPolicy, classPrefix })` returns a `Node`, or `null` for a tree that
  renders nothing.
- `inline(source, options)` and `block(source, options)` parse with the inline or block tier and
  render.
- `httpsOnly(url)` is the `https:`-only policy (TEXT-010).
- `NODE_TYPES` is the closed set of node types.

## The properties

They are the same four `@webnubs/markdown-lit` documents, and its README explains each:

1. **The set is closed.** An unknown node type throws, naming the type (TEXT-013, TEXT-014).
2. **There is no `html` branch.** The tokenizer makes raw markup unrepresentable.
3. **The URL policy is the caller's and defaults to refusing everything.** Reference definitions
   resolve through the same check, so `[x][ref]` with `[ref]: &#106;avascript:…` emits nothing
   (TEXT-010, TEXT-011).
4. **No markup string is formed** (TEXT-016). Elements come from literal tag names; author values
   arrive as text nodes or through `setAttribute`.

While `@webnubs/markdown-lit` exists, `test/browser/parity.test.js` pins this renderer's output
to it, element for element and attribute for attribute, over its stability corpus.
