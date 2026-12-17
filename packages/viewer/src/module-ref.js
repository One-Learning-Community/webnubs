// One content entry's module reference, turned into an absolute, configured URL. Shared by
// `createViewer`, which mounts the module, and `./check.js`, which asks its class about a config
// before publishing: both reach a module by the same rules, so a widget a page would refuse is
// one a check refuses too.
//
// This module imports nothing.

/**
 * Turn one content entry's module reference into an absolute, configured URL.
 *
 * ── TWO REFERENCE SHAPES, AND BOTH ARE CHECKED AGAINST THE SAME TABLE ──
 *
 * The published envelope requires `{url, integrity}` with an absolute https URL, and
 * `origins.js` resolves `{origin, path}` against the configured table. Both arrive
 * here, and neither is trusted:
 *
 *   `{origin, path}`  resolved through the table. This is the shape that makes the
 *                     mirror path one call with a different object.
 *   `{url}`           accepted only when its origin is one the deployment configured.
 *                     A pinned URL naming an origin nobody configured is content
 *                     choosing where its bytes come from, which is the decision
 *                     INTEGRITY-009 and INTEGRITY-010 reserve for configuration — and
 *                     it arrives looking exactly like a successful resolution.
 *
 * @param {object} entry A content entry, carrying `module` and `widgetId`.
 * @param {{resolve: (ref: {origin: string, path: string}) => string, names: () => string[]}} resolver
 *   The configured origins, from `createOriginResolver`.
 * @returns {string}
 */
export function resolveModuleReference(entry, resolver) {
  const reference = entry?.module;

  if (reference === null || typeof reference !== 'object') {
    throw new TypeError('A widget entry must carry a module reference.');
  }

  if (typeof reference.origin === 'string' && typeof reference.path === 'string') {
    return resolver.resolve(reference);
  }

  if (typeof reference.url !== 'string' || reference.url.length === 0) {
    throw new TypeError(
      'A module reference must carry either a configured origin name with a path ' +
        'beneath it, or the pinned absolute URL the content envelope requires.',
    );
  }

  // The same origin the configured table already names, reached from the other
  // direction: the reference's own origin has to BE one of the configured bases.
  // Compared as origins rather than as prefixes, so a base and a look-alike host that
  // merely starts with the same characters are not the same answer.
  const declaredOrigin = new URL(reference.url).origin;
  const configured = resolver
    .names()
    .some((name) => safeOrigin(resolver.resolve({ origin: name, path: './' })) === declaredOrigin);

  if (!configured) {
    throw Object.assign(
      new Error(
        `The pinned module URL for "${String(entry.widgetId)}" resolves to an origin ` +
          'this deployment did not configure. Content chooses which configured origin ' +
          'its bytes come from and never what origin (INTEGRITY-010), so a reference ' +
          'naming an unconfigured one is refused rather than fetched.',
      ),
      { code: 'unconfigured-origin' },
    );
  }

  return reference.url;
}

/**
 * The origin of a URL, or a value that can equal no origin.
 *
 * @param {string} value
 * @returns {string | null}
 */
function safeOrigin(value) {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}
