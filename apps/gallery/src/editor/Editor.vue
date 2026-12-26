<script>
// The editor: a widget's own form, its live preview, and the content document, checked.
//
// The work is in plain modules beside this file (selection, drafts, status, document);
// this component holds the state and wires them to the studio's FormRoot.
//
// FormRoot is REMOUNTED (its `key`) whenever the content is replaced wholesale — another
// widget, another starting point, a kept or replaced draft, Start over — because it holds
// the author's edits itself, and a new `config` alone would sit underneath them.

import { computed, defineComponent, nextTick, onMounted, ref, shallowRef } from 'vue';
import { CHROME_EN, createResolver, fill, focusField } from '@webnubs/studio-editor';
import { FormRoot } from '@webnubs/studio-editor/components';
import { createSeam } from '@webnubs/editor/seam';
import { INSTALL_RECORD_PATH } from '../modules.js';
import AssetPicker from './AssetPicker.vue';
import { editorDocument, editorMetadata } from './document.js';
import { createDraftStore } from './drafts.js';
import { entryLabel } from './schema-walk.js';
import { BLANK, editorHref, parseEditorSelection, startingConfig } from './selection.js';
import { editorStatus } from './status.js';
import { EDITABLE, findEditable, registerCustomFields, registerWidget } from './widgets.js';

const LOCALE = 'en';

/** The studio's own wording for a value that has not been given. */
const REQUIRED = CHROME_EN['studio.error.required'];

/**
 * @param {unknown} document
 * @param {string} pointer
 */
function valueAt(document, pointer) {
  let current = document;
  for (const token of pointer.slice(1).split('/')) {
    if (current === null || typeof current !== 'object') return undefined;
    const key = token.replaceAll('~1', '/').replaceAll('~0', '~');
    if (!Object.hasOwn(current, key)) return undefined;
    current = current[key];
  }
  return current;
}

export default defineComponent({
  name: 'EditorPage',
  components: { FormRoot, AssetPicker },
  setup() {
    const drafts = createDraftStore();
    const initial = parseEditorSelection(globalThis.location.href);

    const widget = ref(initial.widget);
    const from = ref(initial.from);
    const loaded = shallowRef(null); // {name, formSchema, catalog, tag, installedWidget}
    const startConfig = shallowRef({});
    const current = shallowRef({});
    const formKey = ref(0);
    const conflict = ref(null); // {from, label} the draft would be replaced with
    const discarded = ref(false);
    const installRecord = shallowRef(null);
    const installFailed = ref(false);
    const picker = ref(null);
    const fromSelect = ref(null);
    const loadFailed = ref(false);

    /** Back to the starting-point choice, once the notice holding focus has gone. */
    const focusStart = () => nextTick(() => fromSelect.value?.focus());

    const entry = computed(() => findEditable(widget.value));
    const labelOf = (id) =>
      id === BLANK ? 'Blank' : (entry.value?.examples.find((e) => e.id === id)?.label ?? id);

    const writeAddress = () => {
      const href = editorHref(globalThis.location.href, { widget: widget.value, from: from.value });
      globalThis.history.replaceState(null, '', href);
    };

    const show = (config) => {
      startConfig.value = config;
      current.value = config;
      formKey.value += 1;
    };

    /**
     * Open a widget at a starting point. A stored draft that began somewhere else is
     * kept on screen and the author is asked; a draft that no longer fits is set aside.
     * A `start` of `null` asks for no particular starting point: the draft, or Blank.
     *
     * @param {string} name
     * @param {string | null} start
     */
    async function open(name, start) {
      const editable = findEditable(name);
      let formSchema, catalog, element, authoring;
      try {
        [formSchema, catalog, element, authoring] = await Promise.all([
          editable.loadSchema(),
          editable.loadCatalog(),
          editable.loadElement(),
          editable.loadAuthoring === null ? null : editable.loadAuthoring(),
        ]);
      } catch (error) {
        // A chunk that is gone (say, after a redeploy) or a network failure. Say so,
        // rather than leave the form's loading placeholder up for good.
        console.error('[editor] a widget did not load.', error);
        loadFailed.value = true;
        return;
      }
      loadFailed.value = false;
      const tag = registerWidget(element);
      const installedWidget = registerCustomFields(authoring);

      widget.value = name;
      conflict.value = null;
      const draft = drafts.read(name, formSchema);
      discarded.value = draft !== null && 'discarded' in draft;

      if (draft !== null && 'config' in draft) {
        if (start !== null && draft.from !== start) {
          conflict.value = { from: start, label: labelOf(start) };
        }
        from.value = draft.from ?? start ?? BLANK;
        loaded.value = { name, formSchema, catalog, tag, installedWidget };
        show(draft.config);
      } else {
        from.value = start ?? BLANK;
        loaded.value = { name, formSchema, catalog, tag, installedWidget };
        show(startingConfig(name, from.value, globalThis.location.href));
      }
      writeAddress();
    }

    onMounted(async () => {
      fetch(new URL(INSTALL_RECORD_PATH, globalThis.location.href))
        .then((response) => (response.ok ? response.json() : Promise.reject(response.status)))
        .then((record) => {
          installRecord.value = record;
        })
        .catch(() => {
          installFailed.value = true;
        });
      await open(initial.widget, initial.from);
    });

    const formSchema = computed(() => loaded.value?.formSchema ?? null);
    const resolveLabel = computed(() =>
      createResolver(undefined, loaded.value?.catalog ?? {}, LOCALE),
    );
    const metadata = computed(() => editorMetadata(current.value, globalThis.location.href));
    const seam = computed(() =>
      formSchema.value === null
        ? null
        : createSeam(formSchema.value, resolveLabel.value, metadata.value),
    );

    const envelope = computed(() =>
      loaded.value === null || installRecord.value === null
        ? null
        : editorDocument({
            widget: loaded.value.name,
            config: current.value,
            formSchema: loaded.value.formSchema,
            installRecord: installRecord.value,
            href: globalThis.location.href,
          }),
    );

    const status = computed(() => {
      if (formSchema.value === null) return null;
      const raw = editorStatus(
        current.value,
        formSchema.value,
        metadata.value,
        envelope.value ?? undefined,
      );
      const label = (pointer) => entryLabel(formSchema.value, pointer, resolveLabel.value);
      return {
        valid: raw.valid,
        missing: raw.missing.map((m) => ({ pointer: m.pointer, text: label(m.pointer) })),
        invalid: raw.invalid.map((i) => {
          if (i.envelope) return { pointer: i.pointer, text: i.message, envelope: true };
          if (i.required) {
            return { pointer: i.pointer, text: fill(REQUIRED, { label: label(i.pointer) }) };
          }
          const message = seam.value?.(i.pointer, valueAt(current.value, i.pointer)) ?? i.message;
          return { pointer: i.pointer, text: `${label(i.pointer)}: ${message}` };
        }),
      };
    });

    return {
      EDITABLE,
      widget,
      from,
      entry,
      loaded,
      formSchema,
      startConfig,
      formKey,
      conflict,
      discarded,
      installFailed,
      picker,
      fromSelect,
      loadFailed,
      // Said once, politely, through a region that is always on the page: the notices
      // themselves appear and disappear, and a region that arrives with its message is
      // one many screen readers never read.
      announcement: computed(() =>
        conflict.value !== null
          ? 'You have a draft of this widget.'
          : discarded.value
            ? 'Your saved draft no longer fits this widget, so it was set aside.'
            : '',
      ),
      status,
      metadata,
      catalogs: computed(() => ({ field: { bundle: loaded.value?.catalog ?? {} } })),
      validateField: (pointer, value) => seam.value?.(pointer, value) ?? null,
      pickAsset: (request) => picker.value.open(request),
      documentText: computed(() =>
        envelope.value === null ? '' : JSON.stringify(envelope.value, null, 2),
      ),
      replaceLabel: computed(() =>
        conflict.value === null
          ? ''
          : conflict.value.from === BLANK
            ? 'Replace with a blank widget'
            : `Replace with ${conflict.value.label}`,
      ),

      onContent(content) {
        current.value = content;
        drafts.write(widget.value, content, {
          from: from.value,
          configVersion: loaded.value?.formSchema.configVersion,
        });
      },
      // Another widget opens on its own draft if it has one, and on Blank if not.
      chooseWidget(event) {
        void open(event.target.value, null);
      },
      chooseStart(event) {
        void open(widget.value, event.target.value);
      },
      keepDraft() {
        conflict.value = null;
        writeAddress();
        focusStart();
      },
      replaceDraft() {
        const target = conflict.value.from;
        drafts.clear(widget.value);
        conflict.value = null;
        from.value = target;
        show(startingConfig(widget.value, target, globalThis.location.href));
        writeAddress();
        focusStart();
      },
      startOver() {
        drafts.clear(widget.value);
        conflict.value = null;
        discarded.value = false;
        show(startingConfig(widget.value, from.value, globalThis.location.href));
      },
      focus: (pointer) => focusField(pointer),
    };
  },
});
</script>

<template>
  <div class="editor">
    <div class="editor-toolbar">
      <div class="editor-toolbar__field">
        <label for="editor-widget">Widget</label>
        <select id="editor-widget" :value="widget" @change="chooseWidget">
          <option v-for="one in EDITABLE" :key="one.name" :value="one.name">{{ one.title }}</option>
        </select>
      </div>
      <div class="editor-toolbar__field">
        <label for="editor-from">Start from</label>
        <select id="editor-from" ref="fromSelect" :value="from" @change="chooseStart">
          <option value="blank">Blank</option>
          <option v-for="example in entry?.examples ?? []" :key="example.id" :value="example.id">
            {{ example.label }}
          </option>
        </select>
      </div>
      <button type="button" class="editor-button" @click="startOver">Start over</button>
    </div>

    <p role="status" class="visually-hidden">{{ announcement }}</p>

    <p v-if="loadFailed" role="alert" class="editor-notice">
      The editor couldn’t load this widget. Reload the page to try again.
    </p>

    <div v-if="conflict" class="editor-notice" role="group" aria-labelledby="editor-conflict-text">
      <p id="editor-conflict-text">You have a draft of this widget.</p>
      <button type="button" class="editor-button" @click="keepDraft">Keep my draft</button>
      <button type="button" class="editor-button" @click="replaceDraft">{{ replaceLabel }}</button>
    </div>

    <p v-if="discarded" class="editor-notice">
      Your saved draft no longer fits this widget, so it was set aside.
    </p>

    <FormRoot
      v-if="!loadFailed"
      :key="formKey"
      layout="side-by-side"
      :ready="loaded !== null"
      :form-schema="formSchema"
      :config="startConfig"
      :catalogs="catalogs"
      :validate-field="validateField"
      :preview-tag="loaded?.tag ?? ''"
      :installed-widget="loaded?.installedWidget ?? null"
      :metadata="metadata"
      :pick-asset="pickAsset"
      @content="onContent"
    />

    <AssetPicker ref="picker" />

    <section class="editor-document" aria-labelledby="editor-document-heading">
      <h2 id="editor-document-heading">Content document</h2>
      <div v-if="status" class="editor-status">
        <p v-if="status.valid">Ready: this document is valid.</p>
        <template v-else>
          <p>Not ready yet:</p>
          <template v-if="status.missing.length !== 0">
            <h3>Missing</h3>
            <ul>
              <li v-for="item in status.missing" :key="item.pointer">
                <button type="button" class="editor-link" @click="focus(item.pointer)">
                  {{ item.text }}
                </button>
              </li>
            </ul>
          </template>
          <template v-if="status.invalid.length !== 0">
            <h3>Not valid</h3>
            <ul>
              <li v-for="item in status.invalid" :key="item.pointer">
                <span v-if="item.envelope">{{ item.text }}</span>
                <button v-else type="button" class="editor-link" @click="focus(item.pointer)">
                  {{ item.text }}
                </button>
              </li>
            </ul>
          </template>
        </template>
      </div>
      <p v-if="installFailed" role="alert">
        The install record didn’t load, so the document can’t name the widget’s module.
      </p>
      <pre v-else><code>{{ documentText }}</code></pre>
    </section>
  </div>
</template>
