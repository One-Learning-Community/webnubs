// The server owns a widget folder's files: it reads them, writes only the three kinds the
// workbench edits, refuses a write based on text that is no longer on disk, and reports what
// the kit's checks say in plain words.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { checkFolder, deleteFile, readFolder, writeFile } from '../src/server/folder.mjs';
import { copyWidget } from './helpers/widget-copy.js';

const hash = (text) => createHash('sha256').update(text).digest('hex');

let widget;
beforeEach(() => {
  widget = copyWidget('true-false');
});
afterEach(() => widget.remove());

describe('readFolder', () => {
  it('reads the schema, every authoring locale and every example, with hashes', () => {
    const folder = readFolder(widget.dir);
    expect(folder.name).toBe('@webnubs/widget-true-false');
    expect(Object.keys(folder.files).sort()).toEqual([
      'authoring/en.json',
      'examples/answered-wrong.json',
      'examples/default.json',
      'examples/fresh.json',
      'form-schema.json',
      'tokens.json',
    ]);
    const schema = folder.files['form-schema.json'];
    expect(schema.hash).toBe(hash(schema.text));
    expect(folder.problems).toEqual({});
  });

  it('reports a file that is not JSON, and still returns its text', () => {
    writeFileSync(join(widget.dir, 'form-schema.json'), '{\n  "type": "object",\n}\n');
    const folder = readFolder(widget.dir);
    expect(folder.files['form-schema.json'].text).toContain('"type"');
    expect(folder.problems['form-schema.json']).toMatch(/^Can't read form-schema\.json: /);
  });
});

describe('writeFile', () => {
  it('writes when the base hash is the text on disk', () => {
    const before = readFileSync(join(widget.dir, 'examples/fresh.json'), 'utf8');
    const after = before.replace('"Fresh"', '"Brand new"');
    expect(writeFile(widget.dir, 'examples/fresh.json', after, hash(before))).toEqual({
      ok: true,
      hash: hash(after),
    });
    expect(readFileSync(join(widget.dir, 'examples/fresh.json'), 'utf8')).toBe(after);
  });

  it('refuses a stale base hash and returns what is on disk', () => {
    const path = join(widget.dir, 'form-schema.json');
    const original = readFileSync(path, 'utf8');
    const changedOnDisk = original.replace('"object"', '"object" ');
    writeFileSync(path, changedOnDisk);
    expect(writeFile(widget.dir, 'form-schema.json', '{}\n', hash(original))).toEqual({
      ok: false,
      reason: 'conflict',
      current: { text: changedOnDisk, hash: hash(changedOnDisk) },
    });
    expect(readFileSync(path, 'utf8')).toBe(changedOnDisk);
  });

  it('creates a file only when it does not exist yet', () => {
    expect(writeFile(widget.dir, 'authoring/fr.json', '{}\n', null)).toEqual({
      ok: true,
      hash: hash('{}\n'),
    });
    expect(writeFile(widget.dir, 'examples/fresh.json', '{}\n', null)).toMatchObject({
      ok: false,
      reason: 'conflict',
    });
  });

  it.each([
    '../package.json',
    'package.json',
    'src/index.js',
    'examples/../package.json',
    'examples/Fresh.json',
    'examples/sub/a.json',
    '/etc/passwd',
    'authoring/en.json.bak',
  ])('refuses %s', (path) => {
    expect(writeFile(widget.dir, path, '{}', null)).toEqual({ ok: false, reason: 'not-allowed' });
  });
});

describe('deleteFile', () => {
  it('deletes an example on a matching hash', () => {
    const text = readFileSync(join(widget.dir, 'examples/fresh.json'), 'utf8');
    expect(deleteFile(widget.dir, 'examples/fresh.json', hash(text))).toEqual({ ok: true });
    expect(Object.keys(readFolder(widget.dir).files)).not.toContain('examples/fresh.json');
  });

  it('never deletes the schema or a locale', () => {
    const text = readFileSync(join(widget.dir, 'form-schema.json'), 'utf8');
    expect(deleteFile(widget.dir, 'form-schema.json', hash(text))).toEqual({
      ok: false,
      reason: 'not-allowed',
    });
  });
});

describe('checkFolder', () => {
  it('finds nothing wrong with a repo widget', () => {
    expect(checkFolder(widget.dir)).toEqual({ schema: [], examples: {} });
  });

  it('reports an example that no longer fits, by id, in plain words', () => {
    writeFileSync(
      join(widget.dir, 'examples/fresh.json'),
      '{ "label": "Fresh", "config": { "statement": "" } }\n',
    );
    const { examples } = checkFolder(widget.dir);
    expect(Object.keys(examples)).toEqual(['fresh']);
    expect(examples.fresh[0]).toMatchObject({ file: 'examples/fresh.json' });
    expect(examples.fresh.map((problem) => problem.text).join('\n')).toMatch(/config/);
  });

  it('reports an example whose tokens are undeclared or not of their type', () => {
    writeFileSync(
      join(widget.dir, 'examples/fresh.json'),
      '{ "label": "Fresh", "config": { "statement": "A claim.", "answer": "true" }, "tokens": { "--wn-radius": "url(x)" } }\n',
    );
    const { examples } = checkFolder(widget.dir);
    expect(examples.fresh.map((problem) => problem.text).join('\n')).toMatch(/--wn-radius/);

    writeFileSync(
      join(widget.dir, 'examples/fresh.json'),
      '{ "label": "Fresh", "config": { "statement": "A claim.", "answer": "true" }, "tokens": { "--wn-radius": "6px" } }\n',
    );
    expect(checkFolder(widget.dir).examples).toEqual({});
  });

  it('reports a schema problem at its pointer, without the requirement code', () => {
    const path = join(widget.dir, 'form-schema.json');
    const schema = JSON.parse(readFileSync(path, 'utf8'));
    delete schema.properties.statement.minLength;
    writeFileSync(path, JSON.stringify(schema, null, 2));
    const problem = checkFolder(widget.dir).schema.find(
      (entry) => entry.pointer === '/properties/statement',
    );
    expect(problem?.text).toMatch(/minLength/);
    expect(problem?.text).not.toMatch(/F-49/);
  });

  it('reports a schema it cannot read, once', () => {
    writeFileSync(join(widget.dir, 'form-schema.json'), '{');
    expect(checkFolder(widget.dir).schema).toEqual([
      expect.objectContaining({ file: 'form-schema.json', pointer: '' }),
    ]);
  });
});
