# 07 — Accessibility

**Specification:** Grout Interactive Content Protocol
**Version:** `0.10.0-draft` — **Draft**
**Requirement ID section prefix:** `A11Y`

This document specifies the accessibility patterns that follow from putting
interactive content inside a shadow root: what may not cross the boundary, who
owns the live region, where the learner's language and preferences come from, and
what the keyboard does. Read [`00-conformance.md`](./00-conformance.md) first for
the requirement-block markup, and
[`01-element-contract.md`](./01-element-contract.md) for the announcement service
and the preference push these requirements constrain.

## 1. The conformance target (non-normative)

The accessibility target of this specification is **WCAG 2.1 Level AA**.

That target is met in two tiers, and this specification is deliberately explicit
about which of them it gates:

- The **automated tier** is machine-checked by the conformance suite. It is a
  gate: an implementation that fails it is not conformant, and no claim, review,
  or intention substitutes for passing it. Automated checking covers roughly a
  third to a half of WCAG's success criteria — a real fraction, and not the whole.
- The **manual tier** is everything the automated tier cannot decide. This
  specification does not gate it. An implementer makes a claim about it, the
  claim is published with the implementation, and a procurement process weighs it.

The distinction matters because the two are routinely conflated in both
directions. An implementation that passes the automated tier is not thereby
accessible. An implementation that fails it is definitively not, and that is a
cheap and useful thing to know.

Every requirement below is written to be checkable — most by the automated tier,
the rest by review of the requirement's mechanism rather than of its outcome.

## 2. Associations never cross the shadow boundary

#### A11Y-001

> An ARIA attribute whose value is an IDREF or a list of IDREFs — including
> `aria-labelledby`, `aria-describedby`, `aria-activedescendant`,
> `aria-controls`, `aria-owns`, `aria-errormessage`, `aria-details`, and
> `aria-flowto` — **MUST NOT** reference an element in a different shadow root or
> in the document tree outside the referencing element's root.

**Target:** widget

Rationale (non-normative): an IDREF resolves within a single node tree. A shadow
root is a separate node tree, so a cross-boundary IDREF does not resolve to
nothing loudly — it resolves to nothing silently, and the label simply is not
there. Nothing in the DOM reports the failure and nothing visual changes.

This rule is stated strictly, and the strictness is not arbitrary. The platform
work that would relax it does not help in the direction this protocol needs.
ARIA element reflection — setting an element reference on a property rather than
an ID on an attribute — is confined to preview browsers, and where it does work it
resolves only within the same root or toward an _ancestor_ root. A widget
referring to something the host owns is the widget-to-host direction, which is
the one that remains impossible. The Reference Target proposal that would address
it sits behind a flag. Neither is shippable, and a requirement written against
either would be a requirement no implementer could satisfy today.

**This paragraph exists so that a contributor who reads a post announcing
cross-root ARIA does not soften A11Y-001.** Check the direction the feature
supports before proposing a change; the direction, not the availability, is what
rules it out.

#### A11Y-002

> A host that supplies a widget with a label, a description, an error message, or
> any other text that originates outside the widget **MUST** supply it as a
> string-valued property on the element.

**Target:** host

Rationale (non-normative): a string crosses the boundary and an IDREF does not.
The widget then applies the string inside its own root, where the association
resolves. This is why the pattern is a substitution for cross-root association
rather than a workaround for it: the association still exists, it is just made on
the side of the boundary where it can be made.

#### A11Y-003

> A widget **MUST NOT** set an ARIA IDREF attribute whose value names an element
> the widget did not render into its own shadow root.

**Target:** widget

Rationale (non-normative): A11Y-001 constrains where a reference may point;
this constrains what a widget may attempt. A widget that writes an ID it hopes
the host defined is guessing about a tree it cannot see, and the guess fails
silently for the same reason.

## 3. The live region

#### A11Y-004

> A host **MUST** provide exactly one live region for announcements, in the
> host's own node tree.

**Target:** host

#### A11Y-005

> A widget **MUST NOT** create a live region, including by setting `aria-live` on
> an element or by using a role with an implicit live-region semantic.

**Target:** widget

Rationale (non-normative): one region, host-owned. Several live regions on a page
produce overlapping speech with no defined order, and a region inside a widget's
own shadow root is a region the host cannot sequence against anything else. The
host owning the only region is what makes A11Y-006 through A11Y-008 expressible
at all — a queue needs a single consumer.

This also has to hold for the deferred isolation tier, where widgets run inside
frames. A live region inside a frame is unreliable across screen readers, so the
region stays on the host side of the frame boundary and announcements cross it as
data.

#### A11Y-006

> A host **MUST** write queued announcements into the live region one at a time,
> in the order they were enqueued.

**Target:** host

#### A11Y-007

> A host **MUST NOT** write an announcement into the live region in the same task
> as the announcement that preceded it.

**Target:** host

Rationale (non-normative): two mutations of a live region within one task are one
mutation as far as the accessibility tree is concerned. The screen reader sees
the final text and the first announcement is not merely delayed — it is never
spoken. Specifying the separation as a task boundary rather than as a duration is
deliberate: it is a condition an implementation can satisfy exactly and a test can
observe exactly, and it introduces no number that would need a unit and a
rounding rule.

#### A11Y-008

> When a focus move and an announcement are both pending, a host **MUST** complete
> the focus move before writing the announcement into the live region.

**Target:** host

Rationale (non-normative): this is the ordering rule that keeps an announcement
from racing a focus move. Focus first, then speak. The reverse order loses the
announcement: moving focus interrupts speech in progress, so an announcement
written first is cut off mid-word by the accessible name of whatever just received
focus. Without a stated order the outcome depends on how quickly a queue happens
to drain, which is to say it differs between implementations, between machines,
and between runs.

#### A11Y-009

> A host **MAY** drop or coalesce queued announcements from a widget that enqueues
> them faster than the queue drains.

**Target:** host

Rationale (non-normative): the live region is shared, and any widget on the page
can put text into it. A widget announcing in a loop would otherwise starve every
other widget's announcements indefinitely, and the learner would hear one widget
forever. The host is the only party that can see the whole queue, so rate control
is a host concern; a widget cannot implement it because it cannot see the others.
This is a permission rather than an obligation because the right policy depends on
what else the host is doing, and because a host that never needs it should not
have to implement one. Widgets cannot depend on delivery in any case —
`01-element-contract.md` LIFECYCLE-022 already says so.

## 4. Language and preferences come from the host

#### A11Y-010

> A host **MUST** supply the content language to every widget as the property
> `contentLanguage`, carrying a BCP-47 language tag where a language has been
> declared to the host and the empty string where none has — never a tag the host
> inferred, defaulted, or otherwise guessed from an absent declaration.

**Target:** host

Rationale (non-normative): the obligation is unchanged and the name is what is
added. "Supply the content language as a property" named no property, so two
hosts could both satisfy it while writing two different names, and no widget
could be written against both. The name is the whole of the interoperability
here. A host that already delivered this value under some other name is
non-conformant from today, and that is the amendment's intended effect rather
than an accident of it — the unnamed version could not be violated because it
could not be checked.

`contentLanguage` rather than `lang`, and the distinction is a testability one
rather than a matter of taste. `lang` is a global HTML attribute that every
element reflects and inherits from its ancestors, so a widget reading it receives
a value whether or not any host delivered one, and no assertion can tell host
compliance apart from inheritance down the tree from `<html>`. A distinct
property name has no inherited value: its presence is evidence and its absence is
a failure, which is what makes this requirement checkable at all.

A BCP-47 language tag, because that is the value space every consumer of this
value already expects — the HTML `lang` attribute's own, and the one the platform
accessibility APIs consult to choose a voice. Naming an existing tag syntax
rather than inventing one keeps the property meaning exactly what the platform
means by it.

The empty string is named because the absent case is a real state and this
requirement had no word for it. A11Y-011, amended in the same pass, already
carries its absent case in its own vocabulary: `contrast` takes `no-preference`,
which is the state of having expressed no preference rather than a preference for
nothing. A11Y-010 carried no equivalent, and that asymmetry was an incompleteness
in this specification rather than a defect in the hosts that met it. A host with
no declaration to pass on was left choosing between violating the requirement and
inventing a language, and a requirement that can only be satisfied by inventing
something is not a requirement anyone should satisfy. Naming the case restores the
parity between two requirements amended together.

The empty string is not a language tag and is not offered as one. RFC 5646 gives
every tag a primary language subtag, so no conformant tag can mean "none was
declared"; the value space this property carries is therefore the tags plus one
sentinel for their absence, and the sentinel has to be named here because it
cannot be derived from the tag syntax. A widget reading it is reading a report
about the content rather than a description of it, and what a widget then does —
fall back to its own catalog, ask nothing, render as it would for a language it
does not ship — is the widget's own documented policy applied to a fact, which is
not the same thing as the widget inferring the fact.

The prohibition on guessing is a subordinate clause of the single `MUST` above
rather than a second bolded keyword, for the mechanical reason A11Y-011's
rationale sets out at greater length: the extractor that produces
`spec/requirements.json` records the **first** bolded RFC 2119 keyword in a
blockquote and no later one. A second keyword would read as normative to a human
and arrive in the machine-readable register wearing the force of the first, with
`gate:spec` green throughout — a prohibition indistinguishable, to anything that
branches on `keyword`, from the obligation it sits beside. Folded in, it is
carried by the one keyword that is actually recorded.

What the prohibition rules out is the plausible answer rather than the careless
one. A host that answered `en` where nothing was declared would be making a
translation claim on the content author's behalf, and the result is content that
looks finished and is not: a screen reader given a wrong tag does not degrade, it
reads one language with another language's phonetics, which A11Y-012's rationale
already calls unintelligible. That failure is silent in both directions — nothing
in the DOM reports it and nothing visual changes — so the guess is ruled out at
the requirement rather than left to a host's judgement.

`und`, the IANA registry's Undetermined primary subtag, was considered and
rejected. It is a conformant tag and it invents no language, so it would have
satisfied this requirement's earlier text honestly. What rules it out is that
nothing in this specification named it: a widget author reading A11Y-010 had no
way to learn that this was the value they would receive, so adopting it would
reproduce at a different token exactly the divergence this amendment closes.
There is also a consequence a specification should not impose without saying so —
a widget that resolves its catalog on the language being absent would be handed a
tag it does not ship, and would fall through to whatever it does for an unknown
language rather than to whatever it does for an unstated one. Those are different
behaviours, and choosing between them belongs to the widget rather than to a
sentinel this document picked.

The identifier is unchanged across both amendments this text has taken — the one
that named the property and the one that named the absent case. CONFORM-003
forbids renumbering a published identifier, and every conformance claim made
against this requirement so far references this one, so each is an amendment to
an existing requirement's text rather than a new requirement placed beside the
old one. The conformance target is untouched at `host` and the obligation is the
same obligation; what has been supplied is the detail that makes it satisfiable
on purpose, and then the case in which satisfying it means reporting that there
was nothing to supply.

#### A11Y-011

> A host **MUST** supply to every widget, as properties, the learner's preferences
> corresponding to the `prefers-reduced-motion` and `prefers-contrast` user
> preference media features: `reducedMotion`, a boolean; and `contrast`, a string
> taking one of `no-preference`, `more`, `less`, or `custom`, which a widget
> treats as `no-preference` when it does not recognise the value.

**Target:** host

Rationale (non-normative): as with A11Y-010, the obligation is unchanged and the
names are what is added. Two media features were already named here; what was
missing was what a widget should read to learn about them, which left the
requirement stating an obligation no widget could be written against and no
suite could check.

`contrast` carries `prefers-contrast`'s own vocabulary rather than a vocabulary
of this specification's invention, and this is the load-bearing choice of the
three. The media feature has four states — `no-preference`, `more`, `less` and
`custom` — and mirroring them means the property means exactly what the platform
means, that a host has nothing to translate, and that a later need for `less` or
`custom` is a host reporting a state it can now detect rather than a change to
this specification. A boolean named for one direction of a four-state feature was
considered and rejected: it cannot express `less` at all, so it is wrong the
first time anyone needs the other direction, and by then the property name is
published and CONFORM-003 applies to it.

`reducedMotion` is a boolean because `prefers-reduced-motion` has two states and
no third is in prospect. The asymmetry with `contrast` is deliberate and is the
same rule applied twice: each property carries the shape of the media feature
behind it.

A host **may** report only the states it can detect, and the permission is stated
here in the rationale rather than in the blockquote above — deliberately, and for
a mechanical reason worth stating at the code so that a later reader does not
move it back. The extractor that produces `spec/requirements.json` takes the
**first** bolded RFC 2119 keyword in a blockquote and silently ignores every
later one. A second bolded keyword in the block above would therefore read as
normative to a human and be absent from the machine-readable requirement
entirely, which is the worst of both: a claim nothing can check, hiding inside
the file that exists so that claims can be checked. Unbolded here, it is
non-normative by construction under CONFORM-004 and it is honest about being so.
What the permission means in practice: a host that can observe only whether
raised contrast was asked for reports `more` when it was and `no-preference`
otherwise. That is a stated subset rather than a silent one, and it is what makes
the widget's fallback clause necessary rather than defensive.

The widget's obligation is a subordinate clause of the single `MUST` above rather
than a requirement of its own, and the reason is that a fourth identifier would
have to be created for it. CONFORM-003 makes an identifier permanent once
published, the coverage register's not-yet-asserted ceiling may never rise, and
an identifier no assertion emits and no register entry carries fails the coverage
gate — so a new requirement here is mechanically excluded, not merely untidy.
Folding the clause in keeps one keyword, one conformance target, and states the
widget's half where the property it applies to is named. A11Y-012 states the
widget's other half — that it must not go and read these from its own
environment — and is not amended.

The identifier is unchanged. CONFORM-003 forbids renumbering a published
identifier, and every conformance claim made against this requirement so far
references this one — so this is an amendment to an existing requirement's text,
not a new requirement about a new preference and not a second requirement placed
beside the first. The conformance target is untouched at `host`: the obligation
the amended text carries is still one a host implementation either performs or
fails to.

#### A11Y-012

> A widget **MUST NOT** determine the content language, the reduced-motion
> preference, or the contrast preference by reading its own environment, including
> by querying a user preference media feature or by reading a language attribute
> from the document.

**Target:** widget

Rationale (non-normative): in an embedded deployment the widget's environment is
not the learner's environment. The document around the widget belongs to whatever
system embedded it, its language attribute describes that system's interface
rather than the content, and inside an isolated frame the widget cannot see the
learner's page at all. The host is the only party that knows which of these the
learner actually chose.

Content language specifically is worth calling out: a missing or wrong language on
learning content is a documented, recurring barrier, because it decides which
voice and which pronunciation rules a screen reader uses. Content in one language
read with another language's phonetics is not degraded — it is unintelligible.
Getting it from the host makes it correct by construction rather than by every
widget author remembering.

A default host shipped inside a widget's own module (STANDALONE-006) is host code
for the purpose of this requirement, not widget code. When no host answered
discovery, STANDALONE-005 makes the default host deliver what it can observe,
media features included, and it does so by setting the same three properties a
real host sets. The rest of the widget still reads only those properties. A widget
that keeps the two apart passes this requirement however the two are packaged
([`questions/cold-run-1.md`](../questions/cold-run-1.md), C5).

#### A11Y-030

> While the learner's `contrast` preference is `more`, a host **MUST NOT** apply a
> theme value, from its own values or from content, to a token whose declared
> syntax is `<color>`.

**Target:** host

Rationale (non-normative): an author may choose a colour that fails contrast, and
the tools only warn. The learner who asked for more contrast is the one who must
not get that colour, so the widget's own raised-contrast colours, which its
accessibility checks cover, stand instead. Lengths, times, numbers and fonts
still apply: they do not make text harder to tell from its background.

## 5. The keyboard model

The keyboard model is specified as **behaviour**: what a learner presses and what
happens. It is not specified as an implementation. Two conformant widgets may
share no code and no library and still behave identically here, which is the
point — a helper that makes this nearly free for one toolchain's authors must not
become a prerequisite for everybody else's.

Three patterns are specified. The first two are selections, and the difference
between them is not cosmetic. The third, in §5.2, is not a selection at all.

### 5.1 The two selection patterns

#### A11Y-013

> A control offering a single-answer selection among options **MUST** expose
> exactly one stop in the tab order, with the arrow keys moving between options.

**Target:** widget

Rationale (non-normative): this is the pattern usually implemented as a roving
tabindex — one option carries `tabindex="0"` and the rest carry `tabindex="-1"`,
and the values move with the selection. The behaviour is what conformance
requires; the roving tabindex is one way to get it. A learner tabs past a
single-answer question as one thing, because it is one answer.

#### A11Y-014

> A control offering a multiple-answer selection **MUST** expose every option as
> an independently tabbable control.

**Target:** widget

Rationale (non-normative): independently tabbable, not roving. Applying a roving
tabindex to a multiple-answer group is an audit finding, not a stylistic
preference: each checkbox is an independent yes-or-no decision, so a learner must
be able to reach any of them directly rather than arrowing through the others.
The mistake is common because the two patterns look alike on screen, and because
a single implementation for both is tempting. It is worth stating that the
temptation is the bug.

#### A11Y-015

> Arrow-key navigation within a single-answer selection **MUST** wrap in both
> directions: moving past the last option moves to the first, and moving before
> the first option moves to the last.

**Target:** widget

#### A11Y-016

> Within a single-answer selection, the Home key **MUST** move to the first
> option.

**Target:** widget

#### A11Y-017

> Within a single-answer selection, the End key **MUST** move to the last option.

**Target:** widget

Rationale (non-normative): the ends of the list are where two implementations of
one specification quietly diverge. Everybody agrees on what the down arrow does in
the middle. At the last option one implementation wraps, one stops, and one moves
focus out of the control entirely — and a learner who has learned the first
behaviour is lost in the second. Home and End are specified for the same reason:
left unstated, one implementation has them, one does not, and the one that does
not is discovered by a learner who relies on them. Wrapping is chosen over
stopping because the alternative — silently doing nothing at the end of a list —
gives a learner using a screen reader no signal that anything happened.

That reasoning is about a selection, and it does not settle the question for every
list. A11Y-026 reaches the opposite mechanism for a learner-arranged list, from this
same reason, and §5.2 argues why. A reader who meets A11Y-015 alone should not
conclude that this document's answer everywhere is to wrap.

#### A11Y-018

> A multiple-answer selection **MUST NOT** intercept the arrow keys, the Home key,
> or the End key.

**Target:** widget

Rationale (non-normative): in a group of independently tabbable checkboxes these
keys belong to the browser and to the learner's assistive technology, which use
them for reading and for navigating the surrounding content. Taking them over
breaks reading navigation to provide movement the learner already has through Tab.

### 5.2 The third pattern: a list the learner arranges

A list whose order is itself the answer is not a selection. Nothing is chosen —
everything is already chosen — and what the learner changes is a relation between
items rather than a property of one. Neither pattern above covers it. This section
calls such a control a **learner-arranged list**, and the pattern it specifies is a
**move operation**: one operation carries one item to an adjacent position, the item
keeps focus, and invoking the operation again moves it again.

#### A11Y-023

> An operation that changes the order of a learner-arranged list **MUST** be
> reachable and operable without a pointer gesture.

**Target:** widget

Rationale (non-normative): this is stated as reachability and operability, and
deliberately not as a number of stops in the tab order. A11Y-013 fixes a stop count
for a single-answer selection because the options there are one answer; the
equivalent sentence written for this pattern would be wrong in a way that is
measurable. Whether a control appears in a user agent's default tab sequence at all
is a user-agent property, not a widget's: on at least one engine within this
specification's browser support the platform excludes an entire class of control from
that sequence unless the learner has enabled a system setting, so a requirement
phrased as a stop count would fail a correct widget on that engine while passing the
same widget on the others. The obligation stated here is one a widget can always
meet, because it is about what the widget requires rather than about what the
platform offers: a pointer gesture must not be the only route to the operation.

**This document therefore fixes no tab-order model for this pattern, and the absence
is a decision rather than an omission.** A11Y-013 and A11Y-014 fix one for the two
selection patterns because those two diverge at exactly that point and a learner
meets the divergence immediately. Here the divergence that matters is in what the
operation does, which the requirements below fix, and the stop count is left to the
implementer because no wording of it survives contact with all three engines.

#### A11Y-024

> A widget **MUST** expose each move operation of a learner-arranged list as an
> activatable control.

**Target:** widget

Rationale (non-normative): the operation is the unit of this pattern, not the key.
A widget whose keyboard route and whose control route are two implementations of one
move will diverge the first time one of them is changed, and the divergence is
invisible because both still appear to work — a control that moves the item but omits
the announcement is a silent widget for exactly the learner the announcement exists
for. Requiring the control also gives a learner who uses a pointer but cannot perform
a dragging gesture a route that a drag-only implementation does not have.

A later version of the accessibility standard this specification targets adds a
success criterion about dragging movements. This document's gate is 2.1 and does not
claim it, and A11Y-024 is not written in order to satisfy it. Wording the pattern as
an operation rather than as a key yields the pointer-alternative property anyway, at
no cost today, which is the whole reason to prefer that wording.

#### A11Y-025

> After a move operation has changed the order of a learner-arranged list, focus
> **MUST** remain within the item that moved.

**Target:** widget

Rationale (non-normative): this is what makes a second invocation mean what the
learner expects. Without it the second invocation moves whatever item happened to
land where focus was, so a learner who invokes the same operation twice moves two
different items and the list scrambles under someone who cannot see it happening.

Within, rather than on, because an item in this pattern is a region with content and
its own controls inside it, and where exactly focus lands among those is an
implementation's business. What the requirement forbids is focus leaving the moved
item — landing on a neighbour, on the container, or nowhere.

Note what the requirement does not say. It does not say the item at the new position;
it says the item that moved. Those are the same element only once the widget has
re-rendered, and a widget that restores focus by position rather than by identity
will, wherever its rendering is asynchronous, place focus on the item the moved one
displaced — which is the precise failure this rule exists to prevent, arriving
through the fix for it.

#### A11Y-026

> A move operation that would carry an item beyond either extremity of a
> learner-arranged list **MUST** leave the order unchanged.

**Target:** widget

#### A11Y-027

> A widget **MUST** enqueue an announcement for every move operation it performs on a
> learner-arranged list and for every one it refuses.

**Target:** widget

Rationale (non-normative): **the asymmetry between A11Y-026 and A11Y-015 is
deliberate, and it is argued here so that a later reader does not file it as an
oversight and restore the symmetry.** A11Y-015 requires arrow navigation within a
single-answer selection to wrap in both directions, and its rationale gives the
reason in its own words: wrapping is chosen over stopping because the alternative —
"silently doing nothing at the end of a list" — "gives a learner using a screen
reader no signal that anything happened". That reason is honoured here in full and
its mechanism is inverted. What A11Y-015 objects to is the silence, not the stopping.
A11Y-026 stops; A11Y-027 removes the silence.

The mechanism has to invert because the two operations do different things. Wrapping
a selection moves the learner's attention: nothing about the content changes, and the
worst outcome is that they arrive somewhere they did not expect and act again.
Wrapping a reorder moves the learner's answer. The first item carried past the
nearest extremity would land at the far one — not a navigation that overshot but the
most destructive single edit this pattern offers, produced by the very invocation a
learner makes when they have already arrived where they were going, in a widget that
is under no obligation to offer an undo, triggered by the learner who by construction
could not see it happen. The same principle — never silent — applied to two
operations whose consequences differ is not an inconsistency between two
requirements. It is what A11Y-015's rationale is already reasoning about when it says
that the ends of a list are where two implementations of one specification quietly
diverge.

A11Y-027 states what must be announced and deliberately does not re-legislate how.
A11Y-004 puts the region in the host's tree and A11Y-005 forbids a widget owning one;
A11Y-006 and A11Y-007 fix the order and the spacing of what the host writes; A11Y-008
completes the focus move first; and A11Y-009 leaves coalescing to the host, which is
the only party that can see the whole queue. A widget that rate-limited its own
announcements would be guessing about a queue it cannot observe, and would drop the
one announcement the host was about to deliver.

#### A11Y-028

> An announcement enqueued for a move operation **MUST** convey which item the
> operation addressed and that item's position in the list.

**Target:** widget

Rationale (non-normative): an announcement that something moved, without saying what
or to where, tells a learner that their answer changed and leaves them to discover
how by reading the whole list again. The item and its position are the two facts that
make the announcement a substitute for having seen the move. A refusal carries the
same two facts for the same reason: "that did not move, and you are still at position
one of five" is a signal, where a bare refusal is a puzzle.

The words themselves are not this document's business. The content language belongs
to the host under A11Y-010, so a widget that composed a fixed sentence in one language
would be wrong for a reason unrelated to this requirement. What is required is that
the announcement carry the two facts, in whatever language the host has supplied.

#### A11Y-029

> The set of keyboard events a widget acts on within a learner-arranged list **MUST**
> be exactly the set of keyboard events whose default action it prevents there.

**Target:** widget

Rationale (non-normative): stated as an equality because both halves of it fail in
practice, and they fail in opposite directions.

Acting on an event means consuming it and responding, which includes refusing. A
widget that declines a move at an extremity under A11Y-026 and announces the refusal
under A11Y-027 has acted on that event, and must prevent its default action like any
other it acted on. Reading "acts on" as "changed the order" would put the refusal
outside both halves of the equality, which is where a page would scroll underneath a
learner who had just been told nothing moved.

A widget that acts on an event without preventing its default action leaves the
platform's own behaviour running underneath its own. This is not hypothetical for
this pattern: measured on all three engines within this specification's browser
support, a plausible keyboard route for a move operation is already bound by the
platform to scrolling by approximately one viewport, so the learner's item moves and
the page leaps at the same moment. A widget that prevents defaults for events it does
not act on takes keys away from the learner's assistive technology, which uses them
for reading and for navigating the surrounding content — A11Y-018's rationale states
the general form of that mistake.

The equality is also what makes the requirement gradable without naming a key. An
assertion can sweep a candidate set wider than any one widget's answer and check that
the two sets coincide; the candidates the widget does not claim are the control in the
same run, so a widget that consumed everything and a widget that consumed nothing both
fail. The requirement is scoped to this pattern because that is what this revision
decided; it is not an amendment to what the two selection patterns owe.

### 5.3 What backs the third pattern, and what does not (non-normative)

**There was nothing to copy, and the settled parts of the field are all negative.** No
general authoring guidance for interactive components covers this pattern; the closest
artefact that literature offers is an example rather than a pattern. The two
accessibility attributes once intended for it were withdrawn a major version ago and
nothing has replaced them since. The mechanism most often offered in their place is
pointer-only and answers no keyboard question at all — not partially, not badly, not
at all. Where the field does have live implementations, they disagree with one another
about fundamentals, including about how a lifted item is moved, so specifying that
family would have meant taking a side in a disagreement its own participants have not
settled. This specification owns this pattern rather than adopting one, and says so
here rather than implying provenance it does not have.

**What the requirements above are backed by, stated plainly.** They rest on the
automated tier and on measurement at the document layer across all three engines
within this specification's browser support. **They do not rest on screen-reader
evidence.** No clause above has been verified against a speech implementation.
A11Y-021 governs an accessibility _claim_ rather than a requirement, so nothing in the
blockquotes above is conditioned on this, and no implementer is bound by which
evidence this project happened to have. It is recorded so that a reader knows what has
been checked, and so that a later revision that does obtain speech-layer evidence
strengthens this text rather than discovering that it had already been promised.

**No requirement in §5.2 names a key, and three older requirements in this section
do.** A11Y-016, A11Y-017 and A11Y-018 name two keys in their normative text. The
discipline stated in this section's preamble — behaviour, never technique — is applied
forward here without amending them, because rewording a published requirement changes
what every conformance claim already made against it asserted, and that is a separate
decision owing its own argument. The asymmetry is therefore visible and intended. A
reader meeting all three patterns together should read the older wording as the older
wording, and not as licence to pin a technique in a new requirement: a conformance
assertion that pinned the technique would fail a correct widget that had chosen
differently, which is exactly why §5.2 is written the way it is.

**What these requirements do not say.** None of them forbids a widget from having a
mode — a state entered to take an item up and left to put it down. The clauses fix
behaviour, and an implementation with such a mode that nonetheless keeps focus on the
moved item, refuses at the extremities without falling silent, announces each
operation, and prevents exactly the defaults it consumes is conformant. That is the
correct outcome for a section that specifies behaviour rather than implementation. It
is worth saying that a mode is where a keyboard trap gets built, and that the
keyboard-trap criterion is Level A and inside this document's gate: a mode is not
forbidden here, but neither is it free.

## 6. Mathematical content

#### A11Y-019

> A deployment that declares the math capability **MUST**, for every mathematical
> expression it renders, expose an accessible representation of that expression to
> assistive technology alongside the visual rendering.

**Target:** host

Rationale (non-normative): a rendered equation is, to a screen reader, either a
picture with no text or a stream of disconnected symbols. Neither is the
expression. The representation format and the renderer that produces it are fixed
in `08-rich-text.md`; naming either here would put a rendering decision inside an
accessibility requirement, and the requirement would then have to change every
time the renderer did.

## 7. Which tier is gated

#### A11Y-020

> A conformant widget **MUST** pass every check in the automated accessibility
> tier of the conformance suite.

**Target:** widget

#### A11Y-021

> An accessibility conformance claim **MUST** distinguish the automated tier,
> which the conformance suite verified, from the manual tier, which the
> implementer asserts.

**Target:** specification

Rationale (non-normative): an undifferentiated claim of accessibility is not
checkable, and it is not repudiable either — nobody can later point at what
exactly was asserted. Splitting the claim means the machine-verified part is
verifiable by anyone who runs the suite, and the asserted part is visibly an
assertion. A registry can then display the two differently, which is the whole
value of separating them.

## 8. Numeric bounds

#### A11Y-022

> A requirement in this document that carries a numeric bound **MUST** state, in
> the requirement text, the unit of that bound and its rounding or tie-breaking
> rule.

**Target:** specification

Note (non-normative): **no requirement in this document currently carries a
numeric bound, and that absence is deliberate.** Several of them could have. The
no-overlap rule in A11Y-007 is the clearest case — the obvious way to write it is
a minimum delay in milliseconds, and the obvious number would have been someone's
guess, unit-ambiguous at the boundary and untestable without a tolerance that is a
second guess. Specifying a task boundary instead gives an implementation something
exact to satisfy. The same reasoning applies to the announcement queue, which is
specified by order rather than by rate.

This note is here so that the absence is legible as a choice. A future requirement
that does need a bound must satisfy A11Y-022, and the reviewer's question is not
whether the number is right but whether its unit and its rounding rule are
written down next to it.

## 9. Open shadow roots (non-normative)

Widget shadow roots are required to be open. That requirement is normative in
[`03-module-topology.md`](./03-module-topology.md), and it is not restated here —
one requirement, one identifier, one place.

The accessibility reason for it belongs here, though, because it is the reason
that makes the rule non-negotiable. A closed shadow root cannot be traversed from
outside at all. The automated accessibility tier works by walking the composed
tree; against a closed root it does not produce a worse result or a partial
result, it produces no result — it cannot see the content, so it reports nothing
to fail. A closed root therefore does not make the automated tier harder, it makes
it structurally impossible, and an implementation using one could pass the gate
while containing anything at all. That is the failure the open-root requirement
prevents, and it is why the requirement is not negotiable against encapsulation
arguments that are otherwise reasonable.
