// The `asset-ref` field constraint: an object whose `src` has an attribution record that
// actually names it.
//
// FORM-024 makes the value an object whose `src` is an absolute `https` URL. FORM-025
// requires a host to reject a value for which the envelope's `metadata.assets` carries no
// entry whose `source` equals that `src`. ENVELOPE-030 is what makes the second check
// possible at all: it requires every `metadata.assets` entry to carry a `source` holding the
// absolute `https` URL of the asset it attributes. Without that property an attribution
// record and an asset reference share no join key and there is nothing to match on.
//
// Together these turn §9 of `02-content-envelope.md` from a reserved slot into an
// enforceable one: an asset referenced by a field is an asset with an attribution record,
// checked, rather than an asset somebody was supposed to attribute.
//
// `src` IS A `url` FIELD IN ITS OWN RIGHT (FORM-064), and the walk reaches it through
// `properties`. So a `src` that is not a permitted URL is reported there, once, as that, and
// this check says nothing about it: a missing attribution would be a true statement about
// such a value but the wrong diagnosis, and would send an author to fix the envelope when the
// problem is the address. The same goes for `poster` and each track: they are `url` fields,
// and only `src` is joined.
//
// THAT RESTS ON THE SCHEMA HAVING BEEN INSTALLED. FORM-064 makes `src` a `url` field, and
// the install check refuses an asset subschema that says otherwise, so the `url` check is
// always there for content a host accepts. Against a schema nobody install-checked this
// check does not stand in for it, on purpose: saying it twice for every checked schema, to
// cover one that was never checked, is the wrong trade.
//
// THE ERROR NAMES `src`, not the object, because that is the box an author changes.

import { schemeOf } from './url.js';

/**
 * The `asset-ref` field constraint.
 *
 * @param {unknown} value The authored value, unrepaired.
 * @param {string} instancePath RFC 6901 pointer to where the value sits.
 * @param {{metadata?: unknown}} [context] The content envelope's `metadata`.
 * @returns {{valid: boolean, errors: ReadonlyArray<{instancePath: string,
 *   keyword: string, value: unknown, message: string}>}}
 */
export function checkAssetRef(value, instancePath, context) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return {
      valid: false,
      errors: [
        Object.freeze({
          instancePath,
          keyword: 'asset-ref',
          value,
          message:
            'An asset is an object with a "src" and the details that come with it, such as ' +
            '{"src": "https://…"}. This is not an object.',
        }),
      ],
    };
  }

  const src = readOwn(value, 'src');
  if (!schemeOf(src).ok) return { valid: true, errors: [] };
  if (attributionExists(context, src)) return { valid: true, errors: [] };

  return {
    valid: false,
    errors: [
      Object.freeze({
        instancePath: `${instancePath}/src`,
        keyword: 'asset-ref',
        value: src,
        message:
          'No entry in the content envelope\'s metadata.assets has a "source" equal to this URL, ' +
          'so this asset has no attribution record.',
      }),
    ],
  };
}

/**
 * Is there an attribution entry whose `source` is exactly this URL?
 *
 * THE MATCH IS EXACT STRING EQUALITY, AND THAT IS DELIBERATE RATHER THAN LAZY.
 * A normalised comparison would treat an attribution record and a field value
 * that differ by a trailing slash as one URL. They describe two URLs, and
 * quietly treating them as one is how an attribution ends up pointing at
 * something other than what shipped. Exactness is also what keeps the check from
 * degenerating into a prefix or origin comparison, which would let one asset be
 * "attributed" by a record naming a different asset on the same host.
 *
 * ENVELOPE-030 already pins `source` to an absolute `https` URL, so an
 * attribution entry cannot be used to legitimise a reference to a `data:` or
 * `javascript:` URL by matching it — the entry could not have held such a URL.
 *
 * @param {unknown} context
 * @param {unknown} value
 */
function attributionExists(context, value) {
  const assets = readOwn(readOwn(context, 'metadata'), 'assets');
  if (!Array.isArray(assets)) return false;

  for (const entry of assets) {
    if (readOwn(entry, 'source') === value) return true;
  }
  return false;
}

/**
 * Read an own data property without invoking anything.
 *
 * The envelope is authored content. Indexing it with a fixed key is still a read
 * through the prototype chain, so an envelope carrying no `metadata` of its own
 * would resolve `metadata` to whatever `Object.prototype` offers under that name
 * — nothing today, and a hazard to rely on. Reading the descriptor and requiring
 * an own data property means the answer is about the content and nothing else,
 * and it declines to run an accessor, which would be config-supplied code
 * executing inside a validator.
 *
 * @param {unknown} source
 * @param {string} key
 * @returns {unknown}
 */
function readOwn(source, key) {
  if (source === null || typeof source !== 'object') return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(source, key);
  if (descriptor === undefined || !('value' in descriptor)) return undefined;
  return descriptor.value;
}
