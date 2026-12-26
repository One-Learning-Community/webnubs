// `@webnubs/widget-base/keys-reorder`: the reorder keyboard pattern, host-provided so any
// widget can use it. It moved here from the ordering widget on 2026-12-25, body unchanged.
//
// The third keyboard pattern: a MOVE OPERATION for a list a learner arranges, written against
// a specification that has no pattern for it.
//
// ══ WHAT THIS FILE OWES, BY IDENTIFIER ══
//
// NOTHING. That sentence is the finding, and it is measured rather than assumed.
//
// The two sibling modules beside this one (`keys-single.js`, `keys-multiple.js`) open with a
// list of the requirements they
// implement — `A11Y-013` through `A11Y-018`, six identifiers between them. This module can
// list none, because none exists. What the specification actually fixes, read in full this
// plan:
//
//   * `A11Y-013` fixes the tab-order model for a SINGLE-ANSWER selection: exactly one stop,
//     with the directional keys moving between options.
//   * `A11Y-014` fixes it for a MULTIPLE-ANSWER selection: every option independently
//     tabbable.
//   * `A11Y-015`, `A11Y-016` and `A11Y-017` fix arrow wrapping, the first-item extremity key
//     and the last-item extremity key — all three scoped, in their own words, to a
//     single-answer selection.
//   * `A11Y-018` forbids a multiple-answer selection intercepting those six keys at all.
//
// Six requirements, two patterns, and both of them are the patterns the MCQ needed. There is
// no third. Reordering is not selection: nothing is chosen, everything is already chosen, and
// what the learner changes is a relation between items rather than a property of one.
//
// Drag-and-drop appears in this specification exactly once — in `06-state.md` §8, in a
// non-normative table of order-of-magnitude state costs, as the row "a drag-and-drop
// arrangement of a dozen items". It is an example of a byte budget. It is not a keyboard
// requirement, it is not normative, and nothing in the document tells an implementer what a
// learner presses to move an item.
//
// AND `A11Y-020` STILL APPLIES REGARDLESS: a conformant widget MUST pass every check in the
// automated accessibility tier of the conformance suite. So this widget is required to be
// accessible and is given no pattern to be accessible BY. It cannot be built conformantly
// against the text as written. That is the defect, it was allowed to occur rather than
// pre-solved (D-06, D-08), and this file is where it is recorded.
//
// **The normative text is written separately.** It starts from a blocking decision
// checkpoint, and this header is the evidence that checkpoint reads. Every choice below that a
// specification would have had to make is therefore argued here with the alternative it
// beat — because a choice made silently is a choice the checkpoint cannot see, and a
// specification written from an implementation nobody argued for is a specification that
// describes this widget instead of describing a behaviour.
//
// ══ RESOLVED — WHAT THIS FILE OWES NOW, BY IDENTIFIER ══
//
// EVERYTHING ABOVE STANDS AS WRITTEN AND IS NOT AMENDED. It is the record of what the
// specification said when this module was built, and "there is no third pattern" was true on
// the day it was measured. What follows is what changed, appended beneath rather than written
// over it — the discipline `widgets/rating/src/index.js` and `widgets/short-answer/src/index.js`
// use for their own findings, and for the same reason: a reader needs the problem and the
// answer in one place, in that order, or the next person to meet the same gap has no way to
// tell that it was ever a gap.
//
// `spec/protocol/07-accessibility.md` §5.2 now specifies the pattern, in seven records. What
// this module owes, and where each obligation lives:
//
//   * `A11Y-023` — the move operation must be reachable and operable without a pointer
//     gesture. `attachReorderKeys` below performs the move from the keyboard alone, and the
//     element renders the same operation as native `button` elements. NOTE that the clause is
//     phrased as pointer-free REACHABILITY and deliberately NOT as a count of tab stops; see
//     Choice 7, which that decision resolves.
//   * `A11Y-024` — each move operation must be exposed as an activatable control. Choice 1
//     already required it, and the element's `renderMove` is where it is rendered.
//   * `A11Y-025` — focus must remain WITHIN the item that moved. `performMove` re-finds the
//     item by identifier and focuses it; Choice 2 argues why identity and not index. The
//     published wording says "within" rather than "on" because a conformant widget may return
//     focus to a control inside the item, which this module's row focus also satisfies.
//   * `A11Y-026` — a move past either extremity must leave the order unchanged. `moveItem`
//     returns `null` at both ends; there is no modular arithmetic in this file.
//   * `A11Y-027` — an announcement must be enqueued for every move performed AND every one
//     refused. `announceOnce` is called on both branches, exactly once each.
//   * `A11Y-028` — the announcement must convey the item and its position. This module builds
//     the descriptor and the caller's catalogue supplies the words; Choice 5 argues why the
//     words are not this file's to write.
//   * `A11Y-029` — the set of keyboard events acted on must be exactly the set whose default
//     action is prevented. The listener returns early without preventing anything for the
//     platform, control and shift modifiers, for every unmodified key, for any modified chord
//     outside its map, and for a target outside every item; `preventDefault` runs on the line
//     before `performMove` and nowhere else.
//
// **AND THE BEHAVIOUR IS NOW GRADED BY A CONFORMANCE ASSERTION RATHER THAN ONLY BY THIS
// PACKAGE'S OWN TESTS.** `assertReorderOperation` in `packages/conformance/src/assertions/
// accessibility.js` reports all seven identifiers. This is the part that matters most for
// this file specifically, and it does NOT weaken Choice 6 by one word: that assertion
// discovers the operation by activating the widget's controls and by sweeping a candidate set
// of chords far wider than this module's answer, and no verdict it returns depends on which
// keys were chosen. A widget that picked entirely different keys is graded identically, which
// `packages/conformance/fixtures/reorder-controls/different-keys/` establishes by behaviour.
// **This module's key choices remain its own and nothing downstream asserts them.**
//
// ══ BEYOND THIS SPECIFICATION THE GROUND IS NO FIRMER, AND THE SETTLED PARTS ARE NEGATIVE ══
//
//   1. THERE IS NO W3C PATTERN FOR IT. The ARIA Authoring Practices Guide pattern index
//      carries thirty patterns — Accordion through Window Splitter — and not one of them
//      addresses drag, drop, sorting, reordering or moving. Its closest artefact is the
//      "Listbox with Rearrangeable Options" EXAMPLE, which is an example and not a pattern.
//      Adobe's React Aria team says the same in their own words: "nothing was available",
//      "relatively uncharted territory", "no standard pattern".
//   2. THE TWO ARIA PROPERTIES THAT ONCE ADDRESSED THIS ARE DEAD AND NOTHING REPLACED THEM.
//      Both were deprecated in ARIA 1.1 — not 1.2 — and no successor has shipped in the years
//      since. They are DELIBERATELY NOT WRITTEN OUT HERE: this file is
//      grepped for them by its own acceptance criteria, and a dead property written down in a
//      reference implementation is a dead property somebody copies.
//   3. THE ALTERNATIVE THE MOST-READ SOURCE OFFERS IS POINTER-ONLY. The HTML5 pointer-drag
//      attribute and its event family answer no keyboard question at all — not partially, not
//      badly, not at all — and citing it as the replacement for accessibility semantics is
//      answering a keyboard requirement with a mechanism a keyboard cannot reach. That
//      attribute's name is also not written here, for the same reason as (2).
//
// So there was nothing to copy. What follows is chosen, and every choice carries its argument.
//
// ══ CHOICE 1 — THE OPERATION IS THE UNIT, NOT THE KEY ══
//
// `performMove` below is the operation, and it is exported. The key listener is a thin adapter
// over it: it decides WHICH move was asked for and then calls the same function an activatable
// control calls. The element renders visible move controls whose activation
// handler calls `performMove` directly, so a learner using a pointer who cannot drag and a
// learner using only a keyboard travel the identical code path — same boundary rule, same
// focus rule, same single announcement.
//
// WHY THAT SHAPE RATHER THAN A KEY HANDLER THAT HAPPENS TO ALSO HAVE A BUTTON WIRED TO IT: the
// two paths diverge the first time one of them is changed, and the divergence is invisible
// because both still work. A button that moved the item but forgot the announcement is a
// silent widget for exactly the learner the announcement exists for.
//
// AND THE WCAG VERSION BOUNDARY, STATED SO NOBODY LATER READS THIS FILE AS A 2.2 CLAIM. This
// project's procurement gate is WCAG 2.1 AA. Success criterion 2.5.7 Dragging Movements is
// Level AA and was introduced in WCAG **2.2**, so it is NOT binding here and this module does
// not claim it. Its Understanding document is nonetheless the reason for the shape above: it
// states that achieving keyboard equivalence for a dragging operation does not automatically
// satisfy the criterion "unless that equivalent keyboard operation also provides controls that
// can be clicked or tapped with a pointer". Routing both through one operation costs nothing
// today and is the difference between conformant and not on the day the gate moves to 2.2.
//
// ══ CHOICE 2 — FOCUS STAYS ON THE MOVED ITEM, FOUND BY IDENTITY RATHER THAN BY INDEX ══
//
// This is the single behavioural fact every source in the explicit-move family states, and it
// is what makes consecutive moves possible: without it the second press moves whatever item
// happened to land under the old focus, so a learner pressing the same key twice moves two
// different items and the list scrambles under them.
//
// THE ITEM IS RE-FOUND BY ITS IDENTIFIER AFTER THE CALLER HAS APPLIED THE MOVE, NOT BY THE
// INDEX IT MOVED TO. The distinction is not fussiness. "The element at the new index" is only
// the moved item once the caller has re-rendered, and this module cannot know whether that
// happened synchronously — a Lit element schedules its update rather than performing it. An
// identifier is true in both worlds: before the re-render it finds the same element that is
// already focused, so the focus call is a no-op; after it, it finds the element the renderer
// kept for that key. Focusing by index would, in the asynchronous case, move focus onto the
// item the moved one displaced — the exact failure this rule exists to prevent, arriving
// through the fix for it.
//
// ══ CHOICE 3 — THE BOUNDARY REFUSES AND THE REFUSAL IS ANNOUNCED. IT DOES NOT WRAP ══
//
// THE ASYMMETRY WITH `A11Y-015` IS DELIBERATE AND IS STATED HERE SO THE NEXT READER DOES NOT
// FILE IT AS AN OVERSIGHT AND "FIX" IT BACK. `A11Y-015` requires arrow navigation in a
// single-answer selection to WRAP in both directions, and its rationale gives the reason:
// silently doing nothing at the end of a list gives a learner using a screen reader no signal
// that anything happened. That reason is honoured here in full — the refusal IS announced, so
// nothing is silent — and its mechanism is inverted, because the two operations are not the
// same operation:
//
//   * Wrapping a SELECTION moves the learner's attention. Nothing about the content changes,
//     and the worst case is that they arrive somewhere they did not expect and press the key
//     again.
//   * Wrapping a REORDER moves the learner's ANSWER. The first item pressed "up" would land
//     last, which is not a navigation that overshot — it is the most destructive single edit
//     available in this widget, produced by the key a learner presses when they have already
//     arrived where they were going. There is no undo in this widget, and the learner who
//     triggers it is by construction the one who could not see it happen.
//
// So the asymmetry is not an inconsistency between two requirements; it is the same principle
// (never silent) applied to two operations whose consequences differ, which is precisely what
// `A11Y-015`'s own rationale is reasoning about when it says the ends of a list are where two
// implementations of one specification quietly diverge.
//
// THERE IS NO MODULAR ARITHMETIC ANYWHERE IN THIS FILE, and that absence is checked rather
// than trusted: `%` over the arrangement length is the one-character form of wrapping, and it
// is the form a later simplification arrives as.
//
// ══ CHOICE 4 — THERE IS NO MODAL LIFT STATE. NO PICK-UP, NO DROP, NO CANCEL ══
//
// The contested family — activate to lift, move the lifted item, activate to drop, escape to
// cancel — is REJECTED, and the rejection is recorded here with its reasons so it is not
// re-litigated by somebody who has read one library's documentation:
//
//   1. THE FAMILY CANNOT AGREE WITH ITSELF ABOUT THE MOVEMENT KEY. dnd-kit moves a lifted item
//      with the arrow keys. React Aria moves between valid drop targets with Tab and hides
//      everything else from assistive technology for the duration. Those are not two spellings
//      of one behaviour; a learner who has learned either is lost in the other.
//   2. IT CREATES THREE SURFACES THE EXPLICIT-MOVE MODEL SIMPLY DOES NOT HAVE: a cancel
//      affordance, a modal announcement ("lifted", "dropped", "cancelled") that must be
//      sequenced against the move announcements, and an answer to "what happens if focus
//      leaves mid-lift" — which has no good answer, because both available ones (silently drop
//      it here, silently put it back) change the learner's answer without telling them.
//   3. A MODAL KEYBOARD STATE IS WHERE A KEYBOARD TRAP GETS BUILT, and WCAG 2.1.2 is Level A
//      and IS in this project's gate. Having no mode means there is no state to be trapped in,
//      so 2.1.2 is satisfied by construction here rather than by testing for its absence.
//   4. A KEY SEQUENCE IS NOT A POINTER CONTROL, so the family cannot reach Choice 1's property
//      at all without growing a second mechanism beside it — two implementations of one
//      operation, which is the divergence Choice 1 exists to prevent.
//
// ══ CHOICE 5 — ONE ANNOUNCEMENT PER OPERATION, ONE CALL, AND THE WORDS ARE NOT THIS FILE'S ══
//
// `A11Y-007` forbids the host writing two announcements into the live region in the same task,
// and its rationale is why: two mutations within one task are ONE mutation as far as the
// accessibility tree is concerned, so the first is not delayed — it is never spoken. A module
// that announced "moved up" and then "position 2 of 5" would reliably say only the second.
// Every path below therefore calls `announce` exactly ONCE per operation, with one composed
// string, or not at all.
//
// `A11Y-008` puts the focus move first, so the move is applied and focus restored BEFORE the
// announcement is enqueued. The reverse order loses the announcement — moving focus interrupts
// speech in progress, so the text is cut off by the accessible name of whatever just received
// focus.
//
// `A11Y-009` makes coalescing the HOST's permission, because the host is the only party that
// can see the whole queue. SO THERE IS NO WIDGET-SIDE DEBOUNCE HERE AND THERE MUST NEVER BE
// ONE. A widget that rate-limited its own announcements would be guessing about a queue it
// cannot see, and it would drop the one announcement the host was about to deliver.
//
// AND THE WORDS COME FROM THE CALLER, NOT FROM HERE, WHICH IS A DELIBERATE DEPARTURE FROM THE
// BUILD PLAN'S LITERAL WORDING AND IS RECORDED AS ONE. That plan said to "compose a single string
// naming the item and its new position", and the research sketch it comes from writes that
// string in English — "Berlin, moved to position 2 of 5". Taken literally that would put a
// hardcoded English sentence inside a widget module, which `04-UI-SPEC.md` forbids in as many
// words ("never a hardcoded English fallback") and which `A11Y-010` makes incoherent anyway,
// since the content language is the host's to supply and this module is handed no locale. The
// property the plan is actually after — ONE announcement, ONE call, composed once — is kept
// exactly: this module builds the DESCRIPTOR, hands it to a `describeMove` formatter the
// caller supplies from its own catalog, and passes the single string that comes back to
// `announce` once. The module owns WHEN and HOW OFTEN; the caller owns WHAT IT SAYS.
//
// ══ CHOICE 6 — THE KEYS, WHICH ARE A CHOICE, AND WHICH NOTHING DOWNSTREAM MAY PIN ══
//
// THE BEHAVIOUR IS WHAT CONFORMS. THE TECHNIQUE IS NOT NORMATIVE. §5's preamble specifies the
// keyboard model as behaviour — what a learner presses and what happens — and explicitly not
// as an implementation, and `A11Y-013`'s rationale names the roving tab index as ONE WAY to
// reach its behaviour. `keys-single.js` states the consequence verbatim: a
// conformance assertion that pinned the technique would fail a correct widget. This module
// happens to choose the modifier-qualified vertical arrows; NOTHING DOWNSTREAM MAY ASSERT THAT
// IT DID, and the normative text must not name a key.
//
// Given that, here is why these keys and not the others:
//
//   * UNMODIFIED ARROWS WERE REJECTED. In a list of independently focusable controls the
//     unmodified directional keys belong to the browser and to the learner's assistive
//     technology, which use them for reading navigation. `A11Y-018` says exactly that, and
//     although its scope is a multiple-answer selection rather than this widget, its REASON
//     transfers unchanged — and a reorder list is worse than the case it was written for,
//     because here the intercepted key does not merely fail to navigate, it EDITS THE
//     LEARNER'S ANSWER. A learner reading the list with their screen reader's own navigation
//     would rearrange it by reading it.
//   * THE MODIFIER IS THE ONE W3C'S OWN CLOSEST ARTEFACT USES. The APG's rearrangeable-listbox
//     example moves an option with the alternate modifier plus a vertical arrow and keeps
//     focus on the moved option so consecutive moves are possible. It is an example rather
//     than a pattern, which is the whole finding above — but it is the only artefact with any
//     W3C provenance at all, and diverging from it would need a better reason than taste.
//   * THE HORIZONTAL ARROWS ARE DELIBERATELY NOT CLAIMED, EVEN WITH THE MODIFIER. The
//     alternate modifier with the horizontal arrows is the browser's own history navigation
//     (back and forward) on two of the three engines this project supports. Claiming it would
//     mean a learner who pressed it either lost the page or did not, depending on which engine
//     they were using — the worst available outcome, because it is correct in testing and
//     destructive in the field. A vertical list is moved with vertical keys in any case.
//   * THE EXTREMITY KEYS ARE NOT CLAIMED EITHER, AND THAT IS A SCOPE DECISION RATHER THAN AN
//     OMISSION. "Move to first" and "move to last" are a different operation with their own
//     boundary question (what does "move to first" do to the item already there?), and
//     `A11Y-016` and `A11Y-017` have already bound those two keys to a meaning inside a
//     selection. A second meaning for them, in a widget the learner reaches by the same Tab
//     key, is two patterns hiding inside one. If the operation is wanted it is a normative
//     addition with its own argument, not a row added to the map below.
//   * A CHORD CARRYING THE PLATFORM MODIFIER OR THE CONTROL MODIFIER IS NOT THIS MODULE'S AND
//     IS EXPLICITLY LET THROUGH, on the same rule both sibling modules state: those
//     combinations belong to the platform and to the learner's assistive technology. The
//     shift modifier is let through too — it is the platform's selection-extension idiom, and
//     a widget that answered to it would be answering a question about text.
//
// THE ASYMMETRY WITH THE SIBLINGS IS THAT THEY REFUSE EVERY CHORD AND THIS MODULE REQUIRES
// ONE, AND IT IS STATED RATHER THAN LEFT TO LOOK LIKE A COPYING ERROR. Both MCQ modules return
// early on any modifier, because the keys they answer to are unmodified keys and a chord over
// one of them is a different key that belongs to somebody else. This module inverts that: the
// UNMODIFIED key is the one that belongs to somebody else, so the modifier is what
// tells "move this item" and "read the next line" apart. Same rule, opposite conclusion,
// because the underlying key has the opposite owner.
//
// ── CORRECTION TO CHOICE 6: TWO OF THE CLAIMS ABOVE WERE DOCUMENTARY, WERE MEASURED, AND ARE
//    FALSE. THE CHOICES THEY SUPPORTED STAND; THEIR STATED REASONS DO NOT. ──
//
// The bullets above are left exactly as they were written, because they are the record of what
// this module believed when it was built and of what the specification checkpoint was shown. What
// follows is what was measured afterwards. A later run measured both claims on Playwright 1.62.1
// against chromium 151.0.7922.34, firefox 153.0 and webkit 26.5, on darwin. **Neither claim
// had ever been measured when it was written. Both are wrong.**
//
//   1. "THE ALTERNATE MODIFIER WITH THE HORIZONTAL ARROWS IS THE BROWSER'S OWN HISTORY
//      NAVIGATION ON TWO OF THE THREE ENGINES" IS FALSE. It is history navigation on **zero of
//      the three**. From a page with history behind it the chord navigated nothing on any
//      engine: it reached the page uncancelled and did nothing at all — no navigation, no
//      scroll, no focus change.
//
//      The claim is a PLATFORM binding miscategorised as an ENGINE fact. The alternate
//      modifier with a horizontal arrow is the Windows and Linux history binding; the macOS
//      binding is the platform modifier, which this module already lets through on its
//      `metaKey` early return. So the sentence is not merely imprecise about a count — it is
//      wrong about what kind of thing it is describing, and restating it as an engine property
//      anywhere downstream would put a false sentence into a specification.
//
//      **THE REJECTION OF THE HORIZONTAL PAIR REMAINS CORRECT AND IS NOT REOPENED HERE.** A
//      vertical list is moved with vertical keys, which the bullet already gives as an
//      independent reason, and the Windows and Linux collision is real for the learners on
//      those platforms even though it is not an engine property. Only the stated reason was
//      false.
//
//   2. THE VERTICAL PAIR IS NOT UNCLAIMED, WHICH THE PARAGRAPH ABOVE QUIETLY ASSUMES WHEN IT
//      SAYS THE MODIFIER IS WHAT DISTINGUISHES THIS MODULE'S CHORD FROM SOMEBODY ELSE'S KEY.
//      The modified vertical arrows are claimed IDENTICALLY ON ALL THREE ENGINES as the macOS
//      page-scroll binding. Measured from a page scrolled to 1500px with a row focused:
//
//        | engine       | plain down | modified down | plain up | modified up |
//        |--------------|-----------:|--------------:|---------:|------------:|
//        | chromium 151 |     +40 px |    **+680 px**|   −40 px | **−680 px** |
//        | firefox 153  |     +48 px |    **+688 px**|   −48 px | **−688 px** |
//        | webkit 26.5  |     +40 px |    **+680 px**|   −40 px | **−680 px** |
//
//      **The modifier does not free the key. It upgrades a line scroll to a page scroll** —
//      roughly a viewport per press, on every engine. There is no unclaimed chord here to have
//      chosen; the choice was between colliding with one platform behaviour and colliding with
//      another.
//
// WHAT SURVIVES BOTH FALSIFICATIONS, AND IT IS THE THING THAT MATTERS: **the chord reaches the
// page and is cancellable.** That is engine-uniform, it was the replacement finding the
// measurement produced, and it is now normative as `A11Y-029` — the set of keyboard events a
// widget acts on within a learner-arranged list must be exactly the set whose default action it
// prevents there. This module satisfies it, and the reason the clause is written as an equality
// rather than as a permission is exactly the page-scroll measurement above: a widget that moved
// the item without cancelling would move the learner's item and leap the page a viewport in the
// same instant. A later run proved the property with an 18-chord set-equality sweep on all
// three engines, with the 16 chords this module does not claim serving as the anti-vacuity
// control in the same run and with no assertion naming a key.
//
// The corrected record also lives in `widgets/ordering/README.md`, which carried it first. This
// header did not, and a reader who reached for the module rather than the README met the false
// version for three waves. That is why the correction is here rather than only there.
//
// ══ CHOICE 7 — THIS MODULE WRITES NO TAB INDEX, AND THE ABSENCE IS THE ARGUMENT ══
//
// Both sibling modules write tab indices, because `A11Y-013` and `A11Y-014` fix the tab-order
// model for the patterns they implement and the guarantee belongs in one place. There is no
// such requirement for this pattern — that is the finding — so a tab-order model written here
// would be this module quietly ANSWERING the question the specification checkpoint exists to
// answer, in a file nobody would think to look in.
//
// What this module recommends to that checkpoint, stated as a recommendation and not performed
// as a fact: the independently-tabbable model of `A11Y-014` rather than the single-stop model
// of `A11Y-013`, reached by rendering items and their move controls as natively focusable
// controls so the tab order is the platform's. The reason is `A11Y-014`'s own — a learner must
// be able to reach the item they want directly rather than moving through the ones they do
// not, and in a reorder list "moving through" is the operation that edits the answer.
//
// ── RESOLUTION TO CHOICE 7: THE CHECKPOINT ANSWERED, AND IT ANSWERED NEITHER OPTION ──
//
// The specification checkpoint took the question and declined both models. `A11Y-023` fixes the
// obligation as **reachability and operability without a pointer gesture**, and its rationale
// says in as many words that this document fixes no tab-order model for the pattern and that
// the absence is a decision rather than an omission.
//
// The reason is a measurement rather than a preference, and it is why the recommendation above
// was not adopted. A later run measured one Tab from a cold load: it reaches `button.move` on
// chromium and firefox and **nothing at all on webkit**, where focus leaves the shadow root,
// because macOS excludes buttons from the default tab sequence unless the learner has enabled a
// system setting. Every control here is a button and the rows carry `tabindex="-1"`, so unlike
// the Short Answer there is no implicit-submission fallback. A requirement phrased as a stop
// count **would fail this widget on WebKit while passing the identical widget on the other
// two.** Whether a user agent puts a class of control in its default tab sequence is a
// user-agent property and not a widget's; "reachable and operable without a pointer gesture" is
// an obligation a widget can always meet, and it is what WCAG 2.1.1 requires.
//
// **The absence of a tab index in this module is therefore now correct rather than pending.**
// It is no longer an implementation choice made while a question was open — the question is
// closed, and it was closed by declining to fix a model. Nothing downstream may assert this
// module's tab order; `A11Y-023` is what a conformance assertion grades instead.
//
// ══ THIS MODULE IS A THIRD PATTERN AND MUST NEVER BECOME EITHER SELECTION MODULE'S ══
//
// It imports nothing from either sibling, shares no extracted helper with either selection
// module, and implements no selection: there is no activation key here, no chosen option, no
// `onActivate`. `A11Y-014`'s rationale names a single implementation serving two patterns as
// the tempting bug rather than as an optimisation, and the temptation is stronger with three
// than with two — three modules that each read a list, find the event's index in it and act on
// a key look like three copies of one function, right up until the shared version grows the
// condition that leaks. `test/keys-shape.test.js` asserts the non-convergence structurally,
// three ways, because the leak is invisible in review: on the day the helper is extracted all
// three modules still behave correctly, which is exactly why it gets extracted.
//
// ══ THE ITEMS ARE HANDED IN AND ARE NEVER LOOKED UP ══
//
// There is no query against the widget's own markup here and no traversal of any root. The
// caller owns the markup and this module owns the keyboard, which is what keeps the module
// testable against a bare stub with no browser at all and keeps the widget from depending on
// the shape of its own rendering.
//
// ══ WHAT IS NOT VERIFIED HERE, STATED SO IT IS NOT MISTAKEN FOR VERIFIED ══
//
// The engine-level claims in Choice 6 — which chords the three supported engines have already
// claimed — are read from platform documentation and are NOT measured here, because
// this module never touches an engine. They are owed a three-engine measurement in the
// Ordering's browser keyboard tests (`test/browser/keyboard.test.js`), asserted per engine with the
// reason named rather than skipped, on the precedent of the two engine-behaviour findings the
// MCQ and Short Answer plans recorded. This module imports nothing at all.

/**
 * Every key this module answers to, and how far it moves the item.
 *
 * THIS MAP IS THE IMPLEMENTATION, NOT A DESCRIPTION OF ONE. The listener consults it and does
 * nothing else, so `handledKeys` — derived from these same entries — cannot drift from what
 * the module actually handles. A key absent from this map is not this module's: no comparison
 * is made against it, no default is prevented, and the event continues to whoever it belongs
 * to untouched.
 *
 * THE KEYS ARE WRITTEN AS THE CHORD RATHER THAN AS THE BARE KEY NAME, and that is not
 * decoration. `handledKeys` is a public declaration of this module's surface, and a reader who
 * saw `ArrowUp` in it would reasonably conclude that the unmodified key had been taken —
 * which is the one thing Choice 6 exists to guarantee has NOT happened.
 *
 * The values are the number of positions the item travels, and both are one. A larger step is
 * a different operation, not a different value in this map — see Choice 6 on the extremity
 * keys.
 *
 * @type {ReadonlyMap<string, number>}
 */
const KEY_ACTIONS = new Map([
  ['Alt+ArrowUp', -1],
  ['Alt+ArrowDown', 1],
]);

/**
 * The set of chords this module handles, read from the map the listener consults.
 *
 * Exported so `test/keys-shape.test.js` can assert over the SET rather than over a count,
 * which is what makes that test fail in both directions — a movement chord disappearing leaves
 * a list a keyboard user cannot arrange, and a chord appearing that should not be here is a
 * key taken from somebody who owns it.
 *
 * @type {readonly string[]}
 */
export const handledKeys = Object.freeze([...KEY_ACTIONS.keys()]);

/**
 * Relocate one identifier within an arrangement, or refuse.
 *
 * The pure half of the operation: an array of identifiers in, a new array or `null` out, no
 * DOM, no announcement, no side effect of any kind. Exported so the boundary rule can be swept
 * exhaustively rather than sampled through a listener.
 *
 * REFUSAL AND DEFECT ARE DIFFERENT OUTCOMES AND ARE REPORTED DIFFERENTLY. `null` is a refusal:
 * a move the learner asked for that this widget will not perform, which the caller announces.
 * A `TypeError` is a defect in the caller, which nobody should announce to a learner. Folding
 * the second into the first would turn a programming mistake into a silent no-op that looks
 * exactly like the end of the list.
 *
 * A REMOVE-AND-INSERT RATHER THAN A SWAP OF TWO NEIGHBOURS. For a step of one the two produce
 * identical arrays, so this is a statement of intent rather than a behavioural difference: the
 * operation is "move THIS item", and a swap is only the same thing while the step stays one.
 * Written as a swap, a later step size would silently change the meaning of every call.
 *
 * @param {readonly string[]} order The arrangement, as identifiers.
 * @param {number} index Where the item is now.
 * @param {number} delta How far it should travel; negative moves it earlier.
 * @returns {string[] | null} The new arrangement, or `null` if the move is refused.
 */
export function moveItem(order, index, delta) {
  if (Array.isArray(order) === false) {
    throw new TypeError('moveItem: order must be an array of identifiers');
  }
  if (Number.isInteger(index) === false || Number.isInteger(delta) === false) {
    throw new TypeError('moveItem: index and delta must be integers');
  }
  // An index naming no item is refused rather than thrown on: the caller reads its items fresh
  // per event, and a list that emptied between the press and the read is a race rather than a
  // mistake.
  if (index < 0 || index >= order.length) return null;
  // A step of nothing is not a move. Refused here rather than allowed to produce an identical
  // array, because an identical array would still be announced and would still move focus — a
  // learner would be told something happened when nothing did.
  if (delta === 0) return null;

  const target = index + delta;
  // THE BOUNDARY. No wrap, no clamp — a refusal, which the caller announces. See Choice 3.
  if (target < 0 || target >= order.length) return null;

  const next = order.slice();
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  return next;
}

/**
 * The item an event came from, or `-1`.
 *
 * Identity first and containment second, because an item in a reorder list is a control with
 * content and its own move controls inside it, and the event's target is whichever part the
 * learner's key or pointer reached. Duck-typed rather than instance-checked so this module
 * runs against a bare stub outside a browser.
 *
 * @param {ReadonlyArray<{element?: unknown}>} items
 * @param {unknown} target
 * @returns {number}
 */
function indexOfTarget(items, target) {
  if (target === null || target === undefined) return -1;
  for (let index = 0; index < items.length; index += 1) {
    const element = items[index]?.element;
    if (element === target) return index;
    if (typeof element?.contains === 'function' && element.contains(target)) return index;
  }
  return -1;
}

/**
 * Normalise whatever the accessor returned into an ordered array.
 *
 * A caller mid-render may legitimately have nothing to give, and a question with no items is a
 * state the widget renders rather than an error it throws.
 *
 * @param {() => Iterable<object> | null | undefined} getItems
 * @returns {object[]}
 */
function readItems(getItems) {
  const supplied = getItems();
  return supplied === null || supplied === undefined ? [] : Array.from(supplied);
}

/**
 * Refuse an operation that cannot deliver what it exists to deliver.
 *
 * Checked at attach and again on a direct call rather than tolerated at press time. Without it
 * the module would take a chord away from the learner and deliver the result nowhere, or move
 * an item and tell nobody — both of which are defects that look like a working widget.
 *
 * @param {string} caller
 * @param {unknown} operation
 * @returns {{getItems: Function, onMove: Function, announce: Function, describeMove: Function}}
 */
function assertOperation(caller, operation) {
  const { getItems, onMove, announce, describeMove } = operation ?? {};
  if (typeof getItems !== 'function') {
    throw new TypeError(`${caller}: getItems must be a function`);
  }
  if (typeof onMove !== 'function') {
    throw new TypeError(`${caller}: onMove must be a function`);
  }
  if (typeof announce !== 'function') {
    throw new TypeError(`${caller}: announce must be a function`);
  }
  if (typeof describeMove !== 'function') {
    throw new TypeError(`${caller}: describeMove must be a function`);
  }
  return { getItems, onMove, announce, describeMove };
}

/**
 * Announce exactly once, in the caller's own words.
 *
 * The descriptor is handed to the caller's formatter and whatever comes back is passed to
 * `announce` unchanged and exactly once. The value is NOT inspected: this module refused a
 * missing formatter at attach, and judging a formatter's OUTPUT at press time would mean
 * choosing between two bad outcomes — swallowing it, which is the silence `A11Y-015`'s
 * rationale is about, or substituting text of this module's own, which is the hardcoded
 * English Choice 5 exists to keep out.
 *
 * @param {{announce: Function, describeMove: Function}} operation
 * @param {object} descriptor
 */
function announceOnce({ announce, describeMove }, descriptor) {
  announce(describeMove(descriptor));
}

/**
 * Perform a move: relocate the item, restore focus to it, and announce — or refuse and
 * announce the refusal.
 *
 * THIS IS THE OPERATION, AND IT IS THE EXPORTED UNIT OF THIS MODULE. The key listener below
 * calls it; the element's visible move controls call it directly on activation. One
 * implementation, so the keyboard path and the pointer path cannot drift. See Choice 1.
 *
 * The order of the three steps is `A11Y-008`'s and is not interchangeable: apply the move,
 * move focus, then announce. An announcement enqueued before the focus move is cut off
 * mid-word by the accessible name of whatever receives focus.
 *
 * @param {{
 *   getItems: () => Iterable<{id: string, element?: unknown}>,
 *   onMove: (order: string[], change: object) => void,
 *   announce: (text: unknown) => void,
 *   describeMove: (descriptor: object) => unknown,
 * }} operation
 * @param {number} index Where the item is now.
 * @param {number} delta How far it should travel; negative moves it earlier.
 * @param {((row: any) => any)} [focusHint] Optional. Given the moved item's row AFTER the
 *   caller re-rendered, returns the element inside it that should receive focus. The return is
 *   used only if the row contains it; anything else lands on the row, which is what every
 *   caller got before this parameter existed. See the comment at the focus restoration below
 *   for why the chord route wants the row and the control route does not.
 * @returns {boolean} Whether the arrangement changed.
 */
export function performMove(operation, index, delta, focusHint) {
  const resolved = assertOperation('performMove', operation);
  const items = readItems(resolved.getItems);
  const order = items.map((item) => item.id);
  const next = moveItem(order, index, delta);

  if (next === null) {
    // A REFUSAL IS ANNOUNCED, AND THAT IS THE WHOLE OF CHOICE 3'S DEBT TO `A11Y-015`. Focus
    // does not move, because the item did not move — it is already on the item the learner
    // asked to move, which is where they want it for their next press.
    announceOnce(resolved, {
      outcome: 'refused',
      item: items[index] ?? null,
      from: index,
      to: null,
      count: items.length,
      delta,
    });
    return false;
  }

  const moved = items[index];
  const descriptor = {
    outcome: 'moved',
    item: moved,
    from: index,
    to: next.indexOf(moved.id),
    count: next.length,
    delta,
  };

  resolved.onMove(next, descriptor);

  // FOUND BY IDENTIFIER RATHER THAN BY INDEX, RE-READ AFTER THE CALLER APPLIED THE MOVE. See
  // Choice 2 — an index is only the moved item once the caller has re-rendered, and this
  // module cannot know whether that has happened yet.
  const after = readItems(resolved.getItems);
  const restored = after.find((item) => item.id === moved.id);
  const row = restored?.element ?? null;

  // ── WHERE INSIDE THE ITEM, WHICH IS THE CALLER'S TO SAY AND THE MODULE'S TO ENFORCE ──
  //
  // `A11Y-025` requires focus to remain WITHIN the item that moved, and the row satisfies that
  // from either route. It is nonetheless the wrong landing for one of them. On the chord route
  // focus was on the row to begin with and the row is exactly where the learner wants it for
  // their next press. On the CONTROL route it is not: a learner who tabbed to "Move later" and
  // pressed Enter has their focus taken off the button and put on the row, which has
  // `tabindex="-1"` and answers nothing — so a second Enter does nothing, and moving an item
  // two places means tabbing back into the row's controls after every single move. The list
  // becomes unusable through the very controls `A11Y-024` requires it to expose, and the
  // announcement says nothing about focus having been relocated.
  //
  // THE HINT IS A FUNCTION AND NOT AN INDEX, BECAUSE THIS MODULE MUST NOT KNOW THE MARKUP. It
  // is handed the re-found row and returns the element inside it that should receive focus;
  // the caller owns the query because the caller rendered the row. `keys-single.js`
  // states the general form of this split and Choice 5 states it for the announcement: the
  // module owns WHEN, the caller owns WHAT.
  //
  // AND THE GUARANTEE STAYS THE MODULE'S. Whatever the hint returns is accepted only if the row
  // contains it. A caller that returned something outside the moved item — a stale node from
  // before the re-render, a control in the neighbour it displaced — would break `A11Y-025`
  // silently, in the direction the requirement exists to forbid, so the containment is checked
  // here rather than trusted. Anything else falls back to the row, which is the behaviour every
  // caller had before the hint existed.
  const hinted = typeof focusHint === 'function' ? focusHint(row) : null;
  const landing =
    hinted !== null &&
    hinted !== undefined &&
    typeof row?.contains === 'function' &&
    row.contains(hinted)
      ? hinted
      : row;
  if (typeof landing?.focus === 'function') landing.focus();

  announceOnce(resolved, descriptor);
  return true;
}

/**
 * Attach the reorder keyboard pattern to a list.
 *
 * One delegated listener, on one event type. `keyup` and `keypress` are deliberately not
 * listened for: a second listener would carry the same chords past every assertion written
 * against the first, and a move performed twice per press is a move the learner did not ask
 * for.
 *
 * NOTHING IS FOCUSED HERE AND NO TAB INDEX IS WRITTEN. The widget never moves focus on its own
 * initiative, and the tab-order model is not this module's to decide — see Choice 7.
 *
 * @param {EventTarget} group The element the items live in; one listener is delegated here.
 * @param {() => Iterable<{id: string, element?: unknown}>} getItems The arrangement, read
 *   fresh per event, in its current order.
 * @param {{
 *   onMove: (order: string[], change: object) => void,
 *   announce: (text: unknown) => void,
 *   describeMove: (descriptor: object) => unknown,
 * }} handlers
 * @returns {() => void} Detach.
 */
export function attachReorderKeys(group, getItems, handlers = {}) {
  if (typeof group?.addEventListener !== 'function') {
    throw new TypeError('attachReorderKeys: group must be an event target');
  }
  const operation = assertOperation('attachReorderKeys', { ...handlers, getItems });

  /**
   * @param {KeyboardEvent} event
   */
  function onKeyDown(event) {
    // THE PLATFORM'S AND THE ASSISTIVE TECHNOLOGY'S COMBINATIONS LEAVE HERE UNTOUCHED, having
    // been compared and nothing more. No default prevented, no propagation stopped.
    if (event.ctrlKey === true || event.metaKey === true || event.shiftKey === true) return;
    // AND SO DOES EVERY UNMODIFIED KEY. This early return is the whole of Choice 6 as far as
    // the running code is concerned: without the modifier, the reading-navigation keys reach
    // the learner's assistive technology exactly as they would if this module did not exist.
    if (event.altKey !== true) return;

    const delta = KEY_ACTIONS.get(`Alt+${event.key}`);
    if (delta === undefined) return;

    const items = readItems(operation.getItems);
    const from = indexOfTarget(items, event.target);
    if (from === -1) return;

    event.preventDefault();
    performMove(operation, from, delta);
  }

  group.addEventListener('keydown', onKeyDown);

  return function detachReorderKeys() {
    group.removeEventListener('keydown', onKeyDown);
  };
}
