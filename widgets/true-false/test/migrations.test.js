// The version 2 migration record: `answer` stops being a boolean and becomes a two-value choice.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { migrations } from '../migrations.js';

const [record] = migrations;
const schema = JSON.parse(readFileSync(new URL('../form-schema.json', import.meta.url), 'utf8'));

describe('the version 2 record', () => {
  it('is the only record and says what it does without losing anything', () => {
    expect(migrations).toHaveLength(1);
    expect(record.version).toBe(2);
    expect(record.lossy).toBe(false);
    expect(record.changelog).toMatch(/\S/);
  });

  it('turns true into "true"', () => {
    expect(record.migrate({ statement: 's', answer: true }).answer).toBe('true');
  });

  it('turns false into "false"', () => {
    expect(record.migrate({ statement: 's', answer: false }).answer).toBe('false');
  });

  it('leaves an absent answer absent, rather than inventing one', () => {
    expect('answer' in record.migrate({ statement: 's' })).toBe(false);
  });

  it.each([['yes'], [null], [0], ['true']])('leaves a non-boolean answer of %j exactly as found', (value) => {
    expect(record.migrate({ statement: 's', answer: value }).answer).toBe(value);
  });

  it('keeps every other setting', () => {
    const before = { statement: 's', answer: true, trueFeedback: 'a', falseFeedback: 'b', maxAttempts: 2 };
    expect(record.migrate(before)).toEqual({ ...before, answer: 'true' });
  });

  it('does not mutate its argument', () => {
    const before = Object.freeze({ statement: 's', answer: true });
    expect(() => record.migrate(before)).not.toThrow();
    expect(before.answer).toBe(true);
  });
});

describe('the version 2 schema', () => {
  it('declares configVersion 2', () => {
    expect(schema.configVersion).toBe(2);
  });

  it('makes answer a required two-value choice with no default', () => {
    expect(schema.required).toContain('answer');
    expect(schema.properties.answer.type).toBe('string');
    expect(schema.properties.answer.enum).toEqual(['true', 'false']);
    expect(schema.properties.answer).not.toHaveProperty('default');
    expect(schema.properties.answer['x-grout'].field).toBe('enum');
  });
});
