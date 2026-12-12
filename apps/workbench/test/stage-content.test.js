// What the stage boots: one widget, the installed module, the variation's config with its
// images resolved, their attribution, and the variation's saved state as the seed.
import { describe, expect, it } from 'vitest';

import { stageContent } from '../src/variations/stage-content.js';

const installed = {
  path: 'widgets/webnubs-widget-flashcard.js',
  integrity: `sha256-${'a'.repeat(64)}`,
  title: '@webnubs/widget-flashcard',
};
const HREF = 'http://127.0.0.1:5391/#/variations/part-way';

describe('stageContent', () => {
  it('boots one widget from the installed module with the schema’s configVersion', () => {
    const { origins, manifest, content, seeds } = stageContent({
      installed,
      schema: { configVersion: 3 },
      id: 'fresh',
      example: { label: 'Fresh', config: { statement: 'x' } },
      href: HREF,
    });
    expect(origins).toEqual({
      primary: 'http://127.0.0.1:5391/',
      mirror: 'http://127.0.0.1:5391/',
    });
    expect(manifest).toEqual({ [installed.integrity]: { title: installed.title } });
    expect(content).toEqual({
      schemaVersion: 1,
      contentInstanceId: 'workbench-fresh',
      widgets: [
        {
          widgetId: 'stage',
          module: {
            origin: 'primary',
            path: './widgets/webnubs-widget-flashcard.js',
            integrity: installed.integrity,
          },
          config: { statement: 'x' },
          configVersion: 3,
        },
      ],
    });
    expect(seeds).toEqual(new Map());
  });

  it('resolves credited images and carries their attribution', () => {
    const credit = { title: 'A journey', author: 'Us', license: 'Apache-2.0' };
    const { content } = stageContent({
      installed,
      schema: {},
      id: 'part-way',
      example: {
        label: 'Part way',
        config: { cards: [{ image: 'media/a.svg' }, { image: 'media/other.svg' }] },
        credits: { 'media/a.svg': credit },
      },
      href: HREF,
    });
    const source = 'http://127.0.0.1:5391/__workbench/examples/media/a.svg';
    expect(content.widgets[0].config.cards).toEqual([
      { image: source },
      { image: 'media/other.svg' },
    ]);
    expect(content.widgets[0].configVersion).toBe(1);
    expect(content.metadata).toEqual({ assets: [{ source, ...credit }] });
  });

  it('seeds the stage with the saved state', () => {
    const { seeds } = stageContent({
      installed,
      schema: {},
      id: 'answered',
      example: { label: 'Answered', config: {}, savedState: { v: 1, i: 2 } },
      href: HREF,
    });
    expect(seeds).toEqual(new Map([['stage', { v: 1, i: 2 }]]));
  });

  it("carries the widget's declared tokens in the manifest and the variation's on the entry", () => {
    const declared = [{ name: '--wn-accent', syntax: '<color>', default: '#154a9e' }];
    const { manifest, content } = stageContent({
      installed: { ...installed, tokens: declared },
      schema: {},
      id: 'red',
      example: { label: 'Red', config: {}, tokens: { '--wn-accent': '#aa0000' } },
      href: HREF,
    });
    expect(manifest[installed.integrity].tokens).toEqual(declared);
    expect(content.widgets[0].tokens).toEqual({ '--wn-accent': '#aa0000' });
  });

  it('takes the live values the Tokens panel holds over the file’s', () => {
    const { content } = stageContent({
      installed,
      schema: {},
      id: 'red',
      example: { label: 'Red', config: {}, tokens: { '--wn-accent': '#aa0000' } },
      tokens: { '--wn-accent': '#00aa00' },
      href: HREF,
    });
    expect(content.widgets[0].tokens).toEqual({ '--wn-accent': '#00aa00' });
  });
});
