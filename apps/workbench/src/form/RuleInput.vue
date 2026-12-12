<script>
import { computed, defineComponent, ref, watch } from 'vue';

import { IMPLEMENTED_FORMATS } from '@webnubs/form-schema/vocabulary';

/** Keywords whose value is a whole number. */
const INTEGERS = new Set(['minLength', 'maxLength', 'minItems', 'maxItems']);
/** Keywords whose value is any number. */
const NUMBERS = new Set(['minimum', 'maximum', 'multipleOf']);

/**
 * One rule of a field: a number, a format, a list of choices or a default value. Empty means
 * the keyword is removed from the schema.
 */
export default defineComponent({
  name: 'WorkbenchRuleInput',
  props: {
    keyword: { type: String, required: true },
    value: { type: null, default: undefined },
    /** The field's type, which decides what a default is. */
    field: { type: String, required: true },
  },
  emits: ['change'],
  setup(props, { emit }) {
    const id = `wb-rule-${props.keyword}`;
    const kind = computed(() => {
      if (INTEGERS.has(props.keyword) || NUMBERS.has(props.keyword)) return 'number';
      if (props.keyword === 'format') return 'format';
      if (props.keyword === 'enum') return 'choices';
      if (props.keyword === 'default' && props.field === 'boolean') return 'boolean';
      if (props.keyword === 'default' && props.field === 'number') return 'number';
      return 'text';
    });

    const text = ref('');
    const choices = ref([]);
    watch(
      () => props.value,
      (value) => {
        text.value = value === undefined ? '' : String(value);
        choices.value = Array.isArray(value) ? value.map(String) : [];
      },
      { immediate: true },
    );

    const commitNumber = () => {
      // A number input's v-model hands back a number, or '' when it is empty.
      if (String(text.value).trim() === '') return emit('change', undefined);
      const number = Number(text.value);
      if (!Number.isFinite(number)) return undefined;
      emit('change', INTEGERS.has(props.keyword) ? Math.trunc(number) : number);
      return undefined;
    };
    const commitText = () => emit('change', text.value === '' ? undefined : text.value);
    const commitChoices = () => {
      const list = choices.value.map((choice) => choice.trim()).filter((choice) => choice !== '');
      emit('change', list.length === 0 ? undefined : [...new Set(list)]);
    };
    const addChoice = () => {
      choices.value = [...choices.value, `choice-${choices.value.length + 1}`];
      commitChoices();
    };
    const removeChoice = (index) => {
      choices.value = choices.value.filter((_choice, at) => at !== index);
      commitChoices();
    };

    return {
      id,
      kind,
      text,
      choices,
      commitNumber,
      commitText,
      commitChoices,
      addChoice,
      removeChoice,
      IMPLEMENTED_FORMATS,
    };
  },
});
</script>

<template>
  <div class="wb-rule">
    <template v-if="kind === 'choices'">
      <fieldset class="wb-choices">
        <legend>Choices</legend>
        <div v-for="(choice, index) in choices" :key="index" class="wb-choice">
          <input
            v-model="choices[index]"
            type="text"
            :aria-label="`Choice ${index + 1}`"
            spellcheck="false"
            @change="commitChoices"
          />
          <button
            type="button"
            class="wb-button wb-button--quiet"
            :aria-label="`Remove choice ${choice}`"
            @click="removeChoice(index)"
          >
            Remove
          </button>
        </div>
        <button type="button" class="wb-button" @click="addChoice">Add a choice</button>
      </fieldset>
    </template>
    <template v-else>
      <label :for="id">{{ keyword }}</label>
      <select v-if="kind === 'format'" :id="id" v-model="text" @change="commitText">
        <option value="">(none)</option>
        <option v-for="format in IMPLEMENTED_FORMATS" :key="format" :value="format">
          {{ format }}
        </option>
      </select>
      <select
        v-else-if="kind === 'boolean'"
        :id="id"
        :value="value === undefined ? '' : String(value)"
        @change="
          $emit('change', $event.target.value === '' ? undefined : $event.target.value === 'true')
        "
      >
        <option value="">(none)</option>
        <option value="true">true</option>
        <option value="false">false</option>
      </select>
      <input
        v-else-if="kind === 'number'"
        :id="id"
        v-model="text"
        type="number"
        step="any"
        @change="commitNumber"
      />
      <input v-else :id="id" v-model="text" type="text" @change="commitText" />
    </template>
  </div>
</template>
