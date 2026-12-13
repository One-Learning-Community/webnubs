// FORM-042: a form schema's root may name the widget with `x-grout.name`, a catalog key.
// FORM-044: no other subschema may carry `name`, and an `x-grout` with `name` holds nothing else.
// Every nested `x-grout` keeps the field shape (FORM-008, FORM-010), which refuses `name`.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createInstallVerifier, verifyFormSchema } from '../src/verify.js';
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
    schema.properties[first]['x-grout'] = {
      ...schema.properties[first]['x-grout'],
      name: 'w.name',
    };
    expect(verifyFormSchema(schema).ok).toBe(false);
  });

  it('is refused alone on a nested subschema', () => {
    const schema = baseline();
    const [first] = Object.keys(schema.properties);
    schema.properties[first]['x-grout'] = { name: 'w.name' };
    expect(verifyFormSchema(schema).ok).toBe(false);
  });
});

describe('what a root x-grout could say before FORM-042', () => {
  it('still installs: the cold proof annotates its root as a group, and hosts ignore that', () => {
    const proof = join(import.meta.dirname, '../../../proofs/cold-run-1');
    for (const path of [
      'src/form-schema.json',
      'dist/1.0.0/form-schema.json',
      'dist/1.0.1/form-schema.json',
    ]) {
      const document = JSON.parse(readFileSync(join(proof, path), 'utf8'));
      expect({ path, verdict: verifyFormSchema(document) }).toEqual({
        path,
        verdict: { ok: true },
      });
    }
  });

  it('refuses a name beside the field shape', () => {
    expect(verifyFormSchema(named({ field: 'group', label: 'w.label', name: 'w.name' })).ok).toBe(
      false,
    );
  });
});

describe('the pre-2020-12 maps that could carry a nested name are refused outright (FORM-045)', () => {
  it('is refused under `dependencies`', () => {
    const schema = { ...baseline(), dependencies: { a: { 'x-grout': { name: 'w.name' } } } };
    expect(verifyFormSchema(schema).ok).toBe(false);
  });

  it('is refused under `definitions`', () => {
    const schema = {
      ...baseline(),
      definitions: { x: { type: 'string', 'x-grout': { name: 'w.name' } } },
    };
    expect(verifyFormSchema(schema).ok).toBe(false);
  });
});

describe('the meta-schema compiles quietly', () => {
  it('raises no strict-mode warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      createInstallVerifier();
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });
});
