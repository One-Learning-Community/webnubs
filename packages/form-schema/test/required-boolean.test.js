// FORM-060: the refusal says which property it is, and what to do instead.
import { describe, expect, it } from 'vitest';
import { verifyFormSchema } from '../src/verify.js';

const schema = {
  configVersion: 1,
  type: 'object',
  additionalProperties: false,
  required: ['shuffleOptions'],
  properties: {
    shuffleOptions: { type: 'boolean', 'x-grout': { label: 'w.shuffle', field: 'boolean' } },
  },
};

describe('the FORM-060 refusal', () => {
  const verdict = verifyFormSchema(schema);
  const problem = verdict.ok
    ? undefined
    : verdict.problems.find((entry) => entry.instancePath === '/properties/shuffleOptions');

  it('is reported at the property, not the document', () => {
    expect(problem).toBeDefined();
  });

  it('names the property, the requirement, and both ways out', () => {
    expect(problem?.message).toContain('shuffleOptions');
    expect(problem?.message).toContain('FORM-060');
    expect(problem?.message).toMatch(/"default"/);
    expect(problem?.message).toMatch(/"enum"/);
  });

  it('counts a default of false as a default, not as absence', () => {
    const withFalse = structuredClone(schema);
    withFalse.properties.shuffleOptions.default = false;
    expect(verifyFormSchema(withFalse).ok).toBe(true);
  });
});
