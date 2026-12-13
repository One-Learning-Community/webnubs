// The only module in this package that names the viewer.
//
// THE PREVIEW RENDERS THROUGH THE VIEWER LEARNERS GET. `@webnubs/viewer` is never bundled into
// the editor: the page's import map resolves it, at run time, to the shared runtime's
// viewer.js (from @webnubs/host-runtime, on this origin or a CDN). A copy bundled here could
// disagree with the one learners run.
//
// SO THE SPECIFIER MUST SURVIVE TWO BUNDLERS: this package's build, and the host app's, which
// bundles the editor's dist/ into its own page. A string literal in `import()` is something
// either of them would try to resolve and inline. A specifier assembled at run time is not, so
// both leave the import alone and the browser resolves it through the import map.
// test/built-entries.test.js proves it by bundling dist/editor.js in a bare project that has no
// viewer to find.

const SPECIFIER = ['@webnubs', 'viewer'].join('/');

/**
 * Load the page's viewer through its import map.
 *
 * @returns {Promise<{createViewer: Function, loadWidgetClasses: Function, checkConfigWith: Function}>}
 */
export function loadViewer() {
  return import(/* @vite-ignore */ SPECIFIER);
}
