# 09 — Containers

**Specification:** Grout Interactive Content Protocol
**Version:** `0.10.0-draft` — **Draft**
**Requirement ID section prefix:** `CONTAINER`

This document specifies containers: widgets that own layout and sequencing over
other widgets and whose score is derived from theirs. It defines how children
are instantiated, how a score is aggregated and when, who owns a child's state,
what a container is forbidden to touch, and the channel shapes the model needs.

## 1. Status of this section (non-normative)

**This section is implemented.** The reference implementation in this
repository satisfies it, and the widget catalogue contains a container:
`widgets/container/`. That package is the widget half. The host half —
instantiating children into named slots, computing the aggregate, evaluating
gates, and publishing the observable aspects §5 names — belongs to the viewer,
because CONTAINER-009 and CONTAINER-010 put the arithmetic on the host and
forbid a container performing it.

The requirements below were nevertheless written before any container existed,
deliberately, so that the element contract was designed for composition rather
than extended into it afterwards.

That order has a price, and it is worth stating plainly rather than discovering
later. It is stated here still, now that the section is implemented, because the
implementation is the evidence for it rather than a reason to delete it. An
unimplemented specification section is reliably wrong. Its characteristic
failure is not vagueness — vagueness is visible — but false precision: normative
text that reads as settled while leaving unanswered exactly the questions an
implementer hits on the first afternoon. The first real implementation of this
section was expected to surface defects in it, and the right response to those
defects is to amend this document, not to work around it in code.

**The prediction held, and the response was the one prescribed.** On its first
pass the first implementation found that this section and the published content
envelope schema contradicted each other about where a container's structure is
written. Five requirements here place that structure in the content envelope —
CONTAINER-004, CONTAINER-007, CONTAINER-008, CONTAINER-011 and CONTAINER-020 —
and the published schema closed a widget's entry over four properties, none of
which was any of them, so content satisfying CONTAINER-008 was rejected as
malformed. The amendment is [`02-content-envelope.md`](./02-content-envelope.md)
§11, which publishes those keys on the container's own entry; §11.6 of that
document records which side of the contradiction was judged right and why. The
defect was found in an afternoon and the document was amended rather than worked
around in code, which is what the paragraph above asks of anyone who finds the
next one.

**The second container was not a stepper.** A video that pauses at authored
moments and presents the child placed there needed one more per-slot fact, the
moment. It first sat on the slot itself; since `0.9.0-draft` a container places
its children with slot fields ([`11-form-schema.md`](./11-form-schema.md) §17)
and keeps any per-slot fact, a time or a position, in its own config beside the
slot field. Blocking a learner at an unanswered child is built from the gates of
§6, which kept the rule that a container is never shown a child's state: a timed
container stops at the first slot it is told is unavailable, and learns nothing
else.

Three specific holes were identified before this section was written, and each
is closed here rather than left implicit: the timing of aggregation, what a
container reports before any of its children has reported, and the channel shape
that gating requires but the widget API surface does not contain. They are
called out where they are answered.

## 2. What a container is

A container is a widget. It uses the same tag conventions, carries the same
content envelope shape, and satisfies the same element contract as any other
widget. What distinguishes it is only what it does with its content: it lays out
and sequences child widgets, and its score is derived from theirs.

Because a container is a widget, it may appear wherever a widget can appear,
including inside another container, to any depth. A child container takes part in
its parent exactly as a leaf child does: its score is its own aggregate
(`CONTAINER-032`) and its gate aspects are derived from its own slots
(`CONTAINER-033`). Depth is a usability concern rather than a correctness one,
which is how `CONTAINER-003` treats it. Revisions before `0.8.0-draft` bounded
nesting at one level while the parent's arithmetic was unspecified; that bound,
`ENVELOPE-041`, is withdrawn.

#### CONTAINER-001

> A container **MUST** satisfy every normative requirement of this specification
> that applies to the widget conformance target.

**Target:** widget

Rationale (non-normative): a container is not a second kind of participant with
a contract of its own. Its lifecycle, its event vocabulary, its state key, and
its accessibility obligations are the widget ones. This requirement exists so
that no implementer reads "container" as licence to skip a widget obligation,
and so that the conformance suite has nothing separate to run: a container is
tested as a widget, plus the requirements below.

#### CONTAINER-002

> A host **MUST NOT** refuse to load a widget solely because that widget appears
> as the child of a container.

**Target:** host

Rationale (non-normative): refusing a widget for where it sits turns an authoring
mistake into broken content for a learner whose author is asleep. The
composition property this specification claims — that a widget survives being
moved between containers untouched — is worth nothing if the host holds a veto
over where a widget may sit. A container is a widget for this purpose too: a host
places a container in a slot exactly as it places any other child.

#### CONTAINER-003

> A host **SHOULD** report a diagnostic when container nesting exceeds a depth of
> three, counting the containers on the longest chain of claims and not the leaf
> at its end, and render the content regardless.

**Target:** host

Rationale (non-normative): three is a judgement, not a measurement. Past that
depth the aggregate score of the outermost container is derived through enough
intermediate policies that an author is unlikely to be able to predict it, which
is a content-design problem worth flagging to the author and never worth
inflicting on the learner. The diagnostic is addressed to whoever is authoring;
rendering is unaffected.

#### CONTAINER-034

> A module whose form schema has at least one slot field
> ([`11-form-schema.md`](./11-form-schema.md) `FORM-056`) **MUST** be treated as a
> container: its entries carry `aggregationPolicy` and `unattemptedChildPolicy`, and
> its children are named by its entry's `slots`. A module with none **MUST NOT**
> be treated as one.

**Target:** host

Rationale (non-normative): before slot fields a host learned a module held
children only from the content that used it. Now the module says so itself, in
the one file an editor already reads to build its form, so an editor can offer
"a container here" before any content exists.

## 3. Children and slots

The host instantiates children. It resolves each child's module from the pinned
URL in the content envelope, loads it, constructs the element, and assigns it to
a named slot the container declared. A container receives children; it does not
fetch them, define them, or construct them.

This is the arrangement that keeps the privilege separation in this
specification intact. Module loading is the step at which integrity is verified,
and it is the step an administrator authorised at install time. A container that
could construct its own children would be a content-carried path to loading
code, which is precisely the property the content envelope exists to deny.

#### CONTAINER-004

> A host **MUST** instantiate each of a container's children, load its module,
> and assign it to the named slot recorded for that child in the container's
> content.

**Target:** host

#### CONTAINER-005

> A container **MUST NOT** construct, define, import, or otherwise instantiate a
> child widget element itself.

**Target:** widget

Rationale (non-normative): every widget module is already forbidden from
registering itself in the global custom-element registry, and this is the same
prohibition seen from the composition side. If a container could construct
children, the set of modules on the page would be determined by container code
rather than by the manifest an administrator approved, and the install-time
integrity check would verify a set of modules that is not the set that actually
loads.

#### CONTAINER-006

> A container **MAY** ask the host to instantiate an additional child in response
> to a learner action, naming the child by an identifier its content already
> carries.

**Target:** widget

Rationale (non-normative): this is the genuinely dynamic case — a child that
appears because the learner did something, rather than because the author placed
it. It is an exception and is written as one. It is not a second normal path,
and it does not relax CONTAINER-005: the host still performs the instantiation,
and the child is still one the content named in advance. A container cannot
conjure a module that was not already approved.

#### CONTAINER-007

> A named slot **MUST** be identified by a stable identifier recorded in the
> content envelope, rather than by the child's position in the container's
> rendered output.

**Target:** host

Rationale (non-normative): slot identity is what survives reordering. It is the
same reasoning that keys learner state by an authoring-time identifier rather
than by DOM position, and for the same reason: an author who drags the third
child above the first has reordered a presentation, not reassigned any learner's
answers. A position-derived slot name silently does the latter.

## 4. Aggregation

A container's score is derived from its children's scores by a policy the author
declared. The policy is data. It is read from the container's content envelope
and applied by the host, and no part of it lives in container code.

### 4.1 The policy is declared, and the host computes it

#### CONTAINER-008

> A container's aggregation policy **MUST** be declared in its content envelope
> as one named value from a closed set that includes at least `mean`,
> `weighted`, `all-or-nothing`, and `best-of`.

**Target:** host

Rationale (non-normative): named values from a closed set, rather than an
expression or a formula, is what keeps content inert. An aggregation policy
expressed as something evaluable would make the content envelope a code carrier
by the back door, and the whole security model of this specification rests on it
not being one. A policy the closed set cannot express is a request for a
specification minor that adds a named value, not a reason to open the set.

#### CONTAINER-009

> A container's aggregate score **MUST** be computed host-side, from the scores
> its children reported, using the policy declared in its content.

**Target:** host

#### CONTAINER-010

> A container **MUST NOT** compute, derive, or report an aggregate score of its
> children from within its own code.

**Target:** widget

Rationale (non-normative): a container that computes its own score is a
container whose score model cannot be audited, and cannot be changed without
republishing the widget. Two consequences follow, and both are worse than they
first look. An institution cannot inspect how a grade was reached without
reading third-party JavaScript. And an author who decides that a quiz should
score best-of rather than mean has to wait for a widget release, at which point
the scoring change is entangled with whatever else that release contains.
Keeping the arithmetic host-side makes the score a property of the content and
the host, which are the two things an institution controls.

### 4.2 The unattempted child

A child a learner never touched has no score. What that absence should do to the
container's score is not one answer. Excluding the child from the denominator
scores the learner on what they attempted; counting it as zero scores them on
what was set. Both are correct, for different assessments, and neither is a
default that can be quietly chosen on the author's behalf.

#### CONTAINER-011

> The treatment of an unattempted child **MUST** be declared in a container's
> content envelope as its own configuration key, separate from the aggregation
> policy key.

**Target:** host

#### CONTAINER-012

> The value of the unattempted-child policy **MUST** be exactly one of
> `exclude-from-denominator` or `count-as-zero`.

**Target:** host

Rationale (non-normative): the two values are named rather than expressed as a
boolean because a boolean has to be called something, and every available name
for it — `strict`, `lenient`, `countUnattempted` — encodes a judgement about
which one is normal. Neither is normal. A formative practice set and a summative
examination want opposite answers, and an author choosing between two named
policies is making a pedagogical decision they can see themselves making.

This is also why the policy is a separate key rather than a variant of the
aggregation policy. Folding it in would multiply the closed set of
CONTAINER-008 by two and lose the ability to say "mean" without also having
decided the other question.

### 4.3 Timing, and the absence of a score

Aggregation timing was one of the three holes named in §1. Left unspecified, an
implementer must guess between recomputing on every child event and recomputing
on demand, and the two produce visibly different behaviour in a container that
displays a running score.

#### CONTAINER-013

> A host **MUST** recompute a container's aggregate score on every `result.scored`
> and every `result.unscored` event emitted by one of that container's children.

**Target:** host

Rationale (non-normative): both events are specified in
[`05-telemetry.md`](./05-telemetry.md); the closed verb enumeration that names
them is `TELEMETRY-001`. Recomputation on the event, rather than on demand, is
what makes a container's displayed score and its reported score the same number
without a container having to ask for one. On-demand recomputation would require
specifying who demands it and when, which is a larger surface for no gain.

This requirement was amended, and the amendment is named rather than absorbed.
As first published it named the scored event alone, because `result.unscored`
(§3.5 of [`05-telemetry.md`](./05-telemetry.md), `TELEMETRY-036` through
`TELEMETRY-038`) did not exist when this section was written. A host built to the
original text recomputes on one verb where this text obliges two, so what a
conformant host does has changed under an identifier that did not. That cost was
accepted for a reason: the document already grants `result.unscored` standing as
a result of record in §5.1, where it is one of the two events that make the
`complete` aspect true, and withholding the same standing here left a single
event meaning "this attempt is over" for the purpose of observation and meaning
nothing at all for the purpose of arithmetic. A recomputation triggered by
`result.unscored` changes a number rather than repeating one, because
`CONTAINER-031` takes such a child out of the aggregate that the unattempted-child
policy had been counting; the two are one answer written as two records.

#### CONTAINER-014

> Before any child of a container has emitted a scored event, a host **MUST**
> report that container's aggregate score as absent.

**Target:** host

#### CONTAINER-015

> A host **MUST NOT** represent an absent aggregate score as a score of zero.

**Target:** host

Rationale (non-normative): "no score yet" and "scored zero" are different facts
about a learner, and an implementation that conflates them produces a specific,
recognisable class of bug — unattempted-child policy failures that present as
arithmetic errors. A learner who has attempted nothing and a learner who
attempted everything and got everything wrong both arrive at the reporting layer
as zero, and no downstream adapter can tell them apart afterwards, because the
information was destroyed at the point of aggregation rather than at the point
of reporting.

The requirement is written against the reported value rather than against any
particular encoding of absence. What matters is that the two states remain
distinguishable end to end; whether absence is `undefined`, a null, or an
explicit flag is a question for the host services surface, not for this section.

### 4.4 The child that answered and cannot be graded

A child that finished and has no score is a third case, and neither the
unattempted-child policy of §4.2 nor the two requirements above describes it.
`result.unscored` (§3.5 of [`05-telemetry.md`](./05-telemetry.md)) reports an
attempt that is over and for which no number is derivable. A child that emitted
it is attempted, so `CONTAINER-011`'s policy does not reach it, and it carries no
score, so `CONTAINER-008`'s policy has nothing to take from it.

#### CONTAINER-031

> A child that has emitted a `result.unscored` event **MUST** be excluded from its
> container's aggregate score, under every aggregation policy and under both
> unattempted-child policies.

**Target:** host

Rationale (non-normative): the alternative is to route such a child through the
unattempted-child policy, and under `count-as-zero` that scores a learner zero for
work they did and that no machine can grade.
[`05-telemetry.md`](./05-telemetry.md)'s `TELEMETRY-037` refuses exactly that
conflation one layer down, on the ground that "an adapter projecting that zero
against a pass threshold writes a failure into a gradebook, so a learner who
answered an opinion survey, or whose written answer nobody has read yet, is
recorded as having failed it". A container that reintroduces the zero at the
aggregation step has undone that requirement rather than composed with it. It is
also CONTAINER-015's argument applied to a single child rather than to a whole
container: "no score" and "scored zero" are different facts about a learner, and
here too the information would be destroyed at the point of aggregation, where
nothing downstream can recover it, rather than at the point of reporting.

The exclusion is unconditional rather than a third value of the unattempted-child
policy, and that is the part worth arguing. CONTAINER-012's two values encode a
pedagogical decision an author can see themselves making: score the learner on
what they attempted, or on what was set. Neither describes this case, because
neither is a decision about a learner who answered. The author has not chosen
between leniency and strictness; the grader does not exist yet. Offering a third
value would ask an author to decide whether an ungradable answer counts against a
learner — a question about assessment policy this specification has no standing
to put to them, and for which it would then have to supply a default.

Two boundaries keep the rule narrow, and both are already normative elsewhere.
`TELEMETRY-037`'s carve-out sends an attempt in which nothing was responded to to
`result.scored` with a zero rather than to `result.unscored`, so this requirement
does not catch the learner who did nothing. And `TELEMETRY-038` forbids a widget
emitting both events within one attempt, so no child is ever both scored and
excluded.

A container all of whose children emitted `result.unscored` has nothing left to
aggregate. CONTAINER-014 answers that case as written: no child of that container
has emitted a scored event, so the aggregate is absent. The same emptiness reached
at the END of an attempt in which nothing was answered is a different question,
and §12 still records it as open.

This subsection was added by a later minor of this document, together with the
amendment to CONTAINER-013 that widened the recomputation trigger. §5.2 recorded
both questions as unanswered and §12 records who answered them.

### 4.5 A container in a slot

A container's child may itself be a container. Its parent needs a score from it,
and the only number the host holds for it is its own aggregate.

#### CONTAINER-032

> Where a container's child is itself a container, the host **MUST** treat that
> child's aggregate score as the child's score in the parent's aggregation, and
> **MUST** treat a child container whose aggregate is absent (`CONTAINER-014`) as
> an unattempted child of the parent, except that a child container whose aggregate
> is absent and one of whose own children has emitted a `result.unscored` event,
> or is itself excluded under this exception, **MUST** be excluded from the
> parent's aggregate as `CONTAINER-031` excludes a child that emitted one itself.

**Target:** host

Rationale (non-normative): the alternative reading flattens the tree, so that a
parent aggregates over every leaf beneath it and the intermediate containers
contribute nothing of their own. It produces different numbers, and it overrules
an author. Each container's policies are chosen by someone looking at that
container: an author who set an inner quiz to `all-or-nothing` meant that quiz to
count as right or wrong as a whole, and a parent that looked through it to the
leaves would quietly score it as partial credit instead. Treating the child's
aggregate as its score keeps every policy in force at the level it was written
for, and it makes a container's place in a parent indistinguishable from a leaf's,
which is what `CONTAINER-001` already says a container is. An absent aggregate
means no child below has scored; for the parent that is exactly a child nobody has
attempted, so the parent's own unattempted-child policy decides it. The exception
keeps `CONTAINER-031` true one level up, and its second clause carries it up every
level after that: a quiz whose only finished answers are essays nobody has read yet
has no number, and under `count-as-zero` reading it, or any container above it, as
unattempted would score the learner zero for work they did.

## 5. The three channel shapes

This was the third hole named in §1, and it is the one most likely to be filled
in badly by accident. Gating reads a child's completion. That is not a
widget-to-host request and response, because the container is not asking the
host about the host. It is not a host-to-widget push either, because nothing the
host owns changed — a sibling did. It is a third shape, and a specification that
names only two leaves an implementer to invent a fourth, privately, in code.

So all three are named here, normatively, and the list is closed:

1. **Widget to host, request and response.** A widget asks the host for
   something and receives an answer. Asset selection and state reads and writes
   are this shape.
2. **Host to widget, push.** The host informs a widget of something that
   changed on the host's side: locale, motion and contrast preferences, and a
   widget's own availability.
3. **Host-mediated sibling-state observation.** A widget subscribes, through the
   host, to a named aspect of another widget's state, and the host delivers
   updates to that aspect as they occur.

The third shape is the one that carries risk, and the constraint that makes it
safe is that it is host-mediated in both directions. The observing widget never
holds a reference to the observed widget, and the observed widget's internals
are not the observation surface. What is observable is a small named set, fixed
by this specification in §5.1 and identical on every host, rather than whatever
a child happens to expose.

#### CONTAINER-016

> The channels by which a widget communicates with its host or observes another
> widget **MUST** be limited to the three shapes enumerated in this section:
> widget-to-host request and response, host-to-widget push, and host-mediated
> sibling-state observation.

**Target:** specification

Rationale (non-normative): the value of naming the third shape is not that it is
difficult to build — it is a subscription — but that an unnamed mechanism gets
built once per implementation, each time slightly differently, and none of those
versions is testable against anything. A closed enumeration means a conformance
assertion can be written against the set.

#### CONTAINER-017

> A container **MUST NOT** reach into a child element: it may neither read a
> property of a child element, nor call a method on it other than the focus
> method, nor traverse a child's shadow root.

**Target:** widget

Rationale (non-normative): a container that reaches into a child couples itself
to that child's implementation, and the coupling is invisible until the child is
updated. It also defeats the property that makes composition worth anything
here — that a widget can be moved between containers untouched — because a
container that reads a child's internals only works with children whose
internals it knows. The focus method is carved out because it is part of the
element contract every widget satisfies, not part of any particular child's
implementation.

#### CONTAINER-018

> Observation of one widget's state by another **MUST** be mediated by the host:
> the observing widget subscribes through the host to a named aspect of the
> observed widget's state, and receives updates from the host.

**Target:** host

#### CONTAINER-019

> A host **MUST NOT** make an aspect of a widget's state available through
> sibling-state observation unless that aspect is one the host has explicitly
> published as observable.

**Target:** host

Rationale (non-normative): without this requirement the third channel shape
becomes a general read channel into another widget's learner state, which is a
worse privilege leak than the direct element access CONTAINER-017 forbids —
worse because it is sanctioned, and therefore nobody looks at it. Publishing an
explicit set of observable aspects keeps the exposed surface a decision rather
than an accident of what a child stored. §5.1 makes that decision once, in this
specification, for every host: CONTAINER-019 is the floor — nothing unpublished
is observable — and CONTAINER-028 is the ceiling, which fixes what may be
published at all.

### 5.1 The observable aspects

Three aspects are observable, and the list is closed. Each is a boolean, each is
about what a learner has done with a widget rather than how well they did it,
and each is derived by the host from events the widget already emits under
[`05-telemetry.md`](./05-telemetry.md).

| Aspect | True once the host has observed, from that widget |
|---|---|
| `attempted` | an `attempt.started` event |
| `responded` | at least one `item.responded` event |
| `complete` | a `result.scored` event whose `complete` is `true`, or a `result.unscored` event |

Each is false until the event that makes it true. A host observing a widget's
event stream has a basis for all three from the moment that widget is
instantiated; absence is the other case — a condition naming a slot that carries
no child, or a widget whose state the host holds nothing for — and CONTAINER-030
says what to do with it.

#### CONTAINER-028

> The set of aspects available through host-mediated sibling-state observation
> is fixed by this specification and closed: a host **MUST** publish as
> observable exactly the aspects named in this subsection — `attempted`,
> `responded`, and `complete` — and no others.

**Target:** host

Rationale (non-normative): a host-configured set would make a gating condition
mean something different on each host. An author writing "unlock this when the
first step is complete" would be writing against one host's vocabulary, and the
same content moved to another host would silently do something else — not fail,
which would at least be visible, but behave differently and quietly. That is the
forward-compatibility claim this specification exists to make, and it cannot be
made about a vocabulary each host chooses. Closing the set has the same cost and
the same remedy as CONTAINER-008's closed policy set: an aspect the set cannot
express is a request for a specification minor that names one, not a reason to
open the set.

#### CONTAINER-029

> A host **MUST** derive each observable aspect's value from the event stream
> and learner state it already holds, without a widget declaring, registering,
> opting into, or being asked for that value.

**Target:** host

Rationale (non-normative): the alternative is a widget-declared set, and
CONTAINER-019's rationale already says what is wrong with it — a general read
channel into another widget's learner state is "a worse privilege leak than the
direct element access CONTAINER-017 forbids — worse because it is sanctioned,
and therefore nobody looks at it". A declared aspect is that leak with the
sanction written down: nobody has to break a rule to use it, and the surface it
exposes is whatever a child chose to declare rather than what this specification
decided. Deriving from the event stream also means a widget needs to know
nothing about containers, gating, or observation to be observable, which is what
lets a widget written before this section existed be gated by one written after.

"Learner state it already holds" includes a host's own record of what it observed
in an earlier session (non-normative). Restoring a widget's state emits no event,
so a host that derives only from the current session's event stream loses every
aspect, and every aggregate under CONTAINER-013, on a reload: a gated step locks
again beside an answer the learner can still see, and a container's displayed
score disappears. A host may keep its observations — each widget's latest result
and the aspects it reached — and replay them when the content is next opened. The
arithmetic does not move: aggregates and aspects derived from a restored record
are the ones the live events would have produced, which is why such a record
holds observations and not derived scores. A record of derived scores would be a
second place the policies of CONTAINER-008 and CONTAINER-012 are applied, and an
author who changed a container's policy between two visits would see the old
policy's number. Nothing here asks anything of a widget; the record is the host's
bookkeeping and is counted in the whole-attempt budget `STATE-012` already
describes.

#### CONTAINER-030

> Where a host has no basis on which to derive an aspect's value for a widget,
> the host **MUST** report that aspect as absent rather than as a default value,
> and a gating condition naming an absent aspect is unsatisfied.

**Target:** host

Rationale (non-normative): a defaulted aspect is a gate that opens because
nothing happened. `attempted` defaulted to false is indistinguishable from
`attempted` observed false, and a condition written as "when the first step has
not been attempted" would then be satisfied by a slot that is empty, a widget
that failed to load, and a learner who has genuinely not started — three
different facts arriving at the same answer. This is the failure CONTAINER-014
and CONTAINER-015 fight one level up, where an absent aggregate must not be
reported as a zero, and it is the same argument: the information is destroyed at
the point of derivation rather than at the point of use, so nothing downstream
can recover it. Unsatisfied rather than satisfied is the fail-closed direction. A
gate that stays shut because the host does not know is a visible defect; a gate
that opens because the host does not know is an invisible one.

### 5.2 What the observable set deliberately excludes

Absences are stated so that they are not read as oversights. The next person to
read this list will want to add one of these, and each was considered and
refused for a reason.

**A child's score.** `result.scored` carries a number, and it is not observable.
Two reasons, either sufficient. It is a learner's attainment, and putting it on a
sibling's observation surface is exactly the general read channel into another
widget's learner state that CONTAINER-019 refuses. And a gating condition tests
an aspect for equality against a single value —
[`02-content-envelope.md`](./02-content-envelope.md) `ENVELOPE-035` is where that
shape is written — so an equality against a fractional score is close to useless.
The useful operations on a score are ordered ones, and an aspect whose useful
values are ordered is an invitation to add a comparison operator, which is a
different feature with its own consequences and needs its own specification
minor.

**A child's response.** `item.responded` carries the learner's answer and, where
the widget graded it, a judgement. Neither is observable. A sibling that can read
an answer can display it, store it, or key its own behaviour on it, and none of
that is gating; `responded` answers the only question a gate asks about a
response, which is whether there was one.

**A child's progress.** `progress.changed` carries a continuous value and is not
observable, for the same equality-test reason as the score, and because the
completion question a gate actually asks is `complete`.

**Anything a widget reports about itself.** There is no aspect a widget declares,
registers, or is asked for. This is CONTAINER-029 restated as an absence: a
widget-declared aspect would reopen the set from the other end, and a set that is
closed in this document but extensible by any installed widget is not closed.

**An open question recorded here and answered later.** `result.unscored`
(`TELEMETRY-036`, `TELEMETRY-037` and `TELEMETRY-038`) postdates the rest of this
document. The `complete` aspect above reads it as a result of record, because for
the purpose of observation a finished attempt with no derivable score is
finished. That reading was confined to observation and settled nothing about
aggregation, and this paragraph originally recorded two aggregation questions as
unanswered: whether `result.unscored` widens CONTAINER-013's recompute trigger,
which then named the scored event alone, and how CONTAINER-011's
unattempted-child policy should treat a child that was attempted and has no
score. §12 asks that a question of this kind be answered by a specification minor
and never by whoever implements the section first.

**Both were answered that way, and the record of it stays here.** A later minor of
this document amended CONTAINER-013 so that its trigger set names both events, and
added §4.4's CONTAINER-031, which takes a child that emitted `result.unscored` out
of the aggregate rather than routing it through the unattempted-child policy. The
observation reading above is unchanged and was never the thing in question. §12
records who answered them and on what evidence.

## 6. Gating

Gating is a container making a child's availability conditional on what a
learner has done elsewhere: the second question unlocks when the first is
answered. It is the composition of the three channel shapes above — a condition
declared in content, evaluated against observed sibling state, and delivered to
the affected child as a push.

#### CONTAINER-020

> A gating condition **MUST** be declared in the container's content envelope as
> a condition over observed sibling state.

**Target:** host

Rationale (non-normative): declared in content for the same reason the
aggregation policy is — an evaluable expression in content would make content a
code carrier. A gating condition is a comparison over named observable aspects,
not a predicate function.

#### CONTAINER-021

> A host **MUST** deliver a child's own availability to that child using the
> host-to-widget push shape.

**Target:** host

Rationale (non-normative): a gated child must be told it is gated rather than
left to infer it. A child that infers its own availability — from being hidden,
from a missing sibling, from a property it was not given — is guessing, and the
guesses diverge between implementations. Being told is also what makes the
accessible presentation of a locked step possible: a widget cannot announce a
state it does not know it is in.

#### CONTAINER-033

> Where a gating condition observes a slot whose child is itself a container, the
> host **MUST** derive that child's observable aspects from its own slots: it is
> `attempted` when any of its slots is attempted, `responded` when any of its slots
> has responded, and `complete` when it has at least one slot and every one of its
> slots is complete. A slot whose child the host has observed nothing for is
> neither attempted, responded nor complete, and a child container under which the
> host has observed nothing at all is a child it has observed nothing for
> (`CONTAINER-030`).

**Target:** host

Rationale (non-normative): a container emits no attempt of its own, so without a
derivation a gate could never open on one. The derivation follows what an author
means. "The video must be finished before the next step" means every intermission
in it is done, so `complete` needs every slot; "the learner has started the
video's questions" is true after the first, so `attempted` and `responded` need
only one. The rule applies at every depth, so a container's aspects come from its
containers' aspects in turn. A container with no slots is never complete: there
is nothing in it to have finished, and a gate that opened on an empty container
would open on an authoring mistake.

## 7. Child state ownership

#### CONTAINER-022

> A container stores only its own state: a container **MUST NOT** store, proxy,
> or aggregate the learner state of any of its children.

**Target:** widget

Rationale (non-normative): a container that stores its children's state makes
those children unmovable. Move such a child to a different container and its
state is left behind, because the state was never keyed to the child — it was
keyed to a position inside somebody else's record. That directly contradicts the
property this specification is built to hold: a widget survives being moved
between containers untouched. It is also a durability problem. A child's answers
would then be readable only by parsing a container's private state format, which
is third-party code with no obligation to keep that format stable.

#### CONTAINER-023

> A child's learner state **MUST** be keyed by the stable authoring-time
> identifier specified in [`02-content-envelope.md`](./02-content-envelope.md),
> independently of which container the child appears in.

**Target:** host

## 8. Widget context

This restriction is specified in the element contract and is restated here by
cross-reference, because the container section is exactly where an implementer
is tempted to break it. Passing a parent reference down looks harmless and
solves an immediate problem; it is also the single change that would make every
widget's behaviour depend on where it was placed.

#### CONTAINER-024

> A container **MUST NOT** pass a reference to itself, its own identity, or a
> child's position within it into that child.

**Target:** widget

#### CONTAINER-025

> A host **MUST** derive a widget's parent and its position from the origin of
> that widget's events, rather than from any value a widget supplies.

**Target:** host

Rationale (non-normative): deriving context host-side rather than passing it
down means a widget author cannot get it wrong, because a widget author is never
given the opportunity to get it right. The host always knows which element
dispatched an event and where that element sits; the widget never needs to know
either.

## 9. Focus delegation

A container moves focus into a child by calling the focus method the element
contract defines. It does not focus something inside the child, and it does not
implement its own fallback when a child declines — the obligation on a declined
focus is specified once, in the focus contract, and pointed at from here so the
two documents cannot drift apart.

#### CONTAINER-026

> A container that moves focus into a child **MUST** do so by calling the focus
> method specified in `FOCUS-001`, rather than by focusing an element inside the
> child's shadow root.

**Target:** widget

Rationale (non-normative): the child decides what is focusable within itself and
under what conditions. A container that reaches past the method to a specific
element has made an assumption about the child's internal structure — the same
mistake CONTAINER-017 forbids generally, appearing in the one place where a
method exists precisely so the reach is unnecessary.

#### CONTAINER-027

> A container whose child does not take focus **MUST** apply the declined-focus
> obligation specified in `FOCUS-003`, offering focus to the next candidate child
> in its own sequence.

**Target:** widget

Rationale (non-normative): the semantics of declining focus — what a decline
looks like, and when a widget is entitled to decline — belong to `FOCUS-001` and
`FOCUS-003` and are deliberately not restated here. This requirement states only
the container-side consequence: which candidate is next is a container's
sequencing decision, and giving up is not one of the options.

## 10. Cross-references

This section depends on requirements specified elsewhere and cites them rather
than restating them. Restating a requirement in two documents guarantees that
one of the two copies eventually says something the other does not.

| Concern | Specified in | Identifiers |
|---|---|---|
| The focus method and its return semantics | [`01-element-contract.md`](./01-element-contract.md) | `FOCUS-001` |
| What a caller does when a child declines focus | [`01-element-contract.md`](./01-element-contract.md) | `FOCUS-003` |
| The two events that trigger recomputation | [`05-telemetry.md`](./05-telemetry.md) | `TELEMETRY-001`, `TELEMETRY-036` |
| The stable authoring-time state key | [`02-content-envelope.md`](./02-content-envelope.md) | — |

## 11. Implementation note (non-normative, superseded by events)

**This note has been acted on. It is kept because its argument is still the
right one and because its recommendation was overridden deliberately, and a
reader is owed both facts.**

What it said. A small throwaway container — on the order of a hundred lines,
living inside the conformance package, shipping nothing and entering no
catalogue — is the cheapest available check that the four mechanisms in this
section compose: host-instantiated children in named slots, host-side
aggregation, gating over observed sibling state, and focus delegation. It is
worth building, and it was deliberately not built when this section was written.
The reason given was a dependency rather than a judgement about difficulty:
gating requires the host services channel, and specifically the third channel
shape named in §5. A throwaway container written before that channel existed
could have exercised three of the four mechanisms and would have had to simulate
the fourth, which is the one most likely to be wrong — simulating the mechanism
whose absence motivated §5 would have proved exactly nothing about it.

**The precondition has been met.** The host services channel and its
request-and-response and push shapes are implemented; so is the host-to-widget
property push that CONTAINER-021 requires. Nothing in the reason this note gave
for waiting still applies.

**The recommendation was overridden, knowingly.** The container in this
repository is not a throwaway inside the conformance package. It is
`widgets/container/`, a catalogue widget carrying the same gate set as every
other widget in the line — form schema, translations, element manifest, byte
budget, export contract, cross-engine browser specs, dependency boundary and
determinism. The ground for the override is that a container authors can
actually use is the point of admitting a container at all; a throwaway proves
that the mechanisms compose and then proves it to nobody afterwards.

**What the override costs, stated rather than glossed.** A throwaway is cheaper
in every direction: it may be deleted the day it stops being convenient, it
carries no compatibility promise, and no author's content depends on it. A
catalogue widget is a maintenance commitment — its content shape is now
something later versions must keep working, its gate set must keep passing, and
its defects are a user's defects rather than a test fixture's. That was accepted
in exchange for a container being usable. It is recorded here so that the
trade-off reads as a decision and not as a drift.

## 12. Open questions (non-normative)

Two questions in this section are genuinely unanswered. Two more were recorded,
one in §5.2 and one here, and have since been answered; both are accounted for at
the end of this section so that the count in this paragraph matches what the
document actually holds. The two below are recorded rather than resolved, because inventing an answer here
would produce precisely the false precision §1 warns about — normative text that
looks settled and was in fact guessed.

**The empty denominator.** Under `exclude-from-denominator`, a container every
one of whose children is unattempted has no children left in its denominator.
CONTAINER-014 says such a container reports an absent score before any child has
reported, which covers this case at the start of an attempt. What it does not
settle is the same arithmetic reached at the end of one — a submitted attempt in
which nothing was answered. Whether that is an absent score, a zero, or a
distinct third state is not specified here.

*Added by the first implementation of this section, which sharpened the question
without answering it.* Half of the case is now reachable and half of it is not,
and the split is what makes this hard. The walk is reachable: a container that
sequences its children one at a time lets a learner arrive at the last one having
answered none, so a container with an empty denominator is no longer hypothetical.
The submission is not. This specification has no container-owned notion of an
attempt being finished, and the first implementation's design contract declined to
add a submit control precisely so that a button would not answer this question by
construction. So the state is now reachable and the moment at which somebody would
have to decide what it means still does not exist. An answer therefore costs more
than a sentence: it requires either a container-owned attempt boundary, which is a
larger addition than it looks, or a rule that does not need one. §4.4's
CONTAINER-031 deliberately does not reach this — it says what one ungradable child
does to an aggregate, and CONTAINER-014 still answers the start-of-attempt
emptiness — so nothing below has been narrowed by that minor.

**The weight of a child under `weighted`.** `CONTAINER-008` obliges the closed set
to include `weighted`, and nothing in this specification says where a child's
weight comes from. No requirement here declares one, the content envelope's slot
entry does not carry one, and no telemetry payload supplies one. The first
implementation refused it rather than approximating it: a container declaring
`weighted` produces a coded failure and no score, on the ground that the plausible
sources — a per-slot authored weight, a child's own declaration, a host default —
produce different grades from identical content, and picking one in code would
answer a specification question by implementation. That refusal is the evidence
that the question is open. The enumeration is not a shortlist and no key has been
reserved for any of the three, because reserving one would answer the question by
accident. This question was first recorded as a clause of the nesting question
below, and it outlived it.

Neither question should be answered by whoever implements this section first
without saying so. Both should be answered by a specification minor.

**A container's own score in its parent's aggregation: answered.** This section
used to record a third open question: whether a nested container's aggregate
takes part in its parent's aggregation as though it were a leaf child's score, or
whether a parent aggregates over the leaves beneath it, flattening intermediate
containers entirely. Both readings were defensible, and while the question stood
`ENVELOPE-041` refused any container in a slot so that nothing rendered under an
aggregation nobody had specified. The `0.8.0-draft` minor answered it, at the
request of the maintainers building nested authoring (a stepper step that is a
video with intermissions): `CONTAINER-032` takes the first reading and
`CONTAINER-033` derives a child container's gate aspects from its slots. The
reasoning is in `CONTAINER-032`'s rationale: every container's policies were
chosen by an author looking at that container, and flattening would overrule
them. `ENVELOPE-041` was withdrawn in the same minor and is recorded in
`../deprecated.json`. The weight question above was part of this one and was not
answered with it.

**What was answered, by whom, and on what basis.** §5.2 recorded a third question:
whether `result.unscored` widens CONTAINER-013's recompute trigger, and what a
container's arithmetic does with a child that was attempted and has no score. It
was answered by a minor of this document written by the first implementer of this
section, and this paragraph exists so that the answer does not read as though it
had always been there. Two things were done: CONTAINER-013's trigger set was
amended to name both `result.scored` and `result.unscored`, and §4.4 and its
CONTAINER-031 were added, excluding a child that emitted `result.unscored` from its
container's aggregate under every policy. The basis was not a preference. §3.5 of
[`05-telemetry.md`](./05-telemetry.md) records that three widget authors reached
this verb independently and from three directions, and this document already gave
the same event standing as a result of record in §5.1's `complete` aspect while
withholding it in §4.3 — one event meaning "this attempt is over" for observation
and meaning nothing for arithmetic, which is a tension inside this document rather
than a request from outside it. The reason the answer is unconditional rather than
a third value of CONTAINER-012's policy is argued at CONTAINER-031 itself.
