# `@webnubs/widget-container`

A stepper. One authored place per child, a chrome band saying which step the learner is on, two
controls to move between them, and a running score it did not compute. The sixth member of the
widget tier and **the first that holds other widgets rather than a learner's answer**.

Like the other five, it exists to be copied. Everything below that reads like a rule is a rule a
third party has to be able to satisfy **without installing anything from this repository** — no
build config, no ESLint config, no TypeScript, no decorators.

## Why it exists in this project

Not catalogue coverage. `spec/protocol/09-container.md` §11 recommends **a small throwaway
container** — "on the order of a hundred lines, living inside the conformance package, shipping
nothing and entering no catalogue." That recommendation is **deliberately overridden** by this
phase's decision D-13, on the grounds that `WIDG-07` is filed under Widgets and that a container
authors can actually use is the point of admitting the container to v1 at all.

**The price of the override is the full gate set**, and this package carries it: a form schema
validated against the meta-schema, two catalogs (`authoring/` and `src/messages/`), a `custom-elements.json` emitted as a build
output, a **derived** `.size-limit.json` budget, export-contract, single-chunk and token-fallback
tests, browser specs, `gate:boundary-depcruise` with no `ajv` on any path, and `gate:determinism`.

## What this widget does NOT do

**This section is load-bearing and it is placed before the API.** A container that omitted it reads
as a complete container and is not one. Every absence below is a decision with a reason, and each is
checkable against something other than this file.

- **It does not observe sibling state.** `CONTAINER-016`, `CONTAINER-018` and `CONTAINER-019` ship
  with **no executing code** (decision D-12). Nothing here subscribes to another widget, so the
  third channel shape stays unexercised. Building it with no caller was considered and rejected on
  §11's own grounds — a mechanism exercised by a simulation rather than by a real need "would prove
  exactly nothing about it." The cost is recorded honestly: §5 warns that an unnamed mechanism "gets
  built once per implementation, each time slightly differently."
- **It does not nest.** One level only (decision D-17): a container's children are all leaf widgets,
  and a container claiming another container refuses. §12's second open question — whether a nested
  container's aggregate participates in its parent's aggregation as a leaf score, or whether a
  parent flattens to the leaves beneath it — **therefore never arises, and is left genuinely open by
  construction rather than answered silently.** The bound is enforced by the refusal rules, not
  merely documented here.
- **It does not support `weighted`.** `CONTAINER-008`'s policy needs a per-slot number, and
  `09-container.md` §12 leaves deliberately open whether that number is authored in content at all.
  Answering it here would answer it by accident, in the wrong document. It lands with decision
  D-08's `09-container.md` minor and not before.
- **It renders no prose of its own** — no title, no introduction, no per-step description (UI-SPEC
  LY-6). `form-schema.json` has no `markdown` field and no `markdown-inline` field and must not
  acquire one. Two reasons compound: a slot label is chrome that also travels into an announcement,
  and Markdown in an announcement is a string with syntax read aloud; and a container's content is
  other widgets, so an introduction is content an author places **beside** the container rather than
  inside its chrome. **The honest gap:** no static-content widget exists in the catalogue today, so
  an author who wants an introduction above a stepper currently has nowhere to put it. That is a
  known consequence rather than something this widget resolves.
- **It computes no score, and it reads nothing off a child.** `CONTAINER-010` and `CONTAINER-017`
  are satisfied here by absence: the host instantiates every child, assigns every slot, evaluates
  every gating condition and owns every arithmetic operation on a score. The number of steps comes
  from the pushed `slots` list and from nowhere else — counting the assigned children would be
  `assignedElements`, which this package's whole design is arranged to make unreachable.

**Two arithmetic expressions do exist in `src/index.js`, and they are named in that file's own header
as admitted limits rather than left to be found.** They are `Math.round(value * 100)` — UI-SPEC
AG-4's presentation rounding of an aggregate the host computed — and `index ± 1`, the step move.
Neither derives a score. `test/no-arithmetic.test.js` is the scanner that holds that line.

## What the module exports

| Export             | What it is                                                                                    |
| ------------------ | --------------------------------------------------------------------------------------------- |
| `WidgetClass`      | The element class (`MODULE-011`).                                                             |
| `suggestedTagName` | `webnubs-container` — a **suggestion** (`MODULE-011`, `MODULE-012`).                          |
| `capabilities`     | The frozen declaration of the host services this widget calls (`CHANNEL-007`, `CHANNEL-008`). |

`capabilities` is **`['announce']` and nothing else** — one member where every sibling declares four,
and each of the three absences is the widget rather than an omission. `readState` and `writeState`
are absent because a container stores nothing of the learner's (`CONTAINER-022`, `CONTAINER-023`):
the current step is deliberately not persisted, because a restored step would be a place in the
content the container decided to put a learner back into, and UI-SPEC SQ-2 says the initial step is
step 1 always. `recordEvent` is absent because a container answers no question — `TELEMETRY-029`
forbids a host synthesising a `result.scored` for an attempt in which the widget emitted none, and a
container that recorded one would be reporting a score `CONTAINER-010` forbids it to have computed.
A step change is also not an event: it is navigation within one page of content.

The declaration is written once and used both as the module export and as `WidgetClass.capabilities`,
because the module export is the normative one — it is what an administrator reads when approving an
install, and it is readable **without instantiating the element**.

### If you are copying this file

Change the **prefix**, not just the noun. `webnubs-` is reserved to this project (`MODULE-013`).
`acme-container` is right; `webnubs-stepper` is not yours to publish.

## Content shape

**`form-schema.json` declares no properties at all.** It is the only form schema in the widget line
that does, and the emptiness is an argument rather than an omission.

Everything an author writes about a container — the ordered slot list, each slot's plain-text label,
the aggregation policy, the unattempted-child policy and the gating conditions — is authored on the
container's **envelope entry** under `spec/protocol/02-content-envelope.md` §11 (`ENVELOPE-031`
through `ENVELOPE-035`). A form schema that also offered those fields would be **a second place the
same fact is authored**, and on the day the two disagreed something would have to choose which of
the author's two slot lists the learner is shown — nothing in the specification says which, so
whatever chose would be an implementation detail deciding what a published activity contains.

The document therefore carries `configVersion` (`FORM-004`, required by the meta-schema), `type:
object` with empty `properties`, and `additionalProperties: false`. **That last keyword is doing all
the work**: an open object branch is a legal form schema, so without it an author could write a
`slots` key that validates clean at install, renders nothing, and disagrees silently with the list
the host actually read. `test/form-schema.test.js` measures that — it manufactures the document with
the keyword removed and records that the gate accepts it.

## What the host pushes

| Property           | What it carries                                                                              |
| ------------------ | -------------------------------------------------------------------------------------------- |
| `slots`            | The places, in authored order. Each member is a `slotId` and an optional plain-text `label`. |
| `slotAvailability` | One boolean per slot id (UI-SPEC GT-2). Absent entry reads as available.                     |
| `aggregate`        | `{state: 'absent'}` or `{state: 'scored', value}` — computed by the host, rendered here.     |

**Gating gates the child and never the navigation** (GT-1). Nothing consults `slotAvailability` when
moving between steps: every step is reachable in authored order including an unavailable one,
because `CONTAINER-021`'s rationale has the host tell a child it is gated "so it can announce the
state", and a child the learner can never reach announces to nobody.

**The absent aggregate renders nothing whatsoever** (AG-3) — not `0%`, not an em dash, not `Not
scored yet`, and not an empty box holding its space. An em dash is a value a learner reads as a value
of unknown provenance; a reserved empty box is a score that has not arrived yet rather than one that
does not exist.

## Accessibility

**The widget creates no live region.** `A11Y-005` puts the single region in the host. Every
announcement — each step move, and each refusal at a sequence boundary — goes through the host's
`announce` capability, which is the one capability this widget declares.

**A non-current step is hidden by `display: none` on the container's own wrapper** (UI-SPEC SL-2).
Rendering runs over the flattened tree, so a non-rendered ancestor of a `<slot>` removes the assigned
light-DOM nodes from the accessibility tree **and** from the tab order at once — and it does it
without the container touching the child, which is the whole point. Every alternative is rejected in
writing in `src/styles.css`'s header rather than merely unused; `opacity: 0` is the one the tests use
as a counterfactual, because it hides nothing and produces a keyboard trap with no visible cause.

**No control is ever disabled, at either end of the sequence.** A greyed control leaves the tab
order, so a learner arriving by keyboard cannot reach it to find out why nothing happens, and it
answers nothing when activated. The boundary behaviour is to refuse and **announce**.

**Neither step controls is accent-filled, and this is the widget's one departure from UI-SPEC L-0.**
L-0 gives every widget one primary visual anchor. This container's slot holds a widget that already
has one, and two accent-filled controls of equal visual weight and unequal consequence — one answers
the question, one leaves it — is the failure. The container is chrome around somebody else's focal
point and must not compete with it.

### What tier of evidence backs the accessibility claim

`A11Y-021` requires an accessibility claim to distinguish the automated tier from the asserted one.

**Produced here:** the DOM layer — names, roles, relations, focus and what the keyboard does — on
**Chromium only**, in this package's own Vitest browser project. Every Vitest browser project in this
repository is Chromium-only.

**Produced elsewhere, and this paragraph replaces the gap it used to record.**
`packages/conformance/tests/container-a11y.spec.js` grades this widget on **Chromium, Firefox and
WebKit**: an accessibility-engine analysis in four states, the E1 overflow and E2 long-label layout
backstops at 320px, and **SL-2** — that a non-current child is absent from the accessibility tree and
unreachable by Tab. The root `conformance` script's `WEBNUBS_REQUIRE_CONTAINER_WIDGET=1` is read by
that spec's module-level guard, so a forgotten `dist/` fails the gate rather than removing it. It lives in the
conformance package.

**SL-2 is therefore discharged, and this package's Chromium tier is now corroboration rather than
evidence.** `test/browser/hidden-step.test.js` says so in its own header. Removing a child from the
accessibility tree and from the tab order is a claim about three engines and one engine cannot make
it; the three-engine spec is where it is made.

**Still not produced: the speech layer.** Nothing in this project verifies what a screen reader
actually announces, on any engine. That item has been recorded as blocked pending assistive-technology
access in three consecutive phases and neither spec closes it.

## Commands

Every command below was executed before it was written down. Their invocations and exit codes are
not recorded in this repository; `test/readme-truth.test.js` asserts
that each one names a script or a vitest project that exists, and says in its own header that it does
not run them.

```sh
pnpm --filter @webnubs/widget-container build   # one ES chunk into dist/, plus its map and the CEM
pnpm --filter @webnubs/widget-container size    # the per-page byte budget
pnpm vitest run --project=node widgets/container/test/
pnpm vitest run --project=container             # the browser project, chromium only by design
pnpm gate:determinism                           # builds every package twice and compares digests
pnpm gate:boundary-depcruise                    # no `ajv` edge from `^widgets/`, tests included
```

**Do not run `pnpm --filter @webnubs/widget-container test`.** It exits 0 having printed nothing and
run nothing: no package in this repository declares a `test` script, and `test` is a pnpm lifecycle
name, so the filter finds nothing to do and reports success. A green exit code from a command whose
body never ran is not evidence of anything. Test discovery belongs to the root `vitest.config.ts`,
which is why the two `vitest` lines above are the real commands — and why no `test` script was added
to this package's manifest to paper over it.

The package's own browser project runs **one** engine, deliberately: a claim about what three engines
do cannot be made by one, so every cross-engine assertion for this widget belongs in
`packages/conformance` — where, as recorded above, it now is.

```sh
pnpm conformance                                # all three engines, including container-a11y.spec.js
```

## Layout of this package

| Path                   | What it is                                                                             |
| ---------------------- | -------------------------------------------------------------------------------------- |
| `src/index.js`         | The element. Imports `lit`, `@webnubs/widget-base/lit`, and three local files.         |
| `src/steps.js`         | Slot ordering and step moves as a pure module, exported to nothing outside.            |
| `src/styles.css`       | The stylesheet, every fallback transcribed from `04-UI-SPEC.md`.                       |
| `src/messages/en.json` | The **learner**-facing runtime catalog (`FORM-028`).                                   |
| `authoring/en.json`    | The **author**-facing field catalog: `{}`, as the container has no fields — see below. |
| `form-schema.json`     | The authoring contract, deliberately empty.                                            |
| `custom-elements.json` | The manifest, emitted into `dist/` and hashed alongside the module.                    |
| `.size-limit.json`     | The derived budget, with its whole derivation in the `name` field.                     |

The two catalogs are asserted **disjoint by key**, because a learner string that ends up in the
author store is the single most likely mistake in a two-catalog widget and it is invisible in review:
every individual string is correct and only the _file_ is wrong. No catalog in this repository carries comment
keys (a host installs every key as an entry, and the kit's checks refuse them), so the check holds
by construction; the notes that explain a catalog's strings live in a `NOTES.md` beside it. This
package's author catalog holds one key, `container.name`: the container has no fields, so the only
string an author's tool shows for it is its name, which the form schema's root points at (FORM-042).
