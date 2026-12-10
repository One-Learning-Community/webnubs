import { describe, expect, it } from 'vitest';

import { labelKeyAt } from '../src/editor/schema-walk.js';
import flashcardSchema from '../../../widgets/flashcard/form-schema.json';
import mcqSchema from '../../../widgets/mcq/form-schema.json';

describe('labelKeyAt', () => {
  it('reads a top-level field label', () => {
    expect(labelKeyAt(mcqSchema, '/stem')).toBe('mcq.stem.label');
  });

  it('reads a label inside a repeated item, through a reference', () => {
    expect(labelKeyAt(flashcardSchema, '/cards/1/alt')).toMatch(/alt/i);
  });

  it('is null for a pointer the schema has no field at', () => {
    expect(labelKeyAt(mcqSchema, '/nope')).toBeNull();
    expect(labelKeyAt(mcqSchema, '/constructor')).toBeNull();
  });
});
