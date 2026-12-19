# `@webnubs/telemetry-scorm12`

The SCORM 1.2 telemetry adapter for the reference viewer.

## Why the package name carries a version number

SCORM 2004 is a different data model, a different status vocabulary, and a different
scoring story. An adapter that claimed to be "the SCORM adapter" would be claiming to be
both, and the second one would arrive as a rewrite wearing the first one's name. The
package is named for the specification version it targets, and the boundary rule in
`.dependency-cruiser.cjs` was widened to cover a digit-carrying name so that this choice
did not silently move the package outside the boundary that protects it.

## Why SCORM 1.2 and not something friendlier

It was chosen as the **hardest** target rather than the most convenient one. SCORM 1.2 has
no `scaled` score field, its interaction elements are write-only, its status vocabulary is
a four-state enum that does not line up with a neutral pass/fail, and its suspend data
carries a hard published limit. A neutral abstraction is only proven by the target that
fits it worst — if the protocol's 0-to-1 score and its neutral event stream survive this
projection, the abstraction is real; if they only survive a target that already shares
their shape, nothing has been shown.

## What is here today

| Module            | Export                                          | What it does                                                                                                      |
| ----------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `src/index.js`    | `createScorm12Adapter(options)`                 | The adapter itself. Everything it needs from its environment is a construction argument.                          |
| `src/find-api.js` | `findApi(startWindow, { maxTries })`            | Walks ancestor contexts, then the opener's, looking for the LMS API object. Returns `null` when there is none.    |
| `src/project.js`  | `projectScored(scored, passThreshold)`          | The neutral `{score, complete}` pair projected onto the four target values. The only place that vocabulary lives. |
| `src/suspend.js`  | `serialiseState(map)`, `parseState(serialised)` | The state map to and from `cmi.suspend_data`. Deterministic out, refuse-or-nothing back.                          |

The `.` entry in the `exports` map arrived with `src/index.js`, in the same commit, which
is what the plan that created this package asked for: a `.` entry naming a file that is not
there resolves to an error rather than to an absence, so the two belong together.

## Declared capacity and the byte/character false positive

### The short version

The adapter measures learner state in **encoded UTF-8 bytes** and declares a capacity in
bytes. SCORM 1.2's `cmi.suspend_data` limit is published in **characters**. Those two units
diverge the moment content is not pure ASCII, and the divergence is not papered over: it is
a documented, bounded false positive with a regression test
(`test/byte-vs-character.test.js`) and an operator-facing remedy.

### Why bytes, given the platform counts characters

`STATE-008` requires the measurement in encoded bytes of the serialised payload as the
adapter will transmit it. `STATE-009` forbids measuring in characters, in unencoded string
length, or in pre-serialisation size, **and it carries no exception clause**. There is no
reading of those two requirements under which a character mode is conformant, which is why
this package does not have one and why adding one would not be a configuration option — it
would be a requirement violation.

The theorem that makes the byte rule safe rather than merely compliant, executed in CI in
`packages/protocol-types/test/byte-floor-theorem.test.js`:

```
utf8ByteLength(s)  >=  s.length (UTF-16 code units)  >=  codePointCount(s)
```

So any payload within _N_ encoded bytes is within _N_ characters under every available
reading of "character". The byte floor can **over-refuse** and can **never under-detect**.

### The false positive, stated plainly

A payload between the capacity in bytes and the capacity in characters is refused although a
character-counting store would have taken it. The bound is the encoding's: three times for
CJK text, twice for accented Latin. Three thousand CJK characters is nine thousand encoded
bytes — comfortably inside a 4096-**character** store and well outside a 4096-**byte**
capacity.

That is the wrong answer in one direction and the safe direction is the one it errs in.
`06-state.md` §7 states the preference the specification takes every time: _between a
failure the learner can see and a failure nobody can see, take the visible one._ A refused
write is visible — the widget is told, the learner is told, and the operator gets a console
line with the numbers. `STATE-011`'s own rationale records the alternative as
field-observed across multiple LMS implementations: **silent truncation**, where the store
accepts the write, keeps a prefix, returns success, and the loss surfaces later as an
attempt that reloads into a corrupt state. A measurement that can under-detect is a
measurement that can produce that. This one cannot.

### The operator's remedy, concretely

Capacity is a **constructor option in bytes**, not a constant:

```js
createScorm12Adapter({
  startWindow: window,
  contentInstanceId,
  suspendDataCapacityBytes: 12288, // an operator who has verified their store
});
```

An operator who has verified that their platform counts characters, and that their content
holds text inside the basic multilingual plane, declares a larger capacity **in bytes** —
4096 characters of three-byte text is 12288 bytes — and everything downstream stays in
bytes. Nothing anywhere acquires a character mode, no admission predicate tests a string's
length, and `STATE-009` is never in question.

This mirrors controls that already exist on the two platforms named in this phase's deferred
item: Moodle's SCORM 1.2 standards-mode toggle, and SCORM Cloud's per-package maximum
suspend-data size. The setting exists there for the same reason it exists here.

### Provenance, and why a refusal names it

The adapter exposes `capacityProvenance`, which is `'default-provisional'` or
`'operator-declared'`, and every over-budget diagnostic carries it. `STATE-018` requires a
failed write to reach an operator, and a byte count alone does not do that job: an
administrator reading _"refused, 4700 bytes, capacity 4096"_ cannot tell a conservative
default from a figure somebody measured against their own store. The provenance is the
difference between "raise the setting" and "the store is genuinely full", and it is the only
thing in the line that answers the question the administrator actually has.

### The framing this adapter adds, declared to the allocator

The capacity is the store's; the **framing** is this adapter's own. Everything it keeps for
the whole attempt goes into one JSON object, whose braces, quoted state keys, colons and
commas are inside the same budget as the widgets' payloads — which is what `STATE-012` means
by "the host's own bookkeeping".

The viewer allocates against that total, but it measures widget payloads and cannot see the
framing. It must not compute it either: doing so would mean the viewer modelled this
adapter's encoding, and a second adapter with different framing would then make the allowance
silently wrong. So the adapter declares it, as **`hostBookkeepingBytes(entries)`** — a
function, not a number:

```js
const adapter = createScorm12Adapter({ contentInstanceId: 'course-7-page-3' });

// The viewer does this for you; it is shown here because the shape is the point.
adapter.hostBookkeepingBytes([
  { widgetId: 'q1', bytes: 54 },
  { widgetId: 'q2', bytes: 23 },
]); // -> the encoded bytes this adapter will write BEYOND those two payloads
```

**It is a callable because no constant is correct.** The framing is a quoted state key and a
separator per entry, and a state key carries the content instance identifier and the widget
identifier — so the figure depends on which widgets are present and how long their
identifiers are. `ENVELOPE-007` bounds no `widgetId` length, so any number declared once is
wrong for some conformant attempt, in the direction that admits a write this store will then
refuse.

### The viewer's own record

The viewer keeps a record of what it observed, so a container's running score and open gates
survive a reload. This adapter stores it in the same `cmi.suspend_data` object, under
`host:<len>:<contentInstanceId>`, through `readHostRecord()` and `writeHostRecord(value)`. Those
answer exactly as `readState` and `writeState` do and are refused by the same rules. Every
widget's key begins with a digit, so no widgetId can produce that key. When the viewer measures
an attempt that holds the record, it calls `hostBookkeepingBytes(entries, {hostRecord: true})`,
and the record's key is counted as one more entry.

Supplying it is what makes the operator report add up: `committedBytes +
hostBookkeepingBytes` equals what the store actually holds, which is the arithmetic
`STATE-018` puts in front of an administrator. Without it the report was short by exactly the
framing, every time, and silently.

The measurement itself lives beside `serialiseState` in `src/suspend.js`, deliberately: two
implementations of one encoding, free to drift apart, is the defect the declaration exists to
remove.

### The number keeps its provisional marker

`4096` is the default and it is **provisional**, per `D-05`. It has not been verified against
a real platform store, this phase does not verify it, and this phase's research flag stays
**open** at phase close. `spec/protocol/06-state.md` keeps its `provisional` markers
untouched.

That deferral is safe precisely because of the mechanism above. Making the capacity a
configuration rather than a constant is what turns correcting the number later into a config
change instead of a code change — which is the whole reason the deferral was affordable in
the first place, and the reason removing the marker before the verification happens would
convert a decision that was deferred into one that was made by forgetting.

### What is not here, deliberately

- **No `unit: 'characters'` mode.** `STATE-009` is unconditional.
- **No admission predicate that tests a string's length.** Same requirement, one step
  further in. The operator's remedy above achieves the same operational outcome with a
  number in a config file.
- **No truncation, prefixing, or best-effort write.** `src/suspend.js` contains no slicing
  operation and `measureStateBytes` exposes no string field, so there is no "make it fit"
  affordance for anybody to reach for.

## Still to come

The widget-facing halves of the viewer boot path, in later plans.

## The discovery walk, and why the starting context is a parameter

`findApi` takes the browsing context to start from as its first argument instead of
reading a global. That is the design and not a convenience: it turns three behaviours that
are otherwise inseparable into three that can each be asserted on their own.

1. **The depth cap.** The published ADL algorithm halts after seven steps, and the
   published note calls seven _"an arbitrary number, but should be more than sufficient."_
   The cap is honoured rather than reinvented. It is a parameter so a test can move it, not
   so a deployment can.
2. **The opener fallback.** When the ancestor chain yields nothing, the opener's ancestors
   are searched. Content launched into a pop-up is the case this exists for.
3. **The cross-origin throw.** Property access on a cross-origin ancestor throws. The read
   is inside a `try`, and a throw ends **that chain** rather than the whole search — so a
   frame with an unreachable ancestor and a perfectly reachable opener still finds its LMS.
   Nothing from the thrown value is read, kept or returned.

The caller must start the search from the content's **top-level** browsing context. The
published documentation warns the algorithm "will not work properly in all contexts if
called from one of the child frames"; making the start an argument is what puts that
obligation somewhere a caller can see it.

## `null` is an answer, not an error

`findApi` returns `null` when it finds nothing, and it does not log, throw, or render.
"Viewer booted, no LMS found" is a distinct absence from "bare page" and from "viewer
failed to boot", and it is deliberately **not** a widget-visible state: the viewer's host
services keep working against an in-memory store, telemetry goes to a recording sink, the
learner is shown nothing, and one operator diagnostic names the search that was performed.
The widget must not branch on it, the learner cannot act on it, and the person who can —
whoever assembled the LMS page — reads consoles. Emitting that diagnostic belongs to the
code that constructs the adapter, because that is the only code that knows an LMS was
expected.

## Testing

`test/support/fake-window-chain.js` builds chains of plain objects shaped like browsing
contexts — a chosen depth, an API at a chosen level, a cross-origin ancestor at a chosen
level, an early self-parented top, and an opener branch. No iframe and no browser are
involved, which is the whole point of the injected start.

`test/fake-api.js` is a recording SCORM 1.2 test double. It lives in this package's test
tree deliberately: it is not a type, so it does not belong in `@webnubs/protocol-types`,
and the CONF-01 boundary keeps it out of `@webnubs/conformance` — if the conformance suite
ever wants one, it writes its own.

```sh
pnpm typecheck && pnpm vitest run --project=node packages/telemetry-scorm12/
```

**`pnpm typecheck` first is load-bearing, and it is the one build-order fact this package
has.** `src/index.js` imports `measureStateBytes` from `@webnubs/protocol-types/state`,
deliberately rather than re-deriving it — the repository has exactly one implementation of
the byte measurement so that a widget author, an adapter author and a test all get the same
number. That package's `exports` map points at `dist/`, which is generated by `tsc -b` and
is not in version control, so a checkout that has never been typechecked resolves the
import to `ERR_MODULE_NOT_FOUND`. CI runs `pnpm typecheck` before `pnpm test` for this
reason; a local `pnpm test` on a fresh clone needs the same order.

## Licence

Apache-2.0.
