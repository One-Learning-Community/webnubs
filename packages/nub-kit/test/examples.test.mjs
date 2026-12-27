// A widget's examples are files: `examples/<id>.json`, one per variation of the widget. The
// distribution checks take the demo config from `examples/default.json`, check every example
// against the form schema, and tell a widget still passing `demoConfig` where it moved.

import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { staticChecks } from '@webnubs/nub-kit/checks';
import { checkExample, readExample, readExamples } from '@webnubs/nub-kit/examples';

const TEMPLATE = fileURLToPath(new URL('../template/shared/', import.meta.url));
const SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  type: 'object',
  additionalProperties: false,
  required: ['statement'],
  properties: { statement: { type: 'string', minLength: 1 } },
};

const made = [];
after(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true });
});

/** A folder with the given files, each written as JSON unless it is a string. */
function folder(files) {
  const dir = mkdtempSync(join(tmpdir(), 'nub-examples-'));
  made.push(dir);
  for (const [path, value] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(
      join(dir, path),
      typeof value === 'string' ? value : `${JSON.stringify(value, null, 2)}\n`,
    );
  }
  return dir;
}

describe('readExamples', () => {
  test('reads every example, sorted by id, ignoring dotfiles and other files', () => {
    const dir = folder({
      'examples/zeta.json': { label: 'Zeta', config: {} },
      'examples/alpha.json': { label: 'Alpha', config: {} },
      'examples/.draft.json': { label: 'Hidden', config: {} },
      'examples/media/picture.svg': '<svg/>',
    });
    assert.deepEqual(
      readExamples(dir).map(({ id, example }) => [id, example.label]),
      [
        ['alpha', 'Alpha'],
        ['zeta', 'Zeta'],
      ],
    );
  });

  test('is empty for a widget with no examples folder', () => {
    assert.deepEqual(readExamples(folder({ 'form-schema.json': SCHEMA })), []);
  });

  test('readExample names the file it could not find', () => {
    const dir = folder({});
    assert.throws(() => readExample(dir, 'default'), /examples\/default\.json/);
  });
});

describe('checkExample', () => {
  test('accepts a well-formed example whose config validates', () => {
    const example = {
      label: 'Default',
      config: { statement: 'Hello' },
      savedState: { v: 1, seen: true },
      credits: { 'media/a.svg': { title: 'A', author: 'Me', license: 'CC0-1.0' } },
    };
    assert.deepEqual(checkExample(example, SCHEMA, 'examples/default.json'), []);
  });

  test('names a missing label', () => {
    const problems = checkExample({ config: { statement: 'x' } }, SCHEMA, 'examples/a.json');
    assert.equal(problems.length, 1, problems.join('\n'));
    assert.match(problems[0], /^examples\/a\.json: .*label/);
  });

  test('names an invalid config by its pointer', () => {
    const problems = checkExample(
      { label: 'A', config: { statement: '' } },
      SCHEMA,
      'examples/a.json',
    );
    assert.ok(
      problems.some((problem) => problem.startsWith('examples/a.json: config/statement')),
      problems.join('\n'),
    );
  });

  test("accepts any saved record: its shape is the widget's own", () => {
    for (const savedState of [{ v: 1, i: 2 }, { stateVersion: 1, payload: {} }, 'opaque', 3]) {
      assert.deepEqual(
        checkExample(
          { label: 'A', config: { statement: 'x' }, savedState },
          SCHEMA,
          'examples/a.json',
        ),
        [],
      );
    }
  });

  test('refuses a saved record of null', () => {
    const problems = checkExample(
      { label: 'A', config: { statement: 'x' }, savedState: null },
      SCHEMA,
      'examples/a.json',
    );
    assert.ok(
      problems.some((problem) => /savedState/.test(problem)),
      problems.join('\n'),
    );
  });

  test('refuses a credit with no licence', () => {
    const problems = checkExample(
      {
        label: 'A',
        config: { statement: 'x' },
        credits: { 'media/a.svg': { title: 'A', author: 'B' } },
      },
      SCHEMA,
      'examples/a.json',
    );
    assert.ok(
      problems.some((problem) => /license/.test(problem)),
      problems.join('\n'),
    );
  });
});

describe('checkExample with assets', () => {
  const IMAGE_SCHEMA = {
    type: 'object',
    required: ['image'],
    properties: {
      image: {
        type: 'object',
        required: ['src'],
        properties: { src: { type: 'string', 'x-grout': { field: 'url', label: 'w.src' } } },
        'x-grout': { field: 'asset-ref', label: 'w.image' },
      },
    },
  };
  const credits = { 'media/a.svg': { title: 'A', author: 'B', license: 'CC0-1.0' } };

  test('resolves a credited asset path before validating, as a page would', () => {
    assert.deepEqual(
      checkExample({ label: 'A', config: { image: { src: 'media/a.svg' } }, credits }, IMAGE_SCHEMA, 'x'),
      [],
    );
  });

  test('leaves an uncredited relative path to fail', () => {
    const problems = checkExample(
      { label: 'A', config: { image: { src: 'media/b.svg' } }, credits },
      IMAGE_SCHEMA,
      'x',
    );
    assert.ok(
      problems.some((problem) => problem.startsWith('x: config/image/src')),
      problems.join('\n'),
    );
  });
});

describe('the distribution checks read examples', () => {
  /** A copy of the template's shared files, the shape a generated nub starts in. */
  function nub() {
    const dir = mkdtempSync(join(tmpdir(), 'nub-examples-nub-'));
    made.push(dir);
    cpSync(TEMPLATE, dir, { recursive: true });
    writeFileSync(join(dir, 'package.json'), '{"name": "acme-probe"}\n');
    return dir;
  }

  const run = (dir, options = {}) =>
    staticChecks({ dir, ...options })
      .filter(({ name }) => /example|demo config/i.test(name))
      .flatMap(({ run: check }) => check());

  test("the template's default example passes", () => {
    assert.deepEqual(run(nub()), []);
  });

  test('a demoConfig argument is refused with where it moved', () => {
    const problems = run(nub(), { demoConfig: { statement: 'x' } });
    assert.ok(
      problems.some((problem) => problem.includes('demoConfig now lives in examples/default.json')),
      problems.join('\n'),
    );
  });

  test('a missing examples/default.json is named', () => {
    const dir = nub();
    rmSync(join(dir, 'examples', 'default.json'));
    const problems = run(dir);
    assert.ok(
      problems.some((problem) => problem.includes('examples/default.json is missing')),
      problems.join('\n'),
    );
  });

  test('an example that no longer fits the form schema is named', () => {
    const dir = nub();
    writeFileSync(
      join(dir, 'examples', 'broken.json'),
      '{"label": "Broken", "config": {"nonsense": true}}\n',
    );
    const problems = run(dir);
    assert.ok(
      problems.some((problem) => problem.startsWith('examples/broken.json: config')),
      problems.join('\n'),
    );
  });
});
