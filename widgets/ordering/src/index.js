// The reference Ordering widget's module: the three exports a host resolves, the element a
// learner rearranges, and the string resolver every display string goes through.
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
// The move is `./keys-reorder.js`'s. The score is `./score.js`'s. The stored arrangement is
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
//   AND THIS FILE HELD A TEMPORARY RE-EXPORT SHIM UNTIL THIS REVISION, WHICH IS RECORDED HERE
//   RATHER THAN ONLY IN A SUMMARY. The package was first stood up with two pure modules and
//   no element, and `package.json`'s `exports` map and `vite.config.js` both name this path — so
//   its absence made `@webnubs/widget-ordering#build` exit 1 and took `pnpm build` down for the
//   whole repository. The shim re-exported `./score.js` and `./state.js` to give the entry a
//   body, and its own header instructed this plan to DROP those two lines rather than preserve
//   them, on the ground that neither sibling widget re-exports its codec from its entry. They
//   are dropped. Nothing outside this package ever imported them — measured across the tree
//   before removal — so no consumer loses a symbol it was using.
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
// through the closed-set renderer in `@webnubs/markdown-lit`; the forms that would break that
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
// `./styles.js` LANDED ONE PLAN BEFORE THIS ONE AND DECLARES NO RULE FOR A SUBMIT CONTROL OR FOR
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
// is this design system's chrome. A `.submit` rule is owed to a plan that owns `src/styles.js`,
// and this file is where the debt is recorded because this is the file that incurred it.

import { html, nothing } from 'lit';
import { validate } from '@webnubs/content-validate';
import { parseBlock } from '@webnubs/markdown';
import { renderMarkdown } from '@webnubs/markdown-lit';
import { WebNubsElement } from '@webnubs/widget-base/lit';
import {
  STATE_DEADLINE_MS,
  beginAttempt,
  createRestore,
  readOwn,
  recordEventOrWarn,
  reportStateDiscard,
  writeStateBounded,
} from '@webnubs/widget-base/state';
import { createTextResolver, directionFor } from '@webnubs/widget-base/text';
import formSchema from '../form-schema.json' with { type: 'json' };
import en from './i18n/en.json' with { type: 'json' };
import { attachReorderKeys, performMove } from './keys-reorder.js';
import { scoreArrangement } from './score.js';
import { decodeState, encodeStateValue } from './state.js';
import { styles } from './styles.js';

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

/** The locale used when the host has pushed none. */
/** This widget's console prefix, on every diagnostic line it or the runtime writes for it. */
const LOG_PREFIX = '[webnubs-ordering]';

const DEFAULT_LOCALE = 'en';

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
 * The resolver over the catalogs this bundle ships (FORM-028). No prefix: this widget's keys
 * are already written in full, `ordering.`-namespaced.
 */
const resolveCatalogText = createTextResolver({ catalogs: { en }, defaultLocale: DEFAULT_LOCALE });

/**
 * Resolve one display string: the catalog entry for the host-pushed content language, with
 * `Intl.PluralRules` categories and `{name}` substitution, or the key itself verbatim, never
 * English and never blank (FORM-033, FORM-034). `@webnubs/widget-base/text` carries the
 * reasoning; this export is kept so the module's surface is unchanged.
 *
 * THE ONE INTERPOLATION THIS WIDGET MAKES IS OF AUTHOR CONTENT, ON THE RATING'S ARGUMENT. The
 * Flashcard's "numbers are values; words are keys" rule exists because assembling a sentence
 * from separately translated parts is a word-order bug. What this widget interpolates is an
 * item's label, the author's content, in no catalog and in whatever language the author wrote:
 * there is no second translated fragment for the frame to disagree with. A blank control name
 * would be worse here than anywhere, because the whole interaction runs through those controls.
 *
 * @param {unknown} language The host-pushed content language (A11Y-010).
 * @param {string} key
 * @param {{count?: number, values?: Record<string, string | number>}} [options]
 * @returns {string} Never empty, and this function does not throw.
 */
export function resolveText(language, key, options) {
  return resolveCatalogText(language, key, options);
}

/**
 * The configuration's items, as an array, without trusting the configuration to have one.
 *
 * Called from paths that have mostly already taken the schema verdict, so the guard is a belt
 * rather than a check — but it is the guard that keeps a render from throwing on a configuration
 * a host reassigned between the verdict and the paint.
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
 * CHECKED BEFORE THE SCHEMA VERDICT, on the Rating's precedence reasoning: too few items is a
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
 * A packaging fault is what this is, so it takes the packaging notice rather than a third one.
 * "The question was published in a form this activity cannot read" is true of a list with two
 * items called the same thing, and inventing a specific sentence would be claiming this is a
 * different KIND of mistake from the others that notice covers. It is not.
 *
 * @param {unknown} config
 * @returns {boolean}
 */
function hasDuplicateItemIds(config) {
  const ids = itemsOf(config)
    .map((item) => readOwn(item, 'id'))
    .filter((id) => typeof id === 'string');
  return new Set(ids).size !== ids.length;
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
 * rule in `./styles.js` at all, for the reason this file's header records, so `::part(submit)` is
 * currently the ONLY route a host has to give either of them this design system's chrome. That is
 * a stopgap and it is written down as one: an optional theming hook standing in for a missing
 * declaration is not the same thing as a theming hook.
 */
export class WidgetClass extends WebNubsElement {
  static capabilities = capabilities;

  static styles = styles;

  /**
   * The deadline this widget puts on every state read and write, in milliseconds
   * (CHANNEL-014). CHANNEL-014's default, owned by the caller because a host that never
   * resolves is also a host that never fires a timeout of its own; the seam a test subclass
   * shortens.
   */
  static stateDeadlineMs = STATE_DEADLINE_MS;

  /**
   * `static properties` rather than decorators, per the header.
   *
   * `attribute: false` on everything the host supplies. LIFECYCLE-023 makes these PROPERTIES a
   * host sets before the widget first renders, and A11Y-002 is explicit that anything the host
   * supplies arrives as a property rather than as an IDREF. Exposing attributes as well would be
   * a second way to say each of these things, and two ways to say one thing are two things to
   * keep in agreement.
   *
   * The preference properties are PUSHED AND NEVER QUERIED (A11Y-011, A11Y-012).
   */
  static properties = {
    /** The authored question, validated against this widget's own form schema. */
    config: { attribute: false },
    /** Content language (A11Y-010). Sets `lang` and `dir` inside this root and nothing outside it. */
    contentLanguage: { attribute: false },
    /** Pushed, never queried (A11Y-011, A11Y-012). */
    reducedMotion: { attribute: false },
    /** Pushed, never queried. `'normal' | 'more'` — the vocabulary the studio established. */
    contrast: { attribute: false },
    /**
     * The two halves of the state key (`06-state.md`). The tuple rather than either half: a
     * widget-only key makes one learner's arrangement of a copied question appear on every other
     * copy of it, which is the cross-contamination the two-part key exists to prevent.
     */
    contentInstanceId: { attribute: false },
    widgetId: { attribute: false },

    /**
     * THIS WIDGET'S OWN STATE, MARKED SO A PAGE CANNOT ASSIGN IT. A page that could set the
     * arrangement could answer the question on the learner's behalf, and the recorded event would
     * be indistinguishable from one the learner caused.
     *
     * `null` means the learner has not moved anything and the rendered order is still the one the
     * content derives. That single fact does three jobs — it is what the renderer falls back to,
     * it is the condition a restored record is allowed to land on, and it is what distinguishes
     * "not yet arranged" from "arranged into exactly the starting order" — and it does them from
     * one place rather than from a second boolean that could disagree with it.
     */
    arrangement: { state: true },

    /**
     * Whether this attempt has been committed. Reactive, because the whole lower half of the
     * widget changes when it does: the move controls stop being rendered and the submit control
     * is replaced by the confirmation.
     */
    submitted: { state: true },
  };

  constructor() {
    super();
    // Own fields only (LIFECYCLE-001). The constructor runs on upgrade, on parse and on clone, at
    // a moment nobody chose and possibly for an element never inserted into a document — so no
    // network, no learner state and no telemetry can correctly happen here, and the host has not
    // been acquired yet in any case.
    this.config = null;
    this.contentLanguage = DEFAULT_LOCALE;
    this.reducedMotion = false;
    this.contrast = 'normal';
    this.contentInstanceId = undefined;
    this.widgetId = undefined;

    this.arrangement = null;
    this.submitted = false;

    // The memoised verdict and the value it was computed for. Held as own fields rather than as
    // reactive state: they are a cache of a pure function of `config`, and making them reactive
    // would schedule a render from inside one.
    this.validatedConfig = undefined;
    this.validation = undefined;
    // Initialised to `true` rather than to `false`, so that a configuration nothing has looked
    // at yet is not reported as having distinct identifiers. `isValidConfig` computes it before
    // reading it on every path; this is what the field means before that happens.
    this.duplicateItemIds = true;

    // Every service call this element issues is made under this signal, so disconnecting settles
    // all of them without the host's cooperation (LIFECYCLE-014).
    this.calls = new AbortController();

    // Whether the learner has done anything this attempt records.
    this.attemptUnderway = false;

    // The stored record, read once when the host and a usable configuration both exist, and
    // read again after a move cut the read short (F-87). Own field rather than reactive state:
    // it guards a side effect and is never rendered.
    this.restore = createRestore(this, {
      ready: () =>
        this.services !== undefined &&
        this.hasConfig() &&
        !hasTooFewItems(this.config) &&
        this.isValidConfig(),
      apply: (value) => this.applyStoredState(value),
    });
    this.addController(this.restore);

    // The keyboard module's teardown, and the list node it was attached to. Own fields for the
    // same reason: nothing on screen depends on either.
    this.detachKeys = null;
    this.keyedList = null;
  }

  /**
   * LIFECYCLE-014.
   *
   * @returns {void}
   */
  connectedCallback() {
    // Reconnected: disconnection aborted the lifetime every call runs under (LIFECYCLE-014), so
    // calls from here on get a new one, or every later state write settles aborted (F-81).
    if (this.calls.signal.aborted) this.calls = new AbortController();
    super.connectedCallback();
  }

  disconnectedCallback() {
    this.calls.abort();

    // The keyboard listener is removed explicitly rather than left to the node being discarded.
    // A Lit render root survives a disconnect and a reconnect, so the list element is the SAME
    // node when the widget is moved in the document — and a listener left behind would be joined
    // by a second one on the next attach, which is one key press performing two moves.
    if (this.detachKeys !== null) this.detachKeys();
    this.detachKeys = null;
    this.keyedList = null;

    // The base closes the connection, which aborts its lifetime signal and settles every call
    // issued under it. Called after, and not elided: `ReactiveElement` disconnects its own
    // controllers here.
    super.disconnectedCallback();
  }

  /**
   * The state key this widget reads and writes under (CHANNEL-018).
   *
   * @returns {{contentInstanceId: string, widgetId: string}}
   */
  get stateScope() {
    return { contentInstanceId: this.contentInstanceId, widgetId: this.widgetId };
  }

  /**
   * Whether the authored question satisfies this widget's own schema.
   *
   * Memoised on identity rather than recomputed per render, because `render` runs on every pushed
   * preference change and on every move. Identity is the right key: the configuration is inert
   * content a host assigns, and a host that mutates it in place without reassigning has changed a
   * value the widget was told was a value.
   *
   * THE VERDICT IS TAKEN WHOLE, WITH NO EXCEPTED KEYWORD. The Flashcard carves out `asset-ref`
   * failures because the protocol gives a rendering widget no route to the envelope's attribution
   * records. This widget has no asset field at all, so there is nothing it cannot decide and the
   * carve-out would be a branch that can never be taken.
   *
   * AND ONE CONSTRAINT THE SCHEMA CANNOT CARRY IS ADDED TO THE SAME VERDICT. Item identifiers
   * must be distinct, and no keyword in this dialect can say so — `uniqueItems` compares whole
   * objects, and `FORM-041` forbids `pattern` outright and names widget code as the place a
   * constraint like this belongs. {@link hasDuplicateItemIds} carries the full argument and the
   * measurements. It is folded in HERE rather than checked at each call site so that the three
   * gates that ask this question — the render, the submit and the restore — cannot answer it
   * differently, which is how a question that renders becomes a question that will not score.
   *
   * @returns {boolean}
   */
  isValidConfig() {
    if (this.validatedConfig !== this.config) {
      this.validatedConfig = this.config;
      this.validation = validate(this.config, formSchema);
      this.duplicateItemIds = hasDuplicateItemIds(this.config);
    }
    return this.validation?.valid === true && this.duplicateItemIds === false;
  }

  /**
   * Whether a host has assigned a configuration at all.
   *
   * NOT THE SAME QUESTION AS WHETHER IT IS VALID, and collapsing the two is the mistake this
   * method exists to prevent. LIFECYCLE-023 makes the configuration a property a host sets, so
   * there is a window — however short — in which the element has upgraded and the property has not
   * been written yet. Rendering the error notice in that window would accuse a host of publishing
   * broken content for the crime of setting a property on the next line, and the accusation would
   * be visible to a learner.
   *
   * @returns {boolean}
   */
  hasConfig() {
    return this.config !== null && this.config !== undefined;
  }

  // ── The arrangement ────────────────────────────────────────────────────────────────────────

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
   * ONE DEFINITION, TWO CALLERS, AND THAT IS THE WHOLE OF `./keys-reorder.js`'s CHOICE 1. The key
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
      announce: (text) => this.announceText(text),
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
   * THE UPDATE IS FLUSHED SYNCHRONOUSLY, AND THAT SINGLE LINE IS WHAT MAKES `./keys-reorder.js`'s
   * CHOICE 2 WORK. That module re-reads the items after this returns and finds the moved one BY
   * IDENTIFIER, precisely because it cannot know whether the caller has re-rendered. A Lit element
   * schedules its update rather than performing it, so without the flush the re-read would pair the
   * new order against the OLD rows — and focus would land on whichever item happens to sit at the
   * moved one's new index, which is the item the learner did not move. That failure is invisible in
   * a screenshot and obvious to anybody using the widget with a keyboard.
   *
   * THE ATTEMPT BEGINS HERE AND NOT ON A REFUSED PRESS, WHICH IS A DECISION RATHER THAN AN
   * OVERSIGHT. A refused move changed nothing: it is announced, and it leaves the arrangement and
   * the focus exactly where they were. The alternative — starting the attempt on any press —
   * cannot be reached from this element at all without hooking it to the announcement callback,
   * which would make the existence of an attempt depend on the announcement path. `submitAttempt`
   * also opens one, so a learner who submits the starting order without moving anything still has
   * a real attempt recorded, on the MCQ's reasoning about committing an empty selection.
   *
   * IT TAKES THE ORDER AND NOTHING ELSE. `./keys-reorder.js` calls `onMove(order, descriptor)`,
   * and the descriptor is part of that module's exported contract rather than surplus: a caller
   * that wanted to record which item travelled where, or to animate it, is handed everything it
   * needs without asking the module a second question. THIS widget wants none of it — the
   * descriptor's whole content reaches it again through `describeMove`, which is where the
   * announcement is composed, and reading it here as well would be two callers of one fact.
   *
   * So the parameter is absent rather than accepted and discarded. It previously opened with
   * `void descriptor;`, which silences the linter about an argument nobody wants and tells a
   * reader nothing about why it is there; `reorderOperation`'s adapter now states the shape of
   * the contract in the one place that has to know it.
   *
   * @param {string[]} order
   * @returns {void}
   */
  applyMove(order) {
    beginAttempt(this, this.services, LOG_PREFIX);
    this.arrangement = Object.freeze([...order]);
    this.performUpdate();
    this.persist();
  }

  /**
   * A move control was activated.
   *
   * It calls the same operation the key listener calls, with the same arguments, and does nothing
   * else — including the boundary decision, which belongs to the module and is a REFUSAL rather
   * than a no-op. A control at the end of the list is not disabled and is not filtered out here:
   * `./styles.js`'s second absence argues that at length, and the short form is that a disabled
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
   * THIS IS THE FORMATTER `./keys-reorder.js` REQUIRES ITS CALLER TO SUPPLY, and the split is that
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
    const key = moved ? 'ordering.announce.moved' : 'ordering.announce.refused';
    const total = readOwn(descriptor, 'count');
    const at = moved ? readOwn(descriptor, 'to') : readOwn(descriptor, 'from');
    const label = String(readOwn(readOwn(descriptor, 'item'), 'label') ?? '');
    const position = typeof at === 'number' ? at + 1 : at;

    return resolveText(this.contentLanguage, key, {
      count: total,
      values: { label, n: position, total },
    });
  }

  // ── Rendering ──────────────────────────────────────────────────────────────────────────────

  /**
   * The four states this widget renders, in precedence order.
   *
   * Called by the base's `render()`, which handles the CHANNEL-005 refusal notice first.
   *
   * The order is the Rating's and the Flashcard's. The unconfigured state is first because it is
   * not a fault. The too-few-items state is checked before the schema verdict, because it is a
   * schema violation with a specific message and the generic error state would throw that
   * specificity away.
   *
   * A PARTIAL LIST IS NEVER RENDERED (UI-SPEC E5 `error`), and on this widget the failure that
   * would cause is the worst in the line. A truncated deck is visibly truncated and a short scale
   * is at least a scale; six steps rendered as the four that happened to validate look exactly like
   * a four-step sequence somebody meant to publish. The learner arranges those four correctly, the
   * widget scores them against four, and the report is a perfect answer to a question nobody wrote.
   * Nothing downstream can detect it, so it is refused here.
   *
   * THERE IS NO LOADING STATE AND ITS ABSENCE IS STRUCTURAL (UI-SPEC E5 `loading`). The question
   * arrives whole in the inert content already in hand when the element upgrades. The one
   * asynchronous thing this widget does is read stored state, and that is not a loading state
   * either: the list is fully operable while the read is in flight, and a restored arrangement is
   * refused if the learner has already started.
   *
   * @returns {unknown}
   */
  renderWidget() {
    if (!this.hasConfig()) return this.wrap(nothing);
    if (hasTooFewItems(this.config)) {
      return this.wrap(this.renderNotice('ordering.empty.heading', 'ordering.empty.body'));
    }
    if (!this.isValidConfig()) {
      return this.wrap(this.renderNotice('ordering.error.heading', 'ordering.error.body'));
    }
    return this.wrap(this.renderArrangement());
  }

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
  renderArrangement() {
    const language = this.contentLanguage;
    const order = this.currentOrder();

    return html`
      <fieldset class="arrangement" part="arrangement">
        <legend class="prompt" part="prompt">
          ${this.renderPrompt(readOwn(this.config, 'prompt'))}
        </legend>
        <p class="instruction" part="instruction">
          ${resolveText(language, 'ordering.instruction')}
        </p>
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
   * which `./styles.js` states as a rule and argues: a CSS-generated number is invisible to a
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
   *   `./keys-reorder.js`'s Choice 7 declines to write a tab index precisely because no requirement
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
   *   element's tab order. See `./keys-reorder.js`'s resolution to Choice 7.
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
                  ${this.renderMove(index, -1, label, 'ordering.move.earlier')}
                  ${this.renderMove(index, 1, label, 'ordering.move.later')}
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
   * NEVER DISABLED, INCLUDING AT THE ENDS OF THE LIST. See `moveFrom` and `./styles.js`.
   *
   * @param {number} index
   * @param {number} delta
   * @param {string} label
   * @param {string} keyBase
   * @returns {unknown}
   */
  renderMove(index, delta, label, keyBase) {
    const language = this.contentLanguage;
    const printed = resolveText(language, `${keyBase}.label`);
    const name = resolveText(language, `${keyBase}.name`, { values: { label } });

    return html`
      <button
        type="button"
        class="move"
        part="move"
        aria-label=${name}
        @click=${(event) => this.moveFrom(index, delta, event.currentTarget)}
      >
        ${printed}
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
      <button type="button" class="submit" part="submit" @click=${() => this.submitAttempt()}>
        ${resolveText(this.contentLanguage, 'ordering.submit.label')}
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
    return html`
      <p class="recorded" part="recorded">
        ${resolveText(this.contentLanguage, 'ordering.recorded')}
      </p>
    `;
  }

  /**
   * The author's prompt, at the block Markdown tier.
   *
   * THE TREE IS WHAT TRAVELS BETWEEN THE PARSER AND THE RENDERER, never a markup string. HTML is
   * disabled at the tokenizer, so no HTML node can exist in the tree to leak; that is a provable
   * property rather than a sanitiser's promise, and it is why no unsafe insertion form appears
   * anywhere here.
   *
   * AN ITEM'S LABEL DOES NOT COME THROUGH THIS PATH AND MUST NEVER BE MADE TO. It is a plain text
   * binding, for the reason the form schema's own comment on that field gives: a row is a control
   * carrying two more controls, and a control's accessible name is computed from its contents, so
   * block-tier structure inside a label collapses into one run-on string announced on every focus.
   *
   * @param {unknown} value
   * @returns {unknown}
   */
  renderPrompt(value) {
    const source = typeof value === 'string' ? value : '';
    return renderMarkdown(parseBlock(source), { urlPolicy: isPermittedUrl });
  }

  /**
   * One of the two notices, as a heading and a body.
   *
   * NO LIVE-REGION ATTRIBUTE AND NO ROLE WITH IMPLICIT LIVE SEMANTICS. A notice is the thing that
   * most looks like it wants announcing, and `A11Y-005` puts the single live region in the HOST.
   * Two regions racing is worse than one announcement missed: the learner hears one of them and
   * there is no rule for which.
   *
   * THE UNRESOLVED-KEY TREATMENT IS RENDERED RATHER THAN ONLY DESCRIBED. `resolveText` returns the
   * key itself when no catalog entry exists, which is Phase 3's I-2 — loud beats silent — and
   * `04-UI-SPEC.md`'s E4 `partial` row says that key is shown verbatim in `--wn-fg-muted-strong`.
   * Detecting it is an identity comparison against the key that was asked for, not a guess:
   * `resolveText`'s tier-two return IS the base key, so a resolved string can only equal it if a
   * catalog deliberately maps a key to itself, which no catalog in this project does and which
   * would render identically anyway.
   *
   * @param {string} headingKey
   * @param {string} bodyKey
   * @returns {unknown}
   */
  renderNotice(headingKey, bodyKey) {
    const language = this.contentLanguage;
    const heading = resolveText(language, headingKey);
    const body = resolveText(language, bodyKey);
    return html`
      <div class="notice" part="notice">
        <p
          class="notice-heading ${heading === headingKey ? 'unresolved' : ''}"
          part="notice-heading"
        >
          ${heading}
        </p>
        <p class="notice-body ${body === bodyKey ? 'unresolved' : ''}" part="notice-body">
          ${body}
        </p>
      </div>
    `;
  }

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
        dir=${directionFor(language, DEFAULT_LOCALE)}
        style=${this.preferenceDeclarations()}
      >
        ${content}
      </div>
    `;
  }

  /**
   * The pushed preferences, as CSS declarations for this widget's own root.
   *
   * THE PREFERENCES ARE APPLIED AS CUSTOM-PROPERTY VALUES SET INSIDE THIS WIDGET'S OWN ROOT, which
   * is what makes them indistinguishable from a platform token at the point of use and is why no
   * second code path grows for them. Nothing here reads a media feature.
   *
   * THE CONTRAST BRANCH WRITES THREE DECLARATIONS AND NOT ONE INVENTED TOKEN. The Rating was
   * found writing a single `--wn-contrast` declaration that no stylesheet in this project
   * reads and that `04-UI-SPEC.md` never defines — wrong in the way a preference is usually wrong,
   * because it LOOKED implemented: a host pushing the preference got a custom property nothing
   * consumed, and a learner who had asked their platform for higher contrast received the ordinary
   * rendering while every layer above reported the preference as delivered. `A-19` specifies these
   * three, and this widget was written after that finding and never carried the defect.
   *
   * @returns {string}
   */
  preferenceDeclarations() {
    const declarations = [];
    if (this.reducedMotion === true) {
      // Nothing in this widget's motion carries information — the reorder itself is instantaneous
      // and only a control's own fill and boundary transition — so zeroing the duration is a
      // complete answer rather than a partial one, and a learner who sees none of it can do
      // everything a learner who sees all of it can.
      declarations.push('--wn-motion-duration:0ms');
    }
    if (this.contrast === 'more') {
      declarations.push('--wn-fg:#000000');
      declarations.push('--wn-surface:#ffffff');
      declarations.push('--wn-border-width:var(--wn-border-width-strong,2px)');
    }
    return declarations.join(';');
  }

  // ── Telemetry ──────────────────────────────────────────────────────────────────────────────

  /**
   * Hand one event to the host's telemetry service, and do not depend on it being taken:
   * `./state`'s guard turns a host that throws (a CHANNEL-015 defect) into one console line,
   * so the interaction that emitted it completes (F-86).
   *
   * @param {{verb: string, payload: object}} event
   * @returns {void}
   */
  emitEvent(event) {
    recordEventOrWarn(this.services, event, LOG_PREFIX);
  }

  /**
   * Say one thing through the host's single live region (`A11Y-005`, `A11Y-007`).
   *
   * IT TAKES A STRING RATHER THAN A KEY, WHICH IS WHERE THIS DIFFERS FROM THE SHORT ANSWER'S
   * EQUIVALENT AND WHY. `./keys-reorder.js` hands the composed sentence to this function directly:
   * it built a descriptor, gave it to `describeMove`, and passes whatever came back through
   * unchanged and exactly once. A version of this that took a key would have to re-resolve
   * something the formatter already resolved, which is a second composition of one sentence.
   *
   * THE VALUE IS NOT INSPECTED. Judging the formatter's output here would mean choosing between
   * swallowing it — the silence `A11Y-015`'s rationale is about — and substituting text of this
   * module's own, which is the hardcoded English the catalog exists to keep out.
   *
   * @param {unknown} text
   * @returns {void}
   */
  announceText(text) {
    const services = this.services;
    if (services === undefined) return;
    try {
      services.announce(text);
    } catch (error) {
      console.warn(
        '[webnubs-ordering] The host announce service threw rather than resolving a verdict; ' +
          'the interaction completed and the announcement was dropped. ' +
          `This is a host defect (CHANNEL-015): ${error}`,
      );
    }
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

    beginAttempt(this, this.services, LOG_PREFIX);

    const response = [...this.currentOrder()];
    const score = scoreArrangement(response, targetOrder(this.config));
    let judgement = 'partial';
    if (score === 1) judgement = 'correct';
    else if (score === 0) judgement = 'incorrect';

    this.submitted = true;

    // Per-item detail first, then the result. Identifiers rather than labels, and no field for
    // anything about the learner: TELEMETRY-022 keeps identity on the host side and the event
    // schema refuses a name-shaped property outright.
    this.emitEvent({
      verb: 'item.responded',
      payload: {
        itemId: String(readOwn(this.config, 'itemId')),
        itemKind: ITEM_KIND,
        response,
        judgement,
      },
    });

    this.emitEvent({ verb: 'result.scored', payload: { score, complete: true } });

    // ONE ANNOUNCEMENT, ONE CALL. `A11Y-007` forbids two in the same task; two calls here would be
    // one mutation of the accessibility tree and the first would never be spoken.
    this.announceText(resolveText(this.contentLanguage, 'ordering.recorded'));

    // NO WRITE HERE, AND THE ABSENCE IS DELIBERATE. Committing changes no identifier and no
    // position, so the record on the host is already the arrangement that was just submitted, and
    // a write of identical bytes is a service call made for nothing. The commit itself is NOT
    // stored: `./state.js`'s record carries an arrangement and its header argues that shape at
    // length, so a learner who submits, leaves and returns is restored to their arrangement with a
    // fresh attempt in front of them. Both attempts are genuine under TELEMETRY-024 and a host may
    // not tidy the second away under TELEMETRY-025. Recorded here rather than treated as a gap: the
    // alternative is a second field in a record whose whole argument is what it refuses to carry.
  }

  // ── Learner state ──────────────────────────────────────────────────────────────────────────

  /**
   * Read the stored arrangement once, or find out there is not one.
   *
   * THE CURRENT ITEM IDENTIFIERS ARE PASSED TO THE CODEC, because an arrangement is interpretable
   * only against the items that exist now. That parameter is what keeps the permutation question —
   * does this record name exactly the items the content has, once each — inside the codec, where
   * the answer is a discard, rather than in rendering code, where "just drop the ones that are gone
   * and append the new ones" is three lines and looks like defensiveness.
   *
   * AN UNSUCCESSFUL READ AND A SUCCESSFUL READ THAT FOUND NOTHING ARE THE SAME OUTCOME — no prior
   * arrangement — and both leave this element exactly as its constructor left it, which renders the
   * starting order.
   *
   * @param {unknown} value
   * @returns {void}
   */
  applyStoredState(value) {
    const result = decodeState(value, targetOrder(this.config));

    if (result.discarded === true) {
      // THE STARTING ORDER, NOT A REPAIRED ONE. Nothing is written into the arrangement, so the
      // learner sees the list exactly as somebody arriving for the first time would — which is the
      // visible failure this widget prefers to the invisible one.
      this.reportDiscard(result.reason);
      return;
    }

    // IT REFUSES TO LAND ON TOP OF WORK IN PROGRESS. A read has a deadline, and a
    // learner who gave up waiting and started rearranging must not have their sequence replaced by
    // the one they made last week — that is the widget overwriting the learner's work with the
    // learner's older work, which is a data loss wearing a helpful expression. `arrangement` being
    // non-null IS "the learner has moved something", so this is one fact tested in one place rather
    // than a second flag that could disagree with it.
    if (this.arrangement !== null) return;

    this.arrangement = result.value;
  }

  /**
   * Report a discarded record (STATE-006), with the reason attached.
   *
   * "Something was discarded" is a report nobody can act on. The discard itself is the conformant
   * behaviour rather than a fault; what the report buys is an answer to "the learner says the order
   * they made has gone", which otherwise has two indistinguishable ones — the record was unreadable,
   * or the learner never made one.
   *
   * ON THIS WIDGET THE REASONS ARE THE MOST INFORMATIVE IN THE LINE, because an arrangement can
   * fail against current content in three ways a single stored identifier cannot: it can repeat an
   * identifier, it can name an item the author deleted, and it can omit one the author added. The
   * middle two are what an author's edit between terms produces, and they are the ones a support
   * conversation is actually about.
   *
   * @param {string} reason
   * @returns {void}
   */
  reportDiscard(reason) {
    // STATE-006 requires a discard to be reported to the host, and the closed declarable
    // service surface has no member for it. So the report is a composed DOM event on the
    // element the host mounted, plus a console diagnostic for a page with no listener. The
    // runtime dispatches both.
    reportStateDiscard(
      this,
      reason,
      `[webnubs-ordering] Stored learner state was discarded (${reason}). ` +
        'The list is showing its starting order.',
    );
  }

  /**
   * Write the learner's arrangement.
   *
   * THE RECORD, NOT A STRING. The write operation takes a JSON value and the host performs the only
   * encoding on the path; a widget that stringified first would produce a record every participant
   * measured differently and none of them measured what was stored. The codec's own docstring
   * carries the account of what happened the one time that was done.
   *
   * ONE WRITE PER MOVE, AND NO DEBOUNCE. A move is a discrete act, so "write when it changes" and
   * "write once" are the same instruction here — this is not the Short Answer's continuous typing,
   * where a write policy was a real decision. What a debounce would spend is a window in which the
   * learner's most recent move is not saved, and what it would buy is fewer calls, which is the
   * HOST'S cost to manage: `A11Y-009` establishes the shape of that argument on the announcement
   * queue, and `STATE-014` puts state measurement on the host for the same reason. The host may
   * coalesce; it is the only party that can see how many widgets are writing.
   *
   * NOTHING VISIBLE CHANGES WHEN A WRITE FAILS, AND `STATE-019` IS WHY THAT IS NOT MERELY TIDINESS.
   * A widget must not present a learner's work as saved after a write it was told failed. This
   * widget presents nothing as saved at any point — there is no saved indicator and no autosave
   * label — so there is nothing to withdraw, and the requirement is satisfied by never having made
   * the claim.
   *
   * @returns {void}
   */
  persist() {
    const services = this.services;
    if (services === undefined) return;

    let record;
    try {
      record = encodeStateValue(this.currentOrder());
    } catch (error) {
      // The codec throws on an arrangement this widget could not have produced — it was read off
      // the items the widget itself rendered — which makes it this widget's own programming error
      // rather than a learner's Tuesday.
      console.error('[webnubs-ordering] Could not encode learner state.', error);
      return;
    }

    // Bounded by this widget's own deadline and its lifetime (CHANNEL-014, F-18). The call
    // never rejects: a host that throws, rejects or never answers settles as a failure code,
    // `transport`, `timeout` or `aborted`, which `onWriteSettled` reports.
    writeStateBounded(
      services,
      this.stateScope,
      record,
      this.calls.signal,
      this.constructor.stateDeadlineMs,
    ).then((answer) => this.onWriteSettled(answer));
  }

  /**
   * What a refused write does, which is to say what it does NOT do.
   *
   * THE ARRANGEMENT IS NOT SHORTENED AND NO ITEM IS DROPPED FROM IT, whatever the reason. An
   * over-budget refusal is the case this is written for: `STATE-014` reports it here, `STATE-016`
   * forbids the host shortening the payload to make it fit, and a widget that responded by
   * shortening it ITSELF would have performed the exact operation the requirement exists to
   * prevent, one layer up — and on this widget the shortening would silently delete an item from a
   * learner's answer. There is no branch below that inspects the code and reacts to it, and there
   * must not be.
   *
   * @param {{ok?: boolean, code?: string}} answer
   * @returns {void}
   */
  onWriteSettled(answer) {
    if (answer?.ok === true) return;
    const code = typeof answer?.code === 'string' ? answer.code : 'unknown';
    console.warn(
      `[webnubs-ordering] Learner state was not saved (${code}). ` +
        'The arrangement on screen is unaffected; only the saving of it failed.',
    );
  }

  // ── After every render ─────────────────────────────────────────────────────────────────────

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
