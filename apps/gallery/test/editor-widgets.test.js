import { describe, expect, it } from 'vitest';

import { CATALOG } from '../src/catalog.js';
import {
  EDITABLE,
  findEditable,
  registerCustomFields,
  registerWidget,
} from '../src/editor/widgets.js';

describe('EDITABLE', () => {
  it('is the ten widgets in catalog order, without the two containers and the Solid build', () => {
    expect(EDITABLE.map((entry) => entry.name)).toEqual(
      CATALOG.map((entry) => entry.module).filter(
        (name) => name !== 'container' && name !== 'video' && name !== 'true-false-solid',
      ),
    );
    expect(EDITABLE).toHaveLength(10);
  });

  it('titles each with the catalog title', () => {
    expect(EDITABLE.map((entry) => entry.title)).toEqual(
      CATALOG.filter(
        (entry) =>
          entry.editable !== false && entry.module !== 'container' && entry.module !== 'video',
      ).map((entry) => entry.title),
    );
  });

  it('loads every form schema, each with a config revision', async () => {
    const schemas = await Promise.all(EDITABLE.map((entry) => entry.loadSchema()));
    for (const schema of schemas) expect(Number.isInteger(schema.configVersion)).toBe(true);
  });

  it('loads every field catalog', async () => {
    const catalogs = await Promise.all(EDITABLE.map((entry) => entry.loadCatalog()));
    for (const catalog of catalogs) expect(typeof catalog).toBe('object');
  });

  it('finds an entry by name, and nothing for the container', () => {
    expect(findEditable('rating')?.name).toBe('rating');
    expect(findEditable('container')).toBeUndefined();
  });
});

describe('registerWidget', () => {
  it('returns the suggested name, and defines nothing where there is no registry', () => {
    expect(registerWidget({ suggestedTagName: 'webnubs-x', WidgetClass: class {} })).toBe(
      'webnubs-x',
    );
  });
});

// The control is a custom element class; in this runner there is no DOM to extend.
globalThis.HTMLElement ??= class {};

describe('a widget with its own editor control', () => {
  it('is the image hotspots widget, and only it', () => {
    expect(
      EDITABLE.filter((entry) => entry.loadAuthoring !== null).map((entry) => entry.name),
    ).toEqual(['image-hotspots']);
  });

  it('loads an authoring module whose customFields holds the placement control', async () => {
    const authoring = await findEditable('image-hotspots').loadAuthoring();
    expect(Object.keys(authoring.customFields)).toEqual(['webnubs-image-hotspots-placement']);
  });

  it('names every element the form schema asks for', async () => {
    const editable = findEditable('image-hotspots');
    const schema = JSON.stringify(await editable.loadSchema());
    const named = [...schema.matchAll(/"element":"([^"]+)"/g)].map((match) => match[1]);
    const authoring = await editable.loadAuthoring();
    expect(named).toEqual(Object.keys(authoring.customFields));
  });

  it('registers each class once and hands the form the tags it was defined under', () => {
    const defined = new Map();
    const registry = {
      get: (tag) => defined.get(tag),
      define: (tag, type) => defined.set(tag, type),
    };
    class Placement {}
    const authoring = { customFields: { 'acme-placement': Placement } };
    const first = registerCustomFields(authoring, registry);
    const second = registerCustomFields(authoring, registry);
    expect(first).toEqual({
      customFieldTags: ['acme-placement'],
      customFieldElements: { 'acme-placement': 'acme-placement' },
    });
    expect(second).toEqual(first);
    expect([...defined.keys()]).toEqual(['acme-placement']);
  });

  it('gives a tag another class already holds a name of its own', () => {
    class Other {}
    class Placement {}
    const defined = new Map([['acme-placement', Other]]);
    const registry = {
      get: (tag) => defined.get(tag),
      define: (tag, type) => defined.set(tag, type),
    };
    const result = registerCustomFields(
      { customFields: { 'acme-placement': Placement } },
      registry,
    );
    const tag = result.customFieldElements['acme-placement'];
    expect(tag).not.toBe('acme-placement');
    expect(defined.get(tag)).toBe(Placement);
    expect(defined.get('acme-placement')).toBe(Other);
  });

  it('hands the form nothing for a widget with no authoring module', () => {
    expect(registerCustomFields(null)).toBeNull();
  });
});
