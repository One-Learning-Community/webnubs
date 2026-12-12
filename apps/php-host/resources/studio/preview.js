// The live preview, and the only module in resources/studio that names the viewer's package.
//
// THE RENDER PATH'S OWN VIEWER (D-03, R8). `@webnubs/viewer` is external in the studio build, so
// this bare specifier is resolved by the page's nonced import map, the content page's own map,
// to the runtime build's viewer.js. Preview and render cannot diverge, because they are one file.
//
// NO ADAPTER AND NO SINK (D-09, R2). Both options are left undefined, which is the viewer's
// documented standalone-preview mode: learner state and telemetry stay in memory for the
// session and nothing reaches this host's store. A null adapter would be a second thing to keep
// honest; an absent one is the viewer's own contract. The viewer says so once per boot through
// `console.error` ("[viewer] no adapter was supplied ..."), an operator diagnostic.
//
// ONLY A DOCUMENT THAT VALIDATES WHOLE IS SHOWN (the harness preview's S-5 rule, R1). The check is
// the studio's one call into @webnubs/content-validate with no envelope metadata (R10), the same
// verdict the page's seam and the server reach (FORM-026). An invalid document touches nothing,
// so the last renderable version stays mounted.

import { createViewer } from '@webnubs/viewer';
import { validateField } from '@webnubs/studio-editor';
import { withEntryConfig } from './document.js';

/**
 * @param {{
 *   root: Element,
 *   preview: {origins: object, manifest: object, tokens?: object, content: {widgets: Array<object>}},
 *   widgetId: string,
 *   formSchema: object,
 * }} options
 * @returns {{show: (config: unknown, configVersion: number, tokens?: Record<string, string>) => Promise<{renderable: boolean, error?: unknown, superseded?: boolean}>, destroy: () => void}}
 */
export function createPreview({ root, preview, widgetId, formSchema }) {
  let viewer = null;
  let generation = 0;

  function release() {
    viewer?.destroy();
    viewer = null;
    root.replaceChildren();
  }

  /**
   * `tokens`, when given, are the author's current theme values for the edited entry, unsaved
   * ones included; the host's come from `preview.tokens`, under them (ENVELOPE-038).
   */
  async function show(config, configVersion, tokens) {
    if (!validateField(formSchema, config, undefined).valid) return { renderable: false };

    generation += 1;
    const mine = generation;
    release();

    const current = createViewer({
      origins: preview.origins,
      manifest: preview.manifest,
      tokens: preview.tokens,
      root,
      content: withEntryConfig(preview.content, widgetId, config, configVersion, tokens),
    });
    viewer = current;

    try {
      await current.boot();
    } catch (error) {
      if (mine !== generation) return { renderable: false, superseded: true };
      return { renderable: false, error };
    }
    // A newer show() has already released this viewer and mounted its own.
    if (mine !== generation) return { renderable: false, superseded: true };
    return { renderable: true };
  }

  return {
    show,
    destroy() {
      generation += 1;
      release();
    },
  };
}
