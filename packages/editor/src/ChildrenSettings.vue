<script>
// The "Children" group every container gets after its own fields: how its children score
// (aggregationPolicy), what an unanswered child counts as (unattemptedChildPolicy), both
// required with no default (ENVELOPE-033/034), and "Require answers to continue". Gates that
// are not that pattern are listed in plain words, with an offer to replace them.
//
// Children the settings do not place (a container migrated from a revision that kept them only
// in `slots`) are listed first, each with Place (a new step holding it, where the form's shape
// allows) and Remove (asked first: it removes the child and everything in it). Until each is
// settled the host refuses every save (ENVELOPE-048).

import { computed, defineComponent, h, nextTick, ref } from 'vue';
import { fill, fillDefaults } from '@webnubs/studio-editor';
import { slotFieldsOf } from '@webnubs/form-schema/slot-fields';
import { useAssetEditor } from './asset-context.js';
import { gatesMode } from './gates.js';
import { typeKey } from './open/content.js';

const SCORING = ['mean', 'all-or-nothing', 'best-of'];
const SKIPPED = ['exclude-from-denominator', 'count-as-zero'];

export default defineComponent({
  name: 'WebNubsChildrenSettings',
  props: { widgetId: { type: String, required: true } },
  setup(props) {
    const asset = useAssetEditor();
    const entry = computed(() => asset.entry(props.widgetId));
    const ids = computed(() => (entry.value?.slots ?? []).map((slot) => slot.slotId));
    const mode = computed(() => gatesMode(entry.value?.gates, ids.value));
    const chrome = asset.chrome;
    const label = (slotId) => entry.value?.slots?.find((s) => s.slotId === slotId)?.label || slotId;
    const slotFields = computed(() => {
      const formSchema = entry.value ? asset.bundleFor(typeKey(entry.value))?.formSchema : null;
      return formSchema ? slotFieldsOf(formSchema) : [];
    });
    const unplaced = computed(() => (entry.value ? asset.ops.unplacedSlots({ widgets: [entry.value] }, props.widgetId, slotFields.value) : []));
    const confirming = ref('');

    function place(slotId) {
      let placed = false;
      asset.update((doc) => {
        const next = asset.ops.placeSlot(doc, props.widgetId, slotFields.value, slotId);
        placed = next !== null;
        if (next === null) return doc;
        // Placing may have added a list item, which starts with its required defaults (FORM-068).
        const { config, configVersion } = next.widgets.find((w) => w.widgetId === props.widgetId);
        const { formSchema } = asset.bundleFor(typeKey(entry.value));
        return asset.ops.setConfig(next, props.widgetId, fillDefaults(config, formSchema), configVersion);
      });
      if (placed) asset.refreshForm();
    }

    async function askRemove(slotId) {
      confirming.value = slotId;
      await nextTick();
      document.getElementById(`wn-children-confirm-${props.widgetId}-${slotId}`)?.focus();
    }

    async function cancelRemove(slotId) {
      confirming.value = '';
      await nextTick();
      document.getElementById(`wn-children-remove-${props.widgetId}-${slotId}`)?.focus();
    }

    function remove(slotId) {
      confirming.value = '';
      asset.update((doc) => asset.ops.clearSlot(doc, props.widgetId, slotId));
    }

    const canPlace = (slotId) =>
      entry.value !== null && asset.ops.placeSlot({ widgets: [entry.value] }, props.widgetId, slotFields.value, slotId) !== null;

    const unplacedList = () =>
      h('div', { class: 'wn-children__unplaced' }, [
        h('p', { class: 'wn-children__label' }, chrome('studio.children.unplaced')),
        h('p', { class: 'wn-children__note' }, chrome('studio.children.unplaced.note')),
        h(
          'ul',
          unplaced.value.map((slot) =>
            h('li', { key: slot.slotId }, [
              h('span', { class: 'wn-children__unplaced-name' }, slot.label || slot.slotId),
              confirming.value === slot.slotId
                ? h('span', { class: 'wn-children__confirm', onKeydown: (e) => e.key === 'Escape' && cancelRemove(slot.slotId) }, [
                    h('span', chrome('studio.slot.confirm.question')),
                    h(
                      'button',
                      { id: `wn-children-confirm-${props.widgetId}-${slot.slotId}`, type: 'button', class: 'wn-button wn-button--danger', onClick: () => remove(slot.slotId) },
                      chrome('studio.slot.confirm.confirm'),
                    ),
                    h('button', { type: 'button', class: 'wn-button', onClick: () => cancelRemove(slot.slotId) }, chrome('studio.repeat.confirm.cancel')),
                  ])
                : [
                    canPlace(slot.slotId)
                      ? h('button', { type: 'button', class: 'wn-button', onClick: () => place(slot.slotId) }, chrome('studio.children.unplaced.place'))
                      : null,
                    h(
                      'button',
                      { id: `wn-children-remove-${props.widgetId}-${slot.slotId}`, type: 'button', class: 'wn-button', onClick: () => askRemove(slot.slotId) },
                      chrome('studio.slot.remove'),
                    ),
                  ],
            ]),
          ),
        ),
      ]);

    const select = (key, options, prefix) => {
      const id = `wn-children-${key}-${props.widgetId}`;
      return h('div', { class: 'wn-field' }, [
        h('label', { for: id, class: 'wn-children__label' }, chrome(`studio.children.${prefix}`)),
        h(
          'select',
          {
            id,
            class: 'wn-control',
            required: true,
            value: entry.value?.[key] ?? '',
            onChange: (event) => asset.update((doc) => asset.ops.setPolicies(doc, props.widgetId, { [key]: event.target.value })),
          },
          [
            h('option', { value: '', disabled: true }, chrome('studio.children.choose')),
            ...options.map((value) => h('option', { value }, chrome(`studio.children.${prefix}.${value}`))),
          ],
        ),
      ]);
    };

    return () => {
      if (!entry.value) return null;
      const switchId = `wn-children-gates-${props.widgetId}`;
      return h('fieldset', { class: 'wn-children' }, [
        h('legend', chrome('studio.children.heading')),
        unplaced.value.length > 0 ? unplacedList() : null,
        select('aggregationPolicy', SCORING, 'scoring'),
        select('unattemptedChildPolicy', SKIPPED, 'skipped'),
        mode.value === 'custom'
          ? h('div', { class: 'wn-children__custom' }, [
              h('p', chrome('studio.children.custom')),
              h(
                'ul',
                entry.value.gates.map((gate) =>
                  h(
                    'li',
                    fill(chrome('studio.children.custom.rule'), {
                      slot: label(gate.slotId),
                      observed: label(gate.observedSlotId),
                      aspect: chrome(`studio.children.aspect.${gate.aspect}`),
                    }),
                  ),
                ),
              ),
              h(
                'button',
                { type: 'button', class: 'wn-button', onClick: () => asset.update((doc) => asset.ops.setRequireAnswers(doc, props.widgetId, true)) },
                chrome('studio.children.custom.replace'),
              ),
            ])
          : h('div', { class: 'wn-field wn-children__switch' }, [
              h('input', {
                id: switchId,
                type: 'checkbox',
                checked: mode.value === 'require-answers',
                onChange: (event) => asset.update((doc) => asset.ops.setRequireAnswers(doc, props.widgetId, event.target.checked)),
              }),
              h('label', { for: switchId }, chrome('studio.children.requireAnswers')),
            ]),
      ]);
    };
  },
});
</script>
