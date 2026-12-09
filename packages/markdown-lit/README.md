# @webnubs/markdown-lit

A parsed Markdown tree to Lit templates, through a closed exhaustive renderer.

`@webnubs/markdown` produces the tree. This package renders it. The split is the
point: the parser's guarantee is that a raw-markup node cannot exist, and this
package's guarantee is that nothing outside the closed vocabulary is rendered and no
address is emitted that the caller has not approved. Neither is a filter, and there is
no sanitiser anywhere on the path — reaching for one would mean raw markup had got
into the pipeline, which would be a defect in the tokenizer configuration and not
something to patch here.

```js
import { parseBlock } from '@webnubs/markdown';
import { renderMarkdown } from '@webnubs/markdown-lit';

const PERMITTED_SCHEMES = new Set(['https:']);

render(
  renderMarkdown(parseBlock(content.stem), {
    urlPolicy: (url) => PERMITTED_SCHEMES.has(new URL(url, base).protocol),
  }),
  this.shadowRoot,
);
```

`lit` is a **peer** dependency, resolved from the catalog. A widget is loaded into a
page that already supplies one copy of Lit through an import map; two resolved copies
are two `ReactiveElement` identities, and this package must never be the reason a page
has both.

## The four properties

This file is a transcription of `packages/studio-editor/src/markdown-preview.js`.
Three of the four properties below were closed by a measurement rather than by
design, so each one has a test that fails when it is removed. They are listed here in
the order the renderer's own header states them.

### 1. The set is closed and there is no fallback

An unrecognised node type throws, naming the type. The alternative — render nothing
for anything unknown — produces a document silently missing a paragraph, which is a
defect nobody reports because nobody sees it.

The consequence is the one `spec/protocol/08-rich-text.md` TEXT-014 asks for: adding a
micromark sub-extension to the subset without adding a matching renderer case fails
the build. `test/exhaustive.test.js` asserts it over the SET in both directions, so a
case removed from the renderer and a construct added to a tier each fail there.

### 2. There is no branch for raw-markup nodes, and its absence is a statement

`@webnubs/markdown` disables `htmlFlow` and `htmlText` at the **tokenizer**, so no
such node can exist in a tree this renderer is handed. The absence of a branch is the
proof, not an oversight. A tree carrying one arrived from a parser this repository did
not configure, and the correct response is property 1's loud failure.

### 3. The URL policy is supplied by the caller and defaults to refusing everything

There is no branch that emits an address the caller has not approved, and a caller who
forgets to pass a policy gets content with no addresses in it rather than content with
all of them. The refused link still renders its text, so the omission is visible.

The policy must be the TEXT-010 check — membership of the **fully decoded** scheme in
the permitted set. Character references stay enabled in both field tiers because
authors legitimately need them, which is exactly why a check that inspects the
characters as authored is inspecting the wrong string.

### 4. A reference definition goes through the same check as an inline link

This is the bypass that was measured:

```js
parseBlock('[x][ref]\n\n[ref]: &#106;avascript:alert(1)');
```

The `linkReference` node carries **no** url; the `definition` node carries the decoded
one. A renderer that checked `link` and `image` nodes and resolved `linkReference` by
looking the definition up would emit the address without ever having tested it. The
definitions are collected in a pass of their own and every resolved address goes out
through the caller's policy, so the reference path and the direct path have exactly
one check between them. `test/url-policy.test.js` carries the fixture verbatim, plus
the symmetric case — a definition with a permitted scheme still renders — so the
assertion is not satisfiable by refusing all references.

Two smaller properties travel with these and are tested alongside: a heading depth is
range-checked before it indexes the tag table, because a tag name built from parsed
data is a name the browser constructs an element from; and the renderer map has a null
prototype, with the membership test running before any index operation.

## Why this duplicates the studio's renderer instead of importing it

`packages/studio-editor` is **Vue**. It is the authoring tier, and a widget that
imported anything from it would inherit an authoring-tier framework into an artefact
whose whole premise is that a third party can build one with `lit`, or with no
framework at all. The reference widgets are the proof of that premise; a transitive
Vue edge would falsify it.

So the two renderers are transcriptions of one another, deliberately, and the same
trade the registration cache makes. What that costs is a second file to keep in step.
What it buys is a widget tier with no edge to the studio, which
`.dependency-cruiser.cjs` can then enforce rather than merely recommend.

**If you change one, change both.** The four properties above are the contract, not
the line count: a divergence in class names is cosmetic, a divergence in when an
address is emitted is a security defect in whichever file drifted.

## Two deliberate differences from the analog

Both exist because a transcription's most likely failure is a call site copied across
a framework boundary.

- **The URL policy is named `urlPolicy` here and `isAllowedUrl` there.** An option key
  this renderer does not accept **throws**. Without that, a copied call site would
  leave the default in place, every address in the document would be refused, and the
  result would render perfectly — a safe failure and an invisible one.
- **The policy must answer with a boolean.** A truthy answer is rejected for the same
  reason: the sloppy policies people actually write (`(u) => u.match(/^https:/)`)
  return falsy values in the cases that matter, and a truthiness test would refuse
  every address without saying so.

## API

| Export           | Shape                                                                         |
| ---------------- | ----------------------------------------------------------------------------- |
| `renderMarkdown` | `(tree, { urlPolicy, classPrefix } = {}) => TemplateResult \| typeof nothing` |
| `NODE_TYPES`     | frozen list of the closed set's keys, derived from the renderer map           |

`classPrefix` defaults to `wn-md` and is bound as an attribute **value**; it is never
spliced into a template's literal text, so the set of templates this module can
produce is fixed when the module is parsed.

An empty or whitespace-only field renders as empty content and never an error
(TEXT-008). That is structural rather than a handled case: an absent or empty child
becomes Lit's `nothing` sentinel.

## Testing

The tests run in the root `node` project — they assert on a template's static strings
and its bound values, which needs no document. The live-document assertions for this
renderer live in the MCQ widget's browser tests, where a real question stem is
rendered into a real shadow root; a renderer inspected in isolation is the renderer
describing itself, and one of those two is worth having.
