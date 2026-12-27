// The one rule for an address a widget loads a file from: an image, a recording.
//
// A link in a learner's text is a different question and has its own rule, `httpsOnly` in
// `@webnubs/markdown-dom`. This one answers "may this element fetch from here", and it is the
// browser's own notion of a trustworthy origin: `https`, or plain `http` on this machine, which
// is where a development server and a test runner serve from. Anything else is refused,
// `data:` and `blob:` included, because content is inert JSON and neither names a file a host
// agreed to serve.
//
// MEMBERSHIP OF THE PARSED SCHEME AND HOST, NEVER A SEARCH OF THE TEXT (TEXT-010, TEXT-011).
// `http://localhost.example.test/` contains "localhost" and is not this machine.

/** @param {string} hostname As the URL parser normalised it. */
function isThisMachine(hostname) {
  return (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname === '[::1]' ||
    /^127(?:\.\d{1,3}){3}$/.test(hostname)
  );
}

/**
 * The normalised address a widget may load a file from, or `null` when it may not.
 *
 * @param {unknown} url An absolute address, as content carries it.
 * @returns {string | null}
 */
export function assetAddress(url) {
  if (typeof url !== 'string') return null;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const scheme = parsed.protocol.toLowerCase();
  if (scheme === 'https:') return parsed.href;
  if (scheme === 'http:' && isThisMachine(parsed.hostname)) return parsed.href;
  return null;
}

/**
 * @param {unknown} source
 * @param {string} key
 * @returns {unknown}
 */
function own(source, key) {
  if (source === null || typeof source !== 'object' || Array.isArray(source)) return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(source, key);
  return descriptor !== undefined && 'value' in descriptor ? descriptor.value : undefined;
}

/** @param {unknown} value */
const text = (value) => (typeof value === 'string' ? value : '');

/**
 * What a widget may use of an asset in its settings, or null when there is nothing to load.
 *
 * An asset is an object: `src`, and whichever of `alt`, `transcript`, `poster` and `tracks`
 * the widget's form schema declares (FORM-024, FORM-064). A host has checked it when the
 * content was saved; this is the widget not relying on that, in one place for every widget.
 *
 * - `src` goes through {@link assetAddress}. Without a loadable one the answer is null: a
 *   bare address (what content held before an asset was an object) is null too.
 * - `alt` and `transcript` are the strings as written, or `''`. A transcript is Markdown and
 *   is the caller's to render.
 * - `poster` goes through `assetAddress`, or is `''`.
 * - `tracks` keeps each entry with a loadable address and a language. `kind` is `captions`
 *   unless the entry says `subtitles`; `label` is `''` when there is none.
 *
 * Every member is always present, so a caller reads them without asking first.
 *
 * @param {unknown} value
 * @returns {{src: string, alt: string, transcript: string, poster: string,
 *   tracks: Array<{src: string, lang: string, label: string, kind: 'captions' | 'subtitles'}>} | null}
 */
export function assetOf(value) {
  const src = assetAddress(own(value, 'src'));
  if (src === null) return null;

  /** @type {Array<{src: string, lang: string, label: string, kind: 'captions' | 'subtitles'}>} */
  const tracks = [];
  const listed = own(value, 'tracks');
  if (Array.isArray(listed)) {
    for (const entry of listed) {
      const address = assetAddress(own(entry, 'src'));
      const lang = text(own(entry, 'lang'));
      if (address === null || lang === '') continue;
      tracks.push({
        src: address,
        lang,
        label: text(own(entry, 'label')),
        kind: own(entry, 'kind') === 'subtitles' ? 'subtitles' : 'captions',
      });
    }
  }

  return {
    src,
    alt: text(own(value, 'alt')),
    transcript: text(own(value, 'transcript')),
    poster: assetAddress(own(value, 'poster')) ?? '',
    tracks,
  };
}
