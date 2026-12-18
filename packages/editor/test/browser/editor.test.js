// WebNubsEditor in a live document: open, upgrade, edit, preview, and every way check() refuses.
//
// The viewer is the real one, from source, handed in through `loadViewer` because a test page
// has no import map; the default loader is proven by grout-host's author page and by
// test/built-entries.test.js. The widget module is served from a SECOND ORIGIN
// (test/serve-remote.js), as a CDN would serve it, so every preview case here also proves the
// editor assumes nothing about where the runtime and widgets live. The widget's authoring files
// (schema, catalog, upgrade steps) are on the page's own origin, as the editor requires.

import { afterEach, describe, expect, inject, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-vue';
import { defineComponent, h, nextTick, ref } from 'vue';
import { CHROME_EN } from '@webnubs/studio-editor';
import WebNubsEditor from '../../src/WebNubsEditor.vue';

const REMOTE = inject('remoteBase');
const INTEGRITY = inject('remoteWidgetIntegrity');
const fixture = (name) => new URL(`../fixtures/${name}`, import.meta.url).href;
const realViewer = () => import('@webnubs/viewer');

const CLEAN = Object.freeze({ title: 'Photosynthesis', audience: 'learner' });

/** The preview inputs, the shape grout-host's ViewerInputs::previewFor builds. */
const previewFor = (config, configVersion = 2, widgetId = 'w1') => ({
  origins: { primary: REMOTE },
  content: {
    schemaVersion: 1,
    contentInstanceId: 'editor-test',
    widgets: [
      {
        widgetId,
        module: { origin: 'primary', path: 'widget.js', integrity: INTEGRITY },
        config,
        configVersion,
      },
    ],
  },
});

const unmounts = [];
afterEach(() => {
  while (unmounts.length > 0) unmounts.pop()();
});

/**
 * Mount the editor and hand back its exposed API, what it emitted, and a way to set `problems`.
 *
 * @param {{config?: object, configVersion?: number, migrations?: string | null, tokens?: object | null, loadViewer?: Function}} [options]
 */
function mount(options = {}) {
  const config = options.config ?? CLEAN;
  const configVersion = options.configVersion ?? 2;
  const editor = ref(null);
  const problems = ref(null);
  const metadata = ref(options.metadata ?? null);
  const emitted = { content: [] };
  const Harness = defineComponent({
    setup: () => () =>
      h(WebNubsEditor, {
        ref: editor,
        widget: { widgetId: 'w1', module: 'editor-test-card', config, configVersion },
        module: { path: 'editor-test-card', configVersion: 2, customFieldTags: [] },
        files: {
          formSchema: fixture(options.formSchema ?? 'form-schema.json'),
          catalog: fixture('catalog.json'),
          migrations: options.migrations === undefined ? null : options.migrations,
        },
        locale: 'en',
        preview: previewFor(config, configVersion),
        tokens: options.tokens ?? null,
        pickAsset: options.pickAsset ?? null,
        metadata: metadata.value,
        problems: problems.value,
        loadViewer: options.loadViewer ?? realViewer,
        onContent: (detail) => emitted.content.push(detail),
      }),
  });
  const screen = render(Harness);
  unmounts.push(() => screen.unmount());
  return { editor, problems, metadata, emitted, screen };
}

const opened = () =>
  expect.poll(() => document.querySelector('form.wn-form:not([aria-busy])'), { timeout: 5000 }).not.toBeNull();
const control = (pointer) => document.querySelector(`[data-wn-pointer="${pointer}"] .wn-control`);
/** The widget in the preview. The viewer registers it under its suggested name plus a suffix. */
const card = () =>
  [...(document.querySelector('[data-webnubs-viewer]')?.shadowRoot?.querySelectorAll('.wn-mount > *') ?? [])].find(
    (element) => element.localName.startsWith('editor-test-card-'),
  ) ?? null;
const refusalHeading = () =>
  [...document.querySelectorAll('h2')].find((heading) => heading.textContent.trim() === 'Not saved') ?? null;

/** Wait for the widget's own check to have loaded from the second origin. */
async function widgetLoaded(editor) {
  await expect.poll(async () => (await editor.value.check()).reason !== 'widget' || null, { timeout: 5000 }).toBe(true);
}

const COVER = 'https://cdn.example/cover.png';
const COVER_ENTRY = { source: COVER, title: 'Cover', creator: 'A. Author', license: 'CC-BY-4.0' };
const click = (selector) => userEvent.click(document.querySelector(selector));

describe('WebNubsEditor', () => {
  it('opens a widget and renders its form', async () => {
    mount();
    await opened();
    expect(document.body.textContent).toContain('Title');
    expect(control('/title').value).toBe('Photosynthesis');
  });

  it('upgrades older settings on open and shows the notice', async () => {
    const { emitted } = mount({
      config: { heading: 'Old title', audience: 'learner' },
      configVersion: 1,
      migrations: fixture('migrations.js'),
    });
    await opened();
    expect(control('/title').value).toBe('Old title');
    expect(document.querySelector('.wn-migration')).not.toBeNull();
    expect(emitted.content.at(-1)).toMatchObject({ config: { title: 'Old title' }, configVersion: 2 });
  });

  it('a throwing upgrade step leaves nothing to save', async () => {
    const { editor, emitted } = mount({
      config: { heading: 'Old title', audience: 'learner' },
      configVersion: 1,
      migrations: fixture('migrations-throws.js'),
    });
    // The could-not-open state, naming the step that failed, and no editable form.
    await expect.poll(() => document.querySelector('.wn-unbuilt-form')?.textContent ?? '', { timeout: 5000 }).toContain(
      'this step cannot read the old shape',
    );
    expect(control('/title')).toBeNull();
    // Nothing is handed out as a document at the installed version.
    expect(emitted.content).toEqual([]);
    const verdict = await editor.value.check();
    expect(verdict).toEqual({ ok: false, reason: 'not-upgraded' });
    await nextTick();
    expect(document.activeElement).toBe(refusalHeading());
  });

  it('emits content with the whole document after an edit', async () => {
    const { emitted } = mount();
    await opened();
    await userEvent.fill(control('/title'), 'Light reactions');
    await userEvent.tab();
    await expect.poll(() => emitted.content.at(-1)?.config?.title).toBe('Light reactions');
    expect(emitted.content.at(-1)).toEqual({ config: { title: 'Light reactions', audience: 'learner' }, configVersion: 2 });
  });

  it('check refuses while the widget check loads', async () => {
    const { editor } = mount({
      loadViewer: async () => ({ ...(await realViewer()), loadWidgetClasses: () => new Promise(() => {}) }),
    });
    await opened();
    const verdict = await editor.value.check();
    expect(verdict.ok).toBe(false);
    expect(verdict.reason).toBe('widget');
    await nextTick();
    expect(document.body.textContent).toContain('still loading');
  });

  it("check refuses on the widget's own check, loaded from the second origin", async () => {
    const { editor } = mount({ config: { title: 'one', audience: 'learner' } });
    await opened();
    await expect.poll(async () => (await editor.value.check()).widget?.[0]?.message ?? null, { timeout: 5000 }).toBe(
      'A title needs more than one word.',
    );
  });

  it('check refuses invalid-here and lists the field, focused', async () => {
    const { editor } = mount({ config: { ...CLEAN, homepage: 'ftp://example.org/notes' } });
    await opened();
    await widgetLoaded(editor);
    const verdict = await editor.value.check();
    expect(verdict).toEqual({ ok: false, reason: 'invalid-here' });
    await nextTick();
    expect(document.activeElement).toBe(refusalHeading());
    expect(refusalHeading().closest('section').textContent).toContain('Homepage');
  });

  it('check refuses theme-invalid when a theme value is marked not valid', async () => {
    const { editor } = mount({
      tokens: {
        declarations: [{ name: '--t-gap', syntax: '<length>', default: '8px', description: 'Gap.' }],
        values: {},
        host: {},
        authorTheming: true,
        group: false,
      },
    });
    await opened();
    // The section starts closed; the author opens it before typing.
    await userEvent.click(document.querySelector('[data-wn-theme] .wn-theme__toggle'));
    const input = document.querySelector('[data-wn-theme] [data-wn-token="--t-gap"] input[type="text"]');
    await userEvent.fill(input, 'not a length');
    await userEvent.tab();
    const verdict = await editor.value.check();
    expect(verdict).toEqual({ ok: false, reason: 'theme-invalid' });
  });

  it('check passes clean content with configVersion', async () => {
    const { editor } = mount();
    await opened();
    await widgetLoaded(editor);
    expect(await editor.value.check()).toEqual({ ok: true, config: { ...CLEAN }, configVersion: 2 });
  });

  it("problems renders the host's sentence and focuses the named field on activation", async () => {
    const { problems } = mount();
    await opened();
    problems.value = { message: 'The server refused this. Nothing was saved.', problems: [{ pointer: '/title', message: 'Too short.' }] };
    await expect.poll(() => refusalHeading()).not.toBeNull();
    await expect.poll(() => document.activeElement).toBe(refusalHeading());
    const section = refusalHeading().closest('section');
    expect(section.textContent).toContain('The server refused this. Nothing was saved.');
    const link = [...section.querySelectorAll('button')].find((b) => b.textContent.includes('Title: Too short.'));
    await userEvent.click(link);
    await expect.poll(() => document.activeElement).toBe(control('/title'));
  });

  it("a host's old refusal is hidden once check() runs again, until the host sends a new one", async () => {
    const { editor, problems } = mount({ config: { title: 'Photosynthesis' } });
    await opened();
    problems.value = { message: 'The server refused this. Nothing was saved.', problems: [{ pointer: '/title', message: 'Too short.' }] };
    await expect.poll(() => refusalHeading()).not.toBeNull();
    // The author changes something and presses the host's Save again: the editor's own gate
    // (a required field) refuses, and the server's old sentence must not stay beside it.
    const verdict = await editor.value.check();
    expect(verdict.reason).toBe('needs-attention');
    await nextTick();
    expect(document.body.textContent).not.toContain('The server refused this.');
    problems.value = { message: 'A second refusal. Nothing was saved.', problems: [] };
    await expect.poll(() => document.body.textContent).toContain('A second refusal.');
  });

  it('opening another instance in the same component shows and checks that instance', async () => {
    const current = ref({ widgetId: 'w1', module: 'editor-test-card', config: CLEAN, configVersion: 2 });
    const editor = ref(null);
    const Harness = defineComponent({
      setup: () => () =>
        h(WebNubsEditor, {
          ref: editor,
          widget: current.value,
          module: { path: 'editor-test-card', configVersion: 2, customFieldTags: [] },
          files: { formSchema: fixture('form-schema.json'), catalog: fixture('catalog.json'), migrations: null },
          locale: 'en',
          preview: previewFor(current.value.config, 2, current.value.widgetId),
          loadViewer: realViewer,
        }),
    });
    const screen = render(Harness);
    unmounts.push(() => screen.unmount());
    await opened();
    expect(control('/title').value).toBe('Photosynthesis');
    current.value = { widgetId: 'w2', module: 'editor-test-card', config: { title: 'Respiration', audience: 'instructor' }, configVersion: 2 };
    await expect.poll(() => control('/title')?.value, { timeout: 5000 }).toBe('Respiration');
    await expect
      .poll(async () => (await editor.value.check()).config?.title ?? null, { timeout: 5000 })
      .toBe('Respiration');
  });

  it('problems with an unknown pointer are listed by pointer', async () => {
    const { problems } = mount();
    await opened();
    problems.value = { message: 'No.', problems: [{ pointer: '/nowhere', message: 'Gone.' }] };
    await expect.poll(() => refusalHeading()?.closest('section')?.textContent ?? '').toContain('/nowhere: Gone.');
  });

  it('preview renders a widget from a second origin', async () => {
    expect(new URL(REMOTE).origin).not.toBe(location.origin);
    mount();
    await opened();
    await expect.poll(() => card(), { timeout: 5000 }).not.toBeNull();
  });

  it('the preview shows only a document that validates whole', async () => {
    mount();
    await opened();
    await expect.poll(() => card(), { timeout: 5000 }).not.toBeNull();
    const shown = card();
    await userEvent.fill(control('/title'), '');
    await userEvent.tab();
    await expect.poll(() => document.body.textContent, { timeout: 2000 }).toContain(
      CHROME_EN['studio.preview.stale.incomplete'],
    );
    expect(card()).toBe(shown);
  });

  it('unmount during a preview boot is quiet', async () => {
    const errors = [];
    const onError = (event) => errors.push(event.reason ?? event.error ?? event);
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onError);
    try {
      const { screen } = mount();
      screen.unmount();
      unmounts.pop();
      await new Promise((resolve) => setTimeout(resolve, 800));
      expect(errors).toEqual([]);
      expect(document.querySelector('[data-webnubs-viewer]')).toBeNull();
    } finally {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onError);
    }
  });

  it("the actions slot sits after the form and before the preview", async () => {
    const editor = ref(null);
    const Harness = defineComponent({
      setup: () => () =>
        h(
          WebNubsEditor,
          {
            ref: editor,
            widget: { widgetId: 'w1', module: 'editor-test-card', config: CLEAN, configVersion: 2 },
            module: { path: 'editor-test-card', configVersion: 2, customFieldTags: [] },
            files: { formSchema: fixture('form-schema.json'), catalog: null, migrations: null },
            locale: 'en',
            preview: previewFor(CLEAN),
            loadViewer: realViewer,
          },
          { actions: () => h('button', { type: 'button', id: 'host-save' }, 'Save') },
        ),
    });
    const screen = render(Harness);
    unmounts.push(() => screen.unmount());
    await opened();
    const save = document.getElementById('host-save');
    const form = document.querySelector('form.wn-form');
    const preview = document.querySelector('.wn-editor-preview');
    expect(save).not.toBeNull();
    expect(form.compareDocumentPosition(save) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(save.compareDocumentPosition(preview) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("the form's look reaches the actions slot and stops at the preview", async () => {
    const Harness = defineComponent({
      setup: () => () =>
        h(
          WebNubsEditor,
          {
            widget: { widgetId: 'w1', module: 'editor-test-card', config: CLEAN, configVersion: 2 },
            module: { path: 'editor-test-card', configVersion: 2, customFieldTags: [] },
            files: { formSchema: fixture('form-schema.json'), catalog: null, migrations: null },
            locale: 'en',
            preview: previewFor(CLEAN),
            loadViewer: realViewer,
          },
          { actions: () => h('button', { type: 'button', id: 'host-save', class: 'wn-button' }, 'Save') },
        ),
    });
    const screen = render(Harness);
    unmounts.push(() => screen.unmount());
    await opened();
    const save = document.getElementById('host-save');
    // The form's tokens apply: the 44px target floor is the studio's --wn-target-min.
    expect(getComputedStyle(save).minBlockSize).toBe('44px');
    // The preview sees none of them, as learners' pages do not.
    const stage = document.querySelector('.wn-editor-preview__root');
    expect(getComputedStyle(stage).getPropertyValue('--wn-target-min').trim()).toBe('');
  });

  it('without tokens there is no theme section', async () => {
    mount();
    await opened();
    expect(document.querySelector('[data-wn-theme]')).toBeNull();
  });

  describe('the envelope metadata', () => {
    /** A picker that, like a host's media library, registers the asset before it answers. */
    const pickerFor = (metadata) => async () => {
      metadata.value = { assets: [COVER_ENTRY] };
      return { outcome: 'chosen', source: COVER };
    };

    it('accepts a picked image whose entry the host added to metadata', async () => {
      const harness = { pickAsset: null };
      const { editor, metadata, emitted } = mount({
        formSchema: 'form-schema-cover.json',
        pickAsset: (...args) => harness.pickAsset(...args),
      });
      harness.pickAsset = pickerFor(metadata);
      await opened();
      await widgetLoaded(editor);
      await click('[data-wn-pointer="/cover"] .wn-asset-ref__pick');
      await expect.poll(() => control('/cover').value, { timeout: 5000 }).toBe(COVER);
      await userEvent.tab();
      expect(document.querySelector('[data-wn-pointer="/cover"] [role="alert"], [data-wn-pointer="/cover"] .wn-error')).toBeNull();
      expect(emitted.content.at(-1).config.cover).toBe(COVER);
      expect(await editor.value.check()).toMatchObject({ ok: true });
    });

    it('still refuses an image no metadata entry stands behind', async () => {
      const { editor } = mount({
        formSchema: 'form-schema-cover.json',
        pickAsset: async () => ({ outcome: 'chosen', source: COVER }),
      });
      await opened();
      await widgetLoaded(editor);
      await click('[data-wn-pointer="/cover"] .wn-asset-ref__pick');
      await expect.poll(() => control('/cover').value, { timeout: 5000 }).toBe(COVER);
      expect(await editor.value.check()).toMatchObject({ ok: false, reason: 'invalid-here' });
    });

    it('does not reopen the form when the host updates metadata', async () => {
      const { metadata } = mount({ formSchema: 'form-schema-cover.json' });
      await opened();
      await userEvent.fill(control('/title'), 'Typed, not saved');
      metadata.value = { assets: [COVER_ENTRY] };
      await nextTick();
      await nextTick();
      expect(control('/title').value).toBe('Typed, not saved');
    });
  });

  describe('what a field tells the picker', () => {
    it('passes the accepted types, the kind and the pointer to the host picker', async () => {
      const calls = [];
      const { editor } = mount({
        formSchema: 'form-schema-cover.json',
        pickAsset: async (...args) => {
          calls.push(args);
          return { outcome: 'cancelled' };
        },
      });
      await opened();
      await widgetLoaded(editor);
      await click('[data-wn-pointer="/cover"] .wn-asset-ref__pick');
      await expect.poll(() => calls.length, { timeout: 5000 }).toBe(1);
      expect(calls[0]).toEqual([{ accept: ['image/*'], kind: 'image', pointer: '/cover' }]);
    });

    it('passes no types and no kind for a field that declares none', async () => {
      const calls = [];
      const { editor } = mount({
        formSchema: 'form-schema-cover.json',
        pickAsset: async (...args) => {
          calls.push(args);
          return { outcome: 'cancelled' };
        },
      });
      await opened();
      await widgetLoaded(editor);
      await click('[data-wn-pointer="/attachment"] .wn-asset-ref__pick');
      await expect.poll(() => calls.length, { timeout: 5000 }).toBe(1);
      expect(calls[0]).toEqual([{ accept: [], kind: null, pointer: '/attachment' }]);
    });
  });
});
