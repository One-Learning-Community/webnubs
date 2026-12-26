// The one rule for an address a widget loads a file from (an image, a recording).

import { describe, expect, it } from 'vitest';

import { assetAddress } from '../src/index.js';

describe('assetAddress', () => {
  it('answers the normalised address for https', () => {
    expect(assetAddress('HTTPS://Example.test/a b.png')).toBe('https://example.test/a%20b.png');
  });

  it.each([
    'http://localhost:5173/media/boat.svg',
    'http://127.0.0.1:8080/a.wav',
    'http://[::1]/a.wav',
    'http://gallery.localhost/a.wav',
  ])('allows plain http on this machine: %s', (url) => {
    expect(assetAddress(url)).toBe(new URL(url).href);
  });

  it.each([
    'http://example.test/a.png',
    'http://localhost.example.test/a.png',
    'http://127.0.0.1.example.test/a.png',
    'http://10.0.0.5/a.png',
    ['java', 'script:alert(1)'].join(''),
    'data:image/png;base64,AAAA',
    'blob:https://example.test/1',
    'file:///etc/hosts',
    'media/boat.svg',
    '//example.test/a.png',
    '',
  ])('refuses %s', (url) => {
    expect(assetAddress(url)).toBeNull();
  });

  it.each([undefined, null, 5, {}, ['https://example.test/']])(
    'refuses a non-string: %s',
    (value) => {
      expect(assetAddress(value)).toBeNull();
    },
  );
});
