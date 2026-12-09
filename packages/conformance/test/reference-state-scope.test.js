// The reference widgets take their state key from the properties a host sets.
//
// The reference viewer sets `contentInstanceId` and `widgetId` as properties
// (packages/viewer/src/chrome/mount.js); spec §3.1 leaves the delivery unspecified. The Lit twin
// declares both as reactive properties, so it accepts either a property or an attribute. The
// vanilla twin read only the two attributes, so under the viewer it keyed every learner's
// state by an empty scope. A cold implementer copying it would have done the same.
//
// The getter is called on a stand-in `this`, because Node has no custom elements: what is
// checked is what the getter reads, which is the whole question.

import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';

const VANILLA = join(import.meta.dirname, '..', 'fixtures/reference-vanilla-widget/1.0.0/index.js');

let stateScope;

beforeAll(async () => {
  globalThis.HTMLElement ??= class {};
  const { WidgetClass } = await import(pathToFileURL(VANILLA).href);
  stateScope = Object.getOwnPropertyDescriptor(WidgetClass.prototype, 'stateScope').get;
});

function element({ properties = {}, attributes = {} }) {
  return { ...properties, getAttribute: (name) => attributes[name] ?? null };
}

describe('the vanilla reference widget keys state by the scope a host sets', () => {
  it('reads the properties the viewer sets', () => {
    const scope = stateScope.call(
      element({ properties: { contentInstanceId: 'page-7', widgetId: 'sort-1' } }),
    );
    expect(scope).toEqual({ contentInstanceId: 'page-7', widgetId: 'sort-1' });
  });

  it('still reads the attributes when no property is set', () => {
    const scope = stateScope.call(
      element({ attributes: { 'content-instance-id': 'page-7', 'widget-id': 'sort-1' } }),
    );
    expect(scope).toEqual({ contentInstanceId: 'page-7', widgetId: 'sort-1' });
  });

  it('prefers the property when both are set', () => {
    const scope = stateScope.call(
      element({
        properties: { contentInstanceId: 'from-property', widgetId: 'from-property' },
        attributes: { 'content-instance-id': 'from-attribute', 'widget-id': 'from-attribute' },
      }),
    );
    expect(scope).toEqual({ contentInstanceId: 'from-property', widgetId: 'from-property' });
  });
});
