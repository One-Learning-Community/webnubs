// The reference Ordering widget's module: the three exports a host resolves and the element a
// learner rearranges.
//
// Everything that is protocol rather than this widget (the host connection, the host-set
// properties, the empty and error notices, the root wrapper with language, direction and
// preferences, saving and restoring, the call lifetime, telemetry plumbing and `focus()`) is the
// base class's: `WebNubsElement` from `@webnubs/widget-base/lit`. What is here is the list: the
// rows, the move controls, the submit and the score.
//
// Lit, `@webnubs/widget-base` and `@webnubs/markdown` are host-provided (MODULE-001): imported
// by the specifiers a host maps, never bundled. `@webnubs/markdown-dom` is bundled.
//
// WHAT THIS WIDGET IS FOR, IN THIS PROJECT'S TERMS. It is the first widget here whose SCORE IS
// A DISTANCE rather than a count, and the first whose telemetry `response` is a LIST rather
// than a value. Every widget before it emitted one thing the learner picked — an option id, a
// card id, a scale point, a typed sentence. This one emits the whole arrangement, in order, as
// an array, and `TELEMETRY-009`'s `ordering` kind and the SCORM 1.2 adapter's `sequencing`
// projection had never been reached by anything in this repository before this file existed.
//
// ══ THIS ELEMENT IMPLEMENTS NONE OF THE THREE THINGS IT DOES ══
//
// The move is `@webnubs/widget-base/keys-reorder`'s. The score is `./score.js`'s. The stored arrangement is
// `./state.js`'s. This file renders, wires and reports, and that division is the reason the
// package was built in three plans rather than one: each of those modules carries an argument
// about a decision that has nothing to do with rendering, and each is swept exhaustively by a
// test that never opens a browser.
//
// A SECOND COPY OF ANY OF THEM HERE WOULD BE CAUGHT BY NO BEHAVIOURAL TEST, WHICH IS WHY THE
// PROHIBITION IS STRUCTURAL RATHER THAN A NOTE. Two implementations of inversion counting agree
// on the day the second one is written; they go on agreeing until somebody changes one of them,
// and at that moment the widget and its own test suite disagree about what a learner scored with
// nothing anywhere reporting a fault. A scan of the comment-stripped source of this
// file for inversion counting, for a normalising division and for any encode or decode of a
// state record, and there are none.
//
// ══ WHAT IS ABSENT, STATED SO THE ABSENCES ARE NOT READ AS OVERSIGHTS ══
//
// THIS MODULE REGISTERS NOTHING. There is no element registration in it and there must not be.
// `MODULE-019` makes the resolved tag name host-determined — a host appends a discriminator
// derived from the pinned module URL — so a module that registered itself would both take a
// name that is not its to take and make the host's discriminator unreachable. What is exported
// below is a SUGGESTION.
//
// THE SHADOW ROOT IS OPEN, AND IT IS NEVER RE-DECLARED HERE. The base states the mode
// explicitly (`MODULE-020`) because axe-core cannot traverse a closed root at all — so a closed
// one does not merely fail the automated accessibility tier, it makes the tier structurally
// impossible to run, and a requirement that cannot be evaluated reports `cantTell` rather than a
// violation. Restating the option, even at the same value, would put a second place for it to be
// changed from.
//
// NO LIVE REGION IS CREATED HERE AND NONE MAY BE (`A11Y-005`), including through a role that
// carries implicit live semantics. The host owns the single page-wide region and the
// announcement service is how a widget reaches it.
//
//   THAT PROHIBITION IS WRITTEN IN THIS FILE BECAUSE THIS IS THE FILE IT WOULD BE VIOLATED IN,
//   AND ON THIS WIDGET IT IS THE SHARPEST IT HAS BEEN IN THE LINE. The thing that would violate
//   it — a region beside the list carrying "Moved Boil the water to position 2 of 5" — is not an
//   incidental announcement here. It is the PRIMARY FEEDBACK for the PRIMARY OPERATION: a
//   reorder produces no verdict, no selection mark and no colour change, so the announcement is
//   most of what a learner who cannot see the list is given. A status region next to the items is
//   the first thing anybody implementing that reaches for, it is four lines, and it works
//   perfectly in a manual test on the page it was written on.
//
//   It is a conformance violation all the same. Two live regions on one page is two readers
//   racing to speak with no rule for which wins, and the one the host owns is the one that can
//   sequence a move announcement against a focus change (`A11Y-008`) and against every other
//   widget on the page (`A11Y-006`). A region inside this shadow root is a region the host
//   cannot see, so it cannot be sequenced against anything.
//
//   THE ABSENCE IS ASSERTED TWO WAYS THAT DO NOT OVERLAP, AND DELETING EITHER LOSES SOMETHING. A
//   DOM query over the rendered tree after several moves and a submission lives in
//   `test/browser/notices.test.js`; a scan of this file's comment-stripped source lives in
//   `test/no-live-region.test.js`. A scan is defeated by a region
//   composed from a variable, added in an `updated` hook, or set through an attribute setter; a
//   query cannot see a region that only appears on a code path no test happens to drive.
//
// NO PREFERENCE IS READ FROM THIS WIDGET'S ENVIRONMENT: not reduced motion, not contrast, not
// the document's language. `A11Y-011` puts that obligation on the host and `A11Y-012` forbids
// the widget doing it, because in an embedded deployment the widget's environment is not the
// learner's environment — a list inside an LMS frame would be reading the LMS's chrome rather
// than the person arranging it. All of them arrive as pushed properties and are applied as
// custom-property values inside this widget's own root, which is what makes a pushed preference
// and a platform token indistinguishable at the point of use.
//
// NO MARKUP STRING IS FORMED AT ANY POINT. The author's prompt is parsed to a tree and rendered
// to DOM nodes through the closed-set renderer in `@webnubs/markdown-dom`, built once and held by
// `this.memo`; the forms that would break that
// are enumerated once, in `packages/eslint-config`'s ban list, which lints this package and
// ships to third parties as an installable rule. An item's LABEL is not parsed at all — it is a
// Lit text binding, and the form schema's own comment on that field says why it is not a
// Markdown field.
//
// NO DISPLAY-STRING LITERAL APPEARS BELOW. Every string a learner reads resolves through the
// catalog, and this is the widget where a literal is likeliest to be added by accident, because
// it is the widget with the most chrome: four strings for the move controls alone, and each of
// them is the ACCESSIBLE NAME OF A CONTROL THE WHOLE WIDGET IS OPERATED THROUGH. A hardcoded
// "Move up" is a widget nobody can translate without a build.
//
// NO DRAG MECHANISM, AND THE ABSENCE IS THE DESIGN RATHER THAN AN UNFINISHED FEATURE. There is
// no `dragstart`, no drop target, and no ARIA drag property — the two ARIA ones were deprecated
// in ARIA 1.1 with no successor shipped, and the HTML drag API is pointer-only and answers no
// keyboard question at all. A widget that acquired one would look more capable and be less so,
// because the capability it appeared to gain is unavailable to every learner using a keyboard, a
// switch or a touch screen. A scan in the tests covers all of them.
//
// No decorators, no TypeScript, no class field that needs a transform. `static properties` in
// plain JS, exactly as `@webnubs/widget-base`'s own base class does it and for the same reason: a
// decorator here would make this repository's `experimentalDecorators` and
// `useDefineForClassFields` settings a de facto prerequisite for copying this file, which would
// make our toolchain a dependency of conformance. A vanilla implementer is the whole thesis, and
// this file is the fifth worked example they read.
//
// No dynamic import anywhere in this package. It emits a code-split chunk referenced by a
// RELATIVE specifier, relative specifiers do not resolve from a blob URL (a measured corollary,
// recorded in the viewer's own tests), and the widget therefore renders in development and goes blank in a real
// deployment.
//
// ══ ONE THING THIS REVISION RENDERS WITH NO STYLE RULE BEHIND IT, RECORDED RATHER THAN LEFT ══
//
// `./styles.css` LANDED ONE PLAN BEFORE THIS ONE AND DECLARES NO RULE FOR A SUBMIT CONTROL OR FOR
// A CONFIRMATION. Its header states the accent list is closed at "the focus ring, and nothing
// else in this widget", and the class contract it assumes is fourteen
// names, none of them a submit control. That was written for a widget with no commit action, and
// this plan's element has one: `TELEMETRY-013` needs a moment at which the result of record is
// final, and a reorder has no such moment of its own.
//
// So `.submit` and `.recorded` are rendered here with no declaration in the stylesheet, and the
// alternative — giving the submit control the `.move` class so it inherits a control's chrome —
// is REFUSED rather than overlooked: a control whose class says it is a move control is a lie
// the next reader of the stylesheet has to unpick, and it would take the 44px minimum sizing
// meant for the smallest targets on the page. Both elements are native, both are in the
// platform's tab order, both carry a published part name a host can reach with `::part`, and the
// confirmation is a paragraph that inherits the root's own colour and type. What they do not have
// is this design system's chrome. A `.submit` rule is owed to a plan that owns `src/styles.css`,
// and this file is where the debt is recorded because this is the file that incurred it.

import { html, nothing, unsafeCSS } from 'lit';
import { block } from '@webnubs/markdown-dom';
import { preferenceStyleSheet } from '@webnubs/widget-base';
import { WebNubsElement, icon } from '@webnubs/widget-base/lit';
import { dismissTips, uiStyleSheet } from '@webnubs/widget-base/ui';
import { readOwn } from '@webnubs/widget-base/state';
import en from './messages/en.json' with { type: 'json' };
import { attachReorderKeys, performMove } from '@webnubs/widget-base/keys-reorder';
import { scoreArrangement } from './score.js';
import { decodeState, encodeStateValue } from './state.js';
import STYLES from './styles.css?inline';

const styles = unsafeCSS(STYLES);

/**
 * The tag name this module suggests to a host (MODULE-011, MODULE-012).
 *
 * THE `webnubs-` PREFIX IS RESERVED TO THIS PROJECT (MODULE-013) and this widget is published by
 * it. A third party copying this file must change the PREFIX and not merely the noun —
 * `acme-ordering`, not `webnubs-sequence`. MODULE-012 requires a vendor prefix and this one is
 * not available to borrow.
 *
 * MODULE-019 is why nothing may depend on the name a host ends up registering: the resolved tag
 * name is host-determined and content, style selectors and conformance assertions must never
 * reference it. What is exported here is a SUGGESTION.
 */
export const suggestedTagName = 'webnubs-ordering';

/**
 * The host services this widget calls (CHANNEL-007, CHANNEL-008).
 *
 * WRITTEN ONCE AND USED IN BOTH PLACES, which is the idiom `WebNubsElement`'s own docstring
 * instructs. There are two declarations and they are not interchangeable: CHANNEL-007 makes THIS
 * frozen module export the normative one — the array an administrator reads when approving an
 * install, a registry publishes, and the conformance suite grades — while `WidgetClass.capabilities`
 * is the base class's copy, used to build the connect request. Assigning one to the other is what
 * keeps them from drifting, because there is only one array.
 *
 * Frozen, and readable WITHOUT INSTANTIATING THE ELEMENT. That is the property the install-time
 * review rests on: a widget that never calls connect, or that lies at connect time, is still
 * refused on the strength of what this module says about itself before any of its code has run.
 *
 * THE SAME FOUR THE OTHER WIDGETS DECLARE, AND ALL FOUR ARE EXERCISED BY THIS REVISION rather
 * than declared a plan ahead of the code that calls them:
 *
 * - `readState` and `writeState` — a learner who arranges eight steps, leaves the page and comes
 *   back finds their arrangement rather than the starting one. On this widget that is worth more
 *   than on any earlier one: a rating is one click to redo and an arrangement is up to n(n−1)/2
 *   moves, so an unsaved reorder is the largest single loss of learner work in the line.
 * - `recordEvent` — the neutral telemetry stream a real adapter derives the response from. The
 *   widget emits protocol events and knows nothing about SCORM.
 * - `announce` — every move and every refusal reaching a screen-reader user. `A11Y-005` forbids
 *   the widget creating a live region of its own, so the host's is the only channel, and this is
 *   the widget where the channel carries the interaction rather than a footnote to it.
 *
 * Two members of the closed service surface are deliberately absent: preferences are pushed to a
 * widget and `focus()` is mandatory under FOCUS-001, so neither is declinable by a widget or
 * refusable by a host, and listing them would suggest otherwise.
 */
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

/**
 * The `itemKind` this widget reports (TELEMETRY-009).
 *
 * NAMED RATHER THAN WRITTEN AT THE EMISSION SITE, because it is the value the whole phase's third
 * unexercised adapter branch turns on: `packages/telemetry-scorm12`'s `ITEM_KIND_TO_TYPE` maps it
 * to the target's `sequencing` interaction type, and nothing in this repository had ever produced
 * it. A constant is what lets a test name the thing under test rather than a string that happens
 * to appear twice.
 */
const ITEM_KIND = 'ordering';

/**
 * The `itemId` of the one item this widget reports (TELEMETRY-008).
 *
 * FIXED, NOT AUTHORED. The requirement is an identifier of the item WITHIN the widget, and an
 * ordering question is one item. A host tells one question from another by the placement it
 * already knows, so asking the author to invent a name here bought nothing.
 */
const ITEM_ID = 'question';

/**
 * The smallest number of items that is an ordering.
 *
 * NAMED HERE AND ALSO DECLARED IN THE FORM SCHEMA, and the duplication is deliberate. The
 * schema's `minItems` stops an author at the point where somebody can fix it; this constant is
 * what the RENDERER does about content that reached it anyway, by a route that never passed an
 * install gate — a studio preview mid-edit, a host that assigns a configuration it built itself,
 * a fixture, a migration in flight. They are two enforcement points for one rule and neither
 * implies the other.
 *
 * It is also the boundary `./score.js`'s degenerate branch is written against: below two items
 * the maximum-inversion count is zero and the score would be a quotient of nothing.
 */
const MINIMUM_ITEMS = 2;

/**
 * The schemes an address may carry before this widget will emit it (TEXT-009, TEXT-010).
 *
 * MEMBERSHIP OF THE FULLY DECODED SCHEME, NEVER A SEARCH FOR A FORBIDDEN ONE. A denylist of
 * schemes is a list somebody has to keep complete; a two-member allowlist is complete by
 * construction.
 *
 * This widget has no asset field, so the only address that can reach the policy is a link an
 * author wrote inside the prompt. That is a small surface and it is not a reason to omit the
 * policy: a prompt is a block Markdown field, block Markdown has links, and a renderer handed no
 * URL policy applies none.
 */
const PERMITTED_SCHEMES = new Set(['https:', 'http:']);

/**
 * Whether an address may be emitted (TEXT-009, TEXT-010, TEXT-011).
 *
 * The platform URL parser does the decoding and the case normalisation the requirement asks for,
 * and it is used rather than a hand-written scheme extractor for exactly that reason. A value it
 * cannot parse is refused: the one thing known about it is that it is not a URL with a permitted
 * scheme.
 *
 * A relative reference is refused here too, and that is a decision rather than an omission.
 * `TEXT-009` resolves one against the content's asset base; a widget rendering standalone has no
 * asset base to resolve against, so emitting the reference unresolved would produce an address
 * relative to whatever page the widget happens to be on.
 *
 * @param {string} url
 * @returns {boolean}
 */
function isPermittedUrl(url) {
  if (typeof url !== 'string') return false;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return PERMITTED_SCHEMES.has(parsed.protocol.toLowerCase());
}

/**
 * The configuration's items, as an array, without trusting the configuration to have one.
 *
 * The host checked the settings when it accepted the content (FORM-055), so the guard is a belt
 * rather than the check — but it is the guard that keeps a render from throwing on a
 * configuration that reached the page some other way.
 *
 * @param {unknown} config
 * @returns {unknown[]}
 */
function itemsOf(config) {
  const items = readOwn(config, 'items');
  return Array.isArray(items) ? items : [];
}

/**
 * The TARGET order: the item identifiers as the author declared them.
 *
 * THE DECLARED ORDER IS THE ANSWER KEY, which is this widget's defining shape and is argued in
 * the form schema's own comment on that field. There is no separate key field to read, and there
 * must not be one: two statements of one fact is a widget that has to choose which of the
 * author's two answers to grade against on the day they disagree.
 *
 * A MEMBER THAT IS NOT A STRING IS NOT AN IDENTIFIER, AND IS DROPPED RATHER THAN COERCED. This
 * used to map `String(readOwn(item, 'id'))` over the list, so an item missing an `id` became the
 * seven-character string "undefined" and then behaved as a real identifier for the rest of the
 * run: two such items collided on it, the scorer treated them as one, and `labelFor` rendered
 * one of them for both rows. Every one of those failures is silent.
 *
 * `./score.js`'s `indexTarget` already filters exactly this way and states the same reason, so
 * this is the two halves of one rule agreeing rather than a new rule. What the drop costs is
 * that a malformed item shortens the target order rather than corrupting it — a shorter list
 * scores the items that ARE identifiable and says nothing about the one that is not, where the
 * coercion scored a phantom. The route is gated by `isValidConfig` in any case, which now also
 * refuses a list whose identifiers repeat; this is the belt beneath it.
 *
 * @param {unknown} config
 * @returns {string[]}
 */
function targetOrder(config) {
  return itemsOf(config)
    .map((item) => readOwn(item, 'id'))
    .filter((id) => typeof id === 'string');
}

/**
 * Whether the configuration offers too few items to be an ordering.
 *
 * CHECKED BEFORE ITS OTHER RULES, on the Rating's precedence reasoning: too few items is a
 * schema violation with a SPECIFIC message, and letting the generic error notice claim it would
 * throw that specificity away. An author who published a one-item list and an author who
 * published a malformed document have made different mistakes and need different sentences.
 *
 * AND THE SHAPE IS CHECKED BEFORE THE LENGTH, WHICH IS THE RATING'S OWN CORRECTION TRANSCRIBED
 * RATHER THAN REDISCOVERED. Asking only for a length, over an accessor that returns an empty
 * array for anything that is not one, makes `items: 'not an array'` measure as zero items and
 * claim the specific notice — so the author of a genuinely malformed document is told they
 * "published without enough things to arrange" and goes off to add items to a file whose real
 * fault is that it is not a question at all. The precedence argument exists to stop the generic
 * message swallowing a specific one, and that reading runs it backwards.
 *
 * So the branch claims only the two cases it can honestly describe: `items` ABSENT, and `items`
 * present AS A LIST that is too short. Every other shape is a packaging fault and belongs to the
 * error notice.
 *
 * @param {unknown} config
 * @returns {boolean}
 */
function hasTooFewItems(config) {
  const items = readOwn(config, 'items');
  if (items === undefined || items === null) return true;
  return Array.isArray(items) && items.length < MINIMUM_ITEMS;
}

/**
 * Whether two items in the authored list share an identifier.
 *
 * ── WHY THIS IS WIDGET CODE AND NOT A SCHEMA KEYWORD ──
 *
 * `uniqueItems` compares WHOLE OBJECTS, so `{id: 'a', label: 'One'}` and `{id: 'a', label:
 * 'Two'}` are distinct to it and the document validates. JSON Schema 2020-12 has no
 * uniqueness-by-property keyword at all, and the two ways round it are both closed here:
 * `pattern` cannot express it either, and `FORM-041` forbids `pattern` in a form schema
 * regardless — its own remedy names this place, "enforce the constraint in the widget's own
 * code, where it is reviewed as code". Adding a fifth constraint checker to
 * `@webnubs/content-validate` is the other route, and that package's header states in capitals
 * that a fifth checker is a SPECIFICATION MINOR rather than an edit to it, so it is a decision
 * to be taken deliberately and not a fix to be slipped in here.
 *
 * ── WHY IT REFUSES TO RENDER RATHER THAN COPING ──
 *
 * Every module downstream assumes uniqueness and each breaks differently, all of it silent to
 * the author. Measured on the shipped modules:
 *
 *   `decodeState(encodeStateValue(['b','a','a']), ['a','a','b'])`
 *     → `{discarded: true, reason: 'duplicate-item'}`
 *   `scoreArrangement(['a','a','b'], ['a','a','b'])`
 *     → `1`, having silently collapsed two items into one
 *
 * The first is the one that decides the question. A learner's saved arrangement is discarded on
 * EVERY restore, so their work never survives a reload — and the reason reported is
 * `duplicate-item`, which `src/state.js` documents as "a statement about the record alone
 * [that] does not depend on the content at all". So the operator is sent to look for a corrupt
 * record while the fault is in the author's list, which is the misattribution that makes this
 * unfindable rather than merely broken. `labelFor` also renders the first match's label for
 * both rows, and `keys-reorder.js` reports the wrong `to` position — which is the number read
 * out to a screen reader.
 *
 * Refusing here restores the codec's own claim: with duplicate content refused, a
 * `duplicate-item` discard can ONLY come from a genuinely corrupt record, which is exactly what
 * that comment says it means. A second discard reason would have papered over the ambiguity;
 * removing the case removes it.
 *
 * It takes the error notice rather than a third one: to a learner it is the same kind of
 * mistake as the others that notice covers. The author is told which item through
 * `checkConfig`, at the repeat's pointer.
 *
 * @param {unknown} config
 * @returns {number} The index of the first item whose id repeats an earlier one, or -1.
 */
function duplicateItemId(config) {
  const seen = new Set();
  const items = itemsOf(config);
  for (let index = 0; index < items.length; index += 1) {
    const id = readOwn(items[index], 'id');
    if (typeof id !== 'string') continue;
    if (seen.has(id)) return index;
    seen.add(id);
  }
  return -1;
}

/**
 * The element class (MODULE-011).
 *
 * Extends the shared Lit base, which supplies host discovery, the revision check, the capability
 * grant, the connection teardown of LIFECYCLE-014 and the CHANNEL-005 refusal notice.
 *
 * ── THE EXPOSED PART NAMES ARE PUBLISHED AND OPTIONAL ──
 *
 * `arrangement`, `prompt`, `instruction`, `items`, `item`, `item-position`, `item-label`,
 * `item-controls`, `move`, `submit`, `recorded`, `notice`, `notice-heading`, `notice-body`.
 *
 * **Nothing in the viewer, the host, a conformance test, or the protocol may depend on any of
 * them existing.** A widget that exposes no part at all is fully conformant. Making a part
 * mandatory would put a styling hook into the conformance gate, and a third-party implementer
 * would then fail the suite for a reason that has nothing to do with the protocol. The names are
 * published so that two widgets which both choose to expose them are themeable by one stylesheet
 * — a convention whose value comes precisely from being optional.
 *
 * TWO OF THEM ARE DOING MORE WORK HERE THAN ON THE OTHER WIDGETS. `submit` and `recorded` have no
 * rule in `./styles.css` at all, for the reason this file's header records, so `::part(submit)` is
 * currently the ONLY route a host has to give either of them this design system's chrome. That is
 * a stopgap and it is written down as one: an optional theming hook standing in for a missing
 * declaration is not the same thing as a theming hook.
 */
export class WidgetClass extends WebNubsElement {
  static widgetName = suggestedTagName;
  static capabilities = capabilities;

  /**
   * The widget's own rules. `items` must be a list, because the activity is drawn from it;
   * everything else about the settings was checked by the host when it accepted the content
   * (FORM-055). And the one rule a schema cannot state: two items sharing an identifier
   * (`duplicateItemId` argues it), reported at the repeat.
   */
  static extraChecks = (config) => {
    if (!Array.isArray(readOwn(config, 'items')))
      return [{ pointer: '/items', key: 'check.invalid' }];
    const repeat = duplicateItemId(config);
    return repeat === -1
      ? []
      : [{ pointer: `/items/${repeat}/id`, key: 'check.items.duplicateId' }];
  };
  static catalog = en;
  static catalogPrefix = 'ordering.';

  /** No config yet: the bare root, no notice (a host sets the config after upgrade). */
  static unconfigured = 'blank';

  /** Too few items shows the empty notice, checked before its other rules. */
  static empty = hasTooFewItems;
  static emptyPointer = '/items';

  /**
   * The widget keeps its own record, `{v: 1, o: [ids]}`, byte for byte as before the core: the
   * decoder needs the item identifiers, which the current config supplies. A discard passes
   * through with its reason.
   */
  static state = {
    write: (order) => encodeStateValue(order),
    read(value, config) {
      const result = decodeState(value, targetOrder(config));
      return result.discarded === true
        ? { discarded: true, reason: result.reason }
        : { discarded: false, model: result.value };
    },
  };

  /** `focus()` lands on the first move control; nothing is focusable once the list is submitted. */
  static focusTarget = '.item button.move';
  static styles = [uiStyleSheet(), styles, preferenceStyleSheet()];

  /**
   * This widget's own state, marked so a page cannot assign it. A page that could set the
   * arrangement could answer the question on the learner's behalf, and the recorded event would
   * be indistinguishable from one the learner caused.
   *
   * `arrangement` is `null` while the learner has not moved anything, so the rendered order is
   * still the one the content derives: one fact that does three jobs (what the renderer falls
   * back to, what a restore may land on, and "not yet arranged" versus "arranged into exactly
   * the starting order"). `submitted` is reactive because the lower half of the widget changes
   * when it does: the controls go and the submit is replaced by the confirmation.
   */
  static properties = {
    arrangement: { state: true },
    submitted: { state: true },
  };

  constructor() {
    super();
    this.arrangement = null;
    this.submitted = false;

    // The keyboard module's teardown, and the list node it was attached to. Own fields: nothing
    // on screen depends on either.
    this.detachKeys = null;
    this.keyedList = null;

    // Escape hides a shown move tooltip (WCAG 1.4.13); its teardown.
    this.detachTips = null;
  }

  connectedCallback() {
    super.connectedCallback();
    if (this.detachTips === null) this.detachTips = dismissTips(this.renderRoot);
  }

  disconnectedCallback() {
    if (this.detachTips !== null) this.detachTips();
    this.detachTips = null;
    // The keyboard listener is removed explicitly rather than left to the node being discarded.
    // A Lit render root survives a disconnect and a reconnect, so the list element is the SAME
    // node when the widget is moved in the document, and a listener left behind would be joined
    // by a second one on the next attach: one key press performing two moves.
    if (this.detachKeys !== null) this.detachKeys();
    this.detachKeys = null;
    this.keyedList = null;
    super.disconnectedCallback();
  }

  /** The model to save: the arrangement on screen. */
  saveState() {
    return this.currentOrder();
  }

  /**
   * Apply a restored arrangement. The base calls this at most once per read and never after the
   * learner acted, so a slow read cannot replace work already in progress.
   *
   * @param {ReadonlyArray<string>} order
   */
  restoreState(order) {
    this.arrangement = order;
  }

  /**
   * The order the list is rendered in right now: the learner's, or the starting one.
   *
   * @returns {ReadonlyArray<string>}
   */
  currentOrder() {
    return this.arrangement ?? this.startingOrder();
  }

  /**
   * What a learner is shown before they have done anything: the authored order, reversed.
   *
   * THE RULE IS DETERMINISTIC AND IT IS THE FORM SCHEMA'S DECISION RATHER THAN THIS FILE'S — the
   * document-level comment there argues it in full, along with the four alternatives it was chosen
   * over. The two facts worth repeating beside the code: rendering the AUTHORED order would record
   * `judgement: 'correct'` for a learner who touched nothing, and a PER-LEARNER RANDOM order would
   * make a restored record uninterpretable, because a stored arrangement is a list of identifiers
   * with nothing to compare it against but a starting order that can be recomputed.
   *
   * NO RANDOMNESS APPEARS ANYWHERE IN THIS PACKAGE and its absence is greppable.
   *
   * Recomputed per render rather than memoised: it is a map and a reverse over a list bounded by
   * what a person can rearrange, and a cached copy is a second place for the starting order to
   * live once an author edits the content.
   *
   * @returns {string[]}
   */
  startingOrder() {
    return [...targetOrder(this.config)].reverse();
  }

  /**
   * The author's wording for one identifier.
   *
   * A SCAN RATHER THAN A MAP, and the choice is the list's size rather than an oversight: the
   * binding constraint on this widget is the number of items a learner can actually rearrange, and
   * a map built and thrown away per render would cost more than the scan it replaced at every size
   * that matters. `./score.js` makes the same trade for the same reason and states it.
   *
   * AN IDENTIFIER WITH NO ITEM RENDERS AS THE IDENTIFIER, never as a blank row. It cannot be
   * reached through a validated configuration — the arrangement is either derived from the content
   * or restored from a record `./state.js` has already checked is a permutation of it — so this is
   * the ungated route, and a visible identifier is a searchable defect where a blank row is a row a
   * learner cannot tell from a neighbour.
   *
   * AND THE MATCH IS BY VALUE RATHER THAN BY COERCION, WHICH THE PARAGRAPH ABOVE USED TO BE
   * UNTRUE OF. `String(readOwn(item, 'label'))` renders an absent label as the seven-character
   * word "undefined", so a row on the ungated route read as a real answer nobody wrote — and
   * `String(readOwn(item, 'id'))` made every item missing an identifier match the same coerced
   * string, so two of them collided on it. The argument above says an unmatched identifier
   * renders as the identifier; the coercion beneath it rendered the word instead. Only a string
   * is a label and only a string is an identifier, so anything else falls through to the
   * identifier, which is what the paragraph claims and now what the code does.
   *
   * @param {string} id
   * @returns {string}
   */
  labelFor(id) {
    for (const item of itemsOf(this.config)) {
      if (readOwn(item, 'id') !== id) continue;
      const label = readOwn(item, 'label');
      return typeof label === 'string' ? label : id;
    }
    return id;
  }

  /**
   * The operation the keyboard and the move controls BOTH go through.
   *
   * ONE DEFINITION, TWO CALLERS, AND THAT IS THE WHOLE OF `@webnubs/widget-base/keys-reorder`'s CHOICE 1. The key
   * listener is handed these four functions at attach; each move control calls `performMove` with
   * the same object on activation. A pointer path and a keyboard path that were wired separately
   * would drift — and they would drift in the direction nobody tests, because the keyboard path is
   * the one with a test and the pointer path is the one everybody uses.
   *
   * It also answers WCAG 2.5.7 without aiming at it. That criterion is 2.2 AA and outside this
   * project's stated 2.1 AA gate, but its Understanding document says keyboard equivalence alone
   * does not satisfy a dragging alternative "unless that equivalent keyboard operation also
   * provides controls that can be clicked or tapped with a pointer". Routing both through one
   * operation costs nothing and gets that for free.
   *
   * @returns {{
   *   getItems: () => Array<{id: string, label: string, element: unknown}>,
   *   onMove: (order: string[], change: object) => void,
   *   announce: (text: unknown) => void,
   *   describeMove: (descriptor: object) => unknown,
   * }}
   */
  reorderOperation() {
    return {
      getItems: () => this.reorderItems(),
      // `onMove` IS A TWO-ARGUMENT CONTRACT AND THIS WIDGET USES ONE OF THEM. The module also
      // passes a descriptor of what travelled where; a caller that wanted to record or animate
      // the move is handed it without having to ask a second question. This element's copy of
      // that fact arrives through `describeMove`, which is where the announcement is composed,
      // so `applyMove` takes only the order and the arity difference is stated here rather than
      // hidden behind a discarded parameter.
      onMove: (order) => this.applyMove(order),
      announce: (text) => this.announce(text),
      describeMove: (descriptor) => this.describeMove(descriptor),
    };
  }

  /**
   * The arrangement as the keyboard module wants it: identifier, label, and the row it lives in.
   *
   * THE ROW IS THE ELEMENT AND NOT THE BUTTON, and the reason is that the module resolves an
   * event's origin by identity FIRST and containment SECOND. A row contains both of its move
   * controls, so a press on either resolves to the right item, and a press on the row itself — which
   * is where focus lands after a move — resolves by identity. Handing it a button would break the
   * second case and make consecutive keyboard moves impossible.
   *
   * PAIRED BY POSITION, WHICH IS SOUND ONLY BECAUSE THIS ELEMENT OWNS BOTH SIDES. The renderer
   * emits exactly one row per identifier in `currentOrder()`, in that order, so the nth row is the
   * nth identifier. That invariant is stated here because it is the thing a future change to the
   * template would break silently.
   *
   * NOTHING IS RETURNED ONCE THE ATTEMPT IS COMMITTED. The module resolves an origin index of −1
   * against an empty list and returns without preventing a default, so a chord pressed on a
   * submitted arrangement reaches whoever it belongs to rather than being swallowed by a widget
   * that is no longer answering.
   *
   * @returns {Array<{id: string, label: string, element: unknown}>}
   */
  reorderItems() {
    if (this.submitted) return [];
    const rows = [...this.renderRoot.querySelectorAll('li.item')];
    return this.currentOrder().map((id, index) => ({
      id,
      label: this.labelFor(id),
      element: rows[index],
    }));
  }

  /**
   * Apply a move the operation performed.
   *
   * THE UPDATE IS FLUSHED SYNCHRONOUSLY, AND THAT SINGLE LINE IS WHAT MAKES `@webnubs/widget-base/keys-reorder`'s
   * CHOICE 2 WORK. That module re-reads the items after this returns and finds the moved one BY
   * IDENTIFIER, precisely because it cannot know whether the caller has re-rendered. A Lit element
   * schedules its update rather than performing it, so without the flush the re-read would pair the
   * new order against the OLD rows, and focus would land on whichever item happens to sit at the
   * moved one's new index, which is the item the learner did not move. The base's own after-render
   * step (a pending `focusAfterRender`) runs a microtask later and this widget asks for none: the
   * move operation focuses the moved item itself, in this same task.
   *
   * THE ATTEMPT BEGINS HERE AND NOT ON A REFUSED PRESS, WHICH IS A DECISION RATHER THAN AN
   * OVERSIGHT. A refused move changed nothing: it is announced, and it leaves the arrangement and
   * the focus exactly where they were. `submitAttempt` also opens one, so a learner who submits
   * the starting order without moving anything still has a real attempt recorded.
   *
   * IT TAKES THE ORDER AND NOTHING ELSE. `@webnubs/widget-base/keys-reorder` calls `onMove(order, descriptor)`;
   * this widget wants none of the descriptor, because its whole content reaches it again through
   * `describeMove`, where the announcement is composed.
   *
   * @param {string[]} order
   * @returns {void}
   */
  applyMove(order) {
    this.noteAction();
    this.beginAttempt();
    this.arrangement = Object.freeze([...order]);
    this.performUpdate();
    this.save();
  }

  /**
   * A move control was activated.
   *
   * It calls the same operation the key listener calls, with the same arguments, and does nothing
   * else — including the boundary decision, which belongs to the module and is a REFUSAL rather
   * than a no-op. A control at the end of the list is not disabled and is not filtered out here:
   * `./styles.css`'s second absence argues that at length, and the short form is that a disabled
   * control leaves the tab order and answers nothing when pressed, where a refusal is announced.
   *
   * FOCUS COMES BACK TO THIS CONTROL AND NOT TO THE ROW, WHICH IS WHERE THE TWO ROUTES DIFFER.
   * `performMove` restores focus within the moved item, and for the chord route the row is
   * exactly right — that is where focus was and where the learner wants it for their next
   * press. For this route it is wrong: a learner who tabbed to "Move later" and pressed Enter
   * would have their focus taken off the button and put on the row, which carries
   * `tabindex="-1"` and answers nothing, so a second Enter does nothing and moving an item two
   * places means tabbing back into the row's controls after every move. The list would be
   * unusable by keyboard through the very controls `A11Y-024` requires it to expose.
   *
   * THE CONTROL IS RE-FOUND BY ITS POSITION IN THE NEW ROW RATHER THAN KEPT AS A NODE, because
   * the row is re-rendered by the move and the button the learner pressed no longer exists.
   * Position is sound here for the same reason `reorderItems` pairs rows to identifiers by
   * position: this element renders both move controls, in the same order, in every row. That
   * invariant is the template's, which is why the query lives here and not in the module — and
   * the module accepts what this returns only if the moved row contains it, so a wrong answer
   * lands on the row rather than breaking `A11Y-025`.
   *
   * @param {number} index
   * @param {number} delta
   * @param {EventTarget} [control] The move control that was activated, when one was.
   * @returns {void}
   */
  moveFrom(index, delta, control) {
    if (this.submitted) return;
    const row = control instanceof Element ? control.closest('li.item') : null;
    const within = row === null ? -1 : [...row.querySelectorAll('button.move')].indexOf(control);
    const focusHint =
      within < 0 ? undefined : (moved) => [...moved.querySelectorAll('button.move')][within];
    performMove(this.reorderOperation(), index, delta, focusHint);
  }

  /**
   * Compose the one sentence a move or a refusal is announced with.
   *
   * THIS IS THE FORMATTER `@webnubs/widget-base/keys-reorder` REQUIRES ITS CALLER TO SUPPLY, and the split is that
   * module's Choice 5: it owns WHEN and HOW OFTEN an announcement happens, and the caller owns
   * WHAT IT SAYS. Composing English inside a widget module is what `04-UI-SPEC.md` forbids in as
   * many words, and `A11Y-010` makes it incoherent anyway — the content language is the host's to
   * supply, and that module is handed no locale.
   *
   * ONE STRING, AND THE MODULE PASSES IT TO `announce` EXACTLY ONCE. `A11Y-007` forbids two
   * announcements in one task: two calls would be one mutation of the accessibility tree and the
   * first would never be spoken.
   *
   * THE POSITION IS THE ITEM'S NEW ONE AFTER A MOVE AND ITS UNCHANGED ONE AFTER A REFUSAL, which
   * is the only reading of "where is it now" that is true in both cases. Both are counted from one,
   * because the sentence is read by a person rather than by an index.
   *
   * The plural category is selected on the TOTAL rather than on the position, because the total is
   * the noun the sentence counts.
   *
   * @param {object} descriptor
   * @returns {string}
   */
  describeMove(descriptor) {
    const moved = readOwn(descriptor, 'outcome') === 'moved';
    const key = moved ? 'announce.moved' : 'announce.refused';
    const total = readOwn(descriptor, 'count');
    const at = moved ? readOwn(descriptor, 'to') : readOwn(descriptor, 'from');
    const label = String(readOwn(readOwn(descriptor, 'item'), 'label') ?? '');
    const position = typeof at === 'number' ? at + 1 : at;

    return this.text(key, { label, n: position, total }, total);
  }

  // ── Rendering ──────────────────────────────────────────────────────────────────────────────

  /**
   * The question: the author's prompt, the standing instruction, the list, and the commit control.
   *
   * THE GROUP IS A NATIVE `fieldset` NAMED BY ITS `legend`, on the Rating's reasoning. A fieldset
   * is the platform's own grouping construct for a set of controls, every engine announces its
   * legend when focus enters the group, and this widget's rows are entirely made of controls. The
   * legend CARRIES the prompt rather than pointing at it with an IDREF: the two produce the same
   * accessible name and the IDREF form additionally needs an identifier unique within this root,
   * which is a value to generate, a collision to avoid, and a thing to get wrong for no gain.
   *
   * THE LIST IS AN `ol`, WHICH IS A CLAIM RATHER THAN A CONTAINER CHOICE. The thing on screen is a
   * sequence; a plain container would leave a screen-reader user to work that out from the visible
   * numbers, which they cannot see.
   *
   * THE INSTRUCTION SITS BEFORE THE LIST, which is the one thing both prior-art families for
   * explicit-move reordering agree on: an instruction discoverable only after the learner has tried
   * something is an instruction for somebody who no longer needs it.
   *
   * @returns {unknown}
   */
  renderActivity() {
    const order = this.currentOrder();

    // THE AUTHOR'S PROMPT, AT THE BLOCK MARKDOWN TIER, WRITTEN INLINE ON PURPOSE. The one chain
    // from configuration to the Markdown sink is these three statements and nothing callable:
    // there is no helper taking a parameter that a different caller could hand another string.
    // `@webnubs/markdown-dom` parses with HTML disabled at the tokenizer and builds DOM nodes from
    // a closed set of node types, so no markup string is ever formed. The nodes are built once and
    // held by `this.memo`, so an unrelated re-render (a move, a pushed preference) leaves them in
    // place and a link a learner has tabbed to keeps its focus.
    //
    // AN ITEM'S LABEL DOES NOT COME THROUGH THIS PATH AND MUST NEVER BE MADE TO. It is a plain
    // text binding, for the reason the form schema's own comment on that field gives: a row is a
    // control carrying two more controls, and a control's accessible name is computed from its
    // contents, so block-tier structure inside a label collapses into one run-on string announced
    // on every focus.
    const prompt = readOwn(this.config, 'prompt');
    const source = typeof prompt === 'string' ? prompt : '';

    return html`
      <fieldset class="arrangement" part="arrangement">
        <legend class="prompt" part="prompt">
          ${this.memo('prompt', source, () => block(source, { urlPolicy: isPermittedUrl }))}
        </legend>
        <p class="instruction" part="instruction">${this.text('instruction')}</p>
        <ol class="items" part="items">
          ${order.map((id, index) => this.renderItem(id, index))}
        </ol>
        ${this.submitted ? this.renderRecorded() : this.renderSubmit()}
      </fieldset>
    `;
  }

  /**
   * One row: where it is, what it says, and the two ways to move it.
   *
   * THE POSITION IS RENDERED AS TEXT BY THIS ELEMENT rather than generated by a stylesheet counter,
   * which `./styles.css` states as a rule and argues: a CSS-generated number is invisible to a
   * screen reader in several engines and unselectable everywhere, and it is the one signal that
   * survives with all colour removed. It duplicates the position an assistive technology derives
   * from the list itself, and the duplication is accepted for that reason rather than overlooked.
   *
   * `tabindex="-1"` IS A PROGRAMMATIC FOCUS TARGET AND NOT A TAB-ORDER DECISION, AND THE
   * DISTINCTION IS LOAD-BEARING RATHER THAN PEDANTIC. A negative value adds NO tab stop; it makes
   * the row focusable by `focus()`, which is what the move operation calls to keep focus on the
   * item that moved. The TAB ORDER of this widget is the platform's own over the native buttons
   * inside each row, and nothing here changes it.
   *
   *   THE TAB-ORDER MODEL ITSELF IS AN OPEN QUESTION AND THIS FILE DOES NOT ANSWER IT.
   *   `@webnubs/widget-base/keys-reorder`'s Choice 7 declines to write a tab index precisely because no requirement
   *   fixes the model for this pattern, and it records a RECOMMENDATION to the blocking
   *   specification checkpoint — the independently-tabbable model of `A11Y-014` rather than the single-stop model
   *   of `A11Y-013` — without performing it. What is above is an IMPLEMENTATION CHOICE this element
   *   needs in order to function, made pending that decision. It is not a specification, nothing
   *   downstream may assert it, and the specification remains free to decide otherwise.
   *
   *   RESOLVED. The paragraph above stands as the record of what was pending and
   *   why; this is what the checkpoint decided. It declined BOTH models. `A11Y-023` states the
   *   obligation as reachability and operability WITHOUT A POINTER GESTURE, and its rationale says
   *   that the document fixes no tab-order model for this pattern and that the absence is a
   *   decision rather than an omission. The reason is a measurement: one Tab from a cold load
   *   reaches `button.move` on chromium and firefox and NOTHING on webkit, because macOS excludes
   *   buttons from the default tab sequence — so a requirement phrased as a stop count would fail
   *   this widget on one engine while passing it on two. The `tabindex="-1"` above is therefore
   *   now CORRECT rather than pending, and the sentence "nothing downstream may assert it" is
   *   unchanged and still holds: what a conformance assertion grades is `A11Y-023`, not this
   *   element's tab order. See `@webnubs/widget-base/keys-reorder`'s resolution to Choice 7.
   *
   * THE CONTROLS STOP BEING RENDERED ONCE THE ATTEMPT IS COMMITTED, and the ROW does not: the
   * learner keeps the arrangement they submitted in front of them, with its positions, and cannot
   * edit it. Removing the whole list would take away the thing the confirmation is about.
   *
   * @param {string} id
   * @param {number} index
   * @returns {unknown}
   */
  renderItem(id, index) {
    const label = this.labelFor(id);

    return html`
      <li class="item" part="item" tabindex="-1">
        <span class="item-position" part="item-position">${index + 1}</span>
        <span class="item-label" part="item-label">${label}</span>
        ${
          this.submitted
            ? nothing
            : html`
                <span class="item-controls" part="item-controls">
                  ${this.renderMove(index, -1, label, 'move.earlier')}
                  ${this.renderMove(index, 1, label, 'move.later')}
                </span>
              `
        }
      </li>
    `;
  }

  /**
   * One move control.
   *
   * TWO STRINGS PER CONTROL, AND NEITHER IS REDUNDANT. The printed words say what the control does;
   * since the widget polish (2026-12-14) the control shows an arrow icon and prints its words as a
   * tooltip on hover and keyboard focus (widget-base's `.wn-tip`, from `data-tip`), so they are
   * still visible words a speech-input user can read and say;
   * the accessible name says what it does AND to which item. A control printed and named "Move
   * earlier" is one of a column of identical controls to a screen-reader user, who is told the
   * direction and never the thing. A control named only "Move earlier: Boil the water" loses the
   * printed words from its name, and WCAG 2.5.3 then fails for a speech-input user, who says the
   * words they can see and finds nothing.
   *
   * THE NAME CONTAINS THE PRINTED WORDS AS A SUBSTRING, WHICH IS WHAT 2.5.3 ASKS FOR, AND THIS
   * ELEMENT COMPOSES NEITHER OF THEM. Both come from the catalog whole. That is what makes the
   * containment a property a test can assert against the shipped strings — it is
   * `test/browser/element.test.js`'s job, because it is exactly the property a translator can break
   * without touching a line of code and which is invisible in review.
   *
   * NEVER DISABLED, INCLUDING AT THE ENDS OF THE LIST. See `moveFrom` and `./styles.css`.
   *
   * @param {number} index
   * @param {number} delta
   * @param {string} label
   * @param {string} keyBase
   * @returns {unknown}
   */
  renderMove(index, delta, label, keyBase) {
    const printed = this.text(`${keyBase}.label`);
    const name = this.text(`${keyBase}.name`, { label });

    return html`
      <button
        type="button"
        class="move wn-btn wn-btn--icon wn-tip"
        part="move"
        aria-label=${name}
        data-tip=${printed}
        @click=${(event) => this.moveFrom(index, delta, event.currentTarget)}
      >
        ${icon(delta < 0 ? 'arrow-up' : 'arrow-down')}
      </button>
    `;
  }

  /**
   * The control that commits the arrangement.
   *
   * NEVER DISABLED AND NEVER HIDDEN (UI-SPEC E4), including before the learner has moved anything.
   * A disabled control cannot take focus and announces nothing about why it is unavailable, which
   * is the standard way a learner using a screen reader gets stuck.
   *
   * AND THERE IS NO EMPTY SUBMISSION TO REFUSE, WHICH IS WHERE THIS WIDGET DIFFERS FROM THE SHORT
   * ANSWER. That one shows a refusal when the field is empty, because an empty field is not an
   * answer. Here the learner is shown a complete list in a definite order from the first paint, so
   * submitting without moving anything is a real claim — "this order is already right" — and it is
   * scored like any other. It happens to score zero, because the starting order is the reverse of
   * the author's.
   *
   * A `button` RATHER THAN A `form`, and the difference from the Short Answer is that widget's
   * text field: implicit submission on Enter is a property of a form containing a text control, and
   * a form here would add a navigation to prevent for a behaviour nothing needs. Enter and Space on
   * a native button are the platform's already.
   *
   * @returns {unknown}
   */
  renderSubmit() {
    return html`
      <button
        type="button"
        class="submit wn-btn wn-btn--primary"
        part="submit"
        @click=${() => this.submitAttempt()}
      >
        ${this.text('submit.label')}
      </button>
    `;
  }

  /**
   * The confirmation, in the place the submit control was.
   *
   * ONE CATALOG KEY USED HERE AND IN THE ANNOUNCEMENT, rather than two that can drift into
   * disagreeing about what just happened — the Short Answer's idiom for its own refusal message.
   *
   * NOT A LIVE REGION AND NEVER TO BE GIVEN A ROLE THAT IMPLIES ONE (`A11Y-005`). This is the
   * second most likely place in the file for one to be added, after the move announcement: a
   * message that appears in response to an action is exactly what a status region is for, and the
   * host's region is where this project puts it. The same sentence reaches a screen-reader user
   * through the announcement service, which is why the visible message alone would not be enough
   * and why a region here would not be necessary even if it were permitted.
   *
   * IT REPORTS WHAT HAPPENED AND NOT WHAT IT WAS WORTH. The score went to the host; this widget has
   * nothing authored to show a learner about it, because this schema carries no feedback field. A
   * bare number with no explanation is what the MCQ's feedback bands exist to avoid, and a sentence
   * this bundle invented about the author's question would be the widget teaching.
   *
   * @returns {unknown}
   */
  renderRecorded() {
    return html` <p class="recorded" part="recorded">${this.text('recorded')}</p> `;
  }

  /**
   * Commit the arrangement: score it, report it, and say so.
   *
   * SYNCHRONOUS AND LOCAL, IN ONE TURN. The verdict never waits on the recording service — that
   * service returns nothing precisely so there is nothing to wait for, which is why there is no
   * loading state on the control that starts this and no spinner anywhere.
   *
   * A SECOND COMMIT OF AN ALREADY-COMMITTED ATTEMPT IS INERT. The guard is not theoretical: a
   * double press, or a press and a key in the same frame, both reach here twice before a render,
   * and `TELEMETRY-025` forbids a host de-duplicating what arrives — so a second event would be
   * recorded as a second real result rather than tidied away.
   *
   * ── (1) THE SCORE COMES FROM THE MODULE THAT OWNS SCORING ──
   *
   * `scoreArrangement` is one call and there is no arithmetic here at all. Its model — normalised
   * adjacent-pair inversion distance, which is Kendall tau on the unit interval — is argued in that
   * file against the two candidates it beat, and the argument that settles it is that the distance
   * counts the same operation the learner performs: one adjacent swap is one move.
   *
   * ── (2) THE RESPONSE IS AN ARRAY AND IS NEVER JOINED INTO A STRING HERE ──
   *
   * This is Finding F-4's consequence and the reason this unit owes the adapter no change at all.
   * `packages/telemetry-scorm12`'s `renderResponse` has an array branch that maps each member to a
   * string and joins them with commas, which is exactly the comma-separated ordered identifier list
   * this target's `sequencing` interaction type expects. Performing that join HERE would move a
   * target-specific decision into the neutral surface, and `TELEMETRY-017`'s rationale forbids
   * precisely that: a decision derivable by an adapter that knows the target does not belong in an
   * event every widget author has to emit. A comma-joined string would also be a lossy value —
   * nothing downstream could tell an identifier containing a comma from two identifiers.
   *
   * A FRESH ARRAY RATHER THAN THIS ELEMENT'S OWN, so a host holding the payload cannot reach back
   * into the widget's state through it.
   *
   * ── (3) THE JUDGEMENT, AND THE WARNING THAT BELONGS BESIDE IT ──
   *
   * Exactly one is `correct`, exactly zero is `incorrect`, anything between is `partial`. The
   * endpoints are compared by identity rather than against a tolerance because `./score.js` makes
   * them exact and argues why: `1 − 0` and `1 − 1` have no floating-point residue, and a tolerance
   * would accept `0.9999999` as a perfect answer.
   *
   * ⚠️ `partial` IS THE ADAPTER'S SECOND LOSSY PROJECTION AND IT IS DELIBERATE.
   * `JUDGEMENT_TO_RESULT` in `packages/telemetry-scorm12` maps it to `wrong`, because SCORM 1.2's
   * result vocabulary has no partial member and the only other candidate is a decimal — which the
   * neutral event carries no fraction for, so producing one would mean inventing a number and
   * recording it as if the widget had said it. That constant's own header states the choice: the
   * wrong verdict loses information, which is what a lossy projection does, rather than fabricating
   * it. THE END-TO-END TEST ASSERTS `wrong` AND CITES THAT HEADER, in
   * `test/adapter-projection.test.js`, so the next reader meets it as the documented projection it
   * is rather than filing it as a bug.
   *
   * ── (4) THE SCORE AND THE COMPLETION FLAG ARE INDEPENDENT ──
   *
   * `TELEMETRY-014` makes a host treat them as two dimensions and `TELEMETRY-015` forbids
   * collapsing them anywhere in the neutral stream. `complete` says the learner finished an
   * attempt; it is not a restatement of the score and it is not conditional on it. Committing an
   * arrangement is what finishing an attempt means here, so a learner who scores zero has completed
   * one just as much as a learner who scores one — and on this widget a zero is the ORDINARY
   * result of submitting without moving anything, because the starting order is the author's
   * reversed.
   *
   * `result.unscored` DOES NOT APPLY TO THIS WIDGET, AND THE ONE LINE SAYING SO IS HERE BECAUSE THE
   * OTHER TWO WIDGETS IN THIS PHASE BOTH EMIT IT. `TELEMETRY-037` requires it of a widget whose
   * result of record is final and for which NO SCORE IS DERIVABLE; an ordering's score is derivable
   * by construction — the author declared the target — so this widget emits `result.scored`, and
   * `TELEMETRY-038` makes emitting both within one attempt a violation.
   *
   * @returns {void}
   */
  submitAttempt() {
    if (this.submitted) return;
    if (!this.hasConfig() || hasTooFewItems(this.config) || !this.isValidConfig()) return;

    this.noteAction();
    this.beginAttempt();

    const response = [...this.currentOrder()];
    const score = scoreArrangement(response, targetOrder(this.config));
    let judgement = 'partial';
    if (score === 1) judgement = 'correct';
    else if (score === 0) judgement = 'incorrect';

    this.submitted = true;

    // Per-item detail first, then the result. Identifiers rather than labels, and no field for
    // anything about the learner: TELEMETRY-022 keeps identity on the host side and the event
    // schema refuses a name-shaped property outright.
    this.record('item.responded', {
      itemId: ITEM_ID,
      itemKind: ITEM_KIND,
      response,
      judgement,
    });

    this.record('result.scored', { score, complete: true });

    // ONE ANNOUNCEMENT, ONE CALL. `A11Y-007` forbids two in the same task; two calls here would be
    // one mutation of the accessibility tree and the first would never be spoken.
    this.announce(this.text('recorded'));

    // NO WRITE HERE, AND THE ABSENCE IS DELIBERATE. Committing changes no identifier and no
    // position, so the record on the host is already the arrangement that was just submitted, and
    // a write of identical bytes is a service call made for nothing. The commit itself is NOT
    // stored: `./state.js`'s record carries an arrangement and its header argues that shape at
    // length, so a learner who submits, leaves and returns is restored to their arrangement with a
    // fresh attempt in front of them. Both attempts are genuine under TELEMETRY-024 and a host may
    // not tidy the second away under TELEMETRY-025. Recorded here rather than treated as a gap: the
    // alternative is a second field in a record whose whole argument is what it refuses to carry.
  }

  /**
   * @param {Map<string, unknown>} changed
   * @returns {void}
   */
  updated(changed) {
    super.updated(changed);
    this.attachKeysWhenReady();
  }

  /**
   * Attach the reorder keyboard pattern to the list, once per list node.
   *
   * KEYED ON THE NODE RATHER THAN ON A BOOLEAN, and that is the difference between a listener that
   * survives a state change and one that leaks. The list exists only in the arranged state, so a
   * configuration that arrives, fails validation and is replaced by a valid one destroys and
   * recreates it — a boolean would remember an attachment to a node that no longer exists, and the
   * new list would answer to no key at all.
   *
   * ATTACHED TO THE LIST RATHER THAN TO THE ROOT, so a chord pressed anywhere else in the widget —
   * on the submit control, in the notice — is never even compared against. The module delegates one
   * listener on one event type and resolves the origin item by containment, which is why one
   * listener covers every row and both of every row's controls.
   *
   * @returns {void}
   */
  attachKeysWhenReady() {
    const list = this.renderRoot.querySelector('ol.items');
    if (list === this.keyedList) return;

    if (this.detachKeys !== null) this.detachKeys();
    this.detachKeys = null;
    this.keyedList = list;
    if (list === null) return;

    const operation = this.reorderOperation();
    this.detachKeys = attachReorderKeys(list, operation.getItems, {
      onMove: operation.onMove,
      announce: operation.announce,
      describeMove: operation.describeMove,
    });
  }
}
