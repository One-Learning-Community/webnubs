// The one asset this host's author page can offer: a placeholder image the host draws itself
// (`/placeholder/{width}x{height}`, App\Http\Controllers\PlaceholderImageController).
//
// WHY IT COMES WITH A RECORD. An image field is accepted only when the document's
// `metadata.assets` has an entry whose `source` is the image's address, and the editor checks
// that before anything is sent. The editor writes the entry itself when its `pickAsset` answers
// with an `asset`, so this builds that answer. The host can vouch for the image because the
// host made it; it can say nothing about an address an author types.
//
// Imports nothing, so it runs under node exactly as it runs in the page.

const WHOLE = /^[1-9][0-9]*$/;

/**
 * @param {unknown} value A side, as a number or as typed text.
 * @param {number} maxSide
 * @returns {number | null}
 */
function side(value, maxSide) {
  const text = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : '';
  if (!WHOLE.test(text)) return null;
  const number = Number(text);
  return number <= maxSide ? number : null;
}

/**
 * The placeholder image of a size, as the editor's `pickAsset` wants a chosen asset.
 *
 * @param {{url: string, maxSide: number} | null | undefined} placeholder The page's data: where
 *   the images are served and the largest side drawn. Absent when the host offers none.
 * @param {unknown} width
 * @param {unknown} height
 * @returns {{source: string, title: string, author: string, license: string} | null} null for
 *   a size the host will not draw
 */
export function placeholderAsset(placeholder, width, height) {
  if (placeholder === null || placeholder === undefined) return null;
  const w = side(width, placeholder.maxSide);
  const h = side(height, placeholder.maxSide);
  if (w === null || h === null) return null;
  return {
    source: `${placeholder.url}/${w}x${h}`,
    title: `Placeholder image, ${w} by ${h}`,
    author: 'WebNubs contributors',
    license: 'Apache-2.0',
  };
}

/**
 * This host's one recording, for an audio field: its own demo clip, with the record that vouches
 * for it. Null where the host offers none (the page is not served over https).
 *
 * @param {{recording?: unknown} | null | undefined} placeholder
 * @returns {{source: string, title: string, author: string, license: string} | null}
 */
export function sampleRecording(placeholder) {
  const source = placeholder?.recording;
  if (typeof source !== 'string' || source === '') return null;
  return { source, title: 'Three notes', author: 'WebNubs contributors', license: 'Apache-2.0' };
}
