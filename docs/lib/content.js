// The content behind a widget's live example, as an author's app would store it.
import { assetRecords, resolveMedia } from '../../apps/gallery/src/media.js';

/** Where the examples' files are said to be: content needs a whole address, not a path. */
const FILES_AT = 'https://example.com/';

/**
 * `module` is left out of each entry: it names the copy installed in one particular app.
 *
 * @param {import('../../apps/gallery/src/catalog.js').WidgetEntry} entry
 * @param {(widget: string) => number} versionOf The settings version a widget is at.
 */
export function exampleContent(entry, versionOf) {
  const [example] = entry.examples;
  const children = example.children ?? [];
  const widgets = [
    {
      widgetId: entry.module,
      configVersion: versionOf(entry.module),
      config: resolveMedia(example.config, FILES_AT),
      ...(children.length === 0
        ? {}
        : {
            slots: children.map((child) => ({
              slotId: child.widgetId,
              childWidgetId: child.widgetId,
              label: child.label,
            })),
            aggregationPolicy: 'mean',
            unattemptedChildPolicy: 'exclude-from-denominator',
          }),
    },
    ...children.map((child) => ({
      widgetId: child.widgetId,
      configVersion: versionOf(child.module),
      config: resolveMedia(child.config, FILES_AT),
    })),
  ];
  const assets = widgets.flatMap((widget) => assetRecords(widget.config, FILES_AT));
  return { ...(assets.length === 0 ? {} : { metadata: { assets } }), widgets };
}
