// A nub built on Solid imports Solid by the specifiers a host maps, and the kit's import check
// must accept them as host-provided, as it accepts `lit`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOST_PROVIDED, checkBuiltModule } from '../src/checks.mjs';

test('the kit treats Solid as host-provided', () => {
  for (const specifier of ['solid-js', 'solid-js/web', 'solid-js/store', 'solid-js/html']) {
    assert.ok(HOST_PROVIDED.includes(specifier), specifier);
  }
});

test('a built module importing solid-js/web passes the import check', () => {
  const problems = checkBuiltModule(
    'import{render as a}from"solid-js/web";export const suggestedTagName="acme-x";export const capabilities=[];export class WidgetClass extends HTMLElement{}',
  );
  assert.deepEqual(
    problems.filter((problem) => problem.includes('solid-js')),
    [],
  );
});
