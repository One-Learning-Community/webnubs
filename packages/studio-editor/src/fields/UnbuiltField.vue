<script>
// The placeholder for a field type this build of the studio does not render yet.
//
// WHY IT EXISTS AT ALL, given that a placeholder is the kind of thing this project
// otherwise refuses. The render library resolves a component node's name through
// the `library` object it is handed and, WHEN THE NAME IS NOT A MEMBER OF IT, falls
// through to resolving it as a globally registered component
// (`@formkit/vue@2.1.2`, `parseNode`: `resolve = true`). A library that covered only
// the seven field types this plan implements would therefore leave five names to be
// resolved against whatever the embedding application happens to have registered
// globally. That is a string in a widget's schema selecting code in the host's
// application — the exact hazard `adapt/builtins.js` closes at the other end by
// keeping the component names studio-owned. The library has to be TOTAL over the
// closed set, so the names without an implementation need something to point at.
//
// WHAT IT RENDERS AND WHAT IT DELIBERATELY DOES NOT. It shows the field's resolved
// label and says, in the studio's own words, that this build does not have the
// control yet. IT RENDERS NO CONTROL AND NO LABEL ELEMENT. A disabled input would
// look like the real field and let an author believe they had seen it; a `label`
// with a `for` naming nothing would be a dangling reference, which is the silent
// accessibility failure the whole of `FieldChrome.vue` is arranged against. A
// paragraph of plain text is neither.
//
// It is a stub, it is recorded as one in this plan's summary, and the plans that
// remove it are named there.

import { defineComponent } from 'vue';
import { useChrome } from '../editor-context.js';
import { FIELD_PROPS } from './use-field.js';

export default defineComponent({
  name: 'WnUnbuiltField',
  props: { ...FIELD_PROPS },
  setup: () => ({ chrome: useChrome() }),
});
</script>

<template>
  <section class="wn-field wn-unbuilt" :data-wn-field="field">
    <p class="wn-unbuilt__label">{{ label }}</p>
    <p class="wn-unbuilt__note">{{ chrome('studio.field.unbuilt') }}</p>
  </section>
</template>

<style>
.wn-unbuilt {
  background-color: var(--wn-surface-panel);
  padding: var(--wn-space-md);
}

.wn-unbuilt__label {
  margin: 0;
  font-size: var(--wn-font-size-label);
  font-weight: var(--wn-font-weight-label);
  line-height: var(--wn-line-height-label);
  overflow-wrap: anywhere;
}

.wn-unbuilt__note {
  margin: 0;
  font-size: var(--wn-font-size-label);
  line-height: var(--wn-line-height-label);
  color: var(--wn-fg-muted);
  overflow-wrap: anywhere;
}
</style>
