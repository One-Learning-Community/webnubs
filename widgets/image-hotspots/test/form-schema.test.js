// The form schema: it passes the install check, it accepts a plain image with regions, and it
// refuses each shape the widget could not draw.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from '@webnubs/content-validate';
import { verifyFormSchema } from '@webnubs/form-schema';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (path) => JSON.parse(readFileSync(resolve(HERE, path), 'utf8'));
const schema = read('../form-schema.json');
const authorCatalog = read('../authoring/en.json');

const IMAGE = 'https://assets.example/heart.png';
const ENVELOPE = Object.freeze({
  metadata: { title: 'A diagram', assets: [{ source: IMAGE, attribution: 'Drawn for the test' }] },
});

const placement = (overrides = {}) => ({
  x: 10,
  y: 20,
  width: 30,
  height: 15,
  rounding: 0,
  ...overrides,
});
const region = (overrides = {}) => ({ title: 'Left atrium', placement: placement(), ...overrides });
const config = (overrides = {}) => ({
  image: { src: IMAGE, alt: 'A heart in cross-section' },
  look: 'targets',
  regions: [region(), region({ title: 'Aorta', text: 'The **largest** artery.' })],
  ...overrides,
});

const verdict = (value) => validate(value, schema, ENVELOPE);
const without = (object, key) => {
  const copy = { ...object };
  delete copy[key];
  return copy;
};

/** Every `x-grout` annotation below the root, with the pointer it sits at. */
function annotations(node, pointer = '', found = []) {
  if (node === null || typeof node !== 'object') return found;
  for (const [key, child] of Object.entries(node)) {
    if (key === 'x-grout') {
      if (pointer !== '') found.push({ pointer, annotation: child });
    } else annotations(child, `${pointer}/${key}`, found);
  }
  return found;
}

describe('the image hotspots form schema', () => {
  it('passes the install check', () => {
    expect(verifyFormSchema(schema)).toMatchObject({ ok: true });
  });

  it('is at config version 1', () => {
    expect(schema.configVersion).toBe(1);
  });

  it('accepts an image with regions', () => {
    expect(verdict(config()).valid).toBe(true);
  });

  it('accepts content with no look, which is drawn as targets', () => {
    expect(verdict(without(config(), 'look')).valid).toBe(true);
    expect(schema.properties.look.default).toBe('targets');
    expect(schema.required).not.toContain('look');
  });

  it('accepts each look', () => {
    for (const look of ['targets', 'boxes', 'spotlight']) {
      expect(verdict(config({ look })).valid, look).toBe(true);
    }
  });

  it('names the placement control on the one custom field', () => {
    const custom = annotations(schema).filter(({ annotation }) => annotation.field === 'custom');
    expect(custom).toHaveLength(1);
    expect(custom[0].annotation.element).toBe('webnubs-image-hotspots-placement');
    expect(custom[0].pointer).toBe('/properties/regions/items/properties/placement');
  });

  it('offers images only for the image field', () => {
    expect(schema.properties.image['x-grout']).toMatchObject({
      field: 'asset-ref',
      accept: ['image/*'],
    });
  });

  it('has catalog text for every label and description it names', () => {
    const keys = [schema['x-grout'].name];
    for (const { annotation } of annotations(schema)) {
      keys.push(annotation.label);
      if (annotation.description) keys.push(annotation.description);
    }
    for (const key of keys) expect(authorCatalog[key], key).toEqual(expect.any(String));
  });

  it('asks the author for no identifier', () => {
    const names = annotations(schema).map(({ pointer }) => pointer.split('/').pop());
    expect(names.filter((name) => /id$/i.test(name))).toEqual([]);
  });

  describe('refuses', () => {
    const refused = {
      'no image': without(config(), 'image'),
      'no description of the image': config({ image: { src: IMAGE } }),
      'an empty description of the image': config({ image: { src: IMAGE, alt: '' } }),
      'an image that is a bare address': config({ image: IMAGE }),
      'a description beside the image, where it used to be': config({ alt: 'A heart' }),
      'an unknown look': config({ look: 'glow' }),
      'no regions': config({ regions: [] }),
      'a region without a title': config({ regions: [without(region(), 'title')] }),
      'a region with an empty title': config({ regions: [region({ title: '' })] }),
      'a region without a placement': config({ regions: [without(region(), 'placement')] }),
      'a placement missing a number': config({
        regions: [region({ placement: without(placement(), 'rounding') })],
      }),
      'a box with no width': config({ regions: [region({ placement: placement({ width: 0 }) })] }),
      'a box with no height': config({
        regions: [region({ placement: placement({ height: 0 }) })],
      }),
      'a box wider than the image': config({
        regions: [region({ placement: placement({ width: 101 }) })],
      }),
      'a corner left of the image': config({
        regions: [region({ placement: placement({ x: -1 }) })],
      }),
      'a corner below the image': config({
        regions: [region({ placement: placement({ y: 101 }) })],
      }),
      'rounding past a circle': config({
        regions: [region({ placement: placement({ rounding: 51 }) })],
      }),
      'a number written as text': config({
        regions: [region({ placement: placement({ x: '10' }) })],
      }),
      'an extra property on a placement': config({
        regions: [region({ placement: { ...placement(), id: 'a' } })],
      }),
      'an extra property on a region': config({ regions: [region({ id: 'a' })] }),
      'an extra property on the image': config({ caption: 'x' }),
    };
    for (const [name, value] of Object.entries(refused)) {
      it(name, () => {
        expect(verdict(value).valid).toBe(false);
      });
    }
  });
});
