// The token layer and the icon set, asserted over the files themselves.
//
// These run in the `node` project rather than the browser one on purpose. Nothing
// here is a question about layout: it is whether the stylesheet DEFINES the
// contract's tokens, whether it uses a physical direction property, and whether an
// icon is built as a vector node or as a string. All three are properties of the
// source text and of a vnode object, and both are readable without a browser.
// Whether the tokens then produce the right layout is `render-builtins.test.js`,
// which does need one.
//
// ANTI-VACUITY IS NOT OPTIONAL HERE AND IT IS SUBTLER THAN USUAL, because the
// central check is "this list of names all appear". A file read that returned ''
// would report every name missing and fail loudly, which is the good direction —
// but a checker that reported nothing missing whatever it was given would pass
// forever. So the checker is run against a name that is deliberately not in the
// file, and asserted to report it. That is the negative proof.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ICONS } from '../src/icons.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const TOKENS = resolve(HERE, '../src/tokens.css');
const ICONS_SOURCE = resolve(HERE, '../src/icons.js');

const stylesheet = readFileSync(TOKENS, 'utf8');
const iconsSource = readFileSync(ICONS_SOURCE, 'utf8');

/**
 * Every token name `03-UI-SPEC.md` tabulates, written out here rather than
 * derived from the stylesheet.
 *
 * DERIVING THE LIST FROM THE FILE UNDER TEST WOULD BE THE VACUOUS VERSION OF THIS
 * CHECK: a stylesheet that defined three tokens would satisfy a list read out of
 * itself. The list is a transcription of the contract, so deleting a declaration
 * is a failing test and adding an undeclared token to the contract is one too.
 */
const CONTRACT_TOKENS = Object.freeze({
  spacing: [
    '--wn-space-xs',
    '--wn-space-sm',
    '--wn-space-md',
    '--wn-space-lg',
    '--wn-space-xl',
    '--wn-space-2xl',
    '--wn-space-3xl',
    '--wn-target-min',
    '--wn-border-width',
    '--wn-border-width-strong',
    '--wn-focus-ring-width',
    '--wn-focus-ring-offset',
    '--wn-invalid-rail-width',
  ],
  typography: [
    '--wn-font-sans',
    '--wn-font-mono',
    '--wn-font-size-body',
    '--wn-line-height-body',
    '--wn-font-weight-body',
    '--wn-font-size-label',
    '--wn-line-height-label',
    '--wn-font-weight-label',
    '--wn-font-weight-regular',
    '--wn-font-size-heading',
    '--wn-line-height-heading',
    '--wn-font-weight-heading',
    '--wn-font-size-display',
    '--wn-line-height-display',
  ],
  colour: [
    '--wn-surface',
    '--wn-surface-panel',
    '--wn-surface-sunken',
    '--wn-accent',
    '--wn-danger',
    '--wn-fg',
    '--wn-fg-muted',
    '--wn-border',
    '--wn-border-subtle',
    '--wn-accent-tint',
    '--wn-danger-tint',
    '--wn-on-accent',
    '--wn-on-danger',
  ],
  motion: ['--wn-motion-duration'],
  layout: ['--wn-form-max-inline-size', '--wn-preview-inline-size'],
});

/** The selector the studio's token layer stops at. */
const STAGE = '.wn-preview__stage';

/**
 * The body of a rule, by selector.
 *
 * @param {string} selector
 * @returns {string}
 */
function ruleBody(selector) {
  const opened = stylesheet.indexOf(`${selector} {`);
  if (opened === -1) return '';
  return stylesheet.slice(opened, stylesheet.indexOf('\n}', opened));
}

/**
 * Every custom property the studio's scope root DECLARES, read out of the file.
 *
 * DERIVED RATHER THAN TRANSCRIBED, WHICH IS THE OPPOSITE CHOICE FROM
 * `CONTRACT_TOKENS` ABOVE — AND BOTH ARE RIGHT, FOR DIFFERENT QUESTIONS. That list is
 * a transcription because the question it answers is "does the stylesheet match the
 * contract", and a list read out of the file under test would answer it by definition.
 * The question HERE is "does the reset cover whatever the studio declares", which is a
 * relationship between two blocks of the same file — so the list has to come from the
 * file, or the check becomes a second list to maintain and the token added next year
 * is missing from both.
 *
 * @returns {string[]}
 */
function declaredOnScopeRoot() {
  return [...ruleBody('.wn-studio').matchAll(/^\s*(--wn-[a-z0-9-]+)\s*:/gm)].map((m) => m[1]);
}

/**
 * The names a rule body does not reset to `initial`.
 *
 * @param {string} body
 * @param {ReadonlyArray<string>} names
 * @returns {string[]}
 */
function unreset(body, names) {
  return names.filter((name) => !new RegExp(`^\\s*${name}\\s*:\\s*initial\\s*;`, 'm').test(body));
}

/**
 * The names a list declares that the stylesheet does not DECLARE.
 *
 * Declaration rather than mention: `--wn-space-md` appearing only inside a
 * `var(…)` reference would satisfy a substring search while defining nothing, and
 * a token that is only ever referenced is a token that resolves to nothing.
 *
 * @param {ReadonlyArray<string>} names
 * @returns {string[]}
 */
function undeclared(names) {
  return names.filter((name) => !new RegExp(`^\\s*${name}\\s*:`, 'm').test(stylesheet));
}

/**
 * The physical-property count, reproducing the plan's grep exactly.
 *
 * Comment lines are filtered FIRST — every comment line in `tokens.css` begins
 * with the comment opener for precisely this reason — so that the prose explaining
 * why a physical property is refused cannot itself be counted as one. That is not
 * hypothetical: a sentence naming the properties it forbids is the natural way to
 * write the comment, and it would fail this check.
 *
 * @returns {string[]} The offending lines, so a failure names them.
 */
function physicalPropertyLines() {
  return stylesheet
    .split('\n')
    .filter((line) => !/^\s*\/\*/.test(line))
    .filter((line) =>
      /(^|[^-a-z])(left|right|margin-left|margin-right|padding-left|padding-right):/.test(line),
    );
}

describe('the stylesheet was read rather than assumed', () => {
  it('read a real file', () => {
    // First, and not optional. Every assertion below is satisfied by '' in one
    // direction or the other, and the two directions disagree about which — so
    // neither of them is evidence until this one passes.
    expect(stylesheet.length).toBeGreaterThan(2000);
    expect(stylesheet).toContain('.wn-studio');
  });

  it('reports a name that is not there, so the checker is known to be able to fail', () => {
    // The negative proof. `undeclared` returning [] for everything is
    // indistinguishable from a complete stylesheet unless something establishes
    // that it can return a name at all.
    expect(undeclared(['--wn-not-a-real-token'])).toEqual(['--wn-not-a-real-token']);
  });
});

describe('every token the UI contract tabulates is declared', () => {
  // One case per table, so a failure names which table drifted rather than
  // handing back one list of thirty names.
  for (const [table, names] of Object.entries(CONTRACT_TOKENS)) {
    it(`declares the ${table} tokens`, () => {
      expect(names.length).toBeGreaterThan(0);
      // A list rather than a count: a count says something is missing, a list says
      // which declaration to write.
      expect(undeclared(names)).toEqual([]);
    });
  }

  it('declares them on the single scope root the theming contract names', () => {
    // UI-SPEC T-1: the full set has to be defined on ONE ancestor class, because
    // an inherited custom property is the only channel that reaches inside a
    // custom field's shadow root. A set split across two selectors would theme
    // whichever half the field happened to be under.
    const scopeRoot = stylesheet.slice(
      stylesheet.indexOf('.wn-studio {'),
      stylesheet.indexOf('\n}', stylesheet.indexOf('.wn-studio {')),
    );

    expect(scopeRoot.length).toBeGreaterThan(1000);

    const everyName = Object.values(CONTRACT_TOKENS).flat();
    const outside = everyName.filter(
      (name) => !new RegExp(`^\\s*${name}\\s*:`, 'm').test(scopeRoot),
    );
    expect(outside).toEqual([]);
  });
});

describe('the stylesheet uses logical properties only', () => {
  it('filtered comments before counting, and still had code to count', () => {
    // The second half of the anti-vacuity assertion, and the one the comment
    // filter makes necessary: a filter that ate the whole file would report zero
    // physical properties forever.
    const code = stylesheet
      .split('\n')
      .filter((line) => !/^\s*\/\*/.test(line))
      .join('\n');

    expect(code.length).toBeGreaterThan(600);
    expect(code).toContain('--wn-space-md');
  });

  it('names no physical direction property outside a comment', () => {
    expect(physicalPropertyLines()).toEqual([]);
  });

  it('would catch one if it were there', () => {
    // The checker proven against a manufactured violation, without touching the
    // file it guards. Same discipline `assertTotalOverVocabulary` follows in
    // `src/adapt/builtins.js`.
    const violating = ['.wn-field {', '  margin-left: 8px;', '}'].join('\n');
    const offenders = violating
      .split('\n')
      .filter((line) => !/^\s*\/\*/.test(line))
      .filter((line) =>
        /(^|[^-a-z])(left|right|margin-left|margin-right|padding-left|padding-right):/.test(line),
      );

    expect(offenders).toEqual(['  margin-left: 8px;']);
  });
});

describe('motion is a token, and reduced motion sets it to zero', () => {
  it('carries a reduced-motion query that zeroes the duration on the scope root', () => {
    const query = stylesheet.slice(stylesheet.indexOf('@media (prefers-reduced-motion: reduce)'));

    expect(query).toContain('@media (prefers-reduced-motion: reduce)');
    expect(query).toContain('.wn-studio');
    expect(/--wn-motion-duration\s*:\s*0ms/.test(query)).toBe(true);
  });
});

describe('the icons are vector nodes and not markup', () => {
  const names = Object.keys(ICONS);

  it('is the closed set of six the UI contract names', () => {
    expect(names).toEqual(['add', 'remove', 'grip', 'disclosure', 'error', 'info']);
  });

  for (const name of Object.keys(ICONS)) {
    it(`builds ${name} as a vector element with at least one shape`, () => {
      const vnode = ICONS[name]();

      // The node's type is the element name itself rather than a string of
      // markup. There is no path here on which a string is parsed as markup,
      // which is the property rather than a consequence of one.
      expect(vnode.type).toBe('svg');
      expect(Array.isArray(vnode.children)).toBe(true);
      expect(vnode.children.length).toBeGreaterThanOrEqual(1);
      expect(vnode.children.every((child) => typeof child.type === 'string')).toBe(true);
    });

    it(`hides ${name} from assistive technology and draws it in the inherited colour`, () => {
      const vnode = ICONS[name]();

      // Every control bearing an icon also bears its visible localised text, so
      // an exposed icon would duplicate the name beside it.
      expect(vnode.props['aria-hidden']).toBe('true');
      expect(vnode.props.focusable).toBe('false');
      expect(vnode.props.stroke).toBe('currentColor');
      expect(vnode.props.fill).toBe('none');
      expect(vnode.props.viewBox).toBe('0 0 16 16');
    });
  }

  it('declares no import from the render library', () => {
    // `FormKitIcon` renders by assigning a markup string into the document. It is
    // named in `@webnubs/eslint-config`'s restricted-import list for that reason,
    // and this is the same refusal asserted from the other side — the lint rule
    // would catch the import, and this catches the whole package.
    expect(iconsSource).not.toMatch(/from\s*'@formkit\//);
    expect(iconsSource).toContain("from 'vue'");
  });

  it('forms no markup string anywhere in its source', () => {
    // A stricter statement of the same property than "does not import the icon
    // component": an icon stored as `'<svg …>'` and interpolated would pass the
    // import check and fail this one.
    expect(iconsSource).not.toMatch(/['"`]\s*<svg/i);
    expect(iconsSource).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML/);
  });
});

// UI-SPEC V-6 and V-7. The studio's token layer stops at the preview stage, so a
// widget rendered there resolves each `var()` to its OWN documented fallback and the
// preview agrees with the reference host rather than with the tool it is embedded in.
//
// THE EXHAUSTIVENESS IS THE POINT AND IT IS WHY THE LIST IS READ RATHER THAN WRITTEN.
// A token added to `.wn-studio` next year is a token that leaks into every preview,
// and it leaks silently: nothing renders wrong enough to report, the widget is simply
// drawn in the authoring tool's value for something. `packages/markdown`'s
// token-fallbacks test exists for the same class of failure one package over.
describe('the preview stage is where the studio token layer stops', () => {
  it('read both rules rather than an empty slice', () => {
    // ANTI-VACUITY, AND IT IS SHARPER HERE THAN USUAL. The check below is "every name
    // in list A appears in block B", which an empty A satisfies for any B and an empty
    // B fails for any A — so neither direction is evidence until both are known to be
    // populated.
    expect(declaredOnScopeRoot().length).toBeGreaterThan(30);
    expect(ruleBody(STAGE).length).toBeGreaterThan(500);
  });

  it('reports a name that is not reset, so the checker is known to be able to fail', () => {
    // The negative proof, run against a manufactured block rather than against the file
    // this case guards — the discipline `would catch one if it were there` follows above.
    const manufactured = ['.wn-x {', '  --wn-space-md: initial;', '}'].join('\n');

    expect(unreset(manufactured, ['--wn-space-md'])).toEqual([]);
    expect(unreset(manufactured, ['--wn-accent'])).toEqual(['--wn-accent']);
  });

  it('the preview stage resets every studio token', () => {
    // A LIST RATHER THAN A COUNT: a count says the reset drifted, a list says which
    // declaration to write.
    expect(unreset(ruleBody(STAGE), declaredOnScopeRoot())).toEqual([]);
  });

  it('re-declares the inherited properties through the same reset variables', () => {
    // RESETTING THE CUSTOM PROPERTIES IS NOT ENOUGH ON ITS OWN. `color`, `font-family`,
    // `font-size`, `font-weight` and `line-height` were resolved on `.wn-studio` and
    // inherit down as COMPUTED VALUES, so a stage that reset only the custom properties
    // would still draw the widget in the studio's type at the studio's foreground.
    const body = ruleBody(STAGE);

    for (const declaration of [
      'color: var(--wn-fg,',
      'background-color: var(--wn-surface,',
      'font-family: var(',
      'font-size: var(--wn-font-size-body,',
      'font-weight: var(--wn-font-weight-body,',
      'line-height: var(--wn-line-height-body,',
    ]) {
      expect(body).toContain(declaration);
    }
  });

  it('leaves the reduced-motion override on the studio and not on the stage', () => {
    // THE PHASE'S WHOLE POINT, MADE VISIBLE. The studio zeroes its motion duration under
    // the media query; that override does NOT reach the widget through the stage. The
    // widget flattens its flip because `reducedMotion` arrived AS A PROPERTY, so a build
    // that forgot the push renders an animated flip on a machine asking for no
    // animation — a negative control anyone can run by eye.
    expect(ruleBody(STAGE)).toContain('--wn-motion-duration: initial;');

    // BOUNDED AT THE QUERY'S OWN CLOSING BRACE. Slicing to the end of the file would
    // sweep in every rule that happens to come after it, and the check would then be
    // about file order rather than about what the query contains.
    const opened = stylesheet.indexOf('@media (prefers-reduced-motion: reduce)');
    const query = stylesheet.slice(opened, stylesheet.indexOf('\n}', opened) + 2);

    expect(query).toContain('.wn-studio');
    expect(query).not.toContain('wn-preview__stage');
    // ANTI-VACUITY: the slice is the query and not an empty string.
    expect(query).toContain('--wn-motion-duration: 0ms;');
  });
});

describe('the second column asks the container rather than the window', () => {
  const columnQuery = '@container (min-inline-size: 1152px)';

  it('introduces the second column inside a container query', () => {
    // L-4. A published package embedded in somebody else's application, frequently in a
    // pane narrower than the window: a layout that asked the VIEWPORT how wide it was
    // would put a two-column editor in a 500px pane on a 4K monitor.
    expect(stylesheet).toContain('container-type: inline-size;');
    expect(stylesheet).toContain(columnQuery);

    // THE SECOND TRACK'S SIZE IS DECLARED ON THE CONTAINER AND THE PLACEMENT INTO IT IS
    // INSIDE THE QUERY, because an element cannot query its own container. What has to
    // be conditional is the placement, and it is.
    expect(ruleBody('.wn-editor')).toContain(
      'grid-auto-columns: var(--wn-preview-inline-size);',
    );

    const body = stylesheet.slice(stylesheet.indexOf(columnQuery));
    expect(body).toContain('grid-column: 2;');
    expect(body).toContain('position: sticky;');
  });

  it("leaves the form uncapped by default, so the host's container owns its width", () => {
    // The editor sits inside a host's layout (an admin panel that is already sized), the same
    // way a widget sits inside the viewer: the container owns page width. A host that wants a
    // measure sets --wn-form-max-inline-size on .wn-studio.
    expect(ruleBody('.wn-studio')).toContain('--wn-form-max-inline-size: none;');
  });

  it('carries the threshold arithmetic beside the literal', () => {
    // The threshold is a literal because a custom property cannot appear in a
    // container-query condition, so the arithmetic that produced it has to be readable
    // next to it or the number is unexplained the first time somebody wants to move it.
    const preamble = stylesheet.slice(0, stylesheet.indexOf(columnQuery));
    expect(preamble).toContain('720 (the narrowest the form gets beside the preview)');
    expect(preamble).toContain('= 1152');
  });

  it('introduces the second column through no viewport media query', () => {
    // ANTI-VACUITY FIRST: the file does carry a media query — the reduced-motion one —
    // so this is a claim about which queries exist rather than about there being none.
    const queries = [...stylesheet.matchAll(/@media\s*\(([^)]*)\)/g)].map((m) => m[1].trim());

    expect(queries).toEqual(['prefers-reduced-motion: reduce']);
  });

  it('puts no maximum block size and no inner scroller on the panel or the stage', () => {
    // L-5 AND L-6, ASSERTED AS AN ABSENCE OVER THE WHOLE FILE. A bounded scrolling panel
    // would clip a widget taller than the viewport, create a scrollable region with no
    // focusable element in the notice states, and then need a tab stop with no
    // accessible name in front of every author to fix that.
    expect(stylesheet).not.toContain('max-block-size');
    expect(stylesheet).not.toContain('overflow: auto');
    expect(stylesheet).not.toContain('overflow: scroll');
    expect(stylesheet).not.toContain('text-overflow');

    // ANTI-VACUITY: the file really does carry the rules those absences are about.
    expect(stylesheet.slice(stylesheet.indexOf(columnQuery))).toContain('position: sticky;');
  });
});
