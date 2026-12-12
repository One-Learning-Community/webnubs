<script>
import { defineComponent, ref } from 'vue';

import { FIELD_TYPES } from '@webnubs/form-schema/vocabulary';

/**
 * The form's fields, indented under their group or repeat, with each field's problems beside
 * it, and a way to add one at the top level.
 */
export default defineComponent({
  name: 'WorkbenchFieldList',
  props: {
    rows: { type: Array, required: true },
    selected: { type: String, default: '' },
    /** Problems by field pointer. */
    problems: { type: Object, required: true },
  },
  emits: ['select', 'add'],
  setup(_props, { emit }) {
    const key = ref('');
    const field = ref('string');
    const add = () => {
      emit('add', { parentPointer: '', key: key.value.trim(), field: field.value });
      key.value = '';
    };
    return { key, field, add, FIELD_TYPES };
  },
});
</script>

<template>
  <section aria-labelledby="wb-fields-heading">
    <h2 id="wb-fields-heading" class="wb-heading">Fields</h2>
    <ol class="wb-fields">
      <li
        v-for="row in rows"
        :key="row.pointer"
        :style="{ paddingInlineStart: `${row.depth * 16}px` }"
      >
        <button
          type="button"
          class="wb-field"
          :aria-current="row.pointer === selected ? 'true' : undefined"
          @click="$emit('select', row.pointer)"
        >
          <span class="wb-field__key">{{ row.key }}</span>
          <span class="wb-field__type">{{ row.field ?? 'no type' }}</span>
          <span v-if="row.required" class="wb-field__required" title="Required">*</span>
          <span v-if="problems[row.pointer]" class="wb-field__flag">
            {{ problems[row.pointer].length }}
            {{ problems[row.pointer].length === 1 ? 'problem' : 'problems' }}
          </span>
        </button>
      </li>
    </ol>
    <p v-if="rows.length === 0" class="wb-muted">No fields yet.</p>
    <form class="wb-add" @submit.prevent="add">
      <label>
        <span>New field name</span>
        <input v-model="key" type="text" autocomplete="off" spellcheck="false" />
      </label>
      <label>
        <span>Type</span>
        <select v-model="field">
          <option v-for="type in FIELD_TYPES" :key="type" :value="type">{{ type }}</option>
        </select>
      </label>
      <button type="submit" class="wb-button">Add field</button>
    </form>
  </section>
</template>
