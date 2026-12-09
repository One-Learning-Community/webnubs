// The `./slots` subpath: a slot-and-bank activity's plumbing, for a nub whose learner fills
// slots from a shared list of entries (webnubs-fill-blanks' word bank, webnubs-matching). Lit-free and
// import-free, host-provided like `./state` (`test/subpaths-import-nothing.test.js`).
//
// ENTRIES, NOT STRINGS, ARE THE UNIT. A slot holds the index of a bank entry or `null`, so two
// identical words are two entries, told apart by place; a nub's judge compares their text.

/** FNV-1a, 32-bit: a stable seed from text. */
function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** mulberry32: a small, deterministic generator, identical in every engine. */
function generator(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A new array holding `items` in an order fixed by `seedText`: the same on every load and in
 * every engine, so a stored entry index keeps its meaning.
 *
 * @template T
 * @param {readonly T[]} items
 * @param {string} seedText
 * @returns {T[]}
 */
export function seededShuffle(items, seedText) {
  const next = generator(hash(seedText));
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Put `entry` in `slot`. An entry already in another slot MOVES: that slot empties, and `from`
 * names it so the caller can say so. `null` empties `slot`. Pure; returns a new array.
 *
 * @param {readonly (number | null)[]} responses
 * @param {number} slot
 * @param {number | null} entry
 * @returns {{responses: (number | null)[], from: number}}
 */
export function placeEntry(responses, slot, entry) {
  const next = [...responses];
  const found = entry === null ? -1 : next.indexOf(entry);
  const from = found !== -1 && found !== slot ? found : -1;
  if (from !== -1) next[from] = null;
  next[slot] = entry;
  return { responses: next, from };
}

/**
 * Make each slot select show its response. A `selected` attribute sets an option's default,
 * which an engine need not re-apply to a select the learner has changed, so `.value` is set
 * after each render. The slot's index is `data-slot`, else `data-blank`.
 *
 * @param {ParentNode | null | undefined} root
 * @param {string} selector
 * @param {readonly unknown[]} responses
 */
export function syncSlotSelects(root, selector, responses) {
  for (const select of root?.querySelectorAll(selector) ?? []) {
    const index = Number(select.dataset.slot ?? select.dataset.blank);
    const response = responses[index];
    const value = typeof response === 'number' ? String(response) : '';
    if (select.value !== value) select.value = value;
  }
}
