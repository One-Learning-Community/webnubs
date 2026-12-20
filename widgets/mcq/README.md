# `@webnubs/widget-mcq`

Single-item scored multiple choice. The reference widget, and the first member of the widget tier.

It exists to be copied. Everything below that reads like a rule is a rule a third party has to be
able to satisfy **without installing anything from this repository** — no build config, no ESLint
config, no TypeScript, no decorators. If satisfying one of them required a file of ours, the
boundary leaked and the rule is wrong.

## What the module exports

Three names, and a host reads all three before any of this widget's code runs.

| Export             | What it is                                                                                    |
| ------------------ | --------------------------------------------------------------------------------------------- |
| `WidgetClass`      | The element class (`MODULE-011`).                                                             |
| `suggestedTagName` | `webnubs-mcq` — a **suggestion** (`MODULE-011`, `MODULE-012`).                                |
| `capabilities`     | The frozen declaration of the host services this widget calls (`CHANNEL-007`, `CHANNEL-008`). |

`capabilities` is written once and used in both places — as the module export and as
`WidgetClass.capabilities` — because there are two declarations and they are not interchangeable.
The module export is the normative one: it is what an administrator reads when approving an
install, what a registry publishes, and what the conformance suite grades. It is readable
**without instantiating the element**, which is what makes the install-time review possible at
all: a widget that never calls connect, or that lies at connect time, is still refused on the
strength of what this file says about itself.

The tag name is a suggestion because `MODULE-019` makes the resolved name host-determined — a host
appends a discriminator derived from the pinned module URL. **Nothing may depend on the registered
name**: not content, not a style selector, not a conformance assertion.

### If you are copying this file

Change the **prefix**, not just the noun. `webnubs-` is reserved to this project (`MODULE-013`).
`acme-mcq` is right; `webnubs-quiz` is not yours to publish.

## Two things that are load-bearing and look like style

**`lit` and `@webnubs/widget-base` are peer dependencies, never dependencies.** They are what the
shared build factory externalises, and a `dependencies` entry is how a second copy of the substrate
arrives on a page. Two copies is two `ReactiveElement` identities, a duplicate registration hazard,
and a per-page cost that grows with the widget count — on a page that looks like it is working.

**There is no dynamic `import()` in this package, and there must not be.** It emits a code-split
chunk referenced by a _relative_ specifier. Under `D-13` a viewer verifies a module's bytes and
imports it from a `Blob` URL, and a blob has no base URL to resolve a relative specifier against —
measured, with the engine's own error text, in `packages/viewer/test/browser/blob-loading.test.js`.
So the widget renders perfectly in development, where the module is served from a real URL, and
goes blank at a learner's machine. `test/single-chunk.test.js` builds the package and asserts both
halves against the emitted bytes, because the specifier is written by the bundler rather than by an
author and the source is not an honest subject.

## The form schema

`form-schema.json` is what the studio renders an authoring form from, and it ships with the widget.
Two shape decisions carry most of its weight.

**Feedback bands are thresholds, not intervals.** A band authors only `from`. There is no `to`, and
`additionalProperties: false` makes writing one a refusal rather than a field nobody reads. The
widget sorts by `from` and derives each band's half-open upper bound from the next band's, with the
last closing at `1.0` inclusive. **A gap and an overlap are therefore unrepresentable rather than
validated** — which is what `D-10` asked for and what JSON Schema 2020-12 cannot express as a
cross-item coverage constraint. `contains` with `minContains`/`maxContains` pins exactly one band at
zero, so the covered range starts at 0 and starts there once.

> Deliberately **not** `prefixItems`. In 2020-12 `items` applies only to positions _after_ a prefix,
> so constraining position 0 that way would leave the first band — the one that must exist — exempt
> from every constraint below it, including the ban on an authored upper bound. That is measured
> against the render-time validator and is a test case.

One residual case survives: two bands sharing the same **non-zero** `from`. JSON Schema has no
uniqueness-by-property keyword, so the widget reports it through its defensive path — score and
verdict render, band copy does not, diagnostic logged — rather than refusing to render. It is the
failure whose consequence is benign, and one residual check is a far smaller surface than a bespoke
coverage validator.

**Single- versus multiple-answer is a flag, validated against the answer key.** Never derived from
it. Deriving it flips the interaction model, the keyboard pattern and the partial-credit
arithmetic — invisibly, at the moment an author adds a second correct answer. The flag defaults to
single-answer: `multipleAnswer: true` requires at least two correct entries; `false` or absent
requires exactly one. An option with no `correct` key is not correct.

`maxAttempts` is optional and **its absence means unlimited**. There is no sentinel, because a
sentinel is a second meaning for a number that already has one and the first person to write
`maxAttempts: 0` will mean "none allowed".

## Two catalogs, and they are not the same catalog

| File                   | Who reads it                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------------- |
| `authoring/en.json`    | An **author**, in the studio. The `FORM-028` field catalog: schema labels and descriptions. |
| `src/messages/en.json` | A **learner**. Every runtime display string.                                                |

A translator localising the editor touches the first and nothing else. Four catalogs exist across
this project — these two, the viewer's chrome, and the studio's chrome — and conflating any two
produces a surface half in one language.

**No display string is written as a literal in the element.** Every one resolves through the
catalog, and a missing key renders **the key itself, verbatim** — never blank, and never an English
fallback. A raw `mcq.check.label` is searchable and obviously wrong; a blank button reads as a
design decision; an English fallback is worst of the three because it looks finished.

## What this build does not do yet

Option rendering, selection, scoring, the two keyboard patterns, learner state and telemetry are not
here. The element mounts, satisfies the export contract, and renders the empty and error states in
full; the question itself renders nothing, and the emptiness is meant to be conspicuous rather than
mistaken for a stub. An attempt is **not** started on connect — `TELEMETRY-007` puts
`attempt.started` on the first learner interaction, and a restore from saved state connects without
the learner having done anything.

## Commands

```sh
pnpm --filter @webnubs/widget-mcq build   # one ES chunk into dist/, plus its map and the CEM
pnpm --filter @webnubs/widget-mcq size    # the per-page byte budget
pnpm vitest run --project=node widgets/mcq/test/
pnpm vitest run --project=mcq             # the browser project
```
