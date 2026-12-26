// FORM-061 to FORM-063: a field marked `x-grout.recommended`. The editor says so while the field
// is empty, beside the field and not as an error, and it never stops a publish.
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-vue';
import { defineComponent, h, nextTick } from 'vue';
import { FormRoot } from '../src/components.js';
import { CHROME_EN, fieldMessage } from '../src/index.js';

function schema(overrides = {}) {
  return {
    type: 'object',
    required: ['title'],
    properties: {
      title: { type: 'string', 'x-grout': { field: 'string', label: 'a.title', order: 10 } },
      transcript: {
        type: 'string',
        'x-grout': {
          field: 'markdown',
          label: 'a.transcript',
          order: 20,
          recommended: true,
          ...overrides,
        },
      },
    },
  };
}

function mount(formSchema, config = { title: 'A clip' }) {
  const publish = vi.fn(() => ({ published: true }));
  // The real per-field check, wired the way an embedder wires it: an absent optional value is
  // not an error, an absent required one is.
  const seam = (pointer, value) => {
    const key = pointer.slice(1);
    return fieldMessage(formSchema.properties[key], value, {
      required: formSchema.required.includes(key),
      resolveLabel: (label) => label,
      fallbackLabel: pointer,
    });
  };
  const Harness = defineComponent({
    name: 'RecommendedHarness',
    setup: () => () =>
      h(FormRoot, { formSchema, config, ready: true, validateField: seam, publish }),
  });
  render(Harness);
  return { publish };
}

const field = (name) => document.querySelector(`[data-wn-pointer="/${name}"]`);
const advice = (name) => field(name).querySelector('.wn-field__advice');
const control = (name) => field(name).querySelector('textarea, input');

async function type(element, text) {
  element.value = text;
  element.dispatchEvent(new Event('input'));
  await nextTick();
  await nextTick();
}

describe('a recommended field', () => {
  it('shows the advice while it is empty, in the control’s description and not as an error', () => {
    mount(schema());

    const note = advice('transcript');
    expect(note).not.toBeNull();
    expect(note.textContent.trim()).toBe(CHROME_EN['studio.field.recommended']);
    expect(control('transcript').getAttribute('aria-describedby').split(' ')).toContain(note.id);
    expect(control('transcript').getAttribute('aria-invalid')).toBeNull();
    expect(field('transcript').querySelector('.wn-field__error')).toBeNull();
    expect(note.getAttribute('role')).toBeNull();
    expect(note.getAttribute('aria-live')).toBeNull();
  });

  it('lists the description first and the advice after it', () => {
    mount(schema({ description: 'a.transcript.description' }));

    const ids = control('transcript').getAttribute('aria-describedby').split(' ');
    const description = field('transcript').querySelector('.wn-field__description');
    expect(ids).toEqual([description.id, advice('transcript').id]);
  });

  it('drops the advice once the field has a value, and brings it back when emptied', async () => {
    mount(schema());

    await type(control('transcript'), 'Hello and welcome.');
    expect(advice('transcript')).toBeNull();

    await type(control('transcript'), '');
    expect(advice('transcript')).not.toBeNull();
  });

  it('says nothing on a field that is not marked, or is marked false', () => {
    mount(schema({ recommended: false }));

    expect(advice('transcript')).toBeNull();
    expect(advice('title')).toBeNull();
  });

  it('publishes with the field left empty (FORM-062)', async () => {
    const { publish } = mount(schema());

    document.querySelector('.wn-button--publish').click();
    await nextTick();
    await nextTick();

    expect(publish).toHaveBeenCalledTimes(1);
    expect(document.querySelector('.wn-refusal')).toBeNull();
  });

  it('leaves a required field to say Required, never both', () => {
    const both = schema();
    both.required.push('transcript');
    mount(both);

    expect(advice('transcript')).toBeNull();
    expect(field('transcript').querySelector('.wn-field__required')).not.toBeNull();
  });
});

describe('a recommended field inside a repeat', () => {
  const repeating = {
    type: 'object',
    properties: {
      clips: {
        type: 'array',
        'x-grout': { field: 'repeat', label: 'a.clips', order: 10 },
        items: {
          type: 'object',
          properties: {
            note: {
              type: 'string',
              'x-grout': { field: 'string', label: 'a.note', order: 10, recommended: true },
            },
          },
        },
      },
    },
  };

  it('shows the advice for each item on its own', async () => {
    const Harness = defineComponent({
      name: 'RecommendedRepeatHarness',
      setup: () => () =>
        h(FormRoot, {
          formSchema: repeating,
          config: { clips: [{ note: 'Filled in' }, {}] },
          ready: true,
          validateField: () => null,
        }),
    });
    render(Harness);
    await nextTick();

    const notes = [...document.querySelectorAll('[data-wn-field="string"]')];
    expect(notes).toHaveLength(2);
    expect(notes[0].querySelector('.wn-field__advice')).toBeNull();
    expect(notes[1].querySelector('.wn-field__advice')).not.toBeNull();
  });
});
