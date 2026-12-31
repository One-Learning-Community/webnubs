// What the pages need to know about each widget, read at build time from the gallery's catalog
// and the widget's own files.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { assetRecords, resolveMedia } from '../../../apps/gallery/src/media.js';
import { settingsRows } from '../../lib/settings.js';
import { DOCUMENTED_WIDGETS } from '../../lib/widgets.js';

const WIDGETS = fileURLToPath(new URL('../../../widgets/', import.meta.url));
const read = (path) => JSON.parse(readFileSync(`${WIDGETS}${path}`, 'utf8'));

/** Where the examples' files are said to be: content needs a whole address, not a path. */
const FILES_AT = 'https://example.com/';

/**
 * The example's entry in a content document, as an author's app would store it, and the credits
 * its files need. `module` is left out: it names the copy installed in one particular app.
 */
function contentOf(entry, configVersion) {
  const [example] = entry.examples;
  const config = resolveMedia(example.config, FILES_AT);
  const children = example.children ?? [];
  const assets = assetRecords(config, FILES_AT);
  return {
    ...(assets.length === 0 ? {} : { metadata: { assets } }),
    widgets: [
      {
        widgetId: example.id.split('/')[0],
        configVersion,
        config,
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
    ],
  };
}

export default {
  watch: ['../../../widgets/*/form-schema.json', '../../../widgets/*/authoring/en.json'],
  load() {
    return Object.fromEntries(
      DOCUMENTED_WIDGETS.map((entry) => {
        const schema = read(`${entry.module}/form-schema.json`);
        return [
          entry.module,
          {
            title: entry.title,
            exampleId: entry.examples[0].id,
            settings: settingsRows(schema, read(`${entry.module}/authoring/en.json`)),
            content: JSON.stringify(contentOf(entry, schema.configVersion), null, 2),
          },
        ];
      }),
    );
  },
};
