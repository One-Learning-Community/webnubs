<script>
// `url` — a single-line control for a link.
//
// SEPARATE FROM `string` FOR THE INPUT MODE AND NOT FOR THE VALIDATION. The scheme
// allowlist lives in `@webnubs/content-validate`, and putting a second opinion here
// — a `pattern` attribute, a browser's own `type="url"` verdict — would be the
// author-time versus render-time divergence SCHEMA-03 exists to prevent, arriving
// through markup rather than through a library. `type="url"` is set for the
// keyboard it summons on a touch device; the verdict is somebody else's.
//
// The browser's own constraint validation is therefore NOT what shows the error.
// `novalidate` is set on the form root for the same reason.

import { defineComponent } from 'vue';
import FieldChrome from '../FieldChrome.vue';
import { FIELD_PROPS, useField } from './use-field.js';

export default defineComponent({
  name: 'WnUrlField',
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
    </template>
  </FieldChrome>
</template>
