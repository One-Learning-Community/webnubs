# @webnubs/protocol-types

TypeScript types and JSON Schemas for the [Grout Interactive Content
Protocol](../../spec/README.md). Types at build time, schemas at run time; no
behaviour either way.

## Zero runtime dependencies, on purpose

This package has no `dependencies` and must never acquire any. The conformance
suite depends on it, and the conformance suite's whole claim is that it tests
the specification rather than this project's implementation of it — so anything
this package pulls in crosses that boundary along with it. `ajv` is here as a
`devDependency` because the envelope tests validate fixtures with it in Node;
the browser-side validator is a different tool for CSP reasons, and neither ever
becomes a dependency of a consumer.

## Exports

| Subpath | Contents |
|---|---|
| `./envelope` | Content envelope types — `ContentEnvelope`, `WidgetReference`, `ContentMetadata`, `CapabilityName` |
| `./telemetry` | Telemetry event types |
| `./state` | Learner-state types |
| `./schemas/*.json` | The JSON Schemas, importable by path |

**The exports map is complete and is not to be edited when a subpath's source
lands.** `./telemetry` and `./state` are declared here but their sources are
written by sibling plans in the same phase. Until those land, an export-map
validation run — `publint`, `attw` — reports those two subpaths as resolving to
nothing. That gap is expected and is not a defect; it closes when the source
files arrive, and it exists this way so that no later plan has to edit this
manifest and two concurrent plans cannot collide on it.

## What the schema cannot say

Everything in this section has the same shape: a fact about the relationship
between two members of one array. JSON Schema 2020-12 can say a great deal about
each member on its own and almost nothing about a pair of them, and a contorted
construct that is wrong in an edge case is worse than a plainly stated gap. So
the gaps are stated.

`ENVELOPE-007` requires `widgetId` to be unique within an envelope. The schema
does not enforce that: uniqueness across a keyed property of an array is
expressible in 2020-12 only awkwardly.

The container structure `ENVELOPE-031` through `ENVELOPE-035` put on a widget
entry adds four more, and each is a relation between entries rather than a
property of one:

- **A dangling slot.** `ENVELOPE-031` requires a slot's `childWidgetId` to equal
  the `widgetId` of exactly one other entry. The schema can require a non-empty
  string; whether any entry answers to it is a lookup across the array.
- **A double claim.** One `widgetId` claimed by two containers. Each entry is
  locally well formed, and the contradiction exists only between them.
- **A container claiming itself.** A slot whose `childWidgetId` is its own
  entry's `widgetId` — again a comparison between two positions in the tree,
  and the degenerate cycle.
- **A container claiming another container.** One nesting level is the current
  bound, and deciding whether a claimed entry is itself a container means
  looking at that entry's own `slots`, which is a second entry away.

Two smaller ones come with the same change: `slotId` uniqueness **within** a
container's `slots` array — `ENVELOPE-031` requires it, and it is the
`ENVELOPE-007` gap one level down — and a `gates` member naming a `slotId` the
same entry does not declare.

None of these resolves to a winner. `ENVELOPE-028`'s discipline is that a
structural contradiction is refused loudly rather than resolved quietly, which
is how the viewer already treats an integrity mismatch.

**Where they are checked, stated as it actually is.** An earlier version of this
note named the authoring tool and the host as two places that already checked
document uniqueness. That was not true when it was written and it is not true
now: nothing in this repository checks it. `packages/content-validate` exports
one function, which validates a config value against a widget-supplied form
subschema and never sees a `widgetId`; neither `packages/viewer` nor
`packages/studio-editor` carries a duplicate check; and this schema's only
consumer in the tree is this package's own test. The claim is corrected here
rather than quietly removed, because a reader who relied on it deserves to know
it was wrong.

The cross-entry checks above land in `packages/content-validate` as an
imperative envelope-structure pass, and the host refuses independently at render
time — not as defence in depth but because, until that pass exists, the host is
the only defence a learner gets.

**Where they are now checked.**
`@webnubs/content-validate/envelope-structure` exports
`validateEnvelopeStructure(envelope)`, which returns every fault in one verdict
and throws on nothing. It reports six codes: `dangling-slot`, `double-claim`,
`self-claim`, `container-claims-container`, `duplicate-widget-id`, and
`duplicate-slot-id`.

**`ENVELOPE-007` document uniqueness is closed by that pass**, and the previous
sentence here — that it was adjacent, cheap, and nonetheless not closed — was
wrong about the "nonetheless". The four checks above cannot be *correct* without
it: `ENVELOPE-031` requires a slot's `childWidgetId` to equal the `widgetId` of
**exactly one** other entry, and with duplicates admitted every lookup silently
answers with the first of them, so "exactly one" is approximated as "at least
one" throughout. Uniqueness is not an adjacent nicety that pass could have
skipped; it is a precondition of the pass meaning what it says.

**The host does not repeat the uniqueness check**, and that asymmetry is
deliberate. `packages/viewer/src/container-plan.js` takes the first entry on a
duplicate and says so; a second enforcement point there would be a second thing
to keep correct, and the one that drifted would be the one nobody was reading.
The *structural* checks are repeated by the host, because those decide
whether a learner is shown a structure nobody authored.

**The two smaller gaps this section used to call open are not open in the way
that sentence said**, and it was wrong about the second of them on the day it
was written. Neither one now reaches a learner unchallenged; one of the two is
still a gap in the *validator* tier and is named as that rather than as nothing.
A register that claims a class of malformed content goes unchallenged, when it
does not, sends the next reader looking for a hole that is already closed.

- **`slotId` uniqueness within one container's `slots` array** is checked at both
  tiers, under the code `duplicate-slot-id`. `packages/content-validate`
  reports it as a fault; `packages/viewer/src/container-plan.js` refuses the
  container outright and renders the structural notice at its mount point. It is
  repeated by the host on the same reasoning as the four structural checks
  above, and for one more: it has no symptom. Shadow-DOM assignment gives every
  light-DOM node named for a slot to the *first* `<slot name=…>` in tree order,
  so the repeated place is blank for the whole session; the availability record
  a gate is evaluated against is keyed by `slotId`, so the two collapse to one
  key and one gate is discarded. Nothing renders and nothing reports.
- **A `gates` member naming a `slotId` the same entry does not declare** is not
  checked at install time, so it remains a *validator* gap. It is not a
  learner-facing one: `packages/viewer/src/gating.js` raises
  `gate-slot-not-declared` and `gate-observed-slot-not-declared` for exactly
  that, the viewer runs the check at boot, and the container renders its refusal
  surface rather than a gate nobody authored.

Raised here so it is found rather than discovered.
