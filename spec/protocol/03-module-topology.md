# 03 — Module topology and distribution

**Specification:** Grout Interactive Content Protocol
**Version:** `0.10.0-draft` — **Draft**
**Requirement ID section prefixes:** `MODULE`, `INTEGRITY`

This document specifies what a widget module is, what it exports, who registers
its element, and how the bytes at a pinned URL are known to be the bytes that
were reviewed. The conventions it is written in — the requirement-block markup,
the identifier scheme, and the rule that rationale sits outside the blockquote —
are defined in [`00-conformance.md`](./00-conformance.md).

## 1. One decision, five clauses

The module topology is a single decision. It is written here as five clauses
because that is how it is read, not because the clauses can be adopted
separately. Each one is load-bearing for the next:

1. The widget substrate is **external** to a widget bundle.
2. The host page **supplies** the substrate through an import map.
3. Widget bundles are therefore **not self-contained**.
4. A widget module **never registers** an element; it exports one.
5. The host **owns registration**, memoised by pinned module URL.

Deciding any of these on its own produces a contradiction with at least one of
the others. Clause 3 is a consequence of clauses 1 and 2 rather than a separate
choice, and clause 5 is only reachable because of clause 4. The two mechanisms
that would otherwise look attractive — fetching a module and re-serving it from
a blob URL, and letting a module register itself — are each ruled out below with
the reason attached, because both are rediscovered by every implementer who has
not been told why they fail.

Throughout this document, **widget substrate** means the library a widget's
element is built on, whether that is its element base class or its rendering
library, if it uses one at all. The specification names no particular library,
and clause 1 is written so that a widget using none is a first-class case rather
than an exception. A widget **declares** a substrate by naming it among the
specifiers its distribution declares under MODULE-009; that declaration, and not
the widget's source, is where a host reads which substrates the widget needs.
A library the host supplies only as a layer over another substrate, so that a
widget built on that substrate imports it as well, is not a separate substrate.

A host may serve widgets built on different substrates at once, so two scopes
are in use below and each requirement names the one it means. **Each widget
substrate its widgets declare**, said of a host, ranges over every distinct
substrate declared by any widget that host serves. **Each widget substrate the
page's widgets declare** ranges over every distinct substrate declared by a
widget instantiated on one page. A host serving widgets on two substrates has
two in the first sense, and a page carrying widgets of only one of them has one
in the second. Every requirement that says "each" holds for each substrate
separately.

Throughout this document, **host-provided runtime module** means a module the
host supplies to the page once, that a widget imports by bare specifier, and
that a widget does not include in its own bundle. The widget substrate is one
member of that set and not the only one. Sections 2 and 3 state the mechanism
that governs every member; which modules are members is stated by separate
requirements, because the reason one module is shared is not the reason the next
one is. The definition is written in terms of the import map and the bare
specifier alone, so that satisfying it requires no package registry, no
bundler, and no particular implementation language.

## 2. Clause 1 — the substrate is external

The substrate's externality is stated as two requirements rather than one.
MODULE-001 names the widget substrate as a host-provided runtime module;
MODULE-022 states the mechanism that governs every member of that set. They are
separate because the reason the substrate is shared — element base-class
identity — does not hold for every member, and a single requirement carrying
both would carry a rationale that is false for half of what it governs.

#### MODULE-001

> A widget module **MUST** treat the widget substrate as a host-provided runtime
> module, so that MODULE-022 governs how the substrate reaches it.

**Target:** widget

Rationale (non-normative): a bundled substrate produces one copy of the library
per widget on the page, and therefore one distinct element base-class identity
per widget. Two copies of a substrate mean two reactive-element identities,
duplicate registration hazards, and a per-page cost that grows with the number
of widgets rather than staying flat. The per-page overhead figure this
specification permits an implementation to claim — one substrate copy plus N
widget bundles — is true only while this requirement holds.

That rationale is the substrate's own and does not transfer. A member of the set
whose second copy costs bytes rather than correctness is shared for a different
reason, and states that reason in its own membership requirement rather than
inheriting this one.

#### MODULE-002

> A widget **MAY** declare no framework at all and implement the element
> contract by extending the platform's own element base class.

**Target:** widget

Rationale (non-normative): this is not a footnote. A widget written against the
platform, by an implementer who has never seen this project's toolchain, is the
case the whole contract exists to serve. Any requirement in this specification
that cannot be satisfied by a plain platform element is a defect in the
specification, and this requirement is the one that makes that testable rather
than aspirational.

#### MODULE-003

> A host **MUST** publish, for each widget substrate its widgets declare, the
> version range of that substrate it supplies.

**Target:** host

Rationale (non-normative): because the substrate is external, substrate version
skew is a conformance surface rather than an implementation detail. A widget
author has no way to know what the widget will actually run against unless the
host says so, and "the current version" is not an answer a widget can be tested
against. The range is per substrate because the substrates do not move together:
a host that supplies two has two ranges, and one number for the pair would be
true of neither.

#### MODULE-004

> A conformance claim for a host **MUST** record, for each widget substrate its
> widgets declare, the substrate versions at both ends of that substrate's
> published range against which the conformance suite was run.

**Target:** specification

Rationale (non-normative): a range that has only ever been exercised at one
point is a range in name only. Recording both ends is what turns MODULE-003 from
a published number into a tested one, and it has to be done once per substrate:
a claim that records both ends for one substrate says nothing about the other.

### 2.1 The mechanism, stated once

#### MODULE-022

> A widget module **MUST NOT** include a host-provided runtime module in its own
> bundle, whether as the copy it uses or as a fallback for the case where the
> bare specifier does not resolve; it declares each host-provided runtime module
> as an external dependency and imports it by bare specifier.

**Target:** widget

Rationale (non-normative): the bare specifier is the whole of the mechanism. A
widget that imports one names what it needs without naming where the bytes come
from, so the page decides that once and every widget on it agrees by
construction. A bundled copy answers the same question privately, and the page
can no longer state what any of its widgets is running: one copy per page stops
being a property anyone can hold, because a page cannot tell a private copy from
the shared one by looking.

That is also why the fallback is prohibited rather than discouraged. A widget
that carries a bundled copy for the case where the specifier does not resolve
has the bytes back, unconditionally, in every distribution — and a page carrying
such a widget cannot distinguish a fallback that activated from a shared module
that resolved. The hedge does not make the failure softer; it makes the guarantee
unenforceable while leaving it stated. What a missing module should do instead is
described at the end of §3.

Adding a specifier to that external list does not on its own satisfy MODULE-009,
which separately obliges a widget distribution to declare every specifier it
expects the host to resolve on its behalf.

Two traps live in the distribution rather than in this requirement, and both
produce a second copy that no reader of the source can see. The first is
ordering: where a distribution offers several builds and lets a resolver choose
between them by condition, the resolver takes the first condition it recognises
in declaration order, so a browser-facing build declared after a general-purpose
one is never the one chosen. The second is duplication inside a single
distribution: a module whose frozen constants are emitted into more than one
chunk holds two sets of constants that compare unequal to each other, which is
the failure a second copy on the page produces, reached from inside one artefact.

## 3. Clause 2 — the host page supplies each widget substrate its widgets declare

#### MODULE-005

> A host **MUST** supply each widget substrate its widgets declare as a
> host-provided runtime module, so that MODULE-023 governs how each reaches the
> page.

**Target:** host

Rationale (non-normative): the import map is the seam that lets clause 1 hold.
It is also where the integrity entry described in §8 is attached, and where the
mirror model of §8 becomes possible: the specifier a widget imports is stable,
and the origin it resolves to is deployment configuration.

The membership is stated here, and separately on the widget side by MODULE-001,
because the two conformance targets are graded apart: a host that supplies no
substrate and a widget that bundles one are different failures, found by
different parties.

#### MODULE-006

> A host **MUST** load exactly one copy of each widget substrate the page's
> widgets declare, regardless of how many widget modules that page instantiates.

**Target:** host

Rationale (non-normative): the general form of this requirement is MODULE-028,
which states the same property for every host-provided runtime module. This one
is the widget substrate's instance of it, and the substrate is one member of that
set rather than a special case beside it. Both identifiers stand, and this one
keeps its meaning for a host with one substrate: a conformance claim recorded
against it says what it said before the general form was written. For a host
whose widgets declare more than one substrate this revision changes it, from one
copy of the substrate to one copy of each that the page's widgets declare, and a
claim recorded against the earlier text does not speak to the second.

#### MODULE-007

> A conformance assertion **MUST** count the copies of each widget substrate the
> page's widgets declare that are present on the page, after every widget on it
> has been instantiated.

**Target:** specification

Rationale (non-normative): MODULE-006 is the claim, and this is the mechanism
that keeps it honest. A substrate duplicated by an accidentally-bundled
dependency is invisible to a reader of the code and obvious to a count taken at
runtime. The assertion is required rather than recommended because the failure
it catches degrades quietly: two substrate copies produce a working page with a
doubled cost and a class of registration bug that appears only when two widgets
interact.

The general form of this obligation is MODULE-029, which requires the same count
for every host-provided runtime module the page's widgets import. This
requirement is the substrate's instance of it and keeps its identifier for the
same reason MODULE-006 does — the assertion that satisfies it is cited by that
identifier in results that already exist.

### 3.1 The mechanism, host side

#### MODULE-023

> A host **MUST** supply every host-provided runtime module to the page through
> an import map that maps its bare specifier to a pinned immutable URL.

**Target:** host

Rationale (non-normative): this is the other half of MODULE-022, and neither
half is satisfiable alone. A widget that declines to bundle a module has no way
to obtain one; a host that publishes an import map nothing imports by bare
specifier has supplied nothing. The two requirements are written separately
because they are graded separately — a widget and a host are distinct
conformance targets, assessed by distinct parties, usually at distinct times —
and stated together here because a reader who takes one without the other has
half a contract.

Nothing in this section states an integrity guarantee about the bytes a host
serves at that URL. §8 is where that question is settled, and INTEGRITY-011
requires any such guarantee to name the point at which it is enforced and the
behaviour when the mechanism is absent. Supplying a module through an import map
is a distribution mechanism, not a verification one, and describing it as though
it were is exactly the tier-3 substitution §8.3 prohibits.

INTEGRITY-011 requires that guarantee to be named where it is claimed, so it is
named here. The bytes a host supplies for a host-provided runtime module are
covered by the same install-time, server-side verification against the manifest
as the bytes of a widget module — INTEGRITY-001, INTEGRITY-002 and INTEGRITY-003
in §8.1 — which is the only tier that fails closed and the guarantee this
specification claims. Import-map integrity (INTEGRITY-004, INTEGRITY-005) covers
the window between install and load on the engines that implement it; it is
defense in depth and not the guarantee, because an engine without support for
the integrity key ignores that key silently and loads the module anyway. A host
that supplies a module whose bytes it has not verified has not satisfied
MODULE-023.

What that verification does and does not reach, in a deployment where a
host-supplied parser's tokenizer configuration is the host's to choose, is
stated once — in the rationale to TEXT-001 in
[`08-rich-text.md`](./08-rich-text.md) — and is not restated here. Two statements
of one guarantee is how they come to differ.

### 3.2 When the host supplies nothing

A host that supplies no import-map entry for a host-provided runtime module has
not created a degraded page; it has created a page that does not run. The bare
specifier fails to resolve, the widget module is never evaluated, and the widget
does not mount. That is the same path a missing widget substrate already takes,
and it is deliberately the same path: a host defect, surfaced at boot, reported
the way any other failed boot is reported. There is no second code path for a
partially supplied page, because a partially supplied page is not a state this
specification defines.

This is what MODULE-022's prohibition on a bundled fallback buys, and it is the
reason that prohibition is worth its cost. A fallback would convert this loud,
locatable failure into a page that runs while nobody can say what it is running
— and would leave the one-copy-per-page property stated in a document and
unenforceable in fact.

### 3.3 The second member — the Markdown parser

#### MODULE-024

> The Markdown parser specified by [`08-rich-text.md`](./08-rich-text.md)
> **SHALL** be a host-provided runtime module.

**Target:** specification

Rationale (non-normative): the reason is not the substrate's reason, and saying
so is the point of stating membership separately. Two copies of a conforming
parser are not a correctness hazard. The same input produces the same tree, so a
page carrying two of them renders exactly as a page carrying one. What such a
page carries instead is a cost that grows with the number of widgets on it
rather than staying flat, and a second tokenizer configuration that nobody on
the page can see — so a host cannot state what the content it serves will be
parsed by, only that each widget privately decided.

The second reason is the sharper one. A change to the substrate does not
re-render content that already exists; a change to the parser can. The parsed
tree is what the content means, so a parser that recognises one construct more
or one construct fewer than the parser an author wrote against changes what an
existing document says without the document changing. That is why version
agreement matters more for this member than for the substrate, and why joining
this set is a governed decision rather than a convenient one.

What keeps that hazard bounded is not this requirement. It is the subset itself:
the `TEXT-*` requirements of [`08-rich-text.md`](./08-rich-text.md) fix the
constructs and the node vocabulary normatively, so any parser conforming to them
produces the same tree for the same input regardless of who built it.

### 3.4 Admission to the set

#### MODULE-025

> A module **MUST NOT** be admitted to the set of host-provided runtime modules
> unless all four of the following hold: it carries protocol semantics, in that
> two widgets running different versions of it would render or validate the same
> content differently; the duplication it would otherwise cause is material; a
> plurality of widgets need it; and its interface can be frozen.

**Target:** specification

Rationale (non-normative): the four bars are conjunctive, and a module that
fails any one of them is bundled. Each bar removes a different bad candidate. A
module carrying no protocol semantics can differ between two widgets without
anything observable changing, so sharing it buys nothing a bundle does not. A
module whose duplication is immaterial costs more to govern than it saves. A
module one widget needs is that widget's dependency and not the protocol's. And
a module whose interface cannot be frozen turns every host's obligation into a
moving one.

The rule is normative rather than a project convention because of who inherits
it. Admitting a module to this set creates a permanent obligation on every host
of this protocol, in every implementation language, for as long as the
specification stands — including hosts written by people who will never read
this project's contribution notes. A rule with that reach belongs where an
implementer can read it and argue with it, not in a repository they have no
reason to open.

One risk this test does not cover is recorded here rather than left to be
rediscovered. A host that supplies a parser *narrowing* the subset — one
recognising fewer constructs than TEXT-003 names — produces no error anywhere.
The narrowed tokenizer emits text where a construct was expected, the renderer
renders that text faithfully, and the page shows literal characters where an
author wrote a table. Nothing structural detects it. That is part of why
admission is a deliberate act with four bars rather than a convenience: every
member widens the surface on which a host can be quietly wrong, and the only
control over that surface is how few members there are.

**The candidate that was settled another way.** The runtime JSON-Schema
validator — the component a widget would use to check its own configuration
against its own form schema — was once the obvious next candidate for this set,
and was held back because nothing in this specification said whether a widget
should run that check at all. FORM-055 now answers that question: the host
checks every widget's settings against its form schema when it accepts content,
and does not serve content that fails. A widget therefore has no schema check to
run, so it needs no validator in the learner's browser, and the validator is not
a candidate for this set. Keeping it out of the learner's browser entirely does
more for page cost than sharing it ever could.

### 3.5 Version agreement

#### MODULE-026

> A host **MUST** supply, for each host-provided runtime module, a major version
> compatible with the version of this specification that the widget targets.

**Target:** host

Rationale (non-normative): there is no negotiation here, and that is the design
rather than an omission. Nothing is declared in a manifest, nothing is exchanged
at load, and no widget asks a host what it has. The required major is a
capability this specification names and a host either has or does not — the same
shape the widget substrate already uses. A handshake would move the decision to
runtime, which is the one place where the only available responses to a mismatch
are to fail or to guess.

What makes that workable is that rendering stability is a property of the
specified subset rather than of any particular build. For the Markdown parser,
the `TEXT-*` requirements of [`08-rich-text.md`](./08-rich-text.md) fix the
constructs, the node vocabulary, and the constructs that must be disabled, all
normatively — so any conforming parser produces the same tree for the same
input. That is what keeps content authored today rendering in five years once
the parser is host-supplied, and what keeps the protocol implementable in any
toolchain: stability cannot be allowed to depend on one particular package being
the one present.

This requirement sits beside MODULE-003 and MODULE-004 rather than replacing
them. Those two govern what a host publishes about the substrate range it
supplies and what a conformance claim records about the range it was tested
against; this one governs which major a host must supply, for every member of
the set. A host owes all three.

**The concrete major is owed at publication and is not stated in this revision.**
The rule is named here; the number the Markdown parser requires is not. The
reference implementation's packages are unpublished, so a number written today
would be chosen before the artefact it describes exists and would be wrong
within one release — and a specification that names a version nobody can obtain
is worse than one that names none, because it reads as checkable. The obligation
has an owner and a trigger: the editors of this specification state the required
major in the revision that accompanies the first published release of a
conforming parser, and a revision that publishes one without stating it is
incomplete.

### 3.6 Identifying a copy

#### MODULE-027

> A host **MUST** supply, for each host-provided runtime module, a module that
> announces its own version to the page as it initialises, by appending that
> version as a string to an array held in a global property whose name is
> derived from the module's name and ends in `Versions`, creating that array if
> it is absent and never replacing an array that already exists; the Markdown
> parser of [`08-rich-text.md`](./08-rich-text.md) announces itself as
> `groutMarkdownVersions`.

**Target:** host

Rationale (non-normative): announcing is part of the mechanism rather than an
implementation detail, and the reason is how the one-copy-per-page property is
graded. There is no way to interrogate a running page for the number of times a
module graph was instantiated. Reading a registry that each copy writes to as it
initialises is the only mechanism that works, so a member publishing no registry
cannot be counted, and a property nobody can count is not a conformance surface.
That obligation falls on every implementation of every member, including
implementations the editors of this specification will never see, which is why
the name and the shape are written here rather than left to one package's
source.

The shape is a page-level property holding an array of strings, and nothing
more: a name any script on the page can read without importing the module, and
values a reader can compare. An implementation in any language that targets the
browser can publish that. Nothing here depends on a framework, a decorator, a
context object, a module-system feature, or any capability beyond assigning to a
global and appending to an array — deliberately, because a widget that declares
no framework at all is a first-class case in this document, and a mechanism only
one toolchain can satisfy would quietly make it a second-class one.

**Appending, never replacing.** Two copies have to produce two entries. A module
that assigns its version rather than appending it reports one copy for any
number of copies, and reports it as a pass — which is exactly the failure the
registry exists to detect. An array of version strings also says *which* two: one
copy at one version and one at another is a host serving two pinned URLs and is
a manifest defect; two copies at the same version is one URL reached through two
specifiers and is an import-map defect. Those are different faults with
different fixes, and a counter cannot tell them apart.

**Absence is a legitimate zero.** A member the host supplies but that no widget
on the page imports is never evaluated and announces nothing. Its registry is
absent, its copy count is zero, and that is a conforming page rather than a
fault. A widget that renders no Markdown is graded exactly as one that does; it
simply produces no count for that member. Stating this is not a courtesy. A
reader who treats a missing registry as evidence of a defective host converts a
correct page into a failure, and a widget that uses none of a member's
capability has no way to make that verdict go away — it cannot cause a module it
does not import to load.

**A registry that exists and is not an array is not zero either.** It is a count
that cannot be read, and an implementation reading it has to be able to say so
rather than report a pass or a zero. Folding the unreadable case into the absent
case reports "no copy was found" about a page where one demonstrably loaded. The
three states are distinct — absent, present and countable, and present and
unreadable — and an implementation that collapses any two of them grades
something other than what this requirement says. The check is a type check and
not an authenticity one: the registry is a diagnostic that any script on the
page can write to, never an access control, and nothing in this specification
relies on it being unforgeable.

### 3.7 One copy of each member

#### MODULE-028

> A host **MUST** load exactly one copy of each host-provided runtime module per
> page, regardless of how many widget modules that page instantiates.

**Target:** host

Rationale (non-normative): this is the general form of MODULE-006, and MODULE-006
is the widget substrate's instance of it. Both identifiers stand. A conformance
claim recorded against the substrate's copy count means after this revision what
it meant before it, and a host that satisfies the general form satisfies the
substrate's case by construction.

One copy per page is the property the whole mechanism was adopted to produce.
Clause 1 removes the copy a widget would otherwise carry and clause 2 supplies
the one the page has instead; a member present twice is the outcome those two
clauses exist to prevent, arrived at anyway. What differs between members is what
a second copy costs. For the substrate it is a second element base-class
identity and a class of registration defect that appears only when two widgets
interact. For the Markdown parser it is a second tokenizer configuration that
nobody on the page can see, so a host can no longer say what the content it
serves will be parsed by. The requirement is the same in both cases because the
mechanism is the same; the consequences of breaking it are member-specific and
are stated with each member.

#### MODULE-029

> A conformance assertion **MUST** count, for each host-provided runtime module
> that the page's widgets import, the copies present after every widget on the
> page has been instantiated.

**Target:** specification

Rationale (non-normative): MODULE-028 is the claim, and this is the mechanism
that keeps it honest — the same argument MODULE-007 makes for the substrate,
which this generalises. A member duplicated by an accidentally-bundled
dependency is invisible to a reader of the code and obvious to a count taken at
runtime. The count is taken after instantiation rather than after load because a
member imported lazily on first render has not arrived yet at any earlier point,
and a count taken before it arrives reports a page that conforms for a reason
that has not happened. Counting is required rather than recommended because the
failure degrades quietly: the page works, at a cost that grows with the number
of widgets on it, and nothing a reader can see says which page has one copy and
which has two.

**The count is scoped to the members the page's widgets import, and that scope is
part of the requirement rather than an implementation note.** A widget that
imports no member beyond the substrate produces no count for the others, and
that is a pass. It is not a gap, not an unresolved result, and not something an
implementation reports as missing. This is the property most easily lost by
accident, because the natural way to write a generalised count is to read every
member's registry unconditionally and treat a missing one as a failure to
observe. Doing that gives a widget which renders no Markdown a new way to fail,
for a module it correctly never imported, on a page that is behaving exactly as
this document specifies. Reading MODULE-027's registries preserves the
distinction: absent is zero and conforming, present and countable is a count, and
present but unreadable is a verdict of its own.

## 4. Clause 3 — widget bundles are not self-contained

A widget bundle is an incomplete artefact by design. It cannot be evaluated
without the specifiers its host resolves for it. This is the price of clause 1,
and it is worth stating plainly, because it decides which loading paths are open
to a host and which only look open.

#### MODULE-008

> A host **MUST NOT** load a widget module from a URL scheme under which that
> module's own relative sub-imports cannot resolve, or load a widget module whose
> bytes it has not verified against the manifest before they are evaluated,
> whatever the URL scheme.

**Target:** host

Rationale (non-normative): the design at issue is fetch-and-verify — download
the module bytes, hash them, and if the hash matches, hand them to the page from
a blob URL, so that nothing unverified is ever evaluated. That design is
permitted. This requirement is written over what a scheme can resolve rather
than over a list of schemes because an earlier revision of it forbade the design
outright, on a premise that has since been measured and found false.

The measurement, stated in both directions. A **bare** specifier inside a module
imported from a blob URL resolves through the page import map's top-level
`imports`, and works: resolving a bare specifier consults the importing
document's import map rather than the importing module's base URL, so having no
base URL costs it nothing. A **relative** specifier inside that same module does
not resolve at all. A blob URL has no meaningful base URL to resolve against,
and the browser rejects the specifier outright rather than fetching anything.

What breaks under an origin-less scheme is therefore the module's own relative
sub-imports, and nothing else. A code-split chunk is referenced by exactly such
a specifier, which is why a bundle that emits one renders correctly wherever it
is served from a real URL and goes blank where it is not, with no intermediate
state in which anyone notices. What does not break is the part clause 1 depends
on: every specifier a widget bundle expects its host to resolve is bare, and
MODULE-009 requires the distribution to declare each one. The fetch-verify-blob
path is available to a host precisely because clause 3 holds — a bundle that is
not self-contained names what it needs, and what it names is the kind of
specifier that survives being loaded without an origin.

Narrowing the scheme prohibition narrows nothing about verification, and the
two are stated in one requirement because this is the natural place to confuse
them. Whichever URL scheme is used, the bytes must have been verified against
the manifest before they are evaluated; §8.1 specifies that verification and
INTEGRITY-001, INTEGRITY-002 and INTEGRITY-003 are its requirements. A host that
hands unverified bytes to the page from a blob URL has performed the ceremony of
this design without the step the design exists for, and has satisfied neither
half of this requirement.

#### MODULE-009

> A widget distribution **MUST** declare every specifier it expects the host to
> resolve on its behalf.

**Target:** widget

Rationale (non-normative): this is what makes "not self-contained" an auditable
property rather than a description. An administrator installing a widget can
compare the declared specifiers against what the deployment supplies and find
the mismatch before a learner does, instead of discovering an unresolvable bare
specifier as a blank widget in production.

The declaration is the descriptor's `externals` member (§8.7): an array of bare
specifiers, where `[]` declares none.

## 5. Clause 4 — a widget module never registers an element

#### MODULE-010

> A widget module **MUST NOT** call `customElements.define()` at any point
> during its evaluation, nor register any element in the global
> `CustomElementRegistry` as a side effect of being imported.

**Target:** widget

Rationale (non-normative): a self-registering module makes it impossible for two
pinned versions of the same widget to coexist on one page, and it takes a naming
decision away from the only party — the host — that can see the whole page. The
platform behaviour that makes the coexistence failure hard rather than merely
untidy is recorded under MODULE-017. The single, deliberate exception to this
requirement is the registration sidecar specified in
[`04-standalone.md`](./04-standalone.md), which exists precisely so that this
requirement can be a flat prohibition everywhere else. A distribution's authoring
module is under the same prohibition (MODULE-042).

#### MODULE-011

> A widget module **MUST** export the widget's element class under the name
> `WidgetClass` and a suggested tag name, as a string, under the name
> `suggestedTagName`.

**Target:** widget

Rationale (non-normative): the export pair is the whole module contract. The
class is what the host registers; the suggested tag name is what the host
derives a resolved name from. Neither is a default the host can invent, and
neither is read from a side channel such as a filename or a manifest field,
because both must survive being bundled and served from an arbitrary URL.

The two export names are part of the contract, not an implementation detail.
Earlier revisions required "the element class and a suggested tag name" without
naming either, which let a widget written from this text alone export
`default` or `tagName` and fail every host, which reads `WidgetClass` and
`suggestedTagName`. A cold implementer found the names only by reading the
conformance suite's source ([`questions/cold-run-1.md`](../questions/cold-run-1.md), B1). This is an
amendment to the requirement's text under CONFORM-003; the identifier and the
target are unchanged, and every widget that worked with a host before this
amendment already used these names.

#### MODULE-012

> A suggested tag name **MUST** carry a vendor prefix.

**Target:** widget

Rationale (non-normative): the prefix is what keeps two independently authored
widgets that both call themselves a flashcard from being the same suggestion.
`acme-flashcard` and `webnubs-flashcard` are different suggestions; `flashcard`
and `flashcard` are a collision the host has to break arbitrarily.

#### MODULE-013

> A widget not published by this project **MUST NOT** use the `webnubs-` prefix
> in its suggested tag name.

**Target:** widget

Rationale (non-normative): the prefix is reserved so that it means something.
This is a naming reservation, not a technical restriction — nothing prevents a
third party from using it, and the conformance suite reports it as a failure.

#### MODULE-014

> A host **MUST** reject a widget module whose exported suggested tag name is
> absent, empty, or contains only whitespace, and report the rejection as a
> named failure.

**Target:** host

Rationale (non-normative): the alternative — deriving a tag name from the module
URL, the filename, or a counter — turns a malformed distribution into a widget
that loads under a name nobody chose. It would also be the one path by which an
unprefixed name enters the registry, quietly undoing MODULE-012. Failing by name
at install is a cheap, legible error; a widget registered as
`widget-7` is a support ticket a year later.

#### MODULE-015

> A host **MUST** compare tag names as ASCII code-point equality over the
> platform's valid custom element name production, applying no Unicode
> normalisation, case folding, or other equivalence.

**Target:** host

Rationale (non-normative): the platform's valid custom element name production
is lowercase by construction, so case folding has nothing to do and adding it
only creates a second notion of equality. The real hazard is normalisation: two
names that a normalising comparison calls equal, and the registry calls
different, produce a host that believes it has already registered an element the
registry has never heard of. Specifying the comparison exactly means an
implementer never has to decide, and two hosts never disagree about whether two
names are the same name.

## 6. Clause 5 — the host owns registration

#### MODULE-016

> A host **MUST** be the only party that registers a widget's element with the
> global custom element registry.

**Target:** host

#### MODULE-017

> A host **MUST** key its element registration cache by the widget's pinned
> module URL rather than by tag name.

**Target:** host

Rationale (non-normative): this is the clause with a platform behaviour behind
it, and the behaviour is not the one most implementers remember.
`customElements.define()` throws when the registry already holds an entry with
the same name **or the same constructor**. A cache keyed by tag name is
therefore insufficient: two content items on one page that reference the same
pinned module URL resolve to the same module instance, and hence to the same
class object, so a second registration under a second derived name throws even
though the name is free. The throw aborts module evaluation and blanks the
widget. Keying by pinned module URL makes both the name and the constructor
unique by construction, which is the only version of this cache that cannot
throw.

#### MODULE-018

> A host **MUST** perform at most one dynamic import and at most one element
> registration per pinned module URL for the lifetime of a page.

**Target:** host

#### MODULE-019

> Content, style selectors, and conformance assertions **MUST NOT** depend on
> the resolved tag name of a widget element.

**Target:** specification

Rationale (non-normative): the resolved tag name is host-determined. A host is
expected to derive it from the suggested tag name plus a discriminator that
distinguishes two pinned versions of one widget, and the specification
deliberately does not fix that derivation — so the resolved name is not stable
across hosts, and is not stable across versions of one host. Content references
a widget by pinned URL and hash; the tag name never appears in content. This is
what keeps version-discriminated tag names out of authored content, which is
discussed in §7.

#### MODULE-020

> A widget element **MUST** attach its shadow root with
> `attachShadow({ mode: 'open' })`.

**Target:** widget

Rationale (non-normative): a closed shadow root cannot be traversed by the
automated accessibility tooling this specification's conformance suite is built
on. Not "is harder to traverse" — cannot, at all. A widget with a closed root
does not fail the automated accessibility tier; it makes that tier structurally
impossible to run, which means an accessibility claim about it rests on nothing.
Since accessibility conformance is a gate rather than a grade, an untestable
widget is a non-conformant one, and it is cheaper to say so as a structural
requirement than to discover it as an unexplained empty result.

#### MODULE-030

> A widget **MUST** function when its element is inserted into a shadow root
> that the widget does not own, exactly as it functions when its element is
> inserted into a document's light tree.

**Target:** widget

Rationale (non-normative): a host may place every widget inside a shadow root of
its own, so that neither the host's page nor the host's chrome can reach the
other: the page's styles cannot select a widget's element and the page's
scripts cannot find it through `document`. A widget that finds itself through
the document — `document.querySelector`, `document.activeElement` read as its
own focus, `document.elementFromPoint` for hit-testing — works in a light tree
and fails there. The element's own root (`getRootNode()`, its shadow root's
`activeElement` and `elementFromPoint`) answers the same questions in both
places. Host discovery already crosses the boundary, because the discovery event
is composed (STANDALONE-003).

The same boundary has a consequence for the host. A host that places widgets
inside a shadow root of its own and listens for the discovery event outside that
root, on `document` or on the element that hosts the root, sees `event.target`
retargeted to that element, so every widget appears to be the same one. Such a
host listens inside its shadow root, or, if that root is open, reads the widget
from `event.composedPath()[0]`.

## 7. Two rejected mechanisms

#### MODULE-021

> A host **MUST NOT** depend on scoped custom element registries for the
> coexistence behaviour required by this section.

**Target:** host

Rationale (non-normative): scoped registries are the obvious answer to
coexistence and are shipping in some engines, but not in all of them, and the
outstanding implementation is not on a published timeline. A host is free to use
one as an optimisation behind a seam, provided the behaviour required by §6 is
unchanged when it does not. What is prohibited is making the specification's
coexistence guarantee contingent on a feature a conformant browser may not have.

**Version-discriminated tag names in authored content.** The other mechanism
that solves coexistence is to write the version into the tag name and put that
name in the content — `acme-flashcard-v2`. It works, and it is rejected.
Content outlives the widget version it was authored against; baking a version
into content makes the tag name a migration surface, so that upgrading a widget
requires rewriting every document that uses it. MODULE-019 is the requirement
that keeps this option closed.

## 8. Integrity

Three different guarantees hide under the word "integrity", and they are not
interchangeable. Naming which one is claimed is the difference between a
security property and a security-flavoured sentence, so this section names all
three and states which one this specification claims.

| Tier | Guarantee                                  | Enforcement point                                     | Failure mode                                                                              | Status                                                  |
| ---- | ------------------------------------------ | ----------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| 1    | The installed bytes are the reviewed bytes | The installer, server-side, before install completes  | Fails closed — the install is rejected and the administrator is told why                  | **Claimed. Normative.**                                 |
| 2    | The loaded bytes are the manifest's bytes  | The browser, at module load, via import-map integrity | Degrades silently on a browser without support — the key is ignored and the load succeeds | **Defense in depth. Not the claim.**                    |
| 3    | None                                       | Nowhere                                               | A hash is recorded and nothing compares it to anything                                    | **Prohibited as a description of either of the above.** |

Every requirement in this section names its enforcement point and its failure
mode, because a guarantee stated without either is not checkable — and a
guarantee that no one can check is indistinguishable from tier 3.

### 8.1 Tier 1 — install-time verification

This is the guarantee this specification claims. It is enforced server-side, at
install, which is also where the decision to trust a widget is made: installing
a widget is a deliberate, auditable administrative action, so it is the right
place for a hard gate and the right place to produce an audit artefact.

#### INTEGRITY-001

> A host **MUST** verify the content hash of each widget module against the
> manifest before that module is installed.

**Target:** host

#### INTEGRITY-002

> A host **MUST** reject an install in which a computed module hash does not
> equal the hash recorded in the manifest, and report the mismatch to the
> administrator.

**Target:** host

Rationale (non-normative): rejecting is the whole point — a verification step
that logs a warning and proceeds has the cost of verification and the guarantee
of tier 3. Reporting to the administrator matters as much as rejecting: this
tier's value is that it produces something a human can point at afterwards, and
a silent rejection is an outage with no explanation attached.

#### INTEGRITY-003

> A host **MUST** reject an install whose manifest records a hash in an
> algorithm the host does not implement, rather than proceeding without
> verifying that module.

**Target:** host

Rationale (non-normative): the alternative failure mode is the dangerous one. A
host that skips a hash it cannot compute installs an unverified module while
reporting success, which converts tier 1 into tier 3 for exactly the modules
whose provenance is least understood. Failing closed on an unrecognised
algorithm also makes an algorithm migration visible as a loud error at install
rather than as a silently dropped check.

### 8.2 Tier 2 — import-map integrity in the browser

#### INTEGRITY-004

> A host **MAY** additionally emit import-map integrity entries for the modules
> it supplies to the page.

**Target:** host

Rationale (non-normative): this is genuinely worth doing on the browsers that
support it. It is defense in depth: it covers the window between install-time
verification and load, which tier 1 does not, on the deployments where it works.

#### INTEGRITY-005

> A host **MUST NOT** describe import-map integrity as the guarantee that widget
> modules are verified, because a browser without support for the integrity key
> ignores that key silently and loads the module anyway.

**Target:** host

Rationale (non-normative): note the failure mode precisely. An unsupported
integrity key is not a parse error and not a warning — it is ignored, and the
page works. That is the worst available failure shape for a security control,
because the deployment that is not protected looks exactly like the deployment
that is. It is why this tier is described as defense in depth and never as the
claim.

### 8.3 Tier 3 — a hash nobody checks

#### INTEGRITY-006

> An implementation **MUST NOT** describe a hash that no step in its pipeline
> verifies as either install-time verification or browser-enforced integrity.

**Target:** host

Rationale (non-normative): a recorded hash is a claim about bytes, and a claim
nothing tests is a comment. This requirement exists because tier 3 is not a
hypothetical: it is what tier 1 or tier 2 becomes when the verification step is
removed, disabled in an environment, or never wired up, and the manifest field
that remains behind looks identical either way.

### 8.4 The two-stage boot

#### INTEGRITY-007

> A host that claims browser-enforced integrity for lazily loaded widget modules
> **MUST** emit its import map from a blocking classic script that runs before
> the host module loads.

**Target:** host

Rationale (non-normative): an import map must be present before any module that
depends on it loads, so a host that discovers its widgets by reading content
after boot has already missed its chance. The appealing alternative is to inject
a second import map carrying integrity for the widgets just discovered. It is
not portable: at least one major engine supports only a single import map
declaration per document, and the injected second map is ignored there — again
silently, with the page continuing to work. So the only portable shape is a
two-stage boot, in which a blocking classic script reads the content manifest
and writes the import map before the host's own module is fetched. This is a
real constraint on anyone embedding the protocol, which is why it is in the body
of the specification rather than in a note: it changes what an embedding page
must look like, and it is the price of upgrading from tier 1 to tier 1 plus tier 2.

### 8.5 URLs, origins, and the mirror

#### INTEGRITY-008

> A widget module URL recorded in a manifest **MUST** be absolute, immutable,
> and use the https scheme.

**Target:** host

Rationale (non-normative): immutable means the bytes at that URL never change —
a URL that can be republished with new content makes every hash in the manifest
a statement about the past. Where immutability is achieved by a content-addressed
path, a version segment, or an origin's publishing policy is a deployment
decision this specification does not fix.

#### INTEGRITY-009

> A manifest **MUST NOT** pin the origin from which a widget module is served.

**Target:** host

Rationale (non-normative): the manifest pins content hashes, not origins. That
one choice is what makes a self-hosted mirror a first-class deployment rather
than a downgrade: a mirror is verifiable, because the bytes it serves are hashed
and compared, instead of trusted, because of where they came from. Pinning an
origin would add nothing to the guarantee — the hash already covers the bytes —
and would remove the mirror.

#### INTEGRITY-010

> A host **MUST** resolve widget module origins from configuration, with no
> origin written into implementation code.

**Target:** host

Rationale (non-normative): this is the requirement that keeps INTEGRITY-009
true in practice. A hardcoded origin is a mirror that cannot be used, and it is
usually introduced as a default that "everyone overrides anyway" — which is to
say, one that nobody notices until the mirror is the only reachable origin.

### 8.6 The honesty requirement

#### INTEGRITY-011

> An integrity guarantee stated by an implementation or by this specification
> **MUST** name the point at which it is enforced and the behaviour when the
> mechanism is absent.

**Target:** specification

Rationale (non-normative): this is the generalisation of everything above, and
it is written as a requirement because the specific cases will not stay
exhaustive. A new mechanism will be added, and the question that must be asked
of it is not whether it improves security but where it is checked and what
happens when it is not there. Any answer of the form "the browser handles it"
fails this requirement, because it names neither.

### 8.7 Distributions and install manifests

A widget distribution is the set of files a host installs for one widget. This
section says how a distribution names its files, and what "the manifest" of
§8.1 is. It adds no new trust: the bytes are verified exactly as §8.1 says. A host reads
the manifest in one of two forms, an archive or a list of files (INTEGRITY-012
and INTEGRITY-013), and wherever §8.1 says "the manifest", either is meant.

A distribution carries `grout.json`, its **descriptor**, at its root:

```json
{
  "descriptorVersion": 1,
  "name": "@example/widget-mcq",
  "title": "Multiple choice question",
  "module": "dist/widget-mcq.js",
  "elementManifest": "custom-elements.json",
  "formSchema": "form-schema.json",
  "catalogs": { "en": "authoring/en.json" },
  "migrations": "dist/migrations.js",
  "authoring": {
    "module": "dist/widget-mcq-authoring.js",
    "elements": ["example-mcq-key-field"]
  },
  "externals": ["lit", "@example/widget-base"]
}
```

`descriptorVersion`, `name`, `title`, `module` and `externals` are required. The
other members name the optional files of a distribution: `elementManifest`,
`formSchema`, `catalogs` (a map from language tag to catalog file),
`migrations` and `authoring` (the authoring module and the custom field
elements it supplies, MODULE-041). Each `externals` entry is a bare specifier: not empty, not
beginning `.` or `/`, and not beginning with a URL scheme (matching
`^[A-Za-z][A-Za-z0-9+.-]*:`, so `node:fs` and `data:` are not bare).

Every pattern in this section must match the entire value: a trailing newline
is not allowed to slip past a `$`. Lengths count Unicode code points.

The values in a descriptor are paths inside the distribution. They are not
module URLs, so INTEGRITY-008 does not apply to them.

#### MODULE-033

> A widget distribution **MUST** carry a file named `grout.json` at its root,
> conforming to this section.

**Target:** widget

#### MODULE-034

> A host **MUST** refuse a descriptor that lacks a required member
> (`descriptorVersion`, `name`, `title`, `module`, `externals`), that has a
> member of the wrong type, that has a member this section does not define, or
> whose `externals` holds an entry that is not a bare specifier. The value of
> `descriptorVersion` is `1`. A host that finds any other integer there
> **MUST** refuse the descriptor as an unsupported version, report only that,
> and judge nothing else in it.

**Target:** host

Rationale (non-normative): a later descriptor version may add members. A host
that ignored members it did not know would install a widget it had only half
read, so an unknown member is a refusal, as it is in a form schema (FORM-051).

#### MODULE-035

> Every path in a descriptor **MUST** be relative and `/`-separated, and each
> of its segments **MUST** match `^[A-Za-z0-9][A-Za-z0-9._-]*$`. The `module`,
> `migrations` and `authoring.module` paths **MUST** end in `.js`; the other
> paths **MUST** end in `.json`. Each key of `catalogs` **MUST** be a language tag matching
> `^[a-z]{2,3}(-[A-Za-z0-9]{1,8})*$`. A host **MUST** refuse a descriptor that
> breaks any of this.

**Target:** host

Rationale (non-normative): a segment cannot be empty, `.` or `..`, and a path
cannot be rooted, so a descriptor can name nothing outside its own
distribution.

#### MODULE-036

> A descriptor's `name` **MUST** be a valid npm package name: it matches
> `^(@[a-z0-9-~][a-z0-9-._~]*/)?[a-z0-9-~][a-z0-9-._~]*$` and is at most 214
> characters. Its `title` **MUST** be a non-empty string of at most 200
> characters, with no control characters (Unicode general category Cc: U+0000–U+001F and
> U+007F–U+009F). A host **MUST** refuse a descriptor
> that breaks either.

**Target:** host

Rationale (non-normative): the `name` is the widget's identity. By convention it
is the package name, but a host reads it from the descriptor and never from
`package.json`. The `title` is what administration and authoring screens show.

#### MODULE-037

> The file named by `module` **MUST** be the whole widget module: it
> **MUST NOT** import anything by relative specifier.

**Target:** widget

Rationale (non-normative): a host places only the files the descriptor names, so
a bundle split into chunks would install and then fail to load. A later
descriptor version may add a member that lists chunks. A host does not read the
module to check this; it is a requirement on the widget.

#### MODULE-038

> Installing a distribution whose `name` is already installed **MUST** replace
> that widget. A host **MUST** refuse a distribution whose module file name (the
> last segment of `module`) is held by a widget of a different `name`, and the
> refusal **MUST** say which widget holds it.

**Target:** host

Rationale (non-normative): content refers to a module by its file name, so two
widgets cannot share one.

#### MODULE-039

> A host **MUST** refuse to install a module, and **MUST** refuse to activate a
> runtime, when a specifier the module declares in `externals` is not one the
> runtime's import map supplies. The refusal **MUST** name the module and the
> specifier.

**Target:** host

Rationale (non-normative): a module declares its `externals` under MODULE-009 so
that the host can tell, before any page loads it, whether the page can run it.
Checking at the two moments the answer can change closes both holes: a module
installed against a runtime that lacks something it imports, and a runtime
swapped for one that drops something an installed module imports. Either way
the failure is a bare-specifier error in a learner's browser; the host that
holds the install record can say it once, to an administrator, with the names.

#### MODULE-041

> A descriptor's `authoring` member, where present, **MUST** be an object with
> exactly two members: `module`, the path of the distribution's authoring
> module, and `elements`, a non-empty array of unique strings, each a valid
> custom element name (lowercase, beginning with a letter, containing a hyphen,
> and not a name the HTML specification reserves). A host **MUST** refuse a
> descriptor that breaks any of this, and **MUST** refuse one whose
> `authoring.module` path is also its `module` path or its `migrations` path.

**Target:** host

#### MODULE-042

> The authoring module **MUST** export, under the name `customFields`, an object
> whose own keys are exactly the tag names of `authoring.elements` and whose
> values are the element classes that render those custom fields. It **MUST
> NOT** import anything by relative specifier, **MUST NOT** register any element
> (MODULE-010 applies to it as it does to the widget module), and every bare
> specifier it imports **MUST** be listed in the descriptor's `externals`.

**Target:** widget

#### MODULE-043

> A host **MUST** refuse to install a distribution whose form schema names, in
> an `x-grout.element` (AUTHORING-001), a tag name that its descriptor's
> `authoring.elements` does not hold, including when the descriptor has no
> `authoring` member. The refusal **MUST** name the field and the tag.

**Target:** host

Rationale (non-normative): a custom field is code that runs only where content is
authored, so it travels in its own file. A learner's page never requests it, and
the widget module's size is what a learner pays for and nothing more. The
authoring module follows the widget module's rules for the same reasons they
exist there: one file, because a host places only what the descriptor names; no
registration, because the host is the one party that can see the whole page
(AUTHORING-005 says how it registers these classes); and declared externals,
because `externals` is one list for the distribution and MODULE-039 checks all of
it. `elements` is a list, not a map to export names, so the set a host fixes at
install (AUTHORING-002) is read from the descriptor directly and the module has
one export to check. MODULE-043 is the check that needs both documents: a schema
that names an element the distribution does not supply is a field that can only
ever render its error state (AUTHORING-006), and the moment to say so is the
install, to an administrator, not the first time an author opens the form.

`MODULE-040`, which let a descriptor declare `slotTiming` so a host would refuse
slot times on a module that ignored them, was withdrawn in `0.9.0-draft` with the
slot times it guarded ([`02-content-envelope.md`](./02-content-envelope.md)
§11.8). It is recorded in [`../deprecated.json`](../deprecated.json) and is never
issued again.

#### INTEGRITY-012

> In archive form, a distribution is one gzip-compressed tar file and one
> integrity value. Verifying the archive's bytes verifies every
> file the descriptor names. The descriptor **MUST** sit at the archive's root,
> or under exactly one top-level directory. A host **MUST** refuse an archive
> that holds a link, device or FIFO entry, an absolute name, a name with a
> `..` segment, or two entries of one name, and **MUST NOT** write any entry
> before the archive has verified. The tar is POSIX ustar. A host **MUST**
> honour the `path` and `size` of a PAX extended header, **MAY** ignore PAX
> keys that only describe metadata (timestamps, ownership, a comment, or a
> vendor's own keys), and **MAY** refuse a GNU long-name header, a PAX global
> header and any other PAX key.

**Target:** host

Rationale (non-normative): the single top-level directory is what `npm pack`
makes (`package/`). Refusing before writing means a hostile archive is a
refusal, never a half-extracted directory.

#### INTEGRITY-013

> In listed form, a distribution is installed from `{"modules": [ … ]}`, a
> non-empty array in which each entry has the shape of a descriptor, except that
> every path is replaced by an object `{"path", "integrity"}` (a catalog maps its
> language tag to that object, and `authoring.module` is that object). Each file is verified against its own integrity value. A host **MUST** refuse a
> listed manifest that does not have this shape, and **MUST** install all of its
> modules or none. A path listed more than once in one entry **MUST** carry the
> same integrity value every time (the same algorithm and digest, whether
> written in base64 or in hex), whether it is listed under two roles or for two
> locales. A host **MUST** refuse a manifest in which it does not, as
> `bad-integrity` at the later occurrence's integrity.

**Target:** host

#### INTEGRITY-014

> An integrity value **MUST** be `<algorithm>-<digest>`, where the algorithm is
> `sha256`, `sha384` or `sha512`, in lowercase, and the digest is the base64 form
> of the hash, the syntax of Subresource Integrity: the standard alphabet
> (`A–Z a–z 0–9 + /`), `=` padding, and exactly the length the algorithm's digest
> has (44, 64 and 88 characters). A host **MAY** also accept a digest in
> hexadecimal, which is then lowercase and exactly 64, 96 or 128 characters.

**Target:** host

Rationale (non-normative): base64 is what npm records for a package, so the
value in a registry's own metadata is already one. INTEGRITY-003 still governs
an algorithm a host does not implement.

## 9. Declaring theming tokens

#### MODULE-031

> A widget distribution **MAY** declare, in its element manifest
> (`custom-elements.json`), the CSS custom properties its styles read, as
> `cssProperties` on the custom element's declaration, each with a `name` beginning
> with `--`, a `syntax` that is one of `<color>`, `<length>`, `<time>`, `<number>`
> or `<family-name>#`, and a `default`. A host **MUST NOT** apply a theme value to a
> token the widget does not declare.

**Target:** widget

Rationale (non-normative): `cssProperties` is the element-manifest format's own
place for the custom properties an element reads, so a widget needs no new file
and a registry or editor that already reads manifests already reads this. The
declaration is what makes theming portable: a host learns what it, and an author,
may set from the widget alone, with no names agreed in advance.

#### MODULE-032

> A host **MUST NOT** honour token declarations from an element manifest whose
> bytes its install record does not cover by digest.

**Target:** host

Rationale (non-normative): the manifest decides which values a host will set on
the widget's element, so it is part of what an administrator installed, verified
on the same terms as the module (§8). A manifest swapped after install could only
change which declared names are settable, since every value is still checked
against its syntax, but an install record that covers some of what a host acts on
and not the rest is not an audit record.

