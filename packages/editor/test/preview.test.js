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
