<script>
// `boolean` — a checkbox.
//
// THE ONE FIELD THAT DOES NOT SET THE `required` ATTRIBUTE, and the omission is
// deliberate rather than forgotten. On a checkbox, that attribute means "must be
// checked" — it is how a terms-of-service box is built. On a boolean FIELD it would
// mean an author may never answer no, which is not what a required boolean is: a
// required boolean is one that must carry a value, and `false` is a value. The
// wrapper still renders the required marker, and the publish gate still asks
// whether the config carries the key, which is the question MIG-03 actually poses.
// `needs-attention.js` makes the same distinction from the other side, and a
// mutation there that tested absence by falsiness failed exactly this case.

import { defineComponent } from 'vue';
import FieldChrome from '../FieldChrome.vue';
import { FIELD_PROPS, useField } from './use-field.js';

export default defineComponent({
  name: 'WnBooleanField',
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
    @validate="onValidate"
    @field-input="onInput"
  >
    <template #default="wrap">
      <input
        :id="wrap.controlId"
        class="wn-control wn-control--checkbox"
        type="checkbox"
        :aria-required="wrap.required ? 'true' : undefined"
        :aria-describedby="wrap.describedBy"
        :aria-invalid="wrap.invalid ? 'true' : undefined"
        :checked="value === true"
        @change="wrap.onInput($event.target.checked)"
        @blur="wrap.onBlur()"
      />
    </template>
  </FieldChrome>
</template>
