// D-15 / D-16, settled in a real browser before anything is built on top of it.
//
// The research spike that chose FormKit ran under `@vue/server-renderer`. An SSR
// render can prove that `$el`, `$cmp` and `if` resolve to markup, and it proved
// exactly that. It cannot prove the two properties the studio actually depends
// on, because neither exists in a string: that the `if` conditional REACTS when
// its backing datum changes, and that an event from a rendered control reaches a
// handler. Those are the assertions below.
//
// D-16's claim is the sharp one: FormKit's validation is ABSENT here, not
// switched off. `app.use(plugin, defaultConfig())` is never called, so
// `@formkit/inputs`, `@formkit/themes`, `@formkit/rules` and
// `@formkit/validation` are never wired into the render path — the code that
// would wire them up does not run. A test that merely refrained from calling it
// would be evidence of this file's manners, not of the property, so the last
// block reads this file's own source and asserts the absence mechanically.
//
// A negative result here is cheap. A negative result after four plans have been
// written against it is not.

import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-vue';
import { defineComponent, h, nextTick, reactive } from 'vue';
import { FormKitSchema } from '@formkit/vue';
import ownSource from './formkit-layout-engine.test.js?raw';

// A studio-owned field: a native control, the studio's own tree, the studio's own
// chrome. This is the shape every custom field takes — FormKit resolves the name
// through `library` and then has no further say in what renders.
const WnStringField = defineComponent({
  name: 'WnStringField',
  props: {
    label: { type: String, default: '' },
    fieldId: { type: String, default: '' },
    onFieldInput: { type: Function, default: undefined },
  },
  setup: (p) => () =>
    h('div', { class: 'wn-field' }, [
      h('label', { for: p.fieldId }, p.label),
      h('input', {
        id: p.fieldId,
        type: 'text',
        onInput: (event) => p.onFieldInput?.(event.target.value),
      }),
    ]),
});

/** Mounts FormKitSchema directly. Note what is absent: no plugin, no config. */
function mountSchema(schema, data, library = { WnStringField }) {
  const Harness = defineComponent({
    name: 'SchemaHarness',
    setup: () => () => h(FormKitSchema, { schema, library, data }),
  });
  return render(Harness);
}

describe('FormKitSchema as a layout engine, plugin never installed', () => {
  it('renders an $el node as its element, with its attrs applied', () => {
    mountSchema(
      [{ $el: 'div', attrs: { class: 'wn-group', 'data-role': 'group' }, children: 'x' }],
      {},
    );

    const group = document.querySelector('.wn-group');
    expect(group).not.toBeNull();
    expect(group.tagName).toBe('DIV');
    expect(group.getAttribute('data-role')).toBe('group');
  });

  it('resolves a $cmp node through the library prop to a studio-owned component', () => {
    mountSchema(
      [
        {
          $el: 'div',
          attrs: { class: 'wn-group' },
          children: [{ $cmp: 'WnStringField', props: { label: 'Front', fieldId: 'f1' } }],
        },
      ],
      {},
    );

    const label = document.querySelector('.wn-field label');
    const input = document.querySelector('.wn-field input');
    expect(label.textContent).toBe('Front');
    // The label is associated with the control by `for`/`id` rather than by
    // wrapping. That is UI-SPEC Path 1, and it is a property of the studio's own
    // component — FormKit contributed the resolution and nothing else.
    expect(label.getAttribute('for')).toBe('f1');
    expect(input.id).toBe('f1');
    expect(input.tagName).toBe('INPUT');
  });

  it('shows and hides an if node when the backing datum flips', async () => {
    // The assertion SSR could not make. `data` is reactive, so the conditional is
    // re-evaluated rather than resolved once at render.
    const data = reactive({ showHint: true });
    mountSchema(
      [{ $el: 'p', if: '$showHint', attrs: { class: 'wn-hint' }, children: 'hint text' }],
      data,
    );

    expect(document.querySelector('.wn-hint').textContent).toBe('hint text');

    data.showHint = false;
    await nextTick();

    // Removed, not merely hidden — re-querying is the point. A style assertion
    // would pass against a node that is still in the tree.
    expect(document.querySelector('.wn-hint')).toBeNull();

    data.showHint = true;
    await nextTick();
    expect(document.querySelector('.wn-hint')).not.toBeNull();
  });

  it('delivers an input event to a handler passed through the component’s props', async () => {
    const seen = [];
    mountSchema(
      [
        {
          $cmp: 'WnStringField',
          props: { label: 'Front', fieldId: 'f1', onFieldInput: (value) => seen.push(value) },
        },
      ],
      {},
    );

    const input = document.querySelector('#f1');
    input.value = 'typed into the studio';
    // A real event on a real control. The path under test is schema → library →
    // component props → listener, and every hop of it is FormKit's doing except
    // the last.
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();

    expect(seen).toEqual(['typed into the studio']);
  });
});

// Executable lines only. The header of this file deliberately spells out the
// call it refuses to make, because naming it is the clearest way to document
// what D-16 means — so a search for that call has to run over code rather than
// over prose, or the documentation would register as the violation. It did,
// once, which is how this line came to exist.
//
// Full-line `//` comments are the only comment form in this file; keep it that
// way, because a trailing comment on a code line would survive this filter.
const executableSource = ownSource
  .split('\n')
  .filter((line) => !line.trimStart().startsWith('//'))
  .join('\n');

describe('the plugin is absent rather than disabled', () => {
  // `ownSource` is read from disk by Vite's `?raw`, so this is the file's own
  // text and not a description of it.
  //
  // The checks are written so they cannot match themselves, which is fiddlier
  // than it looks and must survive editing: the regexes below contain `\.use\(`
  // and `import\s*\{`, whose literal characters are not the call and not the
  // import form they search for. Rewriting either as a plain string search would
  // make this block fail against its own source and look like a real violation.

  it('read its own source rather than an empty string', () => {
    // Anti-vacuity, first and not optional. A `?raw` import that resolved to ''
    // would satisfy every absence check below forever, and so would a comment
    // filter that ate the whole file.
    expect(ownSource.length).toBeGreaterThan(2000);
    expect(ownSource).toContain('FormKitSchema');
    expect(executableSource.length).toBeGreaterThan(1500);
    expect(executableSource).toContain('FormKitSchema');
  });

  it('imports exactly one binding from @formkit/vue, and it is FormKitSchema', () => {
    const named = [...ownSource.matchAll(/import\s*\{([^}]*)\}\s*from\s*'@formkit\/vue'/g)].map(
      (match) => match[1].split(',').map((name) => name.trim()),
    );

    // `defaultConfig`, `plugin`, `FormKit` and `FormKitIcon` are the four exports
    // that would each undo something: the first two install the validation
    // engine, the third is the node type that requires it, and the fourth is the
    // package's one `innerHTML` sink. Asserting the whole list is exactly
    // `['FormKitSchema']` refuses all four without enumerating them.
    expect(named).toEqual([['FormKitSchema']]);
  });

  it('makes no plugin-install call anywhere in its executable source', () => {
    expect(executableSource).not.toMatch(/\.use\(/);
  });
});
