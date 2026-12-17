// A passage with its targets in square brackets: "The fox [jumps] over the dog and [runs]."
// Every word is pickable; a bracketed one is a target. Text between words (spaces,
// punctuation) rides along as `after`, so the passage reads exactly as written.

const WORD = /\[([^[\]]+)\]|[\p{L}\p{N}'’-]+/gu;

/**
 * @param {string} source
 * @returns {{ before: string, words: { text: string, target: boolean, after: string }[] }}
 */
export function parsePassage(source) {
  const words = [];
  let before = '';
  let last = 0;
  for (const match of source.matchAll(WORD)) {
    const gap = source.slice(last, match.index);
    if (words.length === 0) before = gap;
    else words[words.length - 1].after = gap;
    words.push({ text: match[1] ?? match[0], target: match[1] !== undefined, after: '' });
    last = match.index + match[0].length;
  }
  if (words.length === 0) before = source;
  else words[words.length - 1].after = source.slice(last);
  return { before, words };
}

/** One mark per word once checked: `hit`, `missed`, `wrong`, or `null` (left alone, rightly). */
export function markWords(words, picked) {
  return words.map((word, i) => {
    if (word.target) return picked[i] ? 'hit' : 'missed';
    return picked[i] ? 'wrong' : null;
  });
}
