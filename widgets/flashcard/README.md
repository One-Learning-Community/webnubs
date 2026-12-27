# `@webnubs/widget-flashcard`

A two-sided flashcard deck. The second member of the widget tier, and the widget the automated
conformance tier is graded against.

It exists to be copied, on the same terms `@webnubs/widget-mcq` states: everything below that
reads like a rule is a rule a third party has to be able to satisfy **without installing anything
from this repository** — no build config, no ESLint config, no TypeScript, no decorators. If
satisfying one of them required a file of ours, the boundary leaked and the rule is wrong.

## What it exercises that the MCQ does not

The MCQ is a flat object with one array of simple items. This deck is the second instance, and it
was chosen because it is the smallest honest widget that puts four things the studio claims to
support under load at once:

| Surface                        | What the deck does with it                                                                                                          |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| A repeatable group             | Cards are a repeat, and the studio's add / remove / reorder chrome finally has a real subject.                                      |
| **Both** Markdown tiers        | `front` is the inline tier and `back` is the block tier, in one form, two rows apart.                                               |
| An asset field inside a repeat | The card image is an asset nested in a repeat item: `image: {src, alt}`, its description a required member of the asset (FORM-064). |
| The disclosure pattern         | Flipping a card is a disclosure, not a tab set and not a modal.                                                                     |

**It is not the third-party proof.** That artefact is
`packages/conformance/fixtures/reference-lit-widget/`, which is built with no file of ours in its
project and is the only thing that can demonstrate the boundary holds. This package is written
inside the repository by the people who wrote the protocol, so it can only ever show that the
protocol is implementable by its own authors. Do not cite a green run here as evidence about a
third party.

## What the module exports

Three names, and a host reads all three before any of this widget's code runs.

| Export             | What it is                                                                                    |
| ------------------ | --------------------------------------------------------------------------------------------- |
| `WidgetClass`      | The element class (`MODULE-011`).                                                             |
| `suggestedTagName` | `webnubs-flashcard` — a **suggestion** (`MODULE-011`, `MODULE-012`).                          |
| `capabilities`     | The frozen declaration of the host services this widget calls (`CHANNEL-007`, `CHANNEL-008`). |

The four capabilities are the same four the MCQ declares, and each earns its place: `readState`
and `writeState` are the resume round trip, `recordEvent` is the neutral telemetry stream, and
`announce` is how a flip reaches a screen-reader user — because `A11Y-005` forbids this widget
creating a live region of its own, so the host's single region is the only channel there is.

`capabilities` is written once and used in both places — as the module export and as
`WidgetClass.capabilities` — because there are two declarations and they are not interchangeable.
The module export is the normative one: it is what an administrator reads when approving an
install, what a registry publishes, and what the conformance suite grades. It is readable
**without instantiating the element**, which is what makes the install-time review possible at
all.

**The module registers nothing.** There is no `customElements.define` in it and there must not be.
`MODULE-019` makes the resolved tag name host-determined — a host appends a discriminator derived
from the pinned module URL — so nothing may depend on the registered name: not content, not a
style selector, not a conformance assertion.

### If you are copying this file

Change the **prefix**, not just the noun. `webnubs-` is reserved to this project (`MODULE-013`).
`acme-flashcard` is right; `webnubs-cards` is not yours to publish.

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
goes blank at a learner's machine.

## Two catalogs, and they are not the same catalog

| File                   | Who reads it                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------------- |
| `authoring/en.json`    | An **author**, in the studio. The `FORM-028` field catalog: schema labels and descriptions. |
| `src/messages/en.json` | A **learner**. Every runtime display string.                                                |

A translator localising the editor touches the first and nothing else. Six catalogs now exist
across this project — these two, the MCQ's two, the viewer's chrome and the studio's chrome — and
conflating any two produces a surface half in one language.

**No display string is written as a literal in the element.** Every one resolves through the
catalog, and a missing key renders **the key itself, verbatim** — never blank, and never an English
fallback. A raw `flashcard.flip.label` is searchable and obviously wrong; a blank button reads as a
design decision; an English fallback is worst of the three because it looks finished.

## The shape of the rendered deck, and why it is that shape

```
.deck
  .position            Card 3 of 20 — outside the rotation container, so it does not turn
  .card                the preserve-3d container; the rotation is applied to this
    .face.face--front  face label, then the optional image, then the front text
    .face.face--back   face label, then the back text
  button.flip          aria-expanded, aria-controls -> .card
  .nav
    button.previous
    button.next
```

**The faces are not inside the flip control, and that is the load-bearing part.** The `back`
field is the block Markdown tier, and a `<button>`'s content model is phrasing content — so a
paragraph, list or fenced code block inside one is invalid. Worse and less visibly: **a button's
accessible name is computed from its contents**, so a card whose faces lived inside the control
would have an accessible name that is the entire answer text. That is exactly the unbounded
announcement the announcement design exists to prevent, arriving through the name computation
instead of through the live region. Wrapping the faces in `role="button"` does not fix it —
name-from-contents applies to the role, not to the tag.

**One control, not one per face.** A per-face control would be `inert` in the face that just
turned away, and focus on an element that becomes `inert` is destroyed — the learner presses
Space and lands on `<body>`. One persistent control is the only shape in which "focus survives
the flip" is implementable.

**The tab order is exactly three stops — Flip, Previous, Next — for a 5-card deck and for a
500-card deck.** No roving tabindex, no composite widget, no managed focus, and **no key
handling at all**: the widget intercepts no arrow, Home, End or Page key. Those belong to the
learner's assistive technology for reading navigation, and a card whose back face is three
paragraphs of prose is exactly the content a screen-reader user navigates with arrow keys.

**The state swap.** `aria-expanded` changes at _activation_ — the control's state is the state
of the learner's request, and making it wait 240ms for a CSS transition would tie an
accessibility fact to a visual effect. The `inert` + `aria-hidden` swap between faces happens at
the animation _midpoint_, which is when `backface-visibility` changes which face is painted. A
`transitionend`/`transitioncancel` handler reconciles the final state unconditionally: the timer
is an optimisation of _when_, the handler is the guarantee of _what_.

**Under reduced motion the animation goes and the flip stays.** The duration token becomes
`0ms`, the rotation is not applied _at all_ rather than applied over zero duration, and the
swap becomes synchronous with no timer. `aria-expanded` toggles as before, the face label
changes as before, the announcement fires as before.

**At the deck boundary Previous and Next take `aria-disabled` and stay focusable.** They are
never given the `disabled` attribute, because a control that acquires it _while it holds focus_
destroys that focus: a learner tabs to Next, activates until the last card, and lands on
`<body>` with no announcement and no idea where they are.

**A partial deck is never rendered.** Content that fails the widget-supplied schema produces the
error notice rather than the cards that happened to parse, because a learner studying three of
five cards is studying a deck nobody wrote. There is no loading state and its absence is
structural: the deck arrives whole in the content JSON when the element upgrades, so there is no
per-card fetch to show a skeleton for.

## A recording on a side

A card may carry a short recording for its front, its back or both (`frontAudio`, `backAudio`,
each an asset: `{src}`):
a word said aloud, a sound to name. Each is an asset reference that accepts audio, attributed in
the content it ships in as the image is. A side that has one shows a single button under its
words, **Play recording**, which reads **Stop recording** while it plays. Stopping goes back to
the start, so a clip is heard whole each time.

- Nothing plays by itself, and nothing is fetched until the learner presses the button.
- Flipping the card or moving to another stops the sound.
- The side's text is still required, so a recording never stands alone. There is no transcript
  field: write what is said into the card.
- A recording that cannot be played gets one line under the button, announced through the host.
  The button stays, focus stays on it, and pressing it tries again.
- Pressing play counts as the learner acting and begins the attempt. Nothing else is recorded
  for a recording, and nothing about it is saved.

The button and the player are the shared ones in `@webnubs/widget-base/media` (`clipButton`,
`createElementPlayer`), so the module is an external this widget needs its host to supply. A
host's page must allow media from where the recordings are served (`media-src`).

## Naming the two sides

A deck may name its sides: `frontLabel` and `backLabel`, optional plain text up to 40 characters
(a vocabulary deck says "Term" and "Definition", a quiz "Question" and "Answer"). Absent, the
learner's catalog says "Front" and "Back". The names show on the card's header and on the flip
strip ("Show Definition"). They are not used in announcements, which stay whole translated
sentences ("Back, card 2 of 4"): a translated word dropped into a translated sentence breaks its
grammar in many languages. They are content, so they never reach telemetry. They were added in
config revision 1, without a migration, because nothing had been published yet.

## The announcement, and the live region this widget does not have

`A11Y-005` forbids a widget creating a live region, including through a role with implicit live
semantics. The viewer owns exactly one page-wide region; the granted `announce` service is how a
widget reaches it. **A live region on the card or on a face is the single most natural way to
implement "announce the flip", and it is a conformance violation that works perfectly in a
manual test** — which is why the absence is scanned in source by `test/no-live-region.test.js`
and asserted against the rendered DOM by the browser tests.

The widget announces **exactly two whole sentences and never a third**: `Front, card {n} of
{total}` and `Back, card {n} of {total}`. Each is a complete catalog entry with its own plural
forms, never a template with a translated face name interpolated into it — that is a word-order
and agreement bug in most of the languages this exists to serve, and a silent one.

- **The announcement never contains the revealed text.** It stays bounded no matter how much
  Markdown an author wrote, which matters because a host may drop queued announcements and the
  long one is the one that gets dropped.
- **Nothing is announced on first render or on state restore.** A returning learner resuming at
  card 7 sees the position and hears nothing; a six-widget page would otherwise open with six
  position announcements.
- **The widget does not debounce.** Four fast flips produce four announcements; the host's
  bounded queue with per-widget fairness is what handles the burst. A widget-side debounce would
  be a widget compensating for a host service it is forbidden to assume anything about.
- **It must not depend on delivery.** Every fact the announcement carries is also on screen —
  the face label and the position indicator — which makes a dropped announcement a degradation
  rather than a loss.

## The finding this widget produced: progress without completion

The deck emits `progress.changed` and never `result.scored`, which is the specification's own
recommendation for a widget reporting advancement through content that has no score. A terminal
scored result would write a meaningless number into a gradebook — a perfect score for turning
cards over.

**The consequence is that a deck can reach `progress: 1.0` and never signal completion**, because
the completion flag travels only on a scored result (`TELEMETRY-013`). A record-keeping adapter's
status stays `incomplete` permanently.

**That is a finding about the neutral vocabulary, not a limitation of this widget**, and it is
recorded and triggered elsewhere rather than fixed here. It is also the reason there is **no
completion state, no end-of-deck screen and no congratulation**: reaching the last card produces
an `aria-disabled` Next control and nothing else. A widget that drew a completion screen anyway
would be asserting in pixels a fact its telemetry cannot carry — the learner would see
_finished_ while the record said otherwise. The interface stays as honest as the vocabulary.
When the deferred question is settled, the completion surface arrives with it and not before.

## One thing a widget cannot check, and does not pretend to

`FORM-025` requires an asset reference to be named by a `metadata.assets` entry's `source` in the
envelope the deck ships in, and it targets **the host**. The join is decided against the
envelope, at load time, by the party that holds it — and **the protocol gives a rendering widget
no route to those attribution records at all**. So the deck-level verdict does not fail on that
one constraint: treating it as fatal would put every image deck into the error notice on every
page that is not the studio, for a fact the widget was never given the data to decide.

The half a widget _can_ decide is decided at the point of use: an address that is not absolute
and in a permitted scheme is refused, and the card's description is shown in the image's place.
The half it cannot decide is left to the party that can. Recorded as a contract gap in the
phase's deferred items.

## What is not here

Per-card flip state (state is a version stamp and an index, so navigating always presents the
front), a start-over control (there is nothing worth discarding), a shuffle, a slide between
cards, a fade on navigation, an auto-advance, and any keyboard shortcut. Each absence is a
decision; none is an oversight.

## Commands

```sh
pnpm --filter @webnubs/widget-flashcard build   # one ES chunk into dist/, plus its map and the CEM
pnpm --filter @webnubs/widget-flashcard size    # the per-page byte budget
pnpm vitest run --project=node widgets/flashcard/test/
pnpm vitest run --project=flashcard             # the browser project
```
