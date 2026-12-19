import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Validator } from '@cfworker/json-schema';
import { verifyFormSchema } from '@webnubs/form-schema';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const schema = JSON.parse(readFileSync(resolve(HERE, '../form-schema.json'), 'utf8'));
const authorCatalog = JSON.parse(readFileSync(resolve(HERE, '../authoring/en.json'), 'utf8'));
const learnerCatalog = JSON.parse(readFileSync(resolve(HERE, '../src/messages/en.json'), 'utf8'));

const accepts = (config) =>
  new Validator(structuredClone(schema), '2020-12', false).validate(config).valid;
const config = (videoId) => ({
  provider: 'youtube',
  videoId,
  title: 'Photosynthesis in five minutes',
  intermissions: [],
});

describe('the published document passes the install gate', () => {
  it('is accepted, with no problems', () => {
    const verdict = verifyFormSchema(schema);
    expect(verdict.problems ?? []).toEqual([]);
    expect(verdict.ok).toBe(true);
    expect(schema.configVersion).toBe(2);
  });

  it('labels every field from the author catalog, and shares no key with the learner catalog', () => {
    const item = schema.properties.intermissions.items.properties;
    for (const property of [...Object.values(schema.properties), ...Object.values(item)]) {
      expect(authorCatalog[property['x-grout'].label]).toBeTruthy();
      if (property['x-grout'].description) {
        expect(authorCatalog[property['x-grout'].description]).toBeTruthy();
      }
    }
    const shared = Object.keys(authorCatalog).filter((key) => key in learnerCatalog);
    expect(shared).toEqual([]);
  });
});

describe('a video is named by provider and id, never by address', () => {
  it('accepts an eleven-character YouTube id', () => {
    expect(accepts(config('dQw4w9WgXcQ'))).toBe(true);
    expect(accepts(config('a_b-C123xyZ'))).toBe(true);
  });

  it('refuses an id of the wrong length, which every address is', () => {
    expect(accepts(config('dQw4w9WgXc'))).toBe(false);
    expect(accepts(config('https://youtu.be/dQw4w9WgXcQ'))).toBe(false);
    expect(accepts(config('dQw4w9WgXcQ\n'))).toBe(false);
    // An eleven-character path passes the schema; the widget's own check refuses it
    // (FORM-041 keeps `pattern` out of a form schema). See test/browser/notices.test.js.
    expect(accepts(config('../x/abcdef'))).toBe(true);
  });

  it('refuses another provider, a missing title and any other key', () => {
    expect(accepts({ ...config('dQw4w9WgXcQ'), provider: 'vimeo' })).toBe(false);
    expect(accepts({ provider: 'youtube', videoId: 'dQw4w9WgXcQ' })).toBe(false);
    expect(accepts({ ...config('dQw4w9WgXcQ'), url: 'https://example.test' })).toBe(false);
  });
});

describe('intermissions: a time and a slot field each, kept in time order', () => {
  it('places each intermission with a slot field and sorts the list by time (FORM-056, FORM-059)', () => {
    const intermissions = schema.properties.intermissions;
    expect(intermissions['x-grout'].field).toBe('repeat');
    expect(intermissions['x-grout'].sortBy).toBe('at');
    expect(intermissions.items.properties.slot['x-grout'].field).toBe('slot');
    expect(intermissions.items.properties.at).toMatchObject({ type: 'integer', minimum: 0 });
  });

  it('accepts whole seconds from zero and refuses a negative or fractional time', () => {
    const with_ = (at) => ({ ...config('dQw4w9WgXcQ'), intermissions: [{ at, slot: 's-1' }] });
    expect(accepts(with_(0))).toBe(true);
    expect(accepts(with_(130))).toBe(true);
    expect(accepts(with_(-1))).toBe(false);
    expect(accepts(with_(1.5))).toBe(false);
    expect(accepts({ ...config('dQw4w9WgXcQ'), intermissions: [{ at: 5, slot: '' }] })).toBe(false);
  });
});
