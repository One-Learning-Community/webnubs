# 12 — The authoring channel

**Specification:** Grout Interactive Content Protocol
**Version:** `0.10.0-draft` — **Draft**
**Requirement ID section prefix:** `AUTHORING`

A widget can describe most of its configuration as fields an authoring tool
already knows how to render. FORM-013 fixes twelve such names, and eleven of them
need no code from the widget at all. The twelfth is `custom`, and it exists for
the field an authoring tool cannot render because nobody has seen it before — a
hotspot placed on an image, a region drawn on a canvas, a sequence assembled by
dragging. This document specifies the contract for that field: what a custom
field is, where its element may come from, how its value moves, who owns the
chrome around it, and the closed set of services it may ask an authoring tool to
perform on its behalf.

A **custom field** is a custom element, shipped inside an
administrator-installed widget bundle, that renders exactly one field in an
authoring tool. It is not a widget. It never appears on a learner's page, it
receives no content envelope, and nothing in
[`01-element-contract.md`](./01-element-contract.md) applies to it except where a
requirement below cites it deliberately.

## What this document does not touch

**The runtime host service surface is closed at six by LIFECYCLE-016 in
[`01-element-contract.md`](./01-element-contract.md) §3, and nothing in this
document adds to it.** Not one of the requirements below is a service a widget
may obtain from a host at render time, and no host implementing this document
becomes obliged to offer a seventh runtime service. The count stays six.

That separation is the reason this document exists as its own normative surface
rather than as an extension of §3, and the reason is worth stating in full
because the alternative looks cheaper. Adding the authoring services to the
closed six would put them on every widget's nominal surface — a flashcard
rendering on a learner's page would carry, in its contract, a service that only
means anything inside an authoring tool, and an implementer reading LIFECYCLE-016
would find seven things to implement where six are actually required of them.
"Implement six things and you are done" is the sentence the element contract is
sold on, and it stops being true the first time a service is added for the
benefit of a tool the widget will never meet. Two surfaces, separately closed,
separately numbered, is the price of keeping it true.

## What this document reuses

The machinery underneath the authoring surface is the machinery of
[`10-host-channel.md`](./10-host-channel.md), unchanged. The discovery handshake
is CHANNEL-001 through CHANNEL-006. The capability declaration is CHANNEL-007's
frozen static export, read without instantiating anything. The grant is
CHANNEL-010 and CHANNEL-012 — a declaration is a ceiling rather than a floor, and
an undeclared name is bound to a thrower rather than omitted. The refusal is
CHANNEL-011, and the failure-code vocabulary is CHANNEL-016's closed five. Every
one of those is cited below rather than restated, because a security rule
restated in a second document is a security rule with two versions that will come
to disagree.

What is new here is a set of service *names* and the obligations that attach to
them. Nothing else.

The `AUTHORING` prefix belongs to this document alone, and an `AUTHORING`
identifier is permanent from the moment it is published. CONFORM-003 forbids
reusing, renumbering, or silently removing one, and §4.1 of
[`00-conformance.md`](./00-conformance.md) requires new identifiers to be
appended rather than inserted — so the numbers below are not in outline order and
are not expected to be. The requirement-block conventions are defined in the same
document.

## 1. Declaring a custom field

A subschema declares that it renders as a custom field by carrying
`x-grout.field` with the value `custom`, which FORM-010 and FORM-013 already
require of every field. That says a widget supplies the field. It does not say
which element renders it, and a form generator that has been told only "custom"
has been told nothing it can act on.

#### AUTHORING-001

> A subschema whose `x-grout.field` is `custom` **MUST** carry a string
> `x-grout.element` holding the tag name of the custom element that renders
> that field. A subschema whose `x-grout.field` is anything else **MUST NOT**
> carry `x-grout.element`.

**Target:** widget

Rationale (non-normative): beside the field type, because that is where a
translator, a schema reader, and a host implementer already look — FORM-006 makes
`x-grout` the one object holding every presentation annotation this
specification defines, and this is one more member of it rather than a new
convention. Co-location is also what keeps the two facts from drifting: a field
type that says `custom` and an element name recorded somewhere else can be edited
independently, and the failure appears as a field that renders nothing.

The deeper reason is that a second place a tag name may come from is a second
place a tag name may come from. §2 is the whole of this document's answer to
SCHEMA-02, and that answer is only checkable if there is exactly one member, on
exactly one object, that a host ever reads a field element's name out of.

## 2. Where an element tag may come from

This is the section the project's security posture rests on for the authoring
surface, and it is stated as three obligations rather than one because each fails
independently.

#### AUTHORING-002

> A host **MUST** resolve the element rendering a custom field only against a set
> of tag names fixed when the widget was installed.

**Target:** host

#### AUTHORING-003

> A host **MUST NOT** derive the element rendering a custom field from a URL, a
> module specifier, or any other value carried in content or in a form schema
> other than the tag name of AUTHORING-001.

**Target:** host

#### AUTHORING-004

> The set of tag names of AUTHORING-002 **MUST** be the `authoring.elements` of
> the installed widget's descriptor (MODULE-041), and the authoring module those
> names are supplied by **MUST** be covered by the install manifest's content
> hashes, verified on the terms INTEGRITY-001 and INTEGRITY-002 establish for a
> widget module.

**Target:** host

#### AUTHORING-005

> An element rendering a custom field **MUST** have been registered by the host,
> from the `customFields` export (MODULE-042) of the installed authoring module
> that the set of AUTHORING-002 came from, and by no other route. A host **MAY**
> register it under a name of its own choosing and render that name in place of
> the tag name of AUTHORING-001.

**Target:** host

Rationale (non-normative): SCHEMA-02 asks for something stronger than a blocked
path, and the difference is the whole argument of this section. A blocked path is
a check — a denylist of schemes, a validator on a URL field, a guard somewhere in
a loader — and a check is a thing that can be wrong, skipped in one of two code
paths, or relaxed by someone who has a reason. What these four requirements
describe instead is the *absence* of a path.

Read what a conformant host actually does with a custom field. It takes a string.
It looks that string up in a set it already holds. If the string is a member, it
creates an element with `document.createElement` and the name it just validated;
if it is not, nothing happens and §3 applies. There is no fetch in that sequence.
There is no dynamic `import()`. There is no URL anywhere, because no value in the
sequence is a URL and none of them is concatenated into one. The one import a host
does perform is of the installed authoring module, at an address the host itself
made from its install record, before any field is resolved; nothing a schema or
content carries reaches it. A reviewer
establishes the property by reading the code path end to end rather than by
tracing what a value could become, which is the difference between a security
argument that holds and one that holds until somebody adds a branch.

AUTHORING-004 and AUTHORING-005 close the two doors that would otherwise reopen
underneath it. Without AUTHORING-004 the set itself could be assembled from
something an author supplied, and the lookup would validate a name against a
list the attacker wrote. Without AUTHORING-005 the name could be a member of a
properly-derived set and still resolve to an element that some other party
registered under it first — the registry is global, the name is a string, and
MODULE-016 makes registration the host's job precisely so that there is one party
who can answer for what a tag name means on a page. A second registration route
is a second answer.

Note what this costs and what it does not. It costs a host the ability to render
a custom field for a widget that is not installed, which is not a capability
anybody asked for: a custom field is code, code arrives through a deliberate and
audited install of pinned and hashed bytes, and a field element that could arrive
any other way would collapse the separation between code and content that
LIFECYCLE-009 states for a widget's own configuration. It does not cost a widget
author anything at all. They ship an element class in their authoring module, list its
tag in their descriptor and name it in their schema.

The host's own name in AUTHORING-005 is what lets two pinned versions of one
widget be authored on one page: each version's class is registered once, under a
name the host derives, as MODULE-017 already requires of widget classes.

## 3. When the element never arrives

An installed bundle can resolve without the element a schema names ever becoming
defined — a build that dropped a file, a registration the host performed under a
different name, a schema published against a version of the bundle that has since
changed. The field cannot render. What happens next is specified, because the
plausible implementations of "cannot render" are a blank space and a stalled
form, and both are worse than an error.

#### AUTHORING-006

> If the element named under AUTHORING-001 is not defined within a bounded wait
> after the installed widget bundle has resolved, a host **MUST** render an error
> state naming both the field and the element tag.

**Target:** host

#### AUTHORING-007

> A host **MUST NOT** render an empty region in place of a custom field whose
> element is not defined.

**Target:** host

#### AUTHORING-008

> A host **MUST NOT** block the rendering of the rest of a form on a custom field
> whose element is not defined.

**Target:** host

#### AUTHORING-009

> An error state rendered under AUTHORING-006 **MUST** attribute the fault to the
> widget's packaging rather than to the content or to the person authoring it.

**Target:** host

Rationale (non-normative): four requirements for one situation, because the four
failures are unrelated to each other and an implementation reaches them
separately.

Naming both the field and the element tag is what makes the error actionable by
the only person who can act on it. "A field failed to load" sends an author to an
administrator with nothing; "the field `hotspots` expects the element
`acme-hotspot-picker`, which this widget did not register" sends an administrator
to a vendor with everything. This follows CHANNEL-005's discipline for the
incompatible-host notice exactly: name the artefacts, carry no stack, carry no
internal path, and address the person who can fix it.

The empty region is the failure this specification objects to most consistently,
and it is worth saying why it is prohibited rather than merely discouraged. A
blank space in a form is indistinguishable from a design decision. Nothing about
it says a field is missing; an author fills in the fields they can see, publishes
content that is missing a value nobody told them about, and the defect surfaces
weeks later as content that renders wrong. Refusing visibly beats degrading
invisibly, which is the same judgement CHANNEL-005 makes for the same reason.

The non-blocking requirement exists because the obvious implementation of a
bounded wait blocks. A host that awaits every custom field's registration before
rendering any of the form turns one vendor's packaging defect into an authoring
tool that will not open, and the field that failed is usually not the field the
author came to edit.

AUTHORING-009 is a copywriting obligation and is normative deliberately. A schema
that fails the meta-schema, a bundle that will not load, and an element that
never registers are administrator or vendor faults without exception — no
sequence of edits to content produces any of them. Telling an author their
content is broken when the widget is broken sends them to fix something they
cannot reach, and they will spend real time on it before anybody works out that
they cannot.

No number is fixed for the bounded wait, and the omission is deliberate on
A11Y-022's reasoning: a duration written here would be somebody's guess, it would
need a unit and a tie-breaking rule to be testable, and the property that
actually matters is that the wait is finite and fixed in advance rather than that
it is any particular length. A host that waits forever has not satisfied
AUTHORING-006, and that is the whole of what this requirement needs to decide.

## 4. Layout

#### AUTHORING-010

> A host **MUST NOT** impose sizing on a custom field's element beyond making it
> a block-level box occupying the full inline size available to it.

**Target:** host

Rationale (non-normative): the field sizes itself, and it is the only party that
can. A host that fixed a custom field's height would break the first field whose
label wraps to two lines in German, the first field that grows as an author adds
a hotspot, and every field an author zooms to 200% — and it would break them
invisibly, by clipping, because a fixed height clips rather than errors.

Block-level and full-inline-size is the minimum a host must impose rather than a
concession, because a custom element with no host styling is `display: inline`
and an inline box cannot lay out a field. Everything past that is the field's,
and nothing in this specification gives a host a mechanism to reach inside a
custom field's shadow root in any case.

## 5. The value moves synchronously

A field's own value is the highest-frequency thing on this surface. It changes
once per keystroke, and a form with conditionally visible fields re-evaluates its
own shape every time it does. That frequency is what fixes the mechanism.

#### AUTHORING-011

> A host **MUST** supply a custom field's current value to the element as a
> property.

**Target:** host

#### AUTHORING-012

> A custom field **MUST** report a change to its own value by dispatching an
> event of type `webnubs:field-change` carrying the new value.

**Target:** widget

#### AUTHORING-013

> A host and a custom field **MUST NOT** route a custom field's own value, or a
> change to it, over the authoring channel.

**Target:** host

Rationale (non-normative): property in, event out, and no promise anywhere in
between. The alternative — a field asking the host for its value and telling the
host about a change through a request/response service — puts a microtask between
a keystroke and the form's response to it, and the observable result is a
conditionally visible field that appears a frame after the value that reveals it.
An author sees the form flicker under their hands as they type. This project's
locked plan forbids conditional fields being asynchronous round trips for exactly
that reason, and AUTHORING-013 is what makes the prohibition structural rather
than a performance note somebody may decide they can afford to ignore.

The event type is named rather than left to each implementation, on CHANNEL-001's
reasoning: an unnamed event is not a contract, and two conformant implementations
can miss each other entirely while both satisfying every other requirement here.
The colon is a namespace rather than decoration, and it matches `webnubs:host`
— the reserved element tag prefix of MODULE-013 uses a hyphen and cannot collide
with a colon, so the whole protocol's event vocabulary sits under one prefix that
nothing else can be mistaken for.

Note what this does not decide. Whether the event bubbles, whether it is
composed, and what else its `detail` carries are not fixed here, because a host
listens on the element it created and needs neither. What is fixed is the type
and the fact that the new value is on the event, which is the pair a host and a
field must agree on to work at all.

## 6. Siblings are a property, and that is a disclosure

#### AUTHORING-014

> A host **MUST** supply the values of a custom field's sibling fields to the
> element as a property.

**Target:** host

#### AUTHORING-015

> A host **MUST NOT** treat a custom field's visibility of its sibling field
> values as gated by that field's authoring capability declaration.

**Target:** host

Rationale (non-normative): AUTHORING-014 follows from §5 — a field that has to
ask for a sibling's value has reintroduced the round trip AUTHORING-013 exists to
remove, one level out. A field whose presentation depends on what an author typed
into the field above it is the ordinary case, not an exotic one, and it has to
resolve in the same task.

AUTHORING-015 is the consequence, and it is written down rather than left to be
inferred because the inference an administrator would otherwise draw is wrong in
the direction that matters. Because siblings arrive as a property, a custom field
sees the sibling set whether it needs it or not, and whether it declared anything
or not. There is no version of the property push that shows a field only what it
asked for; the host sets a property, and the field is on the other side of it.

So the authoring capability declaration of §8 describes what a field can **do** —
the asynchronous work it may ask a host to perform on its behalf — and it does
not describe what a field can **see**. An administrator reading a declaration
with no capabilities in it should not conclude the field is blind to the rest of
the form, because it is not. That sentence is the whole of AUTHORING-015's value,
and a declaration that quietly implied otherwise would be worse than no
declaration: it would be an audit artefact that answers a question it was never
asked, confidently and wrongly.

The disclosure is accepted rather than mitigated, and the reasoning is on the
record. A field's siblings are content in the same document, authored by the same
person, in the same authoring session, and the field's own code arrived through
the same audited install as the widget it belongs to. What closing the disclosure
would cost is the synchronous value contract, which is not a trade this
specification is willing to make for a boundary that is not a trust boundary.

#### AUTHORING-032

> A host **MUST** supply the whole current configuration of the widget a custom
> field belongs to, as the form holds it, to the element as a property named
> `config`, and the field's own location in that configuration, as a JSON
> Pointer, as a property named `path`.

**Target:** host

#### AUTHORING-033

> A custom field **MUST NOT** change the `config` value it is given. It reports a
> change to its own value under AUTHORING-012 and changes nothing else.

**Target:** widget

Rationale (non-normative): AUTHORING-032 is the same disclosure one step wider,
and it was added because siblings turned out not to be enough. A field inside
one item of a repeated group has that item's other fields as its siblings and
nothing else, so a control that places one region on an image could see neither
the image, which is a field of the widget, nor the other regions. Everything
said above about siblings holds for the whole configuration: it is the same
document, by the same author, and the field's code came through the same
install. `path` is what lets one element class serve every item of a repeat and
still know which item it is. AUTHORING-033 keeps the value contract of §5 the
only way anything changes: a field that wrote into `config` would be changing
fields whose verdicts and chrome the host owns, behind the host's back.

## 7. The host owns every verdict

#### AUTHORING-016

> A host **MUST** derive a custom field's validity from that field's own
> subschema, using the same validation it applies to a built-in field.

**Target:** host

#### AUTHORING-017

> A custom field **MUST NOT** be the source of a validity verdict for its own
> value.

**Target:** widget

Rationale (non-normative): one source of validation truth. FORM-026 requires a
host to produce the same verdict for a given value, subschema, and content
envelope at author time and when it accepts the content, and a custom field that
decided its own validity would be a second engine with a second opinion, running
on exactly one of those two sides. Whatever it decided at author time, the
acceptance check would never reproduce — because it has the subschema and does
not have the field.

The failure this prevents is specific and it is the friendly-looking one. A field
author who knows their domain writes a check the schema does not express, the
studio shows the author an error, the author fixes it, and everything appears to
work. Then content arrives at the renderer having never passed through that
field, from an import, a migration, or a hand edit, and the check that the author
was told was a rule turns out to have been advice from one editor. FORM-016
already forbids a widget rendering its own validation error for a field; this is
the same boundary drawn one step earlier, at the verdict rather than at the
chrome.

**The following is non-normative.** The rule field authors most often reach for
bespoke logic on is a rule the schema already expresses. "An item cannot be saved
without a label" is a `required` declaration on the array item's subschema — not
field logic, not a check inside the element, and not a message the field emits.
Written that way it is enforced at author time by the host, at render time by the
same validation, at install time by the meta-schema that checked the schema is
well-formed, and by any conformant 2020-12 validator an implementer in another
language already has. Written as field logic it is enforced in one editor.

## 8. Chrome across the shadow boundary

A custom field renders inside an open shadow root. The host renders the label,
the description, and the error around it, because FORM-015 makes that the host's
job for every field. Those two facts together produce the one genuinely hard
problem on this surface: the visible chrome and the control it describes are in
different node trees, and A11Y-001 forbids the association that would ordinarily
join them.

A11Y-002 supplies the substitution — the host passes the text across as a
string-valued property, and the field applies it to its own internal control
inside its own root, where the association resolves. The three requirements below
are what that costs a host, and each is written separately because each fails
independently and silently.

#### AUTHORING-018

> A host **MUST** mark its own visible chrome for a custom field as hidden from
> assistive technology.

**Target:** host

#### AUTHORING-019

> A host **MUST NOT** set a label reference or description reference attribute on
> a custom field's element.

**Target:** host

#### AUTHORING-020

> A host **MUST** render its own indication that a custom field's value is
> invalid on the host's own wrapper for that field, rather than relying on the
> field reflecting invalidity inside its own root.

**Target:** host

Rationale (non-normative): one visual presentation, one accessible presentation.

AUTHORING-018 is what stops the two from doubling. The host's label is on screen
and the field has applied the same string to its own control, so without the
hiding a screen reader user meets the label twice — once as an orphan text node
associated with nothing, and once as the control's accessible name. Omit it in
the other direction, by hiding nothing and passing nothing, and the result is the
silent failure A11Y-001's rationale describes exactly: a visible label that
labels nothing, and a control with no accessible name, on a page where nothing
reports an error and nothing looks wrong.

AUTHORING-019 forbids the fix a host implementer reaches for first, and it is
worth being precise about why, because the obvious objection is correct as far as
it goes. Pointing `aria-labelledby` at the host's own label element and
`aria-describedby` at the host's own description is legal — both live in the
host's tree, the IDREF resolves, and A11Y-001 is not violated. It is still wrong
for two reasons that have nothing to do with the shadow boundary. It names the
custom element host, which is a wrapper and not a control, so the accessible name
lands on something a user cannot operate. And it competes with the association
the field made inside its own root under A11Y-002, leaving two names for one
field with no specified precedence between them. A11Y-003 already forbids the
mirror-image mistake on the widget's side; this closes the host's.

AUTHORING-020 is the honest reading of "the host owns the error chrome" in a
situation where the host cannot reach inside the box. A host cannot paint into
another party's shadow root — it has no selector that crosses, and this
specification gives it no mechanism and deliberately requires no `::part()` to
exist. So the invalid indication is drawn where the host does own the pixels: on
its own wrapper, alongside the error text FORM-015 already makes its
responsibility.

**The following is non-normative, and records what AUTHORING-020 does not
achieve.** A custom field is free to paint itself as valid inside its own root
while the host's wrapper says otherwise. The host cannot see that it has happened
and cannot prevent it, because seeing it would mean inspecting a third party's
rendering and preventing it would mean controlling it. Neither is available and
neither is worth pretending to. What remains true is that the host's wrapper and
the publish gate are the authoritative surfaces: the wrapper carries the
indication a host is answerable for, and MIGRATE-044 refuses to publish while a
field needs attention regardless of what any field painted. A field that lies
about its own validity produces a confusing screen and does not produce published
content that skipped a check. That bound is the guarantee, and it is stated here
so an implementer does not infer a stronger one.

## 9. What a field is given rather than allowed to find out

#### AUTHORING-021

> A host **MUST** supply the active locale, the reduced-motion preference, and
> the contrast preference to a custom field's element as properties.

**Target:** host

#### AUTHORING-022

> A custom field **MUST NOT** determine the active locale, the reduced-motion
> preference, or the contrast preference by reading its own environment,
> including by querying a user preference media feature or by reading a language
> attribute from the document.

**Target:** widget

Rationale (non-normative): pushed, not pulled, and this is A11Y-010, A11Y-011 and
A11Y-012 applied to a new element rather than a second rule invented for it. The
reasoning transfers unchanged and is not restated: the document around an
embedded authoring tool belongs to whoever embedded it, its language attribute
describes that system's interface rather than the content being authored, and
the host is the only party that knows which locale and which preferences the
person at the keyboard actually chose.

The locale specifically is what a field resolves its own catalog keys against
under FORM-030 and FORM-031, so a field reading a locale from the document would
resolve a different catalog from the one the host resolved the surrounding
chrome's keys against — producing a form half in one language and half in
another, with nothing anywhere reporting a fault.

#### AUTHORING-023

> A host moving focus to a custom field **MUST** call the element's `focus`
> method and honour its boolean return, placing focus on the host's own wrapper
> for that field when the return is `false`.

**Target:** host

Rationale (non-normative): FOCUS-001 fixes the signature — no arguments,
synchronous, and `true` if and only if the call moved focus into the element —
and FOCUS-003 fixes what a caller does with `false`, which is to move on to the
next candidate. This requirement says what the next candidate is when the caller
is an authoring tool: the host's own wrapper, which is a real element in the
host's tree that focus can land on and from which a keyboard user can continue.

The obligation is written rather than left to FOCUS-003 because "move on" is
under-specified when there is nowhere obvious to move on to. A host that dropped
the focus move entirely would leave a keyboard user who followed a link from a
publish refusal exactly where they were, with no signal that anything happened —
which is the same silent nothing A11Y-015 rejects at the end of an option list,
reached by a different route.

## 10. Declaring what a field calls

Everything in §5 through §9 is a property or an event, and none of it is a
service. What is left — the work a custom field genuinely cannot do for itself,
and cannot do synchronously — is what the authoring channel carries, and a field
says which of it it uses before it runs.

#### AUTHORING-024

> A custom field **MUST** declare the authoring services it calls through a
> frozen static export on its element class, readable without instantiating the
> element.

**Target:** widget

Rationale (non-normative): the mechanism is CHANNEL-007's, unchanged, and it is
reused rather than reinvented so that the property it buys is the same property.
A static export is read by the administrator auditing an install, by the host at
connect time, and by the conformance suite, and none of those three has to run
the field to read it — so all three read the same array, and a declaration cannot
differ between the audit and the run.

Readable without instantiation is also what lets a host refuse a field that never
calls a connect function at all. A hand-written custom field — the field this
project's neutrality constraint exists to make possible — may never construct the
grant object CHANNEL-010 describes, and a host that enforced capabilities only
through that object would enforce nothing against precisely the implementer whose
independence is the point. The declaration is enforceable because it is data,
sitting on the class, before anything has been constructed.

## 11. The closed authoring service set

#### AUTHORING-025

> The set of authoring services a custom field may declare and call **MUST** have
> exactly one member, named `pickAsset`.

**Target:** specification

#### AUTHORING-026

> A host **MUST** refuse a custom field's declaration that names any service
> other than `pickAsset`.

**Target:** host

#### AUTHORING-027

> A service added to the set of AUTHORING-025 **MUST** be published as a minor
> revision of this specification.

**Target:** specification

Rationale (non-normative): one, and the absences are the interesting part.

Sibling values are not here. They are a property under AUTHORING-014, settled in
§6, and routing them through a service would put the round trip back into a
keystroke. Validation is not here. The host owns every verdict under
AUTHORING-016, so there is nothing for a field to ask — the answer is computed
from the field's own subschema by a party that already has it. The active locale
is not here, and neither are the motion and contrast preferences. All three are
pushed under AUTHORING-021, on A11Y-010 through A11Y-012's reasoning, and a
service returning them would be a second source for a fact the host already
delivered.

What survives that is asynchronous authoring work a field cannot perform itself,
and this phase has exactly one firm example of it: choosing an asset. That is a
dialogue with a media library, a permissions model, and a person, none of which
a field element has or should have.

One rather than several is a deliberate low guess, and the asymmetry that
justifies it is worth stating. A service in this set is a service **every**
conformant host must implement — AUTHORING-025 closes the set, and CHANNEL-012
makes a declaration a ceiling rather than a floor, so there is no partial grant
and no capability negotiation in which a host may decline. Guessing high
therefore imposes real work on every implementer for a member nobody has needed
yet, and the work cannot be withdrawn once published, because CONFORM-003 makes
the identifier permanent. Guessing low costs a specification minor, later, once
somebody has an actual field that needs one. The canvas-style field this project
expects to build in a later phase is the real test of that judgement and may well
justify a second member; AUTHORING-027 is the door it walks through, and it is
the same door LIFECYCLE-017 holds open for the runtime surface.

## 12. What `pickAsset` does

#### AUTHORING-028

> A host granting `pickAsset` **MUST** resolve the call with either an object
> describing the chosen asset, whose `src` is an absolute URL with the `https`
> scheme and whose other members, if any, are members FORM-064 names, or an
> indication that the person cancelled without choosing one.

**Target:** host

#### AUTHORING-029

> A host resolving a `pickAsset` call with an asset **MUST** record an entry in
> the content envelope's `metadata.assets` whose `source`, as ENVELOPE-030
> requires, equals that asset's `src`.

**Target:** host

Rationale (non-normative): the return shape is fixed at two outcomes because
cancellation is the common one and it is not a failure. A person opening an asset
picker and closing it again has done nothing wrong, and a picker that reported
that as an error would hand a field a failure code to branch on for the ordinary
case. It is also, deliberately, not a rejection: CHANNEL-015 forbids a service
call rejecting or throwing at all, and cancellation is exactly the case a
developer would otherwise expect an `AbortError` for.

The answer is the asset and not only its address, because the media library
answering is the party that knows the rest: the words that describe an image, a
recording's transcript, a video's caption files. A host returns whichever of
FORM-064's members it holds. A field that declares fewer keeps the ones it
declares, and an author may change any of them afterwards: what a library says
about an image is a starting point, and the right words depend on why the image
is on this page.

AUTHORING-029 is the requirement that makes the picker usable rather than merely
present. FORM-024 requires the `src` of an `asset-ref` field value to be an
absolute `https` URL, and FORM-025 requires a host to **reject** such a value when
`metadata.assets` carries no entry attributing it. So a picker that returned a
URL and recorded nothing would hand an author a value the validator refuses the
moment they blur the field — an authoring tool that offers a button whose only
effect is to produce an error is worse than an authoring tool with no button. The
attribution is recorded by the party performing the pick, at the moment of the
pick, when the media library that knows the asset's provenance is the thing
answering. Nobody else is in a position to supply it, and asking the author to
type it afterwards is how §9 of
[`02-content-envelope.md`](./02-content-envelope.md) would have stayed
aspirational.

The `https` scheme is pinned on both halves of that join for the reason
ENVELOPE-030's own rationale gives: an attribution entry that could name a
`data:` or `javascript:` asset could satisfy the cross-check by matching a
reference that had no business being in the document.

## 13. Refusal

#### AUTHORING-030

> A host **MUST** refuse a custom field's call naming an authoring service that
> field did not declare, through the refusal mechanism CHANNEL-011 and
> CHANNEL-016 establish.

**Target:** host

#### AUTHORING-031

> A host's refusal under AUTHORING-030 **MUST NOT** be a silent no-op.

**Target:** host

Rationale (non-normative): the mechanism is cited rather than restated, and the
failure-code vocabulary of CHANNEL-016 is not repeated here — a refusal resolves
to `{ok: false, code: 'refused'}`, which is what that requirement already fixes,
and a second copy of a closed set is a second copy that will drift.

AUTHORING-031 is the half worth writing down, because the tempting implementation
of a refusal is to do nothing. A host that returns silently has produced a field
whose picker button appears to work and never opens anything, and the field
author debugging it has no signal at all — not an error, not a code, not a name.
CHANNEL-010's reasoning applies unchanged: an undeclared call is a programming
mistake in the field, discoverable before the field is ever installed, and the
person who can fix it is reading their own call site. A refusal that names itself
sends them to the one line that fixes it. A silence sends them everywhere else
first.
