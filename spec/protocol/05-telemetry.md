# 05 — Telemetry

**Specification:** Grout Interactive Content Protocol
**Version:** `0.10.0-draft` — **Draft**
**Requirement ID section prefix:** `TELEMETRY`

This document specifies what a widget may say about what a learner did: a closed
set of five events, their payloads, the order they arrive in, and the one place
anything not specified here is allowed to travel.

Read [`00-conformance.md`](./00-conformance.md) first. It defines the two
conformance targets, the requirement-block markup used below, and the identifier
scheme.

## 1. The neutrality test (non-normative)

This vocabulary is specified **without reference to the concepts, field names, or
data model of any existing learning-record system**. Nothing below is a renaming
of a term from one. That is a deliberate design constraint and it is written into
this document rather than kept in a planning note, because it is the kind of
constraint that decays silently: the first requirement that borrows an outside
term reads perfectly well, and by the fifth the vocabulary is a facade over
somebody else's model with our labels on it.

The test the vocabulary had to pass, and has to keep passing, is this: **can the
event set be read end to end without encountering a concept borrowed from a
learning-record vendor?** A reviewer who finds one has found a defect in this
document, not a convenience.

Mapping these events onto any particular reporting system is an **adapter's**
job, and it is permanently an adapter's job. An adapter may need to invent
values, collapse dimensions, or discard detail to satisfy the system it targets.
All of that loss belongs on the adapter's side of the boundary. None of it may be
pushed back into this vocabulary to make some adapter's mapping shorter, because
the adapter that gets shorter is one adapter and the vocabulary is every adapter.

## 2. The vocabulary is closed

There are exactly five events. The set is closed, and the recording operation
takes a discriminated union rather than a free-form name, because a name
parameter is how a vocabulary stops being a vocabulary: one widget emits
`question.answered`, another `answeredQuestion`, and every dashboard built on
either is now built on a coincidence.

| Verb | Payload | Says |
|---|---|---|
| `attempt.started` | `{}` | A new attempt has begun |
| `item.responded` | `{ itemId, itemKind, response, judgement?, weight? }` | The learner answered one item |
| `result.scored` | `{ score, complete }` | The widget's current result of record, its completion state, or both |
| `progress.changed` | `{ progress }` | The learner advanced through content that has no score |
| `result.unscored` | `{}` | The widget's result of record is final and no score for it is derivable |

Every event has the same three top-level properties: `verb`, `payload`, and an
optional `extensions` (§9). Nothing else.

#### TELEMETRY-001

> A widget **MUST NOT** emit a telemetry event whose `verb` is not one of
> `attempt.started`, `item.responded`, `result.scored`, `progress.changed`, or
> `result.unscored`.

**Target:** widget

#### TELEMETRY-002

> The host-service operation that records a telemetry event **MUST** accept a
> discriminated union of the five event shapes defined in this document,
> discriminated on the `verb` property.

**Target:** host

Rationale (non-normative): the union is the mechanism, and the alternative — a
recording call taking a name as an ordinary string — is the anti-pattern this
requirement exists to forbid. With a union, an unenumerated verb fails to
typecheck in a typed implementation and fails schema validation in every
implementation. With a string parameter it reaches the dashboard, where it is
indistinguishable from a verb nobody has built a report for yet.

#### TELEMETRY-003

> A host **MUST NOT** record a telemetry event whose `verb` is not one of the
> verbs enumerated in `TELEMETRY-001`.

**Target:** host

#### TELEMETRY-004

> A verb added to the enumeration in `TELEMETRY-001` **MUST** be introduced by a
> minor version increment of this specification.

**Target:** specification

### 2.1 How to ask for another verb (non-normative)

A closed set with no documented way to extend it does not stay closed; it
produces private forks. So: open an issue against this specification describing
the learner behaviour the enumerated verbs cannot express, a concrete widget that
needs it, and the payload you propose. A verb is added when at least two
independent widget authors need the same one and no combination of the existing
set expresses it — a spec minor per `TELEMETRY-004`, never a patch. If the answer
is no, the namespaced extension envelope in §9 is the supported way to carry the
data in the meantime, and it is deliberately less convenient than a real verb.

That bar has been cleared once, and §3.5 is what it produced. The record of it
is kept in this paragraph rather than in a changelog, because a bar is only
credible if the one occasion somebody met it is visible from the sentence that
sets it.

## 3. The five events

### 3.1 `attempt.started`

#### TELEMETRY-005

> The `payload` of an `attempt.started` event **MUST** be an empty object.

**Target:** widget

#### TELEMETRY-006

> A widget **MUST** emit exactly one `attempt.started` event when a new attempt
> at its content begins.

**Target:** widget

#### TELEMETRY-007

> A widget **MUST NOT** emit an `attempt.started` event on the grounds that its
> element was connected to the document.

**Target:** widget

Rationale (non-normative): connection and attempt start are different facts, and
conflating them is the most likely implementation mistake in this whole document.
An element is connected when it is rendered, which happens on a page reload, on a
scroll into view under a lazy renderer, and on any DOM move. An attempt begins
when the learner starts working. A widget restoring saved state has connected and
has not started a new attempt; treating those as the same event inflates every
attempt count in every report built on this stream, and the inflation is
invisible because nothing failed.

### 3.2 `item.responded`

This is where per-item detail lives: one event per item the learner answered,
carrying what they did and — if the widget knows — how it was judged.

#### TELEMETRY-008

> The `payload` of an `item.responded` event **MUST** carry `itemId`, a non-empty
> string identifying the item within the widget; `itemKind`; and `response`.

**Target:** widget

#### TELEMETRY-009

> `itemKind` **MUST** be one of `choice`, `text-entry`, `numeric`, `matching`,
> `ordering`, `rating`, or `other`.

**Target:** widget

Rationale (non-normative): the kinds describe the *shape of the interaction*, not
a widget type and not a question type from any product's catalogue. `other` is in
the set deliberately. A closed enumeration with no escape hatch turns every
unanticipated interaction into a request for a spec minor, and the widget author
who cannot wait ships `choice` for something that is not a choice — which is a
worse outcome than an honest `other`, because it is wrong rather than merely
vague. `other` is the pressure-release valve that keeps the other six honest.

#### TELEMETRY-010

> Where `judgement` is present, its value **MUST** be one of `correct`,
> `incorrect`, `partial`, or `unjudged`.

**Target:** widget

#### TELEMETRY-011

> A widget emitting `item.responded` for a response it has not graded **MUST**
> either omit `judgement` or set it to `unjudged`.

**Target:** widget

Rationale (non-normative): `unjudged` exists so that "the learner answered and
nothing graded it" is representable without a null convention invented locally by
each widget. It is a different fact from `incorrect`, and a report that cannot
tell them apart is a report that marks every ungraded free-text answer wrong.

#### TELEMETRY-012

> Where `weight` is present, its value **MUST** be a number greater than or equal
> to zero.

**Target:** widget

Rationale (non-normative): `weight` is the item's relative contribution within
the widget, for widgets whose items do not count equally. It is not a score and
not a percentage, and it has no defined upper bound because the only thing that
gives a weight meaning is the other weights in the same widget.

### 3.3 `result.scored`

`score` is the widget's **result of record** at the moment of emission. It is not
the isolated outcome of the attempt that triggered the event. Where a widget
retains a result across attempts under a policy its content configures — keep the
best, keep the most recent, or any other — the retained value is what this field
carries, so a host's record follows that policy without the host, the adapter, or
the target system knowing a policy exists. Where a widget retains nothing, the
attempt's outcome and the result of record are the same number, and the
distinction costs such a widget nothing to honour.

This vocabulary carries no per-attempt score history, and the omission is
deliberate rather than pending. A host that needs to distinguish "this attempt
scored 0" from "the learner's record is 1 and their most recent attempt was
worse" needs a verb this vocabulary does not have. Adding one is a specification
minor, not a reading of this one.

#### TELEMETRY-013

> The `payload` of a `result.scored` event **MUST** carry `score`, a number
> between 0 and 1 inclusive, and `complete`, a boolean.

**Target:** widget

#### TELEMETRY-014

> A host **MUST** treat `score` and `complete` as independent dimensions.

**Target:** host

#### TELEMETRY-015

> A host **MUST NOT** collapse `score` and `complete` into a single status value
> anywhere in the neutral event stream.

**Target:** host

Rationale (non-normative): the four combinations are all real and all different.
Complete and scored 1 is a finished widget whose result of record is full marks.
Complete and scored 0 is a finished widget whose result of record is none.
Incomplete and scored 0.6 is a learner still working whose result so far is a
reasonable one. Incomplete and scored 0 is a learner who has not scored anything
yet — which is not the same as failing, and any projection onto one axis says it
is. The projection is lossy in one direction only: two independent dimensions can
always produce a single status, and a single status can never recover the two.

#### TELEMETRY-016

> An adapter **MAY** project `score` and `complete` onto a single status value
> defined by the system it targets.

**Target:** host

Rationale (non-normative): this permission is the other half of `TELEMETRY-015`,
and it is why that requirement costs nothing. Reporting systems that want one
status value exist and are not going away. The projection is legitimate; it is
just the adapter's, made at the last possible moment, against a target that is
known.

#### TELEMETRY-017

> A `result.scored` payload **MUST NOT** carry a raw score, a maximum score, a
> scaled score, or a success flag.

**Target:** widget

Rationale (non-normative): all four are derivable by an adapter that knows both
the normalised score and the target system's conventions, and none is derivable
in the other direction without knowing a maximum this vocabulary deliberately
does not carry. Putting them in the event moves a target-specific decision into
the neutral surface and asks every widget author to make it.

### 3.4 `progress.changed`

#### TELEMETRY-018

> The `payload` of a `progress.changed` event **MUST** carry `progress`, a number
> between 0 and 1 inclusive.

**Target:** widget

#### TELEMETRY-019

> A widget reporting advancement through content that has no score **SHOULD**
> emit `progress.changed` rather than `result.scored`.

**Target:** widget

Rationale (non-normative): plenty of content has progress and no score — a
walkthrough, a sequence of explanatory panels, a video with checkpoints.
Reporting that as a score forces a number that means nothing onto a dimension
where every consumer will read it as attainment.

### 3.5 `result.unscored`

Three widget authors reached this verb independently and from three directions: one
reporting advancement through content that has no score, which could therefore never
say it had finished; one asking a learner for an opinion, which has no correct answer
to score; and one holding a written response whose correctness a person decides,
sometimes days later and sometimes never. Each was built before this section existed,
and each arrived at the same missing thing — an attempt that is over and has no score.

`result.unscored` carries the same result of record §3.3 defines. What differs is that
no number for it is derivable, and this event says so rather than supplying one.

#### TELEMETRY-036

> The `payload` of a `result.unscored` event **MUST** be an empty object.

**Target:** widget

Rationale (non-normative): the verb is the whole message, as it is for
`attempt.started`. A completion boolean was the obvious alternative and is deliberately
not here, because its false value would say "there is a result of record, it has no
score, and the work is not finished" — which is what `progress.changed` already says
under `TELEMETRY-019`. Two spellings of one fact hand every reader a choice for no gain,
which is the objection `TELEMETRY-017`'s rationale makes about optionality in the
neighbouring payload. An empty payload also settles the authority question before
anyone has to ask it: two of these events assert the same thing, so the last-one-wins
rule in §6 has nothing to arbitrate between them and the no-de-duplication rule stays
intact.

Absence is not a collapse. `TELEMETRY-014` and `TELEMETRY-015` keep score and
completion apart, and this event keeps them apart in the one remaining way: it reports
that the result is final and that there is no score, rather than reporting a zero no
consumer can tell from an earned one.

#### TELEMETRY-037

> Except where `TELEMETRY-028` applies, a widget whose result of record is final and for
> which no score is derivable **MUST** emit `result.unscored` rather than
> `result.scored`.

**Target:** widget

Rationale (non-normative): without this the widget has two moves and both are wrong. It
can emit the only shape that says "finished" — a zero score with the completion flag set
— and an adapter projecting that zero against a pass threshold writes a failure into a
gradebook, so a learner who answered an opinion survey, or whose written answer nobody
has read yet, is recorded as having failed it. Or it can emit nothing, which leaves the
attempt open permanently and makes finished work indistinguishable from abandoned work.
The first is a false record, the second is a missing one, and this requirement removes
the choice by giving the widget something true to say.

The carve-out is the empty attempt. `TELEMETRY-028` fixes what a widget emits when its
attempt ends with no item responded to — a zero score, not complete — and that stays the
answer there, because an attempt nobody worked on is not a final result with an
underivable score; it is a result that is zero and says so. Naming the interaction costs
one clause, and the alternative is two requirements that appear to reach the same case
with each implementer deciding privately which of them wins.

#### TELEMETRY-038

> A widget **MUST NOT** emit both a `result.scored` and a `result.unscored` event within
> one attempt.

**Target:** widget

Rationale (non-normative): a widget emitting both has told the host two different things
about one result of record, and nothing in this document says which is the answer. §6
makes the most recent `result.scored` authoritative within its own kind; it deliberately
does not arbitrate across kinds, because these two events are not two values of one
thing. A widget either derived a score for this attempt or it did not, and that is a
fact about the widget rather than a state it passes through.

#### TELEMETRY-039

> An adapter **MAY** project a `result.unscored` event onto a status value defined by the
> system it targets.

**Target:** host

Rationale (non-normative): the counterpart of `TELEMETRY-016`, and it is here for the
same reason. Reporting systems that want one status value are not going away, and some
of them have a member meaning "finished, no verdict" that fits this event exactly. Some
do not, and an adapter targeting one of those has a lossy projection to make against a
target it knows — which is the permission this grants, at the place that decision
belongs.

What no party may do is invent the missing number. `TELEMETRY-029` already forbids a
host synthesising a `result.scored` for an attempt in which the widget emitted none, and
a widget that emitted `result.unscored` emitted none, so that prohibition reaches this
case as written and needs no restatement here. An adapter that reads a zero where this
vocabulary said there was no score has manufactured a learner's result, which is the
failure the whole of §3.3 is arranged to prevent.

## 4. A widget does not know where it is

#### TELEMETRY-020

> A widget **MUST NOT** include its parent, its container, its ancestry, or its
> position in a telemetry event or in an event payload.

**Target:** widget

#### TELEMETRY-021

> A host **MUST** derive the context of a telemetry event — which content
> instance and which widget it came from — from the origin of the event.

**Target:** host

Rationale (non-normative): a widget author cannot get this wrong if the field
does not exist. The host already knows the answer with certainty, because it
instantiated the widget; the widget only ever knows it by guessing at the DOM
around it, which is a guess that goes stale the moment the content is
re-arranged. Keeping context out of the payload is also what lets the same widget
be moved between containers with no change to it at all.

## 5. Identity stays with the host

#### TELEMETRY-022

> A widget-emitted telemetry event and its payload **MUST NOT** carry
> learner-identifying data, including a learner's name, an account identifier, an
> email address, or any free-text property intended to carry one.

**Target:** widget

#### TELEMETRY-023

> A host **MUST** join learner identity to a telemetry event on the host side,
> from the enclosing attempt it already knows.

**Target:** host

Rationale (non-normative): the neutral event stream crosses an adapter boundary
into systems the widget author has never seen and cannot audit. A widget that
helpfully attaches a learner name has made a data-protection decision on behalf
of every deployment that ever installs it, and made it once, permanently, in a
pinned immutable module. The host is where that decision belongs, because the
host is the party with a relationship to the learner. This prohibition also has a
mechanical form: the event schema sets `additionalProperties: false` in every
branch, so a payload carrying an extra name-shaped property fails validation
rather than travelling.

## 6. Repeats and duplicates

#### TELEMETRY-024

> A host **MUST** record two identical telemetry events emitted in sequence by
> one widget as two events.

**Target:** host

#### TELEMETRY-025

> A host **MUST NOT** de-duplicate telemetry events.

**Target:** host

Rationale (non-normative): de-duplication looks like tidiness and is data loss. A
learner who answers the same item the same way twice has done something a report
may legitimately care about — a second attempt, a hesitation, a rapid re-submit —
and the events are identical precisely because the vocabulary carries no
timestamp and no sequence number to tell them apart. Silent de-duplication makes
that behaviour unreconstructable after the fact, and nothing in the record shows
that anything was dropped.

#### TELEMETRY-026

> Where a widget emits more than one `result.scored` event within one attempt,
> the most recently emitted such event **MUST** be treated as authoritative for
> that widget.

**Target:** host

#### TELEMETRY-027

> A host **MUST NOT** merge the payloads of two `result.scored` events emitted by
> one widget.

**Target:** host

Rationale (non-normative): "they merge" and "the last one wins" are different
answers, and an implementer given neither will pick one. Both requirements are
stated because either alone leaves the other open: last-wins without the
no-merging rule still permits an implementation to carry `complete: true` forward
from an earlier event into a later payload that said `false`. The scored event
describes the widget's whole result, not a delta, so the most recent one is the
answer and the earlier ones are history.

## 7. An attempt with no responses

#### TELEMETRY-028

> A widget whose attempt ends with no `item.responded` event having been emitted
> **MUST** emit a `result.scored` event with `score` 0 and `complete` false.

**Target:** widget

#### TELEMETRY-029

> A host **MUST NOT** synthesise a `result.scored` event for an attempt in which
> the widget emitted none.

**Target:** host

Rationale (non-normative): the empty attempt is the case implementations
disagree about, so it is specified rather than left to the widget. A learner who
opened the content and did nothing has a result — zero, incomplete — and that is
a different record from a learner who never opened it at all, which produces no
events. Leaving the widget to choose gives three behaviours in the wild: no
event, `complete: true` with a zero score, and a zero score with no completion
flag at all. The first makes "opened but did nothing" invisible; the second marks
an untouched attempt finished. `TELEMETRY-029` is the matching half: a host that
manufactures the missing event to be helpful has invented learner activity, which
is worse than the gap it was patching.

## 8. Ordering

#### TELEMETRY-030

> Telemetry events emitted by one widget **MUST** be delivered to an adapter in
> the order that widget emitted them.

**Target:** host

#### TELEMETRY-031

> An adapter **MUST NOT** depend on the relative ordering of telemetry events
> emitted by different widgets.

**Target:** host

Rationale (non-normative): cross-widget delivery ordering is **explicitly not
specified**, and that is a guarantee about the guarantee rather than an omission.
Per-widget order is cheap to provide and load-bearing — `attempt.started` before
the responses, the authoritative `result.scored` last. Ordering across widgets on
one page is not cheap: widgets are independent, may be lazily instantiated, and
under an out-of-process transport their events cross a channel boundary with no
common clock. Saying which ordering holds and which does not is more useful than
promising both, which would be a lie, or neither, which would make the
authoritative-score rule in §6 unimplementable.

## 9. Extensions

Anything this specification does not define travels in one place, under a
namespace, and is dropped unless somebody asked for it.

#### TELEMETRY-032

> Data not defined by this specification **MUST** be carried in the event's
> `extensions` property, an object whose keys are namespace identifiers owned by
> the party that defined the data.

**Target:** widget

#### TELEMETRY-033

> A widget **MUST NOT** place data not defined by this specification in any
> property of an event other than `extensions`.

**Target:** widget

#### TELEMETRY-034

> An adapter **MUST** drop an `extensions` entry whose namespace has not been
> registered with that adapter.

**Target:** host

#### TELEMETRY-035

> An adapter **MAY** forward an `extensions` entry whose namespace has been
> registered with that adapter.

**Target:** host

Rationale (non-normative): dropping by default is what protects a report from a
widget that decided to add a field. The opposite default — forward everything,
let the consumer filter — means the blast radius of one widget's private data is
every system downstream of it, and the failure is discovered by whoever owns the
dashboard rather than by whoever added the field. Namespacing is what makes the
registration decision possible at all: an adapter can be told to forward one
party's extension without being told to forward everyone's. The envelope is also
the only part of an event an adapter may strip, which is what keeps stripping a
cheap, obviously-correct operation rather than a schema-aware rewrite.

## 10. What an event does not carry (non-normative)

Absences worth stating, because each is a field somebody will otherwise propose:

- **No timestamp.** The host records when it received an event; a widget-supplied
  wall clock is the learner's device clock, which is wrong often enough that
  reports built on it are worse than reports built on arrival order. §8 is the
  ordering guarantee instead.
- **No identity.** §5.
- **No position, parent, or container.** §4.
- **No raw, maximum, scaled, or success value.** `TELEMETRY-017`.
- **No sequence number and no event identifier.** Neither is needed by anything
  in this document, and both would immediately become the mechanism somebody
  used to de-duplicate against `TELEMETRY-025`.

The schema in `@webnubs/protocol-types` sets `additionalProperties: false` in
every branch, so each of these absences is enforced rather than merely described.
