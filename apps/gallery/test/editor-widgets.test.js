import { describe, expect, it } from 'vitest';

import { CATALOG } from '../src/catalog.js';
import { EDITABLE, findEditable, registerWidget } from '../src/editor/widgets.js';

describe('EDITABLE', () => {
  it('is the eight widgets in catalog order, without the two containers and the Solid build', () => {
    expect(EDITABLE.map((entry) => entry.name)).toEqual(
      CATALOG.map((entry) => entry.module).filter(
        (name) => name !== 'container' && name !== 'video' && name !== 'true-false-solid',
      ),
    );
    expect(EDITABLE).toHaveLength(8);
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
