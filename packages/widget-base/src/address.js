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
