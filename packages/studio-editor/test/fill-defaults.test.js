// FORM-068: a required field that is absent and names a default gets it, and nothing else changes.

import { describe, expect, it } from 'vitest';
import { fillDefaults } from '../src/fill-defaults.js';

const object = (properties, required = Object.keys(properties)) => ({ type: 'object', required, properties });

describe('fillDefaults', () => {
  it('writes a required, absent field that has a default, and only that', () => {
    const schema = object(
      { kind: { default: 'youtube' }, title: {}, look: { default: 'plain' } },
      ['kind', 'title'],
    );
    expect(fillDefaults({}, schema)).toEqual({ kind: 'youtube' });
  });

  it.each([[null], [false], [0], ['']])('leaves %j alone: it is a value', (value) => {
    expect(fillDefaults({ a: value }, object({ a: { default: 'x' } }))).toEqual({ a: value });
  });

  it('fills a default that is itself false', () => {
    expect(fillDefaults({}, object({ a: { default: false } }))).toEqual({ a: false });
  });

  it('answers with the very value it was given when there is nothing to fill', () => {
    const config = { list: [{ a: 1 }] };
    expect(fillDefaults(config, object({ list: { items: object({ a: { default: 2 } }) } }))).toBe(config);
  });

  it('never writes into what it was given, and hands out its own copy of the default', () => {
    const schema = object({ list: { default: [{ n: 1 }] } });
    const config = {};
    const filled = fillDefaults(config, schema);
    filled.list[0].n = 2;
    expect(config).toEqual({});
    expect(schema.properties.list.default).toEqual([{ n: 1 }]);
  });

  it('looks inside groups and list items that exist, and creates neither', () => {
    const item = object({ kind: { default: 'a' } });
    const schema = object({ group: item, other: item, list: { items: item }, pair: { prefixItems: [item], items: {} } });
    expect(fillDefaults({ group: {}, list: [{}, { kind: 'b' }], pair: [{}, {}] }, schema)).toEqual({
      group: { kind: 'a' },
      list: [{ kind: 'a' }, { kind: 'b' }],
      pair: [{ kind: 'a' }, {}],
    });
  });

  it('reads a default through $ref, and one beside the $ref first', () => {
    const schema = {
      ...object({ a: { $ref: '#/$defs/k' }, b: { $ref: '#/$defs/k', default: 'mine' } }),
      $defs: { k: { default: 'shared' } },
    };
    expect(fillDefaults({}, schema)).toEqual({ a: 'shared', b: 'mine' });
  });

  it('reads a default from any link of a $ref chain, as the install check does', () => {
    const schema = {
      ...object({ a: { $ref: '#/$defs/a' }, loop: { $ref: '#/$defs/loop' } }),
      $defs: { a: { $ref: '#/$defs/b', default: false }, b: { type: 'boolean' }, loop: { $ref: '#/$defs/loop' } },
    };
    expect(fillDefaults({}, schema)).toEqual({ a: false });
  });

  it('fills inside a default it wrote, and ends on a schema that holds itself', () => {
    const schema = object({ child: { $ref: '#', default: {} }, n: { default: 1 } });
    const filled = fillDefaults({}, schema);
    expect(filled.n).toBe(1);
    expect(filled.child).toMatchObject({ n: 1 });
    expect(JSON.stringify(filled).length).toBeLessThan(100);
  });

  it('fills the value at a pointer', () => {
    const schema = { ...object({ 'a/b': { items: { $ref: '#/$defs/i' } } }), $defs: { i: object({ k: { default: 1 } }) } };
    expect(fillDefaults({}, schema, '/a~1b/3')).toEqual({ k: 1 });
    expect(fillDefaults({}, schema, '/nowhere/3')).toEqual({});
  });

  it('treats a name from Object.prototype as data', () => {
    const properties = JSON.parse('{"__proto__": {"default": {"bad": true}}, "constructor": {"default": "c"}}');
    const filled = fillDefaults({}, { type: 'object', required: ['__proto__', 'constructor'], properties });
    expect(Object.getPrototypeOf(filled)).toBe(Object.prototype);
    expect(Object.hasOwn(filled, '__proto__')).toBe(true);
    expect(filled.constructor).toBe('c');
  });

  it.each([[null], ['text'], [[]], [undefined]])('hands %j back when the schema wants an object', (value) => {
    expect(fillDefaults(value, object({ a: { default: 1 } }))).toEqual(value);
  });
});
