// Control identifiers: unique, disjoint between editors, and never label-derived.
//
// THE CASE THIS FILE EXISTS FOR IS THE THIRD ONE. A generator that hashed the label
// would pass a uniqueness test written against a schema whose labels all differ,
// which is every schema anybody writes a fixture for. The failing case is two
// fields whose RESOLVED labels are byte-identical, which is not a pathological
// input: it is what a repeatable group produces, once per item, for every field it
// contains. So the label collision is asserted directly here and again in the
// browser, in `chrome-builtin.test.js`, where the consequence — two label elements
// pointing at one control — is what is actually observable.

import { describe, expect, it } from 'vitest';
import { createFieldIds, descriptionIdFor, errorIdFor } from '../src/field-id.js';

describe('an identifier is unique within one editor', () => {
  it('gives two fields with identical labels different identifiers', () => {
    // The generator never sees a label, which is the point — so the closest this
    // level can get to the case is two fields whose every input is identical.
    const nextId = createFieldIds();

    const first = nextId('/cards/0/term');
    const second = nextId('/cards/0/term');

    expect(first).not.toBe(second);
  });

  it('gives every field of a form a distinct identifier', () => {
    const nextId = createFieldIds();
    // The repeat case: the adapter emits a repeat's children as a TEMPLATE whose
    // pointers restart at the item, so twenty cards ask for `/term` twenty times.
    const ids = Array.from({ length: 40 }, () => nextId('/term'));

    expect(new Set(ids).size).toBe(40);
  });

  it('produces an identifier that is legal in a document and in a selector', () => {
    const nextId = createFieldIds();

    // A pointer carries `/`, and RFC 6901 escaping puts `~0` and `~1` in it.
    const id = nextId('/cards/0/a~1b c');

    expect(id).toMatch(/^[A-Za-z][A-Za-z0-9_-]*$/);
  });

  it('stays unique when the pointer flattens to nothing at all', () => {
    const nextId = createFieldIds();

    // Uniqueness rests on the instance and the counter; the fragment is a
    // readability affordance. Two pointers that flatten to the same empty string
    // must still not collide, which is what this asserts and what a
    // fragment-derived identifier would fail.
    expect(nextId('///')).not.toBe(nextId('~~~'));
    expect(nextId('')).not.toBe(nextId(undefined));
  });
});

describe('two editors on one page produce disjoint identifier sets', () => {
  it('shares no identifier between two generators', () => {
    const first = createFieldIds();
    const second = createFieldIds();

    const a = Array.from({ length: 20 }, () => first('/title'));
    const b = Array.from({ length: 20 }, () => second('/title'));

    // Anti-vacuity: prove both produced something before asserting they overlap in
    // nothing. Two empty sets are disjoint.
    expect(a).toHaveLength(20);
    expect(b).toHaveLength(20);
    expect(a.filter((id) => b.includes(id))).toEqual([]);
  });

  it('does not reset the instance counter between generators', () => {
    // The failure this guards against is a tidy-up: a module counter reset "to keep
    // identifiers short" hands the second editor the first editor's numbers, which
    // is the collision the counter exists to prevent, arriving through the clean-up.
    const first = createFieldIds();
    const second = createFieldIds();

    expect(first('/x')).not.toBe(second('/x'));
  });

  it('honours an explicit discriminator for a caller that needs reproducibility', () => {
    const a = createFieldIds('shot');
    const b = createFieldIds('shot');

    // The same discriminator gives the same sequence, which is what a screenshot
    // comparison needs — and which is also why supplying one to two LIVE editors
    // reintroduces the collision. Both facts are in the module header.
    expect(a('/title')).toBe(b('/title'));
    expect(a('/title')).toContain('shot');
  });
});

describe('the description and error identifiers derive from the control', () => {
  it('derives both, and derives them differently', () => {
    const nextId = createFieldIds();
    const controlId = nextId('/title');

    expect(descriptionIdFor(controlId)).toContain(controlId);
    expect(errorIdFor(controlId)).toContain(controlId);
    expect(descriptionIdFor(controlId)).not.toBe(errorIdFor(controlId));
  });

  it('keeps them unique because the control identifier is', () => {
    const nextId = createFieldIds();
    const ids = [nextId('/term'), nextId('/term')];
    const derived = [...ids.map(descriptionIdFor), ...ids.map(errorIdFor)];

    expect(new Set(derived).size).toBe(4);
  });
});
