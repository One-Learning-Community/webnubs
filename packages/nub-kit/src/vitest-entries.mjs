// Name a kit-generated widget in the repository's root vitest.config.ts: its browser glob in
// `BROWSER_INCLUDE`, so the node project never claims its browser files, and its config in
// `projects`, so they run at all. Pure text in, text out: the generator reads and writes.
//
// Each entry goes after the last kit widget in its list, found from the comment that opens the
// kit's part of each list. A file without those comments is left alone and the generator tells
// the user what to add, as it did before it could do this itself.

const LISTS = [
  {
    anchor: '// The kit-generated widgets: see the note above `NODE_INCLUDE`.',
    entry: (name) => `'widgets/${name}/test/browser/**/*.test.js',`,
  },
  {
    anchor: '// The kit-generated widgets, each rooted at itself.',
    entry: (name) => `'./widgets/${name}/vitest.config.ts',`,
  },
];

/** A line inside a kit block: a quoted widgets/ entry or a comment. */
const IN_BLOCK = /^\s*('(\.\/)?widgets\/[^']*',|\/\/)/;

/**
 * @param {string} text The root vitest.config.ts.
 * @param {string} name The widget's directory name under widgets/.
 * @returns {{text: string, added: boolean | null}} `added` is true when anything was written,
 *   false when both entries were already there, null when the anchors are missing.
 */
export function registerWidget(text, name) {
  const lines = text.split('\n');
  const plan = [];
  for (const { anchor, entry } of LISTS) {
    const start = lines.findIndex((line) => line.trim().startsWith(anchor));
    if (start === -1) return { text, added: null };
    let end = start + 1;
    while (end < lines.length && IN_BLOCK.test(lines[end])) end += 1;
    const wanted = entry(name);
    const present = lines.slice(start, end).some((line) => line.trim() === wanted);
    const indent = /^\s*/.exec(lines[end - 1])[0];
    plan.push({ end, line: present ? null : indent + wanted });
  }
  if (plan.every((step) => step.line === null)) return { text, added: false };
  for (const step of [...plan].sort((a, b) => b.end - a.end)) {
    if (step.line !== null) lines.splice(step.end, 0, step.line);
  }
  return { text: lines.join('\n'), added: true };
}
