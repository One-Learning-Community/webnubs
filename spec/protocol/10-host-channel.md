# 10 — Host services channel

**Specification:** Grout Interactive Content Protocol
**Version:** `0.10.0-draft` — **Draft**
**Requirement ID section prefix:** `CHANNEL`

A widget and a host have to find each other, agree that they can talk, agree what
the widget is allowed to ask for, and then exchange calls that always end. This
document specifies those four things. It does not specify what the host services
*do* — that is [`01-element-contract.md`](./01-element-contract.md) §3, and the
surface there is closed at six by LIFECYCLE-016 and is not reopened here. It also
does not specify the framing a transport uses to carry a call, which is a
deliberate omission and is argued for in §4. The requirement-block conventions
are defined in [`00-conformance.md`](./00-conformance.md).

The shape of the connection is fixed by one constraint stated in
[`04-standalone.md`](./04-standalone.md): a widget must be able to tell "there is
no host" from "the host has not answered yet" without guessing a timeout. That is
why the handshake is split. The revision check and the connect function arrive
synchronously, during the dispatch of the discovery event, so both host absence
and host incompatibility are decidable before the dispatch returns. Only the
connection itself — the capability grant, and on an isolated transport the port
exchange — is asynchronous.

## 1. Discovery and the handshake

STANDALONE-003 requires a widget to dispatch a composed, bubbling discovery event
and STANDALONE-004 requires a host to answer it synchronously. Neither says what
the event is called or what an answer consists of, which is enough to write a
widget and a host that both conform and cannot talk to each other. This section
closes that.

#### CHANNEL-001

> A widget's host-discovery event **MUST** have the type `webnubs:host`.

**Target:** widget

Rationale (non-normative): STANDALONE-003 requires the dispatch and leaves the
name open, and an unnamed event is not a handshake — two conformant
implementations can miss each other entirely. The colon is a namespace rather
than decoration: it leaves room for further protocol events under one prefix
without any of them being mistaken for an element name, because the reserved
element tag prefix of MODULE-013 uses a hyphen and cannot collide with a colon.

#### CHANNEL-002

> A host answering a discovery event **MUST** set the protocol revision it
> implements on that event's `detail.version`, and a connect function on that
> event's `detail.connect`, before the dispatch of the event returns.

**Target:** host

Rationale (non-normative): this is what makes STANDALONE-004's synchronous answer
expressible as something a widget can check. The widget dispatches, the dispatch
returns, and the `detail` either carries both fields or it does not. No host means
no fields, and the default host of STANDALONE-005 applies; an unusable revision
means the fields are present and the widget refuses. Both outcomes are reached
with no timer, which is the property the split handshake exists to buy.

The two property names are part of the wire format rather than an implementation
detail, and they are stated here because an obligation to set "both the revision
and a connect function" is not checkable without them. CHANNEL-001 already names
the event, for the reason that an unnamed event is not a handshake; an event whose
payload has unnamed fields fails at the same point and one step later. A widget
reading any other name receives `undefined` from a fully conformant host, and the
failure is silent rather than loud: CHANNEL-004's comparison has no revision to
compare, so the widget either refuses a host it should have accepted or proceeds
without having checked, depending on how it was written. Two implementations can
satisfy every other sentence in this section and still be unable to speak to each
other.

The property is named `version` while this document calls the value a revision,
and the mismatch is deliberate rather than an oversight. The noun in the prose
describes what the value means — the revision of this specification, per
CHANNEL-003 — and `version` is the shorter conventional name for a field of that
kind. There is one value, not two: a widget that looks for a revision under a
second name will not find one.

#### CHANNEL-003

> The revision a host announces during discovery **MUST** be the revision of this
> specification that the host implements.

**Target:** host

Rationale (non-normative): one version line, and it is the one this specification
already publishes. A separate channel version would be a number with no published
meaning, joinable to nothing, and it would immediately raise the question of which
of the two a conformance claim was made against. Announcing the specification
revision means the handshake and the conformance claim are already denominated in
the same units.

#### CHANNEL-004

> A widget **MUST** treat a host as compatible if and only if the two announced
> major revisions are equal and the host's minor revision is greater than or equal
> to the widget's.

**Target:** widget

Rationale (non-normative): this is the rule LIFECYCLE-017 and LIFECYCLE-018
already imply, stated as an arithmetic a widget can run. Services are added by
minor revision, and a service added after a widget's claimed revision is not
required of that widget — so a newer host running an older widget has everything
that widget will ask for, and the reverse does not. The boundary is inclusive: a
host whose minor revision *equals* the widget's is compatible, and that case is
the common one rather than an edge. It is stated explicitly because "greater than
or equal" is exactly the kind of phrase that gets implemented as a strict
comparison by someone reading quickly, and the resulting failure — every widget
refusing every host of its own revision — looks like a broken handshake rather
than an off-by-one.

#### CHANNEL-005

> A widget that discovers an incompatible host **MUST NOT** adopt that host or
> substitute the default host of STANDALONE-005 for it, and instead renders a
> notice naming both the host's announced revision and its own inside its own
> shadow root.

**Target:** widget

Rationale (non-normative): the default host exists for one situation — no host
answered — and reusing it here would be the worst available outcome rather than a
graceful one. On a page that has a working host, a widget quietly talking to a
no-op would render, accept a learner's answers, and route every one of them and
every telemetry event into nowhere. Nobody notices until a report comes back
empty, weeks later, with no error anywhere to explain it. Refusing visibly is
strictly better than degrading invisibly.

The notice is addressed to the person who assembled the page, because that person
is the only one who can act on it. It is written in terms a content author can act
on — two revisions that do not match, and which component announced which — and it
carries no internal path, no stack, and no detail of the widget's implementation.
A learner may be looking at it, and a diagnostic aimed past the reader at a
developer is both useless to the person in front of it and a disclosure nobody
authorised.

#### CHANNEL-006

> A widget **MUST** attempt host discovery exactly once, when it first connects to
> a document, and treat the outcome of that attempt as final for the life of the
> element.

**Target:** widget

Rationale (non-normative): the alternative is a widget that changes hosts partway
through its life, and such a widget owes an answer for state it already read from
the host it is leaving and for telemetry it already emitted into it. There is no
good answer, and each implementation would invent a different one. Making the
outcome final removes the question. The host-side obligation that makes this safe
— that a host is listening before it connects a widget element — is STANDALONE-011
in [`04-standalone.md`](./04-standalone.md) §5, and the two requirements are
meaningless apart: this one is only reasonable because that one is required.

## 2. Capabilities

A capability declaration says what a widget calls. It is read by three parties who
must not be able to disagree — the administrator auditing an install, the host at
connect time, and the conformance suite — so it is one declaration in one place,
readable without running the widget.

#### CHANNEL-007

> A widget's main module **MUST** export a frozen array named `capabilities`.

**Target:** widget

Rationale (non-normative): a static export is readable without instantiating the
widget, without a document, and without a host, so the administrator approving an
install reads exactly the array the host will later enforce against. A value
computed at construction time could differ between the audit and the run, and the
difference would be undetectable from the manifest. The export sits alongside the
element class and suggested tag name that MODULE-011 already requires; it does not
replace either of them and does not rename either of them. A widget module after
this revision exports three things rather than two.

#### CHANNEL-008

> Every entry of a widget's `capabilities` export **MUST** be one of `readState`,
> `writeState`, `recordEvent`, or `announce`.

**Target:** widget

Rationale (non-normative): four, not six. The other two services of the closed six
are host-initiated — preferences are pushed to the widget under LIFECYCLE-023, and
`focus` is mandatory on every widget under FOCUS-001 — so neither is declinable by
a widget or refusable by a host, and listing them would suggest otherwise. The
declaration therefore means exactly one thing, and an administrator can read it as
one sentence: this is what the widget calls.

Note the name collision, which is real and is not a naming accident to be tidied
up. [`02-content-envelope.md`](./02-content-envelope.md) §8 defines
`requiredCapabilities` on the content envelope. Those are *deployment*
capabilities — an open set, describing what a deployment must be able to render —
and they are refused by the host at render time. These are *service* capabilities:
a closed set of four, describing what a widget calls. They are different sets with
different lifetimes and different enforcement points, and a host that validated one
against the other would reject correct content.

#### CHANNEL-009

> A widget **MUST NOT** call a host service it did not declare in its
> `capabilities` export.

**Target:** widget

Rationale (non-normative): this is the obligation the declaration creates on the
widget's side. The next two requirements are what make it observable rather than a
promise, and they are deliberately written as obligations on the host.

#### CHANNEL-010

> The object a host's connect function resolves to **MUST** carry every declarable
> service name, with each name the widget did not declare bound to a function that
> throws in the caller's realm, naming the service, the widget, and the
> declaration that would permit the call.

**Target:** host

Rationale (non-normative): the enforcement is structural rather than procedural.
A host that builds the object by picking from a complete service map has no code
path by which an undeclared call reaches a service, so a host implementer cannot
forget the check — as against a check written at the top of each service, which
will be written correctly in the first host and forgotten in the second. Binding
the undeclared names to throwers rather than omitting them is what makes the
failure legible: the widget author gets an error at their own call site, in their
own realm, naming the one line that fixes it, rather than a `TypeError` about
calling `undefined`.

This throw is the only throw in the entire service surface. Everything else that
can go wrong is an unsuccessful response under CHANNEL-016. That asymmetry is
deliberate and worth reading twice: an undeclared call is a programming mistake in
the widget, discoverable before the widget is ever installed, and it should be
loud during development. A timeout is a runtime condition every widget must handle
in production, and a throw would be the wrong shape for it.

Freezing the object is an honesty boundary and **not** a security boundary. The
widget and the object share a realm and hold the same privileges; a widget that
wants to reconstruct a service it did not declare can do so, and nothing in this
specification prevents it. What the frozen object prevents is a widget quietly
patching a thrower out of its own grant and then claiming conformance — the
accident and the casual shortcut, not the determined adversary. INTEGRITY-011
requires an integrity guarantee to name where it is enforced and what happens when
the mechanism is absent, and that is why this paragraph says which of the two this
is instead of leaving an implementer to infer the stronger claim from the word
"frozen". Capability enforcement that actually holds against a hostile widget lives
at install time, in the deliberate and audited decision to install those exact
bytes.

#### CHANNEL-011

> A host **MUST** refuse a call naming a service the widget did not declare,
> independently of any grant object it handed to that widget.

**Target:** host

Rationale (non-normative): CHANNEL-010's object is client-side, and a hand-rolled
widget — the widget this project exists to make possible — may never construct it
at all. A host that enforced capabilities only through the object it handed out
would therefore enforce nothing against precisely the implementer whose
independence is the point. The two requirements are one guarantee written at both
ends.

The refusal is an unsuccessful response under CHANNEL-016 carrying the code
`refused`. It is never a marshalled error object: an `Error` does not survive
being cloned across a transport with its subclass, its own properties, or its
`code` intact, so a refusal sent as an error arrives as something the widget
cannot reliably read.

#### CHANNEL-012

> A host **MUST** grant every declarable service that a widget declares.

**Target:** host

Rationale (non-normative): a declaration is a ceiling, never a floor. There is no
partial grant and no capability negotiation, because all six services are
mandatory under LIFECYCLE-016 — a host that has them cannot decline to provide
one. This is what keeps "implement six things and you are done" a true statement,
and what keeps a matrix of degraded modes out of every widget: what a widget must
handle is service *failure*, which LIFECYCLE-019 and LIFECYCLE-020 already
require; what it must not be made to handle is service *absence*, which is a
combinatorial problem it would have to solve for every subset.

A deployment that genuinely cannot persist state expresses that as service
behaviour rather than as a withheld capability — an unsuccessful write, a read
that finds nothing — which is exactly what the no-op default host of
STANDALONE-007 already does and exactly what widgets are already required to
handle. The audit value of the declaration is untouched by this: an administrator
reading a manifest without `writeState` still knows the widget can never write
state, and CHANNEL-011 still enforces it.

## 3. Calls, cancellation, and failure

Two of the four widget-initiated services are request/response and can fail. This
section fixes how a caller cancels one, how one is guaranteed to end, and the one
shape every failure arrives in.

### 3.1 Call shapes (non-normative)

The normative text says what each call must do. This table says what each call
looks like, because a widget written from the requirements alone otherwise has to
read a host's source to learn its argument order
([`questions/cold-run-1.md`](../questions/cold-run-1.md), C2 and C3). It adds no
obligation; where it and a requirement disagree, the requirement governs.

| Call                                  | Arguments                                                        | Result                                                                                 |
| ------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `detail.connect(request)`             | `{ capabilities, widgetName? }`: the `capabilities` export (CHANNEL-007) and a name for diagnostics | a promise of a frozen object carrying `readState`, `writeState`, `recordEvent`, `announce` (CHANNEL-010) |
| `readState(scope, options?)`          | the scope below; `{ signal }` (CHANNEL-013)                      | a promise of `{ ok: true, found, value }` or a failure shape (CHANNEL-015, CHANNEL-016) |
| `writeState(scope, value, options?)`  | the scope; a JSON value (STATE-001); `{ signal }`                | a promise of `{ ok: true }` or a failure shape                                         |
| `recordEvent(event)`                  | one event object, discriminated on `verb` (TELEMETRY-002)        | `undefined` (CHANNEL-017)                                                              |
| `announce(message)`                   | a string                                                         | `undefined`                                                                            |

`recordEvent` takes one argument, the whole event: `recordEvent({ verb, payload })`,
never `recordEvent(verb, payload)`.

**The scope** is `{ contentInstanceId, widgetId }`, the two halves of the state key
of ENVELOPE-011, and a widget passes it as the first argument of `readState` and
`writeState`. How a widget learns the two values is not yet specified: no
requirement obliges a host to tell it. The reference viewer sets both as
properties of those names on the element, alongside `config` (LIFECYCLE-008) and
before the element is connected; other hosts, the conformance suite's own among
them, may not. A widget that has no values for them passes empty strings.

The argument is a courtesy and not an authority. A host that has its own context
should key state by the scope it derived for that widget (ENVELOPE-011 to
ENVELOPE-013) and not by what a widget sends, because honouring a widget-supplied
scope would let one widget reach another's state. The reference viewer does this.
The conformance suite's minimal host keys by the scope it is sent, which is safe
only because it hosts one widget at a time.

#### CHANNEL-013

> A host's state-read and state-write services **MUST** accept a final options
> argument carrying an `AbortSignal`.

**Target:** host

Rationale (non-normative): the platform's own cancellation primitive, so a
vanilla implementer already knows it and this specification names no library to
get it. It composes for free with `AbortSignal.timeout()` and `AbortSignal.any()`,
which is how a per-call deadline and a caller's own cancellation combine without
either side inventing a protocol for it, and it gives a widget's disconnection
path an obvious hook for abandoning calls it will never use the answers to.

Cancellation is best-effort at the host, and the specification says so rather than
implying otherwise. By the time any cancellation reaches a host across a
transport, the call has already settled at the caller under CHANNEL-014 — the
caller's deadline does not wait for the host's acknowledgement, and a cancelled
call resolves immediately. A host that ignores cancellation entirely is
conformant and merely wasteful: it will finish work whose result nobody reads.
What cancellation buys is that the host *may* stop early, not that it will.

#### CHANNEL-014

> Every state-read and state-write call **MUST** settle within a deadline the
> calling widget controls and whose expiry does not depend on the host.

**Target:** widget

Rationale (non-normative): the failure this exists to catch is a host that never
resolves — and a host that never resolves is also a host that never fires its own
timeout, so a deadline enforced at the host is exactly the deadline that is absent
when it is needed. The guarantee has to live at the caller, where it can be kept
without the peer's cooperation. A host may enforce limits of its own, and should;
that is in addition to this, never instead of it.

The default is five seconds, and it is a default rather than a constant: a widget
overrides it per call. Naming a number matters more than the number does. Without
one, every widget picks its own, the shortest is wrong on a slow machine or a slow
network, and a learner sees a failure that is really a mis-tuned constant in a
widget nobody thought to look at.

#### CHANNEL-015

> A host service call **MUST NOT** reject or throw, except for the refusal
> required by CHANNEL-010.

**Target:** host

Rationale (non-normative): LIFECYCLE-019 and LIFECYCLE-020 are already written in
terms of an unsuccessful *response* rather than a thrown error, so a rejecting
call would put two failure mechanisms in a contract that describes one. The
practical failure is the one STANDALONE-007 already exists to prevent: a widget
that omits a `try`/`catch` produces an unhandled rejection, and the first person to
see it is an author who dropped the element on a bare page and expected it to work.
One shape, one check.

The cost is real and is stated here rather than left for an implementer to
discover. Cancelling a call resolves it with a failure code instead of rejecting
it with the platform's `AbortError`, which is a deliberate divergence from the
convention every other cancellable platform API follows. A developer who writes
`catch (e) { if (e.name === 'AbortError') … }` out of habit will find that branch
never runs. The uniformity is judged worth it, because the alternative reintroduces
the rejection path for exactly one case and thereby requires every caller to
handle both mechanisms after all.

#### CHANNEL-016

> An unsuccessful host service call **MUST** resolve to an object whose `ok` is
> `false` and whose `code` is exactly one of `timeout`, `aborted`, `refused`,
> `transport`, `payload`, or `budget`.

**Target:** host

Rationale (non-normative): the set is closed for the same reason the telemetry
verb vocabulary is closed. Free text is how two hosts spell one failure two ways,
and once they have, no report can join across them and no widget can branch on
them. Six values, fixed:

- `timeout` — the caller's deadline under CHANNEL-014 expired before an answer
  arrived. The host may still be working; the caller has stopped waiting.
- `aborted` — the caller's own `AbortSignal` fired before an answer arrived.
- `refused` — the host declined the call under CHANNEL-011, because the widget did
  not declare the service it named.
- `transport` — the connection carrying the call failed or was closed, so no
  answer can arrive on it.
- `payload` — a value could not cross the channel, because the argument or the
  response was not something the structured clone algorithm can clone
  (CHANNEL-018).
- `budget` — the host declined the write because committing it in full would
  exceed the capacity of the store the state is written to.

`budget` is added by this revision, and the requirement it completes is
STATE-014: a host that cannot commit a write within the budget must report the
failure to the widget that attempted it. Until this revision there was no code
for that fact, so a conformant host had to spend one of the other five on it.

The one it would have spent is `refused`, and that is the case this member
exists to make impossible. `refused` has a published meaning — the host declined
the call under CHANNEL-011, because the widget did not declare the service — and
a widget branching on it is branching on "I asked for something I am not allowed
to ask for". That is a manifest error, permanent for the lifetime of the
installed widget, and the only correct response to it is to stop calling. An
over-budget write is the opposite in every respect: the widget is allowed to
write, the call was well-formed, and a smaller payload would have succeeded. A
widget that cannot tell the two apart must treat both the same way, so it either
retries a permanently-refused call forever or abandons a write it could have
made fit — and STATE-014's whole purpose is to leave that decision with the only
component equipped to make it.

The distinction is not softened by prose in an unsuccessful response, because
CHANNEL-016's shape carries no prose. The code is the entire vocabulary, and a
distinction that is not in the code is not available to a consumer at all.

Adding a member is a specification minor and never a patch, and the reason is
worth stating rather than asserting. CHANNEL-004 makes an older widget
compatible with a *newer* host, so a widget written before this revision can and
will be handed a `budget` code it has no case for. That is safe, and it is safe
for a structural reason rather than by luck: LIFECYCLE-020 requires a widget to
treat a write as successful only when the response reports success, so the check
that matters is on `ok` and not on `code`. An unrecognised code reaches the
widget's fallback branch and is handled as the unsuccessful write it is —
STATE-019 holds, and the learner is not told their work is saved. What the new
member buys such a widget is nothing; what it buys a widget that knows about it
is the ability to respond *well* rather than merely safely. A minor is the right
increment for a capability that is additive to correct behaviour rather than
required for it.

The successful shapes are unchanged from
[`01-element-contract.md`](./01-element-contract.md) §3 and are repeated here only
so that the pair is visible in one place: a successful read resolves to
`{ok: true, found, value}` and a successful write resolves to `{ok: true}`. A
widget that checks `ok` first handles every case this specification defines, and
LIFECYCLE-019 falls straight out of the check — an unsuccessful read means no
prior state, so the widget starts clean.

#### CHANNEL-017

> The `recordEvent` and `announce` services **MUST** return `undefined`.

**Target:** host

Rationale (non-normative): LIFECYCLE-021 and LIFECYCLE-022 forbid a widget from
depending on a response to either, and a resolved promise is an invitation to
await one. A widget that awaits a fire-and-forget service has made telemetry or an
announcement into a blocking step of its own rendering, which is the failure those
two requirements exist to prevent — and it will have done so while satisfying the
letter of both, because awaiting a promise that always resolves is not, strictly,
depending on a response. Returning nothing removes the invitation.

## 4. Transport independence

A host may call a widget's services directly in the same document, or carry them
across a message port to an isolated frame. The same widget code has to work both
ways, unmodified. That is a strong claim, and it is only true if the more
permissive transport is held to the narrower one's constraints.

#### CHANNEL-018

> Every argument and every response crossing the channel **MUST** be a value the
> structured clone algorithm can clone.

**Target:** widget

Rationale (non-normative): the asymmetry this closes is the one most likely to
falsify everything else in this section. Functions, DOM nodes, symbols and proxies
cannot cross a message port at all, and a class instance that does cross arrives
stripped of its prototype, its accessors, and its private fields. A widget
developed against a same-realm host can pass any of those and work perfectly —
right up until the first time anyone runs it under isolation, at which point it
fails in a way that looks nothing like the change that caused it, because the
change was made months earlier by someone else.

The constraint is stated against the platform's own algorithm rather than against
a list of permitted types on purpose. A hand-written list will disagree with the
platform on some edge — getters, private fields, a `Proxy` — and the disagreement
surfaces as a widget that passes a conformance suite and fails in production.
Naming the algorithm means the two transports are held to one definition that
neither this specification nor an implementation gets to reinterpret.

#### CHANNEL-019

> A host **MUST NOT** require a widget to know the framing it uses to carry host
> services over a message port.

**Target:** host

Rationale (non-normative): specifying the framing would make it a permanent public
contract — every future change to it a breaking change to this specification — in
exchange for an interoperability nobody has asked for, since a widget and the host
that isolates it are always deployed together. It would also put real
implementation burden on the vanilla implementer this project exists to serve,
who would have to write a message correlator to satisfy a requirement about a
deployment mode they may never use.

What makes the omission affordable is that a host isolating a widget supplies the
frame-side half itself: something inside the isolated document answers discovery
synchronously and relays across the port, so the widget speaks only the contract
in §1 and §3. A third party implements discovery, and isolation costs them
nothing. Should cross-vendor pairing across a port ever become a real requirement,
a normative framing can be added without invalidating anything written here.

#### CHANNEL-020

> A widget's satisfaction of any requirement of this specification **MUST NOT**
> depend on which transport carries its host services.

**Target:** widget

Rationale (non-normative): LIFECYCLE-024 states this for the service semantics of
§3 of that document. This states it as a property of the whole specification,
which is the form a conformance suite can actually test: run every requirement's
assertion under each transport and compare, rather than maintaining a list of
requirements someone judged transport-sensitive. A list would be wrong the moment
a requirement was added and nobody updated it, and it would be wrong silently.

## 5. Grading under an uncooperative host

The requirements above can each be satisfied by a widget that still breaks the
first time a host is slow. A widget that reads state and renders correctly only
because the read happened to resolve before first paint passes every assertion in
§3 and is broken in production. Catching that needs a property over the whole
specification rather than another test.

#### CHANNEL-021

> A widget's satisfaction of any requirement of this specification **MUST NOT**
> depend on a host service call resolving quickly, or at all.

**Target:** widget

Rationale (non-normative): a dedicated block of channel tests cannot catch this,
because the defect is not in the widget's channel handling — the widget awaits
correctly, checks `ok` correctly, and handles the failure codes correctly. The
defect is a render path that assumed an answer had already arrived. Stated as a
property over every requirement, it is checkable by grading the widget twice and
comparing, which is what the next requirement is about.

#### CHANNEL-022

> A conformance run that grades one widget under both a cooperative and an
> uncooperative host **MUST** merge the two outcomes recorded for each requirement
> by the rule stated below, and report the random seed that run drew from as well
> as accepting that seed as an input to a later run.

**Target:** specification

Rationale (non-normative): "the two verdicts must agree" is the obvious rule and
it is ambiguous the moment one run reports `cantTell`, which a run under an
uncooperative host legitimately will. Implemented as equality it raises a false
alarm on every observation the uncooperative host prevented; implemented leniently
it absorbs the `pass`/`fail` divergence the double run exists to produce. An
ambiguity resolved privately inside a reporter is a verdict a third party running
the suite on their own widget cannot predict, so the rule is written here.

The merge rule follows CONFORM-007 and CONFORM-008 rather than inventing a second
logic:

| Cooperative run | Uncooperative run | Merged | Why |
|---|---|---|---|
| `pass` | `pass` | `pass` | The requirement holds under both. |
| `pass` | `fail` | `fail` | The finding this exists to produce: satisfaction depended on the host resolving. |
| `fail` | anything | `fail` | A violation observed is a violation regardless of what happened afterwards (CONFORM-008). |
| `pass` | `cantTell` | `cantTell` | Not a divergence but an unmade observation. Reporting `pass` would exonerate the widget precisely to the extent the uncooperative host prevented looking (CONFORM-007). |
| `cantTell` | `cantTell` | `cantTell` | Nothing was observed either time. |

The seed obligation is the other half of making a finding actionable. An
uncooperative host that varies its delays and refusals randomly will fail a widget
one run in forty, and an unseeded suite that does so is a suite people learn to
re-run until it goes green. A seed that is reported but not accepted as an input is
a number nobody can act on; a seed that is accepted but not reported is a
reproducibility nobody can reach. Both directions are required, so a third party
who hits a failure can hand the maintainer a number that reproduces it exactly.
