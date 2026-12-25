// The authoring module: the classes of a widget's custom field elements, registered here.
//
// A distribution may carry one (MODULE-041). It exports `customFields`, an object keyed by tag
// name, and registers nothing itself (MODULE-042). The host registers each class, from the
// installed file and by no other route (AUTHORING-005), which is this module's whole job.
//
// The address is one the embedder made from its install record. Like the migrations entry it
// must be on this origin, which `script-src 'self'` admits; the embedder's server verified the
// bytes when it installed them and verifies them again when it serves them. Nothing a form
// schema or content carries reaches the import: a schema names a tag, the install record says
// which tags exist, and only those are looked up in the module's export.
//
// Each class is defined under its tag plus a mark of the address, as the viewer does for a
// widget class, so two pinned versions of one widget can be authored on one page. The studio
// is told which name each tag got (`customFieldElements`).

/** @type {Map<string, Promise<Record<string, string>>>} One registration per address. */
const registered = new Map();

/**
 * A short, stable mark of a string. FNV-1a, 32 bits, base 36. The same function the viewer
 * uses for a widget's tag; it is not a security property, only a way to tell addresses apart.
 *
 * @param {string} value
 * @returns {string}
 */
export function shortHash(value) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36).padStart(7, '0');
}

/** @param {unknown} value @returns {value is CustomElementConstructor} */
function isElementClass(value) {
  return typeof value === 'function' && value.prototype instanceof HTMLElement;
}

/**
 * Import the installed authoring module at `address` and define the classes of `tags`.
 *
 * Never rejects. A module that cannot be loaded, an address on another origin, a tag with no
 * export and an export that is not an element class each leave that tag out of the answer;
 * the studio then shows the field's packaging error (AUTHORING-006), and the rest of the form
 * still renders. The reason goes to the console, for whoever packaged the widget.
 *
 * @param {string} address The installed authoring module's address.
 * @param {ReadonlyArray<string>} tags The install record's custom field tags.
 * @param {{importModule?: (href: string) => Promise<Record<string, unknown>>,
 *   define?: (name: string, constructor: CustomElementConstructor) => void}} [deps]
 * @returns {Promise<Record<string, string>>} Each registered tag, and the name it was defined under.
 */
export function registerCustomFields(address, tags, deps = {}) {
  const importModule = deps.importModule ?? ((href) => import(/* @vite-ignore */ href));
  const define = deps.define ?? ((name, constructor) => customElements.define(name, constructor));

  let href;
  try {
    const resolved = new URL(address, location.href);
    if (resolved.origin !== location.origin) {
      console.error(
        `[webnubs editor] the authoring module at ${address} is not on this origin, so it was not loaded`,
      );
      return Promise.resolve({});
    }
    href = resolved.href;
  } catch {
    return Promise.resolve({});
  }

  const earlier = registered.get(href);
  if (earlier !== undefined) return earlier;

  const job = (async () => {
    /** @type {Record<string, string>} */
    const names = {};
    let fields;
    try {
      fields = (await importModule(href)).customFields;
    } catch (error) {
      console.error(`[webnubs editor] the authoring module at ${href} could not be loaded`, error);
      // Not kept as the answer: the next form that asks for this address tries again.
      registered.delete(href);
      return names;
    }
    const mark = shortHash(href);
    for (const tag of tags) {
      const constructor =
        fields !== null && typeof fields === 'object' && Object.hasOwn(fields, tag)
          ? fields[tag]
          : undefined;
      if (!isElementClass(constructor)) {
        console.error(
          `[webnubs editor] the authoring module at ${href} exports no element class for <${tag}>`,
        );
        continue;
      }
      const name = `${tag}-${mark}`;
      try {
        const holder = customElements.get(name);
        if (holder === undefined) define(name, constructor);
        else if (holder !== constructor) {
          throw new Error('that name is already defined, by another class');
        }
        names[tag] = name;
      } catch (error) {
        console.error(`[webnubs editor] <${tag}> could not be registered as <${name}>`, error);
      }
    }
    return names;
  })();

  // Kept before the first await settles, so a second form asking for the same address joins
  // this registration instead of importing again.
  registered.set(href, job);
  return job;
}
