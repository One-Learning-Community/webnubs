// tokens.json: the custom properties a widget's CSS reads, declared so that a host and an
// author can theme the widget from the declaration alone.
//
//   { "--acme-x-gap": { "type": "length", "description": "…", "default": "8px", "on": "…" } }
//
// `type` is one of content-validate's token types; `default` is what the CSS falls back to (a
// value of the type, or a CSS-wide keyword such as `inherit`); `on`, for a colour, names the
// token it is drawn on, so a contrast warning knows the pair. The build copies the file into
// custom-elements.json's `cssProperties`.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';

import { TOKEN_TYPES, isSystemColor, isTokenValue } from '@webnubs/content-validate/tokens';
import { MEDIA_CSS } from '@webnubs/widget-base/media';
import { UI_CSS } from '@webnubs/widget-base/ui';

/** A source file that adopts the shared UI sheet: it imports it from widget-base's `./ui`. */
const UI_IMPORT =
  /\bimport\s*\{[^}]*\b(?:uiStyleSheet|UI_CSS)\b[^}]*\}\s*from\s*['"]@webnubs\/widget-base\/ui['"]/;

/** A source file that adopts the shared media controls' sheet, from widget-base's `./media`. */
const MEDIA_IMPORT =
  /\bimport\s*\{[^}]*\b(?:mediaStyleSheet|MEDIA_CSS)\b[^}]*\}\s*from\s*['"]@webnubs\/widget-base\/media['"]/;

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * @param {unknown} tokens The parsed tokens.json.
 * @returns {string[]}
 */
export function checkTokensFile(tokens) {
  const say = (text) => `tokens.json: ${text}`;
  if (!isPlainObject(tokens)) return [say('it must be an object of token entries.')];
  const problems = [];
  for (const [name, entry] of Object.entries(tokens)) {
    if (!isPlainObject(entry)) {
      problems.push(say(`${name} must be an object with a type, a description and a default.`));
      continue;
    }
    if (!/^--[a-zA-Z0-9-]+$/.test(name)) {
      problems.push(say(`${name} is not a custom property name; it must start with --.`));
    } else if (!TOKEN_TYPES.includes(entry.type)) {
      problems.push(
        say(`${name} has type ${JSON.stringify(entry.type)}; use ${TOKEN_TYPES.join(', ')}.`),
      );
    } else if (typeof entry.description !== 'string' || entry.description.trim() === '') {
      problems.push(say(`${name} needs a description, which panels show beside its input.`));
    } else if (!isTokenValue(entry.type, entry.default, { allowKeywords: true })) {
      problems.push(
        say(`${name} has default ${JSON.stringify(entry.default)}, which is not a ${entry.type}.`),
      );
    } else if (
      entry.on !== undefined &&
      (entry.type !== 'color' || tokens[entry.on]?.type !== 'color')
    ) {
      problems.push(
        say(
          `${name} is drawn "on" ${JSON.stringify(entry.on)}, which is not a colour token declared here.`,
        ),
      );
    }
  }
  return problems;
}

/**
 * Every `var(--name[, fallback])` in a stylesheet, nested ones included, with the literal value
 * each finally falls back to (`undefined` when there is none).
 *
 * @param {string} css
 * @returns {Array<{name: string, fallback: string | undefined}>}
 */
function readsOf(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  /** The text of `source` inside the parentheses that open at `open`. */
  const inside = (source, open) => {
    let depth = 0;
    for (let index = open; index < source.length; index += 1) {
      if (source[index] === '(') depth += 1;
      else if (source[index] === ')' && --depth === 0) return source.slice(open + 1, index);
    }
    return source.slice(open + 1);
  };
  /** What a `var(` body finally falls back to. */
  const literal = (body) => {
    const comma = body.indexOf(',');
    if (comma === -1) return undefined;
    const fallback = body.slice(comma + 1).trim();
    const nested = /^var\(/i.exec(fallback);
    return nested ? literal(inside(fallback, fallback.indexOf('('))) : fallback;
  };
  const reads = [];
  for (const match of text.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)/g)) {
    const body = inside(text, /** @type {number} */ (match.index) + 3);
    reads.push({ name: match[1], fallback: literal(body) });
  }
  return reads;
}

const same = (a, b) =>
  a.replace(/\s+/g, ' ').toLowerCase() === b.replace(/\s+/g, ' ').toLowerCase();

/** Defaults that mean "take it from the page". */
const DEFERS = new Set([
  'transparent',
  'currentcolor',
  'inherit',
  'initial',
  'unset',
  'revert',
  'revert-layer',
]);

/**
 * Whether a fallback agrees with a declared default. Where the default defers to the page, an
 * element that needs an opaque stand-in (a floating drag ghost, an inset ring) may fall back to
 * a system colour instead, which also comes from the page.
 */
const agrees = (fallback, declared) =>
  same(fallback, declared) || (DEFERS.has(declared.toLowerCase()) && isSystemColor(fallback));

/**
 * The CSS reads only declared tokens, every declared token is read, and each fallback is the
 * declared default. A property whose name starts with `--_` is the widget's own working value,
 * not a token, and is not checked.
 *
 * @param {string | Array<{label: string, text: string}>} css One stylesheet's text (named by
 *   `label`), or every stylesheet with its own label.
 * @param {unknown} tokens The parsed tokens.json (`{}` when there is none).
 * @param {string} [label]
 * @returns {string[]}
 */
export function checkTokenUse(css, tokens, label = 'the CSS') {
  const files = typeof css === 'string' ? [{ label, text: css }] : css;
  const declared = isPlainObject(tokens) ? tokens : {};
  const undeclared = [];
  const fallbacks = [];
  const read = new Set();
  for (const file of files) {
    for (const { name, fallback } of readsOf(file.text)) {
      if (name.startsWith('--_')) continue;
      const entry = declared[name];
      if (!isPlainObject(entry)) {
        if (!read.has(name))
          undeclared.push(`${file.label} reads ${name}, which tokens.json does not declare.`);
      } else if (
        fallback !== undefined &&
        typeof entry.default === 'string' &&
        !agrees(fallback, entry.default)
      ) {
        fallbacks.push(
          `${file.label} falls back to ${fallback} for ${name}; tokens.json says its default is ${entry.default}.`,
        );
      }
      read.add(name);
    }
  }
  const where =
    files.length === 1 ? `${files[0].label} never reads it` : 'no stylesheet under src/ reads it';
  const unread = Object.keys(declared)
    .filter((name) => !read.has(name))
    .map((name) => `tokens.json declares ${name}, but ${where}.`);
  return [...unread, ...undeclared, ...fallbacks];
}

/**
 * Every stylesheet a widget ships: each `.css` file under `src/`, the `<style>` blocks of each
 * `.rozie` view under `src/` (Rozie compiles them into the widget's shadow root), and any stylesheet its source
 * imports with `?inline` from outside `src/` (true-false-solid takes true-false's), and widget-base's
 * shared UI sheet when the source imports `uiStyleSheet` or `UI_CSS` from `@webnubs/widget-base/ui`
 * (labelled `widget-base: UI_CSS`), and its media controls' sheet on the same terms from `./media`
 * (labelled `widget-base: MEDIA_CSS`), because every token that sheet reads resolves in this
 * widget's shadow root and so must be declared in this widget's tokens.json.
 *
 * @param {string} root The widget's folder.
 * @returns {Array<{label: string, text: string}>} Sorted by label.
 */
export function stylesheetsOf(root) {
  const src = join(root, 'src');
  if (!existsSync(src)) return [];
  const files = new Set();
  const views = [];
  let adoptsUiSheet = false;
  let adoptsMediaSheet = false;
  const require = createRequire(join(root, 'package.json'));
  for (const entry of readdirSync(src, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = join(entry.parentPath, entry.name);
    if (entry.name.endsWith('.css')) files.add(file);
    if (entry.name.endsWith('.rozie')) {
      const text = [...readFileSync(file, 'utf8').matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)]
        .map(([, css]) => css)
        .join('\n');
      if (text) views.push({ label: relative(root, file), text });
    }
    if (!/\.(?:m?js|jsx|ts|tsx)$/.test(entry.name)) continue;
    const source = readFileSync(file, 'utf8');
    if (UI_IMPORT.test(source)) adoptsUiSheet = true;
    if (MEDIA_IMPORT.test(source)) adoptsMediaSheet = true;
    for (const [, specifier] of source.matchAll(/from\s+['"]([^'"]+)\?inline['"]/g)) {
      try {
        files.add(
          specifier.startsWith('.')
            ? resolve(dirname(file), specifier)
            : require.resolve(specifier),
        );
      } catch {
        // An import nothing resolves is the build's error to report, not this check's.
      }
    }
  }
  const sheets = [...files]
    .filter((file) => existsSync(file))
    .map((file) => ({ label: relative(root, file), text: readFileSync(file, 'utf8') }))
    .concat(views)
    .sort((a, b) => (a.label < b.label ? -1 : 1));
  if (adoptsUiSheet) sheets.push({ label: 'widget-base: UI_CSS', text: UI_CSS });
  if (adoptsMediaSheet) sheets.push({ label: 'widget-base: MEDIA_CSS', text: MEDIA_CSS });
  return sheets;
}
