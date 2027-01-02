# 11 — The form schema

**Specification:** Grout Interactive Content Protocol
**Version:** `0.10.0-draft` — **Draft**
**Requirement ID section prefix:** `FORM`

A widget that can be edited has to describe its own configuration to an
authoring tool: which fields exist, what each one accepts, what to call it, and
in what order to show it. This document specifies that description — the file it
lives in, the schema language it is written in, the presentation vocabulary it
carries, the constraints it may express, and how its human-readable strings are
translated. A widget author who reads this document and nothing else can write a
conformant form schema, and an implementer in another language can consume one
with a JSON Schema library they already have. Both properties are deliberate,
and every choice below was made to keep them.

This document does not specify the authoring services a custom field calls,
which are `12-authoring-channel.md`, and it does not specify migration records
or the runner that applies them, which are `13-migrations.md`. It does not
reopen the runtime host service surface: that surface is closed at six by
LIFECYCLE-016 in [`01-element-contract.md`](./01-element-contract.md) §3, and
nothing in this document, in `12-authoring-channel.md`, or in `13-migrations.md`
adds to it. The requirement-block conventions are defined in
[`00-conformance.md`](./00-conformance.md).

The `FORM` prefix belongs to this document alone, and a `FORM` identifier is
permanent from the moment it is published. CONFORM-003 forbids reusing,
renumbering, or silently removing one, and §4.1 of `00-conformance.md` requires
new identifiers to be appended rather than inserted — so the numbers below are
not in outline order and are not expected to be.

## 1. The artifact

The form schema is a file. That is the first decision in this document and the
one the rest of it rests on, so it is stated as a requirement rather than
assumed.

#### FORM-001

> A widget distribution that offers an editor **MUST** publish a
> `form-schema.json` build output alongside its `custom-elements.json`.

**Target:** widget

Rationale (non-normative): three reasons, and each one independently settles it.
The install-time validator reads a file without executing anything, so the
artefact that decides whether a widget may be installed is never itself a reason
to run widget-supplied code. A translator opens a file rather than JavaScript,
which is the whole of the field-level i18n story in §12 — a translation pipeline
that has to parse a module to find its strings is a pipeline nobody will build.
And the editor schema is then treated as data on exactly the terms content is
treated as data, which is this specification's governing distinction between
code and content applied to one more artefact rather than suspended for it.

A widget with no editor publishes nothing here and is fully conformant. Not
every widget is authored through a form; a widget whose configuration is fixed,
generated, or supplied by another tool has no form schema to publish, and this
document places no obligation on it.

#### FORM-002

> A `form-schema.json` published under FORM-001 **MUST** be covered by a content
> hash in the install manifest, verified before install on the terms
> INTEGRITY-001 and INTEGRITY-002 establish for a widget module.

**Target:** host

Rationale (non-normative): the form schema decides which fields an author sees,
what values are accepted into stored content, and — through `asset-ref` in §10 —
which URLs a host will admit. An unhashed artefact with those powers is a hole
straight through the install-time guarantee, because the reviewed bytes and the
installed bytes would then be the same only for the module. INTEGRITY-006
already forbids describing a hash nothing verifies as verification; this
requirement is the other half of that discipline, extending the hashed set to
cover a non-module artefact that carries security-relevant meaning. The manifest
still pins hashes rather than origins, per INTEGRITY-009 — nothing here changes
where the file may be served from.

#### FORM-003

> A widget's form schema **MUST NOT** be distributed as an export of a
> JavaScript module.

**Target:** widget

Rationale (non-normative): an exported schema has to be evaluated to be read,
which drags module resolution, a JavaScript runtime, and the widget's own
top-level code into the install-time gate — the one step in this protocol that
is meant to happen before anybody has decided to trust those bytes. It also
makes the schema unreadable to every tool that is not a JavaScript runtime,
starting with the translation tooling §12 depends on. A widget may of course
_also_ import its own schema at runtime; what it may not do is make that the only
way to obtain it.

## 2. The version stamp

#### FORM-004

> A `form-schema.json` document **MUST** carry a top-level `configVersion`
> property whose value is an integer greater than zero and no greater than
> 9007199254740991 (2^53 − 1, the largest integer every JSON reader holds
> exactly), identifying the revision of the widget's config schema that this
> document describes, and that value **MUST** be greater than the previous
> release's whenever this document refuses a configuration the previous
> release's document accepted.

**Target:** widget

Rationale (non-normative): this is the number a migration chain converges on. The
content envelope carries the other end of the comparison — ENVELOPE-029 requires
each entry of `widgets` to carry a `configVersion` naming the revision that
entry's `config` was authored against — and the two integers are the same kind of
fact on two sides of one comparison: what the stored content claims, and what the
installed widget currently understands. A runner that finds them equal has
nothing to do; a runner that finds the stored value lower resolves a chain
between them.

Putting the number inside the schema file, rather than deriving it from a package
version or recording it somewhere adjacent, is what stops the schema and its
version drifting apart. A version recorded in a second place is a version that
can be bumped without the schema changing, or a schema that can change without
the version moving, and neither failure is visible until content is already
being migrated against the wrong target.

The second clause is what keeps FORM-055 true across a widget upgrade. Settings
are checked once, when the host accepts the content, against the schema installed
then. A release that refuses something its predecessor accepted, under the same
number, would leave content the host already accepted being served against a
schema it now fails, and nothing would look at it again: no widget re-checks
settings in a learner's browser. Raising the number makes the change visible.
MIGRATE-035 then refuses, on the render path, every entry still declaring the old
revision, and the content reaches a learner again only after it has been migrated
and accepted anew. A release that only loosens (a new optional field, a wider
range) accepts everything its predecessor did and need not raise the number.

`schemaVersion` on the content envelope is a different fact and must not be
conflated with either of them. ENVELOPE-002 and ENVELOPE-003 make it the revision
of the **envelope format** — the shape of the document that holds widget
references — where `configVersion` is the revision of one widget's own
configuration schema. They move for different reasons, on different schedules,
under different authority.

## 3. The schema language

#### FORM-005

> A `form-schema.json` document **MUST** be a valid JSON Schema 2020-12 document:
> one the JSON Schema 2020-12 meta-schema accepts.

**Target:** widget

Rationale (non-normative): this is the paragraph a third-party implementer should
read first, because it explains why the format looks the way it does.

Standard JSON Schema keywords carry validation. A Grout UI vocabulary — one
object, specified in §4 — carries presentation. Both live in the same document,
attached to the same subschema, so a field's constraint and a field's label
cannot be separated by an edit. And a conformant JSON Schema validator **ignores
keywords it does not recognise**, which means the presentation vocabulary is
inert to validation _by construction_ rather than by a stripping step. That
distinction is the whole argument: a stripping step is something a host can
forget, implement inconsistently, or skip in one of two code paths, and the
failure would be silent. Ignoring unknown keywords is a property of the schema
language itself, and no host can fail to have it.

The practical consequence for an implementer outside this project: a form schema
validates content correctly under any conformant 2020-12 validator, with no
knowledge of Grout at all. The UI vocabulary is additional information for a
tool that wants to render a form, never a precondition for checking a value.

Two alternatives were considered and rejected, and they are recorded here because
a future editor will otherwise propose them again.

**A field-list DSL** — a list of field descriptors, in the manner of H5P's
`semantics.json` — was rejected because it would force a bespoke validator. Every
constraint a widget could express would then be a constraint this project had to
implement, at both author time and acceptance, in a validator nobody outside
this project has reviewed. This specification refuses hand-rolled validation
everywhere else it appears; there is no reason the editor schema should be the
exception.

**A DSL authored by hand with JSON Schema derived from it at build time** was
rejected because it makes a Grout-proprietary format the source of truth. An
implementer in another language would then have to implement our DSL, rather than
reach for a JSON Schema library that already exists in their ecosystem — which
directly contradicts the property this specification exists to provide.

#### FORM-045

> A host **MUST** reject at install time a form schema that uses, in a position
> where a subschema is expected, a keyword that is defined neither by the JSON
> Schema 2020-12 vocabularies (Core, Applicator, Unevaluated, Validation, Format
> Annotation, Content and Meta-Data) nor by this specification (`x-grout` and
> `configVersion`).

**Target:** host

Rationale (non-normative): FORM-005's argument that unknown keywords are ignored
is about checking a value, and it still holds there: when a value is checked an
unknown keyword is skipped, which is what keeps `x-grout` inert to validation. At install
the same property is a hazard. `mininum` for `minimum` is an unknown keyword, so
a conformant validator skips it and the constraint the author meant is enforced
nowhere. The schema installs and reads as though it were enforced. The install
gate is where a widget's document is reviewed before anyone trusts it, so that
is where a misspelling is refused, and refusing it there takes nothing away from
the render tier, which never sees a keyword the gate did not accept.

The rule reaches keywords, not names. A property _called_ `mininum` under
`properties` is a field name, and an object inside a `const`, `default`, `enum`
or `examples` value is data. Neither is in a position where a subschema is
expected, so neither is checked.

#### FORM-048

> A host **MUST** reject at install time a form schema containing `$anchor`, or a
> `$ref` whose value is neither `#` nor a fragment holding a JSON Pointer to a
> position in the same document where a subschema is expected, or a `$ref` that,
> followed through `$ref` alone, comes back to the subschema holding it. The
> pointer is read after percent-decoding, so a name with a space or a non-ASCII
> character may be written as it is.

**Target:** host

Rationale (non-normative): a JSON Pointer can name any value in the document,
including one inside a `default` or `const`, which FORM-045 treats as data and no
check reads. A validator following such a reference compiles that data as a
schema, so a `pattern` or `$dynamicRef` placed there would reach it unrefused,
and JSON Schema 2020-12 leaves the behaviour of a reference to a non-schema
location undefined, so two hosts could differ on it. Limiting references to the
document's own subschemas closes both, and a reference to another document is
refused for the same reason: nothing at install has checked what it holds.

A pointer is the only reference form, so `$anchor` has nothing to do and is
refused with it. That leaves one way to resolve a reference, which is one fewer
place for two hosts to disagree.

#### FORM-052

> A host **MUST** reject at install time a form schema carrying `$schema`, at any
> depth, with a value other than `https://json-schema.org/draft/2020-12/schema`,
> identifying that `$schema`. A host **MUST** judge settings against a form schema
> as JSON Schema 2020-12 whatever `$schema` says.

**Target:** host

Rationale (non-normative): copying a `$schema` line from an older example is a
common habit, and a validator that honours it reads the rest of the document
under different rules: under draft-07, for one, a keyword beside `$ref` is
ignored. One host honouring it and another not would reach two verdicts on one
value, so the dialect is fixed and a document that says otherwise is refused.

#### FORM-051

> A host **MUST** reject at install time a form schema that the JSON Schema
> 2020-12 meta-schema refuses, identifying each refusal at the location in the
> document the meta-schema names. A host **MUST** also reject one that uses a
> keyword with no effect where it sits, or one no value can satisfy, identifying
> the keyword: `if` with neither `then` nor `else`; `then` or `else` without
> `if`; `minContains` or `maxContains` without `contains`; `minContains` of `0`
> with `contains` and no `maxContains` (at `minContains`); `minContains` greater
> than `maxContains` (at `minContains`); and an empty `enum`.

**Target:** host

Rationale (non-normative): a JSON Schema validator ignores the first four and
always fails the last two, silently either way, so a widget author who wrote one
meant a constraint the form will not enforce, or wrote a field no author can
fill in. The list is exactly what the reference implementation's validator
refuses in strict mode for the keywords FORM-045 permits, written down so a host
in another language refuses the same documents and says where.

## 4. The presentation vocabulary

#### FORM-006

> Every presentation annotation this specification defines for a subschema
> **MUST** be carried as a member of a single object under the key `x-grout`
> on that subschema.

**Target:** widget

Rationale (non-normative): one name to reserve, one place to look, and one thing
to remove if a pure validation schema is ever wanted. A translator opening the
file sees every human-readable string for a field grouped in one object rather
than scattered across sibling keywords, and a host implementer has exactly one
key to read.

Rejected: a sibling ui-schema keyed by JSON Pointer. Pointers into a schema rot
silently the moment the schema is restructured — a field moved into a group, an
`allOf` factored out, a `$ref` introduced — and the rot produces a form that
renders with a missing label rather than an error. It also separates a label from
the constraint it describes, so the two can be edited independently and drift.
Co-location is what makes them one edit.

#### FORM-007

> A host **MUST NOT** derive presentation meaning from any keyword of a form
> schema other than `x-grout`.

**Target:** host

Rationale (non-normative): the prohibition is what makes FORM-006 checkable. A
host that infers a field type from `type` and `format`, or a label from
`title`, has invented a second vocabulary that no widget author was told about
and no meta-schema validates — and a widget that renders correctly against that
host renders wrong against a conformant one. `title` and `description` are
standard JSON Schema annotations with standard meanings, and a widget author is
free to write them; they are documentation, not presentation instructions.

#### FORM-008

> A subschema that renders as a field **MUST** carry a string
> `x-grout.label`.

**Target:** widget

Rationale (non-normative): a field with no label is an accessibility failure, not
a stylistic one, and it is the failure a form generator produces by default. The
value is a catalog key rather than a display string — §12 specifies what a host
does with it — and requiring it here, rather than treating it as optional with a
fallback to the property name, is what keeps a machine-generated identifier out
of a form an author has to read.

#### FORM-009

> A subschema's `x-grout.description` **MUST** be a string wherever it is
> present.

**Target:** widget

Rationale (non-normative): optional, because most fields do not need one and a
required description produces filler. Like `label`, it is a catalog key.

#### FORM-010

> A subschema that renders as a field **MUST** carry an `x-grout.field`.

**Target:** widget

Rationale (non-normative): the field type is what a host renders and what §7
makes the sole carrier of a declarative constraint. Leaving it inferable would
put the inference in every host, and two hosts would infer differently for
exactly the schemas that are interesting — a string with an `enum`, an array of
objects, an object with no properties.

#### FORM-011

> A subschema's `x-grout.order` **MUST** be an integer wherever it is present.

**Target:** widget

Rationale (non-normative): an ordering key, not a position index. Widget authors
should expect to leave gaps between values, so that inserting a field later does
not renumber the ones after it.

#### FORM-012

> Fields carrying equal `x-grout.order` values, and fields carrying no
> `x-grout.order`, **MUST** be presented in the order their subschemas are
> declared.

**Target:** host

Rationale (non-normative): a stable order is the difference between a form that
reads the same twice and one that does not. Without a stated tie-break, ordering
falls through to whatever iteration order a host's JSON parser and its own data
structures happen to produce, which is stable enough to look correct in testing
and not stable enough to be relied on. Declaration order is the tie-break because
it is the only one already present in the document, visible to the author, and
identical for every implementation that reads the file in order.

#### FORM-042

> A form schema's root **MAY** carry an `x-grout` whose only member is `name`,
> a catalog key naming the widget.

**Target:** widget

#### FORM-043

> A host that lists or heads a widget **SHOULD** show the widget's
> `x-grout.name`, resolved as §13 resolves any catalog key, and otherwise the
> title it already holds for the module.

**Target:** host

#### FORM-044

> A subschema other than a form schema's root **MUST NOT** carry
> `x-grout.name`, and an `x-grout` that carries `name` **MUST NOT** carry any
> other member.

**Target:** widget

Rationale (non-normative): a host lists the widgets it has installed and heads
the page that edits one, and until a widget can say what it is called the host
has nothing better than whatever an install manifest carried — often a file
name. The name is a catalog key rather than a string for the reason every label
is: a translator gets it in the same flat file as the rest, and a platform
override catalog (§14) can rename a widget without touching it.

The root is not a field. FORM-008 and FORM-010 describe subschemas that render
as fields, and the root renders as the whole form, so its `x-grout` has a shape
of its own and `name` is the whole of it. Keeping `name` to the root is what
keeps one annotation from meaning two things: a nested `x-grout.name` would read
as a field's name to one host and a widget's to another.

A root `x-grout` written before this requirement existed, in the field shape
(`field` and `label`), still installs: nothing said a root could not carry one,
a third-party widget did, and a host reads nothing from it. It cannot carry
`name` beside those members.

A key that does not resolve renders verbatim, as FORM-031 requires of any key,
because a visible key is the failure an author can report and a widget author
can search for. "Otherwise" in FORM-043 covers the widget with no form schema,
or none that names it, where the module's existing title is all there is.

## 5. Field types

#### FORM-013

> A subschema's `x-grout.field` **MUST** be one of `string`, `text`,
> `markdown`, `markdown-inline`, `number`, `boolean`, `enum`, `url`,
> `asset-ref`, `group`, `repeat`, `custom`, or `slot`.

**Target:** widget

#### FORM-014

> A name added to the set of FORM-013 **MUST** be added by a minor revision of
> this specification.

**Target:** specification

Rationale (non-normative): the set is closed, and the interesting part is which
absences are deliberate.

Thirteen names. Twelve divide into four groups, and the thirteenth, `slot`, places
a child widget (§17). Four are scalars a form has
always needed — `string`, `number`, `boolean`, `enum`. Two are longer text with
no markup — `text` is the multi-line counterpart of `string`. Two are the rich
text tiers TEXT-005 already fixed: `markdown` admits the full subset and
`markdown-inline` admits no block-level node, and they are named here with
exactly those names so that a field type and a parser configuration cannot drift
apart. Two are constrained references — `url` and `asset-ref` — whose semantics
are §9 and §10. Two are structure: `group` for an object and `repeat` for an
array of them. One, `custom`, is the escape hatch, and it is the only one that
requires a widget to ship code.

The absences are the argument. **`date` and `color` are absent** because each is
a `string` with a `format`, and both formats are in the closed set of §8 — a host
that wants a date picker for a `string` whose `format` is `date` may render one,
and nothing here prevents that. Adding them as field types would create two ways
to say one thing, and the two ways would then be validated differently.
**`richtext` is absent** because it is what `markdown` is. This specification
admits Markdown and no other rich-text representation; a second name for the same
constraint would invite an implementer to look for a difference that is not
there. **`file` and `image` are absent** because both are `asset-ref` — the
constraint is that the value's `src` names an attributed asset, and what kind of asset a
field wants is said with `x-grout.accept` (§16), a hint for the picker.

The real floor for this set is not hypothetical. A flashcard widget needs
`repeat`, both Markdown tiers, and `asset-ref`; an image-hotspot widget needs
`custom`. Everything above that floor was included because leaving it out would
force `custom` — that is, would force a widget to ship code for a field a host
could have rendered — and everything below it was left out because a widget can
express it with what is already here.

Closing the set is what makes a widget's form schema portable. An open set means
a host may recognise a name another host does not, so a widget renders correctly
in one editor and not in another, and the widget author has no way to tell in
advance. Requiring a specification minor to add a name means the addition is
reviewed once, published once, and available to every host at a version they can
state.

## 6. Who renders field chrome

#### FORM-015

> A host **MUST** render a field's label, its description, and any validation
> error against that field, from the field's `x-grout` annotations and the
> validation verdict.

**Target:** host

Rationale (non-normative): one presentation, and therefore one accessible
presentation. The association between a label and its control, the wiring of a
description as an accessible description, the announcement of an error when it
appears — these are the parts of a form that are most often got wrong, and they
are got wrong once per implementation rather than once per field only if a single
implementation owns them. A host that owns them can be audited once. A form whose
chrome is contributed by every widget on the page cannot be audited at all.

#### FORM-016

> A widget **MUST NOT** render its own label, description, or validation error
> for a field of its form schema.

**Target:** widget

Rationale (non-normative): the obligation FORM-015 creates on the other side.
Without it, a widget supplying a custom field renders a label that looks almost
like the host's, sits in a different place, is styled differently, is announced
differently, and is not translated through the same catalog — and an author sees
a form that is subtly inconsistent with itself for reasons nobody can point at.
A custom field emits a value; the chrome around it is the host's.

The shadow-boundary mechanics that make this work for a custom field — how a
host associates its own label with a control inside a widget's shadow root
without a cross-root IDREF — are specified in `12-authoring-channel.md` rather
than duplicated here.

## 7. Where a constraint lives

#### FORM-017

> A declarative constraint on a field's value that this specification defines
> **MUST** be expressed through `x-grout.field`.

**Target:** widget

#### FORM-018

> A declarative constraint on a field's value that this specification defines
> **MUST NOT** be expressed as a `format` value.

**Target:** widget

Rationale (non-normative): this is the load-bearing paragraph of the document,
and it is the one an implementer is most likely to disagree with before reading
it, because `format` is the keyword JSON Schema appears to provide for exactly
this purpose.

The render-time validator's `format` table is closed and it **fails open**: a
`format` value it does not recognise is skipped rather than rejected, and the
value validates clean. So a widget that expresses "this is an asset reference"
as `"format": "asset-ref"` gets a schema that passes in the browser and — under
an install-time validator with strict schema checking on, which is where the
hard gate belongs — fails at install. That is precisely the author-time /
render-time divergence this specification requires the two tiers not to have,
arriving through the mechanism that looks most like the standard one. Worse, if
the install-time gate were relaxed to accept it, the divergence would invert:
the constraint would be enforced nowhere at all, in a schema that reads as though
it were enforced everywhere.

`x-grout.field` has neither failure mode. It is a name from a closed set
(FORM-013), refused at install if it is not a member, and it is read by the same
constraint dispatch on both sides.

The prohibition is scoped to constraints this specification defines. A widget
author writing `"format": "email"` on a `string` field, for a value this
specification says nothing about, is using a standard keyword for its standard
meaning within the set §8 permits, and FORM-018 does not reach that.

## 8. Three prohibitions, and one closed set

#### FORM-019

> A form schema **MUST NOT** use `$dynamicRef` or `$dynamicAnchor`.

**Target:** widget

#### FORM-020

> A form schema **MUST NOT** declare a `format` value outside the set in §8.1.

**Target:** widget

#### FORM-021

> A host **MUST** reject at install time a form schema that violates FORM-019
> or FORM-020.

**Target:** host

#### FORM-041

> A form schema **MUST NOT** use `pattern` or `patternProperties`, and a host
> **MUST** reject at install time a form schema that does.

**Target:** widget

#### FORM-046

> A host that rejects a form schema at install time because of one keyword
> **MUST** identify that keyword's location in the document as an RFC 6901 JSON
> Pointer to the keyword itself. A host that rejects one because an `x-grout`
> annotation breaks the shape §4 gives it **MUST** identify the location JSON
> Schema 2020-12's output format assigns the failure: the annotation object for a
> member it lacks or does not permit, and the member itself for a value that
> member may not hold.

**Target:** host

Rationale (non-normative): an administrator refusing an install reads the
refusal to decide whether to fix the widget or reject it, and "the document is
not valid" names nothing to fix. Pointing at the keyword (`/properties/title/pattern`
rather than `/properties/title`) is also what makes two hosts' refusals
comparable: the shared validation cases published with this specification
(`cases/form-schema/`) compare the deepest locations a refusal names, so a host
that pointed only at the enclosing subschema would disagree with one that
pointed at the keyword about the same document.

### 8.1 The permitted `format` values

| Name        | A value conforms when it matches                                                                                                                                  |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `date`      | RFC 3339 §5.6 `full-date`, naming a day that exists (§5.7: the month's length, and February 29th only in a leap year)                                             |
| `time`      | RFC 3339 §5.6 `full-time`: an offset is required, written `Z` or `±hh:mm`; a second of `60` is accepted wherever it falls                                         |
| `date-time` | RFC 3339 §5.6 `date-time`, the date part as for `date`                                                                                                            |
| `email`     | RFC 5321 §4.1.2 `Mailbox` with a `Dot-string` local part and a `Domain`: no quoted local part and no address literal; the length limits of §4.5.3 are not applied |
| `uri`       | RFC 3986 §3 `URI`: a scheme is required, and every character is ASCII                                                                                             |
| `uuid`      | RFC 4122 §3's string form: 8-4-4-4-12 hexadecimal digits, either case, with no prefix                                                                             |

The `T` and `Z` of RFC 3339 are matched in either case, as its §5.6 note permits.

#### FORM-049

> A host **MUST** judge a string against a permitted `format` by the definition
> §8.1 gives it, and by no other.

**Target:** host

Rationale (non-normative): a `format` is the one standard keyword whose meaning
libraries choose for themselves. JSON Schema names a standard for each format and
leaves conformance to it optional, so two validators routinely disagree about a
leap second, a missing offset or a quoted local part, and FORM-026 breaks without
either side being wrong by its own lights. Defining each name here, and holding
every implementation to the shared cases, makes the verdict the specification's.
The `email` definition is narrower than RFC 5321 on purpose: quoted local parts
and address literals are rare in course content, and each is a large grammar two
implementations would have to agree on.

Rationale (non-normative): a keyword that one tier enforces and the other
silently ignores is the divergence of §7 with extra steps, and both of these are
that keyword.

`$dynamicRef` and `$dynamicAnchor` are 2020-12's runtime-resolved reference
mechanism, and the render-time validator implements neither — it does not error
on them, it does not resolve them, and the subschema they point at is simply not
applied. A widget author who needs a dynamically resolved reference in a _form_
schema is, in any case, describing a form nobody can render: the fields that
appear would depend on a resolution the renderer performed, which is the opposite
of a static description of a form. Forbidding them costs nothing anyone wanted.

The `format` set is enumerated and each name defined, because "the formats the
validator implements" is not a sentence an implementer in another language can
act on. It was seventeen names until 2026-12: the ones the reference render-time
validator happened to implement, by its own patterns. Those patterns strayed from
the standards, `regex` could not agree between JavaScript and PHP at all, and no
widget used any of them. The six left are the ones a form ordinarily needs, and
the list is closed: every name a conformant host is required to enforce, and no
name outside it.

FORM-041 is refused for a different reason, and the difference matters to the
administrator who reads the refusal. A regular expression is a program. The
render-time validator evaluates `pattern` by constructing a regular expression
from the widget's string and running it against the author's value — on every
keystroke, because a field already carrying an error is revalidated as the author
types and the publish gate revalidates every mounted field at once. A pattern
whose backtracking is catastrophic therefore does not merely reject a value; it
stops the authoring tool. That is a denial of service carried by data, from an
artifact this specification classifies as inert, and it is the one evaluator over
widget-supplied input that survives an environment with no dynamic code
evaluation at all.

The prohibition is total rather than bounded, and the alternative is worth
naming. A host could instead admit `pattern` and refuse only the shapes known to
backtrack catastrophically — a quantified group inside a quantifier, and its
relatives. That check is static and cheap, and it is also a denylist over
regular-expression shapes: catastrophic backtracking has forms outside the
enumerated ones, so the check would refuse some hazardous patterns, admit others,
and advertise a bound it does not hold. A partial check presented as a guarantee
is worse than no check, because it is relied upon. This specification takes the
same position here that it takes on raw HTML in `08-rich-text.md`, where the
construct is disabled in the tokenizer rather than filtered afterwards: a
provable property, not a list somebody maintains.

The compatibility consequence, stated plainly: a widget may no longer constrain a
string field with a regular expression. The precedent is FORM-020, which narrows
`format` to the six names of §8.1 for the same class of reason, and that
set — `date`, `time`, `date-time`, `email`, `uri` and `uuid` — covers what a form
field ordinarily needs to say about a string.
A constraint outside it belongs in the widget's own code, where it is code and is
reviewed as code, rather than in a document the model classifies as inert data.
`regex` was once a permitted `format` value and no longer is: what counts as a
well-formed regular expression differs between JavaScript and every other
language's engine, so two hosts could not agree on it.

Note where these fail and where they do not. All three prohibitions fail
**closed**, in Node, at install — which is a deliberate, auditable administrative
action and therefore the right place for a hard gate, on the same reasoning
INTEGRITY-001 places module hash verification there. An administrator sees a
refused install naming the offending keyword and the requirement it violates.
Nobody sees a form that renders and validates differently in two places.

The render tier does **not** re-refuse, and that is a decision rather than an
omission. A second refusal in the browser would be a second opinion about the
same schema, evaluated by a different validator against a different reading — the
divergence §7 and §11 exist to prevent, reintroduced by the mechanism meant to
close it. The residual exposure is therefore precise and is named here: a host
that embeds an authoring tool but never runs the install gate can still hand its
render-time validator a widget-supplied `pattern`. Such a host has already
declined the gate that FORM-021 and FORM-041 require of it, and it is not
conformant. The obligation is to run the gate, not to compensate for skipping it.

## 9. What is rejected, and what is not

#### FORM-022

> A host **MUST** reject a `url` field value, or the `src` of an `asset-ref`
> field value, whose scheme is outside the allowlist of TEXT-009, evaluated as
> TEXT-010 and TEXT-011 require.

**Target:** host

Rationale (non-normative): the allowlist, the requirement that it be applied to
the fully decoded and normalised URL, and the requirement that the check be a
membership test rather than a pattern match against a scheme literal are all
already normative in [`08-rich-text.md`](./08-rich-text.md) §2, and this
requirement cites them rather than restating them. Restating a security rule in a
second document is how the two copies come to disagree.

The decoded-value rule is the part worth reading twice here, because a form field
is exactly where an author-supplied URL enters the system. Character references
remain enabled in both Markdown tiers, so an entity-encoded or percent-encoded
scheme is a legal thing for an author to write — which means a check that
inspects the characters as authored is inspecting the wrong string. Decode fully,
normalise, then test the scheme for membership.

#### FORM-047

> A host **MUST** reject a `url` field value that is not an absolute URL.

**Target:** host

Rationale (non-normative): FORM-022 tests a value's scheme, and a relative
reference has none, so on its own it would let one through. A `url` field's value
is handed to the widget's own code, which cannot know what a relative reference
was relative to. A relative reference, a protocol-relative one
(`//example.org/a`), the empty string and a value that is not a string at all are
therefore refused, as TEXT-009 refuses them in Markdown and FORM-024 refuses them
in the `src` of an `asset-ref` field.

#### FORM-050

> A host **MUST** apply the `url`, `asset-ref`, `markdown` and `markdown-inline`
> field checks at every location the form presents a field: through `properties`,
> `items` and `prefixItems`, following a same-document `$ref` to its target. A
> host **MUST NOT** apply them to a subschema reached only through `allOf`,
> `anyOf`, `oneOf`, `if`, `then`, `else`, `not`, `dependentSchemas`, `contains` or
> `additionalProperties`.

**Target:** host

Rationale (non-normative): the field checks judge what an author typed into a
control, so they belong exactly where the form draws one. A form follows a
reference, because a reference is how a schema names one shape and uses it
twice; it does not draw a control for each branch of an `anyOf`, because a branch
is a constraint on the value, not a field. A check that reached into the
applicators would refuse values in a branch the value never took, and two hosts
that drew the line in different places would refuse different content. The
standard keywords still apply everywhere, as JSON Schema says they do.

#### FORM-023

> A value in a `markdown-inline` field that contains block-level Markdown syntax
> **MUST NOT** be treated as invalid.

**Target:** host

Rationale (non-normative): rejection is scoped to what the parser cannot already
neutralise, and this is the clearest case of something it can. TEXT-005 and
TEXT-007 make the two tiers one tokenizer with two disable lists, and TEXT-006
requires the inline tier to produce no block-level node. So a `#` at the start of
an inline-tier value never became a heading — the tokenizer produced text. There
is no block node to reject, and a validator that rejected the input anyway would
be asserting a property the parser already guarantees, while telling an author
their content is broken when it is not.

A host may nonetheless want to show an author what the inline tier dropped
relative to the block tier — that a line they typed as a heading is going to
appear as ordinary text with a `#` in front of it. **This paragraph is
non-normative and describes an authoring affordance, not a verdict.** Parsing a
value under both tiers and showing the difference is permitted and is a good
thing to build: it closes the silent-loss failure this project objects to
elsewhere. What it must never become is a validity outcome. An authoring
affordance that could fail would make the two sides of the SCHEMA parity
guarantee disagree — the studio refusing what the renderer accepts — and it would
blame an author for a tier the _widget_ chose. The tier is a property of the
field, not a mistake the author made.

## 10. Asset references

#### FORM-024

> An `asset-ref` field value **MUST** be an object whose `src` is an absolute
> URL with the `https` scheme.

**Target:** host

Rationale (non-normative): the value is an object because a host that holds a
file usually knows more about it than where it is: the words that describe an
image, the transcript of a recording, the caption files made for a video. A
field that held only an address left an author to type those again, and left a
video with nowhere to put captions at all. `src` is the address and the only
member every value has; FORM-064 says what else a value may carry. The details
sit in the value, not behind the address, for the reason FORM-025's rationale
gives against an opaque key: a widget's configuration stays self-sufficient at
render time.

#### FORM-025

> A host **MUST** reject an `asset-ref` field value for which the content
> envelope's `metadata.assets` carries no entry whose `source`, as required by
> ENVELOPE-030, equals that value's `src`.

**Target:** host

Rationale (non-normative): ENVELOPE-030 requires every entry of
`metadata.assets` to carry a `source` holding the absolute `https` URL of the
asset it attributes, and this requirement is what that join key was added for. It
turns §9 of [`02-content-envelope.md`](./02-content-envelope.md) from a reserved
slot into an enforceable one: an asset referenced by a field is an asset with an
attribution record, checked, rather than an asset somebody was supposed to
attribute.

The match is exact, and that matters more than it looks. ENVELOPE-030 already
pins `source` to an absolute `https` URL, so an attribution entry cannot be used
to legitimise a reference to a `data:` or `javascript:` URL by matching it — the
entry could not have held such a URL in the first place. Exactness is also what
keeps the check from becoming a prefix or origin comparison, which would
attribute one asset by pointing at another on the same host.

Rejected: an opaque key resolved through `metadata.assets` at render time.
A widget would then need that key resolved before it could render, and the
runtime host service surface is closed at six by LIFECYCLE-016 — so the path
forces either a seventh service, added by specification minor for the benefit of
one field type, or a viewer that rewrites inert content on the way in, which
gives up the property that stored content is exactly what a widget receives.
An absolute URL in the field keeps a widget's configuration self-sufficient at
render time, and costs only that the same URL appears twice in one envelope.

Only `src` is joined. A poster image and a caption file are made for the asset
they accompany, and an attribution entry for each would be a record nobody
fills in. They are held to the `https` rule as any `url` field is (FORM-064
makes them one) and to nothing more.

#### FORM-064

> A subschema whose `x-grout.field` is `asset-ref` **MUST** have `type`
> `object`, **MUST** declare `src` in its `properties` and list it in its
> `required`, and **MUST** declare in its `properties` only members of this set,
> each in the form given: `src`, a
> `string` whose field is `url`; `alt`, a `string` whose field is `string` or
> `text`; `transcript`, a `string` whose field is `markdown`; `poster`, a
> `string` whose field is `url`; and `tracks`, an `array` whose field is
> `repeat` and whose `items` is an `object` whose field is `group`, which
> declares `src` and `lang`, lists both in its `required`, and declares only `src`, a `string` whose
> field is `url`; `lang`, a `string` whose field is `string`; `label`, a
> `string` whose field is `string`; and `kind`, whose field is `enum` and whose
> `enum` is a non-empty list holding no value other than `captions` and
> `subtitles`.

**Target:** widget

Rationale (non-normative): the set is closed so that a host's media library and
a widget agree on names without having met. `alt` is the text alternative of an
image. `transcript` is what is said in a recording. `poster` is the still shown
before a video plays. `tracks` are WebVTT files timed to the recording, each
with the language it is in (`lang`, a language tag such as `en` or `pt-BR`), an
optional `label` for a person choosing between several, and a `kind` that is
`captions` when absent.

A widget declares the members it reads and no others, so an image field has no
caption list and an editor draws only what the widget will use. Each member is
an ordinary field of this vocabulary. That is why nothing else in this document
changes to accommodate them: a member takes a `label` and a `description`, may
be `required` or `recommended`, is drawn by the control its field type always
gets, and is checked by the rule its field type always has (FORM-050 reaches it
through `properties`). A member's form is fixed so that two widgets cannot ask
for the same thing in two shapes.

A recording's length is not a member. A player learns it from the file, and a
stored copy is a second answer that can be wrong.

## 11. One validator, both sides

#### FORM-026

> A host **MUST** produce the same validity verdict for a given value,
> subschema, and content envelope at author time and when it accepts the
> content (FORM-055).

**Target:** host

Rationale (non-normative): every requirement in §7 through §10 exists to make
this one satisfiable, and it is stated in its own right because the individual
prohibitions cannot be exhaustive. A mechanism nobody has thought of yet will be
proposed, and the question to ask of it is whether it can make these two verdicts
differ.

The two moments are different checks with different jobs. The author-time check
gives an author a legible error while they can still fix it. The acceptance check
is the one that decides whether content may be served, and it is the one that
sees content that never passed through an authoring tool. If the two could
disagree, an author would be told their content is fine and then find it refused,
or the reverse.

The reference implementation reaches the property with one validation module in
its authoring tool and an independent validator on its server, held together by a
shared set of validation cases that both must pass. That is an implementation
choice and is not required here. What is required is the property: a conformant
host may reach it however it likes, and a host that reaches it with two
independent validators has taken on the obligation of keeping them identical
forever.

#### FORM-055

> A host **MUST** check each widget entry's settings against that widget's
> installed form schema whenever it accepts content, by whatever route the
> content arrives — saved from an authoring tool, imported, migrated, or written
> by any other means — and **MUST NOT** serve content whose settings fail that
> check.

**Target:** host

Rationale (non-normative): this is where settings validity is decided, once,
before any learner can be shown the content. Because it is decided here, a
renderer and a widget may treat the settings they are given as already checked,
and neither has to carry a schema validator to a learner's browser to check them
again. That is a cost a page would otherwise pay once for every widget on it.

The routes are listed because they are the ones by which content can bypass an
authoring tool. TEXT-012 names the same routes as the reason a URL is checked at
render time; this requirement covers them at the point the content enters
instead. Migration is one of those routes and is covered without a special case:
MIGRATE-034 keeps the migration chain off the render path, so migrated content
reaches a learner only after it has been accepted again.

A widget is still free to refuse a configuration on its own rules. A rule a form
schema cannot state, such as a passage whose blank markers do not parse, is the
widget's to report through `checkConfig` (LIFECYCLE-027), and LIFECYCLE-030
keeps that report and the widget's rendering in agreement. What a widget no
longer has to do is repeat the host's schema check.

## 12. Catalogs

#### FORM-027

> A subschema's `x-grout.label` and `x-grout.description` **MUST** hold
> catalog keys rather than display strings.

**Target:** widget

#### FORM-028

> A widget distribution that offers an editor **MUST** publish one flat
> key-to-string JSON catalog per locale it supports, alongside its
> `form-schema.json`.

**Target:** widget

#### FORM-029

> A catalog published under FORM-028 **MUST** be covered by a content hash in
> the install manifest on the same terms FORM-002 requires of the schema.

**Target:** host

#### FORM-030

> A host **MUST** select the catalog it resolves keys against using the content
> language and user preferences it already delivers under LIFECYCLE-023.

**Target:** host

Rationale (non-normative): a translator gets a flat key-to-string JSON file per
locale — the shape every translation tool already ingests — and touches nothing
else. Not the schema, not the widget's code, not a build step. That is the whole
of the field-level translation story, and it is why the strings are keys rather
than values: a display string embedded in the schema can only be translated by
editing the schema, which makes translation a code change and puts it behind the
release cadence of the vendor.

The catalogs are hashed on the same terms as the schema because they are the same
kind of artefact from the same source, arriving in the same install, and an
unhashed file beside a hashed one is a gap an administrator has no way to see.
Note the contrast this sets up with §14, which is deliberate and is the reason
this requirement is stated rather than assumed.

Locale selection reuses the mechanism that already exists. LIFECYCLE-023 requires
a host to deliver the content language and user preferences by setting properties
on the element before the widget first renders, and that is where the active
locale comes from. Defining a second locale source here would give a host two
answers to one question, and the two would disagree the first time a user
preference differed from a document's language.

## 13. Resolving a key

#### FORM-031

> Resolution of a catalog key **MUST** proceed in exactly this order: the
> platform override catalog for the active locale, then the widget bundle
> catalog for the active locale, then the key itself rendered verbatim.

**Target:** host

#### FORM-032

> Resolution **MUST** be evaluated per key, rather than selecting one catalog
> and resolving every key against it.

**Target:** host

#### FORM-033

> A host **MUST NOT** substitute a string from a locale other than the active
> one for an unresolved key.

**Target:** host

#### FORM-034

> A host **MUST NOT** render an empty string in place of an unresolved catalog
> key.

**Target:** host

Rationale (non-normative): rendering the key is the loud failure. Blank is the
silent one. This project prefers loud, and this is one of the places where the
preference has to be written down because every instinct in the surrounding
ecosystem points the other way.

Consider what each outcome tells the person looking at it. A raw key in a form —
`flashcard.front.label` where a label should be — tells a translator exactly what
is missing and exactly what to add, in a string they can search their catalog
for. A blank label tells nobody anything, and the field looks like a design
decision. And a fallback to a string in another locale is the worst of the three,
because it looks _finished_: a French form with three English labels reads as a
completed translation to everyone except the three people who notice, and no
process will ever flag it. FORM-033 exists to close exactly that door.

**This is deliberately the opposite of what most internationalisation frameworks
do by default**, and the note exists so that a future contributor reaching for
one does not treat this as a bug to fix. A framework whose default is to fall
back to the source locale is optimising for a shipping product with an incomplete
translation. This specification is optimising for a translator being able to
finish the job, which is the situation SCHEMA-04 describes.

Per key rather than per catalog is a separate fact and matters just as much. A
partially translated catalog is the normal state of a translation in progress,
and a host that selected one catalog and resolved everything against it would
either lose the translated keys — by falling back wholesale — or lose the missing
ones. Resolving each key independently means a half-translated form shows every
string that has been translated and names every string that has not, which is a
form a translator can work from directly.

## 14. The platform override catalog

#### FORM-035

> A host **MAY** accept a platform override catalog.

**Target:** host

#### FORM-036

> A platform override catalog **MUST** be supplied through an administrative
> channel.

**Target:** host

#### FORM-037

> A platform override catalog **MUST NOT** be author-supplied.

**Target:** host

#### FORM-038

> A platform override catalog **MUST NOT** be treated as covered by the install
> manifest's content hashes.

**Target:** host

Rationale (non-normative): why it exists at all, and why its integrity bar is
deliberately lower than everything else in this document.

Without it, an institution that needs Welsh waits for a third-party vendor to cut
a release. That is the entire justification, and it is enough: the vendor has no
commercial reason to add a locale for one customer, the customer has no way to
add it themselves, and the widget is unusable for the population it was bought
for. An override catalog turns that from a procurement dead end into an
afternoon's work by somebody who speaks the language.

The trust boundary is stated rather than left to be inferred. This is an
administrative artefact, on the same footing as the install decision itself, and
it is explicitly not author-supplied — an author-supplied catalog would be a new
door into host-rendered display strings, adjacent to the author-supplied-URL door
this project keeps deliberately shut.

FORM-038 is the sentence that must be written down rather than deduced, so an
administrator is not left to assume a guarantee that is not there. A platform
catalog is not hashed into the install manifest, because the vendor who produced
that manifest never saw it and could not have hashed it. What makes the lower bar
defensible is that its blast radius is bounded to text by construction: an
override catalog can replace a display string and can do nothing else. It cannot
introduce a field, remove one, change a constraint, alter a URL, or reach any
part of the schema — every one of those lives in `form-schema.json`, which is
hashed, and none of them is expressible as a key-to-string mapping. The worst
outcome available to a malicious or careless platform catalog is a wrong label,
supplied by the administrator's own organisation, in an artefact that
organisation controls.

This is INTEGRITY-011 applied to a new mechanism: the guarantee names where it is
enforced — nowhere, by hash — and what happens when the mechanism is absent —
resolution falls through to the bundle catalog under FORM-031, which is hashed.

## 15. Two catalogs, never conflated

#### FORM-039

> A host's own chrome catalog and a widget's field catalog **MUST** be separate
> stores.

**Target:** host

#### FORM-040

> A translator localising a widget's editor **MUST NOT** be required to modify a
> host's chrome catalog.

**Target:** host

Rationale (non-normative): these two are what make the claim in §12 true rather
than nearly true.

A host renders strings of its own around every field — the word for "required",
the label on a control that adds an item to a repeating group, the templates its
validation errors are phrased in. Those belong to the host, are translated once
by whoever deploys it, and are the same for every widget on the page. A widget's
field catalog belongs to the widget, is translated by whoever translates that
widget, and is different for every widget. Merging them means a translator
working on one widget is handed the host's entire interface, and means two
widgets can collide on a key.

FORM-040 is the operative half. A translation story in which a widget's
translator must also edit a file belonging to the host is a story in which
translating a widget requires access to the deployment — which is exactly the
dependency §12 exists to remove, reintroduced one level down.

## 16. What a field tells a picker

#### FORM-053

> A subschema's `x-grout.accept` **MUST**, wherever it is present, be a non-empty
> array of unique strings, each a media type written `type/subtype` or `type/*`
> in lowercase with each name at most 127 characters, and **MUST** appear only on
> a subschema whose `x-grout.field` is `asset-ref` or `slot`. On a `slot` field
> each entry is a widget's descriptor `name` instead of a media type (FORM-057).

**Target:** widget

Rationale (non-normative): a field that takes an asset can say what kind of asset
it wants, so a host's picker can offer images for an image field and not every file
it holds. It is a list because a field may want more than one kind, and each entry
is a media type because that is the vocabulary a picker already filters by. On an
`asset-ref` field it describes the asset itself, the file `src` names, and not a
poster or a caption file. `*` is
allowed only as the whole subtype, so `image/*` means any image. `*/*` is not
allowed: a field that takes anything leaves `accept` out. It is limited to `asset-ref` and `slot` because no other field type picks
anything, and a hint sitting on a field that cannot use it is a hint a host would
have to guess about. A slot field picks a widget, not an asset, so its entries
name widgets.

#### FORM-054

> A host **MAY** give a field's `x-grout.accept` to the picker it offers for that
> field.

**Target:** host

Rationale (non-normative): `accept` is presentation, like `label`. FORM-005 keeps
all of `x-grout` inert to validation, so it changes no verdict on any value, and
that is why this is only a permission. Narrowing what may be stored by media
type is not done here: a URL does not reliably carry its media type, so a check on
one would be a guess, and two hosts would guess differently. The hint is for the
person choosing, not a rule about what was chosen.

## 17. Slot fields

#### FORM-056

> A subschema whose `x-grout.field` is `slot` **MUST** have `type` `string`. Its
> value, when present and non-empty, **MUST** be the `slotId` of a slot on the
> same widget entry's `slots` (ENVELOPE-048). A slot field **MAY** appear
> anywhere a field may, inside a `repeat` included.

**Target:** widget

Rationale (non-normative): a container decides where its children go the way it
decides where any setting goes: by placing a field. The field holds only the
slot's id. What fills the slot and what it is called stay on the entry, where a
host reads them without a schema; anything the container needs to know about a
slot (a time, a position, a caption) is an ordinary setting beside the slot field,
so a new kind of container needs no addition here.

#### FORM-057

> A slot field's `x-grout.accept`, wherever present, **MUST** be a non-empty array
> of unique descriptor `name`s (MODULE-034); an editor **MUST** offer only those
> widgets for it. A slot field's `x-grout.containers`, wherever present, **MUST**
> be a boolean; when it is `false` an editor **MUST NOT** offer a container
> (CONTAINER-034) for it. Absent, `accept` admits every installed widget and
> `containers` is `true`.

**Target:** host

Rationale (non-normative): a module URL changes with every release, a descriptor
name does not, so a container written today still names the same widgets in five
years.

#### FORM-058

> A host installing a module **MUST** record its slot fields as pointer patterns
> into config, one per slot field in document order, with `*` standing for each
> array index on the way (for example `/intermissions/*/slot`), together with each
> field's `accept` and `containers`. A slot field counts only where the steps from
> the root to it are `properties` and `items` alone, and no property name on the
> way is an array index (`0`, or digits not starting with `0`); a host **MUST**
> refuse to install a form schema with a slot field anywhere else, such as under
> `$defs` behind a `$ref`, in an `allOf` branch, or under a property named `"0"`,
> and to install one with a `$ref` that lands on a slot field or on a subschema
> holding one.

**Target:** host

Rationale (non-normative): the agreement rule (ENVELOPE-048) runs on every save.
Recording where slot ids live once, at install, lets a host find them in config
without reparsing a schema, and keeps a host with no JSON Schema machinery at
save time able to enforce it.

## 18. Sorted repeats

#### FORM-059

> A `repeat`'s `x-grout.sortBy`, wherever present, **MUST** name a property of the
> repeat's item schema. An editor **MUST** keep the repeat's items in ascending
> order of that property, items without it last and ties in their existing order,
> and **MUST NOT** offer to reorder them by hand.

**Target:** host

Rationale (non-normative): some lists have an order that is a fact about their
items, such as intermissions in a video, which happen at their times. Letting an
author drag one out of time order would store an order the widget then has to
undo.

#### FORM-060

> A host **MUST** reject at install time a form schema in which a property whose
> `x-grout.field` is `boolean` is listed in the `required` of the subschema that
> declares it and carries no `default`, at any depth and whether the field and the
> `default` are written on the property or on a subschema it reaches through
> `$ref`. A `default` of `false` is a default.

**Target:** host

Rationale (non-normative): a checkbox has two states, and a required boolean with
no default has three: true, false, and not yet chosen. An editor cannot draw the
third, so an author who leaves the box alone sees an answer of "no" while the
content carries none, and the save is refused as required on a box that looks
filled in. Naming a default removes the third state. The rule reads the field and
not the JSON `type`, because FORM-007 takes presentation only from `x-grout`: a
property of any type drawn as an `enum` has a visible "not yet chosen" option and
is not refused. Where there is no sensible default, such as the answer key of a
true/false statement, where any default would publish a guess, a widget should
write the field as an `enum` of two values with no `default` and not as a boolean.
Only the `required` beside the `properties` it names is read, so a `required`
reached through `allOf` or `if`/`then` is not checked.

## 19. Recommended fields

#### FORM-061

> A subschema's `x-grout.recommended` **MUST** be a boolean wherever it is
> present.

**Target:** widget

Rationale (non-normative): some fields are optional and still better filled in,
such as a transcript for a recording. `required` cannot say that, because it
refuses the content, and a sentence in the description cannot say it either,
because an authoring tool cannot tell that sentence from any other. `true` marks
the field. `false` says the same as leaving the member out, and is allowed so a
schema written by a program does not have to drop the key. The member may sit on
any field type, because which fields are worth recommending is the widget's
business.

#### FORM-062

> A host **MUST NOT** refuse a value, or refuse to save, accept or publish
> content, because a field carrying `x-grout.recommended` is empty or absent.

**Target:** host

Rationale (non-normative): `recommended` is presentation, like `label`, and
FORM-005 keeps all of `x-grout` out of validation. A host that refused on it would
have made the field required by another name, and content one host accepted
would be refused by the next. A field that must be present says so with
`required`.

#### FORM-063

> A host **MAY** tell an author that a field carrying `x-grout.recommended: true`
> is empty.

**Target:** host

Rationale (non-normative): this is what the member is for. How and when to say it
is the authoring tool's choice. A tool that does say it should say it as advice
beside the field, and not in the place or the words it uses for an error, so an
author can tell at a glance what stops a publish and what does not.

## 20. A rule's own sentence

#### FORM-065

> A subschema's `x-grout.messages`, wherever present, **MUST** be a non-empty
> object whose every member is named `minLength`, `maxLength`, `format`,
> `minimum`, `maximum`, `exclusiveMinimum`, `exclusiveMaximum`, `multipleOf`,
> `enum`, `const`, `minItems`, `maxItems`, `uniqueItems`, `contains`,
> `minProperties`, `maxProperties`, `not`, `anyOf` or `oneOf` and holds a
> non-empty catalog key. A form schema's root **MUST NOT** carry it.

**Target:** widget

Rationale (non-normative): a host can say "add at least 2 items" on its own,
because the schema holds everything that sentence needs. It cannot say "mark one
option as correct". The schema only tells it that exactly one item must match
some shape, and what matching means is known to the widget alone. So a widget may
write the sentence, as a catalog key like every other string, beside the rule it
is about.

```json
"options": {
  "contains": { "properties": { "correct": { "const": true } }, "required": ["correct"] },
  "minContains": 1,
  "maxContains": 1,
  "x-grout": { "messages": { "contains": "quiz.options.oneCorrect" } }
}
```

`contains` speaks for `minContains` and `maxContains` as well, since the three are
one rule. `type`, `required` and `additionalProperties` are not in the list: a
value of the wrong kind, a missing value and a setting nobody declared mean the
same thing in every widget, and a host words them.

On a field, `messages` sits beside `label` and `field`. A rule inside a condition,
such as the one above under a `then`, is not a field and has no label, so there
its `x-grout` holds `messages` and nothing else. FORM-008 and FORM-010 still hold
for a property the form draws.

#### FORM-066

> A host **MUST** reject at install time a form schema in which
> `x-grout.messages` names a keyword that the subschema carrying it does not
> have.

**Target:** host

Rationale (non-normative): such a sentence would never be shown, and its author
would learn that from a confused colleague rather than from the install. The usual
cause is a sentence left behind when its rule was moved. FORM-046 says where the
refusal points: the member that names the missing keyword.

#### FORM-067

> A host that tells an author that a value breaks a rule for which
> `x-grout.messages` holds a key **SHOULD** show the string that key resolves to
> in place of a sentence of its own, once, against the value the rule's subschema
> applies to.

**Target:** host

Rationale (non-normative): a rule across a list is about the list. A validator
often reports it at each item that failed to match, and repeating that to an
author marks every item as wrong when none of them is. The sentence changes what
is said and never what is valid: FORM-005 keeps all of `x-grout` out of
validation, and two hosts that word a refusal differently still refuse the same
values.

## 21. A required field's default

#### FORM-068

> A host that creates a config for an author to edit, or opens one for editing
> with its migration chain complete, **MUST** write the `default` of each property that is listed in the `required`
> of the subschema that declares it, names a `default`, and is absent, at any
> depth the config already reaches and whether the `default` is written on the
> property or on a subschema it reaches through `$ref`.

**Target:** host

Rationale (non-normative): a validator reads `default` as a note and fills
nothing in, so a required property left absent is refused whatever its `default`
says. MIGRATE-040 leaves such a field out of what an author must supply, and
FORM-060 asks a widget to name a default so a checkbox is never unset. Both hold
only if something writes the value.

"At any depth the config already reaches" covers a group or a list item that
exists, including one the author has just added. It does not create a group or a
list that is absent, unless that group or list is itself required and names a
default. Settings whose chain did not complete are in an older shape than the
schema describes, so nothing is written into them. An optional property with a `default` stays absent, because
leaving it out is an author's choice and the widget already has to read its
absence. A value that is present is never replaced, and absence means what
MIGRATE-041 says it means. An author who clears such a field while editing has
made a choice, so the host refuses it at save like any other missing value and
does not put the default back under their hands.
