// A repeat with x-grout.sortBy (FORM-059): kept in order of one item property, with no grip to
// reorder by hand, re-sorted when focus leaves the list.

import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-vue';
import { defineComponent, h, nextTick } from 'vue';
import { FormRoot } from '../src/components.js';

const schema = () => ({
  configVersion: 1,
  type: 'object',
  properties: {
    stops: {
      type: 'array',
      'x-grout': { field: 'repeat', label: 'w.stops', sortBy: 'at' },
      items: {
        type: 'object',
        properties: {
          at: { type: 'integer', 'x-grout': { field: 'number', label: 'w.at' } },
          name: { type: 'string', 'x-grout': { field: 'string', label: 'w.name' } },
        },
      },
    },
  },
});

function mount(config) {
  const changes = [];
  const Harness = defineComponent({
    setup: () => () =>
      h('div', [
        h(FormRoot, { formSchema: schema(), config, ready: true, onChange: (c) => changes.push(c) }),
        h('button', { id: 'outside' }, 'outside'),
      ]),
  });
  render(Harness);
  return { changes };
}

const settle = async () => {
  await nextTick();
  await nextTick();
};

describe('a sorted repeat', () => {
  it('shows no grip', async () => {
    mount({ stops: [{ at: 10, name: 'a' }] });
    await settle();
    expect(document.querySelector('.wn-repeat__grip')).toBeNull();
  });

  it('sorts a stored list that is out of order when it opens', async () => {
    const { changes } = mount({ stops: [{ at: 90, name: 'late' }, { at: 30, name: 'early' }] });
    await settle();
    expect(changes.at(-1).value.map((s) => s.name)).toEqual(['early', 'late']);
  });

  it('moves an item to its place when focus leaves the list after its time changed', async () => {
    const { changes } = mount({ stops: [{ at: 30, name: 'a' }, { at: 90, name: 'b' }] });
    await settle();
    const inputs = [...document.querySelectorAll('.wn-repeat input[type="number"]')];
    inputs[1].focus();
    inputs[1].value = '10';
    inputs[1].dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    document.getElementById('outside').focus();
    await settle();
    const last = changes.filter((c) => c.pointer === '/stops').at(-1);
    expect(last.value.map((s) => s.name)).toEqual(['b', 'a']);
    expect(last.value.map((s) => s.at)).toEqual([10, 30]);
  });

  it('puts items without a time last, keeping their order', async () => {
    const { changes } = mount({ stops: [{ name: 'x' }, { at: 5, name: 'y' }, { name: 'z' }] });
    await settle();
    expect(changes.at(-1).value.map((s) => s.name)).toEqual(['y', 'x', 'z']);
  });
});

/** Replay the form's changes onto a copy of the config, as a host would. */
function replay(config, changes) {
  const state = structuredClone(config);
  for (const { pointer, value } of changes) {
    const keys = pointer.split('/').slice(1);
    let target = state;
    for (const key of keys.slice(0, -1)) target = target[key];
    target[keys.at(-1)] = structuredClone(value);
  }
  return state;
}

describe('a sorted repeat holding slot fields', () => {
  // A child is made asynchronously. Clicking Add replaces the Add button, so focus leaves the
  // list while the child is still being made; a re-sort then would land the new slot id on
  // whichever item moved into the old position, and the item there would lose its child.
  it('does not re-sort while a child is being made, and the new slot lands on its own item', async () => {
    const { provideSlotHost } = await import('../src/slot-host.js');
    let finish = () => {};
    const host = {
      typesFor: () => [{ module: 'mcq', name: 'Multiple choice' }],
      describe: (slotId) => (slotId ? { label: slotId, name: 'Multiple choice', container: false } : null),
      create: () => new Promise((resolve) => (finish = resolve)),
      clear() {},
      open() {},
      component: defineComponent({ setup: () => () => h('span') }),
    };
    const slotSchema = {
      configVersion: 1,
      type: 'object',
      properties: {
        stops: {
          type: 'array',
          'x-grout': { field: 'repeat', label: 'w.stops', sortBy: 'at' },
          items: {
            type: 'object',
            properties: {
              at: { type: 'integer', 'x-grout': { field: 'number', label: 'w.at' } },
              slot: { type: 'string', 'x-grout': { field: 'slot', label: 'w.slot' } },
            },
          },
        },
      },
    };
    const config = { stops: [{ at: 100, slot: 's-a' }] };
    const changes = [];
    const Harness = defineComponent({
      setup() {
        provideSlotHost(host);
        return () =>
          h('div', [
            h(FormRoot, { formSchema: slotSchema, config, ready: true, onChange: (c) => changes.push(c) }),
            h('button', { id: 'outside-slot' }, 'outside'),
          ]);
      },
    });
    render(Harness);
    await settle();
    // The author adds a second item and gives it an earlier time, staying inside the list.
    const addItem = [...document.querySelectorAll('.wn-repeat button')].find((b) => /^\+?\s*Add\s+\S/.test(b.textContent.trim()));
    addItem.focus();
    addItem.click();
    await settle();
    const times = [...document.querySelectorAll('.wn-repeat input[type="number"]')];
    const time = times.at(-1);
    time.focus();
    time.value = '20';
    time.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    const select = [...document.querySelectorAll('.wn-repeat select')].at(-1);
    select.focus();
    select.value = 'mcq';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
    const add = [...document.querySelectorAll('.wn-repeat button')].find((b) => b.textContent.trim() === 'Add');
    add.focus();
    add.click();
    await settle();
    // The Add button is gone while the child is made; focus has left the list.
    document.getElementById('outside-slot').focus();
    await settle();
    finish('s-new');
    await settle();
    await settle();

    const final = replay(config, changes).stops;
    expect(final).toEqual([
      { at: 20, slot: 's-new' },
      { at: 100, slot: 's-a' },
    ]);
  });
});
