<script>
import { defineComponent, onBeforeUnmount, ref, watch } from 'vue';

import FormTab from './form/FormTab.vue';
import { parseRoute } from './route.js';
import TopBar from './TopBar.vue';
import { useFolder } from './use-folder.js';
import { breakingWarning, newlyBroken } from './variations/breaking.js';
import VariationsTab from './variations/VariationsTab.vue';

export default defineComponent({
  name: 'WorkbenchApp',
  components: { FormTab, TopBar, VariationsTab },
  setup() {
    const folder = useFolder();
    const route = ref(parseRoute(location.hash));
    const onHash = () => {
      route.value = parseRoute(location.hash);
    };
    window.addEventListener('hashchange', onHash);
    onBeforeUnmount(() => window.removeEventListener('hashchange', onHash));

    /** Warnings a tab raises for the top bar, such as an edit that broke variations. */
    const warnings = ref([]);
    const setWarnings = (list) => {
      warnings.value = list;
    };

    // An edit to the settings that breaks variations which fitted before it: let it through,
    // and say what it means for content already written. The warning stays until those
    // variations fit again.
    let broken = [];
    watch(
      () => [
        folder.state.files['form-schema.json']?.hash,
        Object.keys(folder.state.checks.examples).sort().join('\n'),
      ],
      ([hash, invalid], previous) => {
        const now = invalid === '' ? [] : invalid.split('\n');
        const before = previous?.[1] ? previous[1].split('\n') : [];
        if (previous !== undefined && previous[0] !== undefined && hash !== previous[0]) {
          broken = [...new Set([...broken, ...newlyBroken(before, now)])];
        }
        broken = broken.filter((id) => now.includes(id));
        const pill = breakingWarning(broken);
        warnings.value = pill === null ? [] : [pill];
      },
    );
    return { folder, route, warnings, setWarnings };
  },
});
</script>

<template>
  <TopBar :folder="folder.state" :route="route" :warnings="warnings" />
  <div v-if="folder.state.notice" class="wb-notice" role="status">
    <p>{{ folder.state.notice }}</p>
    <button type="button" class="wb-button" @click="folder.dismiss()">Dismiss</button>
  </div>
  <main class="wb-main">
    <p v-if="!folder.state.ready" class="wb-empty">Reading the widget folder…</p>
    <FormTab
      v-else-if="route.tab === 'form'"
      :folder="folder"
      :target="route.target"
      @warnings="setWarnings"
    />
    <VariationsTab v-else :folder="folder" :target="route.target" @warnings="setWarnings" />
  </main>
</template>
