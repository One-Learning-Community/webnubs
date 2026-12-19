<script>
// The "Children" group every container gets after its own fields: how its children score
// (aggregationPolicy), what an unanswered child counts as (unattemptedChildPolicy), both
// required with no default (ENVELOPE-033/034), and "Require answers to continue". Gates that
// are not that pattern are listed in plain words, with an offer to replace them.

import { computed, defineComponent, h } from 'vue';
import { fill } from '@webnubs/studio-editor';
import { useAssetEditor } from './asset-context.js';
import { gatesMode } from './gates.js';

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
