// What this application hands the editor when a bundle declares a preview, and the
// page-level attribute it plants when it does.
//
// WHY THE PROP SET IS A RETURNED VALUE AND NOT A BINDING IN `Harness.vue`. `:preview-tag`
// written into the template would be wiring nothing outside a browser can see: the node
// test project mounts no component, and a source-text walk cannot parse a single-file
// component's script block (an earlier change measured that, and `src/bundle.js` carries the finding).
// A control that deleted the wiring would then leave every fast test green, which is the
// vacuity this phase has already caught four times. So the decision — which props the
// editor receives, and whether `previewTag` is among them at all — is a value a test can
// hold, and the template does `v-bind` on it. What is left in the component is the bind
// itself, and THAT is covered by `packages/conformance/tests/studio-preview-a11y.spec.js`,
// which loads the built page and finds the panel or does not.
//
// AN ABSENT PROP RATHER THAN AN EMPTY ONE (V-1, D-29). `FormRoot` defaults `previewTag` to
// `''` and draws nothing for it, so passing the empty string would work — and would make
// "this bundle declares no preview" and "this bundle declares a preview whose name is
// blank" the same value. Returning an object WITHOUT the key keeps them different, and it
// is what lets the case below assert the absence rather than assert a sentinel.

/**
 * The page-level attribute that says a host was expected here (D-15).
 *
 * THE THIRD COPY OF THIS STRING, AND THE COPY IS THE DESIGN. `packages/widget-base` reads
 * it, `packages/viewer/src/marker.js` writes it, and this application writes it too — for
 * a page the viewer has nothing to do with. Importing either constant from here would put
 * an edge from a studio application to the reference VIEWER, which is the inversion
 * `marker.js`'s own header spends a paragraph refusing: the attribute names a convention
 * between an embedder and a widget, taken from the specification, and a third-party
 * embedder gets it from there rather than from a package. What keeps the copies in step is
 * that `test/preview-tag.test.js` asserts this literal equals the substrate's, exactly as
 * `packages/viewer/test/marker.test.js` does for the second copy.
 */
export const HOST_EXPECTED_ATTRIBUTE = 'data-webnubs-host-expected';

/**
 * The preview props the editor receives for a bundle.
 *
 * TWO PROPS AND NOT ONE. `metadata` travels with the tag because the preview's acceptance
 * test judges the WHOLE document, and FORM-025 and ENVELOPE-030 make an asset reference
 * acceptable only when some attribution entry names the same address in `source` — so a
 * check that cannot see `metadata.assets` refuses a deck whose image the author attributed
 * correctly, and the panel then mounts nothing at all. That is not hypothetical: it is what
 * this application's own deck did the first time it went on a stage. It is bundled in HERE
 * rather than bound separately in the template so that a bundle declaring no preview hands
 * the editor nothing preview-related whatsoever (D-29).
 *
 * @param {boolean} declaresPreview Whether the selected bundle record asked for one.
 * @param {{tagName?: unknown} | null} bundle The resolved bundle, or null until it is.
 * @param {unknown} [metadata] The envelope's `metadata` block.
 * @returns {Readonly<{previewTag?: string, metadata?: unknown}>} Frozen, and carrying
 *   neither key when there is to be no preview.
 */
export function previewPropsFor(declaresPreview, bundle, metadata) {
  if (declaresPreview !== true) return EMPTY;

  const tagName = bundle?.tagName;
  // A BUNDLE THAT HAS NOT RESOLVED YET IS THE SAME ANSWER AS ONE THAT DECLARED NOTHING,
  // and it has to be: `Harness.vue` renders the editor in every state, so this is asked
  // once before the loader has returned. Handing the panel `undefined` would put the
  // string "undefined" into `document.createElement`.
  if (typeof tagName !== 'string' || tagName === '') return EMPTY;

  return Object.freeze({ previewTag: tagName, metadata: metadata ?? null });
}

/**
 * Declare on the page that a host was expected here, when a bundle declares a preview.
 *
 * WHY THE PAGE IS MARKED AT ALL, AND IT IS NOT TIDINESS. A widget's discovery handshake is
 * a plain event with a no-op default: when nothing answers it, the widget falls back to the
 * default host, which reads the media features off the environment it happens to be in.
 * On this page that environment is the STUDIO MACHINE — the author's own reduced-motion
 * setting, the author's own contrast, the authoring interface's language — and the studio
 * would meanwhile be showing a readout of the preferences it believes it delivered. The
 * preview would look right and be wrong, which is the single failure this phase exists to
 * prevent. The marker turns that case into the widget's own host-absent notice: said in the
 * widget's words, inside the widget's root, carrying no studio chrome.
 *
 * WHY THE APPLICATION PLANTS IT AND NOT `@webnubs/studio-editor` (V-9). The attribute goes
 * on `documentElement`, and a published, embeddable package that writes to its embedder's
 * `<html>` is a package with a side effect nobody asked for. The application owns the page.
 *
 * AND ONLY FOR A BUNDLE THAT DECLARES A PREVIEW. An unmarked page is the ordinary case for
 * a page with no widget on it; marking one anyway would be asserting a host on a screen
 * that has nothing to host.
 *
 * TOTAL, AND IT DOES NOT THROW. `marker.js` argues this for the viewer's boot and the
 * argument carries: a diagnostic that takes out the page it was added to make debuggable
 * is the worst available outcome. A caller that hands it something that is not a document
 * gets a no-op and the page lands back in the bare-page case.
 *
 * @param {{documentElement?: {setAttribute?: Function}}} ownerDocument
 * @param {boolean} declaresPreview
 * @returns {boolean} Whether the marker was planted. Returned so the decision is a value
 *   rather than only an effect on a document a fast test does not have.
 */
export function plantHostExpected(ownerDocument, declaresPreview) {
  if (declaresPreview !== true) return false;

  const root = ownerDocument?.documentElement;
  if (typeof root?.setAttribute !== 'function') return false;

  // The empty value is the whole value: presence is the signal and a reader asks
  // `hasAttribute`, so anything written here would be a second fact to disagree about.
  root.setAttribute(HOST_EXPECTED_ATTRIBUTE, '');
  return true;
}

/** One frozen empty object, so "no preview" is one identity rather than an allocation. */
const EMPTY = Object.freeze({});
