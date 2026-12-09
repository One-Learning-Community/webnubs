# `@webnubs/widget-short-answer`

A short-answer field. One question, one free-text response, and no opinion about whether the
response is right. The fourth member of the widget tier, and the first widget in this project whose
telemetry payload carries a string the widget did not choose.

Like the other three, it exists to be copied. Everything below that reads like a rule is a rule a
third party has to be able to satisfy **without installing anything from this repository** — no
build config, no ESLint config, no TypeScript, no decorators.

## Why it exists in this project

Not catalogue coverage. A widget earns its place here by forcing an unexercised part of the
specification into executing code, and this one does it in a place nothing had reached.

**It lights up `itemKind: 'text-entry'` and the SCORM 1.2 adapter's `fill-in` projection.**
`TELEMETRY-009` fixes a closed set of seven `itemKind` values, and `text-entry` appears in the
entire specification **exactly once** — inside that enumeration. Nothing else anywhere specifies
free-response behaviour, so this module is the first thing in the project to have an opinion about
it, and `packages/telemetry-scorm12`'s `fill-in` branch had been reached only by the adapter's own
unit tests, which is to say by code written against the same table.

**It is the first widget that cannot satisfy `TELEMETRY-022` structurally.** That requirement
forbids a widget-emitted payload carrying learner-identifying data, "including any free-text
property _intended_ to carry one". The MCQ, the Flashcard and the Rating satisfy it by
construction: every string they emit is an author-supplied identifier, so there is no property a
name could arrive in. This widget's `response` is the first payload property in the project whose
contents the widget does not choose. A learner who answers "Who wrote this?" with their own name
has put identity into the neutral stream through a property not intended to carry one — which is a
**finding rather than a violation**, and the distinction is the requirement's own word. No widget
can prevent it without refusing to be a free-text field. What follows is operational: a deployment
that treats the neutral stream as identity-free, because three widgets made that true, is treating
this one wrongly. The full argument is in the header of `src/index.js`.

## A learner's own text is rendered as text and never as markup

This is the security property of the widget and it is stated first because it is the one that
would be lost quietly.

The author's prompt goes through `parseBlock` and the closed-set renderer in
`@webnubs/markdown-lit`, and that is correct — it is author content on the Markdown tier. **The
learner's answer goes through a Lit text binding and through nothing else**: in the field, in the
confirmation region, and in any announcement string. Lit inserts a child text node; it does not
parse, and the characters `<`, `>` and `&` arrive as characters rather than as the start of
anything.

Routing a learner's string through the parser would be a category error even though raw markup
cannot reach a parsed tree — `htmlFlow` and `htmlText` are disabled at the micromark **tokenizer**,
so no markup node can be constructed rather than being constructed and stripped. That is a stronger
guarantee than sanitising, and it is not the guarantee that matters here. The shortest path to a
defect on this widget is echoing a learner's input **outside** that pipeline: a template that
interpolates it into an attribute, a diagnostic that builds a string, a "preview" that reaches for
a markup directive to make the answer look nicer.

So the prohibition sits next to the code that would violate it — the argument is the docstring
above `renderRecorded` in `src/index.js`, and the module header states the surrounding rule — and
the enforcement is four layers that do not overlap:

1. `eslint-plugin-lit` bans the markup directives, as an installable rule that ships to third
   parties rather than as a paragraph in a document;
2. a comment-stripped scan of this package's source names five markup sinks
   (`test/no-live-region.test.js`'s sibling checks);
3. a browser test drives an answer containing angle brackets and an ampersand and asserts the
   characters arrive as text content with no element created from them;
4. `packages/conformance/tests/short-answer-a11y.spec.js` does the same through the **real
   deployment shape** — the built module, served over HTTP, loaded through an import map — and it
   is written so that a regression would be caught twice, because a parsed `img` would enter the
   tree with no alternative text and the accessibility engine's own `image-alt` rule would fire in
   the same case.

## What the module exports

Three names, and a host reads all three before any of this widget's code runs.

| Export             | What it is                                                                                    |
| ------------------ | --------------------------------------------------------------------------------------------- |
| `WidgetClass`      | The element class (`MODULE-011`).                                                             |
| `suggestedTagName` | `webnubs-short-answer` — a **suggestion** (`MODULE-011`, `MODULE-012`).                       |
| `capabilities`     | The frozen declaration of the host services this widget calls (`CHANNEL-007`, `CHANNEL-008`). |

`capabilities` is `['readState', 'writeState', 'recordEvent', 'announce']`, written once and used
both as the module export and as `WidgetClass.capabilities`, because the module export is the
normative one: it is what an administrator reads when approving an install and what a registry
publishes, and it is readable **without instantiating the element**. All four are genuinely called;
`readState` and `writeState` were declared ahead of the code that used them in the first revision and
that overstatement was discharged when the state codec arrived.

### If you are copying this file

Change the **prefix**, not just the noun. `webnubs-` is reserved to this project (`MODULE-013`).
`acme-short-answer` is right; `webnubs-text-entry` is not yours to publish.

## Content shape

`form-schema.json` is revision 1 and takes two required properties and nothing else —
`additionalProperties: false`. The full argument for each constraint is in that file's `$comment`
blocks, which are the argument rather than documentation of it; what follows is the summary, not
the substitute.

| Field    | Type                 | What carries the weight                                                                                                                                                                                         |
| -------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `itemId` | string, non-empty    | The identifier the telemetry payload's `itemId` is taken from, so it is authored rather than generated: identifiers travel and labels do not (`TELEMETRY-022`).                                                 |
| `prompt` | Markdown, block tier | A short-answer prompt is routinely framing followed by the question, or a snippet the answer is about, which is a document rather than a label. It is the **only** Markdown on this widget's path (`TEXT-005`). |

**There is no answer key anywhere in this document, and no grading in the widget either.** Two
coherent designs existed and the one chosen records what the learner wrote and judges nothing. A
regular-expression answer key is not merely omitted — it is unavailable in the form schema at all,
for the reason set out in that file: a pattern authored in a form field is a small language an
author cannot test, whose failures are silent and land on the learner.

## Telemetry

The widget emits `attempt.started` and `item.responded` with `itemKind: 'text-entry'` and no
`judgement` key at all.

`attempt.started` fires **on the first keystroke rather than on the first submission**, which is
where this widget diverges from the other three. On an MCQ, a flashcard and a rating the first
interaction and the response are the same event — choosing is both the beginning and the answer.
Typing is not submitting. A learner who writes three sentences and then leaves has genuinely begun
an attempt, and reporting the start at submission time would make every attempt in the report look
instantaneous while erasing every attempt that was started and abandoned.

`judgement` is **absent rather than set to `unjudged`**. `TELEMETRY-011` permits either for a
response the widget has not graded; omission is taken because this widget does not grade any
response, ever, so a key present on every event to say the same thing on every event carries no
information and invites a reader to look for the case where it says something else. There is no
`weight` (`TELEMETRY-012` permits one; a single-item widget has nothing to weigh against).

`response` is the learner's string **exactly as typed** — not trimmed, not normalised, not
case-folded, not shortened. Every one of those is a change to the datum this widget exists to
collect, and none of them is reversible downstream.

### It emits no scored result and no progress value, and the gap is open

**A short answer's correctness is frequently not machine-derivable.** That is not a shortfall in
this implementation and it is not a feature somebody has yet to add: it is what the item kind is. A
learner writes a sentence, and whether the sentence is right is a judgement a person makes,
sometimes days later, sometimes never. Every other widget in this repository can compute its own
verdict at the instant of the interaction. This one cannot, ever, and a version of it that could
would be a different widget.

**The item has somewhere to go. The attempt does not.** `TELEMETRY-011` covers the item and covers
it well — a widget emitting `item.responded` for an ungraded response may omit `judgement`, and the
event this widget emits is fully conformant and says a true thing. But `TELEMETRY-013` obliges
every `result.scored` payload to carry `score` **and** `complete`, one payload, with no shape in
the vocabulary carrying the second without the first; and `TELEMETRY-029` forbids a host
synthesising a scored result for an attempt in which the widget emitted none. So a widget holding a
response that needs a human grader has exactly two moves and there is no third:

1. **Emit a number it does not know.** The only shape available for "this is finished" is
   `{score: 0, complete: true}`, and following it through `packages/telemetry-scorm12/src/project.js`
   under `DEFAULT_PASS_THRESHOLD = 1` writes `cmi.core.score.raw = "0"` and
   `cmi.core.lesson_status = "failed"`. A learner whose answer nobody has read yet would be
   recorded as having failed it. `widgets/rating/test/adapter-projection.test.js` drives that
   counterfactual against a platform double and asserts the `"failed"` write, so it is measured
   rather than argued.
2. **Emit nothing**, which is what this widget does, and leave the attempt unscored **permanently**.
   There is no later verb that could resolve it. A grader who marks the answer next week has no way
   to put their verdict into this stream at all, because the stream has no way to say that a result
   was pending and has now been determined.

The second is chosen because the first is a lie and the second is a gap, and a gap can be closed
later by a specification while a lie cannot be recalled from a gradebook. The cost is real and is
not hidden: this widget's records are complete about what the learner did and permanently silent
about whether it was any good. There is no progress event either, and for the same reason — the
Rating reports full progress when a point is chosen, which is honest there, but reporting it here
would assert that an unmarked free-text attempt is **complete**, which is exactly the open
question, answered silently in a field nobody reviewed as an answer.

**Three widgets have now reached the same missing concept from three directions**: the Flashcard
from the progress side (full progress, no way to signal completion), the Rating from the
no-correctness side (a completion to report and no score to attach to it), and this one from the
unknown-score side (a score exists, eventually; nothing distinguishes "not yet determined" from
"determined to be nothing"). Two widgets reaching a missing concept is evidence. Three, built in
sequence by different plans against different item kinds, each of which would have preferred not to
find it, is the argument.

**This widget invents no representation for it — not a payload field, not a local convention, not a
namespaced extension quietly relied upon.** The specification's §9 extension envelope is the
supported stopgap and settles nothing, because `TELEMETRY-034` makes an adapter drop an entry whose
namespace has not been registered with it, which is every deployment on the day the content is
published. **The resolution is written in the specification minor and nowhere else**,
after a checkpoint, where it is reviewed as specification rather than shipped as a widget's private
habit. This README deliberately does not describe the resolution: it has not been decided, and a
document that guessed would foreclose the decision.

## The accessibility design

A plain region for the question, a visible label, one native text input, one submit control, inside
a native `form`. **This widget ships no keyboard module**, and its absence is a decision rather than
a gap: caret movement, selection, composition for an input-method editor, and implicit submission
on Enter are all the platform's, in every engine, with no code here to review or to get wrong.

**A region and not a `fieldset`, which is where this widget departs from the Rating.** A fieldset
earns its place when several controls are one answer, because the platform computes the group's
accessible name from the legend. There is one control here. A fieldset around it is a group of one,
and its legend would become the input's accessible name — block-tier Markdown flattened into a
run-on string announced on every focus. So the question is a region attached to the field as a
**description**, read after the name, and the field takes a short name of its own from the runtime
catalog. Both elements are rendered into this module's own root, which is the association
`A11Y-001` permits and `A11Y-003` asks for; there is no IDREF anywhere that leaves the root.

The visible label's text **is** the accessible name, one string doing both jobs. A visually hidden
label beside a different `aria-label` satisfies a screen reader and fails WCAG 2.5.3 for a
speech-input user, who says the words they can see. There is no placeholder text: a placeholder is
not a name, it disappears on the first keystroke, and a control whose name vanishes when a learner
types is a control they cannot re-identify.

**The submit control is never disabled and never hidden**, including before anything is typed
(UI-SPEC E4). A disabled control cannot take focus and announces nothing about why it is
unavailable, which is the standard way a learner using a screen reader gets stuck. An empty
submission gets a sentence instead — shown beside the field and spoken through the host's
announcement service — and nothing is recorded.

**The widget creates no live region.** `A11Y-005` puts the single region in the host: two regions
racing is worse than one announcement missed, because the learner hears one of them and there is no
rule for which. This widget has the most inviting pair in the line — the refusal and the
confirmation are both surfaces a `role="status"` would make a screen reader speak, and both work
perfectly on the page somebody tests them on. The absence is asserted three ways that do not
overlap: a source scan (`test/no-live-region.test.js`), a DOM query in the vitest browser project
(`test/browser/notices.test.js`), and a query through the real deployment shape in
`packages/conformance/tests/short-answer-a11y.spec.js`.

### What the accessibility evidence does and does not cover

`packages/conformance/tests/short-answer-a11y.spec.js` runs axe-core on Chromium, Firefox and
WebKit and measures every rendered colour pair against this project's raised floors — 7:1 for text
(WCAG 2.1 AAA 1.4.6, raised from AA by decision) and 3:1 for control boundaries (AA 1.4.11). Twenty
one tests, no violation and no undecidable rule on any engine. That is a floor and not a
certificate, and three gaps are named rather than left to be assumed away:

- **The refusal is not programmatically associated with the field.** `input.field` carries
  `aria-describedby` naming the question and nothing else, and the refusal paragraph carries no
  identifier, so the sentence relates to the control by position. What reaches a screen-reader user
  at the moment of the refusal is the host announcement — one call, one string, through the region
  the host owns — and that is a real mechanism. What it does not give is **re-discoverability**: a
  learner who moves focus back to the field afterwards hears the name and the question and nothing
  about why their submission did nothing. The specification is silent on this: `A11Y-001` and
  `A11Y-003` constrain where an IDREF may point and `A11Y-002` covers host-supplied text, but
  nothing in `07-accessibility.md` requires a widget to associate its own error message with its own
  control. The silence is the finding, and it is owed a decision rather than a quiet fix.
- **One engine does not put the submit control in the tab order.** On macOS, WebKit excludes
  buttons from the tab sequence unless Full Keyboard Access is on. Implicit submission — Enter in
  the single-line field — is therefore the only keyboard route to submitting on that engine, which
  is why this widget renders a `form` rather than a button with a click handler. That is measured
  per engine and asserted per engine rather than skipped on the odd one out.
- **Nothing here has been verified with a screen reader.** This project has recorded that item as
  blocked pending access in three consecutive phases. The automated tier carries the full weight it
  can and does not claim the weight it cannot.

## What this widget does not close

**It closes no `target-not-yet-asserted` coverage identifier, and it was never going to.**
`spec/coverage.json` measures whether the **conformance suite** asserts a normative requirement,
not whether a widget behaves according to one. Building a widget that honours `A11Y-005` moves
nothing in that register; only an assertion added to the suite does. This sentence is here because
the temptation to claim it will recur — the widget is new, the register has 329 entries reading
`target-not-yet-asserted` against a ceiling of 329, and the two look adjacent enough to conflate.

**`WIDG-05` stays open, and its second clause is the reason.** The requirement asks for two things:
that a Short Answer widget emit `itemKind: 'text-entry'` through the adapter's `fill-in` projection
with free-text response rendering, **and** that the representation of an attempt whose score is not
machine-derivable be resolved in spec text rather than invented by the widget. The first clause is
met by this package. The second is discharged in the specification minor and nowhere else, and it was worded
that way deliberately so that the requirement cannot be called met by shipping a widget that papers
over its gap. `WIDG-04` stays open beside it for the same structural reason, by decision D-12.

The requirements' text is not rewritten to describe what was built. A requirement edited to match
the code can never again fail against it, and the gap it was recording disappears without anybody
deciding it should.

## What is not here

An answer key, a correctness verdict, a character limit, a debounce on the draft write, a "saved"
indicator, a multi-line variant, a controlled field, a completion surface, a progress event, and
any keyboard shortcut. Each absence is a decision; none is an oversight.

Three are worth naming because their absence looks like a gap:

- **No debounce on the draft write.** What a debounce buys is fewer calls, which is the host's
  cost; what it spends is a window in which the learner's most recent words are not saved, which is
  the learner's work. The host may coalesce writes — it is the only party that can see how many
  widgets are writing.
- **No "saved" indicator.** `STATE-019` forbids presenting a learner's work as saved after a write
  that failed. This widget presents nothing as saved at any point, so there is nothing to withdraw.
- **No completion surface.** A widget that drew one would be asserting in pixels a fact its
  telemetry cannot carry, and the learner would see one thing while the record said another.

## Commands

```sh
pnpm --filter @webnubs/widget-short-answer build   # one ES chunk into dist/, plus its map and the CEM
pnpm --filter @webnubs/widget-short-answer size    # the per-page byte budget
pnpm vitest run --project=node widgets/short-answer/test/
pnpm vitest run --project=short-answer             # the browser project
pnpm conformance                                   # includes the three-engine accessibility tier
```
