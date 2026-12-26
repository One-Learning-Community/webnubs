// The example content: complete, valid against each widget's own form schema, and with every
// saved state one the widget itself accepts. A seed the widget discards would show as a fresh
// example labelled as an answered one.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { validate } from '@webnubs/content-validate';

import { CATALOG, FIRST_EXAMPLE_ID, findExample } from '../src/catalog.js';
import { assetRecords, resolveMedia } from '../src/media.js';
import { WIDGET_MODULES } from '../src/modules.js';

const repo = (rel) => new URL(`../../../${rel}`, import.meta.url);
const schemaOf = (module) =>
  JSON.parse(readFileSync(repo(`widgets/${module}/form-schema.json`), 'utf8'));
const state = (module) => import(repo(`widgets/${module}/src/state.js`).href);

/** Where GitHub Pages serves the gallery. */
const PUBLISHED = 'https://one-learning-community.github.io/webnubs/';

/** Each widget's `decodeState`, called with what that widget derives from its config. */
const DECODERS = {
  mcq: async (seed, config) => (await state('mcq')).decodeState(seed, config.options),
  'true-false': async (seed) => (await state('true-false')).decodeState(seed),
  // The Solid build reads the Lit widget's saved records.
  'true-false-solid': async (seed) => (await state('true-false')).decodeState(seed),
  'short-answer': async (seed) => (await state('short-answer')).decodeState(seed),
  ordering: async (seed, config) =>
    (await state('ordering')).decodeState(
      seed,
      config.items.map((item) => item.id),
    ),
  flashcard: async (seed, config) =>
    (await state('flashcard')).decodeState(seed, config.cards.length),
  rating: async (seed, config) =>
    (await state('rating')).decodeState(
      seed,
      config.points.map((point) => point.id),
    ),
  audio: async (seed) => (await state('audio')).decodeState(seed),
  'image-hotspots': async (seed, config) =>
    (await state('image-hotspots')).decodeState(seed, config.regions.length),
  'fill-blanks': async (seed, config) => {
    const { parsePassage } = await import(repo('widgets/fill-blanks/src/blanks.js').href);
    const { blanks } = parsePassage(config.passage);
    return (await state('fill-blanks')).decodeState(seed, {
      blankCount: blanks.length,
      presentation: config.presentation ?? 'typed',
      bankSize: 0,
      key: `typed:${JSON.stringify(blanks)}`,
    });
  },
  matching: async (seed, config) => {
    const { buildAnswerBank, stateKeyFor } = await import(
      repo('widgets/matching/src/pairs.js').href
    );
    const answers = config.pairs.map((pair) => pair.answer);
    const bank = buildAnswerBank(answers, []);
    return (await state('matching')).decodeState(seed, {
      pairCount: answers.length,
      bankSize: bank.length,
      key: stateKeyFor(answers, bank),
    });
  },
};

/** Every widget instance an example mounts: itself, or for a container its children too. */
function instances(entry, example) {
  const own = { module: entry.module, config: example.config, seed: example.seed };
  return [own, ...(example.children ?? [])];
}

describe('the gallery catalog', () => {
  it('shows every installed widget, each in at least two examples', () => {
    expect(CATALOG.map((entry) => entry.module).sort()).toEqual(
      WIDGET_MODULES.map((module) => module.name).sort(),
    );
    for (const entry of CATALOG)
      expect(entry.examples.length, entry.module).toBeGreaterThanOrEqual(2);
  });

  it('gives every example a unique id under its widget', () => {
    const ids = CATALOG.flatMap((entry) => entry.examples.map((example) => example.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const entry of CATALOG) {
      for (const example of entry.examples)
        expect(example.id.startsWith(`${entry.module}/`)).toBe(true);
    }
  });

  it('has exactly one fresh example per widget, and it restores nothing', () => {
    for (const entry of CATALOG) {
      const fresh = entry.examples.filter((example) => example.label === 'Fresh');
      expect(fresh, entry.module).toHaveLength(1);
      for (const instance of instances(entry, fresh[0])) expect(instance.seed).toBeUndefined();
    }
  });

  it('restores saved work in every example that is not fresh', () => {
    for (const entry of CATALOG) {
      for (const example of entry.examples.filter((e) => e.label !== 'Fresh')) {
        const seeded = instances(entry, example).filter((instance) => instance.seed !== undefined);
        expect(seeded.length, example.id).toBeGreaterThan(0);
      }
    }
  });

  it('writes every config to the widget’s own form schema', () => {
    for (const entry of CATALOG) {
      for (const example of entry.examples) {
        for (const instance of instances(entry, example)) {
          // As the page hands it over: image paths resolved against where it is served.
          const config = resolveMedia(instance.config, PUBLISHED);
          const metadata = { assets: assetRecords(config, PUBLISHED) };
          const verdict = validate(config, schemaOf(instance.module), { metadata });
          expect(verdict.errors, `${example.id} (${instance.module})`).toEqual([]);
        }
      }
    }
  });

  it('seeds only saved work the widget itself accepts', async () => {
    for (const entry of CATALOG) {
      for (const example of entry.examples) {
        for (const instance of instances(entry, example)) {
          if (instance.seed === undefined) continue;
          const result = await DECODERS[instance.module](instance.seed, instance.config);
          expect(result.discarded, `${example.id} (${instance.module}): ${result.reason}`).toBe(
            false,
          );
        }
      }
    }
  });

  it('shows the Solid true-false beside the Lit one, with the same configs and saved states', () => {
    const lit = CATALOG.find((entry) => entry.module === 'true-false');
    const solid = CATALOG.find((entry) => entry.module === 'true-false-solid');
    expect(solid, 'a true-false-solid entry').toBeDefined();
    expect(CATALOG.indexOf(solid)).toBe(CATALOG.indexOf(lit) + 1);
    expect(solid.examples.map((e) => [e.label, e.config, e.seed])).toEqual(
      lit.examples.map((e) => [e.label, e.config, e.seed]),
    );
  });

  it('reads like real content, not placeholders', () => {
    const text = JSON.stringify(CATALOG);
    expect(text).not.toMatch(/lorem|Option A|TODO/i);
  });

  it('lands on an example that exists', () => {
    expect(findExample(FIRST_EXAMPLE_ID)).toBeDefined();
  });
});
