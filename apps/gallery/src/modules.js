// What the gallery installs, where it serves it, and the policy it serves it under.
//
// Read by `scripts/prepare-artifacts.mjs` in Node and by the page in the browser, so it holds
// data only: no Node import, no DOM.

/** The widgets, in the order the install record lists them. */
const NAMES = [
  'audio',
  'container',
  'fill-blanks',
  'flashcard',
  'image-hotspots',
  'matching',
  'mcq',
  'ordering',
  'rating',
  'short-answer',
  'true-false',
  'true-false-solid',
  'video',
];

const TITLES = {
  audio: 'Audio',
  container: 'Container',
  'fill-blanks': 'Fill in the blanks',
  flashcard: 'Flashcard deck',
  'image-hotspots': 'Image hotspots',
  matching: 'Matching',
  mcq: 'Multiple choice question',
  ordering: 'Ordering',
  rating: 'Rating',
  'short-answer': 'Short answer',
  'true-false': 'True or false',
  'true-false-solid': 'True or false, built with Solid',
  video: 'Video with intermissions',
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

/** Where the page serves the images and recordings example content names, copied from each widget's `examples/media/`. */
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
 * STYLES ARE `'self'` ONLY. The viewer's chrome and every widget's styles are constructed
 * sheets adopted into shadow roots, which a content security policy does not govern, and the
 * page's own CSS is a file. So nothing on the page needs `'unsafe-inline'`, and the e2e run
 * fails on any style violation. The Vite dev server injects CSS as `<style>` elements, so it
 * alone serves a relaxed copy (`vite.config.js`, `apply: 'serve'`).
 */
export const GALLERY_POLICY = [
  "default-src 'none'",
  "script-src 'self' blob: '{{IMPORTMAP_HASH}}'",
  "style-src 'self'",
  "img-src 'self' data:",
  // The audio widget's recordings, served by the page itself.
  "media-src 'self'",
  "connect-src 'self'",
  // The video widget's player frame (widgets/video/README.md): the one origin it frames.
  'frame-src https://www.youtube-nocookie.com',
  "font-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
].join('; ');

/**
 * The editor page's content security policy. Stricter than the gallery's: the editor
 * bundles the widgets it previews instead of importing verified bytes from blob URLs, and
 * has no import map, so `script-src` is the page's own files and nothing else. Styles are
 * `'self'` only, for the gallery's reason; the editor's Vue styles are built into a file. `test/page.test.js` holds
 * `editor.html` to this.
 */
export const EDITOR_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "media-src 'self'",
  "connect-src 'self'",
  "font-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
].join('; ');
