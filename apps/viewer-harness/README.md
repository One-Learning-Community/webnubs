# @webnubs/viewer-harness

A demonstration page. It boots the reference viewer against a real origins table, a real
install record and the real SCORM 1.2 adapter, and renders two instances of the reference
MCQ beside a deck of the reference Flashcard. It exists so that the three artifacts working
together is something a person can **watch happen** rather than something a test file
claims.

## What it is not

It is **not a product surface**, it is **not a player**, and it is **not a deployment
shape anybody should copy wholesale**. It has no content library, no persistence beyond
the session, no authentication, and no LMS. The two controls in its header — serving from
the mirror, and simulating a full platform store — exist to make two behaviours reachable
by hand, and no product would ship either.

It is also **not the evidence**. The five things this phase claims are asserted in
`packages/viewer/test/browser/end-to-end.test.js`, in a real engine, and in
`packages/conformance/tests/mcq-a11y.spec.js` across three. This page is where a person
checks the things a machine cannot: whether the notice reads as an alarm, whether an
option feels like a target under a finger, whether a screen reader actually speaks.

## Running it

```sh
pnpm --filter @webnubs/widget-mcq build         # the two widget modules this page installs
pnpm --filter @webnubs/widget-flashcard build
pnpm --filter @webnubs/viewer-harness dev
```

`pnpm build` at the repository root does all three in order: the harness declares both
widgets as dependencies and the task graph builds a package's dependencies first. A widget
whose build has not run is **refused by name**, with the command that fixes it — a page
serving one of two modules looks like a broken widget rather than a preparation step that
did not finish. Running `dev` or `build` also runs `scripts/prepare-artifacts.mjs`, which is where
everything under `public/` comes from — that directory is generated and is not in git.

The dev server prints its own address. **No address is written down anywhere in this
application**, including here: the origins table is derived from wherever the page is
actually being served from, which is what makes it a table rather than a constant.

## The install step, and why there is one

`scripts/prepare-artifacts.mjs` does what an administrator does:

1. **Copies the built widget modules** into `public/widgets/`, and the deck's one image
   into `public/media/`. The viewer fetches a module over the network, digests the bytes,
   and imports what it verified. A page that imported a widget as a module would have
   verified nothing.
2. **Digests those bytes and writes `public/install-record.json`.** That file is the
   manifest the page hands the viewer — one entry per installed module, keyed by the digest, because the manifest pins
   content hashes and not origins, so the digest is the only key that carries no origin
   inside it. Supplying one turns on the **install gate**: a module the record does not
   carry is a widget nobody installed, and it is refused before the network.
3. **Builds the shared runtime into `public/vendor/`**, one file per specifier, in one pass
   so that shared code exists once. `index.html` maps each specifier onto its file. The
   widget substrate is one member of that set and `@webnubs/markdown` is another; the
   maths entry point is deliberately not supplied, because a host that wants maths opts in.

Step 3 is the part worth understanding, and it is why the page carries **two** widget
modules rather than one: with a single module on the page, one shared copy of the substrate
and a copy per widget are the same page. Two independently built modules resolving the same
specifiers through the same map are not. Each widget module **externalises** `lit` and
`@webnubs/widget-base`, which is what makes MODULE-001's one-copy-per-page property true —
ten widgets carry one copy of the substrate rather than ten. That is only true if the
**host** supplies it, and an import map is how a host does. The map's entries are in
top-level `imports` rather than in `scopes` because the viewer imports a verified module
from a **blob URL**, whose opaque path no scope prefix can match; a spike established
that by measurement before anything was built on it.

## The adapter runs with no platform, on purpose

`createScorm12Adapter` is handed a window chain with no API in it. What that produces is
the adapter's **third absence state** — not an error and not a degraded mode, but an
adapter that keeps learner state in memory for the session and reports
`connected: false`. So the page exercises the real adapter's real code path, including its
own diagnostic, on a machine with no LMS anywhere near it.

A harness that walked the real window chain would be a different page on every machine.
Opened inside a frame in a real LMS it would find that platform's API and begin writing to
somebody's transcript, which is not a thing a demonstration may do.

## What to look at

1. **Two questions, one module.** One pinned URL, imported once, registered once, and two
   instances of it. The first is single-answer and the second is multiple-answer — those
   are two incompatible keyboard surfaces, and tabbing through the page is meant to make
   the difference felt rather than described.

   **And a deck from a second module, under the same import map.** Both elements extend the
   same `ReactiveElement`; a second copy of the substrate would break `instanceof` across
   them while every version range still agreed.

2. **Answer, score, retry.** Partial credit, a verdict against the configured threshold,
   the author's range feedback, and per-option markers that stay on screen — the options
   are never removed, because partial credit is meaningless if the learner cannot see
   which options produced it.

   **A reload does not bring the answers back on this page, and that is the absence of a
   platform rather than a defect in the round trip.** With no LMS to write to, the adapter
   keeps learner state in memory for the session; there is nowhere for it to survive a
   navigation. The round trip itself — write, leave, return, restore — is asserted against
   a real store in `packages/viewer/test/browser/end-to-end.test.js` and in
   `widgets/mcq/test/browser/state-roundtrip.test.js`.

3. **The deck, flipped by keyboard.** The flip control carries `aria-expanded`, and each
   flip and each card change is announced through **the viewer's own live region** — the
   one at the top of the viewer's node, written one message per task. The widget owns no
   live region at all (`A11Y-005`), which `widgets/flashcard/test/no-live-region.test.js`
   asserts from the other side. The second card carries an image and the description the
   published schema makes conditionally required with it.

   **The reduced-motion half of the flip is not reachable from this page.** The preference
   arrives from a host as a pushed property (`A11Y-011`) and the reference viewer pushes
   none, so the static flip is exercised in `widgets/flashcard/test/browser/flip.test.js`
   and nowhere a person can look. Recorded as D5-10 in phase 5's deferred items.

4. **Serve from the mirror instead.** The URLs the viewer resolves change and nothing else
   does. That is the mirror's whole claim — byte-identical artifacts verified against the
   same digest — and it is a different object passed to one call rather than a code path.
5. **Simulate a full platform store.** The adapter is rebuilt with a capacity too small to
   hold an answer. The write is refused rather than shortened, and the viewer raises its
   over-budget banner: one per page, no digits anywhere in it, nothing to dismiss, and
   withdrawn the moment a write fits again.

## Where its tests are

`test/config.test.js`, in the **fast** project. Every property worth asserting about this
application is a property of a returned object — which origin a module resolved through,
whether the two instances got two identifiers, whether the import map and the build step
still name the same six files. None of them needs a document, and the half that does is
asserted against the same viewer in `packages/viewer/test/browser/`, in a real engine.
`apps/studio-harness` splits the same way and for the same reason.
