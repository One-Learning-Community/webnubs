import assert from 'node:assert/strict';
import { test } from 'vitest';
import { createPreview } from '../src/preview.js';

// The preview's viewer is read by an author, so it gets the author catalog: a mount failure
// names the file and its cause. A runtime too old to export that catalog leaves `strings`
// unset and the viewer falls back to its default.

const SCHEMA = { $schema: 'https://json-schema.org/draft/2020-12/schema', type: 'object', properties: {} };

function fakeViewer(extra) {
  const seen = [];
  return {
    seen,
    module: {
      createViewer(options) {
        seen.push(options);
        return { boot: async () => ({}), destroy() {} };
      },
      ...extra,
    },
  };
}

function preview(viewer) {
  return createPreview({
    viewer,
    root: { replaceChildren() {} },
    preview: { origins: {}, manifest: {}, tokens: {}, content: { widgets: [{ widgetId: 'w1', config: {} }] } },
    widgetId: 'w1',
    formSchema: SCHEMA,
  });
}

const VALID = {};

test("the preview's viewer gets the author catalog", async () => {
  const AUTHOR = Object.freeze({ 'viewer/mount/cause/other': 'x' });
  const { seen, module } = fakeViewer({ VIEWER_AUTHOR_EN: AUTHOR });
  await preview(module).show(VALID, 1);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].strings, AUTHOR);
});

test('an older runtime without the author catalog leaves strings unset', async () => {
  const { seen, module } = fakeViewer({});
  await preview(module).show(VALID, 1);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].strings, undefined);
});

// The whole-asset preview hands the viewer the document itself. Content carries a module's
// integrity in the SRI spelling INTEGRITY-014 requires (base64); the viewer verifies one spelling
// only, hex, and leaves the conversion to whoever emits it. The preview is that emitter.
test('the asset preview hands the viewer each integrity in hex, and leaves the document untouched', async () => {
  const { createAssetPreview } = await import('../src/preview.js');
  const viewer = fakeViewer();
  const hex = 'a'.repeat(64);
  const sri = `sha256-${Buffer.from(hex, 'hex').toString('base64')}`;
  const content = {
    widgets: [
      { widgetId: 'w', module: { url: 'https://cdn.test/w.js', integrity: sri }, configVersion: 1, config: {} },
      { widgetId: 'h', module: { url: 'https://cdn.test/h.js', integrity: `sha256-${hex}` }, configVersion: 1, config: {} },
      { widgetId: 'odd', module: { url: 'https://cdn.test/o.js', integrity: 'sha256-not-a-digest' }, configVersion: 1, config: {} },
    ],
  };
  const before = JSON.stringify(content);

  await createAssetPreview({ viewer: viewer.module, root: { replaceChildren() {} }, preview: { origins: {}, manifest: {} } }).show(content);

  const shown = viewer.seen[0].content.widgets.map((w) => w.module.integrity);
  assert.deepEqual(shown, [`sha256-${hex}`, `sha256-${hex}`, 'sha256-not-a-digest']);
  assert.equal(JSON.stringify(content), before);
});
