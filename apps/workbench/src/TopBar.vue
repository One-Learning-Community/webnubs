<script>
import { computed, defineComponent } from 'vue';

import { routeHash } from './route.js';
import { statusPills } from './status.js';

export default defineComponent({
  name: 'WorkbenchTopBar',
  props: {
    folder: { type: Object, required: true },
    route: { type: Object, required: true },
    /** Extra pills from a tab, such as the breaking-change warning. */
    warnings: { type: Array, default: () => [] },
  },
  setup(props) {
    const pills = computed(() =>
      props.folder.ready ? [...statusPills(props.folder), ...props.warnings] : [],
    );
    return { pills, routeHash };
  },
});
</script>

<template>
  <header class="wb-bar">
    <h1 class="wb-bar__name">{{ folder.name || 'Widget workbench' }}</h1>
    <nav class="wb-bar__tabs" aria-label="Workbench">
      <a
        :href="routeHash({ tab: 'form', target: '' })"
        :aria-current="route.tab === 'form' ? 'page' : undefined"
        >Form</a
      >
      <a
        :href="routeHash({ tab: 'variations', target: '' })"
        :aria-current="route.tab === 'variations' ? 'page' : undefined"
        >Variations</a
      >
    </nav>
    <ul class="wb-bar__status" aria-label="Status">
      <li v-for="pill in pills" :key="pill.text" :class="`wb-pill wb-pill--${pill.tone}`">
        {{ pill.text }}
      </li>
    </ul>
  </header>
</template>
