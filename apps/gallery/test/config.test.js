import { describe, expect, it } from 'vitest';

import { findExample } from '../src/catalog.js';
import { buildExampleConfig } from '../src/config.js';
import { WIDGET_MODULES } from '../src/modules.js';

const PAGE = 'https://one-learning-community.github.io/webnubs/gallery/?example=x';
const installRecord = {
  modules: WIDGET_MODULES.map((module) => ({
    path: module.path,
    integrity: `sha256-${module.name}`,
    title: module.title,
  })),
};

const build = (id, record = installRecord) =>
  buildExampleConfig({
    installRecord: record,
    href: PAGE,
    example: /** @type {any} */ (findExample(id)),
  });

describe('buildExampleConfig', () => {
  it('derives both origins from the page', () => {
    expect(build('mcq/fresh').origins).toEqual({
      primary: 'https://one-learning-community.github.io/webnubs/gallery/',
      mirror: 'https://one-learning-community.github.io/webnubs/gallery/',
    });
  });

  it('keys the manifest by digest', () => {
    expect(build('mcq/fresh').manifest['sha256-mcq']).toEqual({
      title: 'Multiple choice question',
    });
  });

  it('puts one widget entry in the content, named by the example, with its seed', () => {
    const { content, seeds } = build('rating/rated');
    expect(content.contentInstanceId).toBe('gallery-rating-rated');
    expect(content.widgets).toEqual([
      {
        widgetId: 'rated',
        module: {
          origin: 'primary',
          path: './widgets/webnubs-widget-rating.js',
          integrity: 'sha256-rating',
        },
        config: findExample('rating/rated')?.config,
        configVersion: 1,
      },
    ]);
    expect(seeds).toEqual(new Map([['rated', { stateVersion: 1, payload: { p: 'mostly' } }]]));
  });

  it('seeds nothing for a fresh example', () => {
    expect(build('rating/fresh').seeds.size).toBe(0);
  });

  it('resolves the deck’s image against the page and credits it', () => {
    const { content } = build('flashcard/fresh');
    const image =
      'https://one-learning-community.github.io/webnubs/gallery/media/request-journey.svg';
    expect(content.widgets[0].config.cards[1].image.src).toBe(image);
    expect(content.metadata.assets.map((asset) => asset.source)).toEqual([image]);
  });

  it('lays a container out as its own entry plus one per step, in order', () => {
    const { content, seeds } = build('container/first-step-answered');
    const [container, ...steps] = content.widgets;
    expect(container.widgetId).toBe('first-step-answered');
    expect(container.config).toEqual({
      steps: [{ slot: 'step-lookup' }, { slot: 'step-connection' }, { slot: 'step-confidence' }],
    });
    expect(container.slots).toEqual([
      { slotId: 'step-lookup', childWidgetId: 'step-lookup', label: 'The lookup' },
      { slotId: 'step-connection', childWidgetId: 'step-connection', label: 'The connection' },
      { slotId: 'step-confidence', childWidgetId: 'step-confidence', label: 'How sure are you?' },
    ]);
    expect(container.aggregationPolicy).toBe('mean');
    expect(steps.map((step) => step.module.path)).toEqual([
      './widgets/webnubs-widget-mcq.js',
      './widgets/webnubs-widget-true-false.js',
      './widgets/webnubs-widget-rating.js',
    ]);
    expect([...seeds.keys()]).toEqual(['step-lookup']);
  });

  it('refuses an install record missing the module, naming its path', () => {
    expect(() =>
      build('mcq/fresh', { modules: installRecord.modules.filter((m) => !m.path.includes('mcq')) }),
    ).toThrow(/webnubs-widget-mcq\.js/);
  });
});

describe("the viewer's manifest", () => {
  it('carries each installed module’s declared tokens, so the viewer can theme it', () => {
    const tokens = [{ name: '--wn-accent', syntax: '<color>', default: '#154a9e' }];
    const record = {
      modules: installRecord.modules.map((module) => ({ ...module, tokens })),
    };
    const { manifest } = build('mcq/fresh', record);
    for (const entry of Object.values(manifest)) expect(entry.tokens).toEqual(tokens);
  });

  it('leaves tokens out for a module that declares none', () => {
    const { manifest } = build('mcq/fresh');
    for (const entry of Object.values(manifest)) expect(entry).not.toHaveProperty('tokens');
  });
});
