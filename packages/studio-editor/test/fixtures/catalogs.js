// Catalogs in the four states a real deployment produces: complete, partially
// overridden, partially translated, and broken.
//
// Every catalog here is FLAT and keyed by string, which is FORM-028's shape: one
// file per locale, the shape every translation tool already ingests. None of them
// is keyed by locale, because a resolver is handed the catalogs for the active
// locale and never chooses between locales — that is what makes FORM-033
// unreachable rather than merely forbidden.
//
// Exported as functions for the same reason `./schema.js` is: a shared object is a
// thing one test can mutate and the next test inherits.

/**
 * The widget's own catalog, as shipped. Partially translated on purpose:
 * `deck.notes.label` is absent, `deck.subtitle.description` is present but empty,
 * and both are states a translation in progress actually reaches.
 *
 * @returns {Record<string, string>}
 */
export function bundleCatalog() {
  return {
    'deck.title.label': 'Deck title (bundle)',
    'deck.subtitle.label': 'Subtitle (bundle)',
    // Present, empty. A translation tool wrote the row and nobody filled it in.
    'deck.subtitle.description': '',
    'deck.summary.label': 'Summary (bundle)',
    'deck.cards.label': 'Cards (bundle)',
    // `deck.notes.label` is deliberately absent.
  };
}

/**
 * An administrator's override catalog covering some of the same keys and not
 * others — FORM-035's mechanism in the state it is normally in, since an
 * institution overrides the handful of strings it disagrees with rather than all
 * of them.
 *
 * @returns {Record<string, string>}
 */
export function platformCatalog() {
  return {
    'deck.title.label': 'Deck title (platform)',
    'deck.cards.label': 'Cards (platform)',
    // Present, empty: the override was created and left blank. FORM-034 forbids
    // rendering it, so resolution must continue to the bundle.
    'deck.summary.label': '',
  };
}

/**
 * The studio's own chrome catalog. Separate store, separate keyspace — FORM-039.
 *
 * @returns {Record<string, string>}
 */
export function chromeCatalog() {
  return {
    'studio.required': 'Required',
    'studio.addItem': 'Add item',
    'studio.publish': 'Publish content',
    // Deliberately shares a key NAME with nothing in the bundle catalog, so a
    // resolver that could see both would be visible as a resolution rather than as
    // a coincidence.
    'studio.title.label': 'Studio title',
  };
}

/**
 * Every way a catalog can be broken while still being valid JSON.
 *
 * @returns {Record<string, unknown>}
 */
export function malformedCatalog() {
  return {
    'deck.title.label': 42,
    'deck.subtitle.label': { nested: 'object' },
    'deck.summary.label': null,
    'deck.cards.label': ['an', 'array'],
    // The one entry that is a usable string, so a test can prove the others
    // degraded individually rather than taking the catalog down with them.
    'deck.notes.label': 'Notes (malformed catalog, this one is fine)',
  };
}

/** The catalogs that are not objects at all. */
export const NON_OBJECT_CATALOGS = Object.freeze([null, undefined, 'a string', 7, ['an', 'array']]);

/**
 * A Welsh catalog carrying category-suffixed keys.
 *
 * Welsh has six plural categories — zero, one, two, few, many, other — so four of
 * these select on counts that are all `other` in English. `deck.cards.count` is
 * complete; `deck.changes.count` deliberately carries only `other`, so a count
 * selecting `few` has to fall back to it; `deck.missing.count` carries nothing at
 * all, so it has to reach tier three.
 *
 * @returns {Record<string, string>}
 */
export function welshPluralCatalog() {
  return {
    'deck.cards.count.zero': 'dim cardiau',
    'deck.cards.count.one': '{n} cerdyn',
    'deck.cards.count.two': '{n} gerdyn',
    'deck.cards.count.few': '{n} cherdyn',
    'deck.cards.count.many': '{n} chardiau',
    'deck.cards.count.other': '{n} cerdyn',
    'deck.changes.count.other': '{n} newid',
  };
}

/**
 * A Polish catalog. Four categories — one, few, many, other — and the two that
 * matter here (`few` at 2, `many` at 5) are both `other` in English.
 *
 * @returns {Record<string, string>}
 */
export function polishPluralCatalog() {
  return {
    'deck.cards.count.one': '{n} karta',
    'deck.cards.count.few': '{n} karty',
    'deck.cards.count.many': '{n} kart',
    'deck.cards.count.other': '{n} karty',
  };
}
