<script>
// `string` — a single-line text control.
//
// The thinnest of the seven, and the shape the other six vary from: a native
// element with an identifier, a value binding and a change handler, inside the
// wrapper that owns everything else. There is nothing in this file about labels,
// descriptions, errors or required markers, and that absence is the design —
// FORM-015 puts all four on the host once rather than on each field.

import { defineComponent } from 'vue';
import FieldChrome from '../FieldChrome.vue';
import { FIELD_PROPS, useField } from './use-field.js';

export default defineComponent({
  name: 'WnStringField',
  components: { FieldChrome },
  props: { ...FIELD_PROPS },
  setup: (props) => {
    const field = useField(props);
    return {
      ...field,
      /*
       * AN EMPTIED OPTIONAL FIELD IS ABSENT, NOT `""`. An author who clears an optional name
       * means "use the default", and every optional plain string in the shipped schemas
       * carries `minLength: 1`, so `""` could only ever fail validation and block publishing.
       * A required field keeps `""`, so its error still says what is missing.
       */
      onStringInput: (raw) => field.onInput(raw === '' && !props.required ? undefined : raw),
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
    @field-input="onStringInput"
  >
    <template #default="wrap">
      <input
        :id="wrap.controlId"
        class="wn-control"
        type="text"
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
