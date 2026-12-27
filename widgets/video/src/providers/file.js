// The file provider: a video file the browser plays itself, with its caption files.
//
// The widget draws a `<video>` element and this hands back a player over it, with the events
// and methods of the YouTube player, so everything above the player (intermissions, the fence,
// time spent, the controls) is the same code for both. The player is the shared one,
// `createElementPlayer` in `@webnubs/widget-base/media`; what is added here is choosing ONE
// caption track, which a file may have several of.
//
// It loads nothing and builds no address. The widget has already put every address through
// `assetOf` (`@webnubs/widget-base`), and the browser fetches them under the page's policy.

import { createElementPlayer } from '@webnubs/widget-base/media';

/**
 * Whether any caption file is served from another origin than the page.
 *
 * A browser reads a `<track>` from another origin only when the video element asks for its
 * media with `crossorigin`, and it then asks for the video file the same way. So the attribute
 * is set only when a track needs it: a video whose captions sit beside the page, or that has
 * none, is fetched as any other media is, with no demand on its server.
 *
 * @param {ReadonlyArray<{src: string}>} tracks
 * @param {string} pageOrigin
 * @returns {boolean}
 */
export function needsCrossOrigin(tracks, pageOrigin) {
  return tracks.some((track) => {
    try {
      return new URL(track.src).origin !== pageOrigin;
    } catch {
      return true;
    }
  });
}

/**
 * The track to show first: the first in the page's language, or the first of all.
 *
 * @param {ReadonlyArray<{lang: string}>} tracks
 * @param {string} language A language tag, such as `pt-BR`. Only its first part is compared.
 * @returns {number} An index into `tracks`; 0 when there are none.
 */
export function trackFor(tracks, language) {
  const wanted = String(language ?? '')
    .toLowerCase()
    .split('-')[0];
  const found = tracks.findIndex((track) => track.lang.toLowerCase().split('-')[0] === wanted);
  return found === -1 ? 0 : found;
}

/**
 * A player over a `<video>` element the widget drew.
 *
 * `setCaptions(on, index)` shows the caption track at `index` among the element's caption and
 * subtitle tracks, and no other; `on === false` shows none. A track that is not showing is
 * `disabled`, so the browser does not fetch a caption file nobody is reading.
 *
 * @param {HTMLVideoElement} element
 */
export function createFilePlayer(element) {
  const player = createElementPlayer(element);
  return Object.assign(player, {
    setCaptions: (/** @type {boolean} */ on, index = 0) => {
      const tracks = Array.from(element.textTracks ?? []).filter(
        (track) => track.kind === 'captions' || track.kind === 'subtitles',
      );
      tracks.forEach((track, at) => {
        track.mode = on && at === index ? 'showing' : 'disabled';
      });
    },
  });
}
