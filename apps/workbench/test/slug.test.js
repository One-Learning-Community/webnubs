// A new variation's file name, from the name it is given.
import { describe, expect, it } from 'vitest';

import { exampleId } from '../src/variations/slug.js';

describe('exampleId', () => {
  it.each([
    ['Answered: right', 'answered-right'],
    ['  Long text — French ', 'long-text-french'],
    ['Élan', 'elan'],
    ['!!!', 'variation'],
  ])('%s becomes %s', (label, id) => {
    expect(exampleId(label, [])).toBe(id);
  });

  it('never takes an id that exists', () => {
    expect(exampleId('Fresh', ['fresh', 'fresh-2'])).toBe('fresh-3');
  });
});
