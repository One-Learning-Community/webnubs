// The built-in asset field's pick button, as logic: what it does with each answer an
// embedder's picker can give. The component only wires a click to `pickInto`.
import { describe, expect, it, vi } from 'vitest';
import { PICK_OUTCOME } from '../src/authoring/services.js';
import { canPick, pickInto } from '../src/fields/asset-pick.js';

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
