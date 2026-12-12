<script>
import { defineComponent } from 'vue';

/** What the widget reported, newest first: telemetry, saves, discards and errors. */
export default defineComponent({
  name: 'WorkbenchEventLog',
  props: {
    entries: { type: Array, required: true },
  },
  emits: ['clear'],
});
</script>

<template>
  <section class="wb-log" aria-labelledby="wb-log-heading">
    <div class="wb-log__head">
      <h2 id="wb-log-heading" class="wb-heading">What the widget reported</h2>
      <button type="button" class="wb-button wb-button--quiet" @click="$emit('clear')">
        Clear
      </button>
    </div>
    <ol v-if="entries.length > 0" class="wb-log__list">
      <li v-for="(entry, index) in entries" :key="index" :class="`wb-log__${entry.kind}`">
        <span class="wb-log__time">{{ entry.time }}</span>
        <span class="wb-log__kind">{{ entry.kind }}</span>
        <code>{{ entry.text }}</code>
      </li>
    </ol>
    <p v-else class="wb-muted">Nothing yet. Use the widget and its events show here.</p>
  </section>
</template>
