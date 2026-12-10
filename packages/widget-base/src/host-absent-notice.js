// UI-SPEC Surface 2: the banner an orphaned widget shows a learner.
//
// OWNED BY THE SUBSTRATE AND NOT BY THE VIEWER, WHICH IS THE ONE STRUCTURAL FACT
// EVERYTHING ELSE HERE FOLLOWS FROM. The condition being reported is *the viewer failed
// to boot*, so the viewer is by definition not available to render anything about it. A
// notice that lived in viewer chrome would be a notice that exists in exactly the cases
// nobody needs it and is absent in the one case it was written for.
//
// THREE CONSTRAINTS MATTER AS MUCH AS WHAT IT DOES, AND EACH ONE IS A REQUIREMENT RATHER
// THAN A PREFERENCE:
//
//   1. IT IS NEVER SPOKEN. There is no host, so there is no announcement service to call,
//      and A11Y-005 forbids a widget creating a live region to compensate — including by
//      reaching for a role that carries live semantics implicitly. One region exists
//      page-wide and the host owns it; a widget that invents one because no host turned
//      up has committed a conformance violation, not found a workaround. Being FIRST IN
//      READING ORDER inside the root is the whole of what carries this to a screen
//      reader, which is why the insertion below is at the top and not at the bottom.
//   2. IT NEVER TAKES FOCUS. No host means no host-initiated focus move, and a widget
//      moving focus on its own initiative is forbidden outright — it produces the race
//      the ordering rules exist to prevent while being invisible to the host that is
//      supposed to sequence it. The notice therefore carries no focus call, no tabindex,
//      and nothing autofocusing.
//   3. AT MOST ONE PER WIDGET (UI-SPEC V-2). A page of six orphaned widgets shows six
//      in-widget banners and no viewer banner. That is correct rather than noisy: each of
//      the six is separately not recording, and a single page-level banner would be a
//      claim about a page nothing is left running on.
//
// DOM IS BUILT, NEVER PARSED. Every node below comes from `createElement` and every
// string lands in `textContent`. That is the project's locked rich-text constraint and it
// applies to the substrate's own chrome exactly as it applies to a learner's content —
// the moment an exception is made for "our own strings", the rule has become a habit.
//
// The styles are a string handed to a constructed sheet's `replaceSync` and adopted, never
// a style element: a stylesheet is not markup, and a sheet built in script is the one form
// a strict `style-src` does not refuse. `packages/conformance/fixtures/reference-vanilla-widget`
// does it this way and this file follows it deliberately, because a third party copying
// that fixture must not find the substrate doing something the fixture is not allowed to.
//
// This module imports `./codes.js`. Nothing else, and no bare specifier — it is reachable
// from the main entry, which a test walks.

import { HOST_EXPECTED_ATTRIBUTE } from './codes.js';

/**
 * The exposed part name (UI-SPEC W-3).
 *
 * EXPOSED, NEVER REQUIRED, AND THE DIFFERENCE IS A CONFORMANCE BOUNDARY RATHER THAN A
 * documentation nicety. Nothing in the viewer, the host, a conformance test, or the
 * protocol itself may depend on any part existing on a widget, and a widget that exposes
 * no part at all is fully conformant. Making a part mandatory would put a styling hook
 * inside the conformance gate, and a third-party implementer would then fail the suite
 * for a reason with nothing to do with the protocol.
 *
 * It is published so that two widgets which both choose to expose it are themeable by one
 * stylesheet — a convention whose value depends on it staying optional.
 */
export const HOST_ABSENT_PART = 'host-absent';

/** The class the styles below are scoped to. Not a public name; use the part. */
const NOTICE_CLASS = 'wn-host-absent';

/**
 * The `en` source copy for this surface.
 *
 * FIXED CHROME WITH NOTHING INTERPOLATED INTO IT, AND THAT IS TWO PROPERTIES AT ONCE. It
 * has no long-text overflow path, because there is no authored title or byte count that
 * could arrive arbitrarily long (UI-SPEC E7). And it discloses nothing: the operator's
 * half of this condition goes to the console and the learner's half is these two
 * sentences, which is C-2 — the consequence in plain terms first, the cause second, and
 * the numbers nowhere near the person who cannot act on them.
 *
 * It also never blames the learner (C-1). A page that failed to finish loading is not
 * anything they did, the copy says so in the second person, and it names who to tell.
 *
 * A parameter with a default rather than a literal in the render path, so a widget bundle
 * with a real catalog passes its own strings in and this object is only the source of
 * record for what those strings have to say.
 */
export const HOST_ABSENT_STRINGS = Object.freeze({
  heading: 'This activity is not connected',
  body:
    'This page did not finish loading, so your answers and your score are not being ' +
    'recorded. You can still use the activity, but nothing you do here will be saved. ' +
    'Reload the page, and tell your instructor if it happens again.',
});

/**
 * The banner's own styles.
 *
 * EVERY CUSTOM-PROPERTY REFERENCE CARRIES A FALLBACK EQUAL TO ITS DOCUMENTED DEFAULT, AND
 * THIS IS THE SURFACE WHERE THAT RULE IS NOT A FORMALITY. UI-SPEC W-2 makes a
 * fallback-less reference in a widget a STANDALONE-005 violation, because a widget with
 * no host has no token layer either — the reference resolves to the initial value, text
 * goes transparent or black against a background that collapsed with it, and the widget
 * renders unreadable while every test that happens to have a viewer loaded keeps passing.
 * This banner renders EXACTLY WHEN NO HOST IS PRESENT. A missing fallback here is
 * guaranteed to bite rather than merely likely to, which makes it the purest possible
 * instance of the failure the rule exists to prevent.
 *
 * The values are the phase's Color and Spacing tables, unchanged. A fallback that
 * disagrees with its token is a second palette nobody knows exists.
 *
 * The tint is a fill and a fill is never a boundary — 1.15:1 against white, far under
 * 3:1. What identifies the region is the inline-start rail in `--wn-danger` at 8.87:1.
 * Dropping the rail on the grounds that the tint already shows the region would remove
 * the only element meeting 1.4.11.
 *
 * Logical properties throughout (W-5). The content language arrives from the host and
 * that includes Arabic and Hebrew, so a physical `border-left` here would put the rail on
 * the wrong side of half the widget's audience — on the surface that exists to be noticed.
 *
 * No scroller and no fixed height. The banner wraps within the widget's own root and the
 * page gets longer (UI-SPEC E7 `overflow`); a fixed height is the standard way to fail
 * 1.4.12 text spacing.
 */
const NOTICE_STYLES = `
  .${NOTICE_CLASS} {
    display: block;
    box-sizing: border-box;
    background-color: var(--wn-danger-tint, #fcecea);
    border-inline-start: var(--wn-invalid-rail-width, 3px) solid var(--wn-danger, #8f1e18);
    padding-block: var(--wn-space-md, 16px);
    padding-inline: var(--wn-space-md, 16px);
    margin-block-end: var(--wn-space-md, 16px);
    font-family: var(--wn-font-sans, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif);
    overflow-wrap: anywhere;
  }

  .${NOTICE_CLASS}__heading {
    margin-block: 0 var(--wn-space-sm, 8px);
    margin-inline: 0;
    font-size: 20px;
    font-weight: 600;
    line-height: 1.2;
    color: var(--wn-danger, #8f1e18);
  }

  .${NOTICE_CLASS}__body {
    margin-block: 0;
    margin-inline: 0;
    font-size: 16px;
    font-weight: 400;
    line-height: 1.5;
    color: var(--wn-fg, #16191d);
  }
`;

/**
 * Every root that has already been given a banner (UI-SPEC V-2).
 *
 * A `WeakSet`, so a widget that is discarded takes its entry with it. A `Set` would hold
 * every root a long-lived page ever mounted, which on a page of paged content is an
 * unbounded leak that looks like nothing at all — the same reasoning the connection map
 * in `./index.js` is built on.
 *
 * Membership rather than a query against the root's own children, deliberately. "At most
 * one per widget" is a claim about how many times this ran, and a widget whose banner was
 * removed by a page's own script must not quietly grow a second one.
 */
const rendered = new WeakSet();

/** @type {WeakMap<object, CSSStyleSheet>} One sheet per document. */
const sheets = new WeakMap();

/**
 * Adopt the banner's styles into the node that holds the widget's root, once.
 *
 * AN ADOPTED SHEET AND NEVER A STYLE ELEMENT. A page under `style-src 'self'` refuses a
 * `<style>` element and leaves the banner unstyled; a content security policy does not
 * govern a sheet built in script.
 *
 * INTO `root.getRootNode()`: the widget's own shadow root ordinarily; for a widget that
 * renders into the light, whatever tree it sits in — a host's shadow root when a host
 * mounted it there, the document only when the widget was placed directly in a page. The
 * rules are scoped to the banner's own class, so they style nothing else wherever they land.
 *
 * Built from the document's own window (`ownerDocument.defaultView`), never a global: a
 * sheet may be adopted only by the document that constructed it, and this module reaches
 * for no global (`test/no-lit-in-main.test.js`). Where there is no `CSSStyleSheet` (Node,
 * a document with no window) nothing is adopted and the banner renders unstyled, which
 * is still readable text in reading order.
 *
 * @param {any} root
 * @param {any} ownerDocument
 * @returns {void}
 */
function adoptNoticeStyles(root, ownerDocument) {
  const target = typeof root?.getRootNode === 'function' ? root.getRootNode() : root;
  if (!Array.isArray(target?.adoptedStyleSheets)) return;

  let sheet = sheets.get(ownerDocument);
  if (sheet === undefined) {
    const Sheet = ownerDocument?.defaultView?.CSSStyleSheet;
    if (typeof Sheet !== 'function') return;
    sheet = new Sheet();
    /** @type {CSSStyleSheet} */ (sheet).replaceSync(NOTICE_STYLES);
    sheets.set(ownerDocument, /** @type {CSSStyleSheet} */ (sheet));
  }

  if (target.adoptedStyleSheets.includes(sheet)) return;
  target.adoptedStyleSheets = [...target.adoptedStyleSheets, sheet];
}

/**
 * Render the host-absent banner into a widget's own root, above its content.
 *
 * Called when discovery reported that a host was expected on this page and none answered.
 * The widget goes on rendering and stays fully usable — it is not the broken thing.
 *
 * The banner's styles are a constructed sheet appended to the root's `adoptedStyleSheets`.
 * A widget that later ASSIGNS that list (`root.adoptedStyleSheets = [own]`) drops the
 * banner's sheet with it; append instead (`[...root.adoptedStyleSheets, own]`). A Lit
 * widget is safe as it is: Lit adopts its styles when it creates the root, before any
 * banner renders.
 *
 * @param {ParentNode & {ownerDocument?: Document, host?: Element, firstChild?: ChildNode}} root
 *   The widget's own root. A shadow root ordinarily, and the element itself for a widget
 *   that renders into the light. Nodes are created from `root.ownerDocument` rather than
 *   from any global, for the reason discovery reads the marker the same way: the substrate
 *   reaches for no global, a test walks its graph to keep that true, and inside the
 *   deferred isolation tier the element's own owning page is the frame's.
 * @param {{heading: string, body: string}} [strings] The catalog entry. Defaults to the
 *   `en` source copy above.
 * @returns {void}
 */
export function renderHostAbsentNotice(root, strings = HOST_ABSENT_STRINGS) {
  if (rendered.has(root)) return;

  const ownerDocument = root?.ownerDocument;
  if (typeof ownerDocument?.createElement !== 'function') return;

  rendered.add(root);

  const notice = ownerDocument.createElement('div');
  notice.setAttribute('part', HOST_ABSENT_PART);
  notice.className = NOTICE_CLASS;

  adoptNoticeStyles(root, ownerDocument);

  // Two paragraphs rather than a heading element, and the choice is worth stating because
  // the type role is called Heading. A widget cannot know its own place in a page's
  // heading outline — it is one component in someone else's page — so any level it picked
  // would be wrong somewhere, and a heading at the wrong level is worse for the reader
  // navigating by headings than no heading at all. The contract names reading-order
  // primacy as the mechanism that carries this notice, not heading navigation, and the
  // refusal notice in `./lit.js` sets the same precedent one surface over.
  const heading = ownerDocument.createElement('p');
  heading.className = `${NOTICE_CLASS}__heading`;
  heading.textContent = strings.heading;
  notice.appendChild(heading);

  const body = ownerDocument.createElement('p');
  body.className = `${NOTICE_CLASS}__body`;
  body.textContent = strings.body;
  notice.appendChild(body);

  // FIRST, AND THE POSITION IS THE ACCESSIBILITY MECHANISM RATHER THAN A LAYOUT OPINION.
  // Nothing announces this notice and nothing may, so where it sits in the reading order
  // is the entire means by which a learner using a screen reader encounters it before the
  // activity it is about.
  root.insertBefore(notice, root.firstChild ?? null);

  emitOperatorDiagnostic(root);
}

/**
 * The operator's half of the same condition, kept separate from the learner's.
 *
 * TWO AUDIENCES, TWO SURFACES, AND NEITHER GETS THE OTHER'S TEXT. The learner is told the
 * consequence in plain words; whoever assembled the page is told which widget, what the
 * page claimed, and what the widget did about it — the facts that make it fixable and
 * that mean nothing to a learner.
 *
 * No stack and no internal path. Whoever is debugging the page has their own tools; a
 * module path in a console a learner may have open is a disclosure nobody authorised.
 *
 * Reaching for a platform global here where `discovery.js` may not is a real difference
 * rather than an inconsistency. Discovery runs for every widget on every page including
 * the genuinely bare one, and it stays a pure function of the element it was handed.
 * This function runs only on a page that is already broken and exists solely to say so,
 * and the console is the one reporting surface present in every environment a widget can
 * run in.
 *
 * Emitted from inside the create path, so it fires exactly as often as a banner appears —
 * once per widget. A diagnostic that repeated on every re-render would bury itself.
 *
 * @param {{host?: Element, localName?: string}} root
 * @returns {void}
 */
function emitOperatorDiagnostic(root) {
  const name = root?.host?.localName ?? root?.localName ?? 'an unnamed widget';

  console.warn(
    `webnubs: <${name}> is not recording. This page set ${HOST_EXPECTED_ATTRIBUTE} on its ` +
      'root element, so a host was expected here, and nothing answered the discovery ' +
      'event. The widget has adopted the no-op default host and every state write and ' +
      'every telemetry event it makes is being discarded. The most likely cause is a ' +
      'viewer that did not finish booting.',
  );
}
