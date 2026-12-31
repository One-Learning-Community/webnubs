import { validate } from '@webnubs/content-validate';
import { validateEnvelopeStructure } from '@webnubs/content-validate/envelope-structure';
import { describe, expect, it } from 'vitest';

import { editorDocument, editorMetadata } from '../src/editor/document.js';
import { startingConfig } from '../src/editor/selection.js';
import { WIDGET_MODULES } from '../src/modules.js';
import flashcardSchema from '../../../widgets/flashcard/form-schema.json';
import mcqSchema from '../../../widgets/mcq/form-schema.json';

const PAGE =
  'https://one-learning-community.github.io/webnubs/gallery/editor.html?widget=flashcard';
const IMAGE = 'https://one-learning-community.github.io/webnubs/gallery/media/request-journey.svg';
const installRecord = {
  modules: WIDGET_MODULES.map((module) => ({
    path: module.path,
    integrity: `sha256-${module.name}`,
    title: module.title,
  })),
};

describe('editorDocument', () => {
  const config = startingConfig('flashcard', 'flashcard/fresh', PAGE);
  const envelope = editorDocument({
    widget: 'flashcard',
    config,
    formSchema: flashcardSchema,
    installRecord,
    href: PAGE,
  });

  it('is one widget entry, pinned like the gallery pins it', () => {
    expect(envelope.schemaVersion).toBe(1);
    expect(envelope.contentInstanceId).toBe('editor-flashcard');
    expect(envelope.widgets).toEqual([
      {
        widgetId: 'flashcard',
        module: {
          origin: 'primary',
          path: './widgets/webnubs-widget-flashcard.js',
          integrity: 'sha256-flashcard',
        },
        config,
        configVersion: flashcardSchema.configVersion,
      },
    ]);
  });

  it('carries an attribution record for the image', () => {
    expect(envelope.metadata.assets.map((asset) => asset.source)).toEqual([IMAGE]);
  });

  it("passes the envelope's structure check and the widget's own schema", () => {
    expect(validateEnvelopeStructure(envelope).valid).toBe(true);
    for (const entry of envelope.widgets) {
      expect(validate(entry.config, flashcardSchema, { metadata: envelope.metadata }).valid).toBe(
        true,
      );
    }
  });

  it('has no metadata when the config names no image', () => {
    const plain = editorDocument({
      widget: 'mcq',
      config: {},
      formSchema: mcqSchema,
      installRecord,
      href: PAGE,
    });
    expect(plain).not.toHaveProperty('metadata');
  });
});

describe('editorMetadata', () => {
  it('leaves out an image the gallery has no credit for, rather than throwing', () => {
    const config = { cards: [{ front: 'x', back: 'y', image: { src: 'https://x.test/a.svg' } }] };
    expect(editorMetadata(config, PAGE)).toEqual({});
  });
});
