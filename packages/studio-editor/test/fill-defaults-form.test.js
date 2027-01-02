// FORM-068 in the form: what Add, Remove and a group's first value do with a required default.

import { expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-vue';
import { nextTick } from 'vue';
import { FormRoot } from '../src/components.js';

const field = (kind, order, rest = {}) => ({ 'x-grout': { field: kind, label: `t.${order}`, order }, ...rest });
const members = {
  name: field('string', 10, { type: 'string' }),
  kind: field('enum', 20, { type: 'string', enum: ['a', 'b'], default: 'a' }),
  size: field('number', 30, { type: 'number' }),
};
const track = { type: 'object', required: ['kind'], properties: { src: field('url', 10, { type: 'string' }), lang: field('string', 15, { type: 'string' }), kind: members.kind } };
const schema = () => ({
  type: 'object',
  properties: {
    list: field('repeat', 10, { type: 'array', items: { ...field('group', 1), type: 'object', required: ['kind'], properties: members } }),
    credit: field('group', 20, { type: 'object', required: ['kind'], properties: members }),
    photo: field('asset-ref', 30, {
      type: 'object',
      required: ['src', 'alt'],
      properties: {
        src: field('url', 10, { type: 'string' }),
        alt: field('string', 20, { type: 'string', default: 'Photo' }),
        tracks: field('repeat', 30, { type: 'array', items: { ...field('group', 1), ...track } }),
      },
    }),
    outer: field('group', 40, {
      type: 'object',
      required: ['kind'],
      properties: {
        kind: members.kind,
        rows: field('repeat', 30, { type: 'array', items: { ...field('group', 1), type: 'object', required: ['kind'], properties: members } }),
      },
    }),
  },
});

function mount(config = {}, props = {}) {
  const seen = [];
  render(FormRoot, { props: { formSchema: schema(), config, ready: true, onContent: (c) => seen.push(c), ...props } });
  return seen;
}
const control = (pointer) => document.querySelector(`[data-wn-pointer="${pointer}"] .wn-control`);
const change = async (element, value, type) => {
  element.value = value;
  element.dispatchEvent(new Event(type, { bubbles: true }));
  await nextTick();
};
const press = async (selector) => {
  document.querySelector(selector).click();
  await nextTick();
};

it('a new item starts with its required default, shown in its control', async () => {
  const seen = mount();
  await press('.wn-repeat__add');
  expect(seen.at(-1)).toEqual({ list: [{ kind: 'a' }] });
  expect(document.querySelector('.wn-repeat select').value).toBe('0');
});

it('an item still as it started is removed without a question, and a changed one is not', async () => {
  const seen = mount();
  const remove = () => [...document.querySelectorAll('.wn-repeat button')].find((b) => b.classList.contains('wn-repeat__remove'));
  await press('.wn-repeat__add');
  remove().click();
  await nextTick();
  expect(seen.at(-1)).toEqual({ list: [] });

  await press('.wn-repeat__add');
  await change(document.querySelector('.wn-repeat select'), '1', 'change');
  remove().click();
  await nextTick();
  expect(seen.at(-1)).toEqual({ list: [{ kind: 'b' }] });
});

it('the first value in a group brings the group’s required default with it', async () => {
  const seen = mount();
  await change(control('/credit/name'), 'Ada', 'input');
  expect(seen.at(-1)).toEqual({ credit: { name: 'Ada', kind: 'a' } });
  expect(control('/credit/kind').value).toBe('0');
  await change(control('/credit/name'), 'Ada L', 'input');
  expect(seen.at(-1)).toEqual({ credit: { name: 'Ada L', kind: 'a' } });
});

it('a default the author clears stays cleared', async () => {
  const seen = mount({ credit: { name: 'Ada', kind: 'a' } });
  await change(control('/credit/kind'), '', 'change');
  await change(control('/credit/name'), 'Bo', 'input');
  expect(seen.at(-1)).toEqual({ credit: { name: 'Bo' } });
});

it('filling a field takes away the error it had while empty', async () => {
  const verdict = (pointer, value) => (pointer === '/credit/kind' && value === undefined ? 'This is required.' : null);
  mount({}, { validateField: verdict });
  control('/credit/kind').focus();
  control('/credit/kind').blur();
  await nextTick();
  expect(control('/credit/kind').getAttribute('aria-invalid')).toBe('true');
  await change(control('/credit/name'), 'Ada', 'input');
  expect(control('/credit/kind').value).toBe('0');
  expect(control('/credit/kind').getAttribute('aria-invalid')).toBeNull();
});

it('a group is told once, whole, when its first value creates it', async () => {
  const changes = [];
  mount({}, { onChange: (c) => changes.push(c) });
  await change(control('/credit/name'), 'Ada', 'input');
  expect(changes).toEqual([{ pointer: '/credit', value: { name: 'Ada', kind: 'a' } }]);
});

it('a number that starts with a minus sign still brings the defaults', async () => {
  const seen = mount();
  await userEvent.type(control('/credit/size'), '-5');
  expect(seen.at(-1)).toEqual({ credit: { size: -5, kind: 'a' } });
});

it('a stored null is no group: the first value replaces it, defaults included', async () => {
  const seen = mount({ credit: null });
  await change(control('/credit/name'), 'Ada', 'input');
  expect(seen.at(-1)).toEqual({ credit: { name: 'Ada', kind: 'a' } });
});

it('a list added inside an absent group brings the group’s defaults and its own', async () => {
  const seen = mount();
  await press('[data-wn-pointer="/outer"] .wn-repeat__add');
  expect(seen.at(-1)).toEqual({ outer: { rows: [{ kind: 'a' }], kind: 'a' } });
});

it('a chosen asset gets the defaults it came without, its tracks included', async () => {
  const src = 'https://media.example.org/a.mp4';
  const pickAsset = async () => ({ outcome: 'chosen', asset: { src, tracks: [{ src: 'https://media.example.org/a.vtt', lang: 'en' }] } });
  const seen = mount({}, { pickAsset });
  await press('[data-wn-pointer="/photo/src"] button');
  await expect.poll(() => seen.at(-1)).toEqual({
    photo: { src, tracks: [{ src: 'https://media.example.org/a.vtt', lang: 'en', kind: 'a' }], alt: 'Photo' },
  });
});

it('an optional asset whose address is taken out again goes, defaults and all', async () => {
  const seen = mount();
  const src = control('/photo/src');
  await userEvent.type(src, 'x');
  expect(seen.at(-1)).toEqual({ photo: { src: 'x', alt: 'Photo' } });
  await userEvent.clear(src);
  control('/credit/name').focus();
  await nextTick();
  expect(seen.at(-1)).toEqual({});
});
