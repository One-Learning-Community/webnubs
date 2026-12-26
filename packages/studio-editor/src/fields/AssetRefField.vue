<script>
// `asset-ref` — a link to an asset, plus the control that will pick one.
//
// TWO CONTROLS AND ONE FIELD. The text control is the value and stays editable: an
// author who knows the reference should be able to paste it, and a field whose only
// path is a picker is a field nobody can fix when the picker is broken. The trigger
// beside it is the affordance, and it is the reason this is a separate field type
// from `url` rather than the same one with a different label.
//
// THE TRIGGER WORKS WHEN THE EMBEDDER SUPPLIES A PICKER (`FormRoot`'s `pickAsset`),
// and is otherwise DISABLED WITH ITS REASON RENDERED. The logic is in `asset-pick.js`.
// Without a picker it renders disabled and says so rather than being omitted, because an author who cannot see the control cannot tell
// whether asset picking is missing or whether they are looking in the wrong place —
// and the two prompt very different messages to a support queue.
//
// IT IS NOT ICON-ONLY, AND NOTHING IN THIS PACKAGE IS. The glyph sits beside the
// control's visible localised text, so the accessible name is the visible name,
// which is what 2.5.3 Label in Name asks for and what keeps the string in a
// catalog. An `aria-label` standing in for absent visible text is not permitted
// here: it is invisible to sighted users, it drifts from the catalog, and it is the
// standard way an icon button ends up untranslated.

import { defineComponent } from 'vue';
import FieldChrome from '../FieldChrome.vue';
import { IconAdd } from '../icons.js';
import { useChrome, useEditor } from '../editor-context.js';
import { canPick, pickInto } from './asset-pick.js';
import { FIELD_PROPS, useField } from './use-field.js';

export default defineComponent({
  name: 'WnAssetRefField',
  components: { FieldChrome, IconAdd },
  props: { ...FIELD_PROPS },
  setup(props) {
    const editor = useEditor();
    const field = useField(props);
    return {
      ...field,
      chrome: useChrome(),
      canPick: () => canPick(editor),
      // A chosen source is written and then validated, as leaving the field would be,
      // so the preview settles on it.
      pick: (wrap) =>
        pickInto(
          editor,
          (source) => {
            wrap.onInput(source);
            wrap.onBlur();
          },
          // What the field accepts and where it sits, for the picker to filter by.
          { accept: props.accept, pointer: field.pointer.value },
        ),
    };
  },
});
</script>

<template>
  <FieldChrome
    :data-wn-field="field"
    :data-wn-pointer="pointer"
    :control-id="controlId"
    :label="label"
    :description="description"
    :required="required"
    :error="error"
    :advice="advice"
    @validate="onValidate"
    @field-input="onInput"
  >
    <template #default="wrap">
      <div class="wn-asset-ref">
        <input
          :id="wrap.controlId"
          class="wn-control"
          type="url"
          inputmode="url"
          spellcheck="false"
          :required="wrap.required"
          :aria-describedby="wrap.describedBy"
          :aria-invalid="wrap.invalid ? 'true' : undefined"
          :value="value ?? ''"
          @input="wrap.onInput($event.target.value)"
          @blur="wrap.onBlur()"
        />
        <button
          class="wn-button wn-asset-ref__pick"
          type="button"
          :disabled="!canPick()"
          @click="pick(wrap)"
        >
          <IconAdd />
          <span>{{ chrome('studio.assetRef.pick') }}</span>
        </button>
      </div>
      <p v-if="!canPick()" class="wn-asset-ref__note">
        {{ chrome('studio.assetRef.unavailable') }}
      </p>
    </template>
  </FieldChrome>
</template>

<style>
/*
 * Wraps rather than truncates, and wraps to a stack at a narrow viewport. A row
 * that stayed a row would force horizontal scrolling at 320px, which is 1.4.10.
 */
.wn-asset-ref {
  display: flex;
  flex-wrap: wrap;
  gap: var(--wn-space-sm);
  align-items: flex-start;
}

.wn-asset-ref .wn-control {
  flex: 1 1 12rem;
}

.wn-asset-ref__pick {
  flex: 0 1 auto;
}

.wn-asset-ref__note {
  margin: 0;
  font-size: var(--wn-font-size-label);
  line-height: var(--wn-line-height-label);
  color: var(--wn-fg-muted);
  overflow-wrap: anywhere;
}
</style>
