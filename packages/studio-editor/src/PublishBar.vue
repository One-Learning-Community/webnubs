<script>
// The one accent-filled control on the screen.
//
// WHY THE CONTROL LIVES IN THIS PACKAGE AND THE TRANSACTION DOES NOT. UI-SPEC L-0
// gives the screen exactly one primary visual anchor, and it earns that position by
// being the only accent-filled element present — which is a claim about the accent
// token, and the accent token lives here, in the layer that defines it and in the
// stylesheet whose contrast ratios were computed against it. An embedder that drew
// its own publish button would be making that claim in a file where nothing can check
// it, and the focus ring's 2px offset — which is what lets the ring clear 1.4.11's 3:1
// on an accent fill at all — is exactly the detail that gets dropped in the copy.
//
// WHAT IT DELIBERATELY DOES NOT DECIDE: whether publishing is allowed, and what
// publishing means. The gate is `FormRoot.vue`'s and the transaction is the
// embedder's. This file is a submit control, its busy state, and nothing else.
//
// THE BUSY STATE IS A REAL LATCH AND NOT A DISABLED ATTRIBUTE (E5, loading). The
// obvious implementation disables the button while a publish is in flight and relies
// on the disabled attribute to refuse the second press. It does not work: the
// framework applies an attribute on the next flush, so a second activation dispatched
// in the SAME task — a double click, a held Enter key, an impatient person — arrives
// while the button in the document is still enabled. So `FormRoot` refuses re-entry on
// a variable it sets synchronously, and this component's `disabled` is what a person
// sees rather than what enforces anything. Both are needed and only one of them is a
// guarantee.
//
// ONLY THE OUTCOME IS ANNOUNCED. There is no "publishing…" message: the live region
// is the channel for things a person cannot see happening, and a person who just
// pressed a button knows they pressed it. `aria-busy` on the control is the standard
// way to say it without occupying the one channel A-4 gives the whole editor.

import { defineComponent } from 'vue';
import { useChrome } from './editor-context.js';

export default defineComponent({
  name: 'WnPublishBar',
  props: {
    /** Whether a publish attempt is in flight. Presentation; see this file's header. */
    busy: { type: Boolean, default: false },
    /** The id of the form this submits, for a bar drawn outside it. */
    form: { type: String, default: undefined },
  },
  setup: () => ({ chrome: useChrome() }),
});
</script>

<template>
  <!--
    `type="submit"`, so the form's own submit path is the ONE route to a publish
    attempt. A click handler here would be a second route, and the two would disagree
    the first time somebody pressed Enter in a text field — which submits the form,
    which is the platform behaviour an authoring surface should keep.
  -->
  <div class="wn-publish-bar">
    <button
      type="submit"
      :form="form"
      class="wn-button wn-button--publish"
      :disabled="busy"
      :aria-busy="busy ? 'true' : undefined"
    >
      {{ chrome('studio.publish.cta') }}
    </button>
  </div>
</template>

<style>
.wn-publish-bar {
  display: flex;
  justify-content: flex-end;
  /* Drawn after the form, outside it, as wide as it and padded as it is, so the button's edge
   * meets the fields' edge. */
  box-sizing: border-box;
  inline-size: 100%;
  max-inline-size: var(--wn-form-max-inline-size);
  margin-inline: auto;
  padding-inline: var(--wn-space-md);
  /* The form-to-publish-bar step in UI-SPEC's spacing scale. The bar is set apart from
   * the last field by more than any two fields are set apart from each other, because
   * pressing it is the irreversible act on the page. */
  margin-block-start: var(--wn-space-3xl);
}

/*
 * THE ACCENT'S FIRST RESERVED USE, AND THE ONLY FILLED CONTROL THIS PACKAGE DRAWS.
 * Every other interactive element — add, remove, move, the migration disclosure, the
 * refusal's own entries — is neutral, which is what keeps the accent meaning "the
 * thing to press" rather than "this is interactive".
 *
 * TWO CLASSES, NOT ONE. The neutral `.wn-button` rule lives in FieldChrome and the built
 * stylesheet emits it after this file's rules; at equal specificity its transparent fill won and
 * the Publish button drew as an outlined neutral one. A host that puts these classes on its own
 * button (the editor has no Publish bar of its own) gets the fill too.
 */
.wn-button.wn-button--publish {
  color: var(--wn-on-accent);
  background-color: var(--wn-accent);
  border-color: var(--wn-accent);
  font-weight: var(--wn-font-weight-label);
}

/*
 * The disabled busy state keeps the accent fill and drops to the muted-on-accent
 * reading the platform gives it, rather than falling back to the shared
 * `.wn-button:disabled` grey. A control that changes colour entirely while a request
 * is in flight reads as a different control having appeared.
 */
.wn-button.wn-button--publish:disabled {
  color: var(--wn-on-accent);
  background-color: var(--wn-accent);
  border-color: var(--wn-accent);
  opacity: 0.6;
}
</style>
