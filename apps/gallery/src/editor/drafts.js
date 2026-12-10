// One draft per widget, in this browser's local storage, and nowhere else.
//
// EVERY STORAGE CALL IS WRAPPED. Storage throws in private browsing, when it is full, and
// when the browser blocks it; none of that should stop anyone editing. Drafts are simply
// not kept then.
//
// A DRAFT THAT NO LONGER FITS IS SET ASIDE, NOT LOADED. One that does not parse, has
// another storage version, was written against another config revision of its widget,
// carries keys the schema has no place for, or holds a value of the wrong type is
// cleared, and `read` says so, so the page can tell the author. A draft that is merely
// incomplete loads: that is what a draft is. (Missing values are `required` errors and
// out-of-range ones are others; only `type` marks a draft the form could not show.)

import { validate } from '@webnubs/content-validate';

import { unknownKeys } from './schema-walk.js';

export const DRAFT_PREFIX = 'webnubs-editor:draft:';
const VERSION = 1;

/**
 * @param {Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined} [storage]
 */
export function createDraftStore(storage = safeLocalStorage()) {
  /** @param {() => any} action @param {any} fallback */
  const attempt = (action, fallback) => {
    try {
      return storage === undefined ? fallback : action();
    } catch {
      return fallback;
    }
  };

  const clear = (/** @type {string} */ widget) => {
    attempt(() => storage?.removeItem(DRAFT_PREFIX + widget), undefined);
  };

  return Object.freeze({
    /**
     * @param {string} widget
     * @param {{configVersion?: number}} formSchema
     * @returns {{config: object, from?: string} | {discarded: true} | null}
     */
    read(widget, formSchema) {
      const raw = attempt(() => storage?.getItem(DRAFT_PREFIX + widget), null);
      if (raw === null || raw === undefined) return null;
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch {
        clear(widget);
        return { discarded: true };
      }
      const config = parsed?.config;
      const fits =
        parsed?.v === VERSION &&
        parsed.configVersion === formSchema.configVersion &&
        config !== null &&
        typeof config === 'object' &&
        !Array.isArray(config) &&
        unknownKeys(config, formSchema).length === 0 &&
        !validate(config, formSchema, {}).errors.some((error) => error.keyword === 'type');
      if (!fits) {
        clear(widget);
        return { discarded: true };
      }
      return typeof parsed.from === 'string' ? { config, from: parsed.from } : { config };
    },

    /**
     * @param {string} widget
     * @param {object} config
     * @param {{from?: string, configVersion?: number}} [about] `from` is what the draft
     *   started from, so reopening that same starting point does not ask whether to
     *   replace the draft with it. `configVersion` is the widget's config revision the
     *   draft was written against.
     */
    write(widget, config, { from, configVersion } = {}) {
      attempt(
        () =>
          storage?.setItem(
            DRAFT_PREFIX + widget,
            JSON.stringify({ v: VERSION, configVersion, from, config }),
          ),
        undefined,
      );
    },

    clear,
  });
}

/** `localStorage` itself can throw on access, so even reaching for it is wrapped. */
function safeLocalStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}
