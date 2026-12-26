<script>
// `text` — a multi-line plain-text control.
//
// A textarea and not a rich editor. The `markdown` and `markdown-inline` tiers are
// separate field types with separate components (`adapt/builtins.js` argues why),
// and this one accepts no formatting at all: it is prose that happens to be long.

import { defineComponent } from 'vue';
import FieldChrome from '../FieldChrome.vue';
import { FIELD_PROPS, useField } from './use-field.js';

export default defineComponent({
  name: 'WnTextField',
  components: { FieldChrome },
  props: { ...FIELD_PROPS },
  setup: (props) => useField(props),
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
      <textarea
        :id="wrap.controlId"
        class="wn-control wn-control--textarea"
        rows="4"
        :required="wrap.required"
        :aria-describedby="wrap.describedBy"
        :aria-invalid="wrap.invalid ? 'true' : undefined"
        :value="value ?? ''"
        @input="wrap.onInput($event.target.value)"
        @blur="wrap.onBlur()"
      ></textarea>
    </template>
  </FieldChrome>
</template>

<style>
/*
 * A MINIMUM AND NOT A HEIGHT. `rows` gives the initial size; this stops a browser
 * default from making it shorter, and nothing caps it — 1.4.12's text-spacing
 * requirement is failed by exactly the fixed height that would look tidier here.
 */
.wn-control--textarea {
  min-block-size: calc(4em * var(--wn-line-height-body));
  resize: block;
  overflow-wrap: anywhere;
}
</style>
