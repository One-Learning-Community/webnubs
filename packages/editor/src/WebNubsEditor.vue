<script>
// The WebNubs editor: one widget instance, opened, edited, previewed and checked. The host owns
// saving. See README.md for the props, the `content` event, `check()`, `announce()` and the
// `actions` slot; the work itself is EditorInstance.vue.
//
// A NEW INSTANCE FOR NEW INPUTS. Opening reads the widget's files, runs its upgrade steps and
// boots a preview, once. A host that reuses this component for another asset (a single-page
// app moving from asset A to asset B) changes the props under it, and an editor that kept A's
// opened settings would hand A's settings to a save meant for B. So any change to the inputs
// other than `problems` mounts a fresh EditorInstance, which opens what it is given. `problems`
// is the one prop read live: it is the host's answer to the current editor's last save.
//
// COMPARED BY VALUE, NOT BY OBJECT. The inputs are plain JSON, and a host template that writes
// them as inline objects makes new ones on every render; comparing objects would reopen the
// editor on every keystroke. The functions (`pickAsset`, and `loadViewer` for tests) never
// reopen it: `pickAsset` is handed down live, and `loadViewer` is only read when opening.

import { defineComponent, h, ref, watch } from 'vue';
import EditorInstance from './EditorInstance.vue';
import { loadViewer as loadPageViewer } from './viewer.js';

export default defineComponent({
  name: 'WebNubsEditor',
  inheritAttrs: false,
  props: {
    widget: { type: Object, required: true },
    module: { type: Object, required: true },
    files: { type: Object, required: true },
    locale: { type: String, required: true },
    preview: { type: Object, required: true },
    tokens: { type: Object, default: null },
    pickAsset: { type: Function, default: null },
    /**
     * The content envelope's `metadata` block, or null. Read live and NOT part of what reopens
     * the editor: a host adds an entry to `metadata.assets` when an author picks an image, and
     * that must not throw away the form. See EditorInstance.vue.
     */
    metadata: { type: Object, default: null },
    problems: { type: Object, default: null },
    /** FOR TESTS ONLY: how the page's viewer is loaded. See EditorInstance.vue. */
    loadViewer: { type: Function, default: loadPageViewer },
  },
  emits: ['content'],
  setup(props, { emit, expose, slots }) {
    const instance = ref(null);
    const opening = ref(0);

    watch(
      () => JSON.stringify([props.widget, props.module, props.files, props.locale, props.preview, props.tokens]),
      (next, previous) => {
        if (next !== previous) opening.value += 1;
      },
    );

    expose({
      /** The publish checks of the editor as it is now. See EditorInstance.vue. */
      check: () => instance.value.check(),
      /** Speak through the form's one live region. */
      announce: (text) => instance.value?.announce(text),
    });

    return () =>
      h(
        EditorInstance,
        {
          key: opening.value,
          ref: instance,
          widget: props.widget,
          module: props.module,
          files: props.files,
          locale: props.locale,
          preview: props.preview,
          tokens: props.tokens,
          pickAsset: props.pickAsset,
          metadata: props.metadata,
          problems: props.problems,
          loadViewer: props.loadViewer,
          onContent: (detail) => emit('content', detail),
        },
        slots,
      );
  },
});
</script>
