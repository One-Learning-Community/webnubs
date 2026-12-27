// A card's image: an asset, `{src, alt}`, drawn on the front above the words.

import { describe, expect, it } from 'vitest';

import {
  PERMITTED_IMAGE,
  imageDeck,
  mount,
  one,
  oneCardDeck,
  refusedImageDeck,
} from './fixture.js';

const card = (image) => ({ cards: [{ front: 'What is shown here?', back: 'A picture.', image }] });

describe("a card's image", () => {
  it('is drawn from the asset, with its description', async () => {
    const element = await mount(imageDeck());
    const image = one(element, 'img.card-image');
    expect(image.getAttribute('src')).toBe(PERMITTED_IMAGE);
    expect(image.alt).toBe(imageDeck().cards[0].image.alt);
  });

  it('is nothing at all on a card without one', async () => {
    const element = await mount(oneCardDeck());
    expect(one(element, 'img')).toBeNull();
    expect(one(element, '.image-unavailable')).toBeNull();
  });

  it('gives way to its description when its address is one the widget will not load', async () => {
    const element = await mount(refusedImageDeck());
    expect(one(element, 'img')).toBeNull();
    expect(one(element, '.image-unavailable').textContent.trim()).toBe(
      refusedImageDeck().cards[0].image.alt,
    );
  });

  it.each([
    ['a bare address, as content held before an image was an asset', PERMITTED_IMAGE],
    ['an asset with nothing in it', {}],
    ['an asset with no description and a refused address', { src: 'ftp://example.org/a.png' }],
  ])('says the image could not be loaded for %s', async (_name, image) => {
    const element = await mount(card(image));
    expect(one(element, 'img')).toBeNull();
    expect(one(element, '.image-unavailable').textContent.trim()).toBe(
      "This card's image could not be loaded.",
    );
  });
});
