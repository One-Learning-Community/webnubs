// The per-field verdict the editor hands the form, at an asset's address.
//
// An asset's `src` is a `url` field (FORM-064). The join against `metadata.assets` (FORM-025)
// belongs to the asset around it, and the author is looking at the address box, so a file
// nobody attributed has to be said there.

import { describe, expect, it } from 'vitest';
import { createSeam } from '../src/seam.js';

const ATTRIBUTED = 'https://cdn.example.org/img/a.png';

const SCHEMA = {
  configVersion: 1,
  type: 'object',
  properties: {
    link: { type: 'string', 'x-grout': { field: 'url', label: 'w.link' } },
    cards: {
      type: 'array',
      'x-grout': { field: 'repeat', label: 'w.cards' },
      items: {
        type: 'object',
        properties: {
          image: {
            type: 'object',
            required: ['src', 'alt'],
            'x-grout': { field: 'asset-ref', label: 'w.image' },
            properties: {
              src: { type: 'string', 'x-grout': { field: 'url', label: 'w.image.src' } },
              alt: { type: 'string', 'x-grout': { field: 'string', label: 'w.image.alt' } },
            },
          },
        },
      },
    },
  },
};

const seam = createSeam(SCHEMA, (key) => key, { assets: [{ source: ATTRIBUTED }] });

describe("the verdict at an asset's address", () => {
  it('accepts an attributed address', () => {
    expect(seam('/cards/0/image/src', ATTRIBUTED)).toBeNull();
  });

  it('says an https address nobody attributed has no attribution', () => {
    expect(seam('/cards/0/image/src', 'https://cdn.example.org/img/other.png')).toContain(
      'attribution',
    );
  });

  it('reports a bad address as a bad address, not as a missing attribution', () => {
    const message = seam('/cards/0/image/src', 'http://cdn.example.org/img/a.png');
    expect(message).not.toBeNull();
    expect(message).not.toContain('attribution');
  });

  it('asks no attribution of a url field that is not an asset address', () => {
    expect(seam('/link', 'https://cdn.example.org/elsewhere')).toBeNull();
  });

  it('still requires the address inside its asset', () => {
    expect(seam('/cards/0/image/src', undefined)).not.toBeNull();
  });
});
