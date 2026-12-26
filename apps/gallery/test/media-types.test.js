// What the editor's picker offers for a field: only the bundled files the field accepts.
import { describe, expect, it } from 'vitest';
import { mediaTypeOf, offeredFor } from '../src/media.js';

describe('mediaTypeOf', () => {
  it('reads the kind of file from its name', () => {
    expect(mediaTypeOf('media/sailing-boat.svg')).toBe('image/svg+xml');
    expect(mediaTypeOf('media/three-notes.wav')).toBe('audio/wav');
    expect(mediaTypeOf('media/PHOTO.PNG')).toBe('image/png');
  });

  it('does not guess at a name it does not know', () => {
    expect(mediaTypeOf('media/notes.txt')).toBe('');
    expect(mediaTypeOf('media/no-extension')).toBe('');
  });
});

describe('offeredFor', () => {
  const files = [
    { path: 'media/boat.svg', type: 'image/svg+xml' },
    { path: 'media/notes.wav', type: 'audio/wav' },
  ];
  const paths = (accept) => offeredFor(files, accept).map((file) => file.path);

  it('offers images to an image field and recordings to an audio field', () => {
    expect(paths(['image/*'])).toEqual(['media/boat.svg']);
    expect(paths(['audio/*'])).toEqual(['media/notes.wav']);
  });

  it('matches an exact type, and any of several', () => {
    expect(paths(['audio/wav'])).toEqual(['media/notes.wav']);
    expect(paths(['audio/mpeg'])).toEqual([]);
    expect(paths(['image/*', 'audio/*'])).toEqual(['media/boat.svg', 'media/notes.wav']);
  });

  it('offers everything to a field that says nothing about what it accepts', () => {
    expect(paths([])).toHaveLength(2);
    expect(paths(undefined)).toHaveLength(2);
  });
});
