// What the two deployment stories of D-13 look like as configuration.
//
// The factory has one caller-visible switch that changes what ships: the main
// module externalises the substrate so a page carries one copy of it, and the
// registration sidecar of STANDALONE-008 bundles everything so dropping it on a
// bare page works with no import map. Both are correct; each is wrong in the
// other's position, and nothing in a returned object says which one you asked
// for. These assertions are what say it.
//
// The default half of the table is asserted as carefully as the opt-in half.
// `selfContained` is a new argument, and the failure worth catching is not that
// it does nothing — that fails loudly — but that it leaked, and every widget
// built after this change quietly bundles its own copy of Lit.

import { describe, expect, it } from 'vitest';
import {
  createWidgetBuildConfig,
  DEFAULT_EXTERNAL,
  OUTPUT_FORMATS,
  RUNTIME_EXTERNAL,
  SUBSTRATE_EXTERNAL,
  WIDGET_BASE_EXTERNAL,
} from '../index.js';

/** The minimum a caller must supply; nothing here is under test. */
const BASE = { entry: 'index.js', name: 'probe', root: '/tmp/webnubs-probe' };

/**
 * `external` holds strings and regular expressions, and two regular expressions
 * with the same source are not `===`. Comparing by source is what lets a test
 * assert membership without asserting object identity.
 *
 * @param {Array<string | RegExp>} list
 * @returns {string[]}
 */
function sources(list) {
  return list.map((entry) => (typeof entry === 'string' ? entry : entry.source));
}

describe('the default build: one copy of the substrate per page', () => {
  it('externalises every member of DEFAULT_EXTERNAL', () => {
    const config = createWidgetBuildConfig(BASE);
    const external = sources(config.build.rollupOptions.external);

    for (const entry of sources([...DEFAULT_EXTERNAL])) {
      expect(external, `DEFAULT_EXTERNAL member ${entry} is not externalised`).toContain(entry);
    }
  });

  it('externalises the widget base by name and by sub-path', () => {
    const external = sources(createWidgetBuildConfig(BASE).build.rollupOptions.external);

    // The bare specifier and the sub-path pattern are separate assertions
    // because they fail separately: a bare-only rule bundles
    // `@webnubs/widget-base/lit`, which is a second module identity on a page
    // that looks like it is working.
    expect(external).toContain('@webnubs/widget-base');
    expect(external).toContain(sources([...WIDGET_BASE_EXTERNAL])[1]);
  });

  it('still externalises the substrate and the protocol runtime', () => {
    const external = sources(createWidgetBuildConfig(BASE).build.rollupOptions.external);

    expect(external).toContain('lit');
    expect(external).toContain('@webnubs/runtime');
    expect(external).toContain(sources([...SUBSTRATE_EXTERNAL])[4]);
    expect(external).toContain(sources([...RUNTIME_EXTERNAL])[1]);
  });

  it('appends the caller’s own external entries rather than replacing the defaults', () => {
    const external = sources(
      createWidgetBuildConfig({ ...BASE, external: ['x'] }).build.rollupOptions.external,
    );

    expect(external).toContain('x');
    expect(external).toContain('lit');
  });
});

describe('the self-contained build: the registration sidecar of STANDALONE-008', () => {
  it('externalises nothing at all', () => {
    const config = createWidgetBuildConfig({ ...BASE, selfContained: true });

    // Length rather than membership. "Does not contain lit" would pass over a
    // list that still carried the runtime, and the whole claim of a sidecar is
    // that it needs no import map — which is a claim about the empty list, not
    // about any one absent entry.
    expect(config.build.rollupOptions.external).toHaveLength(0);
  });

  it('honours an explicit external list and adds nothing to it', () => {
    const config = createWidgetBuildConfig({
      ...BASE,
      selfContained: true,
      external: ['x'],
    });

    expect(sources(config.build.rollupOptions.external)).toEqual(['x']);
  });

  it('is opt-in: the flag absent is the default build', () => {
    const implicit = createWidgetBuildConfig(BASE);
    const explicit = createWidgetBuildConfig({ ...BASE, selfContained: false });

    expect(sources(explicit.build.rollupOptions.external)).toEqual(
      sources(implicit.build.rollupOptions.external),
    );
    expect(explicit.build.rollupOptions.external.length).toBeGreaterThan(0);
  });
});

describe('what neither variant may change', () => {
  for (const [label, selfContained] of [
    ['the default build', false],
    ['the self-contained build', true],
  ]) {
    it(`${label} emits ES modules and nothing else`, () => {
      const config = createWidgetBuildConfig({ ...BASE, selfContained });

      expect(config.build.lib.formats).toEqual([...OUTPUT_FORMATS]);
      expect(config.build.lib.formats).toEqual(['es']);
    });

    it(`${label} still refuses a banner`, () => {
      expect(() =>
        createWidgetBuildConfig({ ...BASE, selfContained, overrides: { banner: '/* v1 */' } }),
      ).toThrow(/banner/);
    });

    it(`${label} still refuses a footer`, () => {
      expect(() =>
        createWidgetBuildConfig({ ...BASE, selfContained, overrides: { footer: '/* v1 */' } }),
      ).toThrow(/footer/);
    });

    it(`${label} still refuses a banner hidden in the output options`, () => {
      expect(() =>
        createWidgetBuildConfig({
          ...BASE,
          selfContained,
          overrides: { rollupOptions: { output: { banner: '/* v1 */' } } },
        }),
      ).toThrow(/banner/);
    });
  }
});
