import { describe, expect, it } from 'vitest';

import { MEDIA_CREDITS, assetRecords, imagesIn, resolveMedia } from '../src/media.js';

describe('resolveMedia', () => {
  it('resolves image paths against the page, at any depth, leaving the rest alone', () => {
    const config = {
      cards: [{ front: 'media/x', image: { src: 'media/a.svg', alt: 'media/a' } }, { front: 'b' }],
    };
    const resolved = resolveMedia(config, 'https://host.test/webnubs/?example=x');
    expect(resolved).toEqual({
      cards: [
        {
          front: 'media/x',
          image: { src: 'https://host.test/webnubs/media/a.svg', alt: 'media/a' },
        },
        { front: 'b' },
      ],
    });
    expect(config.cards[0].image.src).toBe('media/a.svg');
  });

  it("resolves a video's poster and caption files with it", () => {
    const config = {
      video: {
        src: 'media/a.mp4',
        poster: 'media/a.png',
        tracks: [{ src: 'media/a.en.vtt', lang: 'en' }],
      },
    };
    expect(resolveMedia(config, 'https://host.test/webnubs/')).toEqual({
      video: {
        src: 'https://host.test/webnubs/media/a.mp4',
        poster: 'https://host.test/webnubs/media/a.png',
        tracks: [{ src: 'https://host.test/webnubs/media/a.en.vtt', lang: 'en' }],
      },
    });
  });

  it('leaves a bare path alone: an asset is an object', () => {
    expect(resolveMedia({ image: 'media/a.svg' }, 'https://host.test/')).toEqual({
      image: 'media/a.svg',
    });
  });
});

describe('imagesIn', () => {
  it('lists every image address', () => {
    expect(
      imagesIn({
        cards: [{ image: { src: 'https://a/1' } }, {}, { image: { src: 'https://a/2' } }],
      }),
    ).toEqual(['https://a/1', 'https://a/2']);
  });
});

describe('assetRecords', () => {
  it('credits every image the config names, once', () => {
    const href = 'https://host.test/webnubs/';
    const resolved = resolveMedia(
      {
        cards: [
          { image: { src: 'media/request-journey.svg' } },
          { image: { src: 'media/request-journey.svg' } },
        ],
      },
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
    expect(() =>
      assetRecords(resolveMedia({ image: { src: 'media/unknown.png' } }, href), href),
    ).toThrow(/unknown\.png/);
  });
});
