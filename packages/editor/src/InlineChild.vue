<script>
// A single (non-container) child, shown in place inside its parent's slot field: its label,
// which the parent's entry holds (ENVELOPE-032), and its own settings form.

import { computed, defineComponent, h } from 'vue';
import { useAssetEditor } from './asset-context.js';
import WidgetForm from './WidgetForm.vue';

export default defineComponent({
  name: 'WebNubsInlineChild',
  props: { slotId: { type: String, required: true } },
  setup(props) {
    const asset = useAssetEditor();
    const found = computed(() => asset.slot(props.slotId));
    const id = `wn-asset-label-${props.slotId}`;
    return () => {
      const at = found.value;
      if (at === null) return null;
      return h('div', { class: 'wn-asset__child' }, [
        h('label', { class: 'wn-asset__child-label', for: id }, asset.chrome('studio.asset.label')),
        h('input', {
          id,
          class: 'wn-control',
          type: 'text',
          value: at.slot.label,
          onInput: (event) => asset.update((doc) => asset.ops.setLabel(doc, at.parentId, props.slotId, event.target.value)),
        }),
        h(WidgetForm, { widgetId: at.slot.childWidgetId, key: at.slot.childWidgetId }),
      ]);
    };
  },
});
</script>
