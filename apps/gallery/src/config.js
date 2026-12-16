// What the gallery hands the viewer for one example: origins, the manifest, the content and
// the saved state to seed. Data only; `main.js` does the booting.

import { assetRecords, resolveMedia } from './media.js';
import { WIDGET_MODULES } from './modules.js';

/**
 * Both origins are the page's own directory. No address is written down in this application.
 *
 * @param {string} href
 */
function originsFrom(href) {
  const base = new URL('./', href).href;
  return { primary: base, mirror: base };
}

/**
 * The pinned module reference for one widget, from the install record.
 *
 * @param {{modules: ReadonlyArray<{path: string, integrity: string}>}} installRecord
 * @param {string} name
 * @returns {{origin: 'primary', path: string, integrity: string}}
 */
export function moduleRef(installRecord, name) {
  return moduleRefFrom(new Map(installRecord.modules.map((entry) => [entry.path, entry])), name);
}

/**
 * @param {Map<string, {path: string, integrity: string}>} byPath
 * @param {string} name
 * @returns {{origin: 'primary', path: string, integrity: string}}
 */
function moduleRefFrom(byPath, name) {
  const path = WIDGET_MODULES.find((module) => module.name === name)?.path;
  const installed = path === undefined ? undefined : byPath.get(path);
  if (installed === undefined) {
    throw new Error(
      `the install record carries no module at "${path ?? name}". ` +
        '`scripts/prepare-artifacts.mjs` installs every widget the gallery shows; run it again.',
    );
  }
  return { origin: 'primary', path: `./${installed.path}`, integrity: installed.integrity };
}

/**
 * @param {{
 *   installRecord: {modules: ReadonlyArray<{path: string, integrity: string, title: string}>},
 *   href: string,
 *   example: import('./catalog.js').Example,
 * }} options
 * @returns {{origins: object, manifest: object, content: any, seeds: Map<string, unknown>}}
 */
export function buildExampleConfig({ installRecord, href, example }) {
  const byPath = new Map(installRecord.modules.map((entry) => [entry.path, entry]));
  const [moduleName, slug] = example.id.split('/');

  const refFor = (/** @type {string} */ name) => moduleRefFrom(byPath, name);

  /** @type {Map<string, unknown>} */
  const seeds = new Map();
  /** @type {any[]} */
  const widgets = [];

  /**
   * @param {string} widgetId
   * @param {string} name
   * @param {object} config
   * @param {unknown} seed
   * @param {object} [extra] Fields on the entry itself, such as a container's slots.
   */
  const add = (widgetId, name, config, seed, extra = {}) => {
    widgets.push({
      widgetId,
      module: refFor(name),
      config: resolveMedia(config, href),
      configVersion: 1,
      ...extra,
    });
    if (seed !== undefined) seeds.set(widgetId, seed);
  };

  const children = example.children ?? [];
  add(
    slug,
    moduleName,
    example.config,
    example.seed,
    children.length === 0
      ? {}
      : {
          // A container's structure is written on its entry, not in its config.
          slots: children.map((child) => ({
            slotId: child.widgetId,
            childWidgetId: child.widgetId,
            label: child.label,
            // A timed container's slot carries its time (ENVELOPE-044).
            ...(child.at === undefined ? {} : { at: child.at }),
          })),
          aggregationPolicy: 'mean',
          unattemptedChildPolicy: 'exclude-from-denominator',
        },
  );
  for (const child of children) add(child.widgetId, child.module, child.config, child.seed);

  const assets = widgets.flatMap((entry) => assetRecords(entry.config, href));

  /** @type {Record<string, {title: string, tokens?: Array<object>}>} */
  const manifest = {};
  for (const entry of installRecord.modules) {
    // The declared tokens come from the install record (MODULE-032): taken at install from the
    // element manifest's hashed bytes, never read from a file at view time.
    manifest[entry.integrity] = {
      title: entry.title,
      ...(entry.tokens === undefined ? {} : { tokens: entry.tokens }),
    };
  }

  return {
    origins: originsFrom(href),
    manifest,
    content: {
      schemaVersion: 1,
      contentInstanceId: `gallery-${example.id.replace('/', '-')}`,
      ...(assets.length === 0 ? {} : { metadata: { assets } }),
      widgets,
    },
    seeds,
  };
}
