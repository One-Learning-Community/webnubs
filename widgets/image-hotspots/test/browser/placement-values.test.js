// The placement control's number inputs, and what it does with values it cannot use.
import { afterEach, describe, expect, it } from 'vitest';

import { MISSING_IMAGE } from './fixture.js';
import { box, configWith, frames, input, legal, mountField, type } from './placement-fixture.js';

const mounted = [];
const mount = async (options) => {
  const result = await mountField(options);
  mounted.push(result.frame);
  return result;
};

afterEach(() => {
  for (const frame of mounted.splice(0)) frame.remove();
});

const NAMES = ['x', 'y', 'width', 'height', 'rounding'];
const shown = (root) => Object.fromEntries(NAMES.map((name) => [name, input(root, name).value]));

describe('the number inputs', () => {
  it('are five labelled inputs showing the value', async () => {
    const { root } = await mount({ value: box({ rounding: 12.5 }) });
    expect(shown(root)).toEqual({ x: '20', y: '20', width: '30', height: '40', rounding: '12.5' });
    for (const name of NAMES) {
      const node = input(root, name);
      expect(node.type).toBe('number');
      expect(node.labels[0].textContent.trim().length).toBeGreaterThan(2);
    }
  });

  it('report the whole placement when one number changes', async () => {
    const { root, reported } = await mount({ value: box() });
    await type(root, 'x', '35');
    expect(reported).toEqual([box({ x: 35 })]);
  });

  it('keep the box inside the image', async () => {
    const { root, reported } = await mount({ value: box() });
    await type(root, 'x', '90');
    expect(reported.at(-1)).toEqual(box({ x: 70 }));
    await type(root, 'width', '150');
    expect(reported.at(-1)).toMatchObject({ x: 0, width: 100 });
    await type(root, 'rounding', '80');
    expect(reported.at(-1).rounding).toBe(50);
    expect(reported.every(legal)).toBe(true);
  });

  it('report nothing for an empty or unfinished number, and put the last good one back on blur', async () => {
    const { root, reported } = await mount({ value: box() });
    const node = await type(root, 'width', '');
    expect(reported).toEqual([]);
    node.dispatchEvent(new Event('blur'));
    await frames(1);
    expect(node.value).toBe('30');
  });

  it('show a value the host pushed in from elsewhere', async () => {
    const { field, root, reported } = await mount({ value: box() });
    field.value = box({ x: 1, y: 2, width: 3, height: 4, rounding: 5 });
    await frames(1);
    expect(shown(root)).toEqual({ x: '1', y: '2', width: '3', height: '4', rounding: '5' });
    expect(reported).toEqual([]);
  });

  it('keep showing what was typed when the host does not take the value', async () => {
    const { root, reported } = await mount({ value: box(), echo: false });
    const node = await type(root, 'y', '33');
    expect(reported).toHaveLength(1);
    expect(node.value).toBe('33');
  });

  it('focus the first input when the host calls focus()', async () => {
    const { field, root } = await mount({ value: box() });
    field.focus();
    expect(root.activeElement).toBe(input(root, 'x'));
  });
});

describe('a value it cannot use', () => {
  const odd = {
    nothing: undefined,
    null: null,
    'a string': '10 20 30 40',
    'a list': [1, 2, 3, 4, 5],
    'a partial box': { x: 5, y: 6 },
    'numbers written as text': { x: '5', y: '6', width: '7', height: '8', rounding: '0' },
    'a box with no size': box({ width: 0 }),
    'not numbers': { x: Number.NaN, y: Infinity, width: null, height: {}, rounding: [] },
  };
  for (const [name, value] of Object.entries(odd)) {
    it(`is shown without a box and without reporting anything: ${name}`, async () => {
      const { root, reported } = await mount({ value });
      expect(root.querySelector('.box')).toBeNull();
      expect(reported).toEqual([]);
      expect(NAMES.map((member) => input(root, member))).not.toContain(null);
    });
  }

  it('shows the numbers that are usable and leaves the rest blank', async () => {
    const { root } = await mount({ value: { x: 5, y: 6, width: 'wide' } });
    expect(shown(root)).toEqual({ x: '5', y: '6', width: '', height: '', rounding: '' });
  });

  it('reports a whole, legal placement from the first number typed', async () => {
    const { root, reported } = await mount({ value: undefined });
    await type(root, 'x', '10');
    expect(reported).toEqual([{ x: 10, y: 0, width: 20, height: 20, rounding: 0 }]);
  });

  it('keeps the usable numbers when one is typed', async () => {
    const { root, reported } = await mount({ value: { x: 5, y: 6 } });
    await type(root, 'width', '50');
    expect(reported).toEqual([{ x: 5, y: 6, width: 50, height: 20, rounding: 0 }]);
  });
});

describe('the image', () => {
  it('says to choose one when the config has none, and offers only the numbers', async () => {
    for (const config of [
      configWith([box()], { image: undefined }),
      configWith([box()], { image: '' }),
      undefined,
      null,
      'config',
    ]) {
      const { root } = await mount({ value: box(), config });
      expect(root.querySelector('.canvas').hidden).toBe(true);
      expect(root.querySelector('.hint').textContent).toMatch(/choose an image/i);
      expect(input(root, 'x')).not.toBeNull();
    }
  });

  it('will not load an address that is not http or https', async () => {
    const { root } = await mount({
      value: box(),
      config: configWith([box()], { image: 'data:image/svg+xml,<svg/>' }),
    });
    expect(root.querySelector('.canvas').hidden).toBe(true);
  });

  it('says so when the image does not load, and offers only the numbers', async () => {
    const { root, reported } = await mount({
      value: box(),
      config: configWith([box()], { image: MISSING_IMAGE }),
    });
    expect(root.querySelector('.canvas').hidden).toBe(true);
    expect(root.querySelector('.hint').textContent).toMatch(/could not be loaded/i);
    await type(root, 'x', '40');
    expect(reported).toEqual([box({ x: 40 })]);
  });

  it('shows the image when one arrives later', async () => {
    const { field, root } = await mount({
      value: box(),
      config: configWith([box()], { image: undefined }),
    });
    field.config = configWith([box()]);
    await new Promise((resolve) =>
      root.querySelector('img').addEventListener('load', resolve, { once: true }),
    );
    await frames();
    expect(root.querySelector('.canvas').hidden).toBe(false);
    expect(root.querySelector('.box')).not.toBeNull();
  });

  it('draws this region’s box where its numbers say', async () => {
    const { root } = await mount({ value: box() });
    const canvas = root.querySelector('.canvas').getBoundingClientRect();
    const drawn = root.querySelector('.box').getBoundingClientRect();
    expect(drawn.left - canvas.left).toBeCloseTo(canvas.width * 0.2, 0);
    expect(drawn.top - canvas.top).toBeCloseTo(canvas.height * 0.2, 0);
    expect(drawn.width).toBeCloseTo(canvas.width * 0.3, 0);
    expect(drawn.height).toBeCloseTo(canvas.height * 0.4, 0);
  });

  it('draws the other regions faintly, and not this one twice', async () => {
    const config = configWith([box({ x: 0 }), box(), box({ x: 60 }), 'not a box']);
    const { root } = await mount({ value: box(), config, path: '/regions/1/placement' });
    const others = [...root.querySelectorAll('.other')];
    expect(others.map((node) => node.textContent.trim())).toEqual(['1', '3']);
    expect(root.querySelectorAll('.box')).toHaveLength(1);
  });
});

describe('properties set before the element is defined', () => {
  it('are taken up when it is defined', async () => {
    const tag = `webnubs-image-hotspots-placement-late-${Date.now()}`;
    const field = document.createElement(tag);
    field.value = box();
    field.config = configWith([box()]);
    field.path = '/regions/0/placement';
    field.label = 'Where';
    document.body.append(field);
    const { customFields } = await import('../../src/authoring/index.js');
    customElements.define(tag, class extends customFields['webnubs-image-hotspots-placement'] {});
    await frames();
    expect(input(field.shadowRoot, 'x').value).toBe('20');
    expect(field.value).toEqual(box());
    field.value = box({ x: 5 });
    expect(input(field.shadowRoot, 'x').value).toBe('5');
    field.remove();
  });
});

describe('what it leaves to the host', () => {
  it('draws no label, description or error of the field', async () => {
    const { field, root } = await mount({ value: box(), label: 'LABEL-TEXT' });
    field.description = 'DESCRIPTION-TEXT';
    field.errorMessage = 'ERROR-TEXT';
    field.invalid = true;
    field.required = true;
    await frames(1);
    expect(root.textContent).not.toMatch(/LABEL-TEXT|DESCRIPTION-TEXT|ERROR-TEXT/);
  });

  it('lets no event but its own out', async () => {
    const { root, others, reported } = await mount({ value: box() });
    const node = await type(root, 'x', '30');
    node.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    expect(reported).toHaveLength(1);
    expect(others.filter((name) => name === 'input' || name === 'change')).toEqual([]);
  });

  it('never changes the config or the value it was given', async () => {
    const value = Object.freeze(box());
    const config = configWith([value, box({ x: 60 })]);
    const before = JSON.stringify(config);
    const { root } = await mount({ value, config });
    await type(root, 'x', '44');
    expect(JSON.stringify(config)).toBe(before);
    expect(value).toEqual(box());
  });

  it('opens no connection and reads no preference', async () => {
    const source = await (
      await fetch(new URL('../../src/authoring/placement.js', import.meta.url))
    ).text();
    expect(source).not.toMatch(
      /fetch\(|XMLHttpRequest|WebSocket|matchMedia|navigator\.|localStorage|customElements\.define/,
    );
  });
});
