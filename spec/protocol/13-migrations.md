# 13 — Migrations

**Specification:** Grout Interactive Content Protocol
**Version:** `0.10.0-draft` — **Draft**
**Requirement ID section prefix:** `MIGRATE`

A widget's configuration schema changes. The content already authored against the
older shape does not. This document specifies what closes that gap: the record a
widget author writes for each revision, where those records are published, how a
chain of them is resolved and applied, what the runner that applies them returns,
where that runner is permitted to run, and which of publishing and rendering is
gated on the result.

One sentence is what the whole document exists to protect: content written
against an older config-schema revision opens, and nothing a learner does ever
waits on a migration. The two halves are one argument rather than two features.
Old content opens because a chain of records exists and something applies it;
learners never wait because the thing that applies it runs at one place only, and
that place is authoring. A reader who takes the first half as permission to
migrate on the render path has taken the second half away, which is why both are
written down here and neither is left to be inferred.

This document does not specify the form schema itself — the file, its schema
language, its presentation vocabulary, and its field types are
[`11-form-schema.md`](./11-form-schema.md). It does not specify the authoring
services a custom field calls, which are `12-authoring-channel.md`. It does not
reopen the runtime host service surface: that surface is closed at six by
LIFECYCLE-016 in [`01-element-contract.md`](./01-element-contract.md) §3, and
nothing here adds to it — a migration record calls no host service at all. The
requirement-block conventions are defined in
[`00-conformance.md`](./00-conformance.md).

The `MIGRATE` prefix belongs to this document alone, and a `MIGRATE` identifier
is permanent from the moment it is published. CONFORM-003 forbids reusing,
renumbering, or silently removing one, and §4.1 of `00-conformance.md` requires
new identifiers to be appended rather than inserted — so the numbers below are
not in outline order and are not expected to be.

## 1. The record

A migration is not a script and not a patch file. It is a value, with four
members, and each member exists because something downstream cannot be produced
without it.

#### MIGRATE-001

> A migration record **MUST** be an object carrying a `version`, a `migrate`
> function, a `changelog` string, and a `lossy` boolean.

**Target:** widget

Rationale (non-normative): the four are the minimum that supports every use the
rest of this document makes of a record. `version` is what a chain is resolved
against; `migrate` is the transformation itself; `changelog` is the only text a
human ever sees explaining why their document changed; `lossy` is what makes a
step that could not carry everything forward reportable rather than silent. Drop
any one and something in §7 through §17 becomes unimplementable or dishonest.

The record is data a widget author writes once per revision and never edits
again. A record already published describes a transition that already happened
in content in the field; changing it changes what that content becomes, for
documents that have already been through it.

#### MIGRATE-002

> A record's `version` **MUST** be an integer of at least 2, naming the
> config-schema revision that applying the record produces.

**Target:** widget

Rationale (non-normative): at least 2 because revision 1 is the origin. There is
nothing before it to migrate from, so a record claiming to produce revision 1
describes a transition with no source and could never be selected by the window
in MIGRATE-015. An integer, and not a range, for the reason ENVELOPE-003 already
gives about `schemaVersion` and ENVELOPE-029 repeats about `configVersion`: a
chain is resolved by asking which records lie between two revisions, and that
question has no answer if either endpoint is a range.

`version` names the revision the record *produces*, not the one it consumes.
Stating the direction here rather than leaving it to a reader's intuition is
worth a sentence, because both conventions are common and choosing the wrong one
silently shifts every chain by one step.

#### MIGRATE-003

> A record's `migrate` **MUST** be a function that takes one config value and
> returns a config value.

**Target:** widget

Rationale (non-normative): one argument in, one value out, and nothing else in
the signature. A record that also received the envelope, the host, or the
previous record's warnings would be a record whose behaviour depends on how it
was called, and the convergence property MIG-02 turns on — that a fixture at
revision 1 arrives at the same value however the chain was driven — is only
checkable when the call has nothing else in it.

#### MIGRATE-004

> A record's `changelog` **MUST** be a human-readable string describing what the
> step changes.

**Target:** widget

Rationale (non-normative): required rather than optional, and this is the member
whose absence would be least noticed and most missed. When an author opens a
document and finds it different, or a support engineer is handed "the content
looks wrong", the changelog is the only text in the entire system that explains
what happened. Everything else available at that moment is a pair of integers. A
record with an empty or absent changelog satisfies every other requirement here
and leaves the person holding the document with nothing to read.

#### MIGRATE-005

> A record's `lossy` **MUST** be a boolean stating whether applying the step can
> fail to carry authored data forward.

**Target:** widget

Rationale (non-normative): a declaration by the record's author, never a
derivation by the runner. Only the person who wrote the transform knows whether
it can drop something — a runner comparing the value before against the value
after sees a difference on every step, because producing a difference is what a
step is for, and cannot tell a deliberate restructuring from a field it had
nowhere to put. Guessing here would produce either a warning on every migration,
which authors learn to dismiss, or no warning on the one that mattered.

`lossy` describes the record, not the run. It is true when the transform *can*
lose data for some input, whether or not it lost any for this one. Marking a
step lossy that turned out to be lossless for a particular document costs an
author one notice; marking it lossless when it was not is the silent data loss
this specification refuses everywhere else.

## 2. Purity

#### MIGRATE-006

> A record's `migrate` function **MUST** return the same config value for the
> same input config value, in every environment in which it is evaluated.

**Target:** widget

Rationale (non-normative): the same function has to produce the same result in a
studio running in a browser and in a continuous-integration job running under
Node, because that equality is what the convergence assertion behind MIG-02
actually asserts. A transform that reads a clock, a random source, or a locale
converges on one machine and not on another, and the fixture set that was
supposed to prove the chain sound would then be proving something about the
machine that ran it.

#### MIGRATE-007

> A record's `migrate` function **MUST NOT** perform input or output, call a host
> service, or read state that is not reachable from its argument.

**Target:** widget

Rationale (non-normative): the companion prohibition to MIGRATE-006, written
separately because it is the one an implementer breaks by accident. A transform
that fetches a value it needs is not obviously non-deterministic while the
network is up. It is also, by construction, a transform that cannot run in the
install-time verifier, cannot run in a test without a stub, and can hang — and a
hanging record on the studio's open path is the failure the totality rules in §7
were written to make impossible, arriving through a door those rules do not
cover.

"Pure" is worth being precise about, because the word is doing two jobs in this
document and only one of them is here. This section is about determinism and
absence of effects. §7 is about totality — that the runner returns for every
input, including one where a record throws. An implementation can satisfy either
and fail the other, so neither is evidence for the other.

## 3. One record covers both schemas

#### MIGRATE-008

> A migration record **MUST** describe both the change to the widget's config and
> the corresponding change to that widget's form schema for the revision the
> record produces.

**Target:** widget

Rationale (non-normative): the alternative is two chains — one for the data, one
for the editor — that can be at different lengths, and that is a state nobody can
reason about. Content migrates to revision 7 and the editor is at 5; the document
renders, because rendering only needs the config and the widget, and it will not
open, because opening needs a schema that describes the config in front of it.
The author sees a document that works everywhere except in the one place they
could fix it.

One record covering both also puts the two descriptions in front of the same
author at the same moment. A widget author adding a required field to the config
has to say, in one place, what old content becomes and what the editor now shows.
Separating them into two artefacts makes forgetting the second one a thing that
compiles.

## 4. Where records are published

#### MIGRATE-009

> A widget distribution that offers migrations **MUST** publish its migration
> records on an entry point of the widget package that is distinct from the entry
> point a host imports to render the widget.

**Target:** widget

Rationale (non-normative): one package, one install, one hash set — and a split
that a learner's browser can be shown to respect. The precedent is this project's
own substrate, which publishes its framework-free channel on its main entry and
its framework binding on a second one, precisely so that a plain-element
implementer never resolves the framework. The mechanism carries over unchanged;
only what is being kept off the render path is different.

MIGRATE-012 is what makes the split load-bearing rather than tidy. A widget at
revision 40 carries thirty-nine records, and every one of them is code that a
learner would otherwise download to render a document that needs none of it.

#### MIGRATE-010

> The entry point published under MIGRATE-009 **MUST** be covered by a content
> hash in the install manifest, verified before install on the terms
> INTEGRITY-001 and INTEGRITY-002 establish for a widget module.

**Target:** host

Rationale (non-normative): a migration record is code that runs over an author's
content and decides what that content becomes. Leaving it outside the hashed set
would mean the reviewed bytes and the installed bytes are the same for everything
except the one artefact with write access to stored content. FORM-002 extends the
hashed set to the form schema for the analogous reason; this requirement extends
it to the records, and the two together are what make "the installed bytes are
the reviewed bytes" a statement about the whole widget rather than about its
render path. INTEGRITY-009 is unchanged — the manifest still pins hashes rather
than origins, and nothing here constrains where the file is served from.

#### MIGRATE-011

> A host's render path **MUST NOT** resolve the entry point published under
> MIGRATE-009.

**Target:** host

Rationale (non-normative): this is the requirement that turns §4 into a
guarantee. Publishing records on a second entry point achieves nothing if a
render path imports it anyway, and "achieves nothing" understates it — the cost
would then be paid and the claim would still be made. Stated as a prohibition on
the host, it is checkable by inspecting what the render path resolves, which is a
property of a module graph rather than a promise about intent.

## 5. The history is complete

#### MIGRATE-012

> A widget distribution that offers migrations **MUST** publish a record for
> every revision from 2 up to and including the revision its `form-schema.json`
> declares in the top-level `configVersion` of FORM-004, with no revision in that
> range unrepresented.

**Target:** widget

Rationale (non-normative): this is the sentence a widget author most needs and
is least likely to arrive at unaided. The studio migrates old content using the
**new** build's records — there is no archive of previous builds to consult and
no mechanism by which one could be consulted, because the pinned module the
content names is the old one and the records are on the new one. So every build
carries the full history back to revision 2.

A build that ships only the newest step passes every test its author is likely to
write. It migrates revision 6 content to revision 7 correctly, because that is
the case in front of them. It cannot open anything written at revision 5 or
earlier, and it fails on the documents whose authors have been away longest —
which is exactly the population this whole document exists for.

## 6. Chain resolution

Resolution needs two revisions, and both come from documents already specified.
Naming them here rather than describing them is deliberate: an implementer
reading this document alone has to be able to find the two numbers, and "the
version the content was written at" is not a field name.

#### MIGRATE-013

> When a host resolves a migration chain for a widget entry of a content
> envelope, the declared revision **MUST** be that entry's `configVersion` as
> required by ENVELOPE-029.

**Target:** host

Rationale (non-normative): per-widget rather than per-document, because one
envelope can hold two widgets from two vendors at two different config-schema
revisions and each resolves its own chain. Note that the envelope's
`schemaVersion` is a different fact and is never the declared revision here —
ENVELOPE-029's own rationale sets out the distinction, and this is one of the
places the resemblance between the two names would do damage.

#### MIGRATE-014

> The target revision of a migration chain **MUST** be the `configVersion` the
> loaded widget's form schema declares under FORM-004.

**Target:** host

Rationale (non-normative): the target is a property of the widget build that is
actually loaded, not of the host, not of the specification, and not of anything
recorded in the content. This is what makes the chain resolvable at all: the two
endpoints are read from two documents that are both in hand at the moment the
question is asked, and neither requires interpreting widget-owned `config` to
find.

#### MIGRATE-015

> A host **MUST** apply exactly those records whose `version` is greater than the
> declared revision and not greater than the target revision.

**Target:** host

Rationale (non-normative): stated as a window with both bounds because both
mistakes are easy and both are quiet. Including a record whose `version` equals
the declared revision re-applies a step the content has already been through.
Excluding the record whose `version` equals the target leaves the content one
revision short of the schema it is about to be edited against, which surfaces
later as a validation failure in a field nobody touched.

#### MIGRATE-016

> A host **MUST** apply the records of a chain in ascending `version` order,
> whatever order the records were supplied in.

**Target:** host

Rationale (non-normative): the order records arrive in is an accident of how a
bundler emitted a module or how an author happened to type an array literal, and
neither is a thing content should depend on. The requirement is on the host
rather than on the widget author for the same reason: an author who reorders
their array is making a formatting change, and a formatting change that alters
what a document becomes is a trap laid for whoever makes it next.

Ascending order is also what makes the reported chain in §8 readable. A chain
listed in application order can be read as a sequence of events; one listed in
supply order is a set of steps in no particular relation to each other.

## 7. The runner is total

"Pure" is commonly read as "has no side effects". The requirement in this section
is a different one: the runner is **total** — it returns a result for every
input, including inputs for which a record's own code throws. The difference
between those two readings is the entire content of this section, and an
implementation that satisfies §2 and not this section is one that stops the
studio on a widget vendor's bad record.

Four routes make a runner that looks total throw anyway, and each has a
requirement below: a record's transform raises; the record list has a gap; two
records claim the same revision; the declared revision is ahead of the target.
None of them is a defect in the runner's own code, which is why writing careful
code is not a substitute for the rules here.

#### MIGRATE-017

> A migration runner **MUST**, for every input, return an object carrying a
> `config` value and a `warnings` array rather than raising.

**Target:** host

Rationale (non-normative): the return shape is fixed at two members because
every caller needs both and no caller needs a third. `config` is what the caller
proceeds with; `warnings` is everything the caller has to tell a human. A runner
that returned a config on success and raised on failure would force every caller
to write the recovery that this requirement writes once, and callers that forgot
would take the studio down on content they cannot open.

Note what "for every input" covers: not merely a well-formed config with a
well-formed record list, but a record list that is empty, a record list that is
inconsistent, and a record whose transform is hostile. A widget's records are
third-party code running on an author's content inside the studio, and the
studio is a single process serving one author's whole session.

#### MIGRATE-018

> A migration runner **MUST NOT** propagate an exception raised by a record's
> `migrate` function to its caller.

**Target:** host

Rationale (non-normative): stated separately from MIGRATE-017 because it names
the mechanism. Every call into a record's transform is a call into code this
specification does not control, and the only implementation that satisfies
MIGRATE-017 in the presence of such a call is one that catches around it. A
runner that satisfies MIGRATE-017 for every input its author thought of, and
propagates for the one they did not, is the ordinary way this requirement is
missed.

## 8. The warnings vocabulary

Everything in `warnings` is eventually rendered to a person. That is what fixes
both its shape — a closed set of kinds a consumer can exhaustively handle — and
its contents, in §9.

#### MIGRATE-019

> Each entry of a runner's `warnings` array **MUST** carry a `kind` whose value
> is one of exactly `applied`, `failed`, `gap`, `duplicate-version`, and
> `ahead-of-schema`.

**Target:** host

Rationale (non-normative): five, and the count is argued rather than asserted.
One kind for the ordinary case, because a chain that applied cleanly still has
something to say — which steps ran, and whether any was lossy. One for a step
that raised. And exactly three for the ways a record list can be inconsistent
with the revisions it is resolved between, which is the complete enumeration of
§7's four routes with the first two folded into `applied` and `failed`.

What is deliberately absent is a general-purpose `error` or `warning` kind. A
consumer branches on `kind` to decide what to show and whether to block, and a
catch-all is a value no consumer can handle specifically, so every producer
reaches for it and the vocabulary collapses to one member with a message
attached. A condition that fits none of the five is a condition this
specification has not described, and describing it is the work.

#### MIGRATE-020

> Each entry of a runner's `warnings` array **MUST** carry a `fromVersion` and a
> `toVersion`, both integers.

**Target:** host

Rationale (non-normative): the two integers are what make an entry locatable. "A
step failed" is not actionable; "the step from 4 to 5 failed" names the record,
which names the widget build that shipped it and the author who wrote it. They
are required on every kind rather than on some, so that a consumer rendering the
chain has one shape to render and a support conversation has one thing to ask
for.

#### MIGRATE-021

> A `warnings` entry whose `kind` is `applied` **MUST** carry the applied
> record's `changelog` and its `lossy` flag.

**Target:** host

Rationale (non-normative): this is the requirement that makes a lossy step
visible. `lossy` is declared by the record's author under MIGRATE-005, and a
declaration that never reaches the surface is the same as no declaration at all.
Carrying the changelog alongside it is what turns a flag into something the
author can act on: "this step may not have carried everything forward" is
alarming and useless, while the same flag next to the sentence describing what
the step did tells them where to look.

#### MIGRATE-022

> A `warnings` entry whose `kind` is `failed` **MUST** carry the failing record's
> `changelog` and a reason string describing the failure.

**Target:** host

Rationale (non-normative): the changelog says what was being attempted, and the
reason says what went wrong; neither alone is enough to act on. The reason is a
string rather than a code because the condition originates in third-party code
this specification does not enumerate — a closed set here would be a set whose
members the runner has to guess at. §9 is what keeps that string safe to render.

#### MIGRATE-023

> Adding a member to the set of `kind` values fixed by MIGRATE-019 **MUST** be a
> minor revision of this specification.

**Target:** specification

Rationale (non-normative): the set is closed in the same sense LIFECYCLE-016
closes the service surface and FORM-013 closes the field types. A consumer
switching on `kind` is exhaustive only for as long as the set is fixed, and a
producer that invents a sixth value produces entries that every conformant
consumer falls through. Requiring a specification minor puts the change in front
of the same review as any other change to what implementations must handle.

## 9. The stopping rule

#### MIGRATE-024

> When a record's `migrate` function fails, a runner **MUST** stop the chain and
> return the last config that a step produced successfully.

**Target:** host

Rationale (non-normative): "the last config a step produced successfully" is the
declared config itself when the first step is the one that failed, which is the
case this phrasing exists to cover without a second requirement.

#### MIGRATE-025

> A runner **MUST NOT** skip a failed step and apply the records after it.

**Target:** host

Rationale (non-normative): skipping looks like resilience and is the worse
outcome available. A config that has had steps 4 and 6 applied but not 5 is at no
revision at all: no schema describes it, the next thing to touch it cannot tell
that anything is wrong, and it will be published as though it were current. An
honest partial result stops at revision 4, is labelled revision 4, and is a
document an author can be told about. The difference is not how much work
survives — it is whether the result is describable.

## 10. Diagnostics carry no internals

#### MIGRATE-026

> A `warnings` entry **MUST NOT** carry a stack trace, an exception object, or a
> path in the host's file system.

**Target:** host

Rationale (non-normative): every entry is rendered to an author, so an entry is a
structured record of protocol facts and never a captured `Error`. Two reasons,
and they point the same way. A stack trace or a host path discloses the internals
of the machine the studio runs on to a person who has no relationship with it,
which in a hosted deployment is every author. And it is useless to them: an
author cannot act on a frame in a vendor's bundle, and the fields that would let
them act — the two revisions, the changelog, the reason — are already required by
§8.

The accessibility obligations in
[`07-accessibility.md`](./07-accessibility.md) apply to whatever chrome renders
these entries, unchanged and not restated here.

#### MIGRATE-027

> Where a `warnings` entry names a value that caused the condition it reports,
> the entry **MUST** carry that value as it was received, without normalising,
> truncating, or repairing it.

**Target:** host

Rationale (non-normative): the discipline this specification already applies to a
refused host revision, applied to a refused record. A malformed `version` is
precisely the thing the person holding the document needs to see, and a tidied
version of it is a report about a value nobody wrote. The two rules in this
section are not in tension: carry the offending value, which is data that arrived
with the widget, and carry nothing that describes the machine it arrived on.

## 11. The edges that make the runner total

Three of §7's four routes are cases where nothing is wrong with any record's code
and the chain still cannot proceed as written. They are specified individually
because each one is quiet: an implementation gets them wrong and its tests, which
were written against a well-formed record list, all pass.

#### MIGRATE-028

> When the declared revision equals the target revision, a runner **MUST** return
> the config unchanged with an empty `warnings` array.

**Target:** host

Rationale (non-normative): no step ran, and reporting that no step ran would make
an unedited document look edited. An author opening current content should see
nothing at all — a migration notice on a document that did not migrate teaches
them to dismiss migration notices.

An empty record list with a declared revision equal to the target is the same
case and is covered by the same requirement: the window in MIGRATE-015 selects
nothing, so there is nothing to apply and nothing to report.

#### MIGRATE-029

> When the window fixed by MIGRATE-015 requires a revision for which the supplied
> records contain none, a runner **MUST** report an entry whose `kind` is `gap`
> and stop the chain.

**Target:** host

Rationale (non-normative): the gap is a defect in the widget distribution —
MIGRATE-012 requires the history to be complete — but the runner meets it holding
an author's document, and refusing to say anything intelligible would leave the
studio reporting a failure with no cause attached. Stopping rather than jumping
the gap follows MIGRATE-025's reasoning exactly: a config that skipped a revision
is a config no schema describes.

#### MIGRATE-030

> When two supplied records declare the same `version`, a runner **MUST** report
> an entry whose `kind` is `duplicate-version` and stop the chain.

**Target:** host

Rationale (non-normative): the two records disagree about what that revision
means, and no tie-break is defensible. First-wins and last-wins both make the
outcome depend on supply order, which MIGRATE-016 has already established must
not change what a document becomes. Applying both would apply one revision twice.
There is no third option, which is why this is a reported condition rather than a
resolution rule.

#### MIGRATE-031

> When the declared revision is greater than the target revision, a runner
> **MUST** report an entry whose `kind` is `ahead-of-schema`, apply no record,
> and return the config unchanged.

**Target:** host

Rationale (non-normative): under the publish-time transaction in §14 this is
unreachable, and the runner still has to say something intelligible when it
happens anyway. Content ahead of the schema that describes it means either that
the pinned widget was moved backwards or that some tool wrote a revision it had
no basis for, and neither is a thing the runner can repair — there is no such
thing as a downgrade record. Returning the config unchanged leaves the document
exactly as it was found, which is the only action that cannot make it worse.

## 12. The chain does not enter the envelope

#### MIGRATE-032

> The applied chain **MUST NOT** be written into the content envelope.

**Target:** host

Rationale (non-normative): §10 of [`02-content-envelope.md`](./02-content-envelope.md)
exists to refuse exactly this kind of addition, and ENVELOPE-028 makes the
refusal mechanical rather than editorial — `additionalProperties` is `false`, so
an envelope carrying a migration log is rejected by the published schema rather
than accepted and ignored.

The addition would look reasonable, which is why it is worth naming. A support
engineer wants the chain; the content is the thing they are handed; putting the
chain in the content is one small change. It is also the change that makes the
chain part of what content *is* — versioned by the envelope schema, validated at
render time, and carried into every learner's browser forever, to serve a
question nobody asks at render time.

The chain is a host-side support artefact. Its lifetime is the editing session
and whatever store the host chooses to keep, and MIGRATE-046 requires the host to
put it in front of the person editing. Neither of those needs a row in the
envelope.

## 13. Where the runner runs

#### MIGRATE-033

> A host **MUST** run the migration chain for a widget entry when the content
> carrying that entry is opened for authoring.

**Target:** host

Rationale (non-normative): one place, and it is the place where a human is
present and can be told what happened. Authoring is also the only tier at which
the result can be acted on — a chain that reports a lossy step to nobody has
produced a fact with no recipient.

#### MIGRATE-034

> A host's render path **MUST NOT** run the migration chain.

**Target:** host

Rationale (non-normative): with MIGRATE-011, this is what makes migration code
absent from a learner's browser rather than merely fast in it. The distinction is
worth the second requirement. "Migration is quick enough to run at render time"
is a claim about every record any widget vendor will ever ship, made in advance,
on behalf of code this specification does not control — and it is false the first
time a vendor writes a step that walks a large repeatable group. "Migration does
not run here" is a claim about one code path, and it holds whatever any record
does.

This is also where the sentence this document opened with is settled. Rendering
never waits on a migration, because by the time content is rendered the migration
has already happened, at publish. Migration never blocks rendering, and rendering
never runs a migration, are the same fact seen from the two ends.

## 14. The render-time mismatch

#### MIGRATE-035

> A host that finds, on its render path, a widget entry whose `configVersion`
> differs from the `configVersion` declared by the loaded widget's form schema
> **MUST** treat the content as invalid and reject it under ENVELOPE-005.

**Target:** host

Rationale (non-normative): this reads as hostile without the paragraph that
follows it, so the paragraph is not optional.

The reason a host may refuse rather than repair is that the disagreement cannot
legitimately arise. Re-pointing a widget entry at a different pinned module is an
authoring or administrative operation, and MIGRATE-036 requires that operation to
migrate the entry's config and republish it as one transaction with the change of
pin. Stored content and the module it names therefore leave every legitimate
operation in agreement. A mismatch on the render path means that agreement was
broken by something outside those operations — a hand-edited envelope, a partial
restore, a tool that wrote content it did not understand — which is exactly what
ENVELOPE-004 and ENVELOPE-005 already describe as invalid content, and exactly
the silent-misinterpretation failure their rationale names. Refusing is the
honest response; migrating on the spot would be quietly running a chain over data
whose provenance is unknown, in the one tier where nobody is watching.

Note that this is not the case of an author who has not opened their document
lately. That author's content is at an older revision *and* pinned to the older
module, so nothing disagrees, and it renders. It migrates when they open it,
which is MIGRATE-033.

#### MIGRATE-036

> An operation that changes the pinned module recorded for a widget entry
> **MUST** migrate that entry's config and republish the content as one
> transaction with the change of pin.

**Target:** host

Rationale (non-normative): this requirement is the precondition that makes
MIGRATE-035 defensible, and it binds every present and future mechanism that
moves a pin — an author choosing a newer widget build, an administrator
retargeting content at an installed version, and any automatic upgrade a
distribution offers. It is stated on the operation rather than on any particular
feature so that a feature added later inherits it rather than having to be
remembered.

#### MIGRATE-037

> An operation that changes the pinned module recorded for a widget entry
> **MUST NOT** leave that entry's `configVersion` disagreeing with the
> `configVersion` declared by the newly pinned widget's form schema.

**Target:** host

Rationale (non-normative): the consequence, named rather than left to be
discovered. A feature that swaps a pinned URL and writes nothing else voids
MIGRATE-035's guarantee — it manufactures, at scale and without a human present,
precisely the mismatch that requirement treats as evidence of tampering. Every
piece of content it touches renders as a refusal to the next learner who opens
it. The failure is loud, which is the one mercy in it, and it is loud in front of
learners rather than in front of the person who shipped the feature.

## 15. Needs-attention is derived

A migration can leave a hole. A record that introduces a required field cannot
always invent a value for it, and inventing one is usually worse than leaving it
empty — a plausible default is a wrong answer that nobody reviews. What closes
the hole is telling the author, and the mechanism for telling them is a derived
set rather than a recorded one.

#### MIGRATE-038

> A host **MUST** derive the set of fields needing attention from the
> post-migration config and the form schema of the target revision.

**Target:** host

#### MIGRATE-039

> A host **MUST NOT** read the set of fields needing attention from a declaration
> carried in the content.

**Target:** host

Rationale (non-normative): a declaration is a fact recorded at one moment and
consulted at another, and everything that happens in between can make it wrong.
An author fills the field in and the declaration still names it. A later record
adds a second required field and the declaration does not name that one, because
the record's author had no way to write into content that already existed.
Derivation asks the question against the two documents in hand and is correct by
construction at the moment it is asked. It is also why nothing in §12 needs to
grow: the set is recomputed, so there is nothing to store.

#### MIGRATE-040

> A host **MUST** treat a field as needing attention when, and only when, it is
> required by its parent subschema, has no `default` in its own subschema, and is
> absent from the config.

**Target:** host

Rationale (non-normative): all three conditions, and the conjunction is what
makes the set small enough to be useful. An optional field left empty is an
author's choice. A required field with a `default` is not a hole — the schema
says what it is. Only a field that is demanded, undescribed, and missing is
something a human has to supply.

"When, and only when" is deliberate. A host that adds its own conditions
produces a Publish gate whose behaviour a widget author cannot predict from
their own schema, which makes the schema stop being the contract.

#### MIGRATE-041

> A host **MUST** determine absence by the key not being present on the config
> object, rather than by the value being falsy.

**Target:** host

Rationale (non-normative): the two tests agree on almost every fixture anybody
writes and disagree on the values authors are least likely to report as a bug.
This is the requirement that is most likely to be implemented as a one-character
shortcut and least likely to be caught by the tests written alongside it.

#### MIGRATE-042

> A host **MUST NOT** treat the values `false`, the number zero, or the empty
> string as absent.

**Target:** host

Rationale (non-normative): the concrete form of MIGRATE-041, written out because
the abstract statement is the one an implementer agrees with and then violates.
Each of the three is a legitimate value for a field a widget author would
reasonably declare: `false` for a boolean, zero for a number, the empty string
for a string the author deliberately cleared. Treating any of them as absent
refuses to publish a document whose author can see, on screen, that the field is
filled in — and leaves them nothing to do about it.

#### MIGRATE-043

> A host's derivation **MUST** descend into the fields of object groups and into
> the fields of each item of a repeatable group.

**Target:** host

Rationale (non-normative): a walk over top-level properties alone passes every
test written against a flat fixture, and there is no flat fixture that fails to
make the omission visible. It also reports nothing on the exact case this
section was written for: a required defaultless field inside a repeatable group
item is where a migration most often leaves a hole, because a record adding a
field to a group has to add it to every existing item and cannot invent the
values. A nested widget that always publishes clean is the symptom.

A repeatable group with no items has no fields to report, which is correct
rather than a gap — there is no item, so there is no hole in one.

## 16. What is gated

#### MIGRATE-044

> A host **MUST** refuse to publish content while any field of that content needs
> attention.

**Target:** host

#### MIGRATE-045

> A host **MUST NOT** gate opening or rendering content on a field needing
> attention.

**Target:** host

Rationale (non-normative): this pair is the reconciliation the whole document has
been building toward, and getting the two the wrong way round produces a product
that refuses to show an author the document they need to fix.

Old content still opens, because opening is how the hole gets filled. Somebody
still has to fill in the new required field, and publishing is the moment at
which they are committing the document to the learners who will read it — the one
point in the lifecycle where a hard stop costs nothing but the author's attention
and buys correctness for everyone downstream. Rendering is already published
content in front of a learner whose author may be asleep, and refusing to render
it would punish the learner for the author's absence.

A note on what this is not (non-normative): needing attention is about absence.
A field holding a value that violates its subschema is an ordinary validation
error and gates publishing through the ordinary validation path, with no
reference to migration at all. The two are separate because they are answered by
different questions — "is this value acceptable" against "is there a value" — and
because a host that folded them together would report a missing required field as
a validation error, which tells an author their input was rejected when in fact
no input was ever given.

## 17. The chain is reported

#### MIGRATE-046

> A host **MUST** make the applied chain available to the person editing the
> content, including each applied step's `changelog` and its `lossy` flag.

**Target:** host

Rationale (non-normative): an author whose document changed under them is owed
the account of what changed. Every member of the record in §1 exists to be
readable at this moment, and a `lossy` step that is not reported is a silent data
loss the author had no opportunity to notice — the failure this specification
refuses in the parser, in the channel, and here.

It ends support conversations too. "Declared revision 3, applied 4 through 7,
step 5 failed" is a sentence that resolves a ticket in a minute, and it is
unreconstructable after the fact from anything else in the system: the content
that arrived at revision 3 no longer exists, and the records that transformed it
report nothing on their own.

The requirement says what must be available, not how it is presented. A host may
show the chain inline, behind a disclosure, or in a log the author can open;
what it may not do is apply a chain and say nothing.
