import { EXAMPLE_FILES } from './example-files.js';

// Images in example content are written as paths under `media/` and resolved against the
// page's own address when an example boots, because a widget's form schema wants an absolute
// address and no address is written down in this application.

/**
 * A deep copy of `config` with every `image` path resolved against `href`.
 *
 * @template T
 * @param {T} config
 * @param {string} href The page's address.
 * @returns {T}
 */
export function resolveMedia(config, href) {
  if (Array.isArray(config))
    return /** @type {T} */ (config.map((item) => resolveMedia(item, href)));
  if (config === null || typeof config !== 'object') return config;
  return /** @type {T} */ (
    Object.fromEntries(
      Object.entries(config).map(([key, value]) => [
        key,
        key === 'image' && typeof value === 'string'
          ? new URL(value, href).href
          : resolveMedia(value, href),
      ]),
    )
  );
}

/**
 * Every image address in a resolved config, for the content's attribution records.
 *
 * @param {unknown} config
 * @returns {string[]}
 */
export function imagesIn(config) {
  if (Array.isArray(config)) return config.flatMap(imagesIn);
  if (config === null || typeof config !== 'object') return [];
  return Object.entries(config).flatMap(([key, value]) =>
    key === 'image' && typeof value === 'string' ? [value] : imagesIn(value),
  );
}

/**
 * Who made each image under `media/`, and its licence, gathered from the `credits` of the
 * widgets' example files that use it. Every image content names needs an entry: the content's `metadata.assets` carries one record per image address, and a widget
 * refuses an image with none.
 *
 * @type {Readonly<Record<string, {title: string, author: string, license: string}>>}
 */
export const MEDIA_CREDITS = Object.freeze(
  Object.assign({}, ...Object.values(EXAMPLE_FILES).map((file) => file.credits ?? {})),
);

/**
 * The attribution records for every image in a resolved config.
 *
 * @param {unknown} resolved A config already passed through {@link resolveMedia}.
 * @param {string} href The page's address it was resolved against.
 * @returns {Array<{source: string, title: string, author: string, license: string}>}
 */
export function assetRecords(resolved, href) {
  const base = new URL('./', href).href;
  return [...new Set(imagesIn(resolved))].map((source) => {
    const credit = source.startsWith(base) ? MEDIA_CREDITS[source.slice(base.length)] : undefined;
    if (credit === undefined) {
      throw new Error(
        `no credit for the image ${source}; add one to the "credits" of the example file that uses it.`,
      );
    }
    return { source, ...credit };
  });
}
