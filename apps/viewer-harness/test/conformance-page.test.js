// The two published pages share one head, and this is what says so.
//
// `index.html` renders the demonstration deck; `host-conformance.html` mounts the Grout host
// conformance probe. They are different documents with different bodies, and they MUST carry
// the same head — because the head holds the import map, which is this application's
// host-provided runtime contract (MODULE-022, MODULE-023).
//
// THE FAILURE THIS PREVENTS IS ATTRIBUTED TO THE WRONG PARTY. `packages/conformance`'s host
// tier grades this application through `host-conformance.html`. If that page's import map
// drifted from the real one — a specifier added to index.html and not here, a pinned path
// updated on one side — the probe would fail to mount or would mount against a different
// substrate, and the tier would report it as a conformance failure of the VIEWER. The cause
// would be an un-copied edit in a file nobody was looking at.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const headOf = (file) => {
  const source = readFileSync(fileURLToPath(new URL(`../${file}`, import.meta.url)), 'utf8');
  const end = source.indexOf('</head>');
  expect(end, `${file} has no </head>`).toBeGreaterThan(0);
  return source.slice(0, end);
};

describe('host-conformance.html', () => {
  it('carries index.html’s head character for character, apart from the title', () => {
    const index = headOf('index.html');
    const conformance = headOf('host-conformance.html');
    const titled = index.replace(
      '<title>WebNubs viewer harness</title>',
      '<title>Grout host conformance — viewer harness</title>',
    );
    expect(conformance).toBe(titled);
  });

  it('mounts the probe through the application’s own entry point, not a script of its own', () => {
    const source = readFileSync(
      fileURLToPath(new URL('../host-conformance.html', import.meta.url)),
      'utf8',
    );
    expect(source).toContain('src/host-conformance.js');
    // A root for the viewer to mount into, and a status line for a person who opens it.
    expect(source).toContain('id="root"');
    expect(source).toContain('id="state"');
  });
});
