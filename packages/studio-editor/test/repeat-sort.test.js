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
