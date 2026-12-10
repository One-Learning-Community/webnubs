// The page's own modules import nothing that only runs in Node.
//
// `src/` is what a browser loads: `index.html` boots `src/main.js` and `host-conformance.html`
// boots `src/host-conformance.js`, and both import `src/config.js`. `@webnubs/demo-host` is the
// repository's install step and runs in Node (it imports `node:fs`, `node:crypto` and `vite`).
// When `src/config.js` re-exported two constants from it, Vite bundled that Node code into the
// page, and both pages threw before the viewer booted (`createRequire is not a function`). No
// gate caught it, because nothing here boots the pages in a browser. This test follows the
// static imports from each page entry through the app's own files and refuses the three
// specifiers that bring Node into the bundle.

import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const PAGE_ENTRIES = ['src/main.js', 'src/host-conformance.js'];

/** Every `import … from '…'`, `export … from '…'` and `import('…')` specifier in a source. */
function specifiersIn(source) {
  const found = [];
  const patterns = [
    /\bfrom\s+['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /^\s*import\s+['"]([^'"]+)['"]/gm,
  ];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) found.push(match[1]);
  }
  return found;
}

/** The bare specifiers reachable from one entry through the app's own relative imports. */
function bareSpecifiersFrom(entry) {
  const seen = new Set();
  const bare = new Map();
  const queue = [join(APP_ROOT, entry)];
  while (queue.length > 0) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    for (const specifier of specifiersIn(readFileSync(file, 'utf8'))) {
      if (specifier.startsWith('.')) {
        if (specifier.endsWith('.js')) queue.push(resolve(dirname(file), specifier));
      } else {
        bare.set(specifier, file.slice(APP_ROOT.length + 1));
      }
    }
  }
  return { files: seen.size, bare };
}

function isNodeOnly(specifier) {
  return (
    specifier.startsWith('node:') ||
    specifier === 'vite' ||
    specifier === '@webnubs/demo-host' ||
    specifier.startsWith('@webnubs/demo-host/')
  );
}

describe('the pages import nothing that only runs in Node', () => {
  for (const entry of PAGE_ENTRIES) {
    it(`${entry} reaches no Node-only module`, () => {
      const { files, bare } = bareSpecifiersFrom(entry);
      // Anti-vacuity: the walk reached config.js and found the viewer, so it read real imports.
      expect(files).toBeGreaterThan(1);
      expect([...bare.keys()]).toContain('@webnubs/viewer');

      const offending = [...bare].filter(([specifier]) => isNodeOnly(specifier));
      expect(
        offending.map(([specifier, file]) => `${file} imports ${specifier}`),
        'a page module imports a Node-only module, which Vite will bundle into the page',
      ).toEqual([]);
    });
  }
});
