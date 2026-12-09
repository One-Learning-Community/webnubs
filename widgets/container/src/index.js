// The reference Container: chrome around `<slot>`, and a number it did not compute.
//
// ── WHAT THIS FILE PREVENTS BY NOT CONTAINING ANYTHING ──
//
// Four of the container requirements are satisfied here by ABSENCE rather than by a check,
// which is the same argument `packages/viewer/src/context.js` makes for its own design: a
// guarantee you have to verify is a guarantee one refactor can lose, and a validator cannot
// tell code that is reaching from code that is mistaken.
//
//   CONTAINER-005  A container must not construct, define, import or instantiate a child.
//                  There is no `createElement`, no `customElements.define` and no dynamic
//                  import in this package. The HOST mounts every child through the same
//                  install-gated, integrity-verified path a top-level widget takes.
//   CONTAINER-004  The host assigns the slot, on the child's own mount box, in the light
//                  DOM. Nothing here assigns one and nothing here could.
//   CONTAINER-017  A container must not reach into a child. There is no `assignedNodes`, no
//                  `slotchange` listener, no shadow-root traversal, NO PROPERTY READ on
//                  anything derived from a slot, and no method call on one but `focus`.
//
//                  THERE IS ONE `assignedElements`, IN {@link WidgetClass.assignedToCurrentStep},
//                  AND IT ARRIVED LATER, WHERE AN EARLIER REVISION OF THIS HEADER
//                  SAID THERE WAS NONE. The change is deliberate and the narrower claim is
//                  the one worth having. `CONTAINER-026` requires a container that moves
//                  focus into a child to call `FOCUS-001`'s method ON IT, so a container
//                  that may not name the element in its slot cannot satisfy the requirement
//                  at all — the absence was affordable only while this package had no focus
//                  delegation. What remains forbidden is what the requirement is actually
//                  about: `assignedElements()` is a method on the container's OWN `<slot>`
//                  node and answers with what the HOST assigned, and nothing in this file
//                  reads a property of what comes back, calls any other method on it, or
//                  enters its root. Lit documents `assignedElements` as the ergonomic way to
//                  reach assigned children and gives no caution against it, so the one
//                  permitted use is fenced at its call site rather than left to be noticed —
//                  and `test/browser/element.test.js` records every property read and every
//                  method call over a full traversal instead of trusting this paragraph.
//   CONTAINER-010  A container must not compute, derive or report an aggregate of its
//                  children. THERE IS NO ARITHMETIC OVER CHILDREN ANYWHERE IN THIS PACKAGE —
//                  no `/`, no `reduce`, no accumulation, nothing that reaches for a child at
//                  all — which is UI-SPEC AG-1's own operational statement of the rule. The
//                  host sends ONE already-aggregated number on the unit interval.
//
// ── THE ONE ARITHMETIC EXPRESSION IN THIS PACKAGE, NAMED RATHER THAN CONCEALED ──
//
// `Math.round(value * 100)` in {@link wholePercent}, and `index + 1` in `./steps.js`. Neither
// is what CONTAINER-010 forbids and both are stated here because the alternative — a header
// claiming "no arithmetic anywhere" over a file containing two multiplications — is a claim a
// reader checks once, finds false, and then stops trusting the other four.
//
// The rounding is here BY A DECISION TAKEN AT A BLOCKING CHECKPOINT rather than by drift. It
// shipped first in `packages/viewer/src/aggregate.js`, on the reading that CONTAINER-010 puts
// every arithmetic step of a container's score model on the host; it was moved here
// because AG-4's away-from-the-boundary rule needs to know whether the value was
// STRICTLY ABOVE ZERO, which is information the rounding itself destroys. Whoever rounds must
// therefore be whoever renders, or the rule cannot be stated at the point it applies. See
// {@link wholePercent} for the full argument and for why a host sending both a rounded and an
// unrounded number would be two representations of one fact travelling together.
//
// AND ONE MORE THAT IS NOT ON ANY OF CONTAINER-017's THREE LISTS AND IS THE ONE AN
// IMPLEMENTER WILL ACTUALLY REACH FOR: `child.hidden = true`. UI-SPEC CS-2 names it
// precisely. CONTAINER-017 enumerates reading a property, calling a method and traversing a
// shadow root; setting `hidden` is on none of the three and is exactly the coupling the
// requirement exists to prevent. A step is hidden by styling the container's OWN wrapper
// around the slot, never by touching the child. `./styles.js` holds the mechanism and the
// written rejection of every alternative to it.
//
// ── THE FOUR CONTROLS THAT ARE NOT BUILT, AND WHAT EACH WOULD HAVE COST ──
//
// Stated as a numbered list of absences, per the house rule that an absence is written down
// so it is not read as an oversight. Each of the four is the obvious next thing to add.
//
//   1. NO SUBMIT, FINISH OR COMPLETE CONTROL (UI-SPEC SQ-6). Each child owns its own attempt
//      and its own submit. A container-level submit would assert a container-owned attempt
//      boundary that NO `CONTAINER` requirement defines — and the specific cost is worse than
//      an undefined boundary. `09-container.md` §12's third open hole is the EMPTY
//      DENOMINATOR: what a container's aggregate is when no child has scored, which §12 calls
//      "the same arithmetic reached at the end of an attempt". A control that ends an attempt
//      decides when that is. So a submit button here would answer, by construction and in
//      passing, a question the specification owes a minor at a blocking checkpoint — which is
//      exactly what §12 asks of its first implementer. A button is not the place to settle it.
//
//   2. NO `Start over` (UI-SPEC CW-7). It is the control an implementer will reach for by
//      name, and it has only two possible implementations, both refused. It could clear the
//      children's answers — which `CONTAINER-022` forbids the container touching and
//      `CONTAINER-023` keys away from it entirely — or it could move to step 1 and do nothing
//      else, which is a control that promises a reset and delivers a navigation. Moving
//      between steps destroys nothing: every child is instantiated at mount (D-15) and owns
//      its own state throughout, so there is nothing for a reset to be a reset OF.
//
//   3. NO JUMP-TO-STEP, CLICKABLE STEP MARKER, DOT STRIP OR STEP LIST (UI-SPEC KB-2). The
//      cost here is a measurement, and breaking this rule un-measures it. D-14 rejected tabs
//      because the ARIA tabs keyboard semantics would owe a FOURTH normative
//      `07-accessibility.md` pattern and a fourth blocking one-way checkpoint. The UI-SPEC
//      then measured that this stepper — two plain buttons, a paragraph at the Heading role,
//      two text lines and a slot — owes no fourth pattern, because two implementations of
//      "two buttons and a heading" cannot diverge without one of them violating the platform.
//      A CLICKABLE SET OF STEP MARKERS ARRIVES AT THE SAME PLACE BY A QUIETER ROUTE: it is a
//      selection among steps, at which point "one tab stop with arrow keys" versus "N
//      independent stops" is precisely the `A11Y-013`/`A11Y-014` divergence — and a stepper is
//      neither a single-answer selection nor a multiple-answer one, so neither existing
//      pattern answers it and a fourth is owed after all. The step position line is text.
//
//   4. NO ICON, ANYWHERE IN THIS PACKAGE (UI-SPEC CW-5). `04-UI-SPEC.md` permits a 16x16
//      inline SVG beside visible text and this package uses the permission for nothing.
//      Directional chevrons on the two controls would add a decorative element whose only job
//      is to repeat what the words already say, in a widget whose entire visual budget is a
//      band of chrome — and an icon that ever appeared WITHOUT the words would be `C-3`'s
//      failure with a graphic in front of it.
//
//   5. AND NEITHER CONTROL IS EVER DISABLED, WHICH IS AN OPEN DEPARTURE FROM THE PHASE'S OWN
//      `<specifics>` NOTE AND WAS RATIFIED BY NAME. The note described a gated step presenting
//      as a greyed-out Next. What is built instead is refuse-and-announce: both controls are
//      rendered at every step, neither is ever disabled, and at the extremities the move is
//      refused and the refusal is spoken (SQ-3, SQ-4, AN-3). A control that cannot take focus
//      announces nothing about why it is unavailable, which is the standard way a learner
//      using a screen reader gets stuck. THE HOUSE HAS ARGUED THIS TWICE BEFORE AND REACHED
//      THE SAME ANSWER BOTH TIMES — `04-UI-SPEC.md` E4, and `widgets/ordering/src/styles.js`
//      entry 2, whose boundary behaviour is to refuse and announce because "a refusal a
//      learner can hear is strictly better than a control they cannot press and are not told
//      about" — and a third implementation of one situation reaching a third answer is how a
//      design system stops being one.
//
//      RATIFIED BY DAN KRIEGER ON 2026-09-01, in writing, on the `gsd-ui-checker`'s flag that
//      the departure revises an interaction shape the user described directly. Recorded here
//      with its date so that a later reader who compares this file against the `<specifics>`
//      note finds a DECISION rather than a discrepancy. The note is superseded on the
//      MECHANISM only: its stated intent — that a learner can tell a locked step from a
//      finished one — is carried in full by GT-3's `Locked` marker and AN-2's announcement.
//
//   6. AND `total === 1` RENDERS NEITHER CONTROL (SQ-5), WHICH IS NOT AN INCONSISTENCY WITH 5.
//      The distinction is worth writing down because it looks like one. Refuse-and-announce is
//      about THE ENDS OF A SEQUENCE, and a one-step container has no ends because it has no
//      sequence. Two controls that can never do anything, in either direction, for the whole
//      of a learner's session are not refusals with reasons — they are chrome that
//      misdescribes what the widget does. The step heading still renders `Step 1 of 1`, so
//      nothing about the position is concealed.
//
// ── THE ANNOUNCEMENT SURFACE, WHOLE: FIVE SENTENCES AND FOUR SILENCES ──
//
// Written here as a CLOSED SET rather than left to be assembled from the three call sites,
// because the property that matters is not what this widget says — it is what it does NOT say,
// and an absence spread across three functions is an absence the next person adds to without
// noticing. `test/browser/announcement.test.js` asserts both halves.
//
// WHAT IT SAYS. Exactly one sentence per thing that happened, and the thing that happened is
// always a step change or a refused one:
//
//   `container.announce.step[.unlabelled][.locked]`  a step change, in four combinations of
//                  "the author gave this slot a name" and "the host says it is unavailable".
//                  ONE STRING FROM ONE KEY IN ALL FOUR — see {@link WidgetClass.describeStep}
//                  for why a lock may not be a second announcement, and the runtime catalog's
//                  `//announce` block for why the fourth family is author-added.
//   `container.announce.atStart` / `.atEnd`          a refused move at either extremity,
//                  carrying the SAME two facts a successful move carries. A control that
//                  refuses without saying so is a puzzle rather than a signal (AN-3), which is
//                  `A11Y-015`'s rationale applied outside its scope and is why absence 5 above
//                  never disables a control.
//
// THE POSITION AND THE TOTAL ARE IN EVERY ONE OF THEM (AN-1) and that redundancy with the
// visible band is the point: focus lands INSIDE THE CHILD before the announcement is written
// (`A11Y-008`), so a learner using a screen reader hears the child's accessible name and is
// told nothing about where they are in the sequence. Someone inside the child has no other
// route to the position and the total at all.
//
// WHAT IT NEVER SAYS, AND EACH SILENCE IS A DECISION:
//
//   NOTHING AT MOUNT (AN-5). A page of containers announcing themselves as they boot is
//     `04-UI-SPEC.md` M-4's page of widgets narrating its own construction, and it arrives at a
//     learner as a burst of speech about nothing they did.
//   NOTHING ABOUT THE AGGREGATE (AN-4). The score is a status the learner READS. See
//     {@link WidgetClass.renderScore}.
//   NOTHING ABOUT AN AVAILABILITY CHANGE. `CONTAINER-021` obliges the HOST to tell the CHILD it
//     is gated so the child can announce its own state; a container announcing it too is the
//     same fact spoken twice by two widgets, and the learner has no way to tell which is which.
//   NOTHING ABOUT A CHILD'S RESULT. The child owns its attempt and announces its own verdict.
//
// The shared reason is one queue. `A11Y-004` puts exactly ONE live region on the page,
// `A11Y-006` orders it and `A11Y-007` spaces it, so every announcement is written at the cost
// of a turn nothing else gets. Two announcements for one fact is not redundancy — the second
// one DISPLACES something else, and what it displaces is whatever a learner needed next.
//
// FOCUS COMPLETES BEFORE THE ANNOUNCEMENT IS WRITTEN, AND TWO SEPARATE MECHANISMS CARRY IT.
// There is no `setTimeout` in this package and no second queue. Inside
// {@link WidgetClass.move} the order is the STATEMENT ORDER — `performUpdate()`, then
// `focus()`, then `announce()`, all in one task, with nothing to race. On the host's side
// `packages/viewer/src/announce.js` defers every write to a later task and gives that turn
// back while `focus-queue.js` reports a move outstanding. Either alone would satisfy
// `A11Y-008` here; both exist because the widget cannot see the host's queue and the host
// cannot see the widget's statement order.
//
// ── THE KEYBOARD SURFACE IS EMPTY, AND A MEASUREMENT RESTS ON IT (UI-SPEC KB-3) ──
//
// This container acts on NO keyboard event and prevents NO default action. There is no key
// listener of any kind in this package and no call that cancels a default. Enter and Space on
// the two controls are the PLATFORM's behaviour on a `<button>`, not this widget's.
//
// THE THREE HANDLER NAMES AND THE CANCELLING CALL ARE DELIBERATELY NOT SPELLED ANYWHERE IN
// THIS FILE, COMMENTS INCLUDED. A source scan for them can then run over this file's RAW text
// with no exemption for the paragraph that explains the rule, and a scan that needs an
// exemption is a scan with a hole in it. `renderScore` makes the identical choice for the
// live-region literals and states the identical reason; the source scans are in this widget's tests and
// `test/browser/keyboard.test.js` asserts the behaviour against a real engine.
//
// ── THREE REASONS COMPOUND, AND THE THIRD IS NEW TO THIS PACKAGE ──
//
//   1. THE KEYS BELONG TO SOMEBODY ELSE. `A11Y-018`'s rationale gives the general form: the
//      arrows, Home and End "belong to the browser and to the learner's assistive technology,
//      which use them for reading and for navigating the surrounding content". Taking them over
//      breaks reading navigation to provide movement the learner already has through Tab.
//
//   2. EMPTY SETS SATISFY `A11Y-029` TRIVIALLY. It states that the set of keyboard events a
//      widget acts on must be exactly the set whose default action it prevents. Both sets are
//      empty here, so the equality holds with nothing to grade wrongly — and the equality is
//      what makes the rule gradable without naming a key, so a sweep of a wide candidate set
//      finds this container claiming none of them.
//
//      READ IN FULL FOR THIS PACKAGE, AND ONE THING THAT READING ADDS: `A11Y-029` is SCOPED to
//      §5.2's learner-arranged list — "within a learner-arranged list" is in its normative text
//      — and its rationale closes by saying it "is not an amendment to what the two selection
//      patterns owe". So it does not bind a container directly. It is cited here as the shape
//      of the argument, not as a requirement this widget is graded against, and the distinction
//      matters: a later reader who finds a key handler here must not answer the objection by
//      pointing at `A11Y-029`'s scope.
//
//   3. THE SLOT HOLDS A THIRD-PARTY WIDGET WITH ITS OWN KEYBOARD SURFACE, AND NO EARLIER WIDGET
//      IN THIS LINE HAS EVER CONTAINED ANOTHER WIDGET'S KEYS. A container that bound the Right
//      arrow to `next step` would take that key from EVERY child it will ever hold — including
//      an MCQ, whose single-answer pattern `A11Y-013` REQUIRES to move between options with the
//      arrow keys ("exactly one stop in the tab order, with the arrow keys moving between
//      options"). The child would be non-conformant through no act of its own, and the author
//      who composed the two would have no way to see it coming. A container's shortcut is a
//      silent redefinition of that key for every widget it will ever contain.
//
// ── THE FOURTH-PATTERN MEASUREMENT, AND THE THREE RULES IT DEPENDS ON ──
//
// D-14 rejected tabs because ARIA tab semantics would owe a FOURTH normative
// `07-accessibility.md` keyboard pattern and a fourth blocking one-way checkpoint. The UI-SPEC
// then MEASURED that this stepper owes no fourth pattern: `07-accessibility.md` §5 specifies
// patterns as BEHAVIOUR, at the points where two conformant implementations would diverge, and
// two plain buttons, a paragraph at the Heading role, two text lines and a slot cannot diverge
// without one of them violating the platform. There is no composite control, no roving
// tabindex, no arrow semantics and no mode, so there is nothing for a fourth pattern to fix.
//
// THE MEASUREMENT HOLDS ONLY WHILE ALL THREE OF KB-1, KB-2 AND KB-3 HOLD:
//
//   KB-1  The two controls are each an independent stop in the tab order, and nothing else in
//         this container's own root is focusable — the step heading carries `tabindex="-1"` and
//         is reachable only programmatically (FD-3).
//   KB-2  The step position line is not interactive. No jump-to-step, no clickable step marker,
//         no dot strip, no step list. See absence 3 above for why this one is the load-bearing
//         rule and why a clickable step dot reaches D-14's fork by a quieter route than tabs.
//   KB-3  This block.
//
// BREAKING ANY OF THE THREE REOPENS THE QUESTION AND OWES A SPECIFICATION MINOR. It is not a
// general finding about steppers; it is a measurement of THIS design, and it stops being true
// the moment the design changes.
//
// WHAT WAS NOT INDEPENDENTLY VERIFIED, STATED PLAINLY. The phase research (Open
// Question 5, assumption A7) recorded that the full text of `A11Y-013`–`A11Y-018` and of §5.2's
// `A11Y-023`–`A11Y-029` was NOT read line by line against this control set, and treats the
// UI-SPEC's measurement as authoritative because it is an approved design contract. That is
// still the standing of the conclusion. What this file adds is narrower and is marked as such:
// `A11Y-013`, `A11Y-014`, `A11Y-018` and `A11Y-029` were read in full while this block was
// written, which is where reason 2's scoping note comes from. §5.2's `A11Y-023`–`A11Y-028` were
// not, and the fourth-pattern conclusion is still inherited rather than re-derived.
//
// ── THE TWO PUSHES THIS IMPLEMENTATION INVENTED, RECORDED PER 05.3's D-10 ──
//
// `slots` and `aggregate` — and, added later, `slotAvailability` — arrive as property
// writes from the host. THEY ARE REQUIRED BY NO `CONTAINER` REQUIREMENT. `CONTAINER-021`
// obliges the host to deliver a CHILD its own availability, and that is the only push in this
// family the specification demands; the per-slot map and the aggregate are host obligations
// this implementation invented.
//
// They are LEGITIMATE — `CONTAINER-010` forbids computing, not receiving, and D-16 chose the
// aggregate push deliberately to put that boundary under real pressure. They are recorded
// anyway because `CONTAINER-016`'s rationale is exactly about this: an unnamed mechanism gets
// built once per implementation, each time slightly differently, and then two of them have to
// be kept in agreement by people who did not write either. A later spec checkpoint may
// name the shape in the `09-container.md` minor while that minor is open, and the completion record
// is the one that records the outcome either way — including the outcome where the minor lands
// and says nothing about this, which is a result and not a gap.
//
// ── NO DECORATORS, NO TYPESCRIPT, NO CLASS FIELD THAT NEEDS A TRANSFORM ──
//
// `static properties` in plain JS, exactly as `@webnubs/widget-base`'s own base class does
// it and for the same reason: a decorator here would make this repository's
// `experimentalDecorators` and `useDefineForClassFields` settings a de facto prerequisite
// for copying this file, which would make our toolchain a dependency of conformance. A
// vanilla implementer is the whole thesis, and this file is the sixth worked example they
// read — and the first that shows what a container is allowed to be.
//
// ── WHAT IS DELIBERATELY NOT HERE YET, AND THE PLAN THAT BRINGS IT ──
//
// Every absence below is a functionality gap and none of them is an architectural one. THERE ARE
// NONE LEFT IN THIS LIST, which is a fact worth stating rather than a heading worth deleting: a
// reader who finds an empty list knows the list was kept, and one who finds no list at all does
// not know whether it was ever there.
//
// THE LAST OF THEM LANDED. Its three-engine assertions — that a non-current
// step is absent from the accessibility tree AND unreachable by Tab — are in
// `packages/conformance/tests/container-a11y.spec.js`, which is the artifact that runs Chromium,
// Firefox and WebKit. The mechanism is in `./styles.js`, `test/browser/hidden-step.test.js` asserts the CONSEQUENCE on
// Chromium, and SL-2's backstop is now discharged: the claim
// about what three browsers do with `display: none` on a slot's wrapper is one no Vitest browser
// project in this repository could ever have made, because all seven are Chromium-only by
// configuration.
//
// That same plan also made this widget GRADABLE BY THE PUBLISHED CLI. `WEBNUBS_CONFORMANCE_CONTAINER`
// names a JSON file of the properties a host sets on a container, the suite fills the slots the
// container then declares with its own leaf children, and it grades the eight normative
// widget-target `CONTAINER` records. Which means the four absences at the top of this header are
// no longer only argued here — `CONTAINER-005`, `-010`, `-017` and `-024` are graded from outside,
// against a container the grader knows nothing about.
//
// THE BROWSER TESTS HAVE LANDED AND ARE NO LONGER AN ABSENCE. Its three browser files —
// `test/browser/announcement.test.js`, `test/browser/keyboard.test.js` and
// `test/browser/notices.test.js` — assert the two blocks above and the notice states, and the
// live-region walk runs in all four of them. WHAT IT DID NOT BUILD, so that nobody reads it as
// covered: the comment-stripped SOURCE scans for the same two absences are in the
// `test/no-*.test.js` files, and they cover the failures a browser walk cannot see — a region composed from a variable, one
// attached in an `updated` hook, and any code path no test happens to drive.
//
// FOCUS DELEGATION HAS LANDED and is no longer an absence. `focus()`,
// `offerFocusToCurrentStep()` and `assignedToCurrentStep()` carry FD-1 through FD-5, and the
// FD-6 FINDING AGAINST THE SPECIFICATION — that `CONTAINER-027` narrows `FOCUS-003` to "the
// next candidate CHILD" and a stepper under D-15 has exactly one, so the narrowed sequence
// exhausts at the first decline — is recorded per 05.3's D-10 in
// `offerFocusToCurrentStep`'s own comment, beside the code that hits it. It is deliberately
// NOT folded into the earlier spec checkpoint; it is carried forward either way.
//
// UI-SPEC LY-6 is why `@webnubs/markdown` and `@webnubs/markdown-lit` are absent from this
// package's manifest and will stay absent: the container renders NO authored prose of its
// own — no title, no introduction, no per-step description — so the Markdown tier is not on
// its dependency path at all. The slot's `label` is plain text by ENVELOPE-032 and is
// rendered as a name.

import { html, nothing } from 'lit';
import { WebNubsElement } from '@webnubs/widget-base/lit';

import en from './i18n/en.json' with { type: 'json' };
import {
  FIRST_STEP,
  clampStep,
  hasSequence,
  isLocked,
  nextStep,
  positionOf,
  previousStep,
  readOwn,
  readSlotList,
} from './steps.js';
import { styles } from './styles.js';

/**
 * The tag name this module suggests to a host (MODULE-011, MODULE-012).
 *
 * THE `webnubs-` PREFIX IS RESERVED TO THIS PROJECT (MODULE-013) and this widget is
 * published by it. A third party copying this file must change the PREFIX and not merely
 * the noun — `acme-container`, not `webnubs-stepper`.
 *
 * MODULE-019 is why nothing may depend on the name a host ends up registering: the resolved
 * tag name is host-determined, and content, style selectors and conformance assertions must
 * never reference it. What is exported here is a SUGGESTION.
 */
export const suggestedTagName = 'webnubs-container';

/**
 * The host services this widget calls (CHANNEL-007, CHANNEL-008).
 *
 * ONE MEMBER, AND IT IS THE ONE THE CODE BELOW ACTUALLY CALLS. CHANNEL-009 and CHANNEL-010
 * make the declaration the whole of a widget's authority, so declaring a service ahead of the
 * code that calls it would hand this widget an authority nothing exercises — which is the
 * permissive reading of an empty declaration, inverted. An earlier revision of this file
 * declared nothing and said `announce` would arrive with the announcements; the announcements
 * arrived here, so the declaration did.
 *
 * NO `readState` AND NO `writeState`. A container stores nothing. `CONTAINER-022` forbids it
 * touching a child's answers and `CONTAINER-023` keys state away from it entirely, so the
 * current step is deliberately NOT persisted: a restored step would be a place in the content
 * the container decided to put a learner back into, and SQ-2 says the initial step is step 1
 * always.
 *
 * NEVER `recordEvent`, AND NEVER FOR AN AGGREGATE. D-05 keeps the aggregate a host surface and
 * TELEMETRY-029 forbids a host synthesising a `result.scored` for an attempt in which the
 * widget emitted none — a container emits none by construction, and a container that emitted
 * one would be reporting a score CONTAINER-010 forbids it to have computed. A step change is
 * also not an event: it is navigation within one page of content, not an interaction with a
 * question, and recording it would put a learner's reading path into the telemetry stream.
 */
export const capabilities = Object.freeze(['announce']);

/**
 * The runtime catalogs this bundle ships, by locale (FORM-028).
 *
 * Null-prototype, because the key used to index it is derived from a host-supplied language
 * tag: indexing a plain object would resolve `constructor` and `toString` to inherited
 * members, and a host is free to set the content language to anything.
 */
const CATALOGS = Object.freeze(Object.assign(Object.create(null), { en }));

/** The locale used when the host has pushed none. */
const DEFAULT_LOCALE = 'en';

/**
 * The id the step region's `aria-labelledby` points at.
 *
 * INSIDE THE CONTAINER'S OWN ROOT AND THEREFORE ORDINARY ARIA. `A11Y-001` bans an IDREF
 * CROSSING a shadow root; an association within one resolves normally and is permitted by
 * `04-UI-SPEC.md` A-1. It points at a paragraph rather than at an `<h1>`..`<h6>`, because a
 * widget cannot know its level in the host document's heading outline and a container is
 * nested one level deeper than any widget in this line has been — and a wrong `aria-level`
 * silently reports a structure the page does not have, which is worse for a learner
 * navigating by heading than no level at all.
 */
const STEP_HEADING_ID = 'step-heading';

/**
 * The id the CURRENT step's `<slot>` carries, and the whole of how the focus chain finds it.
 *
 * ── WHY AN IDENTIFIER IN THE CONTAINER'S OWN ROOT RATHER THAN A QUERY OR A DIRECTIVE ──
 *
 * `CONTAINER-026` obliges a container that moves focus into a child to call `FOCUS-001`'s
 * method on it, so the container must be able to name the element standing in the current
 * slot. Three mechanisms could name it and two of them cost something this package will not
 * pay.
 *
 *   A `slotchange` listener or a `querySelector` — the first is forbidden by this file's
 *   header outright and the second is a search of a tree this element rendered itself, which
 *   is a search for something whose position this element already decided.
 *
 *   Lit's `ref()` directive — correct in Lit's own terms and rejected on a DEPLOYMENT fact
 *   rather than on taste. It arrives from `lit/directives/ref.js`, which would be the FIRST
 *   sub-path specifier any widget in this line imports, and `apps/viewer-harness/index.html`'s
 *   import map declares `lit` with no trailing-slash key — so the module would resolve in the
 *   conformance server's map (which does declare `lit/`) and fail to resolve on the harness
 *   page, which is the deployment shape a reader copies. A bare specifier a widget imports is
 *   a specifier every host's map must carry, and adding one is a protocol-surface change
 *   rather than an implementation detail.
 *
 * So the current step's slot carries an id inside this widget's OWN root, exactly as
 * {@link STEP_HEADING_ID} already does for the `aria-labelledby` association, and the chain
 * asks the render root for it by that name. THE ID IS RENDERED ONLY ON THE CURRENT STEP, so
 * FD-4 holds by construction: there is no expression in this file that could name a hidden
 * step's slot, rather than a hidden step being skipped by a check somebody could delete.
 */
const CURRENT_STEP_SLOT_ID = 'current-step-slot';

/**
 * Resolve one display string (Phase 3's I-2 and I-3).
 *
 * TWO TIERS, AND THE SECOND ONE RENDERS THE KEY ITSELF, VERBATIM (UI-SPEC CW-3). Never blank
 * and never a hardcoded English fallback. A raw `container.next.label` where a control's words
 * should be is searchable, obviously wrong, and names exactly what is missing; a blank one is
 * a button with no accessible name, which on this widget is the whole interaction — a learner
 * operates a container through two controls and nothing else. A fallback to English is worst
 * of the three because it looks finished.
 *
 * PLURALS COME FROM `Intl.PluralRules`, NEVER FROM A COMPARISON WITH ONE. `n === 1 ? a : b` is
 * right in English and wrong in most of the languages this exists to serve — Welsh has six
 * categories, Arabic six, Polish four — and it is wrong SILENTLY.
 *
 * EVERY CALL SITE IN THIS FILE THAT INTERPOLATES A TOTAL PASSES A COUNT, including the ones
 * whose English catalog entry is a bare key. That is CW-6 honoured at the resolution site
 * rather than in the catalog: English needs no plural row for `Step {n} of {total}` and
 * supplies none, and a locale whose grammar disagrees adds `.one` and `.other` and needs no
 * code change. A key that could only ever be resolved without a count would have made that a
 * code change in twelve languages' time.
 *
 * @param {unknown} language The host-pushed content language (A11Y-010).
 * @param {string} key
 * @param {{count?: number, values?: Record<string, string | number>}} [options]
 * @returns {string} Never empty, and this function does not throw.
 */
export function resolveText(language, key, options) {
  const name = typeof key === 'string' ? key : String(key);
  const catalog = catalogFor(language);
  const count = options?.count;
  const counted = typeof count === 'number' && Number.isFinite(count);

  const candidates = counted ? [`${name}.${pluralCategory(language, count)}`, `${name}.other`] : [];
  candidates.push(name);

  for (const candidate of candidates) {
    const found = readOwn(catalog, candidate);
    if (typeof found === 'string' && found !== '') return substitute(found, options?.values);
  }

  // Tier two: the BASE key, verbatim — not the category-suffixed candidate that happened to be
  // tried last, and with no substitution. The base key is the name the caller wrote and the
  // string a translator searches their catalog for.
  return name;
}

/**
 * The catalog for one language tag, or an empty one.
 *
 * The tag is reduced to its primary subtag, so `en-GB` and `en-AU` both resolve against the
 * `en` catalog rather than falling all the way through to the key. That is a match on the
 * LANGUAGE, not a fallback to a default locale — a tag naming a language this bundle does not
 * ship still resolves to nothing here, and FORM-033 is why: substituting another locale's
 * strings produces a page that looks FINISHED and is not.
 *
 * @param {unknown} language
 * @returns {object}
 */
function catalogFor(language) {
  const tag = typeof language === 'string' && language !== '' ? language : DEFAULT_LOCALE;
  const primary = tag.split('-')[0].toLowerCase();
  const found = readOwn(CATALOGS, primary);
  return found !== null && typeof found === 'object' ? found : {};
}

/**
 * @param {unknown} language
 * @param {number} count
 * @returns {string}
 */
function pluralCategory(language, count) {
  try {
    const tag = typeof language === 'string' && language !== '' ? language : DEFAULT_LOCALE;
    return new Intl.PluralRules(tag).select(count);
  } catch {
    // An unusable language tag is a packaging or configuration fault rather than a runtime
    // condition anybody caused, and `other` is the category a catalog supplies for the general
    // case. Grammatically flat, and present — which beats a widget that fails to render.
    return 'other';
  }
}

/**
 * Replace `{name}` placeholders from a supplied map.
 *
 * NOT A MESSAGE-FORMAT IMPLEMENTATION. This substitutes names the CALLER supplied and does
 * nothing else: no scope, no format specifiers, no expressions. A placeholder syntax needing
 * any of those is a parser, and a parser is a library to adopt rather than a function to grow.
 *
 * WHAT THIS WIDGET INTERPOLATES IS A NUMBER OR THE AUTHOR'S OWN SLOT LABEL, which is the
 * Ordering's relaxation of the Flashcard's "numbers are values; words are keys" rule and holds
 * for its reason: a slot label is in no catalog, this bundle cannot translate it, and it
 * arrives in whatever language the author wrote the content in. There is therefore no second
 * TRANSLATED fragment for the frame to disagree with in word order or agreement.
 *
 * An unsupplied placeholder is left standing rather than blanked, on the same reasoning as
 * tier two above: `{total}` on screen is a visible, searchable defect, and an empty gap is a
 * sentence that reads as finished and says something false.
 *
 * @param {string} template
 * @param {Record<string, string | number> | undefined} values
 * @returns {string}
 */
function substitute(template, values) {
  if (values === null || typeof values !== 'object') return template;
  let out = template;
  for (const [name, value] of Object.entries(values)) {
    out = out.split(`{${name}}`).join(String(value));
  }
  return out;
}

/**
 * The writing direction for a language tag (A11Y-010, UI-SPEC LY-7).
 *
 * Asked of the platform rather than answered from a list of tags this file would then own.
 * `auto` when the tag is unusable, which is a configuration fault rather than a direction.
 *
 * @param {unknown} language
 * @returns {string}
 */
function directionFor(language) {
  const tag = typeof language === 'string' && language !== '' ? language : DEFAULT_LOCALE;
  try {
    const locale = new Intl.Locale(tag);
    const info = typeof locale.getTextInfo === 'function' ? locale.getTextInfo() : locale.textInfo;
    const direction = readOwn(info, 'direction');
    if (direction === 'ltr' || direction === 'rtl') return direction;
  } catch {
    // Fall through.
  }
  return 'auto';
}

/**
 * Which of the four things a pushed aggregate is (D-16, UI-SPEC AG-2).
 *
 * FOUR OUTCOMES, AND THE FIRST TWO RENDER IDENTICALLY WHILE MEANING DIFFERENT THINGS.
 * `unpushed` is the host not having spoken yet; `absent` is the host having said there is no
 * score. Both render nothing, so nothing on screen depends on telling them apart — but the
 * diagnostic does, because warning about a value the host has not sent yet would fire on every
 * container on every page during boot.
 *
 * `malformed` IS EVERYTHING ELSE, INCLUDING AN OUT-OF-RANGE NUMBER, and it renders nothing
 * too. Falling back to the absent presentation is the only fallback that cannot MISREPORT a
 * score: every other choice puts a number in front of a learner that no host computed, and a
 * rendered `NaN%` is not merely wrong but unreadable.
 *
 * @param {unknown} aggregate
 * @returns {'unpushed'|'absent'|'scored'|'malformed'}
 */
function aggregateShape(aggregate) {
  if (aggregate === null || aggregate === undefined) return 'unpushed';
  if (typeof aggregate !== 'object') return 'malformed';

  const state = readOwn(aggregate, 'state');
  if (state === 'absent') return 'absent';
  if (state !== 'scored') return 'malformed';

  // THE GUARD IS ON `value` AND IT IS A RANGE CHECK RATHER THAN AN INTEGER ONE. An earlier
  // revision received a pre-rounded whole percent and gated on `Number.isInteger`; when the
  // rounding moved here, a gate left pointing at the departed key would have been a readout
  // that silently stopped rendering — the number present, correct, and invisible.
  const value = readOwn(aggregate, 'value');
  const usable = typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
  return usable ? 'scored' : 'malformed';
}

/**
 * A unit-interval aggregate as the whole percent a learner reads (UI-SPEC AG-4).
 *
 * Rounded to the nearest whole percent, EXCEPT that a value strictly above 0 never renders
 * `0%` and a value strictly below 1 never renders `100%` — those two round away from the
 * boundary. `0%` is reachable only from an aggregate that is exactly zero, and `100%` only
 * from one that is exactly one.
 *
 * ── WHY THIS IS HERE AND NOT ON THE HOST, WHICH IS THE OPPOSITE OF WHERE IT STARTED ──
 *
 * `packages/viewer/src/aggregate.js` shipped this function first, on the reading that
 * CONTAINER-010 puts every arithmetic step of a container's score model on the host. It is
 * here now by a deliberate decision taken at a blocking checkpoint in this phase's fifth wave,
 * and the argument is AG-4's own rule rather than a preference about layering.
 *
 * AG-4 says a value strictly above 0 must not render `0%`. Obeying that requires knowing
 * whether the value was strictly above 0 — which is information the rounding itself destroys.
 * Whoever rounds must therefore be whoever renders, or the rule cannot be stated at the point
 * it applies. A host that rounded would have to send BOTH the rounded percent and the
 * unrounded value, which is two representations of one fact travelling together, and the
 * failure that arrangement invites is a readout that renders whichever one the sender forgot
 * to keep in step.
 *
 * AND IT IS NOT WHAT CONTAINER-010 FORBIDS. That requirement is about computing, deriving or
 * reporting an aggregate OF A CONTAINER'S CHILDREN; UI-SPEC AG-1 states the same prohibition
 * operationally as "no `/`, no `reduce`, no accumulation over children". This function
 * reaches for no child. It receives one scalar the host already aggregated and decides how to
 * write it down, which is a presentation decision and belongs to the thing doing the
 * presenting. An institution auditing how a grade was reached still reads one file, and it is
 * still the host's.
 *
 * @param {number} value On the unit interval.
 * @returns {number} An integer from 0 to 100.
 */
function wholePercent(value) {
  const rounded = Math.round(value * 100);
  if (rounded === 0 && value > 0) return 1;
  if (rounded === 100 && value < 1) return 99;
  return rounded;
}

/**
 * The container element (MODULE-011).
 *
 * Extends the shared Lit base, which supplies host discovery, the revision check, the
 * capability grant, the connection teardown of LIFECYCLE-014 and the CHANNEL-005 refusal
 * notice — and an OPEN shadow root, which MODULE-020 requires and which axe-core cannot
 * traverse if it is closed.
 *
 * ── THE EXPOSED PART NAMES ARE PUBLISHED AND OPTIONAL ──
 *
 * `step`, `step-heading`, `step-status`, `slot`, `controls`, `previous`, `next`, `score`,
 * `notice`, `notice-heading`, `notice-body`. Nothing in the viewer, the host, a conformance
 * test or the protocol may depend on any of them existing: a widget that exposes no part at
 * all is fully conformant, and making one mandatory would put a styling hook into the
 * conformance gate.
 *
 * THERE IS NO PART PATH FROM A CONTAINER TO ITS CHILD and this class does not invent one. A
 * stylesheet targeting the `slot` part styles the container's own wrapper and nothing inside
 * the assigned element's root; styling a child is done by the `--wn-*` token layer, which
 * crosses both boundaries by inheritance.
 */
export class WidgetClass extends WebNubsElement {
  static capabilities = capabilities;

  static styles = styles;

  /**
   * `static properties` rather than decorators, per the header.
   *
   * `attribute: false` on everything the host supplies. LIFECYCLE-023 makes these PROPERTIES
   * a host sets before the widget first renders, and A11Y-002 is explicit that anything the
   * host supplies arrives as a property rather than as an IDREF. Exposing attributes as well
   * would be a second way to say each of these things, and two ways to say one thing are two
   * things to keep in agreement.
   */
  static properties = {
    /** The authored configuration. `form-schema.json` declares no properties; see its `$comment`. */
    config: { attribute: false },
    /** Content language (A11Y-010). */
    contentLanguage: { attribute: false },
    /** Pushed, never queried (A11Y-011, A11Y-012). */
    reducedMotion: { attribute: false },
    /** Pushed, never queried. `'normal' | 'more'`. */
    contrast: { attribute: false },
    /**
     * The two halves of the state key (`06-state.md`). Carried for the same reason every
     * other widget carries them, even though this widget stores nothing: they are what a
     * widget shows a learner and names in its own diagnostics, and a host that set neither
     * would leave this element naming an empty scope.
     */
    contentInstanceId: { attribute: false },
    widgetId: { attribute: false },

    /**
     * THE PLACES THIS CONTAINER HOLDS, IN THE AUTHORED ORDER, PUSHED BY THE HOST.
     *
     * Each member carries a `slotId` (ENVELOPE-031, CONTAINER-007) and a plain-text `label`
     * (ENVELOPE-032). It carries NO `childWidgetId`, and the absence is the host's decision
     * rather than this file's convenience: CONTAINER-024's whole subject is a child's
     * identity and position travelling through container code, and a container that never
     * receives an identity cannot pass one on.
     *
     * THIS IS WHERE THE NUMBER OF STEPS COMES FROM, AND IT IS THE ONLY PLACE IT MAY COME
     * FROM. Counting the assigned children would be `assignedElements`, which is the
     * CONTAINER-017 violation this package's whole design is arranged to make unreachable.
     */
    slots: { attribute: false },

    /**
     * THE PER-SLOT AVAILABILITY MAP (UI-SPEC GT-2, GT-3).
     *
     * One boolean per slot id and nothing else. The host reads the gating condition from
     * content, evaluates it against state it already holds, and pushes the result; the
     * container never subscribes and decides nothing. Receiving is not deciding, and the
     * licence is D-16's exactly.
     *
     * GATING GATES THE CHILD AND NEVER THE NAVIGATION (GT-1). Nothing below consults this map
     * when moving between steps: every step is reachable in authored order including an
     * unavailable one, because `CONTAINER-021`'s rationale has the host tell a child it is
     * gated "so it can announce the state", and a child the learner can never reach announces
     * to nobody.
     *
     * `null` until the host pushes, and an absent entry reads as available. See
     * `./steps.js`'s `isLocked` for why the direction of that default is deliberate.
     */
    slotAvailability: { attribute: false },

    /**
     * THE AGGREGATE THE HOST COMPUTED (CONTAINER-009, CONTAINER-010, D-16).
     *
     * A discriminated value: `{state: 'absent'}` or `{state: 'scored', value}`. The scored
     * arm carries EXACTLY ONE numeric member and it is the unrounded aggregate on the unit
     * interval; the absent arm carries no numeric key under any value, so a reader that
     * ignores the discriminant gets `undefined` rather than `0` — see
     * `packages/viewer/src/aggregate.js`, which owns the shape and the argument.
     *
     * Initialised to `null` and not to an absent arm. `null` here means the HOST HAS NOT
     * PUSHED YET, which is a different fact from "the host pushed an absence", and both
     * render nothing — so nothing on screen depends on telling them apart, and inventing an
     * absent arm in the constructor would be this file manufacturing a host's answer.
     */
    aggregate: { attribute: false },

    /**
     * The step the learner is on, as a zero-based index into the pushed slot list.
     *
     * INTERNAL STATE AND NOT A CONFIGURED PROPERTY, which is a decision rather than a default.
     * SQ-2 fixes the initial step at step 1 ALWAYS — not "the first available step", because
     * choosing a starting point from gating state is a decision and the container decides
     * nothing — so a host-settable step would be a route for the page to make that decision on
     * the container's behalf and through its own surface.
     */
    currentStep: { state: true },
  };

  constructor() {
    super();
    // Own fields only (LIFECYCLE-001). The constructor runs on upgrade, on parse and on
    // clone, at a moment nobody chose and possibly for an element never inserted into a
    // document — so no network, no learner state and no telemetry can correctly happen here,
    // and the host has not been acquired yet in any case.
    this.config = null;
    this.contentLanguage = DEFAULT_LOCALE;
    this.reducedMotion = false;
    this.contrast = 'normal';
    this.contentInstanceId = undefined;
    this.widgetId = undefined;

    this.slots = [];
    this.slotAvailability = null;
    this.aggregate = null;
    this.currentStep = FIRST_STEP;
  }

  /**
   * Report a malformed pushed aggregate once per push, to the console and never to a learner.
   *
   * `04-UI-SPEC.md` C-2's SPLIT, APPLIED: the numbers go to the console because the learner
   * cannot act on them and the person who can is not looking at the screen; the learner gets
   * the honest absence. Doing this here rather than inside the render is what makes it once
   * per push rather than once per paint — a diagnostic that repeats on every re-render is a
   * console nobody reads, which is the same as no diagnostic.
   *
   * @param {Map<string, unknown>} changed
   * @returns {void}
   */
  willUpdate(changed) {
    if (!changed.has('aggregate')) return;
    if (aggregateShape(this.aggregate) !== 'malformed') return;

    // THE DIAGNOSTIC MAY NOT BE THE THING THAT TAKES THE RENDER DOWN. `JSON.stringify` throws
    // on exactly the class of value this branch exists FOR: a BigInt (`typeof 1n !== 'number'`,
    // so it is malformed and it is unserialisable), a circular reference, a throwing `toJSON`.
    // An escaping throw here aborts Lit's update cycle, so the one branch written to guarantee
    // the honest absence would instead remove the container from the page entirely.
    let described;
    try {
      described = JSON.stringify(this.aggregate);
    } catch {
      described = Object.prototype.toString.call(this.aggregate);
    }

    console.warn(
      '[webnubs-container] A pushed aggregate carried neither arm of the discriminated ' +
        'union, or a value outside the unit interval, so no score was rendered. The absent ' +
        'presentation is the only fallback that cannot misreport a score. Received: ' +
        `${String(described)}`,
    );
  }

  /**
   * The chrome band, one visible slot, the two controls, and the readout.
   *
   * ── THE THREE STRUCTURES, AND WHICH OF THEM REPLACES THE OTHERS ──
   *
   * A slot list that is not one renders the refusal notice; an EMPTY slot list renders the
   * Empty state; anything else renders the stepper. Both notices REPLACE THE WHOLE LAYOUT
   * rather than sitting beside a partial one — no chrome band around nothing, no controls over
   * an empty box — which is `04-UI-SPEC.md` L-0's reasoning as the Ordering's notices already
   * apply it: a container rendering half a sequence beside a warning is a sequence nobody
   * published.
   *
   * ── EVERY SLOT IS RENDERED AND EXACTLY ONE IS VISIBLE (SL-1, SL-2, D-15) ──
   *
   * Every child is in the tree from mount, so `Next step` never waits on a module and there is
   * no loading state on either control — which is a REQUIREMENT rather than a performance
   * property, and is why a spinner here would mean a container had made child instantiation
   * its own blocking step, which `CONTAINER-004` puts on the host.
   *
   * The wrapper around each `<slot>` is the container's OWN node, and that is the point:
   * rendering runs over the flat tree, so a non-rendered ancestor of a `<slot>` removes the
   * assigned light-DOM nodes from the accessibility tree and from the tab order at once, and
   * it does it WITHOUT the container touching the child (CS-2). `./styles.js` holds the
   * mechanism and the rejection of every alternative.
   *
   * `renderWidget` rather than `render`: the base class's `render` is where CHANNEL-005's
   * incompatible-host refusal lives, and a subclass that overrode it would ship a widget that
   * renders its normal interface while talking to nothing at all.
   *
   * @returns {unknown}
   */
  renderWidget() {
    const places = readSlotList(this.slots);
    if (places === null) {
      return this.wrap(this.renderNotice('container.error.heading', 'container.error.body'));
    }
    if (places.length === 0) {
      return this.wrap(this.renderNotice('container.empty.heading', 'container.empty.body'));
    }

    const total = places.length;
    const at = clampStep(this.currentStep, total);

    return this.wrap(html`
      ${this.renderBand(places, at, total)}
      <div class="slot-region" part="slot" role="group" aria-labelledby=${STEP_HEADING_ID}>
        ${places.map(
          (place, index) => html`
            <div class="step ${index === at ? 'is-current' : 'is-hidden'}" part="step">
              <slot name=${place.slotId} id=${index === at ? CURRENT_STEP_SLOT_ID : nothing}></slot>
            </div>
          `,
        )}
      </div>
      ${hasSequence(total) ? this.renderControls() : nothing}
      ${this.renderScore()}
    `);
  }

  /**
   * The chrome band: the step heading, then the step status line (UI-SPEC LY-2).
   *
   * THE BAND IS ABOVE THE CONTENT BECAUSE A LEARNER MUST KNOW WHERE THEY ARE BEFORE THEY READ
   * WHAT IS THERE, and the controls are below it because they act on what was just read.
   *
   * ── CW-2: A SLOT WITH NO AUTHORED LABEL RENDERS THE POSITION AND STOPS ──
   *
   * Never blank, never the child's resolved tag name — `MODULE-019` forbids anything depending
   * on the resolved tag name and it is meaningless to a learner anyway — and never a label
   * read off the child, which `CONTAINER-017` forbids outright. That last one is the most
   * likely violation in this package: a container that reached for `child.title` to make its
   * heading nicer has coupled itself to every child's implementation for a string.
   *
   * The unlabelled case therefore renders the position TWICE, in the heading and again in the
   * status line, and that redundancy is accepted rather than engineered around. It is the
   * degraded case the design contract's own planner-assumption table describes — "every
   * heading and every announcement reads `Step 2 of 5` with no title" — and the alternatives
   * are worse: a heading that disappears removes FD-3's terminal focus candidate, and a status
   * line that disappears makes the position line's presence depend on the content.
   *
   * THE `Locked` MARKER IS TEXT AND IS THE ONLY THING THIS BAND SAYS ABOUT GATING (GT-4). Not
   * why, not which sibling is awaited, not a locked/unlocked strip for the whole sequence. It
   * is not an error and does not take the destructive colour.
   *
   * @param {ReadonlyArray<{slotId: string, label: string|null}>} places
   * @param {number} at
   * @param {number} total
   * @returns {unknown}
   */
  renderBand(places, at, total) {
    const place = places[at];
    const position = this.text('container.step.position', {
      count: total,
      values: { n: positionOf(at), total },
    });
    const heading = place.label === null ? position : { text: place.label, missing: false };
    const locked = isLocked(this.slotAvailability, place.slotId);

    return html`
      <div class="band">
        <p
          class="step-heading ${heading.missing ? 'unresolved' : ''}"
          part="step-heading"
          id=${STEP_HEADING_ID}
          tabindex="-1"
        >
          ${heading.text}
        </p>
        <p class="step-status" part="step-status">
          <span class="step-position ${position.missing ? 'unresolved' : ''}"
            >${position.text}</span
          >
          ${locked ? this.renderLockedMarker() : nothing}
        </p>
      </div>
    `;
  }

  /**
   * The `Locked` word, as visible text.
   *
   * SEPARATED FROM THE POSITION SO COLOUR IS NEVER THE ONLY SIGNAL (WCAG 1.4.1). Removing
   * every colour from this container must leave both the position and the lock state readable,
   * which is why this is a word in the status line and not a filled dot, a hue, an icon, or an
   * `aria-label` on something else.
   *
   * @returns {unknown}
   */
  renderLockedMarker() {
    const marker = this.text('container.step.locked');
    return html`<span class="step-locked ${marker.missing ? 'unresolved' : ''}"
      >${marker.text}</span
    >`;
  }

  /**
   * `Previous step` and `Next step`, in full, as visible text (CW-1).
   *
   * Not `Back`, not `Next`, not an arrow glyph, and never a bare label rescued by an
   * `aria-label`: `04-UI-SPEC.md` C-3 forbids that substitution and the reason bites hardest on
   * a navigation control, because a learner tabbing into an unfamiliar activity who hears
   * "Next" has been told the direction and not the unit. THE VISIBLE TEXT IS THE ACCESSIBLE
   * NAME, so the two cannot drift.
   *
   * NEITHER IS EVER DISABLED. See absence 5 in this file's header for the argument and the
   * ratification. Both are ordinary `<button type="button">` elements — each an independent
   * stop in the tab order (KB-1), each answering Enter and Space by the platform's own
   * behaviour rather than this widget's, which is the whole of why no fourth
   * `07-accessibility.md` pattern is owed here.
   *
   * @returns {unknown}
   */
  renderControls() {
    const previous = this.text('container.previous.label');
    const next = this.text('container.next.label');

    return html`
      <div class="controls" part="controls">
        <button
          type="button"
          class="step-control ${previous.missing ? 'unresolved' : ''}"
          part="previous"
          @click=${() => this.goPrevious()}
        >
          ${previous.text}
        </button>
        <button
          type="button"
          class="step-control ${next.missing ? 'unresolved' : ''}"
          part="next"
          @click=${() => this.goNext()}
        >
          ${next.text}
        </button>
      </div>
    `;
  }

  /**
   * The running aggregate, or nothing at all.
   *
   * ── THE ABSENT STATE RENDERS NOTHING WHATSOEVER (UI-SPEC AG-3) ──
   *
   * Not `0%`, not an em dash, not `Not scored yet`, and not an empty box holding its space.
   * CONTAINER-015 made visible: an em dash is a value a learner reads as a value of unknown
   * provenance, and a reserved empty box is a score that has not arrived yet rather than a
   * score that does not exist. `04-UI-SPEC.md` A-9 already established the pattern for the
   * MCQ's feedback region before the first submit.
   *
   * A MALFORMED PUSH FALLS BACK TO THE SAME NOTHING and logs a diagnostic from `willUpdate`.
   *
   * ── IT IS NOT A LIVE REGION AND MUST NOT BECOME ONE (AG-5, A11Y-005) ──
   *
   * No live-region attribute, no live role, and no output element — which carries an implicit
   * status role and is therefore a live region wearing a different name. The three literals
   * are deliberately not spelled here: a source scan for them runs over this file's RAW text,
   * comments included, and a scan that had to exempt the paragraph explaining the rule is a
   * scan with a hole in it. A browser case sits beside it. The container
   * announces
   * nothing about the aggregate at all (AN-4): the child announces its own result, and the
   * aggregate is a status the learner READS rather than one they are TOLD. Two announcements
   * for one fact is double speech in a single queue that `A11Y-006` orders and `A11Y-007`
   * spaces, and the second one displaces something else.
   *
   * IT IS LAST IN READING ORDER AND IS ITS OWN LINE (LY-2, AG-7), because it is a status about
   * the whole activity rather than about the step. Putting it first would make it the first
   * thing read on every single step change. Keeping it in its own element rather than fused
   * with the position is AG-7: a single shape encoding progress AND score is CONTAINER-015's
   * conflation drawn instead of computed, because a learner who has attempted nothing and one
   * who attempted everything and got everything wrong arrive at the same empty bar.
   *
   * @returns {unknown}
   */
  renderScore() {
    if (aggregateShape(this.aggregate) !== 'scored') return nothing;

    const label = this.text('container.score.label');
    const value = this.text('container.score.value', {
      values: { percent: wholePercent(readOwn(this.aggregate, 'value')) },
    });

    return html`<p class="score" part="score">
      <span class="${label.missing ? 'unresolved' : ''}">${label.text}</span>
      <span class="${value.missing ? 'unresolved' : ''}">${value.text}</span>
    </p>`;
  }

  /**
   * One of the two notices, as a heading and a body.
   *
   * NO LIVE-REGION ATTRIBUTE AND NO ROLE WITH IMPLICIT LIVE SEMANTICS. A notice is the thing
   * that most looks like it wants announcing, and `A11Y-005` puts the single live region in the
   * HOST. Two regions racing is worse than one announcement missed: the learner hears one of
   * them and there is no rule for which.
   *
   * @param {string} headingKey
   * @param {string} bodyKey
   * @returns {unknown}
   */
  renderNotice(headingKey, bodyKey) {
    const heading = this.text(headingKey);
    const body = this.text(bodyKey);

    return html`
      <div class="notice" part="notice">
        <p class="notice-heading ${heading.missing ? 'unresolved' : ''}" part="notice-heading">
          ${heading.text}
        </p>
        <p class="notice-body ${body.missing ? 'unresolved' : ''}" part="notice-body">
          ${body.text}
        </p>
      </div>
    `;
  }

  /**
   * One display string, with whether the catalog had it.
   *
   * THE UNRESOLVED-KEY TREATMENT IS RENDERED RATHER THAN ONLY DESCRIBED (CW-3). Detecting it
   * is an identity comparison against the key that was asked for and not a guess:
   * `resolveText`'s tier-two return IS the base key, so a resolved string can only equal it if
   * a catalog deliberately maps a key to itself — which no catalog in this project does, and
   * which would render identically anyway.
   *
   * @param {string} key
   * @param {{count?: number, values?: Record<string, string | number>}} [options]
   * @returns {{text: string, missing: boolean}}
   */
  text(key, options) {
    const resolved = resolveText(this.contentLanguage, key, options);
    return { text: resolved, missing: resolved === key };
  }

  // ── Sequencing ───────────────────────────────────────────────────────────────────────────

  /**
   * Move to the previous step, or refuse out loud.
   *
   * @returns {void}
   */
  goPrevious() {
    this.move(previousStep, 'container.announce.atStart');
  }

  /**
   * Move to the next step, or refuse out loud.
   *
   * @returns {void}
   */
  goNext() {
    this.move(nextStep, 'container.announce.atEnd');
  }

  /**
   * The one implementation both controls share.
   *
   * ONE FUNCTION AND NOT TWO, so `Previous step` and `Next step` cannot come to disagree about
   * what a refusal is or about whether a move announces. The direction is the function passed
   * in and the refusal string is the key passed in; everything else about the two controls is
   * identical by construction rather than by review.
   *
   * NEVER AUTO-ADVANCES AND NEVER SKIPS (SQ-1). This runs in direct response to a learner
   * activating one of this container's own controls and from nowhere else — not on a scored
   * event from a child, not on an availability change, not on mount. Any of those would be the
   * container making a content-dependent decision, which is precisely what D-11 keeps out of
   * third-party widget code, and the mount case would also be `04-UI-SPEC.md` M-4's page of
   * widgets narrating its own construction.
   *
   * @param {(index: number, total: number) => {index: number, moved: boolean}} step
   * @param {string} refusalKey
   * @returns {void}
   */
  move(step, refusalKey) {
    const places = readSlotList(this.slots);
    if (places === null || places.length === 0) return;

    const total = places.length;
    const from = clampStep(this.currentStep, total);
    const outcome = step(from, total);

    if (!outcome.moved) {
      this.announce(
        resolveText(this.contentLanguage, refusalKey, {
          count: total,
          values: { n: positionOf(from), total },
        }),
      );
      return;
    }

    this.currentStep = outcome.index;

    // ── THE RENDER IS FLUSHED SYNCHRONOUSLY, AND IT HAS TO BE ──
    //
    // Lit schedules an update on a microtask. Focus cannot be offered to the new step until
    // that update has run, because until it does the new step is still the `display: none`
    // wrapper — which is `FOCUS-002`'s SECOND case, so a conformant child would correctly
    // decline and focus would land on the heading on every single step change while looking
    // like a child that refuses. Awaiting `updateComplete` instead would move the whole
    // handoff across a task boundary, which is the deferral `FOCUS-001`'s rationale rejects
    // by name: the keystroke that caused it has already been handled. `performUpdate()` is
    // the same instrument `widgets/ordering/src/index.js` reaches for after a move and for
    // the same reason.
    this.performUpdate();

    // FOCUS FIRST, THEN SPEAK (`A11Y-008`). Moving focus interrupts speech in progress, so an
    // announcement written first is cut off mid-word by the accessible name of whatever just
    // received focus. `packages/viewer/src/focus-queue.js`'s header carries the full argument
    // and this is the widget-side half of it: both operations are in ONE task here, so the
    // ordering is the statement order rather than a queue's, and there is nothing to race.
    this.focus();

    this.announce(this.describeStep(places, outcome.index, total));
  }

  /**
   * The one sentence a step change is announced with (AN-1, AN-2).
   *
   * ONE STRING FROM ONE KEY, NEVER A CONCATENATION. `A11Y-007` forbids two announcements in one
   * task, and composing a sentence from separately translated fragments is a word-order and
   * agreement bug in most of the languages this project exists to serve. So the choice of
   * FAMILY carries all four combinations of "has a label" and "is locked", and the string comes
   * back whole.
   *
   * THE POSITION AND THE TOTAL ARE IN EVERY VARIANT BECAUSE THEY ARE OTHERWISE UNAVAILABLE.
   * Focus lands inside the child before the announcement is written (A11Y-008), so the
   * learner's assistive technology reads the CHILD's accessible name — which is exactly why
   * this is not redundant with it.
   *
   * @param {ReadonlyArray<{slotId: string, label: string|null}>} places
   * @param {number} at
   * @param {number} total
   * @returns {string}
   */
  describeStep(places, at, total) {
    const place = places[at];
    const labelled = place.label !== null;
    const locked = isLocked(this.slotAvailability, place.slotId);

    let key = 'container.announce.step';
    if (!labelled) key = 'container.announce.step.unlabelled';
    if (locked) key = `${key}.locked`;

    const values = { n: positionOf(at), total };
    if (labelled) values.label = place.label;

    return resolveText(this.contentLanguage, key, { count: total, values });
  }

  /**
   * Say one thing through the HOST's single live region (A11Y-005, A11Y-007).
   *
   * THE CONTAINER ENQUEUES AND NEVER OWNS A REGION. That is why this goes through a granted
   * service rather than through an attribute on a node in this widget's own root, and it is
   * why a visible message alone would be a message a screen-reader user never hears.
   *
   * A HOST THAT THROWS IS DEFECTIVE AND IS NOT THE LEARNER'S PROBLEM. `CHANNEL-015` makes every
   * genuine service failure a resolved verdict, so an exception here is a host defect; it is
   * caught rather than propagated, because the alternative is an exception thrown out of a
   * learner's click handler by a widget that did nothing wrong. The step still changed.
   *
   * @param {string} text
   * @returns {void}
   */
  announce(text) {
    const services = this.services;
    if (services === undefined) return;

    try {
      services.announce(text);
    } catch (error) {
      console.warn(
        '[webnubs-container] The host announce service threw rather than resolving a verdict; ' +
          'the step change completed and the announcement was dropped. ' +
          `This is a host defect (CHANNEL-015): ${error}`,
      );
    }
  }

  // ── Focus delegation ─────────────────────────────────────────────────────────────────────

  /**
   * Move focus into this container, and say honestly whether it went (`FOCUS-001`, FD-5).
   *
   * NO ARGUMENTS, SYNCHRONOUS, AND `true` IF AND ONLY IF FOCUS MOVED IN. It runs the same
   * chain a step change runs, so there is one implementation of "where focus goes" rather
   * than two that can come to disagree.
   *
   * ── THE FOUR CASES OF `FOCUS-002`, IN THE ORDER THEY ARE CHECKED ──
   *
   * Each returns `false` WITHOUT MOVING FOCUS, which is the part of the requirement that is
   * easy to satisfy by accident and easy to break by accident.
   *
   *   NOT CONNECTED (case four). `isConnected` is the platform's own answer. A caller reaches
   *     this by holding a reference across a re-render; focus on a disconnected element goes
   *     nowhere a learner can see, and `true` here would be a lie the caller cannot check.
   *   NOT YET HYDRATED (case three). `hasUpdated` is Lit's own record of whether a first
   *     update has completed. Before it has, this element's root holds no step heading and no
   *     slot, so there is nothing to offer focus to and nothing to report moving into.
   *   INSIDE A HIDDEN OR COLLAPSED REGION (case two). `checkVisibility()` is asked of the
   *     platform rather than reconstructed from computed styles, because the condition is
   *     "would this render at all" and the platform is the only thing that knows. THIS IS THE
   *     SAME MECHANISM SL-2 USES ON A CHILD, seen from the other side: a container nested in
   *     another container's hidden step is in exactly the state its own hidden children are.
   *   NO FOCUSABLE CONTENT (case one). Falls out of the chain below rather than being a fifth
   *     guard: a refusal notice and the Empty state render no step heading, so `getElementById`
   *     answers `null`, and the chain returns `false` having called nothing.
   *
   * @returns {boolean}
   */
  focus() {
    if (!this.isConnected) return false;
    if (this.hasUpdated !== true) return false;
    if (typeof this.checkVisibility === 'function' && !this.checkVisibility()) return false;

    return this.offerFocusToCurrentStep();
  }

  /**
   * The two-link chain: the element in the current slot, then this container's own heading.
   *
   * ── LINK ONE IS `FOCUS-001`'s METHOD ON THE ELEMENT THE HOST PUT IN THE SLOT (FD-2) ──
   *
   * `CONTAINER-026` requires exactly this and forbids the alternative by name: never an
   * element inside the child's shadow root, never a DOM query into it. The container does not
   * know and must not ask what is focusable inside the thing in its slot — the whole point of
   * a method existing is that the reach is unnecessary.
   *
   * WHAT IS IN THE SLOT IS WHATEVER THE HOST ASSIGNED, AND THE BOOLEAN IS ITS OBLIGATION.
   * This reference viewer interposes a host-owned mount box between the container's slot and
   * the widget, because `createMountPoint`'s `clear()` empties its container and UI-SPEC E1
   * needs the skeleton and the refusal notice at the child's own place inside the slot. That
   * interposition is the HOST's, so honouring `FOCUS-001` across it is the host's too, and
   * `packages/viewer/src/index.js`'s `mountChildren` does it. A host that slots the widget
   * directly needs nothing: the call lands on the widget and this file cannot tell the two
   * arrangements apart, which is the property that keeps this container host-agnostic.
   *
   * ── LINK TWO IS THIS CONTAINER'S OWN STEP HEADING, AND IT TERMINATES (FD-3) ──
   *
   * Never `<body>`, never a retry on the same element, never a loop. `FOCUS-004` forbids a
   * second call in response to one focus attempt, and `FOCUS-002`'s four cases are all states
   * a widget cannot leave inside the same task — so a retry cannot succeed and a retry loop
   * cannot terminate, with a learner's cursor in it.
   *
   * THE TERMINAL MOVE IS A PLAIN DOM `.focus()` ON A NODE IN THIS WIDGET'S OWN ROOT, AND THAT
   * IS WHY NEITHER `FOCUS-004` NOR `FOCUS-005` IS ENGAGED BY IT. Both are the objections a
   * careful reader raises, so both are answered here rather than left to be worked out.
   * `FOCUS-004` counts calls to `FOCUS-001`'s METHOD on a widget; the heading is a paragraph
   * this element rendered, `HTMLElement.prototype.focus` is what runs, and there is exactly
   * one such call. `FOCUS-005` binds what a WIDGET may return about ITS OWN subtree; the
   * heading is inside this widget's subtree, so a `true` after focusing it is the honest
   * answer rather than an exemption from the rule.
   *
   * AND THE `true` IS OBSERVED RATHER THAN ASSERTED. `renderRoot.activeElement` is read back
   * after the call, so a heading that could not take focus for a reason this file did not
   * anticipate produces `false` rather than the lie `FOCUS-005` exists to forbid.
   *
   * ── A CHILD WHOSE `focus` THROWS IS A DECLINE, NOT AN EXCEPTION FOR THE LEARNER TO SEE ──
   *
   * The alternative is an exception thrown out of a learner's click handler by a container
   * that did nothing wrong, and — because the announcement is written after this returns — a
   * step that changed silently. `announce` already takes this shape against a defective host
   * and this takes it against a defective child. It is NOT a retry: one call, then the
   * terminal candidate, then stop.
   *
   * ── FD-6: A FINDING AGAINST THE SPECIFICATION, RECORDED HERE PER 05.3's D-10 ──
   *
   * `CONTAINER-027` says a container whose child does not take focus "MUST apply the
   * declined-focus obligation specified in `FOCUS-003`, offering focus to the next candidate
   * CHILD in its own sequence". `FOCUS-003` says a caller that receives `false` "MUST move on
   * to the next focus candidate", and its own rationale names the three divergent behaviours
   * it exists to prevent — "one leaves focus where it was, one focuses its own root, one does
   * nothing at all" — and then stops there.
   *
   * A STEPPER UNDER D-15 HAS EXACTLY ONE CANDIDATE CHILD. Every child is in the tree from
   * mount and exactly one step is visible (SL-1), so the sequence of candidate CHILDREN is one
   * element long and is exhausted at the very first decline. Neither requirement says what a
   * caller does then. `CONTAINER-027` narrowed `FOCUS-003`'s "next focus candidate" to "next
   * candidate child" and then fell silent at the point the narrowing bites.
   *
   * WHAT THE CODE BELOW DOES ABOUT IT, STATED AS A CLAIM AND NOT MORE. Link two satisfies
   * `CONTAINER-027` VACUOUSLY — there is no next candidate child, so the obligation to offer
   * focus to one is discharged by there being none — and satisfies `FOCUS-003` AS WRITTEN,
   * because the heading is a focus candidate and the caller moved on to it. It violates
   * nothing. IT DOES NOT CLAIM TO BE THE SPECIFICATION'S ANSWER: FOCUS-003's rationale is
   * explicit that leaving this to implementations is the failure, and one implementation
   * picking a reasonable behaviour is not the same as the specification picking one.
   *
   * A CLARIFYING MINOR IS OWED and it is DELIBERATELY NOT FOLDED INTO THE EARLIER
   * SPEC CHECKPOINT. That gate is D-08, one arithmetic surface, and widening a one-way gate is not
   * free — a checkpoint that answers two unrelated questions gets the second one answered by
   * whoever was thinking about the first. Whether this earns a minor of its own is a decision
   * somebody has to take deliberately, and the completion record must
   * carry it either way, INCLUDING the outcome where no minor is opened. That is a result and
   * not a gap.
   *
   * @returns {boolean}
   */
  offerFocusToCurrentStep() {
    const assigned = this.assignedToCurrentStep();
    if (assigned !== null) {
      let took = false;
      try {
        took = assigned.focus() === true;
      } catch (error) {
        console.warn(
          '[webnubs-container] The element in the current slot threw from `focus()` rather ' +
            'than returning a boolean (FOCUS-001). It is treated as a decline, focus falls ' +
            `to this container's own step heading, and the step change completed: ${error}`,
        );
      }
      if (took) return true;
    }

    const heading = this.renderRoot.getElementById(STEP_HEADING_ID);
    if (heading === null) return false;

    heading.focus();
    return this.renderRoot.activeElement === heading;
  }

  /**
   * The element the host assigned to the CURRENT step's slot, or `null`.
   *
   * ONE `getElementById` INSIDE THIS WIDGET'S OWN ROOT, THEN THE PLATFORM'S OWN ANSWER ABOUT
   * WHAT IS IN THAT SLOT. {@link CURRENT_STEP_SLOT_ID} carries the argument for the lookup;
   * what matters here is what this function does NOT do, because every one of them is a
   * `CONTAINER-017` violation and the first is the one an implementer reaches for.
   *
   *   It reads no property of the assigned element. Not `title`, not `hidden`, not a label to
   *     make the heading nicer — which is the violation that looks most like helpfulness, and
   *     `widgets/container/test/browser/element.test.js` records every read over a full
   *     traversal and asserts the set is empty.
   *   It calls no method on it but `focus` (CS-3), which is `CONTAINER-017`'s single carve-out.
   *   It traverses no shadow root and enters no subtree. `assignedElements()` is a method on
   *     the container's OWN `<slot>` node and answers with the light-DOM elements the HOST
   *     assigned; it is not a reach into any of them.
   *
   * THE FIRST ASSIGNED ELEMENT AND NO OTHER. A slot with more than one assigned element is a
   * host arrangement this container has no contract over, and iterating would be the loop FD-3
   * forbids wearing a different name.
   *
   * ── THIS FILE'S HEADER USED TO SAY THERE WAS NO `assignedElements` HERE, AND THE CHANGE IS
   * ── DELIBERATE RATHER THAN A DRIFT ──
   *
   * That header was written in a wave where this package had no focus delegation, and the
   * absence it recorded was true and cheap. It stopped being available the moment
   * `CONTAINER-026` had to be satisfied: a container that may not name the element in its slot
   * cannot call `FOCUS-001`'s method on it, and `CONTAINER-026` requires exactly that call.
   * The header now records the narrower absence that is still true and still load-bearing —
   * no property read, no other method, no traversal — because a header claiming an absence a
   * reader can disprove in one grep is a header that stops being believed about the other four.
   *
   * @returns {{focus: () => unknown} | null}
   */
  assignedToCurrentStep() {
    const slotNode = this.renderRoot.getElementById(CURRENT_STEP_SLOT_ID);
    if (slotNode === null || typeof slotNode.assignedElements !== 'function') return null;

    const assigned = slotNode.assignedElements();
    return assigned.length === 0 ? null : assigned[0];
  }

  // ── The widget's own root ────────────────────────────────────────────────────────────────

  /**
   * The element's own root region: language, direction, and the pushed preferences.
   *
   * @param {unknown} content
   * @returns {unknown}
   */
  wrap(content) {
    const language = this.contentLanguage;
    return html`
      <div
        class="root"
        lang=${language}
        dir=${directionFor(language)}
        style=${this.preferenceDeclarations()}
      >
        ${content}
      </div>
    `;
  }

  /**
   * The pushed preferences, as CSS declarations for this widget's own root (MO-3, MO-4).
   *
   * APPLIED AS CUSTOM-PROPERTY VALUES INSIDE THIS WIDGET'S OWN ROOT, which is what makes them
   * indistinguishable from a platform token at the point of use and is why no second code path
   * grows for them. NOTHING HERE READS A MEDIA FEATURE: `A11Y-012` forbids a widget determining
   * reduced motion by querying a user preference media feature, and in an embedded deployment
   * the widget's environment is not the learner's — a stepper inside an LMS frame would be
   * reading the LMS's chrome, not the person operating it.
   *
   * THE CONTRAST BRANCH WRITES `A-19`'s THREE DECLARATIONS AND NOT ONE INVENTED TOKEN. The
   * Rating was found writing a single `--wn-contrast` declaration that no stylesheet in
   * this project reads and that `04-UI-SPEC.md` never defines — wrong in the way a preference
   * is usually wrong, because it LOOKED implemented.
   *
   * NEITHER PREFERENCE IS FORWARDED TO A CHILD (MO-4). The host sets both on every element it
   * mounts, and a container that re-pushed them would be a second delivery path for a fact
   * `LIFECYCLE-023` puts on the host — which is two mechanisms to keep in agreement for no
   * gain, and the disagreement would show up as one widget on a page rendering at the wrong
   * contrast.
   *
   * @returns {string}
   */
  preferenceDeclarations() {
    const declarations = [];
    if (this.reducedMotion === true) {
      // Nothing in this package's motion carries information — no step change is animated and
      // only a control's own fill and boundary transition — so zeroing the duration is a
      // COMPLETE answer rather than a partial one (`A-17`).
      declarations.push('--wn-motion-duration:0ms');
    }
    if (this.contrast === 'more') {
      declarations.push('--wn-fg:#000000');
      declarations.push('--wn-surface:#ffffff');
      declarations.push('--wn-border-width:var(--wn-border-width-strong,2px)');
    }
    return declarations.join(';');
  }
}
