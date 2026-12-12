// FORM-042: a form schema's root may name the widget with `x-grout.name`, a catalog key, and
// that is the only member a root `x-grout` may hold. Every nested `x-grout` keeps the field
// shape (FORM-008, FORM-010), which still refuses `name`.
import { describe, expect, it } from 'vitest';
import { verifyFormSchema } from '../src/verify.js';
import { baseline } from './fixtures/schemas.js';

const named = (xGrout) => ({ ...baseline(), 'x-grout': xGrout });

describe('a widget name at the root of a form schema', () => {
  it('is accepted as a catalog key', () => {
    expect(verifyFormSchema(named({ name: 'w.name' }))).toEqual({ ok: true });
  });

  it('refuses an empty key', () => {
    expect(verifyFormSchema(named({ name: '' })).ok).toBe(false);
  });

  it('refuses field members beside it, because the root is not a field', () => {
    expect(verifyFormSchema(named({ name: 'w.name', label: 'w.label' })).ok).toBe(false);
    expect(verifyFormSchema(named({ name: 'w.name', field: 'group' })).ok).toBe(false);
  });

  it('is refused on a nested subschema', () => {
    const schema = baseline();
    const [first] = Object.keys(schema.properties);
    schema.properties[first]['x-grout'] = { ...schema.properties[first]['x-grout'], name: 'w.name' };
    expect(verifyFormSchema(schema).ok).toBe(false);
  });

  it('is refused alone on a nested subschema', () => {
    const schema = baseline();
    const [first] = Object.keys(schema.properties);
    schema.properties[first]['x-grout'] = { name: 'w.name' };
    expect(verifyFormSchema(schema).ok).toBe(false);
  });
});
