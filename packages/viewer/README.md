# @webnubs/viewer

The reference viewer. It verifies widget module bytes against the manifest before
importing them, derives every widget's context and origin itself, owns the page's
single live region, and hosts the telemetry adapters. Widgets never learn where
they were mounted.

This document is mostly about the first of those, because the first of those has a
deployment cost and the others do not.

## The integrity claim, stated the way INTEGRITY-011 requires

`INTEGRITY-011` obliges an integrity guarantee to name **the point at which it is
enforced** and **the behaviour when the mechanism is absent**, and says in as many
words that any answer of the form "the browser handles it" fails the requirement,
because it names neither. So:

> **Enforcement point.** At **render time**, in the viewer, before the import. The
> viewer fetches a widget module to an `ArrayBuffer`, digests those exact bytes
> with `crypto.subtle`, compares the digest to the hash the content pins, and only
> on a match constructs a `Blob` from **the same buffer** and imports that.
>
> **Behaviour on absence or mismatch.** The import is refused. Nothing is
> imported, nothing is registered, no element is defined, and a named error
> carrying the pinned URL, the expected digest and the actual one is thrown. The
> viewer never falls back to an unverified import.

The bytes executed are the bytes hashed. That is the whole property, and it is why
the viewer does not instead digest the bytes and then `import()` the pinned URL a
second time: nothing guarantees a second fetch returns what the first one hashed,
so that shape reads as verified and executes unverified bytes.

Making it true costs four things. Each is stated below with its cost rather than
as a directive, because three of them are real constraints on the embedding page
and one of them weakens a security control.

## 1. `blob:` must be present in `script-src`, and the relaxation is not free

The viewer imports verified bytes from an object URL, so a page whose
Content-Security-Policy omits the blob scheme from `script-src` cannot run any
widget at all.

```
Content-Security-Policy: script-src 'self' blob:
```

**State the cost plainly, because this project's pitch is privilege separation.**
Adding `blob:` to `script-src` lets any script already running on the page
construct a blob containing arbitrary JavaScript and load it. In what it admits,
the relaxation is broadly comparable to permitting evaluated script. That is a
real weakening and it is not repaired by anything below.

**The mitigating argument, and its limit.** The viewer's blob is built from bytes
whose hash was verified against the manifest immediately beforehand, so on a page
where the viewer is the only blob producer, the relaxation buys an attacker little
beyond what `script-src 'self'` plus any cross-site-scripting flaw would already
give them: an attacker who can run script on the page can already act. The limit
is the clause in the middle — *on a page where the viewer is the only blob
producer*. On a page that already builds blobs for other reasons, or that has
other script with different provenance, the residual is larger, and it stays
larger. Deployments that cannot accept this should not adopt render-time
verification; there is no configuration that keeps the guarantee and drops the
requirement.

**When the mechanism is absent, the viewer says so once.** `blob-probe.js` runs a
single trivial blob import at boot, before any widget is fetched. A restricted
policy therefore produces one diagnostic naming the policy and the required
directive, rather than one identical per-widget integrity failure for every widget
on the page, from which an operator would have to infer the common cause. This is
possible only because the failure is observable: a blob import under a policy
lacking the scheme **rejects**, which is asserted with a real response header on
Chromium, Firefox and WebKit in `packages/conformance/tests/blob-csp.spec.js`.

**That absence behaviour has been observed rather than inferred.** The paragraph
above describes what *this viewer* does, and until it was watched happening it was
a claim derived from a property of the engine.
`packages/conformance/tests/viewer-csp.spec.js` serves this viewer under a real
`Content-Security-Policy` response header on all three engines and observes the
whole of it end to end: the verified import rejects with a named load failure, the
boot probe reports the condition **exactly once**, the diagnostic names both
`script-src blob:` and the secure-context requirement, and **no widget module is
fetched afterwards** — with the same page under the same policy plus `blob:`
mounting the widget, so the spec fails in both directions rather than only proving
that something broke. `INTEGRITY-011` forbids naming an absence behaviour that
turns out to be silent, and that observation is what discharges the obligation
here rather than restating it.

## 2. The page must be a secure context

`crypto.subtle` — the digest primitive the verification rests on — exists only in
a **secure context**. TLS qualifies. So does loopback, which is why the viewer's
origin resolver admits `localhost`, `*.localhost` and the `127.0.0.0/8` block over
a plain scheme and admits nothing else over one.

A plain-http staging origin is **not** a secure context and has no `crypto.subtle`
at all. There, the viewer **fails closed**: it refuses before it fetches anything,
with a diagnostic naming this requirement. It does not skip verification and
proceed.

That refusal is deliberate and is `INTEGRITY-003`'s posture — fail closed on an
algorithm the host cannot compute — applied to an unavailable primitive. A
verifier that degrades to trust when it loses the capability is worse than no
verifier at all, because the claim outlives the check and the deployment that is
not protected looks exactly like the deployment that is.

## 3. Source maps do not resolve from a blob URL

A `//# sourceMappingURL=…` comment is a relative reference, and a blob URL has an
opaque path that cannot serve as a base. So a widget's source map will not load
automatically for a module the viewer imported.

**This is accepted, not worked around.** Rewriting the comment in the fetched
bytes before hashing them would mean the executed bytes are not the hashed bytes,
which destroys the only property the whole mechanism exists for. The viewer does
not touch the fetched bytes for any reason.

The practical remedy is manual and adequate: devtools can load the map directly
from the pinned URL, which is where it is published alongside the module.

## 4. Import-map `integrity` is defense-in-depth and is never the claim

A host **may** emit import-map integrity entries for the modules it supplies
(`INTEGRITY-004`), and on browsers that support the key it genuinely covers the
window between install-time verification and load.

It **must not** be described as the guarantee that widget modules are verified
(`INTEGRITY-005`). A browser without support for the key does not report a parse
error and does not warn — it **ignores the key and loads the module anyway**, and
there is no reliable way to feature-detect the difference. That is the worst
available failure shape for a security control, because the unprotected
deployment is indistinguishable from the protected one. It is also exactly why the
viewer's own guarantee is render-time verification and not this: the "fail loudly
when the mechanism is absent" half that `INTEGRITY-011` demands cannot be
implemented for a key whose absence is silent.

So: emit it if you like, as **defense-in-depth**. Nothing in the viewer's
verification path depends on it, and no documentation of this project may present
it as the mechanism.

## What the viewer writes into your page

Everything the viewer renders lives inside one element it appends to the root you
hand it: a plain `div` carrying `data-webnubs-viewer`, with an open shadow root.
The stack, every mount box, every refusal, the page-level banner and every widget
element are inside that shadow root. Your stylesheets cannot select any of it, and
the viewer's own rules cannot reach your page.

Outside that element the viewer writes three things, and nothing else:

- **The live region**, when you do not pass your own as `liveRegion`. It goes into
  your root, in the light DOM, because the specification requires one host-owned
  region for the whole page (A11Y-004).
- **The `data-webnubs-host-expected` attribute on `<html>`**, set before anything
  else so a widget can tell "the viewer failed to start" from "no host here".
- **One entry per widget module in the page's custom element registry**, under a
  name derived from the pinned module URL, so two versions of one widget never
  collide.

Nothing is added to your root itself: no class, no attribute, no style. The viewer
inserts no `<style>` element anywhere; its stylesheet is built in script and adopted
into its own shadow root, so your page can run `style-src 'self'` with no
`'unsafe-inline'`.

To change how widgets and the viewer look, set the `--wn-*` tokens on your root or
any ancestor. They are the supported styling surface. Your selectors cannot reach
inside the viewer's shadow root, but inheritance still crosses it. Font family and
text colour do not: the viewer sets both on its stack, from `--wn-font-sans` and
`--wn-fg`, so set those tokens rather than `font-family` or `color`. The other
inherited properties, such as `font-size`, `line-height`, `letter-spacing` and
`direction`, flow in from your page wherever a widget does not set its own. And the
one element the viewer appends, the `div` with `data-webnubs-viewer`, sits in your
tree, so your rules do apply to it: a rule such as `#viewer div { display: none }`
hides everything.

Code that used to find widget elements with `document.querySelector` will not find
them now. That is the point: the page and the widgets do not reach into each other.

## The learner's preferences

The viewer hands every widget the learner's language, reduced-motion and contrast
preferences before it first renders (A11Y-010, A11Y-011). By default it reads them from
the page: the `lang` attribute on `<html>`, and the `prefers-reduced-motion` and
`prefers-contrast` media features, re-reading when a media feature changes.

If your platform knows better, say so with `preferences`:

```js
createViewer({
  root,
  origins,
  content,
  preferences: { reducedMotion: true, contentLanguage: 'fr' },
});
```

Each member you pass (`contentLanguage`, a string; `reducedMotion`, a boolean;
`contrast`, one of `no-preference`, `more`, `less`, `custom`) replaces what the viewer
would have read. Each member you leave out is still read from the page, at boot and after
a media change. To change a member you passed, boot a new viewer.

## Theming

A widget declares the CSS custom properties it reads in its `custom-elements.json`
(`cssProperties`). The viewer learns them from the install record you pass as `manifest`: each
entry may carry `tokens: [{name, syntax, default}]`, taken at install from the manifest's
hashed bytes, never read from a file at view time.

Two parties set values:

- **The author**, in content: a widget entry's `tokens` object.
- **The host**, through `createViewer({tokens})`, keyed by each module's integrity digest like
  the manifest: `{values, authorTheming}`. Host values apply under the author's;
  `authorTheming: false` drops the author's for that module.

Only declared tokens are set, and only values of the declared syntax (`<color>`, `<length>`,
`<time>`, `<number>`, `<family-name>#`). Anything else is ignored with a warning through
`logger.warn`, and the widget still renders. Values are set with `style.setProperty` on the
widget's element before it connects, which a `style-src 'self'` policy allows. A container's
values reach the widgets in its slots, and a child's own win. While the learner asks for more
contrast, no colour token is applied, and the colours come back when they stop asking.

## The three tiers, for orientation

| Tier | Where | Guarantee | Failure mode |
|---|---|---|---|
| Install-time verification, server-side | Admin installs a widget | **Normative.** Fails closed, produces the audit artefact (`INTEGRITY-001`, `INTEGRITY-002`) | Install rejected, administrator told why |
| Render-time verification, in this viewer | Before every widget import | **The claim this package makes.** Fails closed | Import refused, widget not registered, named error |
| Import-map `integrity` | Browser, on load | **Defense-in-depth only** (`INTEGRITY-004`) | Silently ignored where unsupported — does not fail closed |

A hash that no step in a pipeline verifies must not be described as either of the
first two (`INTEGRITY-006`). A recorded hash is a claim about bytes, and a claim
nothing tests is a comment.

## Origins are configuration, never code

The viewer resolves widget module origins from an object it is handed at
construction. There is no default origin, no fallback host, and no origin literal
anywhere in `src/` — a claim asserted by `test/no-hardcoded-origin.test.js`, whose
scanner is separately proven to report a violation when given one.

That is `INTEGRITY-010`, and it is what keeps `INTEGRITY-009` true in practice:
the manifest pins content hashes, not origins, so a self-hosted mirror is
**verifiable** — its bytes are hashed and compared — rather than **trusted**
because of where they came from. Resolving against a mirror is the same call with
a different object; there is no mirror-specific code path anywhere in the viewer.
A hardcoded origin would be a mirror that cannot be used, and it would arrive as a
default everyone overrides anyway, which is to say one nobody notices until the
mirror is the only reachable origin.

## The built artifact

`pnpm --filter @webnubs/viewer build` emits `packages/viewer/dist/index.js` and its source
map: one self-contained ES module built from `src/index.js` with nothing external, so the
workspace specifier at `src/allocator.js` and the JSON message catalogue under `src/i18n/`
are inside the file rather than beside it. It is reachable from the published package as
`@webnubs/viewer/bundled`. The root export is unchanged and still resolves `./src/index.js`.

These are bytes a manifest can hash, so `pnpm gate:determinism` builds them twice and
compares every emitted file, and `test/servable-artifact.test.js` asserts over the output
that no bare specifier survived, that both load-time dynamic imports survived as imports of
a computed value, and that no build stamp, origin, or absolute source-map path reached the
file.

No import-map entry is published for this package. `spec/protocol/03-module-topology.md` §1
defines a host-provided runtime module as one a *widget* imports by bare specifier, and no
widget imports the viewer — so `MODULE-023`'s obligation does not reach it.

## The adapter, and what the page is told

`createViewer({adapter})` takes the platform's store and telemetry sink as one object. Every
member is optional except where a sentence below says otherwise; the viewer reads what is
present and never asks.

| Member | Shape | What the viewer does with it |
|---|---|---|
| `readState(scope)` | → `{ok: true, found: false}` \| `{ok: true, found: true, value}` \| `{ok: false, code}` | A widget's `readState`, against the scope the viewer derived (`{contentInstanceId, widgetId}`), never the one the widget passed. |
| `writeState(scope, value)` | → `{ok: true}` \| `{ok: false, code: 'budget' \| 'payload' \| 'transport'}` | A widget's `writeState`, after the allocator admits it. |
| `recordEvent(event)` | → nothing | Every telemetry event, fire and forget. Attribution arrives through the `sink` option, called just before with `(event, context)`. |
| `capacityBytes`, `capacityProvenance` | number, string | The whole-attempt budget (STATE-010) and where it came from (STATE-018). |
| `hostBookkeepingBytes(entries, {hostRecord})` | → whole bytes | The store's own framing for a record holding those widget entries, plus the host record when `hostRecord` is `true`. The record is never one of `entries`. |
| `readHostRecord()` | → as `readState` | The viewer's own record of what it observed. Read once at boot. |
| `writeHostRecord(value)` | → as `writeState` | Written whenever an observation changes, one write at a time. |

### The host record

Restoring a widget's state emits no event, so a viewer that knew only this page load's events
lost every container's running score, and every open gate, on a reload. With both
`readHostRecord` and `writeHostRecord` present, the viewer keeps one record per content
instance: each leaf's latest result and the aspects it reached. At boot it replays the record
before anything mounts, through the same arithmetic live events use, so aggregates, gates and
results come back. It is counted in the attempt budget like a widget's state; a refused write
is an operator diagnostic, and the learner is told nothing. An adapter with neither member
behaves exactly as before. Store the value as given and hand it back unchanged.

### `onResult`

`createViewer({onResult})` reports each **top-level** entry's result, a single widget or a
container at any depth:

```js
onResult({
  widgetId: 'steps-1',
  score: {state: 'scored', value: 0.75}, // or {state: 'absent'}, never a 0 standing in for it
  ungradable: false, // true only when the score is absent because a widget below sent result.unscored
  aspects: {attempted: true, responded: true, complete: false},
});
```

- It fires when an entry's result changes, and not before anything has been observed.
- **With the host record members, a result is reported only after the record holding it is
  stored.** A page that records what it is told therefore never holds a result the record
  lacks, and the result reported at boot, replayed from the record, is safe to store.
- Without them, it fires as soon as the result changes, and nothing fires at boot.
- `aspects.complete` for a container is CONTAINER-033's: at least one slot, every slot complete.
- A throw from it is logged and contained; it never reaches a widget or costs any event.

The page grades what it placed from this, rather than from `result.*` events: a container's
score is the host's arithmetic (CONTAINER-009) and no widget emits it.

## Related specification sections

- `spec/protocol/03-module-topology.md` §8 — the `INTEGRITY` requirements quoted
  throughout this document
- `spec/protocol/02-content-envelope.md` §6 — what a module reference carries:
  an absolute URL, immutable bytes, and a required algorithm-prefixed digest
