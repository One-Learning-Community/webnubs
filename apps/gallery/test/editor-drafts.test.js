import { describe, expect, it } from 'vitest';

import { createDraftStore, DRAFT_PREFIX } from '../src/editor/drafts.js';
import mcqSchema from '../../../widgets/mcq/form-schema.json';
import flashcardSchema from '../../../widgets/flashcard/form-schema.json';

/** A Storage stand-in: the five members drafts use, over a Map. */
function memoryStorage() {
  const map = new Map();
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

const throwing = {
  getItem() {
    throw new Error('SecurityError');
  },
  setItem() {
    throw new Error('QuotaExceededError');
  },
  removeItem() {
    throw new Error('SecurityError');
  },
};

const KEY = `${DRAFT_PREFIX}mcq`;

describe('createDraftStore', () => {
  it('keys drafts per widget', () => {
    expect(KEY).toBe('webnubs-editor:draft:mcq');
  });

  it('reads back what it wrote', () => {
    const store = createDraftStore(memoryStorage());
    store.write('mcq', { stem: 'Hello' }, { configVersion: 1 });
    expect(store.read('mcq', mcqSchema)).toEqual({ config: { stem: 'Hello' } });
  });

  it('reads nothing when there is no draft', () => {
    expect(createDraftStore(memoryStorage()).read('mcq', mcqSchema)).toBeNull();
  });

  it('clears a draft', () => {
    const storage = memoryStorage();
    const store = createDraftStore(storage);
    store.write('mcq', { stem: 'Hello' }, { configVersion: 1 });
    store.clear('mcq');
    expect(storage.map.has(KEY)).toBe(false);
  });

  it('reads nothing, and writes and clears without throwing, when storage throws', () => {
    const store = createDraftStore(throwing);
    expect(store.read('mcq', mcqSchema)).toBeNull();
    expect(() => store.write('mcq', {})).not.toThrow();
    expect(() => store.clear('mcq')).not.toThrow();
  });

  it('works when there is no storage at all', () => {
    const store = createDraftStore(undefined);
    expect(store.read('mcq', mcqSchema)).toBeNull();
    expect(() => store.write('mcq', {})).not.toThrow();
  });

  it('discards and clears a draft that does not parse', () => {
    const storage = memoryStorage();
    storage.setItem(KEY, '{not json');
    expect(createDraftStore(storage).read('mcq', mcqSchema)).toEqual({ discarded: true });
    expect(storage.map.has(KEY)).toBe(false);
  });

  it('discards a draft of another storage version', () => {
    const storage = memoryStorage();
    storage.setItem(KEY, JSON.stringify({ v: 2, config: {} }));
    expect(createDraftStore(storage).read('mcq', mcqSchema)).toEqual({ discarded: true });
  });

  it('discards a draft whose config is not an object', () => {
    const storage = memoryStorage();
    storage.setItem(KEY, JSON.stringify({ v: 1, configVersion: 1, config: [1] }));
    expect(createDraftStore(storage).read('mcq', mcqSchema)).toEqual({ discarded: true });
  });

  it('discards a draft with a key the schema does not have', () => {
    const storage = memoryStorage();
    storage.setItem(
      KEY,
      JSON.stringify({ v: 1, configVersion: 1, config: { stem: 'Hi', bogus: 1 } }),
    );
    expect(createDraftStore(storage).read('mcq', mcqSchema)).toEqual({ discarded: true });
    expect(storage.map.has(KEY)).toBe(false);
  });

  it('discards a draft with an unknown key inside a repeated item', () => {
    const storage = memoryStorage();
    const config = { cards: [{ id: 'a', front: 'x', back: 'y', colour: 'red' }] };
    storage.setItem(
      'webnubs-editor:draft:flashcard',
      JSON.stringify({ v: 1, configVersion: 1, config }),
    );
    expect(createDraftStore(storage).read('flashcard', flashcardSchema)).toEqual({
      discarded: true,
    });
  });

  it('loads a draft that is only incomplete', () => {
    const storage = memoryStorage();
    const config = { cards: [{ id: 'a', front: 'x', back: '', image: 'https://x.test/a.svg' }] };
    storage.setItem(
      'webnubs-editor:draft:flashcard',
      JSON.stringify({ v: 1, configVersion: 1, config }),
    );
    expect(createDraftStore(storage).read('flashcard', flashcardSchema)).toEqual({ config });
  });
});

describe('what a draft started from', () => {
  it('is kept with the draft', () => {
    const store = createDraftStore(memoryStorage());
    store.write('mcq', { stem: 'Hello' }, { from: 'mcq/fresh', configVersion: 1 });
    expect(store.read('mcq', mcqSchema)).toEqual({ config: { stem: 'Hello' }, from: 'mcq/fresh' });
  });
});

describe('a draft written against another revision of the schema', () => {
  it('is set aside when its config revision differs', () => {
    const storage = memoryStorage();
    storage.setItem(KEY, JSON.stringify({ v: 1, configVersion: 0, config: { stem: 'Hi' } }));
    expect(createDraftStore(storage).read('mcq', mcqSchema)).toEqual({ discarded: true });
  });

  it('is set aside when it records no config revision', () => {
    const storage = memoryStorage();
    storage.setItem(KEY, JSON.stringify({ v: 1, config: { stem: 'Hi' } }));
    expect(createDraftStore(storage).read('mcq', mcqSchema)).toEqual({ discarded: true });
  });

  it('is set aside when a value has the wrong type', () => {
    const storage = memoryStorage();
    storage.setItem(
      'webnubs-editor:draft:flashcard',
      JSON.stringify({ v: 1, configVersion: 1, config: { cards: 'x' } }),
    );
    expect(createDraftStore(storage).read('flashcard', flashcardSchema)).toEqual({
      discarded: true,
    });
  });

  it('records the revision it was written against', () => {
    const storage = memoryStorage();
    createDraftStore(storage).write('mcq', { stem: 'Hi' }, { from: 'blank', configVersion: 1 });
    expect(JSON.parse(storage.map.get(KEY))).toEqual({
      v: 1,
      configVersion: 1,
      from: 'blank',
      config: { stem: 'Hi' },
    });
  });
});
