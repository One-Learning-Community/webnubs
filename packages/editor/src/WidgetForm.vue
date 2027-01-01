<script>
// One widget's settings form inside the whole-asset editor, with the slot host its slot fields
// use (studio-editor's slot-host.js). The host is bound to this widget: a slot field here places
// children on this widget's entry.
//
// THE FORM IS GIVEN ITS CONFIG ONCE, AT MOUNT. FormRoot keeps the author's edits itself and
// reports each one as a change; this component folds the change into the document. Handing the
// form a new config on every change would reset what it holds.

import { computed, defineComponent, h } from 'vue';
import { createResolver } from '@webnubs/studio-editor';
import { FormRoot, provideItemScope, provideSlotHost } from '@webnubs/studio-editor/components';
import { slotFieldsOf } from '@webnubs/form-schema/slot-fields';
import { useAssetEditor } from './asset-context.js';
import { applyChange } from './document.js';
import { createSeam } from './seam.js';
import { typeKey } from './check.js';

/** A plain JSON copy: the document is JSON, and Vue's reactive proxies cannot be structured-cloned. */
const plain = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

const NO_THEME = Object.freeze({ declarations: [], values: {}, host: {}, authorTheming: false, group: false });

export default defineComponent({
  name: 'WebNubsWidgetForm',
  props: { widgetId: { type: String, required: true } },
  setup(props) {
    const asset = useAssetEditor();
    const entry = () => asset.entry(props.widgetId);
    const bundle = computed(() => asset.bundleFor(typeKey(entry())));
    const initial = plain(entry()?.config ?? {});
    let current = initial;
    const theme = bundle.value?.tokens ?? NO_THEME;
    const themed = theme.authorTheming && theme.declarations.length !== 0;
    let tokens = { ...theme.values, ...(entry()?.tokens ?? {}) };

    provideSlotHost(asset.slotHostFor(props.widgetId));
    // A child's form sits inside its parent's repeat item, and pointers inside an item are
    // composed with the item's scope. Each widget's settings start at their own root.
    provideItemScope('', 0);

    const resolver = computed(() => createResolver(undefined, bundle.value?.catalog ?? {}, asset.locale()));
    const seam = (pointer, value) =>
      createSeam(bundle.value.formSchema, resolver.value, asset.metadata())(pointer, value);

    function commit() {
      const formSchema = bundle.value.formSchema;
      // Read before the change: only a slot this config placed may be dropped by the sync.
      const previous = plain(entry()?.config ?? {});
      asset.update((doc) => asset.ops.setConfig(doc, props.widgetId, current, formSchema.configVersion, themed ? tokens : undefined));
      const fields = slotFieldsOf(formSchema);
      if (fields.length > 0) asset.update((doc) => asset.ops.syncSlots(doc, props.widgetId, fields, previous));
    }

    return () => {
      const ready = bundle.value?.formSchema;
      if (!ready) return h('p', { class: 'wn-asset__loading' }, asset.chrome(bundle.value?.failed ? 'studio.slot.failed' : 'studio.asset.loading'));
      return h('div', { class: 'wn-asset__form', 'data-wn-widget': props.widgetId }, [
        h(FormRoot, {
          formSchema: bundle.value.formSchema,
          config: initial,
          catalogs: { field: { bundle: bundle.value.catalog ?? {} } },
          locale: asset.locale(),
          ready: true,
          validateField: seam,
          listErrors: asset.listErrorsFor(props.widgetId),
          installedWidget: {
            customFieldTags: bundle.value.module?.customFieldTags ?? [],
            customFieldElements: bundle.value.customFieldElements ?? {},
          },
          pickAsset: asset.pickAsset,
          metadata: asset.metadata(),
          publish: null,
          tokenDeclarations: theme.declarations,
          tokens,
          authorTheming: theme.authorTheming,
          themeGroup: theme.group,
          tokenBaseline: theme.host,
          onChange: (change) => {
            current = applyChange(current, change);
            commit();
          },
          onTokens: (next) => {
            tokens = next;
            commit();
          },
        }),
      ]);
    };
  },
});

</script>
