<script>
// `slot` — the field a container places a child widget with (FORM-056). Its value is a slot
// id; what fills the slot lives on the content entry, which only a whole-asset editor holds.
//
// WITHOUT A SLOT HOST it shows the field's label and says, in the studio's words, that
// children are edited where the whole asset is open. That is the case in the gallery, the
// workbench and the harness, which edit one widget's settings: a plain paragraph, no control,
// so nobody is shown an input that looks real and stores nothing.

import { defineComponent } from 'vue';
import { useChrome } from '../editor-context.js';
import { FIELD_PROPS } from './use-field.js';

export default defineComponent({
  name: 'WnSlotField',
  props: { ...FIELD_PROPS },
  setup: () => ({ chrome: useChrome() }),
});
</script>

<template>
  <section class="wn-field wn-slot" :data-wn-field="field">
    <p class="wn-slot__label">{{ label }}</p>
    <p class="wn-slot__note">{{ chrome('studio.slot.unavailable') }}</p>
  </section>
</template>

<style>
.wn-slot {
  background-color: var(--wn-surface-panel);
  padding: var(--wn-space-md);
}

.wn-slot__label {
  margin: 0;
  font-size: var(--wn-font-size-label);
  font-weight: var(--wn-font-weight-label);
  line-height: var(--wn-line-height-label);
  overflow-wrap: anywhere;
}

.wn-slot__note {
  margin: 0;
  font-size: var(--wn-font-size-label);
  line-height: var(--wn-line-height-label);
  color: var(--wn-fg-muted);
  overflow-wrap: anywhere;
}
</style>
