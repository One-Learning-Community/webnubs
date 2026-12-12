<script>
import { defineComponent, ref } from 'vue';

/** The widget's variations, each marked when its config no longer fits. */
export default defineComponent({
  name: 'WorkbenchVariationList',
  props: {
    /** `[{id, label, problems: [{text}], discarded}]`. */
    variations: { type: Array, required: true },
    selected: { type: String, default: '' },
  },
  emits: ['select', 'create'],
  setup(_props, { emit }) {
    const label = ref('');
    const create = () => {
      if (label.value.trim() !== '') emit('create', label.value.trim());
      label.value = '';
    };
    return { label, create };
  },
});
</script>

<template>
  <section aria-labelledby="wb-variations-heading">
    <h2 id="wb-variations-heading" class="wb-heading">Variations</h2>
    <ol class="wb-fields">
      <li v-for="variation in variations" :key="variation.id">
        <button
          type="button"
          class="wb-field"
          :aria-current="variation.id === selected ? 'true' : undefined"
          @click="$emit('select', variation.id)"
        >
          <span class="wb-field__key">{{ variation.label }}</span>
          <span class="wb-field__type">{{ variation.id }}</span>
          <span v-if="variation.problems.length > 0" class="wb-field__flag">
            Doesn't fit the settings
          </span>
          <span v-if="variation.discarded" class="wb-field__flag"> Saved state not accepted </span>
        </button>
      </li>
    </ol>
    <p v-if="variations.length === 0" class="wb-muted">No variations yet.</p>
    <form class="wb-add" @submit.prevent="create">
      <label>
        <span>New variation</span>
        <input v-model="label" type="text" autocomplete="off" placeholder="A name for it" />
      </label>
      <button type="submit" class="wb-button">Add</button>
    </form>
  </section>
</template>
