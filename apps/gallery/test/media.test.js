import { describe, expect, it } from 'vitest';

import { MEDIA_CREDITS, assetRecords, imagesIn, resolveMedia } from '../src/media.js';

describe('resolveMedia', () => {
  it('resolves image paths against the page, at any depth, leaving the rest alone', () => {
    const config = { cards: [{ front: 'media/x', image: 'media/a.svg' }, { front: 'b' }] };
    const resolved = resolveMedia(config, 'https://host.test/webnubs/?example=x');
    expect(resolved).toEqual({
      cards: [{ front: 'media/x', image: 'https://host.test/webnubs/media/a.svg' }, { front: 'b' }],
    });
    expect(config.cards[0].image).toBe('media/a.svg');
  });
});

describe('imagesIn', () => {
  it('lists every image address', () => {
    expect(imagesIn({ cards: [{ image: 'https://a/1' }, {}, { image: 'https://a/2' }] })).toEqual([
      'https://a/1',
      'https://a/2',
    ]);
  });
});

describe('assetRecords', () => {
  it('credits every image the config names, once', () => {
    const href = 'https://host.test/webnubs/';
    const resolved = resolveMedia(
      { cards: [{ image: 'media/request-journey.svg' }, { image: 'media/request-journey.svg' }] },
      href,
    );
    expect(assetRecords(resolved, href)).toEqual([
      {
        source: 'https://host.test/webnubs/media/request-journey.svg',
        ...MEDIA_CREDITS['media/request-journey.svg'],
      },
    ]);
  });

  it('refuses an image nobody credited, naming it', () => {
    const href = 'https://host.test/';
    expect(() => assetRecords(resolveMedia({ image: 'media/unknown.png' }, href), href)).toThrow(
      /unknown\.png/,
    );
  });
});
