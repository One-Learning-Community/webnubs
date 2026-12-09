// The claim three artifacts already make, finally asserted.
//
// `src/server.js` says above `renderGeneratedPage`: "A test asserts the two documents'
// maps are byte-identical for one `resolveSubstrate()` result." `tests/protocol.spec.js`
// defers to that claim in the same words ("asserted from source elsewhere"). The phase's
// own summary repeats it. Until this file existed, no test imported
// `renderFramePage` at all — so all three sentences described a check nobody had written,
// which is the most expensive kind of documentation: a reader stops looking for the gap
// because the prose says it is covered.
//
// WHY THE PROPERTY MATTERS. An import map applies only to the document that declared it,
// and a frame inherits nothing from its parent. So the frame needs its own map, and it
// must be the SAME map. If the two ever diverge, the symptom is a bare specifier that
// resolves in the outer page and fails inside the frame — the hardest place in this
// system to see a failure, because the frame is where the observation apparatus is
// thinnest.
//
// WHY IT IS NOT VACUOUS TODAY. Both documents are rendered through one
// `renderGeneratedPage`, so the maps agree structurally rather than by coincidence. That
// is exactly the condition under which a test looks redundant and gets skipped — and it
// is also the condition that makes the test cheap insurance, because the refactor that
// splits the renderer in two will not feel like it is touching the frame at all. The
// anti-vacuity assertions below exist so this file cannot quietly become a comparison of
// two empty strings after such a refactor.

import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { renderFramePage, renderHarnessPage, resolveSubstrate } from '../src/server.js';

/** The generated block, matched as text: this is a byte comparison, not a parse. */
const IMPORT_MAP_BLOCK = /<script type="importmap">\n([\s\S]*?)\n<\/script>/;

/**
 * Pull the import-map block out of a rendered document.
 *
 * Returns the raw inner text rather than a parsed object, deliberately. `JSON.parse`
 * would normalise key order and whitespace, so two documents whose maps differed in
 * exactly the way a second renderer would introduce would compare equal — which would
 * make this file assert something weaker than the sentence it exists to back.
 *
 * @param {string} document
 * @returns {string}
 */
function importMapOf(document) {
  const match = IMPORT_MAP_BLOCK.exec(document);
  if (match === null) throw new Error('rendered document declared no import map');
  return match[1];
}

describe('the frame document and the harness document declare the same import map', () => {
  // One resolution, both documents. Resolving twice would compare two independent
  // results and could pass while the renderers disagreed about a single result, which
  // is the failure this is written against.
  const substrate = resolveSubstrate();
  const { imports, integrity } = substrate;

  const harness = renderHarnessPage({ imports, integrity, widgetUrl: null });
  const frame = renderFramePage({
    imports,
    integrity,
    widgetUrl: null,
    hostOrigin: 'http://localhost:0',
  });

  const harnessMap = importMapOf(harness);
  const frameMap = importMapOf(frame);

  it('resolved a substrate with something in it', () => {
    // Anti-vacuity, before anything is concluded from an equality. Two maps that are
    // both `{}` are byte-identical and prove nothing at all.
    expect(Object.keys(imports).length).toBeGreaterThan(0);
  });

  it('names the widget substrate in the map it resolved', () => {
    // The specific specifier the frame exists to make resolvable. A map that had lost
    // it would still satisfy the equality below.
    expect(Object.keys(imports)).toContain('@webnubs/widget-base');
  });

  it('rendered two documents that are not each other', () => {
    // The two differ in exactly one way by design — the harness carries a blocking
    // classic script, the frame a module script. If these ever compare equal, the test
    // is rendering one document twice and the comparison below is worthless.
    expect(frame).not.toEqual(harness);
  });

  it('declares a byte-identical map in both documents', () => {
    expect(frameMap).toEqual(harnessMap);
  });

  it('carries the integrity block into both documents unchanged', () => {
    // Stated separately from the equality above because it is the half that decays
    // quietly: a frame that kept the imports and dropped the integrity keys would still
    // load every module, and the loss would surface as nothing at all.
    for (const specifier of Object.keys(integrity)) {
      expect(frameMap).toContain(specifier);
      expect(harnessMap).toContain(specifier);
    }
  });
});

describe('every subpath @webnubs/widget-base exports is an exact key in both documents', () => {
  // Read by relative path, the way an independent third party would read it, and not
  // through the harness's own resolution: a test that asked `resolveSubstrate` which
  // subpaths to expect would agree with any mistake `resolveSubstrate` made. The harness
  // derives its list from this same file, so the claim under test is that it derives it
  // completely — and that each exact key survives into both documents, because the
  // trailing-slash key cannot stand in for a missing one (`@webnubs/widget-base/state`
  // through `@webnubs/widget-base/` resolves to a file named `state` at the package root).
  const manifest = JSON.parse(
    readFileSync(new URL('../../widget-base/package.json', import.meta.url), 'utf8'),
  );
  const exported = Object.entries(manifest.exports)
    .filter(([key]) => key.startsWith('./') && key !== './package.json')
    .map(([key, target]) => [key.slice(2), target]);
  const names = exported.map(([name]) => name);

  const { imports, integrity } = resolveSubstrate();
  const harnessMap = importMapOf(renderHarnessPage({ imports, integrity, widgetUrl: null }));
  const frameMap = importMapOf(
    renderFramePage({ imports, integrity, widgetUrl: null, hostOrigin: 'http://localhost:0' }),
  );

  it('read an exports map that carries the subpaths built so far', () => {
    // Anti-vacuity: an empty or unparsed exports map would make every loop below pass.
    expect(names).toEqual(expect.arrayContaining(['lit', 'state']));
  });

  it('maps each one to its own export target', () => {
    for (const [name, target] of exported) {
      const key = `@webnubs/widget-base/${name}`;
      expect(Object.hasOwn(imports, key), key).toBe(true);
      expect(imports[key].endsWith(target.replace(/^\.\//, '/')), `${key} -> ${imports[key]}`).toBe(
        true,
      );
      expect(harnessMap).toContain(JSON.stringify(key));
      expect(frameMap).toContain(JSON.stringify(key));
    }
  });

  it('still declares byte-identical maps in the two documents', () => {
    expect(frameMap).toEqual(harnessMap);
  });

  it('still maps only ./tiers of @webnubs/markdown, never ./math', () => {
    expect(Object.keys(imports).filter((key) => key.startsWith('@webnubs/markdown/'))).toEqual([
      '@webnubs/markdown/',
      '@webnubs/markdown/tiers',
    ]);
  });
});
