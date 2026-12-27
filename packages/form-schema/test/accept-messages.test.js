// What a refused `x-grout.accept` says (FORM-053): it names the member and what it wants, rather than
// a bare "must NOT be valid".
import { describe, expect, it } from 'vitest';
import { verifyFormSchema } from '../src/verify.js';

const schemaWith = (field, accept) => ({
  configVersion: 1,
  type: 'object',
  properties: {
    image:
      field === 'asset-ref'
        ? {
            type: 'object',
            required: ['src'],
            properties: { src: { type: 'string', 'x-grout': { field: 'url', label: 'w.src' } } },
            'x-grout': { field, label: 'w.image', accept },
          }
        : { type: 'string', 'x-grout': { field, label: 'w.image', accept } },
  },
});

describe('x-grout.accept refusals', () => {
  it.each([[[]], [['Image/PNG']], [['image/*', 'image/*']], ['image/*']])(
    'a bad list %j names the member and what it wants',
    (accept) => {
      const verdict = verifyFormSchema(schemaWith('asset-ref', accept));
      expect(verdict.ok).toBe(false);
      for (const problem of verdict.problems) {
        expect(problem.message).toContain('x-grout.accept');
        expect(problem.message).toContain('media type');
        expect(problem.message).toContain('FORM-053');
      }
    },
  );

  it('accept on a field that is not an asset-ref says where it is allowed', () => {
    const verdict = verifyFormSchema(schemaWith('string', ['image/*']));
    expect(verdict.ok).toBe(false);
    expect(verdict.problems).toHaveLength(1);
    expect(verdict.problems[0].instancePath).toBe('/properties/image/x-grout');
    expect(verdict.problems[0].message).toContain('only allowed on an asset-ref or slot field');
  });
});
