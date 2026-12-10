// What the gallery installs, where it serves it, and the policy it serves it under.
//
// Read by `scripts/prepare-artifacts.mjs` in Node and by the page in the browser, so it holds
// data only: no Node import, no DOM.

/** The nine widgets, in the order the install record lists them. */
const NAMES = [
  'container',
  'fill-blanks',
  'flashcard',
  'matching',
  'mcq',
  'ordering',
  'rating',
  'short-answer',
  'true-false',
];

const TITLES = {
  container: 'Container',
  'fill-blanks': 'Fill in the blanks',
  flashcard: 'Flashcard deck',
  matching: 'Matching',
  mcq: 'Multiple choice question',
  ordering: 'Ordering',
  rating: 'Rating',
  'short-answer': 'Short answer',
  'true-false': 'True or false',
};

/**
 * One row per installed widget module. `dist` is relative to the repository root; the
 * install script resolves it. `path` is where the page serves it.
 *
 * @type {ReadonlyArray<{name: string, path: string, dist: string, title: string, packageName: string}>}
 */
export const WIDGET_MODULES = Object.freeze(
  NAMES.map((name) =>
    Object.freeze({
      name,
      path: `widgets/webnubs-widget-${name}.js`,
      dist: `widgets/${name}/dist/webnubs-widget-${name}.js`,
      title: TITLES[name],
      packageName: `@webnubs/widget-${name}`,
    }),
  ),
);

export const INSTALL_RECORD_PATH = 'install-record.json';

/** Images the example content names, copied from `media/` at the app root. */
export const MEDIA_DIR = 'media';

/**
 * The page's content security policy, as the `<meta>` tag carries it once the import map's
 * hash is put in place of the placeholder. `test/page.test.js` computes that hash.
 *
 * Modelled on what a locked-down learning platform serves. No inline script, no eval. `blob:`
 * is in `script-src` because the viewer imports a widget from a blob URL holding the bytes it
 * verified; without it the viewer's probe finds blob imports refused and nothing mounts.
 * `connect-src 'self'` is the viewer fetching those bytes. Pages served from GitHub Pages
 * cannot send headers, so a meta tag is the only way to carry it; `frame-ancestors` cannot be
 * set that way and is therefore absent.
 *
 * STYLES ALLOW `'unsafe-inline'`, AND THAT IS A RECORDED GAP, NOT A PREFERENCE. Two parts of
 * the reference implementation write inline styles: the viewer inserts its chrome stylesheet as
 * a `<style>` element, and the multiple-choice widget binds a `style` attribute to carry host
 * preferences. Under `style-src 'self'` both are refused. Inline styles cannot run code, so
 * scripts stay strict; the README's theming gap list names both for fixing.
 */
export const GALLERY_POLICY = [
  "default-src 'none'",
  "script-src 'self' blob: '{{IMPORTMAP_HASH}}'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "font-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
].join('; ');

/**
 * The editor page's content security policy. Stricter than the gallery's: the editor
 * bundles the widgets it previews instead of importing verified bytes from blob URLs, and
 * has no import map, so `script-src` is the page's own files and nothing else. Styles allow
 * `'unsafe-inline'` for the gallery's recorded reason. `test/page.test.js` holds
 * `editor.html` to this.
 */
export const EDITOR_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "font-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
].join('; ');
