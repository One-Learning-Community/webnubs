// A new variation's id, which is its file's name: lower-case words joined by hyphens, never one
// that exists.

/**
 * @param {string} label
 * @param {string[]} taken
 * @returns {string}
 */
export function exampleId(label, taken) {
  const base =
    label
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'variation';
  const used = new Set(taken);
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}
