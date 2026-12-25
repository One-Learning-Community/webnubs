// The authoring module: the editor imports the one a widget's install record names and
// registers each class under a name of its own (MODULE-042, AUTHORING-005). Then the whole
// path, in a real editor: the control renders, is given the config, and changes the document.

import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-vue';
import { defineComponent, h, nextTick, ref } from 'vue';
import WebNubsEditor from '../../src/WebNubsEditor.vue';
import { registerCustomFields, shortHash } from '../../src/open/authoring.js';

const fixture = (name) => new URL(`../fixtures/${name}`, import.meta.url).href;
const SWATCH = 'https://cdn.test/swatch.js';

const wait = async (ms = 30) => {
  await nextTick();
  await new Promise((resolve) => setTimeout(resolve, ms));
  await nextTick();
};
const until = async (find) => {
  for (let i = 0; i < 100; i += 1) {
    const found = find();
    if (found) return found;
    await wait(20);
  }
  throw new Error('never appeared');
};

describe('registerCustomFields', () => {
  it('defines each listed class under its tag and a mark of the address', async () => {
    const address = `${fixture('authoring.js')}?case=defines`;

    const names = await registerCustomFields(address, ['acme-swatch-field']);

    expect(Object.keys(names)).toEqual(['acme-swatch-field']);
    expect(names['acme-swatch-field']).toMatch(/^acme-swatch-field-[0-9a-z]{7}$/);
    expect(customElements.get(names['acme-swatch-field'])).toBeTypeOf('function');
    // The declared tag itself is left free: a second version must be able to bring its own.
    expect(customElements.get('acme-swatch-field')).toBeUndefined();
  });

  it('imports an address once, however many forms ask for it', async () => {
    const address = `${fixture('authoring.js')}?case=once`;
    let imports = 0;
    const importModule = (href) => {
      imports += 1;
      return import(/* @vite-ignore */ href);
    };

    const [first, second] = await Promise.all([
      registerCustomFields(address, ['acme-swatch-field'], { importModule }),
      registerCustomFields(address, ['acme-swatch-field'], { importModule }),
    ]);

    expect(imports).toBe(1);
    expect(second).toEqual(first);
  });

  it('gives two addresses of one widget two names, so two pinned versions share a page', async () => {
    const one = await registerCustomFields(`${fixture('authoring.js')}?v=1`, ['acme-swatch-field']);
    const two = await registerCustomFields(`${fixture('authoring.js')}?v=2`, ['acme-swatch-field']);

    expect(one['acme-swatch-field']).not.toBe(two['acme-swatch-field']);
    expect(customElements.get(one['acme-swatch-field'])).not.toBe(
      customElements.get(two['acme-swatch-field']),
    );
  });

  it('leaves out a tag with no export, and one whose export is not an element class', async () => {
    const names = await registerCustomFields(`${fixture('authoring.js')}?case=skips`, [
      'acme-swatch-field',
      'acme-broken-field',
      'acme-absent-field',
    ]);

    expect(Object.keys(names)).toEqual(['acme-swatch-field']);
  });

  it('registers only the tags the install record lists, whatever the module exports', async () => {
    const names = await registerCustomFields(`${fixture('authoring.js')}?case=listed`, []);

    expect(names).toEqual({});
  });

  it('does not import an address on another origin', async () => {
    let imports = 0;
    const names = await registerCustomFields(
      'https://elsewhere.test/authoring.js',
      ['acme-swatch-field'],
      {
        importModule: async () => {
          imports += 1;
          return {};
        },
      },
    );

    expect(imports).toBe(0);
    expect(names).toEqual({});
  });

  it('answers with nothing, and does not throw, when the module cannot be loaded', async () => {
    const names = await registerCustomFields(
      `${fixture('authoring.js')}?case=fails`,
      ['acme-swatch-field'],
      {
        importModule: async () => {
          throw new Error('HTTP 404');
        },
      },
    );

    expect(names).toEqual({});
  });

  it('asks again after a load that failed, so a passing fault is not kept for the page', async () => {
    const address = `${fixture('authoring.js')}?case=retries`;
    let attempts = 0;
    const importModule = (href) => {
      attempts += 1;
      if (attempts === 1) return Promise.reject(new Error('HTTP 503'));
      return import(/* @vite-ignore */ href);
    };

    expect(await registerCustomFields(address, ['acme-swatch-field'], { importModule })).toEqual(
      {},
    );
    const second = await registerCustomFields(address, ['acme-swatch-field'], { importModule });

    expect(attempts).toBe(2);
    expect(Object.keys(second)).toEqual(['acme-swatch-field']);
  });

  it('does not hand a tag a name some other class already holds', async () => {
    // The name is the tag and a short mark of the address. If anything else defined that
    // exact name first, the element under it is not this widget's class.
    const address = `${fixture('authoring.js')}?case=taken`;
    const name = `acme-swatch-field-${shortHash(new URL(address, location.href).href)}`;
    customElements.define(name, class extends HTMLElement {});

    const names = await registerCustomFields(address, ['acme-swatch-field']);

    expect(names).toEqual({});
  });
});

describe('a widget with a custom field, in the editor', () => {
  const unmounts = [];
  afterEach(() => unmounts.splice(0).forEach((u) => u()));

  function mount(files) {
    const emitted = [];
    const Harness = defineComponent({
      setup: () => () =>
        h(WebNubsEditor, {
          ref: ref(null),
          content: {
            widgets: [
              {
                widgetId: 'root',
                module: { url: SWATCH, integrity: 'sha256-x' },
                configVersion: 1,
                config: { title: 'Sky', colour: 'blue' },
              },
            ],
          },
          widgetTypes: [
            { module: SWATCH, name: 'Swatch', package: '@acme/widget-swatch', container: false },
          ],
          loadWidget: async (key) => ({
            module: {
              path: key,
              configVersion: 1,
              customFieldTags: ['acme-swatch-field'],
              reference: { url: key, integrity: 'sha256-x' },
            },
            files: {
              formSchema: fixture('swatch-schema.json'),
              catalog: null,
              migrations: null,
              ...files,
            },
            tokens: null,
          }),
          locale: 'en',
          preview: { origins: {}, manifest: {} },
          problems: null,
          loadViewer: async () => ({
            createViewer: () => ({ boot: async () => {}, destroy() {} }),
            loadWidgetClasses: async () => new Map(),
            checkConfigWith: () => [],
          }),
          onContent: (doc) => emitted.push(doc),
        }),
    });
    const { unmount } = render(Harness);
    unmounts.push(unmount);
    return { emitted };
  }

  it('renders the control, hands it the config, and takes its change into the document', async () => {
    const { emitted } = mount({ authoring: `${fixture('authoring.js')}?case=editor` });

    const control = await until(() => {
      const found = document.querySelector('.wn-custom-field__host');
      return found && customElements.get(found.localName) ? found : null;
    });
    await wait();

    expect(control.localName).toMatch(/^acme-swatch-field-/);
    expect(control.value).toBe('blue');
    expect(control.config).toEqual({ title: 'Sky', colour: 'blue' });
    expect(control.path).toBe('/colour');

    const inner = control.shadowRoot.querySelector('input');
    inner.value = 'green';
    inner.dispatchEvent(new Event('input', { bubbles: true }));
    await wait();

    expect(emitted.at(-1).widgets[0].config).toEqual({ title: 'Sky', colour: 'green' });
    expect(control.config.colour).toBe('green');
  });

  it('shows the packaging error, and the rest of the form, when no authoring module is installed', async () => {
    mount({});

    const alert = await until(
      () =>
        document.querySelector('.wn-custom-field__error, [data-wn-custom-field-error]') ??
        document.querySelector('[data-wn-pointer="/title"] .wn-control'),
    );
    expect(alert).not.toBeNull();
    await wait(3_300);

    expect(document.querySelector('[data-wn-pointer="/title"] .wn-control')).not.toBeNull();
    expect(document.body.textContent).toContain('acme-swatch-field');
  });
});
