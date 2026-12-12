<script>
import { computed, defineComponent, ref, watch } from 'vue';

import { FIELD_TYPES } from '@webnubs/form-schema/vocabulary';

import { RULES_BY_FIELD, keptAsWritten } from '../model/schema-model.js';
import LabelGrid from './LabelGrid.vue';
import RuleInput from './RuleInput.vue';

/**
 * One field: its name, type, whether it is required, the rules its type offers, its labels in
 * every locale, and what the editor keeps as written. Every change is an event; the tab turns
 * each into one edit of the file.
 */
export default defineComponent({
  name: 'WorkbenchFieldEditor',
  components: { LabelGrid, RuleInput },
  props: {
    row: { type: Object, required: true },
    /** The field's subschema, as parsed. */
    node: { type: Object, required: true },
    /** Problems for this field, plain. */
    problems: { type: Array, default: () => [] },
    /** Parsed `authoring/<locale>.json`, by locale. */
    catalogs: { type: Object, required: true },
  },
  emits: [
    'rename',
    'type',
    'required',
    'rule',
    'move',
    'remove',
    'add-child',
    'label',
    'add-locale',
  ],
  setup(props, { emit }) {
    const key = ref(props.row.key);
    watch(
      () => props.row.key,
      (value) => {
        key.value = value;
      },
    );
    const rename = () => {
      const next = key.value.trim();
      if (next !== '' && next !== props.row.key) emit('rename', next);
      else key.value = props.row.key;
    };

    const rules = computed(() => RULES_BY_FIELD[props.row.field] ?? []);
    const kept = computed(() => keptAsWritten(props.node, props.row.field ?? ''));
    const holdsFields = computed(() => props.row.field === 'group' || props.row.field === 'repeat');

    const childKey = ref('');
    const childField = ref('string');
    const addChild = () => {
      emit('add-child', { key: childKey.value.trim(), field: childField.value });
      childKey.value = '';
    };

    const confirming = ref(false);

    return {
      key,
      rename,
      rules,
      kept,
      holdsFields,
      childKey,
      childField,
      addChild,
      confirming,
      FIELD_TYPES,
    };
  },
});
</script>

<template>
  <section class="wb-editor" aria-labelledby="wb-editor-heading">
    <h2 id="wb-editor-heading" class="wb-heading">Field: {{ row.key }}</h2>

    <ul v-if="problems.length > 0" class="wb-problems">
      <li v-for="problem in problems" :key="problem.text" class="wb-problem">{{ problem.text }}</li>
    </ul>

    <div class="wb-grid">
      <label for="wb-field-key">Name</label>
      <input
        id="wb-field-key"
        v-model="key"
        type="text"
        spellcheck="false"
        autocomplete="off"
        @change="rename"
      />

      <label for="wb-field-type">Type</label>
      <select id="wb-field-type" :value="row.field" @change="$emit('type', $event.target.value)">
        <option v-for="type in FIELD_TYPES" :key="type" :value="type">{{ type }}</option>
      </select>

      <span>Required</span>
      <label class="wb-check">
        <input
          type="checkbox"
          :checked="row.required"
          @change="$emit('required', $event.target.checked)"
        />
        An author must fill this in
      </label>
    </div>

    <h3 v-if="rules.length > 0" class="wb-subheading">Rules</h3>
    <RuleInput
      v-for="keyword in rules"
      :key="`${row.pointer}:${keyword}`"
      :keyword="keyword"
      :value="node[keyword]"
      :field="row.field"
      @change="$emit('rule', { keyword, value: $event })"
    />

    <h3 class="wb-subheading">Label and help</h3>
    <LabelGrid
      :annotation="node['x-grout'] ?? {}"
      :catalogs="catalogs"
      @label="$emit('label', $event)"
      @add-locale="$emit('add-locale', $event)"
    />

    <template v-if="holdsFields">
      <h3 class="wb-subheading">
        {{ row.field === 'repeat' ? 'Fields of each item' : 'Fields inside' }}
      </h3>
      <form class="wb-add" @submit.prevent="addChild">
        <label>
          <span>New field name</span>
          <input v-model="childKey" type="text" autocomplete="off" spellcheck="false" />
        </label>
        <label>
          <span>Type</span>
          <select v-model="childField">
            <option v-for="type in FIELD_TYPES" :key="type" :value="type">{{ type }}</option>
          </select>
        </label>
        <button type="submit" class="wb-button">Add field</button>
      </form>
    </template>

    <template v-if="kept.length > 0">
      <h3 class="wb-subheading">Kept as written</h3>
      <p class="wb-muted">
        The workbench has no control for these, so it leaves them exactly as they are in
        form-schema.json: {{ kept.join(', ') }}.
      </p>
    </template>

    <div class="wb-actions">
      <button type="button" class="wb-button" @click="$emit('move', -1)">Move up</button>
      <button type="button" class="wb-button" @click="$emit('move', 1)">Move down</button>
      <template v-if="!confirming">
        <button type="button" class="wb-button wb-button--danger" @click="confirming = true">
          Remove field
        </button>
      </template>
      <template v-else>
        <span role="status">Remove {{ row.key }} and everything in it?</span>
        <button type="button" class="wb-button wb-button--danger" @click="$emit('remove')">
          Yes, remove
        </button>
        <button type="button" class="wb-button" @click="confirming = false">Keep it</button>
      </template>
    </div>
  </section>
</template>
