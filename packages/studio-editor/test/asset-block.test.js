// An asset drawn as a block: what the adapter emits for it, and what a written `undefined`
// does to the settings.
//
// The component's own behaviour (the pick, the gate on an optional block) is in
// `render-builtins.test.js`, in a real browser.

import { describe, expect, it } from 'vitest';
import { adapt } from '../src/adapt/layout.js';
import { ASSET_SRC_COMPONENT, BUILTIN_COMPONENTS, RAW } from '../src/adapt/builtins.js';
import { createEditorContext } from '../src/editor-context.js';

const member = (field, label) => ({ type: 'string', 'x-grout': { field, label } });

const SCHEMA = {
  type: 'object',
  properties: {
    clip: {
      type: 'object',
      required: ['src'],
      'x-grout': { field: 'asset-ref', label: 'w.clip', accept: ['video/*'] },
      properties: {
        transcript: {
          ...member('markdown', 'w.clip.transcript'),
          'x-grout': { field: 'markdown', label: 'w.clip.transcript', order: 20 },
        },
        src: {
          ...member('url', 'w.clip.src'),
          'x-grout': { field: 'url', label: 'w.clip.src', order: 10 },
        },
        tracks: {
          type: 'array',
          'x-grout': { field: 'repeat', label: 'w.clip.tracks', order: 30 },
          items: {
            type: 'object',
            required: ['src', 'lang'],
            'x-grout': { field: 'group', label: 'w.clip.track' },
            properties: { src: member('url', 'w.t.src'), lang: member('string', 'w.t.lang') },
          },
        },
      },
    },
  },
};

describe('what the adapter emits for an asset', () => {
  const [stack] = adapt(SCHEMA);
  const [block] = stack.children;

  it('is the asset component around its members, in their stated order', () => {
    expect(block.$cmp).toBe(BUILTIN_COMPONENTS['asset-ref']);
    expect(block.children.map((node) => node.props[`${RAW}pointer`])).toEqual([
      '/clip/src',
      '/clip/transcript',
      '/clip/tracks',
    ]);
  });

  it('draws the address with the picking control, told what to accept and which members exist', () => {
    const [src] = block.children;
    expect(src.$cmp).toBe(ASSET_SRC_COMPONENT);
    expect(src.props[`${RAW}accept`]).toEqual(['video/*']);
    expect(src.props[`${RAW}members`]).toEqual(['src', 'transcript', 'tracks']);
    expect(src.props[`${RAW}trackMembers`]).toEqual(['src', 'lang']);
    expect(src.props[`${RAW}required`]).toBe(true);
  });

  it('draws every other member with the control its own field type gets', () => {
    const [, transcript, tracks] = block.children;
    expect(transcript.$cmp).toBe(BUILTIN_COMPONENTS.markdown);
    expect(tracks.$cmp).toBe(BUILTIN_COMPONENTS.repeat);
    // A caption file's address is a plain address box: only the asset's own `src` picks.
    expect(tracks.children.map((node) => node.$cmp)).toEqual([
      BUILTIN_COMPONENTS.url,
      BUILTIN_COMPONENTS.string,
    ]);
  });
});

describe('writing nothing at a pointer', () => {
  it('takes the member out of the settings, and its members with it', () => {
    const editor = createEditorContext({
      config: { title: 'T', clip: { src: 'https://x.test/a.mp4', transcript: 'Hello.' } },
    });
    editor.write('/clip/transcript', 'Changed.');
    editor.write('/clip', undefined);

    expect(editor.read('/clip')).toBeUndefined();
    expect(editor.read('/clip/transcript')).toBeUndefined();
    expect(Object.keys(editor.wholeConfig())).toEqual(['title']);
  });
});
