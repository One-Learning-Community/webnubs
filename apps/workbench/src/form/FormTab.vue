<script>
import { computed, defineComponent, ref } from 'vue';

import { createResolver } from '@webnubs/studio-editor';
import { FormRoot } from '@webnubs/studio-editor/components';

import { createSeam } from '../../../studio-harness/src/editor-seam.js';
import { renameLabelKeys, setLabel } from '../model/labels.js';
import {
  addField,
  changeFieldType,
  labelPrefix,
  listFields,
  moveField,
  relabelField,
  removeField,
  renameField,
  setRequired,
  setRule,
} from '../model/schema-model.js';
import { routeHash } from '../route.js';
import { catalogsOf, problemsByField } from '../status.js';
import FieldEditor from './FieldEditor.vue';
import FieldList from './FieldList.vue';

const SCHEMA = 'form-schema.json';

const parse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

/** The value at a path, own properties only. */
const at = (doc, path) =>
  path.reduce(
    (node, token) =>
      node !== null && typeof node === 'object' && Object.hasOwn(node, token)
        ? node[token]
        : undefined,
    doc,
  );

/**
 * The Form tab: the field list, the selected field's editor, and the authoring form an author
 * will get, drawn live by the studio's own form.
 */
export default defineComponent({
  name: 'WorkbenchFormTab',
  components: { FieldEditor, FieldList, FormRoot },
  props: {
    folder: { type: Object, required: true },
    target: { type: String, default: '' },
  },
  emits: ['warnings'],
  setup(props) {
    const state = props.folder.state;
    const schemaText = computed(() => state.files[SCHEMA]?.text ?? '');
    const doc = computed(() => parse(schemaText.value));
    const rows = computed(() => (doc.value === null ? [] : listFields(doc.value)));
    const selected = computed(() => rows.value.find((row) => row.pointer === props.target) ?? null);
    const node = computed(() =>
      selected.value === null ? null : (at(doc.value, selected.value.path) ?? {}),
    );
    const catalogs = computed(() => catalogsOf(state.files));
    const placed = computed(() => problemsByField(rows.value, state.checks.schema));
    const fallbackPrefix = computed(() => state.name.split('/').at(-1) ?? 'widget');

    /** The last edit's refusal, in plain words, shown above the editor. */
    const refusal = ref('');

    /** Apply one edit to the schema's text; a refused edit says why and changes nothing. */
    const edit = (change) => {
      refusal.value = '';
      try {
        props.folder.write(SCHEMA, change(schemaText.value));
        return true;
      } catch (error) {
        refusal.value = error instanceof Error ? error.message : String(error);
        return false;
      }
    };

    const select = (pointer) => {
      location.hash = routeHash({ tab: 'form', target: pointer });
    };

    /** The pointer of `key` under `parentPointer` in the schema as it now is. */
    const pointerOf = (parentPointer, key) =>
      listFields(parse(schemaText.value) ?? {}).find(
        (row) => row.parentPointer === parentPointer && row.key === key,
      )?.pointer ?? '';

    const add = ({ parentPointer, key, field }) => {
      const prefix = labelPrefix(doc.value, fallbackPrefix.value);
      if (edit((text) => addField(text, parentPointer, { key, field }, prefix))) {
        select(pointerOf(parentPointer, key));
      }
    };

    const rename = (newKey) => {
      const row = selected.value;
      let renames = [];
      const ok = edit((text) => {
        const renamed = renameField(text, row.pointer, newKey);
        const newPointer = listFields(parse(renamed)).find(
          (candidate) => candidate.parentPointer === row.parentPointer && candidate.key === newKey,
        ).pointer;
        const relabelled = relabelField(renamed, newPointer, row.key, newKey);
        renames = relabelled.renames;
        return relabelled.text;
      });
      if (!ok) return;
      // The catalogs follow, in every locale that has the keys.
      const texts = Object.fromEntries(
        Object.keys(catalogs.value).map((locale) => [
          locale,
          state.files[`authoring/${locale}.json`].text,
        ]),
      );
      let next = texts;
      for (const [from, to] of renames) next = renameLabelKeys(next, from, to);
      for (const [locale, text] of Object.entries(next)) {
        if (text !== texts[locale]) props.folder.write(`authoring/${locale}.json`, text);
      }
      select(pointerOf(row.parentPointer, newKey));
    };

    const onLabel = ({ locale, key, value }) => {
      const path = `authoring/${locale}.json`;
      try {
        props.folder.write(path, setLabel(state.files[path].text, key, value));
      } catch (error) {
        refusal.value = error instanceof Error ? error.message : String(error);
      }
    };

    const addLocale = async (locale) => {
      const path = `authoring/${locale}.json`;
      if (state.files[path] === undefined) await props.folder.create(path, '{}\n');
    };

    const remove = () => {
      const row = selected.value;
      if (edit((text) => removeField(text, row.pointer))) select(row.parentPointer);
    };

    const onType = (field) => edit((text) => changeFieldType(text, selected.value.pointer, field));
    const onRequired = (on) => edit((text) => setRequired(text, selected.value.pointer, on));
    const onRule = ({ keyword, value }) =>
      edit((text) => setRule(text, selected.value.pointer, keyword, value));
    const onMove = (direction) =>
      edit((text) => moveField(text, selected.value.pointer, direction));
    const onAddChild = (spec) => add({ parentPointer: selected.value.pointer, ...spec });

    // The author's preview.
    const previewLocale = ref('en');
    const locales = computed(() => Object.keys(catalogs.value).sort());
    const bundle = computed(() => catalogs.value[previewLocale.value] ?? {});
    const resolveLabel = computed(() =>
      createResolver(undefined, bundle.value, previewLocale.value),
    );
    const seam = computed(() =>
      doc.value === null ? null : createSeam(doc.value, resolveLabel.value, null),
    );
    const validateField = (pointer, value) => seam.value?.(pointer, value) ?? null;
    const previewKey = computed(
      () => `${previewLocale.value}:${schemaText.value}:${JSON.stringify(bundle.value)}`,
    );
    const previewable = computed(() => doc.value !== null && state.problems[SCHEMA] === undefined);
    const schemaProblem = computed(() => state.problems[SCHEMA]);

    return {
      rows,
      selected,
      node,
      catalogs,
      placed,
      refusal,
      select,
      add,
      rename,
      remove,
      onLabel,
      addLocale,
      onType,
      onRequired,
      onRule,
      onMove,
      onAddChild,
      doc,
      previewLocale,
      locales,
      bundle,
      validateField,
      previewKey,
      previewable,
      schemaProblem,
    };
  },
});
</script>

<template>
  <div class="wb-columns wb-columns--form">
    <div class="wb-column">
      <FieldList
        :rows="rows"
        :selected="selected?.pointer ?? ''"
        :problems="placed.byField"
        @select="select"
        @add="add"
      />
      <ul
        v-if="placed.unplaced.length > 0"
        class="wb-problems"
        aria-label="Problems with the whole form"
      >
        <li v-for="problem in placed.unplaced" :key="problem.text" class="wb-problem">
          {{ problem.text }}
        </li>
      </ul>
    </div>

    <div class="wb-column">
      <p v-if="schemaProblem" class="wb-problem" role="alert">{{ schemaProblem }}</p>
      <p v-if="refusal" class="wb-problem" role="alert">{{ refusal }}</p>
      <FieldEditor
        v-if="selected && node"
        :key="selected.pointer"
        :row="selected"
        :node="node"
        :problems="placed.byField[selected.pointer] ?? []"
        :catalogs="catalogs"
        @rename="rename"
        @type="onType"
        @required="onRequired"
        @rule="onRule"
        @move="onMove"
        @remove="remove"
        @add-child="onAddChild"
        @label="onLabel"
        @add-locale="addLocale"
      />
      <p v-else class="wb-muted">Choose a field to edit it, or add one.</p>
    </div>

    <div class="wb-column wb-column--panel">
      <div class="wb-preview-head">
        <h2 class="wb-heading">What an author sees</h2>
        <label>
          <span>Locale</span>
          <select v-model="previewLocale">
            <option v-for="locale in locales" :key="locale" :value="locale">{{ locale }}</option>
          </select>
        </label>
      </div>
      <FormRoot
        v-if="previewable"
        :key="previewKey"
        :ready="true"
        :form-schema="doc"
        :config="{}"
        :catalogs="{ field: { bundle } }"
        :locale="previewLocale"
        :validate-field="validateField"
      />
      <p v-else class="wb-muted">The preview comes back when form-schema.json is valid JSON.</p>
    </div>
  </div>
</template>
