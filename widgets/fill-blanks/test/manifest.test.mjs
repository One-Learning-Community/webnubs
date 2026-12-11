// The element manifest is the published styling API (`::part()`): it must name exactly the parts
// the element renders, and nothing the kit's skeleton used to render.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
const manifest = JSON.parse(
  readFileSync(new URL('../custom-elements.json', import.meta.url), 'utf8'),
);

// The empty and error notices are drawn by the base class (`@webnubs/widget-base/lit`), so their
// three parts are not in this source; they are published all the same.
const BASE_NOTICE_PARTS = ['notice', 'notice-heading', 'notice-body'];

test('custom-elements.json lists exactly the parts src/index.js renders, and the base notice', () => {
  const rendered = [
    ...new Set(
      [...source.matchAll(/part="([a-z-]+)"/g)].map((m) => m[1]).concat(BASE_NOTICE_PARTS),
    ),
  ].sort();
  const declaration = manifest.modules.flatMap((m) => m.declarations ?? []).find((d) => d.cssParts);
  const listed = declaration.cssParts.map((part) => part.name).sort();
  assert.ok(rendered.length > 0);
  assert.deepEqual(listed, rendered);
});
