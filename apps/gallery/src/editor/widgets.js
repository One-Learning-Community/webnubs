// The widgets the editor can edit, and how it loads each one's three files.
//
// EVERY PATH IS WRITTEN OUT. The bundler settles a dynamic `import()` only when its
// argument is a literal, so a table built from names would load nothing. Each file is
// loaded when its widget is chosen, never all eight at once.
//
// The container is not here: editing it means assembling child widgets, which is later
// work.

import { CATALOG } from '../catalog.js';

/** @type {Record<string, {schema: () => Promise<any>, catalog: () => Promise<any>, element: () => Promise<any>}>} */
const LOADERS = {
  mcq: {
    schema: () => import('../../../../widgets/mcq/form-schema.json'),
    catalog: () => import('../../../../widgets/mcq/authoring/en.json'),
    element: () => import('../../../../widgets/mcq/src/index.js'),
  },
  'true-false': {
    schema: () => import('../../../../widgets/true-false/form-schema.json'),
    catalog: () => import('../../../../widgets/true-false/authoring/en.json'),
    element: () => import('../../../../widgets/true-false/src/index.js'),
  },
  'short-answer': {
    schema: () => import('../../../../widgets/short-answer/form-schema.json'),
    catalog: () => import('../../../../widgets/short-answer/authoring/en.json'),
    element: () => import('../../../../widgets/short-answer/src/index.js'),
  },
  'fill-blanks': {
    schema: () => import('../../../../widgets/fill-blanks/form-schema.json'),
    catalog: () => import('../../../../widgets/fill-blanks/authoring/en.json'),
    element: () => import('../../../../widgets/fill-blanks/src/index.js'),
  },
  matching: {
    schema: () => import('../../../../widgets/matching/form-schema.json'),
    catalog: () => import('../../../../widgets/matching/authoring/en.json'),
    element: () => import('../../../../widgets/matching/src/index.js'),
  },
  ordering: {
    schema: () => import('../../../../widgets/ordering/form-schema.json'),
    catalog: () => import('../../../../widgets/ordering/authoring/en.json'),
    element: () => import('../../../../widgets/ordering/src/index.js'),
  },
  flashcard: {
    schema: () => import('../../../../widgets/flashcard/form-schema.json'),
    catalog: () => import('../../../../widgets/flashcard/authoring/en.json'),
    element: () => import('../../../../widgets/flashcard/src/index.js'),
  },
  rating: {
    schema: () => import('../../../../widgets/rating/form-schema.json'),
    catalog: () => import('../../../../widgets/rating/authoring/en.json'),
    element: () => import('../../../../widgets/rating/src/index.js'),
  },
};

/**
 * @typedef {{name: string, title: string, examples: ReadonlyArray<{id: string, label: string}>,
 *   loadSchema: () => Promise<any>, loadCatalog: () => Promise<any>,
 *   loadElement: () => Promise<{suggestedTagName: string, WidgetClass: Function}>}} Editable
 */

/** @type {ReadonlyArray<Editable>} */
export const EDITABLE = Object.freeze(
  CATALOG.filter((entry) => entry.editable !== false && entry.module in LOADERS).map((entry) => {
    const load = LOADERS[entry.module];
    return Object.freeze({
      name: entry.module,
      title: entry.title,
      examples: Object.freeze(entry.examples.map(({ id, label }) => Object.freeze({ id, label }))),
      loadSchema: async () => (await load.schema()).default,
      loadCatalog: async () => (await load.catalog()).default,
      loadElement: load.element,
    });
  }),
);

/**
 * @param {string | null} name
 * @returns {Editable | undefined}
 */
export function findEditable(name) {
  return EDITABLE.find((entry) => entry.name === name);
}

/**
 * Define a widget's element under its suggested name, once, and return the name.
 *
 * The host defines; the widget module never does (MODULE-019). The same idempotent
 * define as `apps/studio-harness/src/bundle-set.js`: a second call for one name would
 * throw, and under Node there is no registry, so only the name is returned.
 *
 * @param {{suggestedTagName?: unknown, WidgetClass?: unknown}} elementModule
 * @returns {string}
 */
export function registerWidget(elementModule) {
  const { suggestedTagName, WidgetClass } = elementModule ?? {};
  const registry = globalThis.customElements;
  if (
    registry !== undefined &&
    typeof WidgetClass === 'function' &&
    registry.get(/** @type {string} */ (suggestedTagName)) === undefined
  ) {
    registry.define(
      /** @type {string} */ (suggestedTagName),
      /** @type {CustomElementConstructor} */ (WidgetClass),
    );
  }
  return /** @type {string} */ (suggestedTagName);
}
