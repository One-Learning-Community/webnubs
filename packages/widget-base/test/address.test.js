// The one rule for an address a widget loads a file from (an image, a recording).

import { describe, expect, it } from 'vitest';

import { assetAddress, assetOf } from '../src/index.js';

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

describe('assetOf', () => {
  const SRC = 'https://example.test/a.mp4';

  it('answers null for anything without a loadable address', () => {
    expect(assetOf(undefined)).toBeNull();
    expect(assetOf(null)).toBeNull();
    // A bare address is what content held before an asset became an object.
    expect(assetOf(SRC)).toBeNull();
    expect(assetOf({})).toBeNull();
    expect(assetOf({ src: 'http://example.test/a.mp4' })).toBeNull();
    expect(assetOf([{ src: SRC }])).toBeNull();
    expect(assetOf(Object.create({ src: SRC }))).toBeNull();
  });

  it('answers every member, empty when the content has none', () => {
    expect(assetOf({ src: SRC })).toEqual({
      src: SRC,
      alt: '',
      transcript: '',
      poster: '',
      tracks: [],
    });
  });

  it('keeps the text members as written and normalises the addresses', () => {
    expect(
      assetOf({
        src: 'HTTPS://Example.test/a b.mp4',
        alt: 'A heron',
        transcript: '**Narrator:** a heron.',
        poster: 'HTTPS://Example.test/still.png',
      }),
    ).toEqual({
      src: 'https://example.test/a%20b.mp4',
      alt: 'A heron',
      transcript: '**Narrator:** a heron.',
      poster: 'https://example.test/still.png',
      tracks: [],
    });
  });

  it('drops a poster it must not load and members of the wrong type', () => {
    const asset = assetOf({
      src: SRC,
      alt: 7,
      transcript: null,
      poster: 'data:image/png;base64,AA',
    });
    expect(asset).toMatchObject({ alt: '', transcript: '', poster: '' });
  });

  it('keeps a track with a loadable address and a language, captions unless it says subtitles', () => {
    const asset = assetOf({
      src: SRC,
      tracks: [
        { src: 'https://example.test/en.vtt', lang: 'en' },
        { src: 'https://example.test/fr.vtt', lang: 'fr', label: 'Français', kind: 'subtitles' },
        { src: 'https://example.test/es.vtt', lang: 'es', kind: 'chapters', label: 9 },
        { src: 'http://example.test/de.vtt', lang: 'de' },
        { src: 'https://example.test/pt.vtt', lang: '' },
        { src: 'https://example.test/it.vtt' },
        'https://example.test/nl.vtt',
        null,
      ],
    });
    expect(asset.tracks).toEqual([
      { src: 'https://example.test/en.vtt', lang: 'en', label: '', kind: 'captions' },
      { src: 'https://example.test/fr.vtt', lang: 'fr', label: 'Français', kind: 'subtitles' },
      { src: 'https://example.test/es.vtt', lang: 'es', label: '', kind: 'captions' },
    ]);
  });

  it('answers no tracks for a tracks member that is not a list', () => {
    expect(assetOf({ src: SRC, tracks: { 0: { src: SRC, lang: 'en' } } }).tracks).toEqual([]);
  });
});
