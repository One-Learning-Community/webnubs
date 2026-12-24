# 06 — Learner state

**Specification:** Grout Interactive Content Protocol
**Version:** `0.10.0-draft` — **Draft**
**Requirement ID section prefix:** `STATE`

This document specifies how a learner's work is stored: what keys it, how it is
versioned, what happens when a widget meets state it does not recognise, how
much of it there is room for, and what must happen when there is not enough
room. Learner state is the only thing in this system that cannot be
regenerated — a content envelope can be re-exported and a widget module can be
re-fetched, but a learner's half-finished attempt exists in exactly one place.
Every requirement below follows from that.

Read [`00-conformance.md`](./00-conformance.md) first. It defines the two
conformance targets, the requirement-block markup used below, and the identifier
scheme.

## 1. Summary (non-normative)

| Property | Value |
|---|---|
| Key | The tuple of content instance identifier and widget identifier — see `ENVELOPE-011` |
| `stateVersion` | integer ≥ 1. The state's own stamp, independent of everything else |
| `payload` | inert JSON. Opaque to everything except the widget that wrote it |
| Unrecognised state | Discarded, not migrated; the discard is reported |
| Budget | 4096 encoded bytes, **provisional** — a whole-attempt total including the host's own framing, not a per-widget allowance |
| Over budget | Fails loudly. Never truncated, never partially written |

## 2. What keys learner state

Learner state is keyed by the tuple of the content instance identifier and the
widget identifier. That requirement is normative in the content envelope
document — `ENVELOPE-011` states it, `ENVELOPE-012` forbids the widget-only key,
and `ENVELOPE-013` says where the instance component comes from when the host
has an attempt or placement context of its own. It is not restated here, because
a requirement written down twice is a requirement that can disagree with itself.

What matters for this document is the consequence: the key is a tuple because
two live copies of one piece of content carry the same authored `widgetId`, and
a widget-only key would make one learner's answer overwrite another's. Every
budget and versioning rule below is stated per key, and "per key" means per
tuple.

### 2.1 Where state lives

#### STATE-021

> A widget **MUST NOT** read or write `document.cookie`, Web Storage (`localStorage`,
> `sessionStorage`), IndexedDB or the Cache API, directly or through any module it brings with it.
> The host's state services are the only place a widget keeps anything between sessions.

**Target:** widget

Rationale (non-normative): three reasons, any one of which would be enough.

State is keyed by the content instance and the widget (`ENVELOPE-011`), stamped with its own
version (`STATE-001`), held to a budget (section 5), and discarded out loud when it is not
understood (`STATE-007`). Browser storage is none of those things. A widget that keeps
anything there has stepped around every rule in this document, and the host cannot see it
happen: an operator looking at what a learner has stored is looking at an incomplete answer.
The Cache API is no exception. It is shared by everything on the origin and outlives the
session, so whatever one widget puts there can be read by another widget, or by the next
learner on a shared machine. Its legitimate use, keeping content available offline, belongs
to the host, which serves the content; a widget has no reason to hold a cache of its own.

A host may run widgets in an isolated frame with an opaque origin. There, in Chromium,
Firefox and WebKit, reading `document.cookie`, `localStorage` or `sessionStorage` throws
`SecurityError`; `caches` throws `SecurityError` when read in Chromium and WebKit, and in
Firefox every operation on it is rejected with `SecurityError`. A widget that depends on any
of them works on a bare page and fails under isolation, and isolation is a deployment
decision the widget does not get to make.

"Through any module it brings with it" is there because the first thing to trip this was not a
widget. A server-side DOM shim, shipped to browsers by a build that resolved a dependency
for the wrong environment, copied every global onto itself while loading and so read
`localStorage`; under isolation the read threw and the library never loaded. A widget is
answerable for the code it brings with it.

## 3. State versioning

Learner state carries its own version stamp. Not the envelope's `schemaVersion`,
not the widget's package version — its own.

#### STATE-001

> Stored learner state **MUST** carry a `stateVersion` property whose value is
> an integer greater than zero, assigned by the widget that wrote the state.

**Target:** widget

#### STATE-002

> A widget **MUST NOT** derive the interpretation of stored learner state from
> the content envelope's `schemaVersion`, from its own package version, or from
> the version of this specification.

**Target:** widget

Rationale (non-normative): these are three different facts changing on three
different schedules, and binding them makes each one's change a lie about the
other two. A widget must be able to change the shape of what it stores — because
it added a hint counter, or stopped recording something it no longer shows —
without touching a single piece of published content. Symmetrically, content
must be able to migrate to a new envelope revision without invalidating the
attempts already in flight against it. Two independent version lines is what
buys both, and it costs one integer.

The state version is a monotonic integer for the same reason the envelope's is:
a migration chain is resolved by asking "is this number lower than the one I
understand", which a range or a semver string turns into a question with an
argument attached.

### 3.1 The payload

#### STATE-020

> Stored learner state **MUST** carry a `payload` property holding the widget's
> stored work, composed only of JSON objects, arrays, strings, numbers,
> booleans, and null.

**Target:** widget

Rationale (non-normative): the version stamp needs something to stamp, and the
two are named here because a host has to be able to read the first without
understanding the second. The payload is opaque to everything except the widget
that wrote it — a host stores it, measures it against §5, and hands it back
unchanged — while `stateVersion` sits outside it precisely so that the decision
in §4 can be made without parsing it.

Its identifier is out of document order because identifiers in this
specification are appended and never inserted, per §4.1 of
[`00-conformance.md`](./00-conformance.md). The alternative would have been to
renumber everything after it, which is the churn that rule exists to prevent.

## 4. Unrecognised state: discard, and why that is the honest answer

#### STATE-003

> A widget that reads stored learner state whose state version it does not
> recognise **MUST** discard that state and begin from its clean initial state.

**Target:** widget

#### STATE-004

> A widget that reads stored learner state at a recognised version whose
> structure it cannot interpret **MUST** discard that state and begin from its
> clean initial state.

**Target:** widget

#### STATE-005

> A widget **MUST NOT** partially adopt, repair, or infer the meaning of learner
> state it has discarded.

**Target:** widget

Rationale (non-normative): "discard the learner's work" reads as a shortcut, so
the reason is written down here rather than left to be assumed.

Nobody migrates learner state. Migration code for stored state is written for
the version pair the author was thinking about on the day, is exercised by no
test that has ever seen real data, and runs for the first time in production
against an attempt somebody is in the middle of. The observed failure is not a
crash — it is a widget that reads an older shape, guesses at the missing pieces,
and shows the learner a plausible reconstruction of work they did not do. A
learner cannot tell that apart from their own answers, and neither can the
person they ask about it.

Starting clean is a visible, comprehensible failure: the learner sees an empty
attempt and knows something was lost. Guessing is an invisible one. Between a
failure the learner can see and a failure nobody can see, this specification
takes the visible one, every time.

A widget that genuinely wants continuity across a state-shape change has a
mechanism that does not require guessing: keep reading the old version, keep
writing the old version, and bump the state version only when the old shape is
genuinely gone. The version stamp exists so that decision is the widget's to
make deliberately, not one it makes by accident.

### 4.1 A discard is reported, not silent

#### STATE-006

> A widget that discards learner state **MUST** report the discard to the host.

**Target:** widget

#### STATE-007

> A host **MUST** record a reported state discard in a form an operator can
> later retrieve.

**Target:** host

Rationale (non-normative): the support conversation that follows a lost attempt
is "the learner says their work vanished". Without a record, that question has
two indistinguishable answers — the learner did nothing, or their state was
discarded — and the only available response is to guess at which. One recorded
event separates them. This is cheap to implement and impossible to add
retroactively, because the attempt in question is already gone by the time
anyone wants the record.

The report is not an error. Discarding unrecognised state is the conformant
behaviour, and a host that treats the report as a fault will train its operators
to ignore it.

## 5. The size budget

### 5.1 The number and its unit

#### STATE-008

> A host **MUST** measure learner state against the budget in encoded bytes of
> the serialised payload as the adapter will transmit it to the platform store.

**Target:** host

#### STATE-009

> A host **MUST NOT** measure learner state against the budget in characters, in
> unencoded string length, or in the size of the value before serialisation.

**Target:** host

Rationale (non-normative): this is the requirement that exists because the
alternative has already been shipped by other people. Publish "4096 characters"
and a widget author measures the length of their JSON string, sees 2100, and
believes they are comfortably inside. They are not. Serialisation happens
between their measurement and the store: Base64 inflates by roughly a third
before JSON escaping adds its own overhead, and a payload holding anything
outside ASCII pays again at UTF-8 encoding. The number the platform enforces is
the number of bytes that arrive, and it can be double the number the author
counted.

Stating the unit as *encoded bytes after adapter serialisation* is what makes
the budget a number an author can actually check against, and §7 exists so they
do not have to write the check themselves.

### 5.2 The value

#### STATE-010

> A host **MUST** accept a whole-attempt learner state record of at least 4096
> encoded bytes, measured as the host serialises it for the platform store —
> every widget's payload together with the host's own framing around them.

**Target:** host

Rationale (non-normative): the measurement basis is stated because the other
reading of this sentence cannot be satisfied. 4096 is SCORM 1.2's
`cmi.suspend_data` limit, which is where the number came from, and a host
writing to that store cannot carry 4096 bytes of widget payload *and* the map it
serialises around them — the map has to record which widget each payload belongs
to. Read as a payload-only allowance, this requirement would declare every SCORM
1.2 host non-conformant, on the platform the number was taken from. `STATE-012`
and §8 already say the budget is shared with the host's own bookkeeping; this
sentence had simply stopped short of repeating it.

No framing allowance is named here, because none is fixed. What the framing costs
depends on how many widgets are in the attempt and how long their identifiers
are, and `ENVELOPE-007` puts no bound on the length of a `widgetId`. The host is
the only participant that can compute it, which is the same reason §6.1 makes the
host the allocator.

The value 4096 is **provisional**. It is the SCORM 1.2 `suspend_data` floor, and
it is published now so that widget authors have a number to design against
rather than a gap to guess at. It is pending verification against two real
learning platforms, and the digit may change as a result.

What is *not* provisional is the structure around it: that a budget exists, that
it is expressed in encoded bytes, that it is a whole-attempt total rather than a
per-widget allowance, that the host allocates it, and that exceeding it fails
loudly. Those are settled. A later revision that corrects 4096 to some other
number fills in a value this section already told the reader was provisional —
it does not contradict anything written here. That is the whole reason this
paragraph exists.

#### STATE-011

> A host **MUST NOT** reject a learner state payload solely because it exceeds
> 4096 encoded bytes, where the platform store it writes to accepts more.

**Target:** host

Rationale (non-normative): 4096 is a **smallest permitted maximum** — the least
a conformant host must be able to carry, not the most it may. A host writing to
a store with room for 64 KB is conformant when it uses that room, and clamping
to 4096 in the name of conformance would throw away capacity for nothing.

The distinction matters in the other direction too. A widget author cannot read
4096 as "the space available to me": it is the floor of what any conformant host
will carry for the whole attempt, shared, which is a much smaller promise than
it sounds. §6 says who divides it.

The field-observed failure when a platform's real limit is exceeded is **silent
truncation** — the store accepts the write, keeps a prefix, and returns success.
Nothing downstream reports an error, and the loss surfaces later as an attempt
that reloads into a corrupt or empty state. That behaviour, observed across
multiple LMS implementations, is precisely why §6.2 is written as an absolute
prohibition rather than as guidance.

## 6. The allocator model

### 6.1 One shared budget

#### STATE-012

> A host **MUST** treat the budget as a whole-attempt total shared by every
> widget in the attempt together with the host's own bookkeeping.

**Target:** host

#### STATE-013

> A widget **MUST NOT** assume that any particular share of the budget is
> available to it.

**Target:** widget

Rationale (non-normative): the budget belongs to the attempt, not to the widget,
because the platform store's limit is per attempt. A page with six widgets does
not get six budgets; it gets one, minus whatever the host itself needs to record
about which widgets are present and how far the attempt has progressed.

The host is therefore the **allocator**. It is the only participant that knows
how many widgets are on the page, how much each is currently storing, and how
much of the total its own bookkeeping consumes. A widget knows none of that and
cannot compute it, which is why the requirement above is a prohibition on
assuming rather than an instruction to calculate.

### 6.2 Allocation failure is reported to the widget

#### STATE-014

> A host that cannot commit a widget's learner state within the budget **MUST**
> report the failure to the widget that attempted the write.

**Target:** host

#### STATE-015

> A host **MUST NOT** report success for a learner state write it did not commit
> in full.

**Target:** host

Rationale (non-normative): a host that absorbs an allocation failure leaves the
widget believing the learner's work is saved. The widget then does the thing
that follows a successful save — clears its dirty flag, enables the next
question, tells the learner their answer is recorded — and the loss is
discovered at reload, by the learner, with no path back.

Reporting the failure to the widget is not the same as reporting it to the
learner. The widget is the only participant that knows what the state meant and
what the appropriate response is: retry with less, prompt the learner, or refuse
to advance. Absorbing the failure takes that decision away from the only
component equipped to make it.

## 7. Fail loudly

#### STATE-016

> A host **MUST NOT** truncate, trim, or otherwise shorten a learner state
> payload in order to make it fit within the budget.

**Target:** host

#### STATE-017

> A host **MUST NOT** commit a partial learner state payload; a write that
> cannot be committed in full is not committed at all.

**Target:** host

#### STATE-018

> A host **MUST** surface a failed learner state write in a form an operator can
> observe, in addition to reporting it to the widget.

**Target:** host

#### STATE-019

> A widget **MUST NOT** present a learner's work as saved after a state write it
> has been told failed.

**Target:** widget

Rationale (non-normative): truncation and the partial write are the same data
loss wearing different clothes, and they are named separately because an
implementer who has been told not to truncate will not necessarily read that as
covering "wrote the first four fields, ran out of room, returned". Both produce
a stored value that parses, looks structurally plausible, and is wrong. Both are
worse than no write at all, because no write at all is detectable.

There is no code path in a conformant implementation that serialises an
over-length value and continues. Not a warning-and-continue, not a
best-effort-prefix, not a debug-mode-only check. The over-budget case terminates
in a reported failure, always — which is what "fails loudly" means as an
implementation instruction rather than as a slogan.

The three audiences in `STATE-014`, `STATE-018`, and `STATE-019` are separate on
purpose. The widget needs the failure to decide what to do. The operator needs
it to answer the support ticket. The learner needs the widget not to lie to
them. A host that satisfies only the first has still shipped an attempt that
silently loses work from the learner's point of view.

## 8. Designing state to fit (non-normative)

Nothing in this section is normative. It exists so the budget shapes state
design at authoring time, rather than being discovered during integration when
the shape is already published.

Order-of-magnitude costs, measured as encoded bytes after serialisation:

| What a widget stores | Rough cost |
|---|---|
| A scored single-answer question: selected option, judgement, score | ~150–400 bytes |
| The same, with per-option response history and timings | ~1–2 KB |
| A short free-text response of 200 characters | ~400–600 bytes, more with non-ASCII |
| A drag-and-drop arrangement of a dozen items | ~500 bytes as identifier pairs; several KB as coordinates |

Read those against a 4096-byte whole-attempt total shared with the host's
bookkeeping and the arithmetic is unforgiving: roughly eight to ten scored
questions per attempt at the low end, and two or three widgets that keep
interaction history. That is the real constraint, and it is a design constraint
rather than an implementation detail.

Three habits keep state small, in descending order of effect:

1. **Store answers, not interactions.** A response history is the largest thing
   most widgets are tempted to keep and the least often needed to resume an
   attempt. If it is wanted for analytics, it belongs in telemetry, which is a
   different channel with different limits.
2. **Store identifiers, not content.** The option the learner picked is
   `"b"`, not the full text of option B. The content is in the envelope
   already, and duplicating it into state doubles the cost of every reload.
3. **Store the answer, not what can be recomputed from it.** A score derived
   from a selection costs bytes to keep and cannot disagree with the selection
   if it is never stored.

A widget that needs more room than this allows is telling its author something:
either it is keeping analytics in the resume path, or it is doing the work of
several widgets and the attempt would be better modelled as several.
