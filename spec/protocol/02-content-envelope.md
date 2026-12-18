# 02 — Content envelope

**Specification:** Grout Interactive Content Protocol
**Version:** `0.8.0-draft` — **Draft**
**Requirement ID section prefix:** `ENVELOPE`

This document specifies the content envelope: the JSON document that names which
widgets a piece of content is made of, where their code comes from, and what
configuration each one is given. It is the one artefact in this system that must
still open in five years, so every field it carries is either traceable to a
locked decision or to a specific failure mode observed elsewhere, and nothing is
carried for convenience.

Read [`00-conformance.md`](./00-conformance.md) first. It defines the two
conformance targets, the requirement-block markup used below, and the identifier
scheme.

## 1. Field summary (non-normative)

| Field                              | Type                     | Carries                                                                                                       |
| ---------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `schemaVersion`                    | integer ≥ 1              | The envelope format revision. Monotonic; unrelated to any package version                                     |
| `contentInstanceId`                | non-empty string         | Authoring-time identity of this content instance                                                              |
| `widgets`                          | array                    | One entry per widget in the content                                                                           |
| `widgets[].widgetId`               | non-empty string         | Authoring-time identity of one widget, unique within the envelope                                             |
| `widgets[].module.url`             | absolute `https` URL     | Where the widget's code is pinned                                                                             |
| `widgets[].module.integrity`       | hash-prefixed digest     | What the widget's code must hash to                                                                           |
| `widgets[].config`                 | inert JSON               | The widget's authored configuration                                                                           |
| `widgets[].configVersion`          | integer ≥ 1              | The revision of that widget's own config schema its `config` was authored against                             |
| `requiredCapabilities`             | array of strings         | Capability names the content was published against                                                            |
| `metadata`                         | object                   | Reserved block: `title`, `license`, `author`, `source`, `assets`                                              |
| `widgets[].slots`                  | array                    | A container's ordered slot list: one member per child, each naming the slot, the child, and the child's label |
| `widgets[].aggregationPolicy`      | one of four named values | How a container's aggregate score is derived from its children's                                              |
| `widgets[].unattemptedChildPolicy` | one of two named values  | What a child the learner never touched does to that derivation                                                |
| `widgets[].gates`                  | array                    | The conditions under which a container's child becomes available                                              |
| `widgets[].tokens`                 | object of strings        | The author's theme values for the widget's declared tokens                                                    |

The first ten rows are the whole of a widget entry for a widget that holds no
other widget. The next four are §11's, and only a container carries them. The
last is §12's, and any entry may carry it. There is no sixteenth row. §10 explains what is deliberately absent and why the absence
is the guarantee.

## 2. The envelope is data

Code and content are separate privileges in this protocol. The envelope is the
content side of that line, and it holds only inert JSON — never a reference to
behaviour, never a string that some layer downstream is expected to compile.

#### ENVELOPE-001

> A host **MUST NOT** evaluate, compile, or otherwise execute any value taken
> from a content envelope.

**Target:** host

Rationale (non-normative): a content envelope is authored by a user of the
platform and consumed by code running with the page's privileges. The moment any
value in it can reach an evaluator, authoring content becomes equivalent to
shipping code, and every access-control decision about who may author is
silently also a decision about who may execute. Keeping the envelope inert is
what makes those two questions separable.

## 3. Schema version

#### ENVELOPE-002

> A content envelope **MUST** carry a `schemaVersion` property whose value is an
> integer greater than zero.

**Target:** host

#### ENVELOPE-003

> `schemaVersion` **MUST** be a monotonically increasing integer, assigned
> independently of the version of any software package that reads or writes the
> envelope.

**Target:** host

Rationale (non-normative): the envelope's format and a package's release
cadence are unrelated facts, and tying them together makes both worse. A patch
release of a reader would imply a migration that does not exist; conversely, a
real format change could be hidden inside a version bump nobody reads as one.
Version _ranges_ make it worse still: a migration chain is resolved by asking
"which migrations lie between the version this document was written at and the
version I understand", and that question has no answer if the answer is a range.
An integer has a predecessor and a successor and nothing else.

#### ENVELOPE-004

> A host **MUST** validate a content envelope against the content-envelope
> schema published with the specification version it implements, before
> instantiating any widget the envelope names.

**Target:** host

#### ENVELOPE-005

> A host **MUST** reject an envelope that fails that validation, rather than
> repairing it, ignoring the offending property, or rendering the parts of it
> that validate.

**Target:** host

Rationale (non-normative): a hand-edited envelope is invalid content, not
content with a typo. The failure mode this pair exists to prevent is the quiet
one: a `schemaVersion` edited by hand from `2` to `3` selects the wrong
migration, and the widget then interprets state written under one format as
though it were written under another. The corruption is invisible at the point
it happens and surfaces later as learner data that is wrong rather than missing.
Validating at render time, and failing there, is what turns a silent
misinterpretation into a legible error.

## 4. Identity

Two identifiers, both assigned when the content is authored, both opaque to
everyone who reads them.

#### ENVELOPE-006

> A content envelope **MUST** carry a `contentInstanceId` property whose value is
> a non-empty string identifying this content instance.

**Target:** host

#### ENVELOPE-007

> Each entry of `widgets` **MUST** carry a `widgetId` property whose value is a
> non-empty string, unique among the `widgetId` values in the same envelope.

**Target:** host

Rationale (non-normative): `widgetId` is document-unique, not globally unique.
Requiring global uniqueness would mean either a central allocator or a UUID in
every hand-written fixture, and it would buy nothing the state-key tuple in §5
does not already provide.

#### ENVELOPE-008

> A `widgetId` **MUST NOT** encode, or be derived from, the position of its entry
> in the `widgets` array.

**Target:** host

Rationale (non-normative): the identifier has to survive reordering. If it is
`widget-0`, `widget-1`, `widget-2`, then moving the second widget above the first
either renames both — orphaning their learner state — or leaves an ordering
buried in the identifiers that no longer describes the document. Neither is
recoverable after the fact.

#### ENVELOPE-009

> A tool that duplicates a widget entry within an envelope **MUST** assign the
> copy a fresh `widgetId`.

**Target:** host

#### ENVELOPE-010

> A tool that duplicates a content envelope **MUST** assign the copy a fresh
> `contentInstanceId`.

**Target:** host

Rationale (non-normative): an authoring tool is capable of honouring
`ENVELOPE-010`, and must. Nothing else in the chain is. Content is also copied
by exporting a course and importing it twice, by restoring a backup into a second
site, and by a file copy — and none of those go through an authoring tool. This
requirement therefore reduces the frequency of duplicate `contentInstanceId`
values without eliminating them, which is exactly why §5 does not depend on it.

## 5. The learner-state key

#### ENVELOPE-011

> Learner state **MUST** be keyed by the tuple of the content instance
> identifier and the widget identifier.

**Target:** host

#### ENVELOPE-012

> A host **MUST NOT** key learner state by the widget identifier alone.

**Target:** host

Rationale (non-normative): copy a page, duplicate a course, or import a package
twice, and two live instances of the content carry the same authoring-time
`widgetId`. Under a widget-only key, a learner's answer to the flashcard on the
copied page is the same stored value as their answer to the flashcard on the
original — two different attempts writing over each other, in a store neither of
them knows the other is using. It reads as data loss to the learner and as an
intermittent bug to everyone else. The tuple costs nothing and closes it.

#### ENVELOPE-013

> Where a host has an enclosing attempt, session, or placement context of its
> own, it **MUST** take the content-instance component of the state key from that
> context rather than from the envelope's `contentInstanceId`.

**Target:** host

Rationale (non-normative): the envelope's `contentInstanceId` records which
content this is. The host's context records which _use_ of that content this is —
which learner, which attempt, which placement in which course. Those are
different facts, and only the second one is guaranteed distinct between two
copies, because the copy carries the original's authored identifier verbatim (see
`ENVELOPE-010` for why that is not fully preventable). The host is the only
participant that knows the enclosing context, so the host is the only participant
that can supply it. A host with no such context — a standalone page, say — falls
back to the envelope's value, and the tuple is then exactly as unique as the
content instance is.

## 6. Module references

A widget entry says where its code lives and what that code must hash to. Both
are required, and the second is the one that carries the guarantee.

#### ENVELOPE-014

> `widgets[].module.url` **MUST** be an absolute URL with the `https` scheme.

**Target:** host

Rationale (non-normative): relative and protocol-relative URLs resolve against
the document that happens to be loading the content, which means the same
envelope names different code in different deployments. That makes the envelope
unportable and makes the hash below meaningless, because the thing being hashed
is no longer determined by the content.

#### ENVELOPE-015

> The bytes served at a `widgets[].module.url` **MUST NOT** change for the
> lifetime of that URL.

**Target:** widget

Rationale (non-normative): this is what "pinned" means, stated as an obligation
on the publisher rather than as an adjective. A mutable URL — one ending in
`latest`, or a tag that moves — makes content authored today render different
code tomorrow, which is the specific outcome this protocol exists to prevent.

#### ENVELOPE-016

> `widgets[].module.integrity` is **REQUIRED** on every entry of `widgets`, and
> carries a hash-algorithm-prefixed digest of the bytes at that entry's
> `module.url`.

**Target:** host

Rationale (non-normative): optional integrity is no integrity. If the hash may be
omitted, then the common case — the one written by a tool that had no hash to
hand, or by an author copying an example — omits it, and the guarantee applies to
whichever content least needed it. Making the property required means an envelope
without a hash is not weakly verified content; it is not content.

#### ENVELOPE-017

> A host **MUST NOT** treat the origin of a `module.url` as evidence of the
> identity of the code served from it.

**Target:** host

Rationale (non-normative): the manifest pins hashes, not origins. That sentence
is the whole distribution model in one line, and this requirement is its negative
form. A self-hosted mirror serves byte-identical artefacts and is verified by the
same digest as the CDN; nothing in the loading path is allowed to know or care
which origin answered. The moment an origin is trusted rather than checked, the
mirror stops being a first-class deployment and becomes a downgrade, and an
attacker who controls any trusted origin controls the code.

The mechanics of _performing_ that verification — when it happens, what fails
closed, and what is defence in depth — are specified in
[`03-module-topology.md`](./03-module-topology.md) under the `INTEGRITY` prefix.
This section specifies only what the envelope carries.

## 7. Widget configuration

#### ENVELOPE-018

> `widgets[].config` **MUST** be a JSON value composed only of objects, arrays,
> strings, numbers, booleans, and null.

**Target:** host

#### ENVELOPE-019

> A widget **MUST NOT** interpret a value taken from its `config` as executable
> code, as a template to be compiled, or as markup to be inserted without
> parsing.

**Target:** widget

Rationale (non-normative): `ENVELOPE-001` binds the host; this pair binds the
widget, and the widget is where the pressure will actually come from. A widget
author who wants a configurable label with a bit of emphasis in it has a very
short path to accepting an HTML string, and the config block is where that string
would live. Rich text in configuration is expressed as Markdown and rendered
through the closed AST — see [`08-rich-text.md`](./08-rich-text.md) — precisely so
that this requirement never has to be negotiated against a real feature request.

#### ENVELOPE-029

> Each entry of `widgets` **MUST** carry a `configVersion` property whose value
> is an integer greater than zero, identifying the revision of that widget's own
> config schema that the entry's `config` was authored against.

**Target:** host

Rationale (non-normative): this is the number a migration chain is resolved
against, and every choice in it exists to keep that resolution possible.

It is per-widget rather than per-document because one envelope can hold two
widgets from two vendors sitting at two different config-schema revisions. A
single top-level integer cannot describe that. It can only describe one of them,
and be wrong about the other.

It sits on the entry rather than inside `config` because a host has to read it
without parsing widget-owned data. The chain is selected before the widget's
module loads — that is the whole point of recording the version — and a host
obliged to interpret `config` to find it would be interpreting a structure only
the widget understands, at precisely the moment it does not yet understand it. A
reserved key inside `config` would be worse. `ENVELOPE-018` and `ENVELOPE-019`
make `config` the widget's own inert JSON, and a magic name inside another
party's namespace is a name every vanilla implementer can collide with by
accident, in a field they had every reason to believe was theirs.

It is an integer rather than a range, for the reason `ENVELOPE-003` already
gives about `schemaVersion`: a chain is resolved by asking which migrations lie
between the version a document was written at and the version the reader
understands, and that question has no answer if the answer is a range.

It is required from the first version it appears in, and there is no
envelope-format migration accompanying it, because no content predates it. While
this specification is a draft the envelope schema is edited rather than versioned
through — `schemaVersion` does not move for this change, and no second chain
exists. Nobody should go looking for legacy content that omits `configVersion`.
There is none.

**`configVersion` and `schemaVersion` are different facts, and the resemblance
between the names is the trap.** `schemaVersion` (`ENVELOPE-002`,
`ENVELOPE-003`) is the revision of the envelope format — the shape of the
document a reader is holding. `configVersion` is the revision of one widget's
config schema — the shape of the data inside a single entry of it. They are set
by different parties, they move for different reasons, and no useful statement
relates one to the other. This note exists so that a later editor does not
compress the two into one tidy sentence about versioning.

## 8. Required capabilities

Some content cannot render correctly in every deployment. Mathematical notation
is the first such case, and it will not be the last. The envelope records what
the content was published against so the mismatch is legible rather than silent.

#### ENVELOPE-020

> Where present, `requiredCapabilities` **MUST** be an array of strings, each
> naming a capability the content was published against.

**Target:** host

#### ENVELOPE-021

> A host that cannot satisfy every name in `requiredCapabilities` **MUST**
> surface a notice, legible to the reader, identifying the content as requiring a
> capability this deployment does not provide.

**Target:** host

#### ENVELOPE-022

> A host that cannot satisfy a name in `requiredCapabilities` **MUST NOT** render
> the affected content as though the capability were present.

**Target:** host

Rationale (non-normative): the failure this prevents is a page that looks
finished and is wrong. Without the declaration, a deployment with no mathematics
support renders `$x^2$` as those five literal characters — no error, no warning,
just a formula that has quietly become punctuation. A reader cannot tell that
from an author's mistake. The author knows the content needs the capability; the
deployment knows whether it has it; the envelope is the only place those two
facts can meet.

#### ENVELOPE-023

> A validator **MUST NOT** reject a content envelope solely because
> `requiredCapabilities` contains a name the validator does not recognise.

**Target:** host

#### ENVELOPE-024

> A host **MUST** treat a name in `requiredCapabilities` that it does not
> recognise as a capability it cannot satisfy.

**Target:** host

Rationale (non-normative): these two are one decision seen from both sides.
`requiredCapabilities` is an **open** set — the schema constrains it to strings
and stops there, with no enumeration of permitted names. An unrecognised name is
therefore structurally valid content, rejected by the host at render time under
`ENVELOPE-021` and `ENVELOPE-024`, and never by the schema.

The alternative — an enum of known capability names — would make every future
capability an envelope schema change, and an envelope schema change is the most
expensive thing that can happen in this system: it invalidates published content.
It would also invert the failure: today's validator would reject tomorrow's
content as malformed, rather than tomorrow's content telling today's host, in
terms it understands, that it needs something this deployment has not got.

**This note exists so that a future contributor tightening the schema does not
add that enumeration.** It is the obvious hardening, it looks strictly safer, and
it is the one change that breaks content forward-compatibility outright. An
unknown capability name is already refused — by the host, at the point where
refusal is a legible message rather than a validation error.

## 9. Metadata

#### ENVELOPE-025

> Where present, a `metadata` object **MUST** use only the reserved property
> names `title`, `license`, `author`, `source`, and `assets`.

**Target:** host

#### ENVELOPE-026

> Any reserved `metadata` property **MAY** be absent.

**Target:** host

Rationale (non-normative): the whole block is reserved now, while it costs
nothing, even though early content populates little more than `title`.
Attribution is not optional in the domains this protocol is aimed at — an image
in a course carries a licence and a source, and a platform that cannot record
them cannot be used for open educational resources at all. Reserving the names
today makes adding attribution later a matter of filling fields in. Not reserving
them makes it a schema change, and by then there is published content.

`assets` is the per-asset attribution slot: attribution attaches to the
individual image or clip, not to the document as a whole, because the document
usually has several with different provenance.

#### ENVELOPE-030

> Each entry of `metadata.assets` **MUST** carry a `source` property whose value
> is an absolute URL with the `https` scheme, identifying the asset that entry
> attributes.

**Target:** host

Rationale (non-normative): this is the one property that turns §9's attribution
concern from a reserved slot into something a validator can check. A field
holding an asset reference carries an absolute `https` URL, and the check worth
having is that some entry in `metadata.assets` attributes that URL. Both halves
of that check are inert without a property naming the asset an entry describes:
an attribution record and an asset reference then share no join key, and there is
nothing to match on. `source` is the key.

The scheme is pinned here for the same reason it is pinned on the reference being
matched. An entry permitted to name a `javascript:` or `data:` asset could
satisfy the cross-check by matching a reference that had no business being in the
content, and the check would report agreement between two values that are both
wrong.

This is the minimum the cross-check needs, and deliberately not a complete
attribution model. `title`, `license`, and `author` remain optional, and further
fields can be added later without invalidating a check written against `source`
today. The reserved names in this section were always intended to be filled in
gradually; this fills in the one that carries a mechanical obligation rather than
an editorial one.

## 10. What the envelope does not carry

#### ENVELOPE-027

> A content envelope **MUST NOT** carry a property, at any level, whose value
> encodes the DOM position, display index, or ordering of the widget whose entry
> carries it.

**Target:** host

#### ENVELOPE-028

> A validator **MUST** reject a content envelope that carries a property this
> specification does not define, rather than ignoring it.

**Target:** host

Rationale (non-normative): these two requirements are one mechanism. The
guarantee — that no widget's entry tells that widget where it sits, so no
widget's behaviour can be made to depend on its own position — is not observable
by reading the field list, because a field list can only show what is present. It
becomes observable when adding the field fails: `additionalProperties` is `false`
at the top level and inside every widget entry, so an envelope carrying `index`,
`order`, or `position` is rejected by the published schema rather than accepted
and ignored. The conformance assertion for `ENVELOPE-027` is therefore a
_rejection_ test, not an inspection of the schema's properties.

`ENVELOPE-028` is unchanged by §11 and is not weakened by it. The set of
properties this specification defines is now larger by the four §11 names, and a
property outside that larger set is still a rejection. That is the only way the
container's structure could be added at all: naming keys widens a closed set,
where opening the object would have removed the mechanism above for every key
that came after — including the ones nobody has proposed yet, which are the ones
this rule is really for.

**This note exists so that a future contributor does not helpfully add a
positional field.** It would be a small, reasonable-looking change — a container
needs to lay its children out, and an index is the obvious way to say where they
go. It is also the change that makes content position-dependent forever after,
because from that point on a widget may read its own position and behave
differently, and no later edit can prove that none of them do. Layout is the
container's business, expressed as named slots — §11 of this document says where
those slots are written, and [`09-container.md`](./09-container.md) says what a
container does with them. It is not a property of the widget being laid out.

**§11 is why `ENVELOPE-027` names _the widget whose entry carries it_ rather than
_a widget_.** A container's slot list is an ordering, and it is written on the
container's own entry — the one entry from which no child can read it. The host
assigns a child to a named slot and tells the child nothing about where that slot
sits, and `CONTAINER-024` forbids the container telling it either. So the
prohibition this note guards is unchanged in substance: no entry may tell the
widget it describes where that widget sits. What changed is that the sentence now
says that in words a container's own entry does not accidentally violate. A
contributor adding `index`, `order`, or `position` to a child's entry — in this
document, in a container's `config`, or anywhere else — is still adding the field
this note exists to refuse.

## 11. A container's structure on a widget entry

A container is a widget whose content names other widgets and the places they
occupy. Four properties carry that structure — `slots`, `aggregationPolicy`,
`unattemptedChildPolicy`, and `gates` — and all four sit on the container's own
entry of `widgets`. A widget that holds no other widget carries none of them, and
a container is a widget in every other respect: it has a `widgetId`, a pinned
module verified by its own `module.integrity`, its own `config`, and its own
`configVersion`, and nothing in this section changes any of them.

What a container then _does_ with this structure — instantiating children,
deriving an aggregate score, evaluating a gate — is specified in
[`09-container.md`](./09-container.md). This section specifies only what the
envelope carries.

### 11.1 Why the structure sits on the entry rather than inside `config`

A host reads a container's slot list before the container's module loads, because
the host is what instantiates the children: `CONTAINER-004` obliges it to resolve
each child's module, load it, and assign the child to the slot recorded for it. A
host obliged to interpret `config` to find that list would be interpreting a
structure only the widget understands, at precisely the moment it does not yet
understand it — and it would be doing so in order to decide which code to load,
which is the one decision §6 exists to keep verifiable against a hash.

A protocol-reserved key inside `config` would be worse rather than better.
`ENVELOPE-018` and `ENVELOPE-019` make `config` the widget's own inert JSON, and
a magic name inside another party's namespace is a name every vanilla implementer
can collide with by accident, in a field they had every reason to believe was
theirs. `ENVELOPE-029` makes this argument for `configVersion`; it is made again
here in its own terms rather than by cross-reference, because someone arriving at
this section to author a container should not have to read a versioning section
to learn why these keys are where they are.

The rule generalises, and it is worth stating once so that the next host-read
fact does not have to be argued from scratch: **a fact the host must read before
a widget's module loads belongs on the entry; a fact only the widget reads
belongs in `config`.** Every property in this section is on the first side of
that line, and none of them is a property of any child.

### 11.2 The slot list

#### ENVELOPE-031

> Where an entry of `widgets` carries a `slots` property, that property **MUST**
> be an array whose members are given in the order the container presents them,
> each member carrying a `slotId` whose value is a non-empty string unique among
> the `slotId` values of that entry and a `childWidgetId` whose value is equal to
> the `widgetId` of exactly one other entry of the same envelope's `widgets`
> array, compared code unit by code unit with no Unicode normalisation, no case
> folding and no trimming; an entry that carries no `slots` property carries no
> container structure, and an entry whose `slots` array is present and empty is a
> container that has no children, which is a different fact.

**Target:** host

Rationale (non-normative): four decisions are packed into one record, and each
one is here because leaving it out would let two conformant hosts disagree about
the same document.

**The slot identifier is authored, and the position is not.** `CONTAINER-007`
already requires a slot to be identified by a stable identifier rather than by a
child's position in the rendered output, and `slotId` is that identifier. The
array is ordered because a container presents its children in some order and the
author is the only party who knows which; the order is a fact about the
container's own presentation, carried on the container's own entry, and it never
reaches a child. Dragging the third slot above the first reorders a presentation.
It renames nothing, so it moves no learner's state — the property `ENVELOPE-008`
protects for `widgetId`, applied one level up.

**A slot names its child by identifier, and the comparison is exact.** Two hosts
that normalise differently would disagree about whether a slot is dangling: a
`childWidgetId` written `café` in composed form and a `widgetId` written in
decomposed form are the same four characters to a reader and different strings to
a comparison, and a host that normalises would resolve the slot while a host that
does not would report the content broken. Neither could be told it was wrong,
because the specification would not have said. Exact code-unit equality is chosen
over normalisation for the reason `ENVELOPE-017` refuses to trust an origin: it
is the rule that has one answer. An authoring tool that emits identifiers in one
normalisation form gets the behaviour it expects; an authoring tool that emits
two forms of one name has produced two names, and this rule is what makes that
visible rather than intermittent.

**An absent `slots` is not an empty `slots`.** A widget entry with no `slots`
property is an ordinary widget — the flashcard, the rating, the short-answer box
— and by far the most common entry in any envelope. A `slots` array that is
present and empty is an author's statement that this widget composes other
widgets and currently composes none, which is a legitimate intermediate state in
an authoring tool and a container with nothing to show at render time. Collapsing
the two would make "the author has not finished" indistinguishable from "this is
not a container", and a host's behaviour differs between them: the first renders
a container's own chrome around no children, the second renders a widget.

**Uniqueness is within the entry, not within the envelope.** A `slotId` is
meaningful only relative to the container that declares it, so two containers in
one envelope may each have a slot called `first`. That is the choice
`ENVELOPE-007` makes for `widgetId` at the document level, taken one level down,
and for the same reason: wider uniqueness would buy nothing and cost every author
a naming scheme.

### 11.3 The slot's label

#### ENVELOPE-032

> Each member of a `slots` array **MUST** carry a `label` property whose value is
> a non-empty string of plain text naming, for a reader, the child that slot
> holds.

**Target:** host

Rationale (non-normative): this is the one property in this section that no
requirement in [`09-container.md`](./09-container.md) demands, and it is here
because there is nowhere else it can live.

A container presents its children one at a time or side by side, and in either
arrangement each child needs a name a reader can navigate by. That name is
per-placement, not per-module: the same module in three slots of one container is
three different steps of one activity, and calling all three by the module's name
tells a reader nothing. Nothing else in this protocol carries a per-placement
name. An install record names an installed module and is therefore per-module by
construction, so it can supply "Multiple choice" three times and never "Choose a
species", "Choose a habitat", "Choose a season". Without this property a
container has only ordinal chrome to offer — step two of five — and a reader
navigating by ear is told where they are and never what is there.

It is required on every slot rather than optional, for the reason `ENVELOPE-016`
gives about `module.integrity`: an optional label is omitted by exactly the tools
and the authors whose content most needs one, and the ordinal fallback then
becomes the normal case rather than the degraded one.

It is plain text, not Markdown and not markup. A label is announced and rendered
as a name; it is not a place for emphasis, links, or images, and admitting rich
text here would put an author's string on a rendering path for the sake of a
heading. Rich text in authored content is Markdown rendered through the closed
AST of [`08-rich-text.md`](./08-rich-text.md), and a slot label is not the case
that justifies reaching for it.

### 11.4 The two policy keys

#### ENVELOPE-033

> An entry of `widgets` that carries a `slots` property **MUST** also carry an
> `aggregationPolicy` property whose value is exactly one of `mean`, `weighted`,
> `all-or-nothing`, or `best-of`.

**Target:** host

#### ENVELOPE-034

> An entry of `widgets` that carries a `slots` property **MUST** also carry an
> `unattemptedChildPolicy` property, distinct from `aggregationPolicy`, whose
> value is exactly one of `exclude-from-denominator` or `count-as-zero`.

**Target:** host

Rationale (non-normative): `CONTAINER-008` fixes the aggregation policy as one
named value from a closed set, and `CONTAINER-011` fixes the treatment of an
unattempted child as its own key, separate from the aggregation policy. These two
records say where in the envelope those keys are written and what values the
envelope may carry for them. The arithmetic they select is host-side and belongs
to [`09-container.md`](./09-container.md).

Both are required on any entry that carries `slots`, rather than optional with a
default. A default would be a pedagogical judgement made on the author's behalf
and hidden from them — `CONTAINER-011`'s rationale is explicit that a formative
practice set and a summative examination want opposite answers to the second
question, and that neither is normal. An author choosing between two named values
is making a decision they can see themselves making; an author who omitted a key
made the same decision without knowing it. A container whose children never score
declares a policy that never fires, which costs one authored word and keeps the
rule free of exceptions.

The values are named strings rather than a boolean or a number, for the reason
`CONTAINER-012` gives: every available name for the boolean — `strict`,
`lenient`, `countUnattempted` — smuggles in a judgement about which value is the
normal one. Named values also leave both sets extensible in the only safe
direction. A policy the closed set cannot express is a request for a
specification minor that adds a named value, exactly as `CONTAINER-008`'s
rationale says, and not a reason to admit an expression. An expression here would
make the envelope a code carrier by the back door, and every guarantee in §2
rests on it not being one.

### 11.5 Gating conditions

#### ENVELOPE-035

> Where an entry of `widgets` carries a `gates` property, that property **MUST**
> be an array each of whose members carries a `slotId` naming a slot of that
> entry whose child's availability the member governs, an `observedSlotId` naming
> a slot of that same entry, an `aspect` whose value is the name of an aspect the
> host publishes as observable under `CONTAINER-019`, and an `equals` property
> whose value is a string, a number, a boolean, or null.

**Target:** host

Rationale (non-normative): `CONTAINER-020` requires a gating condition to be
declared in the container's content envelope as a condition over observed sibling
state, and its rationale says what a condition is: "a comparison over named
observable aspects, not a predicate function". This record is that sentence given
a shape.

The grammar is deliberately the smallest one that covers the case
[`09-container.md`](./09-container.md) §6 describes — the second question unlocks
when the first is answered. One sibling, one aspect, one value, compared for
equality. There are no operators, no negation, no nesting, and no combinators,
which means a validator can check the whole grammar exhaustively and a single
conformance assertion can cover it. Anything larger — a threshold, an "any of
these", a comparison over scores — is a specification minor with a named use case
behind it, on the terms `CONTAINER-008` sets for the policy set. That is the door
`CONTAINER-020`'s rationale holds shut, and the cost of holding it shut is that
some conditions cannot be expressed, which is a cost paid in features rather than
in guarantees.

Both ends of a condition are named by `slotId` rather than by `widgetId`. The
slot is the container's own vocabulary, and a `widgetId` at this position would
let a gate reach across the envelope to a widget in a different container, which
is a condition over something that is not a sibling. Naming slots makes the
sibling relation structural rather than a rule a host has to remember to enforce.

`aspect` names a member of a set the host publishes rather than a property of the
observed child. `CONTAINER-019` forbids a host making an aspect observable unless
it has explicitly published it as such, and its rationale explains why: an
unrestricted read channel into a sibling's learner state is a worse privilege
leak than the direct element access `CONTAINER-017` forbids, worse because it is
sanctioned and therefore nobody looks at it. What that set contains, and how a
host derives its members, is container surface rather than envelope surface and
is specified in [`09-container.md`](./09-container.md).

What a host _does_ with a condition — when it is evaluated, and how the affected
child is told it is gated — is `CONTAINER-020` and `CONTAINER-021`. This record
specifies only what the envelope carries, on the division §6 already draws
between what the envelope records about a module and what
[`03-module-topology.md`](./03-module-topology.md) says about verifying it.

### 11.6 A contradiction, and which side of it was judged right (non-normative)

This section resolves a conflict between two published artefacts rather than
filling in a blank, and the resolution is recorded here rather than only in a
change log because [`09-container.md`](./09-container.md) §12 asks the first
implementer of an unimplemented section never to answer an open question without
saying so.

**The conflict.** Five normative requirements in `09-container.md` place a
container's structure in the content envelope, and every one of them binds the
host: `CONTAINER-004`, which has the host assign each child to "the named slot
recorded for that child in the container's content"; `CONTAINER-007`, which has a
slot "identified by a stable identifier recorded in the content envelope";
`CONTAINER-008`, which has the aggregation policy "declared in its content
envelope"; `CONTAINER-011`, which has the unattempted-child treatment "declared
in a container's content envelope as its own configuration key, separate from the
aggregation policy key"; and `CONTAINER-020`, which has a gating condition
"declared in the container's content envelope". Against those five, the closing
sentences of §10's layout note read, to a first-time reader, as sending layout
into the container's `config` — and the content-envelope schema published with
this specification closed a widget entry over exactly four properties, so content
satisfying `CONTAINER-008` was rejected by that schema as malformed. Both
readings could not be right.

**The judgement.** The five requirements are normative and the counter-passage is
not: §10's note is rationale attached to `ENVELOPE-027` and `ENVELOPE-028`, and
its subject throughout is the child — "a widget may read its own position", "the
widget being laid out". Its closing sentence names the contrast it is actually
drawing, which is between the container and the child being placed, and not
between one part of the container's entry and another. `ENVELOPE-029` then states
the general rule for host-read facts outright and independently of containers,
and §11.1 above restates it. So the structure sits on the container's entry, the
schema is the artefact that was wrong, and §10's note has been amended to say
what it always meant.

**What was not decided here.** Whether a per-slot weight is authored in content,
which `CONTAINER-008`'s `weighted` policy will eventually need, is left open. It
is a real question with no forced answer yet, and reserving a key for it now
would answer it by accident. Adding an optional property to a widget entry later
is a specification minor of exactly the kind this section is; it is not a break.

### 11.7 One parent, no cycle, and how a contradiction is reported

#### ENVELOPE-040

> A widget entry **MUST NOT** be named as the `childWidgetId` of more than one slot
> in the same envelope, whether those slots belong to one container or to several.

**Target:** host

Rationale (non-normative): `ENVELOPE-031` makes each slot name exactly one entry,
which bounds a slot's children and says nothing about a child's parents. A widget
claimed twice would have to appear in two places, and the two claims contradict
each other with neither more authoritative than the other. A host that rendered
under one of them would have decided something the author did not, so the second
claim is refused rather than resolved.

`ENVELOPE-041`, which refused a slot naming an entry that carries `slots`, was
withdrawn in `0.8.0-draft`, when [`09-container.md`](./09-container.md) answered
how a parent scores and gates a child container (`CONTAINER-032`,
`CONTAINER-033`). A container may now hold a container. Its identifier is recorded
in [`../deprecated.json`](../deprecated.json) and is never issued again.

Lifting the bound made one contradiction reachable that one level could not hold:
a cycle. Container A claiming B and B claiming A breaks none of the rules above —
each is claimed once and neither claims itself — and neither is on the page,
because each is a child of the other and nothing roots them. A cycle can never
hang beneath an unclaimed entry: an entry reaching into it would give one of its
members a second parent, which is `ENVELOPE-040`'s `double-claim`. So every cycle
is rootless, and it is reported rather than silently dropped.

#### ENVELOPE-047

> The claims of an envelope's slots **MUST NOT** form a cycle: following a
> container to the container whose slot names it, and that one to the container
> whose slot names it in turn, **MUST NOT** return to the container it started
> from.

**Target:** host

Rationale (non-normative): the entries on a cycle are on no page. The top level is
whatever no container claims, and every member of a cycle is claimed, so a host
that read the document as written would render none of them and say nothing about
it: a learner shown a shorter activity than the one the author published. That
silent shortening is what every structural refusal in this section exists to make
impossible, and a cycle is the one way to reach it that `ENVELOPE-031` and
`ENVELOPE-040` cannot see on their own, because each slot of a cycle is fine taken
alone. A container claiming itself is the smallest cycle and stays
`ENVELOPE-031`'s, under its own code.

#### ENVELOPE-042

> A validator that reports a contradiction among the `widgets` entries of an
> envelope **MUST** report each one with exactly one of these codes, at this RFC
> 6901 location: `duplicate-widget-id`, for a `widgetId` that an earlier entry
> already carries (`ENVELOPE-007`), at that later entry's
> `/widgets/<i>/widgetId`; `duplicate-slot-id`, for a `slotId` an earlier slot of
> the same entry already carries (`ENVELOPE-031`), at that later slot's
> `/widgets/<i>/slots/<j>/slotId`; `dangling-slot`, for a `childWidgetId` that no
> entry carries (`ENVELOPE-031`); `self-claim`, for a `childWidgetId` equal to its
> own entry's `widgetId` (`ENVELOPE-031`); `double-claim`, for a `childWidgetId`
> an earlier slot already claimed (`ENVELOPE-040`), reported on the later claim
> only; and `claim-cycle`, for a claim that lies on a cycle (`ENVELOPE-047`),
> reported on every slot whose claim lies on the cycle. The last four are
> reported at `/widgets/<i>/slots/<j>/childWidgetId`. A slot **MUST** be reported
> with at most one code: the first that applies, in the order `duplicate-slot-id`,
> `dangling-slot`, `self-claim`, `double-claim`, `claim-cycle`. Cycles are found
> among the claims that remain once the other four codes have been reported.
> "Earlier" means at a lower index of `widgets`, or of the same entry's `slots`.
> A slot reported with a code claims nothing, so it never makes a later slot a
> `double-claim`. Where several entries carry one `widgetId`, a `childWidgetId`
> resolves to the earliest of them.

**Target:** host

Rationale (non-normative): two hosts that both refuse a document should be able
to say the same thing about it. Otherwise an author fixing content moved between
them reads two different accounts of one fault, and the shared validation cases
published with this specification (`cases/envelope/`) could only pin a verdict,
not where it points. The codes name the relation that broke, and each points at
the member that carries it: a duplicate at its second occurrence, because the
first was fine until the second arrived; a slot fault at the `childWidgetId`,
because that is the value an author changes to fix it.

One code per slot keeps the count of faults a function of the document rather
than of how many rules a slot happens to break at once. The order argues from
what each fault leaves meaningful. A repeated `slotId` comes first because every
other message identifies a slot by its id, and a repeated id identifies nothing.
A slot naming nothing can say nothing else about itself. Naming itself is the
smallest cycle there is and the most specific statement of one. A second claim is
refused on its own, and it claims nothing, so it can neither close a cycle nor be
part of one. A cycle is reported last because it is a property of several claims
together rather than of one slot, and only the claims that survived the other four
codes are real claims.

The location rule uses the entry's and slot's positions, not their identifiers,
because a fault about a duplicate identifier cannot be located by that
identifier.

#### ENVELOPE-043

> A validator that refuses a `gates` member of an entry carrying `slots`
> (`ENVELOPE-035`) because a condition names a slot that entry does not declare,
> observes its own slot, or governs a slot another condition already governs,
> **MUST** report it at `/widgets/<i>/gates` with exactly one of these codes:
> `gate-slot-not-declared`, for a `slotId` no slot of the entry carries;
> `gate-observed-slot-not-declared`, for an `observedSlotId` no slot of the entry
> carries; `gate-slot-observes-itself`, for a condition whose `slotId` equals its
> `observedSlotId`; and `gate-slot-conditioned-twice`, for a condition whose
> `slotId` an earlier condition already governs. It **MUST** report at most one
> gate fault per entry: the first, taking the conditions in `gates` order and,
> within one condition, `gate-slot-not-declared`, then
> `gate-observed-slot-not-declared`, then `gate-slot-observes-itself`; a condition
> that passes those three is then checked for `gate-slot-conditioned-twice`. Gate
> faults are reported after every fault of `ENVELOPE-042`, in entry order.

**Target:** host

Rationale (non-normative): a gate decides whether a learner can reach a step, so
a host that read a broken one differently from another host would lock or open
different steps on the same content. The shape of a condition (four keys, an
observable aspect, a boolean) is already the content-envelope schema's to refuse;
what the schema cannot see is whether the slots a condition names belong to its
own container, and that is what these four codes cover. One fault per entry,
because a gate set with a broken condition decides nothing for any of the
container's children, and the first fault is enough to say why.

### 11.8 A slot's time

Some containers present their children on a timeline rather than as steps: a
video that pauses at authored moments and shows the child placed there. The
moment is a fact about one placement, as a slot's label is, and it sits beside
the label for the same reason (§11.3). A host already delivers the slot list to
the container, so the time reaches the container with no new channel.

#### ENVELOPE-044

> Where a member of a `slots` array carries an `at` property, its value **MUST**
> be a finite, non-negative number: the number of seconds into the container's
> timed presentation at which that slot's child is presented. A host **MUST** deliver
> `at` to the container with the slot it belongs to, unchanged, and **MUST NOT**
> supply one the entry does not carry. A container whose module does not declare
> a timeline (`MODULE-040`) ignores it.

**Target:** host

Rationale (non-normative): the alternative was a map from slot identifier to
time inside the container's own `config`. That describes one slot in two
places, and the two drift: a slot removed in one leaves a time behind in the
other, and a slot added in one has no time in the other. §11.1 places a fact the
widget alone reads in `config`, but the label is also read only by the container,
and it sits on the slot because a per-placement fact has nowhere else to live
without that drift. The time is the same kind of fact. Seconds as a number, not
a formatted string, because a host compares and orders them, and a format is a
second grammar to agree on.

#### ENVELOPE-045

> On one entry, either no member of `slots` carries `at` or every member does.
> Where every member does, each `at` **MUST** be greater than or equal to the `at`
> of the member before it. A validator that refuses an entry for breaking this
> **MUST** report `slot-time-incomplete` at the pointer of the first member that
> lacks `at`, or `slot-time-out-of-order` at the `at` of the first member whose
> time is less than its predecessor's, taking members in array order and
> reporting at most one of the two per entry. These faults are reported among
> the entry's other faults of `ENVELOPE-042`, in entry order.

**Target:** host

Rationale (non-normative): array order is the container's presentation order
(`ENVELOPE-031`), and on a timeline the time is too. Letting the two disagree
would leave a host and a container each free to pick one, and they could pick
differently. Requiring agreement makes the question impossible to ask. Equal
times are allowed: two children placed at one moment are presented in array
order, one after the other, at a single pause.

#### ENVELOPE-046

> On an entry whose slots carry `at`, each member of `gates` **MUST** name an
> `observedSlotId` that comes before its `slotId` in `slots` order. A validator
> that refuses a condition for breaking this **MUST** report
> `gate-observes-later-slot` at `/widgets/<i>/gates`, under the one-fault rule of
> `ENVELOPE-043`, checked after `gate-slot-observes-itself` and before
> `gate-slot-conditioned-twice`.

**Target:** host

Rationale (non-normative): a timed container cannot let a learner past a locked
slot's moment, because passing it is passing that child. A gate that waits on a
later slot therefore waits on something the learner can never reach, and the
content locks for good. A stepper lets a learner step over a locked step to a
later one, so the same gate is legitimate there, and this rule applies only
where the slots carry times.

## 12. Theming tokens on a widget entry

A widget declares the CSS custom properties it reads, with their syntax, in its
element manifest ([`03-module-topology.md`](./03-module-topology.md) §9). An
author may set values for them on one widget entry, so that one use of a widget
can look different from another. A value is data like the rest of the entry: one
value of a declared syntax, never style text.

#### ENVELOPE-036

> A widget entry **MAY** carry a `tokens` property. Where it does, its value
> **MUST** be an object each of whose property names begins with `--` and each of
> whose values is a string of at most 128 characters.

**Target:** host

#### ENVELOPE-037

> A host **MUST** apply a value from an entry's `tokens` only when the widget's
> element manifest declares that token and the value is one value of the token's
> declared syntax, written as below. A host **MUST** ignore any other member, and
> **MUST NOT** let an ignored member stop the widget rendering.
>
> - `<color>`: a hexadecimal colour of 3, 4, 6 or 8 digits; one of `rgb`, `rgba`,
>   `hsl`, `hsla`, `hwb`, `lab`, `lch`, `oklab` or `oklch` whose arguments are only
>   numbers, percentages, angles, `none`, `/` and commas; a CSS named colour,
>   `transparent` or `currentcolor`; or a CSS system colour.
> - `<length>`: `0`, or a number with a CSS length unit or `%`.
> - `<time>`: a number with `ms` or `s`.
> - `<number>`: a number.
> - `<family-name>#`: family names, each a sequence of identifiers or a quoted
>   string containing no quote, backslash, parenthesis, brace or semicolon,
>   separated by commas.
>
> A value longer than 128 characters, or with leading or trailing white space, is
> not one value of any syntax.

**Target:** host

Rationale (non-normative): the rule is a grammar rather than a list of forbidden
forms. A forbidden list has to anticipate every function that can load something
or reach another value (`url()`, `image-set()`, `var()`, `attr()`) and every
character that ends a declaration; a grammar admits only what it names, so a
form nobody thought of is refused by default. It is also what lets a host check a
value the same way at publish time on a server and at render time in a browser.
Ignoring rather than refusing follows from what a theme value is: a widget with
its own defaults is a working widget, and an envelope with one bad colour should
not cost a learner the activity.

#### ENVELOPE-038

> A host **MAY** keep its own token values for an installed widget. Where it
> does, it **MUST** apply them under the entry's `tokens`, so that an entry's value
> wins over the host's for the same token. A host **MAY** decline an installed
> widget's entry values altogether, and then applies only its own.

**Target:** host

Rationale (non-normative): two parties theme a widget. A platform themes every
use of a widget it installed; an author themes one use of it, for its context.
The author's choice is the more specific, so it wins, unless the platform has
decided its branding is not the author's to change.

#### ENVELOPE-039

> A container entry's values, for the tokens the container's element manifest
> declares, **MUST** reach the widgets in its slots, and a child entry's own value for
> a token **MUST** win over its container's. Where a host has declined entry values
> for a child's widget (`ENVELOPE-038`), its container's entry values **MUST NOT**
> reach that child either.

**Target:** host

Rationale (non-normative): a custom property set on a container's element is
inherited by the children it slots, so this is what CSS does on its own; the
requirement makes it something an author can rely on when theming a group. A group
is themed through the tokens the container declares, which are the ones its own
styles read: a child token the container does not declare, such as the colour a
child draws on its accent, cannot be set for the group and keeps the child's own
value. The last sentence keeps a host's decision about a widget's branding from
being undone by placing the widget in a container.
