# 04 — Standalone mode

**Specification:** Grout Interactive Content Protocol
**Version:** `0.10.0-draft` — **Draft**
**Requirement ID section prefix:** `STANDALONE`

A widget must work when there is nothing else on the page. This document
specifies what that means, how a widget finds out whether a host is present, and
the one carve-out it makes to the prohibition in
[`03-module-topology.md`](./03-module-topology.md) on a module registering its
own element. The requirement-block conventions are defined in
[`00-conformance.md`](./00-conformance.md).

## 1. Standalone is a host that does nothing

The wrong way to read this document is as a second operating mode with its own
code paths. Standalone mode is not a mode. It is the ordinary contract, with a
host that answers every call and performs no effect. A widget does not detect
it, branch on it, or degrade into it — a widget always talks to a host, and
sometimes that host is the one that does nothing.

That framing is what makes the guarantee cheap to keep. A widget with a
standalone branch has two code paths, one of which is exercised only by the
author and never in production, and the specification would have to say what
each service does in each of them. With a no-op host there is one path, and the
difference between a page with a host and a page without one is entirely in the
observable effects of the services the widget calls.

#### STANDALONE-001

> A widget element placed on a page where no host is present **MUST** render and
> function.

**Target:** widget

Rationale (non-normative): this is the requirement the rest of the document
exists to make achievable. A widget author must be able to put the bare element
on a page, open it, and see the thing work — no viewer, no build step, no
configuration. If that does not hold, the element contract is not really a
contract with the platform; it is a contract with one implementation of a host.

#### STANDALONE-002

> A widget **MUST NOT** vary its behaviour according to whether a host or the
> default host answered discovery, except in the observable effects of the
> service calls it makes.

**Target:** widget

Rationale (non-normative): the permitted difference is real and is worth stating
precisely. A state read against the default host returns no stored state, so a
widget starts clean; telemetry emitted into it goes nowhere. Those are effects of
the services, and a widget behaves identically in both cases in the sense that
matters: it makes the same calls, in the same order, and handles the same
results.

## 2. Host discovery

Discovery has to work for a widget that uses no framework, so it is specified as
an event on the element and nothing more. The specification deliberately names
no library, injection mechanism, or shared-state facility for this, because
naming one would make it a dependency of conformance — and a widget built on the
platform alone must be able to satisfy every requirement here.

#### STANDALONE-003

> A widget **MUST** attempt host discovery by dispatching a composed, bubbling
> discovery event from its element.

**Target:** widget

Rationale (non-normative): composed and bubbling because the host is, by
construction, outside the widget's shadow root and may be several ancestors
away. Dispatching from the element rather than from the document means the
answer can depend on where the widget is, which is what allows two hosts on one
page.

#### STANDALONE-004

> A host **MUST** answer a discovery event synchronously, during the dispatch of
> that event.

**Target:** host

Rationale (non-normative): the alternative is a widget that cannot tell "there
is no host" from "the host has not answered yet", and must therefore guess with
a timeout. Every such widget picks a different timeout, and the shortest one is
wrong on a slow machine. A synchronous answer makes absence immediately
decidable: the dispatch returns, and either the event carries a host or there is
none.

#### STANDALONE-005

> A widget whose discovery event returns unanswered **MUST** use a default host
> that implements every service of the host contract as a no-op, with the single
> exception of the language and user preferences service, which that default
> host performs: it delivers the content language and the user preferences it
> can observe of its own environment, before the widget first renders.

**Target:** host

Rationale (non-normative): the exception is a finding rather than an editorial
tidy-up, and this paragraph records what was found. §3 of
[`01-element-contract.md`](./01-element-contract.md) closes the host-service
surface at six, and "Language and user preferences" is one of the six. This
requirement, as first published, required a default host to implement every one
of those services as a no-op. LIFECYCLE-023 is a MUST on a host to deliver
the content language and the user preferences before the widget first renders.
The default host is a host. The two requirements therefore contradicted each
other from the day both existed, and an implementation whose preference push did
nothing was arguably already non-conformant against one of them.

The contradiction is resolved in LIFECYCLE-023's favour, and the reason is not a
preference between two equally good readings. A preference nobody delivers is a
preference the widget guesses — in either direction, and silently. A widget that
defaults reduced motion to absent runs every animation at a learner who asked
their operating system for none; a widget that defaults it to present withholds
motion from a learner who never asked. A widget guessing an accessibility
preference is precisely the outcome LIFECYCLE-023 and A11Y-011 exist to prevent,
so a reading that produces it cannot be the right one. Reading the other way
costs the no-op host one behaviour and costs the guarantee of §1 nothing: a
widget still makes the same calls in the same order and still does not branch on
which host answered.

The amendment does not cross into the widget, and saying so is the point of this
paragraph rather than an afterthought. A11Y-012 forbids a widget determining
the content language, the reduced-motion preference or the contrast preference by
reading its own environment, including by querying a user preference media
feature. That prohibition binds widgets only, it is untouched by this amendment,
and it is what the amendment depends on being true: the read is legitimate here
because it is a host performing it. In an embedded deployment the widget's
environment is not the learner's environment, which is why the obligation sits
where it does — and a default host, which by construction shares the learner's
page, is the one host for which its own environment and the learner's are the
same thing.

"The user preferences it can observe" is the whole of what is required, and it is
deliberately not "the preferences the learner holds". A default host has no
embedding to ask and no account to consult; it has the user preference media
features and nothing else. Where even those cannot be queried — a document with
no browsing context, a runtime with no media-query facility — the honest report
is the not-preferred value, because a widget has one motion path and one
reduced-motion path and cannot act on an absence. What is forbidden is leaving
the property unset, which returns the decision to the widget's own default and
is the failure this amendment closes.

The identifier is unchanged. CONFORM-003 forbids renumbering a published
identifier, and every conformance claim made against this requirement so far
references this one — so this is an amendment to an existing requirement's text
and its conformance target, not a new requirement about a new service and not a
second requirement placed beside the first. The service surface is untouched: it
is still the six of §3, so LIFECYCLE-017's spec-minor rule for adding a
service is not engaged. The conformance target moves from `widget` to `host`
because the obligation the amended text carries is one a host implementation
either performs or fails to.

## 3. Where the default host lives

#### STANDALONE-006

> The default host **MUST** be distributed with the widget, in the widget base
> package where the widget is built on one and in the widget's own module where
> it is not, rather than in a host or viewer implementation.

**Target:** widget

Rationale (non-normative): this is normative rather than an implementation
detail because getting it wrong silently destroys the guarantee. If the default
host ships in the viewer, then obtaining a default host requires loading the
viewer, and standalone mode — a widget on a page with no viewer — requires the
viewer. The requirement it is supposed to satisfy would be contradicted by its
own implementation, and the contradiction would be invisible in any test that
happens to have the viewer loaded.

Earlier revisions said only "in the widget base package", which a widget written
on plain `HTMLElement` cannot satisfy literally, because it has no base package
([`questions/cold-run-1.md`](../questions/cold-run-1.md), B2). Such a widget
carries its default host in its own module, which is what the requirement was
always protecting: a default host that arrives with the widget. This is an
amendment to the requirement's text under CONFORM-003; the identifier and target
are unchanged, and no widget that satisfied it before is made non-conformant.

#### STANDALONE-007

> A default host **MUST** resolve every host service call successfully, without
> performing the effect the service names and without throwing.

**Target:** widget

Rationale (non-normative): resolving rather than throwing is what keeps the
no-branching property of §1 true. A default host that threw would force every
widget to wrap every service call, which is a standalone branch written in a
different shape. The failure this avoids is the common one: a widget that works
under a host and produces an unhandled rejection the first time an author drops
it on a bare page.

## 4. The registration sidecar

A widget module never registers its own element — MODULE-010. That prohibition
is what lets a host own naming and lets two pinned versions of one widget
coexist. But a bare element on a page with no host needs to be registered by
someone, and the only remaining candidate is the distribution itself. The
sidecar is that carve-out, made into a separate file so that it is visible.

#### STANDALONE-008

> A widget distribution **MAY** ship a registration sidecar: a second entry point
> whose only behaviour is to import the widget's main module and register its
> element under the suggested tag name that module exports.

**Target:** widget

#### STANDALONE-009

> A widget distribution **MUST NOT** register its element from any module other
> than a registration sidecar, which is the only place registration is
> permitted.

**Target:** widget

Rationale (non-normative): the reason this is a separate entry point, rather
than a flag or a side effect of importing the main module, is testability. The
conformance assertion behind MODULE-010 is "importing the module must not mutate
the element registry", and it is checked by instrumenting the registry and
importing the module. A flag makes that assertion conditional on the flag, and a
side-effectful main module makes it simply false — in either case the module
topology guarantee stops being something the suite can prove and becomes
something the specification asserts. A separate file keeps the assertion
unconditional: one entry point registers, every other one does not, and which is
which is visible in the distribution's file list.

#### STANDALONE-010

> Content **MUST** reference a widget by the pinned URL of its main module and
> never by the URL of its registration sidecar.

**Target:** host

Rationale (non-normative): a sidecar loaded by a host would register the element
under the suggested tag name, which is exactly the naming decision MODULE-016
gives the host — and the collision it causes appears only on the second piece of
content that uses the same widget. The sidecar exists for pages that have no
host. Content is, by definition, loaded by one.

## 5. Late hosts

A widget dispatches discovery once, when it first connects, and the answer it
gets is the answer it keeps. That leaves one way for a page to go wrong: a host
that is not listening yet when the widget asks. The widget takes the default
host, and from then on a working host sits on the page talking to nobody.

The obligation to prevent this belongs to the host, and this section places it
there.

#### STANDALONE-011

> A host **MUST** attach its discovery event listener before it registers the
> widget's element and before it connects that element to the document.

**Target:** host

Rationale (non-normative): the requirement is phrased against those two
operations rather than as "a host must be listening early" because the loose
phrasing is not falsifiable. There is no moment called "early" that an
implementation can be tested against, whereas element registration and element
connection are two specific operations with observable ordering — and a host
performs both of them itself, so it can satisfy this without cooperation from
anything else on the page.

This cannot be fixed on the widget's side, which is why the obligation was
relocated rather than split. `customElements.define()` upgrades matching elements
that are already in the document, and the upgrade algorithm enqueues the
connection callback as a custom-element reaction — so by the time any code the
host might run after `define()` executes, the widget has already dispatched
discovery. There is no later tick for a host to occupy. A host that registers
first and listens second has already lost the race, and no amount of care inside
the widget changes that.

Two alternatives were considered and refused. Re-dispatching discovery on some
later signal, and a host-announcement protocol that widgets adopt, both make a
widget capable of changing hosts partway through its life. Such a widget owes an
answer for state it already read from the host it is leaving and for telemetry it
already emitted into it, and there is no good answer — each implementation would
invent a different one, and content would behave differently depending on which
it met. Making a late host a host defect costs one requirement that a host can
trivially honour. Making it a widget's problem costs every widget an adoption
path nobody would test.

Earlier drafts of this section recorded the edge as unresolved and asked the
first implementation that hit it to raise a specification issue rather than
invent an answer privately. This requirement is that answer. The widget-side half
is CHANNEL-006 in [`10-host-channel.md`](./10-host-channel.md), which requires a
widget to attempt discovery exactly once and treat the outcome as final; the two
are only reasonable together.
