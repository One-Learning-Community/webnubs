// The built-in asset field's pick button, as logic: what it does with each answer an
// embedder's picker can give. The component only wires a click to `pickInto`.
import { describe, expect, it, vi } from 'vitest';
import { PICK_OUTCOME } from '../src/authoring/services.js';
import { canPick, kindOf, pickInto } from '../src/fields/asset-pick.js';

const editorWith = (pickAsset) => ({ pickAsset });

describe('canPick', () => {
  it('is false for an editor without a picker', () => {
    expect(canPick(editorWith(null))).toBe(false);
    expect(canPick({})).toBe(false);
  });

  it('is true for an editor with one', () => {
    expect(canPick(editorWith(async () => ({ outcome: PICK_OUTCOME.cancelled })))).toBe(true);
  });
});

describe('pickInto', () => {
  it('writes a chosen source once', async () => {
    const onInput = vi.fn();
    const picker = async () => ({ outcome: PICK_OUTCOME.chosen, source: 'https://x.test/a.svg' });
    await pickInto(editorWith(picker), onInput);
    expect(onInput.mock.calls).toEqual([['https://x.test/a.svg']]);
  });

  it('writes nothing when the picker is cancelled', async () => {
    const onInput = vi.fn();
    await pickInto(
      editorWith(async () => ({ outcome: PICK_OUTCOME.cancelled })),
      onInput,
    );
    expect(onInput).not.toHaveBeenCalled();
  });

  it('writes nothing and does not throw when the picker rejects', async () => {
    const onInput = vi.fn();
    const picker = async () => {
      throw new Error('picker broke');
    };
    await expect(pickInto(editorWith(picker), onInput)).resolves.toBeUndefined();
    expect(onInput).not.toHaveBeenCalled();
  });

  it('writes nothing for a chosen answer without a string source', async () => {
    const onInput = vi.fn();
    await pickInto(
      editorWith(async () => ({ outcome: PICK_OUTCOME.chosen })),
      onInput,
    );
    expect(onInput).not.toHaveBeenCalled();
  });

  it('does nothing for an editor without a picker', async () => {
    const onInput = vi.fn();
    await pickInto(editorWith(null), onInput);
    expect(onInput).not.toHaveBeenCalled();
  });
});

describe('kindOf', () => {
  it.each([
    [['image/png', 'image/jpeg'], 'image'],
    [['image/*'], 'image'],
    [['audio/mpeg'], 'audio'],
    [['video/*', 'video/mp4'], 'video'],
    [['application/pdf', 'text/plain'], 'document'],
    [['application/*'], 'document'],
    [['image/*', 'application/pdf'], null],
    [['image/*', 'audio/*'], null],
    [[], null],
    [undefined, null],
  ])('%j is %j', (accept, kind) => {
    expect(kindOf(accept)).toBe(kind);
  });
});

describe('pickInto tells the picker what the field accepts', () => {
  it('passes the accepted types, the kind and the pointer as one object', async () => {
    const picker = vi.fn(async () => ({ outcome: PICK_OUTCOME.cancelled }));
    await pickInto(editorWith(picker), vi.fn(), { accept: ['image/*'], pointer: '/cards/0/image' });
    expect(picker.mock.calls).toEqual([[{ accept: ['image/*'], kind: 'image', pointer: '/cards/0/image' }]]);
  });

  it('passes an empty list and a null kind when the field declares nothing', async () => {
    const picker = vi.fn(async () => ({ outcome: PICK_OUTCOME.cancelled }));
    await pickInto(editorWith(picker), vi.fn(), { pointer: '/image' });
    await pickInto(editorWith(picker), vi.fn());
    expect(picker.mock.calls).toEqual([
      [{ accept: [], kind: null, pointer: '/image' }],
      [{ accept: [], kind: null, pointer: '' }],
    ]);
  });

  it('hands the picker a copy it can change without changing the field', async () => {
    const accept = ['image/*'];
    const picker = vi.fn(async (request) => {
      request.accept.push('audio/*');
      return { outcome: PICK_OUTCOME.cancelled };
    });
    await pickInto(editorWith(picker), vi.fn(), { accept, pointer: '/image' });
    expect(accept).toEqual(['image/*']);
  });
});
