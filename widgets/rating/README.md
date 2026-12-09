# `@webnubs/widget-rating`

A rating scale. One item, one response, no correctness. The third member of the widget tier, and
the first widget in this project to report a response that carries no judgement at all.

Like the other two, it exists to be copied. Everything below that reads like a rule is a rule a
third party has to be able to satisfy **without installing anything from this repository** — no
build config, no ESLint config, no TypeScript, no decorators.

## Why it exists in this project

Not catalogue coverage. A widget earns its place here by forcing an unexercised part of the
specification into executing code, and this one does it twice.

**It lights up `itemKind: 'rating'` and the SCORM 1.2 adapter's `likert` projection.**
`TELEMETRY-009` fixes a closed set of seven `itemKind` values and
`packages/telemetry-scorm12/src/index.js` carries a frozen projection for all seven. Measured
2026-08-30 across `widgets/*/src` and `packages/*/src`: **exactly one of the seven had ever been
emitted by a widget** — `choice`, from the MCQ. The other six branches had been reached only by
the adapter's own unit tests, which is to say by code written against the same table. This widget
reaches a second one end to end, and `test/adapter-projection.test.js` drives the emission through
the real adapter against a recording platform double rather than stopping at the widget's own
event.

**It exercises `TELEMETRY-011`'s ungraded path as its NORMAL case rather than as an edge.** The
MCQ emits a judgement on every response and the Flashcard emits no response at all. A rating emits
a response on every interaction and a judgement on none of them, so the ungraded shape is not a
branch this widget takes under some condition — it is the only shape it has.

## What the module exports

Three names, and a host reads all three before any of this widget's code runs.

| Export             | What it is                                                                                    |
| ------------------ | --------------------------------------------------------------------------------------------- |
| `WidgetClass`      | The element class (`MODULE-011`).                                                             |
| `suggestedTagName` | `webnubs-rating` — a **suggestion** (`MODULE-011`, `MODULE-012`).                             |
| `capabilities`     | The frozen declaration of the host services this widget calls (`CHANNEL-007`, `CHANNEL-008`). |

`capabilities` is `['readState', 'writeState', 'recordEvent', 'announce']`, written once and used
both as the module export and as `WidgetClass.capabilities`, because the module export is the
normative one: it is what an administrator reads when approving an install and what a registry
publishes, and it is readable **without instantiating the element**.

### If you are copying this file

Change the **prefix**, not just the noun. `webnubs-` is reserved to this project (`MODULE-013`).
`acme-rating` is right; `webnubs-survey` is not yours to publish.

## Content shape

`form-schema.json` is revision 1 and takes three required properties and nothing else —
`additionalProperties: false` in every branch. The full argument for each constraint is in that
file's `$comment` blocks, which are the argument rather than documentation of it; what follows is
the summary, not the substitute.

| Field    | Type                 | What carries the weight                                                                                                                                                                                                                                                                                                               |
| -------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `itemId` | string, non-empty    | The identifier the telemetry payload's `itemId` is taken from, so it is authored rather than generated: identifiers travel and labels do not, and a widget-invented one would make every response its own item in a report.                                                                                                           |
| `prompt` | Markdown, block tier | A rating prompt is routinely framing followed by a question, which is a document rather than a label. Raw markup cannot appear in the parsed tree because it is disabled at the tokenizer.                                                                                                                                            |
| `points` | array, `minItems: 2` | A one-point scale is a control with one option, where choosing is not a choice. There is deliberately **no `maxItems`** — the survey literature's own answer is a range rather than a limit, and encoding a preference from it as a validation refusal would be this project taking a pedagogical position it has no business taking. |

Each point takes an `id` and a `label`. **The `id` is what travels and the `label` never is**: a
label is prose an author will rewrite and a position is a number that changes when a point is
inserted, so a report keyed on either silently re-attributes last term's answers. The label is
also deliberately **not** a Markdown field — a scale point is a short phrase on a control, and the
block tier would let an author put a list inside a radio button's label, where the accessible name
is computed from the contents and the whole structure collapses into one run-on string.

**There is no answer key anywhere in this document, and the absence is the design.** A rating has
no correct point, so a field naming one would be a field the widget would have to either ignore or
project into a judgement. `additionalProperties: false` is doing real work here rather than
standing by: a survey is the content type an author is most likely to reach for a respondent's
name in, and a name-shaped property fails validation at install time instead of travelling into
telemetry (`TELEMETRY-022`).

## Telemetry

The widget emits `attempt.started`, `item.responded` with `itemKind: 'rating'` and no judgement,
and `progress.changed`.

Selection follows focus in a native radio group, so a learner arrowing through the scale changes
their answer at each stop and this widget emits an event for each one. That is the platform's
behaviour and it is correct — a keyboard learner's intermediate choices are as real as a pointer
learner's — and `TELEMETRY-024`/`TELEMETRY-025` make each one a genuine response the host records
rather than noise it de-duplicates.

### It emits no `result.scored`, ever

A rating has no correct answer, so a score here would be a value this widget does not have and did
not measure — invented at the only point in the system where nothing downstream could tell it
apart from one a learner earned. `TELEMETRY-019` is the specification's own recommendation for a
widget reporting advancement through content that has no score.

**What that costs is a finding rather than a defect.** The completion flag travels only on a
scored result: `TELEMETRY-013` obliges a `result.scored` payload to carry `score` AND `complete`,
the two are one payload, and there is no shape carrying the second without the first. So a widget
with a completion to report and no score has exactly one option available to it,
`{score: 0, complete: true}` — and following that shape through `projectScored` in
`packages/telemetry-scorm12/src/project.js` writes `cmi.core.score.raw = "0"` and, under
`DEFAULT_PASS_THRESHOLD = 1`, `cmi.core.lesson_status = "failed"`. **A learner who answered a
satisfaction survey would be recorded in a gradebook as having failed it.** That is this
repository's own code read literally, and `test/adapter-projection.test.js` drives it against a
recording platform double and asserts the `"failed"` write, so the reason survives without anybody
having to trust this file.

The full argument, including why the requirement is not wrong about what it wants, is in the
docstring above `reportProgress` in `src/index.js`. It is **not** being resolved here: three
widgets now reach the same hole from three directions — the Flashcard from the progress side, this
one from the no-correctness side, Short Answer from the unknown-score side — and the specification
minor that answers all three is the one under `WIDG-05`, written as a specification minor.

## The accessibility design, which is that there is almost none

A `fieldset` holding native radios, named by its `legend`. That is the whole of it, and the
absence of anything else is the decision: the platform's own grouping construct makes the legend
the group's accessible name, puts the points on one tab stop with arrow-key movement between them,
and announces the group when focus enters it. **This widget ships no keyboard module.** The MCQ
takes the other route — `role="radio"` on something that is not one — and pays for it with the
keyboard handling the platform would otherwise have done.

The legend carries the prompt directly rather than through an `aria-labelledby` pointing at it.
Both produce the same accessible name; the IDREF form additionally needs an identifier unique
within the root, which is a value to generate and a collision to avoid for no gain. `A11Y-002`'s
prohibition is on IDREFs **crossing** the shadow boundary, so one inside a single root would be
legal — this is a simplicity argument and not a conformance one, and it is written down so the
next reader does not "fix" it into the harder shape.

**The widget creates no live region.** `A11Y-005` puts the single region in the host: two regions
racing is worse than one announcement missed, because the learner hears one of them and there is
no rule for which. The absence is asserted three ways that do not overlap — a source scan
(`test/no-live-region.test.js`), a DOM query in the vitest browser project
(`test/browser/notices.test.js`), and a query through the real deployment shape in
`packages/conformance/tests/rating-a11y.spec.js`, which loads the built module over HTTP through
an import map. A scan is defeated by a region composed from a variable; a query cannot see a
region on a path no test drives; neither of the first two sees the artifact a learner receives.

### What the accessibility evidence does and does not cover

`packages/conformance/tests/rating-a11y.spec.js` runs axe-core on Chromium, Firefox and WebKit and
measures every rendered colour pair against this project's raised floors — 7:1 for text (WCAG 2.1
AAA 1.4.6, raised from AA by decision) and 3:1 for control boundaries (AA 1.4.11). That is a floor
and not a certificate, and two gaps are named rather than left to be assumed away:

- **The radio's own indicator is painted by the user agent and is not readable through computed
  style.** What is measured is `accent-color`, the token the engine paints it from. A failure
  there would certainly be real; a pass there does not establish that the painted pixels clear the
  floor.
- **Nothing here has been verified with a screen reader.** This project has recorded that item as
  blocked pending access in three consecutive phases. The automated tier carries the full weight
  it can and does not claim the weight it cannot.

## What this widget does not close

**It closes no `target-not-yet-asserted` coverage identifier, and it was never going to.**
`spec/coverage.json` measures whether the **conformance suite** asserts a normative requirement,
not whether a widget behaves according to one. Building a widget that honours `A11Y-005` moves
nothing in that register; only an assertion added to the suite does. This sentence is here because
the temptation to claim it will recur — the widget is new, the register has 329 entries reading
`target-not-yet-asserted`, and the two look adjacent enough to conflate.

`WIDG-04` also stays open. It is met on the two clauses that are satisfiable — the `rating` →
`likert` projection and `TELEMETRY-011`'s ungraded path — and its completion clause is deferred, by
decision D-12, into the specification minor under `WIDG-05`. The requirement's text is not
rewritten to describe what was built: making a requirement describe its implementation is the exact
failure the `WIDG-05`/`WIDG-06` wording exists to prevent.

## What is not here

A `maxItems` on the scale, a neutral-point rule, a required-answer rule, a "clear my answer"
control, a numeric axis, a labelled endpoint pair with unlabelled midpoints, a comment field beside
the scale, a completion surface, and any keyboard shortcut. Each absence is a decision; none is an
oversight. The completion surface in particular is absent for the reason above — a widget that drew
one would be asserting in pixels a fact its telemetry cannot carry.

## Commands

```sh
pnpm --filter @webnubs/widget-rating build   # one ES chunk into dist/, plus its map and the CEM
pnpm --filter @webnubs/widget-rating size    # the per-page byte budget
pnpm vitest run --project=node widgets/rating/test/
pnpm vitest run --project=rating             # the browser project
pnpm conformance                             # includes the three-engine accessibility tier
```
