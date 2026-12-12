// Theming tokens (ENVELOPE-037, MODULE-031, A11Y-030): one typed CSS value per token, and the one way host and author values are
// combined.
//
// A VALUE IS CHECKED AGAINST A GRAMMAR, NOT A DENYLIST. Content is inert data, so a token value
// may be exactly one value of its declared type: a colour, a length, a time, a number or a font
// stack. A value
// that is not on the grammar is refused, which keeps out `url(…)`, `var(…)`, `attr(…)`, a `;`
// that starts a second declaration and anything else nobody thought to list. The same rules
// run in Node (install and publish checks) and in the browser (the viewer, the studio), so
// both reach the same verdict. It lives here, beside the protocol's other fixed rules, because
// the viewer applies it and must not depend on the config validator; `@webnubs/content-validate
// /tokens` re-exports it for the studio and the kit.

/** The token types a widget may declare. */
export const TOKEN_TYPES = Object.freeze([
  'color',
  'length',
  'time',
  'number',
  'font-family',
] as const);

/** One of the token types. */
export type TokenType = (typeof TOKEN_TYPES)[number];

/** The CSS syntax each type is published as, in `custom-elements.json` `cssProperties`. */
export const SYNTAX_OF: Readonly<Record<TokenType, string>> = Object.freeze({
  color: '<color>',
  length: '<length>',
  time: '<time>',
  number: '<number>',
  'font-family': '<family-name>#',
});

/**
 * @param {string} syntax
 * @returns {string | undefined} The token type a published syntax stands for.
 */
export function typeOfSyntax(syntax: string): TokenType | undefined {
  return TOKEN_TYPES.find((type) => SYNTAX_OF[type] === syntax);
}

const MAX_LENGTH = 128;
const NUMBER = String.raw`[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?`;
const CSS_WIDE = new Set(['inherit', 'initial', 'unset', 'revert', 'revert-layer']);

// CSS Color 4 named colours, the two special names, and the system colours.
const NAMED = new Set(
  (
    'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue ' +
    'blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk ' +
    'crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki ' +
    'darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen ' +
    'darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue ' +
    'dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite ' +
    'gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki ' +
    'lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan ' +
    'lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen ' +
    'lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen ' +
    'magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen ' +
    'mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream ' +
    'mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid ' +
    'palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum ' +
    'powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown ' +
    'seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen ' +
    'steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow ' +
    'yellowgreen transparent currentcolor'
  ).split(' '),
);

// The CSS system colours: values the page's colour scheme supplies.
const SYSTEM = new Set(
  (
    'canvas canvastext linktext visitedtext activetext buttonface buttontext buttonborder ' +
    'field fieldtext highlight highlighttext selecteditem selecteditemtext mark marktext ' +
    'graytext accentcolor accentcolortext'
  ).split(' '),
);

/**
 * @param {unknown} value
 * @returns {boolean} Whether `value` is a CSS system colour (`Canvas`, `CanvasText`, …).
 */
export function isSystemColor(value: unknown): boolean {
  return typeof value === 'string' && SYSTEM.has(value.toLowerCase());
}

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
// A colour function whose arguments are only numbers, percentages, angles, `none`, `/`, commas
// and spaces: nothing in it can name another value or load anything.
const COLOR_FUNCTION = new RegExp(
  String.raw`^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(\s*(?:(?:${NUMBER})(?:%|deg|grad|rad|turn)?|none|\/|,|\s)+\)$`,
  'i',
);
const LENGTH = new RegExp(
  String.raw`^(?:0|${NUMBER}(?:px|rem|em|ex|ch|vw|vh|vmin|vmax|%|pt|pc|cm|mm|in|q|lh|rlh))$`,
  'i',
);
const TIME = new RegExp(String.raw`^${NUMBER}(?:ms|s)$`, 'i');
const PLAIN_NUMBER = new RegExp(String.raw`^${NUMBER}$`, 'i');
// A font stack: family names, each an unquoted sequence of identifiers or a quoted string with
// no quote, backslash or bracket inside, separated by commas. No function can appear, so
// nothing loads.
const IDENT = String.raw`-?[a-z_][a-z0-9_-]*`;
const FAMILY = String.raw`(?:${IDENT}(?:\s+${IDENT})*|'[^'"\\(){};\n]*'|"[^'"\\(){};\n]*")`;
const FONT_STACK = new RegExp(String.raw`^${FAMILY}(?:\s*,\s*${FAMILY})*$`, 'i');

/**
 * Whether `value` is one value of the token type `type`.
 *
 * @param {string} type One of {@link TOKEN_TYPES}.
 * @param {unknown} value
 * @param {{allowKeywords?: boolean}} [options] `allowKeywords` admits the CSS-wide keywords
 *   (`inherit` and the like), which a widget's declared default may be and a host's or an
 *   author's value may not.
 * @returns {boolean}
 */
export function isTokenValue(
  type: string,
  value: unknown,
  { allowKeywords = false }: { allowKeywords?: boolean } = {},
): boolean {
  if (typeof value !== 'string' || value.length === 0 || value.length > MAX_LENGTH) return false;
  const text = value.trim();
  if (text !== value) return false;
  if (allowKeywords && CSS_WIDE.has(text.toLowerCase())) return true;
  switch (type) {
    case 'color':
      return (
        HEX.test(text) ||
        COLOR_FUNCTION.test(text) ||
        NAMED.has(text.toLowerCase()) ||
        isSystemColor(text)
      );
    case 'length':
      return LENGTH.test(text);
    case 'time':
      return TIME.test(text);
    case 'number':
      return PLAIN_NUMBER.test(text);
    case 'font-family':
      return FONT_STACK.test(text);
    default:
      return false;
  }
}

/** A layer as given: a plain object of strings, or nothing. */
const layerOf = (layer: unknown): Record<string, unknown> =>
  layer !== null && typeof layer === 'object' && !Array.isArray(layer)
    ? (layer as Record<string, unknown>)
    : {};

/**
 * Combine the host's and the author's token values for one widget.
 *
 * Host values go first and author values over them. A host that switched author theming off
 * for this widget (`authorTheming: false`) gets only its own. When the learner asked for more
 * contrast, no colour is applied from either layer: the widget's own raised-contrast colours
 * are the tested ones. Anything not declared, or not a value of its type, is left out and
 * named in `diagnostics`; nothing here throws.
 *
 * @param {ReadonlyArray<{name: string, syntax: string}> | undefined} declared The widget's
 *   declared tokens, from its manifest's `cssProperties` as the install record carries them.
 * @param {{host?: unknown, author?: unknown, authorTheming?: boolean, contrast?: string}} layers
 * @returns {{values: Record<string, string>, diagnostics: string[]}}
 */
export function resolveTokens(
  declared: ReadonlyArray<{ name: string; syntax: string }> | undefined,
  {
    host,
    author,
    authorTheming = true,
    contrast,
  }: { host?: unknown; author?: unknown; authorTheming?: boolean; contrast?: string } = {},
): { values: Record<string, string>; diagnostics: string[] } {
  const types = new Map<string, TokenType>();
  for (const entry of Array.isArray(declared) ? declared : []) {
    const type = typeof entry?.syntax === 'string' ? typeOfSyntax(entry.syntax) : undefined;
    if (typeof entry?.name === 'string' && type !== undefined) types.set(entry.name, type);
  }
  const values: Record<string, string> = {};
  const diagnostics: string[] = [];
  const layers: Array<[string, Record<string, unknown>]> = [['host', layerOf(host)]];
  if (authorTheming !== false) layers.push(['author', layerOf(author)]);
  for (const [layer, entries] of layers) {
    for (const [name, value] of Object.entries(entries)) {
      const type = types.get(name);
      if (type === undefined) {
        diagnostics.push(`${layer} token ${name} is not declared by this widget; ignored.`);
      } else if (!isTokenValue(type, value)) {
        diagnostics.push(
          `${layer} token ${name}: ${JSON.stringify(value)} is not a ${SYNTAX_OF[type]}; ignored.`,
        );
      } else if (!(type === 'color' && contrast === 'more')) {
        values[name] = value as string;
      }
    }
  }
  return { values, diagnostics };
}
