// The content document the editor shows: the envelope the gallery would boot for this
// one widget, pinned the same way.

import { moduleRef } from '../config.js';
import { imagesIn, MEDIA_CREDITS } from '../media.js';

/**
 * The `metadata` block for a config: an attribution record per image the gallery has a
 * credit for. An image it has none for gets no record, and the status line reports it,
 * because the widget's schema joins each image to a record.
 *
 * @param {unknown} config
 * @param {string} href
 * @returns {{assets?: Array<{source: string, title: string, author: string, license: string}>}}
 */
export function editorMetadata(config, href) {
  const base = new URL('./', href).href;
  const assets = [...new Set(imagesIn(config))].flatMap((source) => {
    const credit = source.startsWith(base) ? MEDIA_CREDITS[source.slice(base.length)] : undefined;
    return credit === undefined ? [] : [{ source, ...credit }];
  });
  return assets.length === 0 ? {} : { assets };
}

/**
 * @param {{widget: string, config: object, formSchema: {configVersion: number},
 *   installRecord: {modules: ReadonlyArray<{path: string, integrity: string}>}, href: string}} options
 */
export function editorDocument({ widget, config, formSchema, installRecord, href }) {
  const metadata = editorMetadata(config, href);
  return {
    schemaVersion: 1,
    contentInstanceId: `editor-${widget}`,
    ...(metadata.assets === undefined ? {} : { metadata }),
    widgets: [
      {
        widgetId: widget,
        module: moduleRef(installRecord, widget),
        config,
        configVersion: formSchema.configVersion,
      },
    ],
  };
}
