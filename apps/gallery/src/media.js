import { EXAMPLE_FILES } from './example-files.js';

// Images and recordings in example content are written as paths under `media/` and resolved against the
// page's own address when an example boots, because a widget's form schema wants an absolute
// address and no address is written down in this application.

/**
 * The config properties that hold an asset: an image, the audio widget's recording, a
 * flashcard's recording for either side, and the video widget's file. An asset is an object
 * whose `src` is the path (FORM-064); a video's `poster` and each of its caption `tracks` have
 * one too.
 */
const MEDIA_KEYS = new Set(['image', 'audio', 'frontAudio', 'backAudio', 'video']);

/** @param {unknown} value */
const isAsset = (value) =>
  value !== null &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  typeof (/** @type {{src?: unknown}} */ (value).src) === 'string';

/**
 * An asset with every path in it resolved against `href`.
 *
 * @param {Record<string, unknown>} asset
 * @param {string} href
 */
function resolveAsset(asset, href) {
  const resolved = { ...asset, src: new URL(/** @type {string} */ (asset.src), href).href };
  if (typeof asset.poster === 'string') resolved.poster = new URL(asset.poster, href).href;
  if (Array.isArray(asset.tracks)) {
    resolved.tracks = asset.tracks.map((track) =>
      isAsset(track) ? { ...track, src: new URL(track.src, href).href } : track,
    );
  }
  return resolved;
}

/**
 * A deep copy of `config` with every media path resolved against `href`.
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
        MEDIA_KEYS.has(key) && isAsset(value)
          ? resolveAsset(value, href)
          : resolveMedia(value, href),
      ]),
    )
  );
}

/**
 * Every image or recording address in a resolved config, for the content's attribution records.
 *
 * @param {unknown} config
 * @returns {string[]}
 */
export function imagesIn(config) {
  if (Array.isArray(config)) return config.flatMap(imagesIn);
  if (config === null || typeof config !== 'object') return [];
  return Object.entries(config).flatMap(([key, value]) =>
    MEDIA_KEYS.has(key) && isAsset(value) ? [value.src] : imagesIn(value),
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

/** The kinds of file the gallery bundles, by the end of their name. */
const TYPES_BY_EXTENSION = Object.freeze({
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
});

/**
 * The media type of a bundled file, read from its name, or `''` for a name it does not know.
 *
 * @param {string} path
 * @returns {string}
 */
export function mediaTypeOf(path) {
  const dot = path.lastIndexOf('.');
  if (dot === -1) return '';
  return TYPES_BY_EXTENSION[path.slice(dot + 1).toLowerCase()] ?? '';
}

/**
 * The files a field accepts (FORM-053): each entry of `accept` is `type/subtype` or `type/*`. A
 * field that says nothing is offered everything.
 *
 * @template {{type: string}} T
 * @param {T[]} files
 * @param {string[] | undefined} accept
 * @returns {T[]}
 */
export function offeredFor(files, accept) {
  if (!Array.isArray(accept) || accept.length === 0) return files;
  return files.filter((file) =>
    accept.some((entry) =>
      entry.endsWith('/*') ? file.type.startsWith(entry.slice(0, -1)) : file.type === entry,
    ),
  );
}
