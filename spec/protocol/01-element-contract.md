# 01 — Element contract

**Specification:** Grout Interactive Content Protocol
**Version:** `0.10.0-draft` — **Draft**
**Requirement ID section prefixes:** `LIFECYCLE`, `FOCUS`

This document defines the contract a widget element satisfies: the states it
passes through, the complete set of services it may ask a host for, and the one
method a host or a container calls on it. Read
[`00-conformance.md`](./00-conformance.md) first — it fixes the requirement-block
markup and the identifier scheme this document uses.

## 1. Scope

The contract in this document is the whole third-party-facing surface. Nothing
else in this specification adds a method, a property, or a service to it. That
is a deliberate property and §3 states it normatively, because a surface that
grows by accretion is a surface no third party can implement once and trust.

Two conformance targets appear here. Lifecycle and focus requirements apply to
the **widget** target unless the requirement text names the host. Service
delivery and preference push apply to the **host** target.

### 1.1 What this document does not fix

The contract is specified in terms of what flows in which direction and whether
it can fail. It is not specified in terms of a transport. A host that calls a
widget's methods directly and a host that reaches the widget across a message
port are both satisfying the same requirements, and a widget written against
this document cannot tell them apart. The transport itself is specified
elsewhere; nothing in this document may be read as constraining it.

## 2. Lifecycle

The lifecycle is written as a sequence of **observable states**, not as a
sequence of callback names. A widget implemented directly on the platform's
element base class, with no library beneath it, has no `firstUpdated` and no
`onMount` to speak of, and it must be able to conform anyway. Every requirement
below is therefore phrased as something an observer outside the element can
check.

The states, in order: **constructed**, **host-acquired**, **configured**,
**rendered**. A widget may then be **disconnected** and **reconnected** any
number of times, and is eventually **removed**.

### 2.1 Construction

#### LIFECYCLE-001

> Constructing a widget element **MUST NOT** produce any effect observable
> outside the element other than the initialisation of the element's own
> fields.

**Target:** widget

Rationale (non-normative): the constructor runs when the element is upgraded,
which a host does not fully control — it happens on parse, on registration, and
on cloning, and it can happen for an element that is never inserted into a
document. Anything the constructor does, it does at a moment nobody chose. The
three prohibitions below are the specific cases this has to rule out, and they
are stated separately because each is separately testable.

#### LIFECYCLE-002

> A widget element's constructor **MUST NOT** perform network access.

**Target:** widget

#### LIFECYCLE-003

> A widget element's constructor **MUST NOT** read or write learner state.

**Target:** widget

#### LIFECYCLE-004

> A widget element's constructor **MUST NOT** record an event or otherwise emit
> telemetry.

**Target:** widget

Rationale (non-normative): a widget constructed as part of a document fragment
that is discarded before insertion would otherwise record an attempt that never
happened. The state and telemetry services also do not exist yet at construction
time — the host has not been acquired — so a constructor that uses them is
either reaching around the contract or silently failing.

#### LIFECYCLE-005

> Constructing a widget element **MUST** succeed when no host is present.

**Target:** widget

Rationale (non-normative): this is what makes a bare widget on a plain page
possible at all, and it is the precondition for the no-op default host in
LIFECYCLE-007. A constructor that throws without a host makes the widget
unusable in exactly the situation a third-party author will first try it in.

### 2.2 Host acquisition

#### LIFECYCLE-006

> A widget **MUST** acquire its host through the host-discovery handshake before
> invoking any host service.

**Target:** widget

Rationale (non-normative): the handshake is a plain event dispatched by the
widget and answered by the nearest host. It is specified as an event rather than
as a shared object obtained from a context or dependency-injection library
because such a library is a dependency, and a dependency inherited from this
specification is a dependency every implementer inherits regardless of toolchain.
An event is a platform feature; it costs an implementer nothing.

#### LIFECYCLE-007

> A widget whose discovery handshake is not answered **MUST** continue to render
> and to function, behaving as though a host had answered and every service it
> provides had succeeded with no effect.

**Target:** widget

Rationale (non-normative): the no-op default host is what makes the viewer
opt-in rather than mandatory. Without this requirement, the standalone story
holds only for widgets that happen to need no services, which is to say it holds
for the widgets nobody needs a protocol for.

### 2.3 Configuration

#### LIFECYCLE-008

> A host **MUST** deliver a widget's configuration by setting the element's
> `config` property to a JSON value.

**Target:** host

Rationale (non-normative): a property rather than an attribute, because an
attribute is a string and a string has to be parsed, and every parse is a place
where the boundary between data and code can be argued about. A property carries
the value already structured.

The property is named because a widget cannot read an unnamed one. Earlier
revisions said "a property" and stopped, so a widget written from this text
alone had to find `config` in a host's source
([`questions/cold-run-1.md`](../questions/cold-run-1.md), C1). The value is the `config` of the widget's entry in the content envelope
([`02-content-envelope.md`](./02-content-envelope.md)), handed over unchanged.
This is an amendment to the requirement's text under CONFORM-003; the
identifier and the target are unchanged, and the reference host already set
this property.

#### LIFECYCLE-009

> A widget **MUST NOT** interpret any part of its configuration as code, including
> by evaluating it, by constructing a function from it, by importing a module
> named by it, or by inserting it into the document as markup.

**Target:** widget

Rationale (non-normative): this is the requirement the project's whole security
posture rests on. Code and content are separate privileges: code arrives through
a deliberate, audited install of a pinned and hashed module, and content arrives
as inert JSON that any author can write. A configuration field that reaches an
evaluator collapses the two, and it collapses them silently — the widget still
works, and the privilege separation is simply gone. Note that this requirement is
not satisfied by validating the configuration first. A validator constrains
shape; it does not make an evaluated string safe.

#### LIFECYCLE-010

> A widget **MUST NOT** present interactive content to the learner before its
> configuration has been delivered.

**Target:** widget

Rationale (non-normative): an interactive control that appears before it is
configured invites a response the widget cannot score, and it produces a visible
change of state under the learner's hands. A widget with no configuration to
wait for satisfies this trivially.

#### LIFECYCLE-011

> A widget **MUST** accept a replacement configuration in place, without
> requiring the host to remove and recreate the element.

**Target:** widget

Rationale (non-normative): a host that must recreate an element to change its
configuration destroys focus, scroll position, and any un-persisted interaction
state every time an author edits a field. This is the requirement an authoring
environment depends on.

#### LIFECYCLE-027

> A widget **MAY** declare a static method named `checkConfig` on its element
> class, taking a configuration and an options object. When the options object
> carries a `locale` member, it is the BCP 47 language tag the host prefers for
> the method's messages.

**Target:** widget

Rationale (non-normative): a host that publishes content wants to know, before a
learner sees it, whether the widget will accept it. A form schema answers part of
that, and only part: a widget may refuse a configuration for a reason no schema
keyword expresses, such as a passage whose blank markers do not parse. Without a
place to ask, that verdict is private, and the first person to learn of a slip
is a learner looking at a refusal notice. This method gives the widget's own
verdict an address. It reports the widget's own rules, not validity against its
form schema: that check is the host's, made when it accepts content
([`11-form-schema.md`](./11-form-schema.md) FORM-055), so the method asks the
widget only what it alone decides. A host calls it as a method of the
class, `WidgetClass.checkConfig(config, options)`, as any static method is
called; a widget whose implementation reads `this` may rely on that.

#### LIFECYCLE-028

> A widget's `checkConfig` **MUST** return an array: empty when the widget would
> accept the configuration, and otherwise holding one object per problem, each
> with a `pointer` member, a JSON Pointer (RFC 6901) into the configuration, the
> empty string naming the whole configuration, and a `message` member, a
> non-empty string written for the person authoring the content.

**Target:** widget

Rationale (non-normative): a verdict a host can only display as "invalid" sends
the author hunting. A pointer lets the host put the problem against the field
that holds it, which is where the author is looking, and the message says what
to change in the widget's own words, because only the widget knows its rule.

#### LIFECYCLE-029

> A widget's `checkConfig` **MUST** be synchronous, **MUST NOT** have side
> effects, and **MUST** be callable before the element is defined, constructed,
> or connected, and without access to a document.

**Target:** widget

Rationale (non-normative): a host asks while an author is editing, often about a
widget that is not on the page and never will be, and sometimes about many
widgets at once before a publish. A method that needed a mounted element, a
document or a round trip could not be asked in those moments, and a method that
changed something would make asking unsafe.

#### LIFECYCLE-030

> A widget that declares `checkConfig` **MUST NOT** present interactive content
> for a configuration for which the method reports a problem, and **MUST NOT**
> refuse, on configuration grounds, a configuration for which it reports none.

**Target:** widget

Rationale (non-normative): the method is only worth asking if its answer is the
widget's real verdict. A widget whose method and whose rendering disagree turns
the host's check into a promise the learner's page then breaks, in either
direction. Which notice the widget shows for a refused configuration stays the
widget's choice.

#### LIFECYCLE-031

> A host **SHOULD** call a widget's `checkConfig`, where the widget declares one,
> before publishing content containing that widget, and **SHOULD** show each
> problem to the author against the field its pointer names. A host **MUST NOT**
> treat a widget's not declaring `checkConfig` as a refusal, and **MUST** treat a
> call that throws, or that returns anything other than the shape LIFECYCLE-028
> fixes, as a refusal.

**Target:** host

Rationale (non-normative): the method is optional, so its absence says nothing
about the configuration. A call that fails is different: the host asked and got
no verdict, and publishing on no verdict is the silent pass this method exists to
prevent. The host's own checks, such as validation against the form schema, are
unchanged by any of this.

### 2.4 Disconnection, reconnection, and removal

#### LIFECYCLE-012

> A widget that is disconnected from the document and later reconnected **MUST**
> retain its configuration across the disconnection, without the host delivering
> it again.

**Target:** widget

Rationale (non-normative): moving an element within a document disconnects and
reconnects it. A widget that treated that as a fresh start would lose its
configuration whenever a container reordered its children.

#### LIFECYCLE-013

> A widget **MUST NOT** record an event or otherwise emit telemetry while it is
> disconnected from the document.

**Target:** widget

Rationale (non-normative): a disconnected widget is not part of what the learner
is looking at, so an event it records did not happen to anybody. This is also the
lifecycle counterpart of FOCUS-002's fourth case: a disconnected widget is inert
in both directions — it neither reports nor accepts focus.

#### LIFECYCLE-014

> A widget **MUST** release every timer, observer, and event listener it
> registered outside its own subtree when it is disconnected from the document.

**Target:** widget

Rationale (non-normative): a widget that keeps a resize observer or a document
listener alive after removal is a leak that a host cannot clean up, because the
host does not know what the widget registered. Resources inside the widget's own
subtree are collected with it and need no explicit release.

#### LIFECYCLE-015

> A widget **MUST** tolerate removal from the document at any point in its
> lifecycle without throwing.

**Target:** widget

Rationale (non-normative): removal is not a state the widget reaches by its own
progress; it is something done to it, and it can happen between any two other
states — including between host acquisition and configuration, which is the case
implementations most often miss.

## 3. The host-service surface

The complete surface, as a table. This table is informative; LIFECYCLE-016
through LIFECYCLE-024 are the normative text.

| Service                       | Direction     | Shape                                          | Can fail       |
| ----------------------------- | ------------- | ---------------------------------------------- | -------------- |
| Read state                    | widget → host | request / response                             | yes            |
| Write state                   | widget → host | request / response                             | yes            |
| Record event                  | widget → host | fire and forget                                | not observably |
| Announce                      | widget → host | fire and forget, queued by the host            | not observably |
| Language and user preferences | host → widget | pushed                                         | n/a            |
| Focus                         | host → widget | method call on the element, returning a result | n/a            |

#### LIFECYCLE-016

> The services a widget may obtain from a host **MUST** be exactly the six listed
> in §3, and no more.

**Target:** specification

Rationale (non-normative): the list is closed. This is the requirement that makes
"implement six things and you are done" a true statement a third party can plan
against, and it is the requirement a later contributor will want to relax first.
Six is not a target; it is the count of what survived asking, of each candidate,
whether a widget can be written without it.

#### LIFECYCLE-017

> A service added to the surface defined in §3 **MUST** be published as a minor
> revision of this specification.

**Target:** specification

#### LIFECYCLE-018

> A service added to the surface defined in §3 after a widget's claimed
> specification revision **MUST NOT** be required of that widget.

**Target:** specification

Rationale (non-normative): adding to the surface requires a spec minor, and the
added service is optional for widgets written against an earlier revision. Those
two obligations are what stop the closed list from being closed in name only: a
host cannot make a new service mandatory by shipping it, and a widget that
ignores it is still conformant against the version it claims. They are written as
two requirements rather than one sentence because each is separately verifiable,
and because a requirement carrying two obligations reliably gets implemented as
one.

#### LIFECYCLE-019

> A widget **MUST** treat an unsuccessful or absent response to a state-read
> request as meaning that no prior state exists.

**Target:** widget

#### LIFECYCLE-020

> A widget **MUST NOT** treat a state-write request as having succeeded before
> the host's response reports success.

**Target:** widget

Rationale (non-normative): both state operations are request/response and both
can fail — storage is remote, bounded, and outside the widget's control. A widget
that assumes success shows the learner a saved answer that was not saved.

#### LIFECYCLE-021

> A widget **MUST NOT** depend on a response to a recorded event.

**Target:** widget

Rationale (non-normative): event recording is fire and forget. The host may batch
it, defer it, or hand it to an adapter that has not connected yet, and none of
that is the widget's concern. A widget that waits for an acknowledgement has made
telemetry a blocking dependency of its own behaviour.

#### LIFECYCLE-022

> A widget **MUST NOT** depend on whether or when an announcement it enqueued is
> delivered.

**Target:** widget

Rationale (non-normative): announcement is fire and forget from the widget's
side. Delivery order, spacing, and the interaction with focus movement are the
host's obligations and are specified in
[`07-accessibility.md`](./07-accessibility.md).

#### LIFECYCLE-023

> A host **MUST** deliver the content language and the user preferences to a
> widget by setting the properties `contentLanguage`, `reducedMotion` and
> `contrast` on the element, before the widget first renders.

**Target:** host

Rationale (non-normative): pushed, not pulled. The reason a widget must not read
these from its own environment instead is an accessibility requirement and is
stated in [`07-accessibility.md`](./07-accessibility.md).

This requirement is unchanged in force. It is, and remains, the timing
requirement: what it demands is that delivery happen **before the widget first
renders**, and that is the only obligation it has ever carried that A11Y-010 and
A11Y-011 do not. The three names are here by reference to those two — which
define the properties, their value spaces and the widget's fallback — so that a
host implementer reading the lifecycle in order is not sent to another document
to learn what it is that must arrive early. Naming them in both places and
defining them in one is the arrangement that keeps a single source of truth
without making the timing requirement unreadable on its own.

The identifier is unchanged. CONFORM-003 forbids renumbering a published
identifier, and every conformance claim made against this requirement so far
references this one — so this is an amendment to an existing requirement's text,
not a new requirement about delivery timing and not a second requirement placed
beside the first. The conformance target is untouched at `host`, and no host that
satisfied this requirement's timing before today has been made non-conformant by
the naming: what changes is that a host can now be shown to have satisfied it.

#### LIFECYCLE-024

> A conformant implementation **MUST** satisfy the service semantics in §3
> independently of the transport used to carry them.

**Target:** host

Rationale (non-normative): the same contract has to hold when the host calls the
widget in the same document and when it reaches the widget across a message port
in an isolated frame. Writing the semantics against a transport would mean
re-specifying them the first time the transport changed, and every widget written
against the first transport would become non-conformant without changing a line.

## 4. Focus

A container moves focus into a widget. It does so in response to a keystroke,
which means it has one synchronous opportunity to do it: once the keydown has
been handled, the browser may have moved focus elsewhere, and a focus change
after that point is a jump the learner did not ask for. That constraint is what
fixes the signature.

#### FOCUS-001

> A widget element **MUST** expose a method named `focus` that takes no
> arguments, returns synchronously, and returns the boolean `true` if and only
> if the call moved focus into the widget.

**Target:** widget

Rationale (non-normative): synchronous, and boolean — `focus(): boolean` in the
notation of a typed language, though the requirement is stated in prose because
the contract is not a TypeScript contract. The alternatives were considered and
rejected on the record. A method returning nothing is the one-shot
break this method exists to avoid — the return value cannot be added later
without changing a contract third parties have already implemented, which is
precisely why the method ships before any container calls it. A method returning
a promise lets a widget finish an animation before answering truthfully, but it
moves the focus handoff across a microtask, and a focus handoff that crosses a
microtask is a documented source of focus-loss bugs: the keystroke that caused it
has already been handled. A widget that cannot take focus at the moment it is
asked returns `false` and lets the caller move on; it does not defer.

#### FOCUS-002

> A widget **MUST** return `false` from `focus`, without moving focus, in each of
> the following cases: it contains no focusable content; it is inside a collapsed
> or otherwise hidden region; it has not yet been hydrated; or it is not
> connected to the document.

**Target:** widget

Rationale (non-normative): four cases, enumerated so that a container can rely on
`false` meaning the same thing everywhere. The fourth — a widget not connected to
the document — is the case a caller reaches by holding a reference across a
re-render, and it is specified here rather than left open because the plausible
alternative reading is that a disconnected element should focus itself in
anticipation of being reinserted. It should not: focus on a disconnected element
goes nowhere the learner can see, and a widget that returned `true` would have
told the caller a lie the caller cannot check cheaply. It is inert, like
LIFECYCLE-013's other direction, and FOCUS-003 applies to it exactly as it
applies to the other three.

#### FOCUS-003

> A caller that receives `false` from `focus` **MUST** move on to the next focus
> candidate.

**Target:** widget

Rationale (non-normative): without a specified obligation, every container
invents a different fallback — one leaves focus where it was, one focuses its own
root, one does nothing at all — and keyboard behaviour becomes
implementation-defined across content that was authored once. This requirement is
the reason the enumeration in FOCUS-002 is worth having: an enumerated failure
with an unspecified consequence is not actually specified.

#### FOCUS-004

> A caller **MUST NOT** call `focus` on the same widget more than once in
> response to a single focus attempt.

**Target:** widget

Rationale (non-normative): the four cases in FOCUS-002 are all states a widget
cannot leave inside the same task, so a retry cannot succeed and a retry loop
cannot terminate. This is the other half of FOCUS-003 — move on, and do not come
back around.

#### FOCUS-005

> A widget **MUST NOT** return `true` from `focus` unless the element that now
> holds focus is within the widget's own subtree, including within its shadow
> root.

**Target:** widget

Rationale (non-normative): the return value is only useful if it is honest.
Returning `true` after moving focus somewhere else — or after moving nothing —
makes a container stop searching, and the learner's focus is left wherever it
happened to be.

#### FOCUS-006

> A widget **MUST NOT** move focus as a side effect of receiving a configuration,
> a language value, or a user preference.

**Target:** widget

Rationale (non-normative): focus moves when the learner acts or when a caller
asks. A widget that grabs focus when its configuration is delivered steals the
caret from whatever the learner was doing, and in an authoring environment it
does so on every keystroke the author types into an editing field.

## 5. Neutrality

#### LIFECYCLE-025

> A requirement of this specification **MUST NOT** require a widget to use a
> particular framework, element base class, decorator syntax, build toolchain, or
> module bundler.

**Target:** specification

Rationale (non-normative): this is a requirement on the specification rather than
on an implementation, and it is verified by review. It is written down because
the failure it prevents is not one anybody commits deliberately — it is committed
by writing a requirement in terms of the thing the author happened to be using,
and then everybody who implements the specification inherits that thing. A
requirement whose satisfaction depends on a specific framework is a defect in this
specification, as `00-conformance.md` §2.1 already states.

#### LIFECYCLE-026

> A requirement of this specification **MUST NOT** name a vendor-specific
> extension point, diagnostic code, or product.

**Target:** specification

Rationale (non-normative): also a requirement on the specification, also verified
by review. A protocol that carries one vendor's hook names is that vendor's
protocol with a public document attached, and no second implementer will treat it
as neutral no matter what the licence says.
