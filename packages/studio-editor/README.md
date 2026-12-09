# @webnubs/studio-editor

Schema in, form out. The layout adapter, the i18n resolver, the custom-field adapter,
and the studio's own chrome. It never validates — validation is
`@webnubs/content-validate` — and it never resolves a URL to find a field.

## Two entry points, and the line between them

- **`@webnubs/studio-editor`** is three pure functions and the constants that describe
  what they emit. Every module reachable from it is testable under Node, imports no
  view framework, and holds no state beyond the layout adapter's cache. That is not a
  tidiness claim: it is what lets this package's security properties be asserted
  against a fixture in milliseconds rather than against a screenshot.
- **`@webnubs/studio-editor/components`** is the rendering half — the form root, the
  field wrapper, and the built-in controls. Importing it brings Vue and the schema
  renderer with it.
- **`@webnubs/studio-editor/tokens.css`** is the token layer. The form root imports it
  itself, so an embedder gets a themed editor without doing anything; the subpath is
  published for an embedder who wants to load it eagerly or override it.

Import from the root for the transformations. Import from `/components` to render them.

## Custom fields: the absence of a path, not a blocked one

A `custom` field names an element tag in `x-grout.element` and nothing else. The studio
looks that string up in a set fixed when the widget was installed, and renders an element
with it. There is no fetch in that sequence, no dynamic `import()`, and no URL anywhere,
because no value in it is a URL and none of them is concatenated into one — which is what
lets a reviewer establish the property by reading the code path end to end rather than by
tracing what a value could become.

Three plain modules carry it, on the ROOT barrel rather than the component one, because an
absence is only checkable if the thing being checked is small enough to read:

- `custom-field/registry.js` — the frozen install-time tag set. The membership store lives
  in a closure and is never handed out, because `Object.freeze` on a `Set` does not prevent
  `add` and a frozen one would be a guarantee that reads correctly and is not one.
- `custom-field/mount.js` — the membership test, the three outcomes, and the bounded wait.
- `custom-field/bindings.js` — the property bag, every key of which forces a DOM property
  assignment. Read its header before touching it: an unforced binding is a load-order race
  that works after a hot reload and fails on a cold load.

`test/no-remote-fields.test.js` walks that graph from source and asserts over what it
collects, with the anti-vacuity assertions in front. It also asserts that
`src/CustomFieldSlot.vue` holds no logic, because the walker cannot read a single-file
component's script block and that is the one place a future change could hide.

## The authoring channel

`authoring/services.js` holds the closed set of services a custom field may call. It has
one member, `pickAsset`, and adding a second is a specification minor rather than an edit
to that file. `authoring/host.js` grants it, reusing `@webnubs/widget-base`'s channel,
transport and failure codes unchanged; the picker itself is a construction argument, so an
embedder supplies their own media library and this package never grows one.

## The byte budget is the studio's, not the viewer's

`.size-limit.json` has no room for a comment, so the reasoning lives here.

Two enforced limits, both measured from a real build rather than carried over from
research.

| Artifact                 | Measured (gzip) | Limit     | Margin |
| ------------------------ | --------------- | --------- | ------ |
| `dist/studio-editor.js`  | 72.51 kB        | **76 kB** | ~4.6%  |
| `dist/studio-editor.css` | 2.41 kB         | **2.5kB** | ~3.6%  |

### Why the JavaScript limit moved from 71 kB to 76 kB

**The gate fired, which is what the previous margin was set to make happen.** 71 kB was
left at ~3.4% deliberately so that the next plan to add components would meet it rather
than spend the headroom silently. The migration notice and the publish gate are that
plan, and they cost 3.88 kB between them. Isolated by three builds rather than asserted:

| Build                                                            | Measured (gzip) |
| ---------------------------------------------------------------- | --------------- |
| Before this plan                                                 | 68.63 kB        |
| Plus `MigrationNotice.vue` and `migration-chain.js`              | 70.53 kB        |
| Plus `PublishRefusal.vue`, `PublishBar.vue` and `focus-field.js` | **72.51 kB**    |

So the notice costs **1.90 kB** and the publish gate costs **1.98 kB**. Neither is a
number to talk down: the notice is MIGRATE-046's whole obligation and the gate is
MIGRATE-044's, and both are three small components plus two plain modules with nothing
in them that could be smaller without being less.

`focus-field.js` is on the ROOT barrel and still costs the studio page, because
`PublishRefusal.vue` imports it — which is correct rather than a placement mistake: the
refusal is where AUTHORING-023 is called, so a page rendering the gate needs it. What it
buys by being on the root barrel is that a consumer implementing the authoring surface
in another framework can take the focus contract without taking Vue.

**The new margin is ~4.6%, which is about 3.5 kB**, and it is set on the same terms: it
is more than bundler patch-level variance, so hitting it is a decision point rather than
a flake, and it is not enough to absorb another surface without somebody noticing.

**The CSS limit was NOT moved.** 2.41 kB against 2.5 kB, a ~3.6% margin, and three
components' worth of rules went in this plan. The next component to add a stylesheet
will hit that gate, which is where it should be hit.

### Why the JavaScript limit moved from 42.5 kB to 71 kB

**Almost all of it is the Markdown parser, and it was measured rather than assumed.**
Three builds, one variable each:

| Build                                                                                           | Measured (gzip) |
| ----------------------------------------------------------------------------------------------- | --------------- |
| The eleven components, before the Markdown field                                                | 40.53 kB        |
| Plus four components and the modules behind them                                                | 45.71 kB        |
| Plus `@webnubs/markdown` — micromark, `mdast-util-from-markdown`, three GFM sub-extension pairs | **67.51 kB**    |

So the fourteen components cost **5.18 kB** between them and the parser costs
**21.80 kB**. That is not a number to be talked down: the flattening affordance parses
the author's value at both tiers and compares the trees, which is what makes the
silent-loss failure visible, and there is no smaller thing that does it. `markdown-it`
would be smaller and is refused for reasons that have nothing to do with size: it produces a
flat token stream oriented to HTML strings, not a tree.

**One thing was taken back out on the strength of the measurement.**
`src/validate-field.js` was briefly exported from `src/components.js` as well as from
the root barrel, and that alone was **7.5 kB** — `@cfworker/json-schema` plus the
validator around it — charged to every studio page for a seam that arrives as a prop
(`FormRoot`'s `validateField`). It renders nothing, so it belongs on the pure barrel
and only there. The same argument the split was made on, applied in the other
direction.

**The remaining option, not taken.** The parser could be reached through a dynamic
import so it is a separate chunk fetched when a Markdown field first renders. That is
a real architectural change rather than a tuning knob — this package's header states
that it never resolves a URL to find a field, and a bundler-emitted chunk is a URL —
so it needs deciding rather than doing. Recorded here so the next person to look at
this number finds the option already considered.

**The margin stays at ~5%,** for the reason it was set there.

### Why the JavaScript limit moved from 37.5 kB to 42.5 kB

The 37.5 kB figure was measured when this package was `FormKitSchema` plus an empty
barrel: 32,530 B gzip, plus roughly 15% headroom. Three pure modules took it to
35.66 kB, and the first eleven single-file components take it to **40.53 kB** — past
the limit by 3.03 kB. The limit was therefore re-measured and re-argued rather than
nudged until the gate went green, which is the only way a budget stays a budget.

**The margin is deliberately tighter than the original 15%.** Five field types, the
migration notice and the publish gate are still to come, and at 15% the headroom
would quietly absorb most of them — so the next plan to add components would spend
the budget without anyone deciding to. At ~5% it will hit the gate, re-measure, and
make the same argument in the open. Two kilobytes is still comfortably more than
bundler patch-level variance, so this is a decision point rather than a flake.

### Why there is now a stylesheet limit

There was not one before, because there was no stylesheet — this package's `tokens.css`
is the first CSS file in the repository. An unmeasured artifact is an artifact with no
budget, and the CSS grows with every component added, so it gets its own line rather
than being folded into the JavaScript figure it does not appear in. Its margin is
proportionally much larger because a 1.58 kB stylesheet is a handful of rules: one new
component moves it by a far larger fraction than it moves the bundle. Four components
later it is 2.01 kB and the margin is ~24%, which is exactly the shape that prediction
took: the limit has not moved and the next component or two will reach it.

### Two things about these numbers to keep in view

**They are deliberately separate from the viewer's.** Forty-odd kilobytes gzip is
acceptable in an authoring surface — a tool someone opens on purpose and keeps open
while they work. The same bytes on a learner's page would be indefensible. The viewer
must carry its own budget, measured against its own build; nothing here is a precedent
for what a learner downloads.

**The measured entry is a published entry.** `size/entry.js` used to exist because the
budget had to be measured against something and the barrel did not yet reach the render
library; it was deleted when `src/components.js` arrived, because a budget measured
against a different entry than the one that ships is a budget that drifts silently.
