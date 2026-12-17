// The viewer's own decoration, as a string handed to a constructed stylesheet.
//
// ── WHY A CONSTRUCTED SHEET, AND NOT A STYLE ELEMENT ──
//
// The chrome lives inside the viewer's own shadow root (see `createStackHost` in
// `./mount.js`), and this string reaches it through `CSSStyleSheet.replaceSync` and
// `adoptedStyleSheets`. A content security policy governs `<style>` elements and parsed
// `style` attributes; it does not govern a sheet built in script. So a host page can run
// `style-src 'self'` with no `'unsafe-inline'` and the chrome still applies, and the
// viewer writes no stylesheet into the host's document at all: the rules below reach the
// viewer's own shadow root and nothing else, and the host's rules cannot reach in.
//
// ONE SHEET PER DOCUMENT, NOT ONE PER MODULE. A constructed sheet may only be adopted by
// the document whose `CSSStyleSheet` built it, and the deferred isolation tier puts the
// viewer in a frame's document. So the sheet is built from the target document's own
// constructor and cached against that document.
//
// The string is text and is never handed to anything that parses markup.
// `packages/eslint-config`'s `BANNED_FORMS` closes every such entry point repo-wide.
//
// ── FIVE RULES THAT ARE MECHANICALLY CHECKED, SO THEY ARE NOT PREFERENCES ──
//
//   Every custom property carries a FALLBACK (UI-SPEC W-2). A page that has not loaded
//   the token layer must still render a readable refusal — and the refusal is exactly
//   the surface most likely to be reached on a page where something did not load. The
//   fallback values below are transcribed from UI-SPEC's Colour and Spacing tables and
//   a fallback that disagrees with its token is a second palette nobody knows exists.
//
//   LOGICAL PROPERTIES ONLY (W-5, and Phase 3's L-4). The content language arrives from
//   the host under A11Y-010 and that includes Arabic and Hebrew. A physical `left`
//   anywhere puts the rail on the wrong side of a right-to-left refusal.
//
//   NO INNER SCROLLER (L-5). The viewer stacks an unbounded number of mount points, so
//   an inner scroll region here would nest a scroller inside the page's own and break
//   the 320px reflow requirement for everything below it.
//
//   NO TRUNCATION (L-3). Nothing here elides. A pinned URL cut off mid-path is a
//   diagnostic an operator cannot act on, which is the same failure as not printing it.
//
//   NO FIXED HEIGHTS on anything carrying text (WCAG 1.4.12). The skeleton has a
//   reserved MINIMUM block size and no maximum, so a text-spacing user stylesheet
//   lengthens it rather than clipping it.
//
// ── AND ONE ABSENCE THAT IS A DECISION ──
//
// The skeleton does not animate. A shimmer would need `prefers-reduced-motion` handling,
// and the honest accounting is that the animation buys a learner nothing here: the
// skeleton's job is to hold the widget's place in the flow, which a static box does
// exactly as well. An absent animation needs no motion preference and cannot be got
// wrong.
//
// This module imports nothing.

/**
 * The viewer chrome stylesheet.
 *
 * Class names are prefixed `wn-` and namespaced by block. The sheet is adopted only into
 * the viewer's own shadow root, so the shadow boundary is the isolation mechanism: an
 * embedder's stylesheet cannot reach these elements and these rules cannot reach the
 * embedder's. Its look is tuned from outside through the `--wn-*` tokens alone, which
 * inherit across the boundary.
 *
 * @type {string}
 */
export const CHROME_CSS = `
:host {
  display: block;
}

.wn-stack {
  display: flex;
  flex-direction: column;
  /* Widget to widget in the viewer's single-column stack (UI-SPEC L-1, E9 overflow). */
  gap: var(--wn-space-xl, 32px);
  inline-size: 100%;
  /* The viewer owns page width and the widget owns none of it (L-1), so there is no
     maximum here. An embedder that wants a measure sets one on the container it owns. */
  font-family: var(--wn-font-sans, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif);
  color: var(--wn-fg, #16191d);
}

.wn-mount {
  /* The widget's own place in the flow. Everything a mount point renders — skeleton,
     element, or refusal — renders inside this box, which is what makes M-1's "at the
     widget's own place" a structural fact rather than a positioning trick. */
  display: block;
  inline-size: 100%;
  min-inline-size: 0;
}

.wn-mount__skeleton {
  /* Reserved, not fixed. The widget's real height is unknowable before it loads, so
     what this guarantees is that the widget appears WHERE the skeleton was rather than
     that the page never changes height — see mount.js for the honest version of that
     claim and the assertion that measures it. */
  min-block-size: var(--wn-mount-skeleton-block-size, 160px);
  /* The reserved size is the OUTER size. Without this the border adds two pixels the
     token never mentioned, and a reserved box that is not the size it declares is the
     reflow this element exists to prevent, off by exactly the border width. */
  box-sizing: border-box;
  background-color: var(--wn-surface-panel, #f1f3f5);
  border: var(--wn-border-width, 1px) solid var(--wn-border-subtle, #c4cad2);
  border-radius: var(--wn-radius, 4px);
}

.wn-mount__notice {
  /* A tint is a fill, never a boundary (UI-SPEC Colour). The region is identified by
     its rail, which is the element that meets 1.4.11; a later pass that drops the rail
     because "the tint already shows the region" removes the only part that conforms. */
  background-color: var(--wn-danger-tint, #fcecea);
  border-inline-start: var(--wn-invalid-rail-width, 3px) solid var(--wn-danger, #8f1e18);
  padding: var(--wn-space-md, 16px);
  display: flex;
  flex-direction: column;
  gap: var(--wn-space-sm, 8px);
}

.wn-mount__notice-heading {
  margin: 0;
  font-size: var(--wn-font-size-heading, 20px);
  font-weight: var(--wn-font-weight-heading, 600);
  line-height: 1.2;
  color: var(--wn-fg, #16191d);
}

.wn-mount__notice-body,
.wn-mount__notice-cause {
  margin: 0;
  font-size: var(--wn-font-size-body, 16px);
  font-weight: var(--wn-font-weight-body, 400);
  line-height: 1.5;
  color: var(--wn-fg, #16191d);
}

.wn-notice {
  /* UI-SPEC Surface 1. THE SAME DANGER TREATMENT AS THE MOUNT POINT'S REFUSAL AND AS THE
     substrate's host-absent banner, and the sameness is the requirement: a learner who
     has seen one of the three must recognise the next. Three stylesheets would be three
     places for one treatment to drift, which is why this rule lives beside the mount
     point's rather than inside the notice module. (No backticks in this string: it is a
     template literal, and one would end it.)

     A tint is a fill and never a boundary. The rail is what meets 1.4.11 — the tint is
     1.15:1 against white — so a later pass that drops the rail because "the tint already
     shows the region" removes the only conforming part. */
  background-color: var(--wn-danger-tint, #fcecea);
  border-inline-start: var(--wn-invalid-rail-width, 3px) solid var(--wn-danger, #8f1e18);
  box-sizing: border-box;
  padding: var(--wn-space-md, 16px);
  /* Viewer chrome banner to first widget. The stack's own gap applies as well, so the
     measured distance is at least this — which is the direction that cannot be wrong. */
  margin-block-end: var(--wn-space-2xl, 48px);
  display: flex;
  flex-direction: column;
  gap: var(--wn-space-sm, 8px);
  /* NO INNER SCROLLER AND NO FIXED HEIGHT (L-5, WCAG 1.4.12). However many widgets are
     named, the banner grows and the page lengthens. A scroller here would hide the
     later names behind a gesture, on the surface whose whole job is naming them. */
  overflow-wrap: anywhere;
}

.wn-notice__heading {
  margin: 0;
  font-size: var(--wn-font-size-heading, 20px);
  font-weight: var(--wn-font-weight-heading, 600);
  line-height: 1.2;
  color: var(--wn-danger, #8f1e18);
}

.wn-notice__heading:focus-visible {
  /* The host moves focus here once, so the ring has to be visible when it lands. The
     offset is load-bearing: it exposes the tint behind the ring, which is what carries
     the ring's own contrast. */
  outline: var(--wn-focus-ring-width, 2px) solid var(--wn-accent, #154a9e);
  outline-offset: var(--wn-focus-ring-offset, 2px);
}

.wn-notice__body {
  margin: 0;
  font-size: var(--wn-font-size-body, 16px);
  font-weight: var(--wn-font-weight-body, 400);
  line-height: 1.5;
  color: var(--wn-fg, #16191d);
}

.wn-notice__list {
  margin: 0;
  padding-inline-start: var(--wn-space-md, 16px);
  display: flex;
  flex-direction: column;
  gap: var(--wn-space-xs, 4px);
}

.wn-notice__item,
.wn-notice__title {
  /* An authored title is arbitrary text of arbitrary length in an arbitrary language.
     It WRAPS — it is never elided (L-3), because a truncated name is a name a learner
     cannot match to the activity they were working in, which is the one thing this
     surface exists to let them do. */
  overflow-wrap: anywhere;
  font-size: var(--wn-font-size-body, 16px);
  line-height: 1.5;
  color: var(--wn-fg, #16191d);
}

.wn-mount__url {
  /* The pinned URL is long by construction — an origin, a package, a version, and a
     content hash — and it contains no spaces, so without this it is a single unbreakable
     token that forces horizontal scrolling at the 320px reflow width (L-2, L-6). It
     breaks; it does not truncate and it does not scroll. */
  overflow-wrap: anywhere;
  word-break: normal;
  hyphens: none;
  color: var(--wn-fg-muted-strong, #424a57);
}
`;

/** @type {WeakMap<Document, CSSStyleSheet | Readonly<{cssText: string}>>} */
const sheets = new WeakMap();

/**
 * The chrome stylesheet for one document, built once and cached against it.
 *
 * Built from `ownerDocument.defaultView.CSSStyleSheet`, never from a global, because a
 * sheet is adoptable only by the document that constructed it.
 *
 * WHERE THERE IS NO `CSSStyleSheet` (Node, a server renderer) this returns a frozen
 * `{ cssText }`, as `@webnubs/widget-base`'s preference sheet does. It never falls back to
 * a `<style>` element.
 *
 * @param {Document} ownerDocument
 * @returns {CSSStyleSheet | Readonly<{cssText: string}>}
 */
export function chromeStyleSheet(ownerDocument) {
  let sheet = sheets.get(ownerDocument);
  if (sheet === undefined) {
    const Sheet = ownerDocument?.defaultView?.CSSStyleSheet;
    if (typeof Sheet === 'function') {
      const built = new Sheet();
      built.replaceSync(CHROME_CSS);
      sheet = built;
    } else {
      sheet = Object.freeze({ cssText: CHROME_CSS });
    }
    sheets.set(ownerDocument, sheet);
  }
  return sheet;
}

/**
 * Adopt the chrome stylesheet into one of the viewer's own shadow roots, once.
 *
 * Idempotent by identity: two calls on one root leave one sheet. A root with no
 * `adoptedStyleSheets` (Node) is left alone, and so is a root in a document with no window
 * (`document.implementation.createHTMLDocument`): such a document has no constructor to
 * build a sheet it may adopt, and it renders nothing for a sheet to style.
 *
 * @param {ShadowRoot} shadowRoot
 * @returns {void}
 */
export function adoptChromeStyles(shadowRoot) {
  if (!shadowRoot || !Array.isArray(shadowRoot.adoptedStyleSheets)) return;
  const sheet = chromeStyleSheet(shadowRoot.ownerDocument);
  if (typeof (/** @type {any} */ (sheet).replaceSync) !== 'function') return;
  if (shadowRoot.adoptedStyleSheets.includes(/** @type {CSSStyleSheet} */ (sheet))) return;
  shadowRoot.adoptedStyleSheets = [...shadowRoot.adoptedStyleSheets, /** @type {CSSStyleSheet} */ (sheet)];
}
