// The slot field (FORM-056, FORM-057) against a fake slot host: what it offers when empty, what
// Add and Remove write, how a container child opens instead of rendering inline, and the plain
// notice a form with no host shows.

import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-vue';
import { defineComponent, h, nextTick, reactive } from 'vue';
import { FormRoot } from '../src/components.js';
import { provideSlotHost } from '../src/slot-host.js';

const schema = () => ({
  configVersion: 2,
  type: 'object',
  properties: {
    feature: {
      type: 'string',
      'x-grout': { field: 'slot', label: 'w.feature', accept: ['@webnubs/widget-mcq'], containers: false },
    },
  },
});

const TYPES = [
  { module: 'mcq', name: 'Multiple choice', package: '@webnubs/widget-mcq', container: false },
  { module: 'stepper', name: 'Stepper', package: '@webnubs/widget-container', container: true },
];

function fakeHost(children = {}) {
  const made = reactive({ ...children });
  const host = {
    typesFor: vi.fn(({ accept, containers }) =>
      TYPES.filter((t) => (accept.length === 0 || accept.includes(t.package)) && (containers || !t.container)),
    ),
    describe: (slotId) => made[slotId] ?? null,
    create: vi.fn(async (pointer, module) => {
      const slotId = `s-${module}`;
      made[slotId] = { label: '', name: TYPES.find((t) => t.module === module).name, container: module === 'stepper' };
      return slotId;
    }),
    clear: vi.fn((slotId) => delete made[slotId]),
    open: vi.fn(),
    component: defineComponent({
      props: { slotId: String },
      setup: (props) => () => h('p', { class: 'inline-child' }, `settings of ${props.slotId}`),
    }),
  };
  return host;
}

function mount(config, host) {
  const changes = [];
  const Harness = defineComponent({
    setup() {
      if (host) provideSlotHost(host);
      return () => h(FormRoot, { formSchema: schema(), config, ready: true, onChange: (c) => changes.push(c) });
    },
  });
  render(Harness);
  return { changes };
}

const settle = async () => {
  await nextTick();
  await nextTick();
  await new Promise((resolve) => setTimeout(resolve, 0));
};

describe('the slot field', () => {
  it('offers only the widgets the field accepts, and no container when containers is false', async () => {
    const host = fakeHost();
    mount({}, host);
    await settle();
    expect(host.typesFor).toHaveBeenCalledWith({ accept: ['@webnubs/widget-mcq'], containers: false });
    const options = [...document.querySelectorAll('.wn-slot__select option')].map((o) => o.textContent);
    expect(options.slice(1)).toEqual(['Multiple choice']);
  });

  it('Add asks the host to create the child and writes the slot id it returns', async () => {
    const host = fakeHost();
    const { changes } = mount({}, host);
    await settle();
    const select = document.querySelector('.wn-slot__select');
    select.value = 'mcq';
    select.dispatchEvent(new Event('change'));
    await settle();
    document.querySelector('.wn-slot__choose button').click();
    await settle();
    expect(host.create).toHaveBeenCalledWith('/feature', 'mcq');
    expect(changes.at(-1)).toMatchObject({ pointer: '/feature', value: 's-mcq' });
    expect(document.querySelector('.inline-child').textContent).toBe('settings of s-mcq');
  });

  it('Add of a widget that cannot be loaded says so on the slot, naming the widget, and writes nothing', async () => {
    const host = fakeHost();
    host.create = vi.fn(async () => '');
    const { changes } = mount({}, host);
    await settle();
    const select = document.querySelector('.wn-slot__select');
    select.value = 'mcq';
    select.dispatchEvent(new Event('change'));
    await settle();
    document.querySelector('.wn-slot__choose button').click();
    await settle();
    expect(changes.some((c) => c.pointer === '/feature' && c.value !== '')).toBe(false);
    const note = document.querySelector('.wn-slot__failed');
    expect(note.getAttribute('role')).toBe('alert');
    expect(note.textContent).toBe('Multiple choice could not be loaded, so it was not added. Try again, or choose another widget.');
  });

  it('Remove asks first, then clears the child and empties the field', async () => {
    const host = fakeHost({ 's-1': { label: 'Quiz', name: 'Multiple choice', container: false } });
    const { changes } = mount({ feature: 's-1' }, host);
    await settle();
    const remove = [...document.querySelectorAll('.wn-slot button')].find((b) => b.textContent.trim() === 'Remove');
    remove.click();
    await settle();
    expect(host.clear).not.toHaveBeenCalled();
    const confirm = [...document.querySelectorAll('.wn-slot button')].find((b) => b.textContent.trim() === 'Remove it');
    confirm.click();
    await settle();
    expect(host.clear).toHaveBeenCalledWith('s-1');
    expect(changes.at(-1)).toMatchObject({ pointer: '/feature', value: '' });
  });

  it('a container child opens a level down instead of rendering inline', async () => {
    const host = fakeHost({ 's-2': { label: 'Mini quiz', name: 'Stepper', container: true } });
    mount({ feature: 's-2' }, host);
    await settle();
    expect(document.querySelector('.inline-child')).toBeNull();
    const open = [...document.querySelectorAll('.wn-slot button')].find((b) => b.textContent.includes('Open'));
    expect(open.textContent.trim()).toBe('Open Mini quiz');
    open.click();
    expect(host.open).toHaveBeenCalledWith('s-2');
  });

  it('with no slot host, shows a labelled notice and no control', async () => {
    mount({}, null);
    await settle();
    const slot = document.querySelector('.wn-slot');
    expect(slot.textContent).toContain('edited where the whole content is open');
    expect(slot.querySelector('select, input, button')).toBeNull();
  });
});
