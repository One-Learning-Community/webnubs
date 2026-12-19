// The ids an editor mints. `<type stem>-<8 random base36>` for a widget, `s-<8 random base36>`
// for a slot, checked against every id already in the document.
//
// RANDOM, NOT COUNTED. A counter would hand a new widget the id of one the author removed a
// minute ago, and a host keys learner state by widget id: the new widget would adopt the old
// one's stored answers. Authors never see these ids.

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

/**
 * The stem of a widget id from a descriptor name: the part after the last `/`, without a
 * leading `widget-`, lowercased to letters, digits and hyphens.
 *
 * @param {string} packageName
 * @returns {string}
 */
export function typeStem(packageName) {
  const last = String(packageName ?? '').split('/').at(-1) ?? '';
  const stem = last
    .replace(/^widget-/, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return stem === '' ? 'widget' : stem;
}

/** @param {() => number} random */
function suffix(random) {
  let out = '';
  for (let i = 0; i < 8; i += 1) out += ALPHABET[Math.floor(random() * ALPHABET.length) % ALPHABET.length];
  return out;
}

/** @param {string} prefix @param {Set<string>} taken @param {() => number} random */
function mint(prefix, taken, random) {
  for (;;) {
    const id = `${prefix}-${suffix(random)}`;
    if (!taken.has(id)) return id;
  }
}

/**
 * @param {string} packageName
 * @param {Set<string>} taken
 * @param {() => number} [random]
 */
export function newWidgetId(packageName, taken, random = Math.random) {
  return mint(typeStem(packageName), taken, random);
}

/** @param {Set<string>} taken @param {() => number} [random] */
export function newSlotId(taken, random = Math.random) {
  return mint('s', taken, random);
}

/**
 * Every widget and slot id in a document.
 *
 * @param {{widgets?: unknown}} content
 * @returns {Set<string>}
 */
export function takenIds(content) {
  const taken = new Set();
  for (const entry of Array.isArray(content?.widgets) ? content.widgets : []) {
    if (typeof entry?.widgetId === 'string') taken.add(entry.widgetId);
    for (const slot of Array.isArray(entry?.slots) ? entry.slots : []) {
      if (typeof slot?.slotId === 'string') taken.add(slot.slotId);
    }
  }
  return taken;
}
