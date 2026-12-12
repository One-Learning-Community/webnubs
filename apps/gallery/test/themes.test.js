// The dark probe must reach every token the widgets declare and the gallery reads. A token added
// to a widget later fails this test by name, so the probe never quietly falls behind.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const read = (path) => readFileSync(path, 'utf8');

function sourcesUnder(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.js'))
    .map((entry) => join(entry.parentPath, entry.name));
}

const tokensIn = (text) => [...text.matchAll(/var\((--wn-[a-z0-9-]+)/g)].map((m) => m[1]);

// A widget's tokens are what its tokens.json declares (the kit's checks hold the file to its
// stylesheets), so the probe reads the declarations rather than scanning widget sources.
const declaredBy = (widget) => {
  const file = join(REPO, 'widgets', widget, 'tokens.json');
  return existsSync(file) ? Object.keys(JSON.parse(read(file))) : [];
};

const used = new Set([
  ...readdirSync(join(REPO, 'widgets'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => declaredBy(entry.name)),
  // The viewer's own chrome and the shared widget runtime render on the stage too.
  ...sourcesUnder(join(REPO, 'packages/viewer/src')).flatMap((file) => tokensIn(read(file))),
  ...sourcesUnder(join(REPO, 'packages/widget-base/src')).flatMap((file) => tokensIn(read(file))),
  ...tokensIn(read(join(REPO, 'apps/gallery/src/gallery.css'))),
]);

const themes = read(join(REPO, 'packages/demo-host/src/browser/themes.css'));

/** The declarations of the `[data-theme=…]` block for a theme, either quote style. */
function block(theme) {
  const match = new RegExp(`\\[data-theme=['"]${theme}['"]\\]\\s*\\{([^}]*)\\}`).exec(themes);
  return match === null ? '' : match[1];
}

describe('the dark probe theme', () => {
  it('reads a sensible number of tokens (the scan works)', () => {
    expect(used.size).toBeGreaterThan(30);
  });

  it('declares every token the widgets and the gallery read', () => {
    const dark = block('dark');
    const declared = new Set([...dark.matchAll(/(--wn-[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
    expect([...used].filter((token) => !declared.has(token)).sort()).toEqual([]);
  });

  it('leaves the default theme to the widgets’ own values', () => {
    expect(themes).not.toMatch(/data-theme=['"]default['"]/);
  });
});
