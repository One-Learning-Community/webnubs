// The gallery's examples are the widgets' own files: `widgets/<name>/examples/<id>.json`, the
// same files the kit's checks, grout-host's demos and the workbench read. The gallery keeps only
// each widget's title, purpose, README link and which examples it shows, in which order.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { checkExample, readExamples } from '@webnubs/nub-kit/examples';

import { CATALOG } from '../src/catalog.js';

const repo = (rel) => new URL(`../../../${rel}`, import.meta.url);

/** The example ids the gallery showed before the move, in order. Links to them must not break. */
const IDS_BEFORE = [
  'mcq/fresh',
  'mcq/answered-right',
  'mcq/multiple-part-right',
  'true-false/fresh',
  'true-false/answered-wrong',
  'true-false-solid/fresh',
  'true-false-solid/answered-wrong',
  'short-answer/fresh',
  'short-answer/answered',
  'fill-blanks/fresh',
  'fill-blanks/part-filled',
  'fill-blanks/checked-one-wrong',
  'matching/fresh',
  'matching/checked-right',
  'ordering/fresh',
  'ordering/rearranged',
  'flashcard/fresh',
  'flashcard/part-way',
  'flashcard/with-recordings',
  'rating/fresh',
  'rating/rated',
  'image-hotspots/fresh',
  'image-hotspots/part-viewed',
  'image-hotspots/spotlight',
  'audio/fresh',
  'audio/part-listened',
  'container/fresh',
  'container/first-step-answered',
  'video/fresh',
  'video/first-check-answered',
];

// The two containers keep their examples in the gallery: theirs are other widgets' examples,
// assembled, not files of their own.
const CONTAINERS = ['container', 'video'];
const LEAVES = CATALOG.filter((entry) => !CONTAINERS.includes(entry.module));

describe('the gallery reads the widgets’ example files', () => {
  it('shows the same examples, in the same order, under the same ids', () => {
    expect(CATALOG.flatMap((entry) => entry.examples.map((example) => example.id))).toEqual(
      IDS_BEFORE,
    );
  });

  it.each(LEAVES.flatMap((entry) => entry.examples.map((example) => [example.id])))(
    '%s is a file in its widget',
    (id) => {
      const [module, slug] = id.split('/');
      expect(existsSync(repo(`widgets/${module}/examples/${slug}.json`))).toBe(true);
    },
  );

  it.each(LEAVES.map((entry) => [entry.module]))(
    'every example file of %s is well formed and fits its form schema',
    (module) => {
      const dir = repo(`widgets/${module}/`);
      const schema = JSON.parse(readFileSync(repo(`widgets/${module}/form-schema.json`), 'utf8'));
      const examples = readExamples(dir);
      expect(examples.length).toBeGreaterThan(0);
      expect(examples.flatMap(({ file, example }) => checkExample(example, schema, file))).toEqual(
        [],
      );
    },
  );

  it('keeps no example content of its own except the containers’', () => {
    const files = readdirSync(new URL('../src/examples/', import.meta.url));
    for (const file of files.filter((name) => !CONTAINERS.includes(name.replace(/\.js$/, '')))) {
      const text = readFileSync(new URL(`../src/examples/${file}`, import.meta.url), 'utf8');
      expect(text, file).not.toMatch(/\bconfig\s*[:=]\s*\{/);
    }
  });
});
