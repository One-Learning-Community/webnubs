# `@webnubs/widget-ordering`

A reorderable list. One question, a set of items in a definite order, and a learner who puts them
right. The fifth member of the widget tier, the first whose score is a **distance** rather than a
count, and the one whose keyboard interaction the specification did not describe until this widget
forced the question.

Like the other four, it exists to be copied. Everything below that reads like a rule is a rule a
third party has to be able to satisfy **without installing anything from this repository** — no
build config, no ESLint config, no TypeScript, no decorators.

## Why it exists in this project

Not catalogue coverage. A widget earns its place here by forcing an unexercised part of the
specification into executing code, and this one does it twice.

**It lights up `itemKind: 'ordering'` and the SCORM 1.2 adapter's `sequencing` projection.**
`TELEMETRY-009` fixes a closed set of seven `itemKind` values, and `ordering` appears in the entire
specification **exactly once** — inside that enumeration. `packages/telemetry-scorm12`'s
`sequencing` branch had been reached only by the adapter's own unit tests, which is to say by code
written against the same table. This module is the first thing in the project with an opinion about
what a `sequencing` response actually contains.

**It is the first widget in the project with a third keyboard interaction pattern**, and that
pattern had no specification behind it when this module was written. It has one now — §5.2 of
`07-accessibility.md`, written because this widget could not be built conformantly without it. See
the next section, which is the most important thing in this file.

## The keyboard pattern, and the gap it was built into

This is stated before the API, the content shape and the telemetry because a reader copying this
widget needs to know what its keyboard model rests on. **It now rests on normative text**, and it
did not when the module was written. Both halves are below, the finding first, because a reader
has to be able to see the problem and the answer in one place and in that order.

### The finding, as it stood

> This is stated before the API, the content shape and the telemetry because it is the fact that
> would otherwise be discovered by somebody copying this widget and assuming its keyboard model is
> specified. It is not.

> `spec/protocol/07-accessibility.md` fixes **two** keyboard patterns and both are selection:
> `A11Y-013` for a single-answer selection and `A11Y-014` for a multiple-answer one, with
> `A11Y-015` through `A11Y-018` elaborating those two. There is no third. Reordering is not
> selection — nothing is chosen, everything is already chosen, and what the learner changes is a
> relation between items rather than a property of one. Drag-and-drop appears in the specification
> once, in a non-normative table of state costs in `06-state.md` §8, as an example of a byte
> budget.
>
> Meanwhile `A11Y-020` still applies: a conformant widget MUST pass every check in the automated
> accessibility tier. **So this widget is required to be accessible and is given no pattern to be
> accessible by.** It cannot be built conformantly against the text as written. That is a defect
> in the specification, it was allowed to occur rather than pre-solved, and it is being resolved
> in a spec minor, whose first task is a blocking decision.

That is left exactly as it was written. It is the record of how the gap was found, and it is what
the specification minor beneath it was argued from.

### The resolution, appended beneath the finding rather than replacing it

**`spec/protocol/07-accessibility.md` now fixes three keyboard patterns, and the third is this
one.** §5.2, "The third pattern: a list the learner arranges", carries `A11Y-023` through
`A11Y-029`:

| Requirement | What it obliges                                                             |
| ----------- | --------------------------------------------------------------------------- |
| `A11Y-023`  | The move operation is reachable and operable without a pointer gesture.     |
| `A11Y-024`  | Each move operation is exposed as an activatable control.                   |
| `A11Y-025`  | Focus remains **within** the item that moved.                               |
| `A11Y-026`  | A move beyond either extremity leaves the order unchanged — it never wraps. |
| `A11Y-027`  | Every move performed and every move refused enqueues an announcement.       |
| `A11Y-028`  | That announcement conveys which item was addressed and its position.        |
| `A11Y-029`  | The events acted on are exactly the events whose default is prevented.      |

All seven are in `spec/requirements.json` and all seven are graded by `assertReorderOperation` in
`packages/conformance/src/assertions/accessibility.js`, so a third party's reorderable widget is
measured against normative text rather than against this implementation. The section was written
after a blocking decision, and the assertion and its fixtures were built after it.

**No requirement in §5.2 names a key, and nothing downstream may assert which keys this widget
chose.** That is stated in §5's preamble and it is what the assertion is shaped around: it
**discovers** the operation by activating every control and recognising a rearrangement by its
shape, and discovers chords by sweeping a candidate set.
`packages/widget-base/src/keys-single.js` states the consequence an assertion that did otherwise would have — it would fail a _correct_ widget —
and `packages/conformance/fixtures/reorder-controls/different-keys/` is the behavioural proof:
a conformant widget whose chord set is disjoint from this one's must produce an identical verdict
vector, and the day it does not, the assertion has started pinning a technique.

**The full argument for the choices themselves is still the header of `src/keys-reorder.js`**,
which sets out every decision this module had to make that a specification would have had to make
instead, each with the alternative it beat: why the operation rather than the key is the exported
unit, why focus follows the moved item by identity rather than by index, why a boundary refuses and
announces rather than wrapping, why there is no modal lift-and-drop state, and why there is exactly
one announcement per operation. §5.2 was written from those choices; the header is where the
reasoning behind them lives, and it is worth reading before implementing the pattern from the
requirements alone.

One correction belongs here rather than only in that header, because that header is where a reader
will look and it is wrong on this point. It argues its key choice partly from two claims about what
the three supported engines have already bound. Both were measured directly, on Chromium
151, Firefox 153 and WebKit 26.5, and **both are false as written**: the chord family this module
declines is not browser history navigation on two of three engines — it is history navigation on
_none_ of them on macOS, being a Windows and Linux platform binding rather than an engine property;
and the chord family this module claims is **not unclaimed** — it is the macOS page-scroll binding,
identically on all three engines, worth roughly a viewport per press.

The design survives that correction because the binding is **suppressible**, and the module
cancels it. What was an incidental property of the code is now an assertion:
`packages/conformance/tests/ordering-a11y.spec.js` requires, on all three engines, that the set of
chords this widget acts on is exactly the set whose default action it cancels — neither more nor
fewer. That is the one engine-uniform, behaviour-level finding available here, and it is the shape
a normative sentence could take without naming a key.

**Nothing downstream may assert which keys this widget chose.** §5's preamble specifies the keyboard
model as behaviour rather than as an implementation, and
`packages/widget-base/src/keys-single.js` states the consequence: an assertion that pinned the technique would fail a _correct_ widget. The conformance
spec accordingly **discovers** the chords by sweeping a candidate set and observing which ones do
the work; no assertion in it names a key.

## What the module exports

| Export             | What it is                                                                                    |
| ------------------ | --------------------------------------------------------------------------------------------- |
| `WidgetClass`      | The element class (`MODULE-011`).                                                             |
| `suggestedTagName` | `webnubs-ordering` — a **suggestion** (`MODULE-011`, `MODULE-012`).                           |
| `capabilities`     | The frozen declaration of the host services this widget calls (`CHANNEL-007`, `CHANNEL-008`). |

`capabilities` is `['readState', 'writeState', 'recordEvent', 'announce']`, written once and used
both as the module export and as `WidgetClass.capabilities`, because the module export is the
normative one: it is what an administrator reads when approving an install and what a registry
publishes, and it is readable **without instantiating the element**. All four are genuinely called.

### If you are copying this file

Change the **prefix**, not just the noun. `webnubs-` is reserved to this project (`MODULE-013`).
`acme-ordering` is right; `webnubs-sequence` is not yours to publish.

## Content shape

`form-schema.json` takes three required properties and nothing else — `additionalProperties: false`.
The full argument for each constraint is in that file's `$comment` blocks, which are the argument
rather than documentation of it.

| Field    | Type                 | What carries the weight                                                                                        |
| -------- | -------------------- | -------------------------------------------------------------------------------------------------------------- |
| `itemId` | string, non-empty    | The identifier the telemetry payload is grouped by, so it is authored rather than generated (`TELEMETRY-022`). |
| `prompt` | Markdown, block tier | What the learner is putting in order, and why. The only Markdown on this widget's path (`TEXT-005`).           |
| `items`  | array, `minItems: 2` | The list, **in the correct order**. Each item is an `id` and a `label`.                                        |

**The declared order IS the answer key, and there is no second field holding one.** An ordering
question whose key lived in a separate property would be two statements of one fact, and the day
they disagreed the widget would have to choose which of the author's two answers to grade against.

What that costs is that **the author's experience of the field is not the learner's**: the author
types the correct sequence and the learner is shown its reverse. An author who does not know that
has published a question they have never seen, so the fact is paid for in the field's own label and
description in `authoring/en.json` rather than left for a preview to reveal. `minItems` is 2 because a
list of one has exactly one arrangement — the learner cannot be wrong, and the score would be a
division by a maximum-inversion count of zero.

**Renaming an item's `id` discards every stored arrangement naming it.** `src/state.js` discards
such a record whole rather than repairing it, so an author tidying identifiers between terms clears
every learner's saved work. That is said in the author-facing help text, because it is invisible
otherwise.

## Telemetry

The widget emits `attempt.started`, `item.responded` with `itemKind: 'ordering'`, and
`result.scored`.

`response` is the learner's arrangement as an ordered array of item identifiers — never labels.
Identifiers travel and labels do not: an author who rewords an item must not invalidate the
records already collected against it. The SCORM 1.2 adapter's `sequencing` branch projects that
array to `cmi.interactions.0.type = "sequencing"` with the identifiers as a comma-separated list.

**Partial credit lands on `wrong` in SCORM 1.2, and the collision is a loss rather than a
rounding.** That vocabulary has no partial verdict, so a `partial` judgement and an `incorrect` one
project to the same string. `test/adapter-projection.test.js` asserts that collision outright, as
an equality, because the equality is the thing worth knowing.

## The score model in one paragraph

**Normalised adjacent-pair inversion distance** — Kendall tau distance on the unit interval. Count
the pairs of items whose relative order differs from the target, divide by the most pairs that could
possibly be inverted (`n(n−1)/2`), subtract from one. It measures **relative order rather than
absolute position**, so a correct block shifted along by one scores as nearly right, which is what
it is. Exact-position scoring was rejected for the opposite reason: a learner who understood the
sequence perfectly and merely moved the first item to last would score zero, because a rotation
displaces every index — that is not a harsher grade of the same judgement but a different and wrong
one. Longest-increasing-subsequence was rejected because it cannot be explained to the learner whose
score it is. What settles it is that Kendall tau is the minimum number of **adjacent swaps** between
two arrangements, and an adjacent swap is exactly the operation the move controls expose — so "you
were three moves away" is both what the number says and what the learner would have had to do.

## Accessibility

**The widget creates no live region.** `A11Y-005` puts the single region in the host: two regions
racing is worse than one announcement missed, because the learner hears one of them and there is no
rule for which. This widget is the one where that prohibition is hardest to keep, because every
move and every refusal produces a sentence a learner needs to hear — which is exactly what a
`role="status"` is for, and it works perfectly on the page somebody tests it on. The absence is
asserted three ways that do not overlap: a comment-stripped source scan
(`test/no-live-region.test.js`), a DOM query in the vitest browser project, and a query through the
real deployment shape in `packages/conformance/tests/ordering-a11y.spec.js`.

Every move is reachable **two ways that are one operation**: a keyboard chord and a visible control
on each row, both calling the same exported function, so the two paths cannot drift into disagreeing
about the boundary rule, the focus rule or the announcement. WCAG 2.5.7 Dragging Movements is Level
AA and was introduced in WCAG **2.2**, so it is not binding on this project's 2.1 gate and nothing
here claims it; its Understanding document is nonetheless why the shape is worth having, since
keyboard equivalence for a dragging operation does not satisfy that criterion unless the equivalent
operation also provides controls a pointer can activate.

### What tier of evidence backs the accessibility claim

`A11Y-021` requires an accessibility claim to distinguish the automated tier from the asserted one,
and this is where that distinction bites hardest — a brand-new interaction pattern, no normative
text behind it, and no assistive-technology evidence layer available anywhere in this project.

**Produced:** the automated tier (axe-core's rule set) and the **DOM layer** — names, roles,
relations, focus, and what the keyboard actually does — on **Chromium, Firefox and WebKit**, against
the built module served over HTTP and loaded through an import map. Thirty-three tests, no violation
and no undecidable rule on any engine. Every rendered colour pair is measured against this project's
raised floors: 7:1 for text (WCAG 2.1 AAA 1.4.6, raised from AA by decision) and 3:1 for control
boundaries (AA 1.4.11).

**Not produced: the speech layer.** Nothing in this project verifies what a screen reader actually
announces; that item has been recorded as blocked pending access in three consecutive phases. The
gap matters more here than on any earlier widget, because the announcement is the **only** channel
through which a learner who cannot see the list learns that their move happened. On every earlier
widget the announcement restates something already visible. Here it is the whole feedback loop, and
the evidence available can prove the string was handed to the host exactly once — never that anybody
heard it.

That is a floor and not a certificate. Nothing above should be cited as "the Ordering passes
WCAG 2.1 AA".

### Known gaps, named rather than assumed away

- **The submit control's boundary is the user agent's, and one engine draws it below the floor.**
  `.submit` has no rule in `src/styles.css`, so its entire appearance is the browser default:
  measured 21.00:1 on Chromium, 3.19:1 on Firefox and **1.82:1 on WebKit**. WCAG 1.4.11 exempts a
  component "where the appearance of the component is determined by the user agent and not modified
  by the author", which is this case exactly — so the floor is not lowered and nothing is excluded
  from the sweep. What the conformance spec asserts instead is the **exception's precondition**:
  that no author rule modifies that control's appearance. The day somebody styles `.submit`, the
  exemption ends, WebKit's 1.82:1 becomes a real AA failure, and the assertion fails on the commit
  that caused it. The gap is recorded and owed a decision; it is not resolved.
- **One engine puts none of this widget's controls in the tab order.** On macOS, WebKit excludes
  buttons from the tab sequence unless Full Keyboard Access is on. Every control this widget has is
  a button, so at that platform default a learner on WebKit cannot reach the list by Tab at all —
  which is sharper than the same platform rule was for the Short Answer, where a native text input
  remained reachable and implicit submission still recorded an answer. There is no equivalent
  fallback here. It is measured per engine and asserted per engine rather than skipped on the odd
  one out, so a change in either direction fails.
- **Nothing here has been checked with a screen reader.** The automated tier carries the full weight
  it can and does not claim the weight it cannot.

## What this widget does not close

**It closes no `target-not-yet-asserted` coverage identifier, and it was never going to.**
`spec/coverage.json` measures whether the **conformance suite** asserts a normative requirement, not
whether a widget behaves according to one. Measured when this package and its thirty-three
conformance tests were complete: 388 normative requirements, 28 resolved by assertion and 360 by
register, of which **329 read `target-not-yet-asserted` against a ceiling of 329**. Those were the
same figures the register carried before this plan. Thirty-three new tests moved it by zero, because
the pattern they grade had no requirement identifier to close — which is the gap the spec minor
existed to fill, and the clearest possible demonstration that building a widget and asserting a
requirement are different acts.

**Re-derived after the spec minor and the assertion landed**, by running `pnpm gate:coverage`: 395 normative
requirements, **35 resolved by assertion** and 360 by register, 0 unresolved, and
`target-not-yet-asserted` **still 329 against a ceiling of 329**. The seven new requirements are the
seven of §5.2, and they were closed BY ASSERTION rather than by a register entry — so the register
did not move and `spec/coverage.json` was not edited by any plan in this phase. That is the shape
that matters: a widget line that grew and a ratchet that did not slip.

**`WIDG-06` is now closed on both clauses.** The requirement asked for two things: that an Ordering
widget emit `itemKind: 'ordering'` through the adapter's `sequencing` projection with partial
credit, **and** that a third normative keyboard pattern for a reorderable list be added to
`07-accessibility.md` alongside the two selection patterns of `A11Y-013`–`A11Y-018`. The first
clause is met by this package. The second was discharged by the spec minor and the conformance assertion and by
nothing in this package, and it was worded that way deliberately so that the requirement could not
be called met by shipping a widget that papered over its gap. The requirement's original text was
left standing as the target rather than rewritten to describe what was built.

The requirements' text is not rewritten to describe what was built. A requirement edited to match
the code can never again fail against it, and the gap it was recording disappears without anybody
deciding it should.

## What is not here

Drag-and-drop, a modal lift-and-drop keyboard state, wrapping at the ends of the list, "move to
first" and "move to last", a disabled control at either extremity, an undo, a completion surface, a
progress event, and any judgement about an incomplete arrangement. Each absence is a decision; none
is an oversight.

Three are worth naming because their absence looks like a gap:

- **No wrapping at the boundary.** `A11Y-015` requires arrow navigation in a _selection_ to wrap,
  and its reason — never be silent at the end of a list — is honoured here in full, because the
  refusal is announced. The mechanism is inverted because the operations differ: wrapping a
  selection moves the learner's attention, while wrapping a reorder moves their **answer**, sending
  the first item to last. There is no undo, and the learner who triggers it is by construction the
  one who could not see it happen.
- **No modal lift-and-drop.** That family cannot agree with itself about which key moves a lifted
  item, it adds a cancel affordance and a modal announcement that must be sequenced against the move
  announcements, and it has no good answer to "what happens if focus leaves mid-lift". A modal
  keyboard state is also where a keyboard trap gets built, and WCAG 2.1.2 is Level A and is in this
  project's gate; having no mode satisfies it by construction rather than by testing for its
  absence.
- **No completeness penalty.** An arrangement naming only some of the content's items is scored on
  the items it names. Making incompleteness cost something would require deciding how an item the
  learner never placed ranks against the ones they did, and every answer to that is an inference
  about what they meant.

## Commands

```sh
pnpm --filter @webnubs/widget-ordering build   # one ES chunk into dist/, plus its map and the CEM
pnpm --filter @webnubs/widget-ordering size    # the per-page byte budget
pnpm vitest run --project=node widgets/ordering/test/
pnpm vitest run --project=ordering             # the browser project, chromium only by design
pnpm conformance                               # includes the three-engine accessibility tier
```

The package's own browser project runs **one** engine, deliberately: a claim about what three
engines do cannot be made by one, so every cross-engine assertion for this widget lives in
`packages/conformance` instead.
