// The audio form schema: what an author may store, and what the editor is told about each field.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from '@webnubs/content-validate';
import { verifyFormSchema } from '@webnubs/form-schema';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (path) => JSON.parse(readFileSync(resolve(HERE, path), 'utf8'));
const schema = read('../form-schema.json');
const authorCatalog = read('../authoring/en.json');

const AUDIO = 'https://assets.example/welcome.mp3';
const ENVELOPE = Object.freeze({
  metadata: {
    title: 'A welcome',
    assets: [{ source: AUDIO, attribution: 'Recorded for the test' }],
  },
});

const config = (overrides = {}) => ({
  audio: { src: AUDIO, transcript: 'Hello, and **welcome**.' },
  title: 'Welcome to the course',
  ...overrides,
});

const verdict = (value) => validate(value, schema, ENVELOPE);
const without = (object, key) => {
  const copy = { ...object };
  delete copy[key];
  return copy;
};

function annotations(node, pointer = '', found = []) {
  if (node === null || typeof node !== 'object') return found;
  for (const [key, child] of Object.entries(node)) {
    if (key === 'x-grout') {
      if (pointer !== '') found.push({ pointer, annotation: child });
    } else annotations(child, `${pointer}/${key}`, found);
  }
  return found;
}

describe('the audio form schema', () => {
  it('passes the install check', () => {
    expect(verifyFormSchema(schema)).toMatchObject({ ok: true });
  });

  it('is at config version 1', () => {
    expect(schema.configVersion).toBe(1);
  });

  it('accepts a recording with a title and a transcript', () => {
    expect(verdict(config()).valid).toBe(true);
  });

  it('accepts a recording with no transcript (FORM-062)', () => {
    expect(verdict(config({ audio: { src: AUDIO } })).valid).toBe(true);
    expect(verdict(config({ audio: { src: AUDIO, transcript: '' } })).valid).toBe(true);
    expect(schema.required).not.toContain('transcript');
  });

  it('marks the transcript recommended, and nothing else', () => {
    const marked = annotations(schema).filter(({ annotation }) => annotation.recommended === true);
    expect(marked.map(({ pointer }) => pointer)).toEqual(['/properties/audio/properties/transcript']);
  });

  it('offers audio only for the recording', () => {
    expect(schema.properties.audio['x-grout']).toMatchObject({
      field: 'asset-ref',
      accept: ['audio/*'],
    });
  });

  it('takes the transcript as Markdown and the title as plain text', () => {
    expect(schema.properties.audio.properties.transcript['x-grout'].field).toBe('markdown');
    expect(schema.properties.audio.properties.src['x-grout'].field).toBe('url');
    expect(schema.properties.title['x-grout'].field).toBe('string');
  });

  it('labels and describes every field from the author catalog', () => {
    const keys = [schema['x-grout'].name];
    for (const { annotation } of annotations(schema)) {
      keys.push(annotation.label);
      expect(annotation.description, annotation.label).toEqual(expect.any(String));
      keys.push(annotation.description);
    }
    for (const key of keys) expect(authorCatalog[key], key).toEqual(expect.any(String));
  });

  it('carries no author catalog entry nothing asks for', () => {
    const asked = new Set([schema['x-grout'].name]);
    for (const { annotation } of annotations(schema)) {
      asked.add(annotation.label);
      asked.add(annotation.description);
    }
    expect(Object.keys(authorCatalog).filter((key) => !asked.has(key))).toEqual([]);
  });

  it('asks the author for no identifier', () => {
    const names = annotations(schema).map(({ pointer }) => pointer.split('/').pop());
    expect(names.filter((name) => /id$/i.test(name))).toEqual([]);
  });

  describe('refuses', () => {
    const refused = {
      'no recording': without(config(), 'audio'),
      'an empty recording address': config({ audio: { src: '' } }),
      'a recording with no address': config({ audio: { transcript: 'Hello.' } }),
      'a recording that is a bare address': config({ audio: AUDIO }),
      'a recording that is not https': config({
        audio: { src: 'http://assets.example/welcome.mp3' },
      }),
      'a recording with no attribution entry': config({
        audio: { src: 'https://other.example/a.mp3' },
      }),
      'a recording with a member the widget does not read': config({
        audio: { src: AUDIO, alt: 'x' },
      }),
      'no title': without(config(), 'title'),
      'an empty title': config({ title: '' }),
      'a title that is not text': config({ title: 7 }),
      'a transcript that is not text': config({ audio: { src: AUDIO, transcript: 5 } }),
      'a transcript beside the recording, where it used to be': config({ transcript: 'Hello.' }),
      'an extra property': config({ autoplay: true }),
    };
    for (const [name, value] of Object.entries(refused)) {
      it(name, () => {
        expect(verdict(value).valid, JSON.stringify(verdict(value).errors ?? '')).toBe(false);
      });
    }
  });
});
