// A guide page as the steps a reader takes, in order. The page is the test's script: there is no
// second list of commands to fall behind it.
//
//   ```sh walkthrough     each line is a command to run in the app
//   ```ini walkthrough    each line is a NAME=value to set in the app's .env
//   <<< @/walkthrough/get-started/routes/web.php     a file to save at routes/web.php
//
// Any other block is only for reading.

/**
 * @typedef {{kind: 'run', command: string}
 *   | {kind: 'env', name: string, value: string}
 *   | {kind: 'file', source: string, target: string}} Step
 */

/**
 * @param {string} markdown
 * @returns {Step[]}
 */
export function walkthroughSteps(markdown) {
  /** @type {Step[]} */
  const steps = [];
  /** @type {{language: string, followed: boolean, lines: string[]} | null} */
  let block = null;

  for (const line of markdown.split(/\r?\n/)) {
    if (block !== null) {
      if (!/^```\s*$/.test(line)) {
        block.lines.push(line);
        continue;
      }
      if (block.followed) steps.push(...stepsOf(block.language, block.lines));
      block = null;
      continue;
    }
    const fence = /^```(\S*)\s*(.*)$/.exec(line);
    if (fence !== null) {
      block = {
        language: fence[1],
        followed: fence[2].split(/\s+/).includes('walkthrough'),
        lines: [],
      };
      continue;
    }
    const include = /^<<< @\/(walkthrough\/[^/]+\/([^\s{[#]+))/.exec(line);
    if (include !== null) steps.push({ kind: 'file', source: include[1], target: include[2] });
  }

  if (block?.followed) throw new Error('a walkthrough block is never closed');
  return steps;
}

/**
 * @param {string} language
 * @param {string[]} lines
 * @returns {Step[]}
 */
function stepsOf(language, lines) {
  const written = lines.filter((line) => line.trim() !== '' && !line.trimStart().startsWith('#'));
  if (language === 'sh') {
    return written
      .join('\n')
      .replace(/\s*\\\n\s*/g, ' ')
      .split('\n')
      .filter((command) => command !== '')
      .map((command) => ({ kind: 'run', command: command.trim() }));
  }
  if (language === 'ini') {
    return written.map((line) => {
      const at = line.indexOf('=');
      return { kind: 'env', name: line.slice(0, at).trim(), value: line.slice(at + 1).trim() };
    });
  }
  throw new Error(`the walkthrough can't follow a "${language}" block`);
}
