// The learner's pushed preferences (A11Y-011), applied the same way in every widget.
//
// A widget puts `preferenceClasses(this)` on its root element, which must also carry the class
// `root` (the rules match `.root.contrast-more` and `.root.reduced-motion`), and adopts
// `preferenceStyleSheet()` in its shadow root (a Lit widget lists it in `static styles`; a plain
// `HTMLElement` adds it to `shadowRoot.adoptedStyleSheets`). Nothing here reads a media feature:
// the host pushes `reducedMotion` and `contrast`, and A11Y-012 forbids reading them any other way.
//
// RAISED CONTRAST KEEPS THE PAGE'S THEME. It raises what the theme already is: muted text and
// borders become full-strength text, borders thicken, and text and surface stay the theme's own
// (a dark theme stays dark). A theme that wants different raised-contrast colours sets
// `--wn-contrast-more-fg`, `-surface`, `-accent`, `-danger` and `-success`; with no theme at all it is black
// on white, as before.
//
// WHY THE THEME IS CAPTURED ON `:host` UNDER `--_wn-*` NAMES. A rule cannot say
// `--wn-fg: var(--wn-contrast-more-fg, var(--wn-fg))`: a custom property that refers to itself
// is a cycle, and CSS throws the value away. So `:host` reads the inherited theme into private
// names and the root rewrites the public tokens from those. The private names start `--_wn-`
// so a theme-coverage scan of `var(--wn-…)` never takes them for theme tokens. An accent,
// danger or success with no theme value is left invalid on purpose, so the widget's own
// `var(--wn-accent, <default>)` fallback applies.
//
// This module imports nothing, like the rest of the main entry.

export const PREFERENCE_CSS = `
:host {
  --_wn-pref-fg: var(--wn-contrast-more-fg, var(--wn-fg, #000000));
  --_wn-pref-surface: var(--wn-contrast-more-surface, var(--wn-surface, #ffffff));
  --_wn-pref-accent: var(--wn-contrast-more-accent, var(--wn-accent));
  --_wn-pref-danger: var(--wn-contrast-more-danger, var(--wn-danger));
  --_wn-pref-success: var(--wn-contrast-more-success, var(--wn-success));
}
.root.contrast-more {
  --wn-fg: var(--_wn-pref-fg);
  --wn-surface: var(--_wn-pref-surface);
  --wn-fg-muted: var(--_wn-pref-fg);
  --wn-fg-muted-strong: var(--_wn-pref-fg);
  --wn-border: var(--_wn-pref-fg);
  --wn-border-subtle: var(--_wn-pref-fg);
  --wn-accent: var(--_wn-pref-accent);
  --wn-danger: var(--_wn-pref-danger);
  --wn-success: var(--_wn-pref-success);
  --wn-border-width: var(--wn-border-width-strong, 2px);
}
.root.reduced-motion {
  --wn-motion-duration: 0ms;
  --wn-motion-duration-flip: 0ms;
}
`;

/** @type {CSSStyleSheet | Readonly<{cssText: string}> | undefined} */
let sheet;

/**
 * The shared stylesheet, built on first call.
 *
 * WHERE THERE IS NO `CSSStyleSheet` (Node, a server renderer) this returns a frozen
 * `{ cssText }` instead of throwing. Lit's Node build supplies a stand-in custom element
 * registry, so merely defining a widget there reads its styles; Lit passes any style value
 * through in that mode, and server renderers read `cssText`. A browser always gets the real
 * sheet.
 *
 * @returns {CSSStyleSheet | Readonly<{cssText: string}>}
 */
export function preferenceStyleSheet() {
  if (sheet === undefined) {
    if (typeof globalThis.CSSStyleSheet === 'function') {
      const built = new CSSStyleSheet();
      built.replaceSync(PREFERENCE_CSS);
      sheet = built;
    } else {
      sheet = Object.freeze({ cssText: PREFERENCE_CSS });
    }
  }
  return sheet;
}

/**
 * The class names for a widget's root: `reduced-motion` when `reducedMotion` is `true`, and
 * `contrast-more` when `contrast` is `'more'`. Any other value, `less` and `custom` included,
 * raises nothing (A11Y-011 has a widget treat a value it does not act on as `no-preference`).
 *
 * @param {{reducedMotion?: unknown, contrast?: unknown}} element
 * @returns {string}
 */
export function preferenceClasses({ reducedMotion, contrast }) {
  const classes = [];
  if (reducedMotion === true) classes.push('reduced-motion');
  if (contrast === 'more') classes.push('contrast-more');
  return classes.join(' ');
}
