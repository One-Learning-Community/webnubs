// What the pages need to know about each widget, read at build time from the gallery's catalog
// and the widget's own files.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { exampleContent } from '../../lib/content.js';
import { settingsRows } from '../../lib/settings.js';
import { DOCUMENTED_WIDGETS } from '../../lib/widgets.js';

const WIDGETS = fileURLToPath(new URL('../../../widgets/', import.meta.url));
const read = (path) => JSON.parse(readFileSync(`${WIDGETS}${path}`, 'utf8'));
const schemaOf = (widget) => read(`${widget}/form-schema.json`);

function pageData(entry) {
  const { module, title } = entry;
  try {
    return {
      title,
      exampleId: entry.examples[0].id,
      settings: settingsRows(schemaOf(module), read(`${module}/authoring/en.json`)),
      content: JSON.stringify(
        exampleContent(entry, (widget) => schemaOf(widget).configVersion),
        null,
        2,
      ),
    };
  } catch (error) {
    throw new Error(`the docs page for ${module}: ${error.message}`, { cause: error });
  }
}

export default {
  watch: ['../../../widgets/*/form-schema.json', '../../../widgets/*/authoring/en.json'],
  load: () =>
    Object.fromEntries(DOCUMENTED_WIDGETS.map((entry) => [entry.module, pageData(entry)])),
};
