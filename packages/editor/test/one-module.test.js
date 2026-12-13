// One module names the viewer and one names the migration runner. A walk over the package's
// source, comments included, because a second mention is where a second path starts.
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)],
  );
}

const files = walk(SRC).filter((file) => /\.(js|vue)$/.test(file));
const naming = (pattern) => files.filter((file) => pattern.test(readFileSync(file, 'utf8'))).map((f) => relative(SRC, f));

describe('one module each', () => {
  it('walked the source', () => {
    expect(files.length).toBeGreaterThan(8);
    expect(files.some((f) => f.endsWith('WebNubsEditor.vue'))).toBe(true);
  });

  it('only src/viewer.js names @webnubs/viewer', () => {
    // The specifier is assembled from its parts there, so the parts are what is searched for.
    expect(naming(/@webnubs\/viewer|'@webnubs',\s*'viewer'/)).toEqual(['viewer.js']);
  });

  it('only src/open/open.js names @webnubs/migrate', () => {
    expect(naming(/@webnubs\/migrate/)).toEqual(['open/open.js']);
  });
});
