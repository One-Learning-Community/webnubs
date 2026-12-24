# 08 — Rich text

**Specification:** Grout Interactive Content Protocol
**Version:** `0.10.0-draft` — **Draft**
**Requirement ID section prefixes:** `TEXT`, `MATH`

Content is inert JSON. A rich-text field inside that JSON is a string of
Markdown, and this document says what that string may contain, how it becomes
rendered output, and what may never happen along the way.

The governing property is stated once, here, in plain terms: authored content
never becomes markup. Not markup that is sanitised, not markup that is escaped,
not markup that is trusted because of where it came from. The implementation
path from an authored string to a rendered element does not pass through a
markup string at any point, for any construct, including math.

Everything below is a consequence of that sentence, and every normative
statement in this document describes a mechanism that has been executed rather
than one that has been imagined. The single exception is marked as such where it
occurs.

## 1. The Markdown subset

### 1.1 Raw markup is impossible, not filtered

#### TEXT-001

> A host **MUST** supply a Markdown parser with the raw-markup constructs
> disabled in the tokenizer's configuration, such that no node representing raw
> markup can appear in the parsed tree.

**Target:** host

Rationale (non-normative): the distinction between disabling a construct and
removing its output afterwards is the whole design. A tokenizer with the
raw-markup constructs disabled cannot produce a raw-markup node, in the same way
that a language without a keyword cannot parse a statement using it. There is no
node to leak, so there is no leak to miss.

The obligation is the host's because the configuration is the host's. A widget
imports its Markdown parser by bare specifier and does not bundle one, so the
party that decides which bytes that specifier resolves to is the party that
decides which constructs the tokenizer has. Naming the widget here would name
somebody who cannot comply.

That move turns this requirement from a property a widget build demonstrates
into a property a deployment must be verified to have, so the enforcement point
has to be stated rather than assumed. It is install-time, server-side
verification of the supplied module's bytes against the manifest — INTEGRITY-001,
INTEGRITY-002 and INTEGRITY-003 in
[`03-module-topology.md`](./03-module-topology.md) §8.1 — which is the guarantee
this specification claims and the only tier that fails closed. Import-map
integrity (INTEGRITY-004, INTEGRITY-005) covers the window between install and
load on the engines that implement it. It is defense in depth and not the
guarantee: an engine without support for the integrity key ignores it silently
and loads the module anyway, so a deployment that is unprotected looks exactly
like one that is.

The behaviour when the mechanism is absent is therefore stated plainly, and the
plain statement is uncomfortable. INTEGRITY-001, INTEGRITY-002 and INTEGRITY-003
are all `Target: host`, and the reference implementation implements none of the
three. A deployment that installs a host-provided parser without performing that
verification has this requirement's words and none of its force: nothing in the
loading path inspects a tokenizer's configuration, and a parser with the
raw-markup constructs enabled satisfies every check that actually runs. That is
recorded here rather than left to an implementation's release notes, because a
reader deciding whether to rely on this guarantee needs to know which half of it
is implemented.

One control survives regardless of which parser a host serves, and it is the
strongest true thing this document can say. The rendering path is exhaustive
over a closed node vocabulary and has no branch for a raw-markup node
(TEXT-013), and no implementation may construct a markup string from content at
any point in that path (TEXT-016). A mis-supplied parser that emits a raw-markup
node therefore meets a renderer with nowhere to put it, and TEXT-015 fixes what
happens next: nothing, escaped literal text, or a reported refusal, never
markup. The failure is loud rather than quiet, and a leak would require
defeating the renderer as well as the parser.

The parser side of this is verified rather than asserted, and after this
revision the subject of that verification is the built artefact a host serves
rather than a module a widget bundles. The reference implementation parses a
document containing both a block-level and an inline-level raw element, walks
the resulting tree, and asserts over the _set of node types present_ — not over
a rendered string, which would pass just as happily on escaped output. A second
case feeds the character-reference-encoded form of the same input and asserts
the same result, which is what shows the disabling to be structural rather than
a pattern match against literal characters. What that establishes is that one
particular parser is correctly configured; what it cannot establish is that the
parser a given host serves is that one.

#### TEXT-002

> A host **MUST NOT** satisfy TEXT-001 by removing, rewriting, or escaping
> raw-markup nodes after parsing.

**Target:** host

Rationale (non-normative): a post-parse filter is a denylist, and a denylist is
a maintenance obligation with no end date — every new construct, every new
encoding, every parser quirk is a new entry somebody has to think of first. An
implementation that reaches for a sanitising library has already lost the
property this specification exists to guarantee, because it has admitted a
raw-markup node into its tree and is now negotiating with it.

The observable difference is testable. Under TEXT-001 the author's characters
survive as text and are escaped by the renderer at DOM-construction time; under
a filter they are silently deleted. An implementation that deletes them is
non-conformant twice over: it fails this requirement, and it loses content.

This binds the host for the reason TEXT-001 does: once the parser is
host-supplied, a post-parse filter is something a host can install and a widget
cannot. Its enforcement point is TEXT-001's — install-time verification of the
supplied module's bytes against the manifest, INTEGRITY-001 through
INTEGRITY-003, which the reference implementation does not implement. Absent
that verification, nothing in the loading path can tell a tokenizer that never
produced a raw-markup node from a filter that produced one and deleted it. The
two are distinguishable only by the content the second quietly loses.

### 1.2 The subset is a closed, named list

#### TEXT-003

> The v1 Markdown subset **SHALL** consist of CommonMark together with exactly
> three GitHub Flavored Markdown extensions: tables, strikethrough, and task
> list items.

**Target:** specification

Rationale (non-normative): this is a closed list, not a floor. Its purpose is to
bound the node vocabulary so that the renderer can be exhaustive over it
(TEXT-013) and so that an implementer in another language knows precisely what
they must handle. A subset that grows by accident is not a subset.

The practical trap is the umbrella package. Every Markdown ecosystem ships one
convenience module that enables "GFM", and enabling it pulls in constructs this
subset excludes. The reference implementation imports the three sub-extensions
by name for exactly this reason, and a test asserts that the umbrella module is
absent from its source.

#### TEXT-004

> A host **MUST NOT** supply a parser that recognises autolinks or footnotes.

**Target:** host

Rationale (non-normative): footnotes are omitted because their reference and
definition are two separate constructs whose relationship crosses the whole
document, and nothing in v1 needs them.

Autolinks are omitted for a sharper reason. An autolink turns a bare URL in
running text into a link without the author writing link syntax — which means a
URL can become a link through a code path the author did not visibly invoke.
Keeping links explicit means every link in a document arrived through one
construct, and the URL scheme allowlist of §2 therefore has exactly one place to
run. A bare bracketed URL under this subset is neither a link nor a raw-markup
node; it is text.

The obligation is the host's after this revision because the sub-extension
choice that admits or excludes these two constructs is made by whoever builds
the parser the host serves. Its enforcement point is TEXT-001's — install-time
verification of the supplied module's bytes against the manifest, INTEGRITY-001
through INTEGRITY-003, which the reference implementation does not implement.
Absent that verification, a host serving a parser that widens the subset
produces node types the closed dispatch of TEXT-013 has no branch for, and
TEXT-015 makes that a reported failure rather than a silent widening: the subset
does not grow quietly, it stops rendering.

### 1.3 The two field tiers

#### TEXT-005

> A rich-text field **SHALL** declare one of exactly two constraints:
> `markdown`, admitting the full subset of TEXT-003, or `markdown-inline`.

**Target:** widget

Rationale (non-normative): titles, labels, button text, and table headings are
rich text in the sense that an author may want emphasis or a formula in them,
and are not rich text in the sense that a heading or a bulleted list inside a
button is a layout defect rather than an expressive choice. Two constraints, not
one constraint with a pile of options.

#### TEXT-006

> A host-supplied parser **MUST NOT** produce any block-level node for a
> `markdown-inline` field.

**Target:** host

Rationale (non-normative): the permitted constructs are emphasis, strong
emphasis, inline code, strikethrough, explicit links, images, character escapes,
character references, and math. Everything else in the subset is block-level and
is excluded.

The reference implementation's `inline-tier.test.js` asserts this in both
directions, and both directions are necessary. Feeding the tier a document
containing a heading, a fenced code block, a list, a task list, a block quote, a
thematic break, a table, an indented code block, a link definition, and a setext
heading, it asserts that no block-level node type appears — and then asserts
that the same input, parsed under the `markdown` constraint, contains every one
of them. Without the second assertion the first would pass for a configuration
that produced nothing at all.

The obligation is the host's after this revision because the disable list that
distinguishes the two tiers belongs to the parser the host serves. Its
enforcement point is TEXT-001's — install-time verification of the supplied
module's bytes against the manifest, INTEGRITY-001 through INTEGRITY-003, which
the reference implementation does not implement. Absent that verification, a
host serving a parser whose inline tier admits block constructs puts a heading
inside a button and nothing detects it, because a block node in an inline field
is well-formed output to every check downstream of the parser.

#### TEXT-007

> A host **MUST** supply the two constraints of TEXT-005 as one tokenizer
> configured with two different sets of disabled constructs, producing node
> types drawn from a single shared vocabulary, and yielding a tree with no
> content nodes for input that is empty or contains only whitespace.

**Target:** host

Rationale (non-normative): the alternative — a second, smaller parser for the
inline tier — produces two node vocabularies that drift, and therefore two
renderers that drift, and therefore a construct that renders one way in a body
field and another way in a title. One tokenizer with two disable lists makes
that divergence unexpressible rather than merely discouraged.

A note for implementers, because it looks like a violation and is not: the
inline tier's tokenizer still wraps its output in a single paragraph node. A
paragraph is the container the tokenizer falls back to, not a construct that can
be switched off. The inline entry point unwraps it, and the observable result
contains no block-level node.

The obligation is the host's after this revision because there is only one
tokenizer once the parser is host-supplied, and the host chose it. Its
enforcement point is TEXT-001's — install-time verification of the supplied
module's bytes against the manifest, INTEGRITY-001 through INTEGRITY-003, which
the reference implementation does not implement. Absent that verification, a
host serving two unrelated parsers for the two constraints produces two
vocabularies that drift, and the drift surfaces as a construct rendering one way
in a title and another way in a body — a defect that reads as a styling bug for
as long as anyone is willing to believe that.

The final clause is the parser half of the empty-input guarantee, and it is
stated here rather than as a requirement of its own because it is a property of
the tokenizer this requirement already fixes: a tokenizer given nothing to
tokenize produces a tree with nothing in it. TEXT-008 carries the other half.

### 1.4 Empty input

#### TEXT-008

> A renderer handed a parsed tree containing no content nodes **MUST** render
> empty content in both constraints of TEXT-005, rather than producing an
> error.

**Target:** widget

Rationale (non-normative): an optional field left blank is the most common input
a rich-text renderer will ever receive. Treating it as a parse failure turns an
ordinary authoring decision into a broken page, and treating it as an error
worth reporting fills a host's diagnostics with noise. Nothing about that
changes with this revision — an empty or whitespace-only field still renders as
empty content in both constraints, and still does not report.

What changes is who owes which part of it, and the answer is that two parties
owe one half each: the host's parser must yield a tree with no content nodes for
input that is empty or whitespace-only (TEXT-007), and the widget's renderer
must render such a tree as empty content rather than as an error (this
requirement). Before the parser became host-supplied both halves sat behind one
sentence targeted at the widget, which was correct only for as long as one party
did both jobs. It is written down here so the next reader inherits the split
instead of rediscovering it.

The split also says what a failure of each half looks like. A parser that raises
on empty input never reaches the renderer, so no widget-side conformance can
rescue it; a renderer that raises on an empty tree fails here regardless of how
correct the parser was. Neither substitutes for the other.

## 2. URLs

### 2.1 The allowlist

#### TEXT-009

> A URL appearing in a link or an image **MUST** be an absolute URL whose scheme
> is `https`.

**Target:** widget

Rationale (non-normative): the list is short because every entry is a decision
that cannot be reversed without breaking authored content, and because the two
things learning content actually needs are a link to somewhere on the web and a
reference to an asset that travels with the content.

Relative references are refused for now. An earlier revision resolved them
against "the content's asset base", but nothing in this specification defines
that base, so no host could resolve one the same way as another. Admitting them
once a base is specified only turns refused content into accepted content.

`mailto` was considered and deliberately left out of v1. Adding a scheme later
is a specification minor and is backward compatible; removing one is not. The
list is also closed against extension by a deployment: content authored against
an extended list stops rendering the moment it moves to a deployment that did
not extend it, which is precisely the portability guarantee this specification
exists to make.

#### TEXT-010

> The allowlist check of TEXT-009 **MUST** be applied to the fully decoded and
> normalised URL, with the scheme compared ASCII case-insensitively against the
> permitted set. A URL is absolute, and has the scheme it has, exactly when the
> WHATWG URL Standard's basic URL parser, given no base URL, returns a URL record
> for it.

**Target:** widget

Rationale (non-normative): character references remain enabled in both field
tiers, because authors legitimately need them — and that is exactly why this
requirement exists. An entity-encoded or percent-encoded scheme is a legal thing
for an author to write, so a check that inspects the characters as authored is
inspecting the wrong string. Decode fully, normalise, then compare. Mixed case
is the same problem in its simplest form.

This is the mechanism behind a long run of published advisories in Markdown and
rich-text libraries, and every one of them has the same shape: the check ran
before the decoding.

#### TEXT-011

> The check of TEXT-010 **MUST NOT** be expressed as a pattern match against a
> scheme literal; it is a test for membership of the decoded scheme in the
> permitted set.

**Target:** widget

Rationale (non-normative): this requirement exists because leaving the
implementation open produces the same wrong answer every time. Searching a URL
for a forbidden scheme is a denylist wearing an allowlist's clothing: it has to
anticipate every spelling of every dangerous scheme, and it fails open — an
unanticipated spelling is permitted. Extracting the scheme and asking whether it
is in the permitted set fails closed, and the permitted set has one member.

#### TEXT-012

> A URL **MUST** be checked against TEXT-009 both when content is authored and
> when it is rendered.

**Target:** host

Rationale (non-normative): the authoring-time check is the one that gives an
author a legible error while they can still fix it. The render-time check is the
one that is actually load-bearing, because content can reach a renderer without
passing through the authoring tool that produced it — imported, migrated, or
written by hand. Neither replaces the other, and a rendering implementation that
trusts an authoring implementation's check has trusted something outside its own
process.

## 3. Rendering

### 3.1 Exhaustive dispatch

#### TEXT-013

> The dispatch from a parsed node to rendered output **MUST** be exhaustive over
> the closed node vocabulary of TEXT-003, with no catch-all branch that renders
> a node's raw value or its children generically.

**Target:** widget

Rationale (non-normative): a catch-all branch that falls back to "render
whatever this is" is the third and quietest way back to the front door this
design exists to close. It is quiet because it is written for good reasons — as
defensive coding, as forward compatibility — and because it never fails during
development, when every node type is one the developer has thought about.

#### TEXT-014

> Adding a construct to the subset of TEXT-003 without adding the corresponding
> renderer case **MUST** fail the build.

**Target:** widget

Rationale (non-normative): exhaustiveness that is checked by review is
exhaustiveness that lapses. In a statically typed implementation this is a
compile error against a closed union; in an untyped one it is a test that
enumerates the vocabulary and asserts a case exists for each member. Either
satisfies this requirement; nothing that reports only at runtime does, because
the failure mode being prevented is a construct that renders as nothing in
production.

The limit of that check has to be stated, because it narrowed with this
revision. A build-time exhaustiveness test derived from an implementation's own
tokenizer configuration proves that its renderer covers the vocabulary _that
implementation_ produces. It proves nothing about the vocabulary a third-party
host's parser produces, and once the parser is host-supplied those are no longer
the same set by construction. This requirement is therefore a check against the
implementer's own drift, not a check against the host's.

The residual is covered by TEXT-015, which fixes what a renderer does when a
node type it has no case for arrives anyway. It is a bounded residual rather
than an open-ended one because rendering stability is a property of the
specified subset (TEXT-003), not of any package build: a parser conforming to
TEXT-003 produces node types drawn from a closed, named list, so the only trees
that can carry an unknown type are those from a parser that is already
non-conformant.

#### TEXT-015

> When a renderer encounters a node type outside the closed vocabulary at
> runtime, it **MUST** do one of exactly three things — render nothing, render
> the node's text content as escaped literal text, or refuse to render by
> raising an error the host reports — and never markup.

**Target:** widget

Rationale (non-normative): TEXT-014 makes the unknown-node case unreachable
within one build. It does not make it unreachable in general — a widget built
against one version of the vocabulary can be handed a tree produced by another,
and a third-party implementation can produce whatever it produces. This
requirement specifies what happens then, so that the answer is not left to
whichever implementer first hits the case.

The invariant is `never markup`, and all three options satisfy it. The third is
listed because the first has a cost the other two do not. Rendering nothing
drops the unknown node _and everything beneath it_: a container type the
renderer does not recognise takes its whole subtree with it, silently, and the
page that results is well-formed, error-free, and missing content that nobody
will notice is gone. Escaping to literal text is better on that count and worse
on another — it puts a parser's internal node text in front of a learner. A
refusal loses nothing and hides nothing: it is the one option that produces a
report a host can act on, and it is what the reference renderer does.

This becomes urgent with this revision rather than remaining a latent tension.
Until now there was one build and one vocabulary, so TEXT-014 made the
unknown-node branch unreachable in practice and the choice among options was
theoretical. Once a host chooses which parser a widget's specifier resolves to,
a differently-configured parser is the realistic way an unknown node arrives —
and it is precisely the case where losing a subtree without saying so is the
worst of the three outcomes, because a mis-supplied parser is a deployment fault
that should be legible as one.

#### TEXT-016

> A conformant implementation **MUST NOT** construct a markup string from
> content at any point in the rendering path, for any node type, including math.

**Target:** widget

Rationale (non-normative): this is the governing property of the document stated
as a requirement, and it is deliberately stronger than "markup is sanitised
before insertion". Sanitisation is a claim about a filter's coverage. This is a
claim about the shape of the code: the renderer builds elements and text nodes,
and no intermediate string of markup exists for a filter to be correct or
incorrect about.

The reference implementation's lint configuration enforces this as an
installable rule rather than a documented convention, so that a third party
building a widget can adopt the same guarantee without adopting anything else
from the reference toolchain.

## 4. Math

Math support is optional for a deployment and specified normatively for
everyone. A deployment either provides it or does not; what it means is not
negotiable either way.

### 4.1 Syntax

#### MATH-001

> A math expression **SHALL** be written as TeX between `$` delimiters for an
> inline expression and between `$$` delimiters for a display expression, in
> either field constraint of TEXT-005. A literal `$` is written `\$`.

**Target:** widget

Rationale (non-normative): the delimiters are a decision rather than a finding.
Unlike the rest of this document, they are not yet traceable to executed code —
the tokenizer extension that recognises them lands with the renderer, and until
then a `$` is an ordinary character. This note exists so that the difference
between "specified and demonstrated" and "specified" is visible at the point
where it applies, rather than discovered later by an implementer.

### 4.2 Math renders to DOM

#### MATH-002

> A conformant implementation **MUST** render a math expression by obtaining a
> DOM node from a trusted renderer and inserting that node, rather than by
> obtaining rendered output as a string.

**Target:** widget

Rationale (non-normative): this is the requirement that dissolves an apparent
contradiction. Math renderers are widely believed to require a markup-string
insertion path, and the well-known ones do offer one — but they also build their
output as a DOM tree first and expose that tree directly. The string-producing
entry point is a convenience wrapper over it, not the mechanism.

Verified in the reference implementation against the pinned renderer: the
shipped bundle contains zero occurrences of the markup-string DOM property and
builds every element through element-construction calls. That inspection runs as
a test against the resolved package on every test run, so a version bump that
reintroduces a markup-string path fails rather than passing quietly.

#### MATH-003

> A conformant implementation **MUST NOT** call a math renderer's
> string-producing entry points.

**Target:** widget

Rationale (non-normative): these are the sibling operations of the DOM-tree path
required by MATH-002, and they are where an implementer who has not read
MATH-002 will naturally arrive, because they are what a renderer's own
documentation shows first. The reference implementation's published lint
configuration bans them by name alongside the general markup-string sinks.

#### MATH-004

> Markup generated by a math renderer from an author's expression source
> **SHALL** be treated as renderer output and not as author-supplied markup.

**Target:** specification

Rationale (non-normative): without this sentence, two statements in this
specification read as a contradiction, and an implementer will resolve the
contradiction in whichever direction is more convenient.

The two statements are: authored content never becomes markup (TEXT-016), and a
rendered math expression includes an accessible mathematical markup subtree
(MATH-005). Both are true, and the reason they are compatible is that the second
structure is constructed by the renderer from a TeX expression, as DOM, by the
same process that builds the visual layer. The author supplied `a + b`. They did
not supply markup, they cannot supply markup, and no path exists by which markup
they wrote could arrive in the output. What is prohibited is author-supplied
markup passthrough; what is required is renderer output.

#### MATH-005

> A rendered math expression **MUST** include an accessible mathematical markup
> representation alongside its visual presentation.

**Target:** widget

Rationale (non-normative): the visual layer of a TeX renderer is positioned
presentational elements — correct to look at and meaningless to a screen reader.
The accessible representation is what carries the mathematics to assistive
technology, and omitting it turns every formula in a deployment into an
accessibility defect. That is a WCAG 2.1 AA concern and therefore a procurement
concern, not a nicety.

### 4.3 Renderer configuration

#### MATH-006

> A conformant implementation **MUST** configure its math renderer to disable
> the command family that emits author-controlled URLs, attributes, class names,
> identifiers, styles, or data attributes.

**Target:** widget

Rationale (non-normative): in the renderer this specification's reference
implementation uses, that family is gated behind a single trust option whose
default is off. It is set explicitly anyway. A security property that holds
because a default has not changed yet is not a property, and the explicit
setting is also what tells a reader of the configuration that the choice was
made rather than inherited.

This is the documented vector behind that renderer's most recent advisory. The
reference implementation additionally pins the renderer to an exact version, so
that a bump is a reviewed revocation event rather than something a lockfile
refresh absorbs.

#### MATH-007

> A conformant implementation **MUST** configure its math renderer with a
> bounded macro expansion limit, a finite size limit, and a macro table that
> does not persist between expressions.

**Target:** widget

Rationale (non-normative): the size limit's default in the reference renderer is
unbounded, which is a denial of service written into a configuration file — one
authored expression can occupy the render thread indefinitely. The bound chosen
by the reference implementation is finite and otherwise arbitrary, and is
recorded as such in its source rather than presented as derived; it should be
tuned against real authored content before this specification leaves draft.

Macro persistence is the subtler of the two. TeX's global definition form writes
into the macro table it is given, so an implementation that shares one table
across fields lets a definition in one field silently redefine a symbol in
another — a correctness bug before it is anything else. A fresh table per
expression is the fix, and the reference implementation asserts it by rendering
a global definition and then rendering the symbol it defined.

#### MATH-008

> A malformed math expression **MUST** render as an error indication built from
> escaped text, rather than raising an exception that interrupts rendering of
> the surrounding field.

**Target:** widget

Rationale (non-normative): the alternative is that one mistyped formula takes
down the page around it, which is a bad trade for a mistake an author makes
routinely and can see immediately. The error path builds an escaped node — the
offending source becomes text, not markup — so this requirement costs nothing
against TEXT-016.

### 4.4 Math as a deployment capability

#### MATH-009

> Math support **SHALL** be a capability of a deployment rather than a
> constraint of a field, declared by the deployment and recorded in a content
> file's required capabilities as specified in
> [`02-content-envelope.md`](./02-content-envelope.md).

**Target:** host

Rationale (non-normative): the alternative — a per-field switch — asks an author
to decide, field by field, whether they are allowed to write a formula, when the
only party who knows the answer is the deployment. As a capability, an author in
a math-enabled deployment writes math in any rich-text field, and the envelope
records that the content needs it so that a mismatch is legible rather than
silent.

#### MATH-010

> A deployment declaring the math capability **MUST** ensure that the math
> renderer's styles are applied inside the shadow root of every widget that
> renders math.

**Target:** host

Rationale (non-normative): this requirement exists because "the renderer is
available" is not a sufficient definition of the capability, and the gap is
invisible in any prototype built without shadow DOM.

Styles in the enclosing document do not reach a shadow root. A widget can
therefore produce entirely correct math DOM — every element in the right place,
the accessible subtree present, MATH-002 through MATH-008 all satisfied — and
render as unstyled output, because the stylesheet its elements depend on is on
the other side of a boundary they cannot see across. Fonts are document-level
and load normally; it is only the stylesheet that has to cross.

This requirement states the obligation and deliberately not the mechanism. The
mechanism is a host service, specified with the rest of the host services, and
naming it here would freeze an implementation detail into the wrong document.

#### MATH-011

> A host that renders a content file requiring the math capability without
> providing it **MUST** surface a legible notice rather than rendering the
> expression source as literal text.

**Target:** host

Rationale (non-normative): the failure this prevents is a learner reading
`$\frac{1}{2}$` in the middle of a sentence, and a support ticket that takes a
week to reach the person who can explain it. A missing capability is a
deployment misconfiguration, and it should read as one.
