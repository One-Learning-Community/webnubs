// The live preview. It renders through the viewer the caller hands it, which is the page's own
// (src/viewer.js loads it through the import map), so preview and render cannot diverge.
//
// NO ADAPTER AND NO SINK (D-09). Both options are left undefined, which is the viewer's
// documented standalone-preview mode: learner state and telemetry stay in memory for the
// session and nothing reaches any store. A null adapter would be a second thing to keep honest;
// an absent one is the viewer's own contract. The viewer says so once per boot through
// `console.error` ("[viewer] no adapter was supplied ..."), an operator diagnostic.
//
// ONLY A DOCUMENT THAT VALIDATES WHOLE IS SHOWN (S-5). The check is the studio's one call into
// @webnubs/content-validate with the envelope's metadata the host handed in, the same verdict the editor's checks and
// the host's server reach (FORM-026). An invalid document touches nothing, so the last
// renderable version stays mounted.
//
// NOTHING HERE ASSUMES THE RUNTIME OR THE WIDGET IS ON THE PAGE'S ORIGIN. `preview.origins` is
// handed to the viewer untouched; a CDN is as good as this origin.

import { validateField } from '@webnubs/studio-editor';
import { withEntryConfig } from './document.js';

/**
 * @param {{
 *   viewer: {createViewer: Function},
 *   root: Element,
 *   preview: {origins: object, manifest: object, tokens?: object, content: {widgets: Array<object>}},
 *   widgetId: string,
 *   formSchema: object,
 *   metadata?: () => (object | undefined),
 * }} options
 * @returns {{show: (config: unknown, configVersion: number, tokens?: Record<string, string>) => Promise<{renderable: boolean, error?: unknown, superseded?: boolean}>, destroy: () => void}}
 */
export function createPreview({ viewer: viewerModule, root, preview, widgetId, formSchema, metadata = () => undefined }) {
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
    if (!validateField(formSchema, config, metadata()).valid) return { renderable: false };

    generation += 1;
    const mine = generation;
    release();

    const current = viewerModule.createViewer({
      origins: preview.origins,
      manifest: preview.manifest,
      tokens: preview.tokens,
      root,
      content: withEntryConfig(preview.content, widgetId, config, configVersion, tokens),
      // An author reads this preview, so a mount failure names the file and its cause. A
      // runtime too old to export the catalog leaves this undefined: the viewer's default.
      strings: viewerModule.VIEWER_AUTHOR_EN,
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

/** Digest length in bytes, and its base64 length, per algorithm (INTEGRITY-014). */
const SRI = { sha256: [32, 44], sha384: [48, 64], sha512: [64, 88] };

/**
 * An integrity in the hex spelling the viewer verifies. Content carries the SRI base64 spelling
 * INTEGRITY-014 requires; the viewer accepts one spelling, hex, and leaves the conversion to
 * whoever hands it the document, which here is this preview. Anything that is not a well-formed
 * base64 digest is passed on unchanged, for the viewer to refuse in its own words.
 *
 * @param {unknown} value
 * @returns {unknown}
 */
export function hexIntegrity(value) {
  const match = typeof value === 'string' ? /^(sha256|sha384|sha512)-([A-Za-z0-9+/]+={0,2})$/.exec(value) : null;
  if (!match) return value;
  const [bytes, length] = SRI[match[1]];
  if (match[2].length !== length) return value;
  let raw;
  try {
    raw = atob(match[2]);
  } catch {
    return value;
  }
  if (raw.length !== bytes) return value;
  return `${match[1]}-${[...raw].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('')}`;
}

/** The document as the viewer gets it: the same, with each module integrity in hex. */
export function forViewer(content) {
  return {
    ...content,
    widgets: (content.widgets ?? []).map((entry) =>
      entry?.module && typeof entry.module === 'object'
        ? { ...entry, module: { ...entry.module, integrity: hexIntegrity(entry.module.integrity) } }
        : entry,
    ),
  };
}

/**
 * The whole asset through the viewer, as a learner would get it, re-rendered on demand. Each
 * show() replaces the last; a show() overtaken by a newer one reports itself superseded.
 *
 * @param {{viewer: any, root: HTMLElement, preview: {origins: object, manifest: object, tokens?: object, contentInstanceId?: string}}} options
 */
export function createAssetPreview({ viewer: viewerModule, root, preview }) {
  let viewer = null;
  let generation = 0;
  const release = () => {
    viewer?.destroy();
    viewer = null;
    root.replaceChildren();
  };
  return {
    /** @param {{widgets: any[], metadata?: any}} content */
    async show(content) {
      generation += 1;
      const mine = generation;
      release();
      const current = viewerModule.createViewer({
        origins: preview.origins,
        manifest: preview.manifest,
        tokens: preview.tokens,
        root,
        content: { schemaVersion: 1, contentInstanceId: preview.contentInstanceId ?? 'preview', ...forViewer(content) },
        strings: viewerModule.VIEWER_AUTHOR_EN,
      });
      viewer = current;
      try {
        await current.boot();
      } catch (error) {
        return mine === generation ? { renderable: false, error } : { renderable: false, superseded: true };
      }
      return mine === generation ? { renderable: true } : { renderable: false, superseded: true };
    },
    destroy() {
      generation += 1;
      release();
    },
  };
}
