// Where a widget's bytes are fetched from — decided entirely by a construction
// argument, and by nothing in this file.
//
// NOTHING HERE KNOWS WHICH ORIGIN IT IS TALKING ABOUT. The origins object is the
// entire configurability story: there is no default, no fallback, no environment
// read, and no branch anywhere on which origin arrived. Resolving against a
// mirror is the same call with a different object, which is what makes the mirror
// TESTABLE rather than merely permitted — a flag would have needed a code path,
// and a code path that only the mirror takes is a code path only the mirror's
// users find bugs in.
//
// That is INTEGRITY-010 ("a host MUST resolve widget module origins from
// configuration, with no origin written into implementation code") satisfied
// structurally rather than by grep, and it is decision D-12. The requirement it
// keeps true is INTEGRITY-009: the manifest pins content hashes, not origins, so
// a mirror is verifiable because its bytes are hashed and compared — not trusted
// because of where they came from. A hardcoded origin here would be a mirror that
// cannot be used, and it would arrive as a default that "everyone overrides
// anyway", which is to say one nobody notices until the mirror is the only
// reachable origin.
//
// The negative claim — that no origin literal exists anywhere under
// `packages/viewer/src` — is asserted by `test/no-hardcoded-origin.test.js`,
// against a scanner that is separately proven to report one when it is given one.
//
// This module has no imports. It computes a URL and refuses; it never fetches,
// and it never verifies. Verification is `./integrity.js`, which takes the
// absolute URL this file produced and never resolves one itself.

/**
 * Thrown when a module URL cannot be resolved from the configuration supplied.
 *
 * Named and exported rather than a bare `Error`, because every refusal below is
 * a deployment fault an operator has to act on and the actions differ: an unknown
 * key is a missing config entry, an insecure scheme is a wrong config entry, and
 * an absolute path in content is a content-side attempt to choose an origin. A
 * caller that can only read the message can only log it.
 */
export class OriginResolutionError extends Error {
  /**
   * @param {string} code Stable, machine-readable reason.
   * @param {string} message
   */
  constructor(code, message) {
    super(message);
    this.name = 'OriginResolutionError';
    this.code = code;
  }
}

/**
 * The loopback names that are secure contexts, and therefore the only hosts for
 * which a plain `http:` scheme is admitted.
 *
 * THE EXCEPTION IS LOOPBACK, NOT "DEVELOPMENT", AND THE DISTINCTION IS THE WHOLE
 * REASON THE LIST IS THIS SHORT. `crypto.subtle` — the primitive `./integrity.js`
 * digests with — exists only in a secure context. A plain-http staging origin is
 * not one, so it has no `crypto.subtle` at all; admitting it here would mean
 * admitting an origin on which verification cannot run, and the viewer would
 * either fetch bytes it cannot check or fail at the digest step having already
 * been told the URL was fine. Loopback is a secure context by definition, so it
 * is the one case where `http:` costs nothing. "http in development" is not a
 * rule a URL can be tested against; loopback is.
 */
const LOOPBACK_HOSTS = Object.freeze(['localhost', '127.0.0.1', '[::1]']);

/**
 * @param {string} hostname A parsed URL's `hostname`, already lowercased by the
 *   URL parser.
 * @returns {boolean} Whether this host is a secure context without TLS.
 */
function isLoopback(hostname) {
  if (LOOPBACK_HOSTS.includes(hostname)) return true;
  // `*.localhost` resolves to loopback and is a secure context on the same terms.
  if (hostname.endsWith('.localhost')) return true;
  // The whole 127.0.0.0/8 block, not just the one address people type.
  return /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname);
}

/**
 * Normalise the origins argument to a `Map`.
 *
 * A `Map`, not the object itself, and for the reason `widget-base/src/channel.js`
 * gives about its pending table: THE KEY ARRIVES FROM CONTENT. A property lookup
 * for `__proto__`, `constructor` or `toString` on a plain object is a hit that
 * returns something from the prototype chain, and the something is not a string,
 * so the failure surfaces later and somewhere else. A `Map` lookup for those keys
 * is an ordinary miss and refuses by name here, at the point the bad key arrived.
 *
 * @param {Record<string, string>|Map<string, string>} origins
 * @returns {Map<string, string>}
 */
function toOriginsMap(origins) {
  if (origins instanceof Map) return new Map(origins);
  if (origins === null || typeof origins !== 'object') {
    throw new OriginResolutionError(
      'invalid-origins',
      'The origins argument must be an object or a Map of name to base URL. The viewer ' +
        'has no default and cannot resolve anything without being handed one (D-12).',
    );
  }
  // Own enumerable properties only. A `__proto__` key that genuinely came from
  // parsed JSON is an own property and is carried across as an ordinary key; the
  // prototype chain is not.
  return new Map(Object.entries(origins));
}

/**
 * Resolve one module reference against one origins table.
 *
 * @param {{origin: string, path: string}} ref A reference naming an origin by key
 *   and a path beneath it. The key is content-supplied; the value it names is
 *   configuration-supplied. Content therefore chooses WHICH configured origin,
 *   never WHAT origin — INTEGRITY-009's negative form at the resolution step.
 * @param {Record<string, string>|Map<string, string>} origins Origin name to base
 *   URL. Supplied by the embedder at construction; see D-12.
 * @returns {string} An absolute URL.
 * @throws {OriginResolutionError} On an unknown key, a non-secure scheme, or a
 *   reference that tries to name an origin of its own.
 */
export function resolveModuleUrl(ref, origins) {
  const table = toOriginsMap(origins);

  if (ref === null || typeof ref !== 'object') {
    throw new OriginResolutionError(
      'invalid-ref',
      'A module reference must be an object carrying an `origin` key and a `path`.',
    );
  }

  const { origin: name, path } = ref;

  if (typeof name !== 'string' || name === '') {
    throw new OriginResolutionError(
      'invalid-ref',
      'A module reference must name an origin with a non-empty string `origin` key.',
    );
  }

  if (typeof path !== 'string' || path === '') {
    throw new OriginResolutionError(
      'invalid-ref',
      `The module reference for origin "${name}" carries no \`path\`.`,
    );
  }

  // Refused before resolution, because `new URL()` would take an absolute or
  // protocol-relative reference wholesale and silently ignore the base. That is
  // content choosing an origin, which is exactly what the origins table exists to
  // prevent, and it would look like a successful resolution.
  if (/^[a-z][a-z0-9+.-]*:/i.test(path) || path.startsWith('//')) {
    throw new OriginResolutionError(
      'absolute-path',
      `The module reference for origin "${name}" carries a path that names an origin of ` +
        'its own. A path is resolved beneath a configured origin; a reference that ' +
        'carries a scheme or an authority has chosen where its bytes come from, which ' +
        'is the decision INTEGRITY-010 reserves for configuration.',
    );
  }

  if (!table.has(name)) {
    // The alternative — falling through to a relative URL — is the failure this
    // refusal exists to prevent: a relative URL resolves against whatever document
    // is loading, so a typo in a content reference becomes a fetch from the
    // embedding page's own origin, which usually 404s and occasionally does not.
    throw new OriginResolutionError(
      'unknown-origin',
      `No origin named "${name}" is configured. Configured names: ` +
        `${[...table.keys()].map((key) => JSON.stringify(key)).join(', ') || '(none)'}.`,
    );
  }

  const base = table.get(name);

  if (typeof base !== 'string' || base === '') {
    throw new OriginResolutionError(
      'invalid-origins',
      `The configured origin "${name}" is not a base URL string.`,
    );
  }

  /** @type {URL} */
  let url;
  try {
    url = new URL(path, base);
  } catch {
    throw new OriginResolutionError(
      'invalid-origins',
      `The configured origin "${name}" is not a usable base URL, so nothing beneath it ` +
        'can be resolved.',
    );
  }

  // Belt to the pre-resolution braces above. The scheme/authority test rejects the
  // shapes that are recognisable as such in the reference; this rejects anything
  // that escaped the configured origin however it managed it, by comparing the
  // result rather than by predicting the input.
  const baseOrigin = new URL(base).origin;
  if (url.origin !== baseOrigin) {
    throw new OriginResolutionError(
      'absolute-path',
      `The module reference for origin "${name}" resolved outside that origin. A path ` +
        'is resolved beneath its configured origin and may not leave it.',
    );
  }

  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLoopback(url.hostname))) {
    throw new OriginResolutionError(
      'insecure-scheme',
      `The origin "${name}" resolves to the ${url.protocol.replace(':', '')} scheme. Widget ` +
        'modules are fetched over TLS, or over loopback, and over nothing else: the digest ' +
        'primitive the viewer verifies bytes with exists only in a secure context, so an ' +
        'origin admitted here that is not one is an origin on which verification cannot run.',
    );
  }

  return url.href;
}

/**
 * Close over one origins table and hand back a resolver.
 *
 * The factory shape is `createChannel(transport, options)`'s, and for the same
 * reason: the configuration is taken once, at construction, so no call site can
 * supply a different one and no call site has to remember to supply one at all.
 *
 * The table is copied at construction. A caller that mutates the object it passed
 * does not change where already-configured modules resolve from, which matters
 * because the alternative is a viewer whose origins can be edited by anything
 * holding a reference to the config object.
 *
 * @param {Record<string, string>|Map<string, string>} origins Origin name to base
 *   URL (D-12). There is no default and no fallback; omitting this is not a
 *   convenience the viewer offers.
 * @returns {{resolve: (ref: {origin: string, path: string}) => string, names: () => string[]}}
 */
export function createOriginResolver(origins) {
  const table = toOriginsMap(origins);

  return {
    /**
     * @param {{origin: string, path: string}} ref
     * @returns {string} An absolute URL.
     */
    resolve: (ref) => resolveModuleUrl(ref, table),

    /**
     * The configured names, for a diagnostic. Not the values: an operator reading
     * a log needs to know which names exist, and printing the bases invites the
     * habit of pasting one into code.
     *
     * @returns {string[]}
     */
    names: () => [...table.keys()],
  };
}
