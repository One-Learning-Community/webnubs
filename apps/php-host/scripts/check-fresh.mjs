// Refuse a prebuilt dist that is older than its source.
//
// The runtime build ships @webnubs/markdown's own browser export, its gitignored dist/
// (scripts/resolve-browser.mjs), so a dist nobody rebuilt would ship last week's parser with no
// error anywhere. Compared by modification time: the newest file under dist must be no older than
// the newest file under src.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

function newest(directory) {
  let latest = 0;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    latest = Math.max(latest, entry.isDirectory() ? newest(path) : statSync(path).mtimeMs);
  }
  return latest;
}

/**
 * @param {{src: string, dist: string, command: string}} options
 * @returns {void} throws, naming the command that rebuilds dist, when dist is missing or stale
 */
export function assertFresh({ src, dist, command }) {
  if (!existsSync(dist) || newest(dist) === 0) {
    throw new Error(`${dist} is missing. Build it first: ${command}`);
  }
  if (newest(dist) < newest(src)) {
    throw new Error(`${dist} is older than its source in ${src}. Rebuild it first: ${command}`);
  }
}
