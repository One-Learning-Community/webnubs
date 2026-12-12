// The kit's check messages, made plain for the page: which file and which field each is about,
// and no requirement codes.
import { describe, expect, it } from 'vitest';

import { plainMessage } from '../src/model/messages.js';

describe('plainMessage', () => {
  it('finds the file and the pointer and strips the code', () => {
    expect(
      plainMessage(
        'form-schema.json/properties/note: a required text field must carry "minLength": 1, or an empty one can publish (F-49).',
      ),
    ).toEqual({
      file: 'form-schema.json',
      pointer: '/properties/note',
      text: 'a required text field must carry "minLength": 1, or an empty one can publish.',
    });
  });

  it('reads an example problem', () => {
    expect(
      plainMessage('examples/fresh.json: config/statement: must NOT have fewer than 1 characters'),
    ).toEqual({
      file: 'examples/fresh.json',
      pointer: '',
      text: 'config/statement: must NOT have fewer than 1 characters',
    });
  });

  it('strips a code in the middle of a sentence too', () => {
    expect(
      plainMessage(
        'authoring/en.json: "// x" is a comment key, and a host installs it as an entry (F-39). Move it.',
      ).text,
    ).toBe('"// x" is a comment key, and a host installs it as an entry. Move it.');
  });

  it('keeps a line with no file as it is', () => {
    expect(plainMessage('authoring/en.json is missing.')).toEqual({
      file: '',
      pointer: '',
      text: 'authoring/en.json is missing.',
    });
  });
});
