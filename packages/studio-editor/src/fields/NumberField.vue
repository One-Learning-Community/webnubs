<script>
// `number` — a numeric control.
//
// THE EMPTY STRING IS UNSET AND NOT ZERO, and the conversion is a named function
// rather than an expression in the template because getting it wrong is silent.
// A native numeric control reports its value as a string, and `Number('')` is `0`.
// A field an author cleared would therefore be stored as zero — a legal value, a
// different value, and one that a required-field check reports as present. That is
// the migration gate answering "yes, it has a value" about a field nobody filled
// in.

import { defineComponent } from 'vue';
import FieldChrome from '../FieldChrome.vue';
import { FIELD_PROPS, useField } from './use-field.js';

/**
 * @param {string} raw
 * @returns {number | undefined}
 */
function toNumber(raw) {
  if (raw === '') return undefined;
  const parsed = Number(raw);
  // A control mid-edit can report text a browser has not resolved to a number yet
  // ('-', '1e'). Storing NaN would put a value in the content that JSON cannot
  // carry, so the edit is held as unset until it parses.
  return Number.isFinite(parsed) ? parsed : undefined;
}

export default defineComponent({
  name: 'WnNumberField',
  components: { FieldChrome },
  props: { ...FIELD_PROPS },
  setup: (props) => ({ ...useField(props), toNumber }),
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
        class="wn-control wn-control--short"
        type="number"
        :required="wrap.required"
        :aria-describedby="wrap.describedBy"
        :aria-invalid="wrap.invalid ? 'true' : undefined"
        :value="value ?? ''"
        @input="wrap.onInput(toNumber($event.target.value))"
        @blur="wrap.onBlur()"
      />
    </template>
  </FieldChrome>
</template>
