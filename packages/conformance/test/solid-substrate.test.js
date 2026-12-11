// The suite serves Solid beside Lit, so a Solid widget can be graded. It must serve the BROWSER
// builds: solid-js's `node` export condition resolves to a server renderer no browser loads.
import { describe, expect, it } from 'vitest';
import { resolveSubstrate } from '../src/server.js';

describe('the suite serves Solid', () => {
  const { imports, integrity } = resolveSubstrate();

  it('maps solid-js to its browser build', () => {
    expect(imports['solid-js']).toMatch(/\/dist\/solid\.js$/);
  });

  it('maps solid-js/web to its browser build', () => {
    expect(imports['solid-js/web']).toMatch(/\/web\/dist\/web\.js$/);
  });

  it('maps the store and the tagged-template entry', () => {
    expect(imports['solid-js/store']).toMatch(/\/store\/dist\/store\.js$/);
    expect(imports['solid-js/html']).toMatch(/\/html\/dist\/html\.js$/);
  });

  it('hashes every Solid file it maps', () => {
    for (const specifier of ['solid-js', 'solid-js/web', 'solid-js/store', 'solid-js/html']) {
      expect(integrity[imports[specifier]], specifier).toMatch(/^sha384-/);
    }
  });
});
