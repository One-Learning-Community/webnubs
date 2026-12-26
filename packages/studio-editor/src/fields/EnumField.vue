<script>
// `enum` — a select over the schema's legal values.
//
// AN OPTION IS DISPLAYED AS ITS OWN VALUE, and that is a recorded gap rather than a
// shortcut. The presentation vocabulary defines no annotation for a per-option
// label, so there is nothing to resolve through a catalog; inventing one here would
// be inventing vocabulary, which FORM-007 forbids for exactly the reason that a
// host which invents it renders a form no other host renders the same way. Adding
// one is a specification minor. `adapt/layout.js` carries the same note where the
// values are copied out of the schema.
//
// Note what that means for UI-SPEC I-3: the option text is the only visible text in
// this package that does not come from a catalog, because it is not chrome — it is
// content out of the widget's schema, displayed verbatim.
//
// THE UNSET OPTION IS A REAL OPTION AND NOT A DISABLED PLACEHOLDER. A select with
// no empty entry cannot be returned to "no answer" once an author has touched it,
// and a required-but-unset enum is precisely the state MIG-03's gate exists to
// find. Its own text is chrome and does come from the catalog.
//
// THE INDEX IS WHAT TRAVELS THROUGH THE DOM, AND THE VALUE NEVER DOES. A `<option>`
// value is a string: the platform coerces on assignment, and `$event.target.value`
// comes back a string whatever the schema declared. A control that wrote the coerced
// form would take a widget's legal `{"type":"number","enum":[1,2,3]}` — the field-type
// vocabulary places no type restriction on `enum`, and it is not this control's
// business to invent one — and write `"2"`, which the render-time validator refuses
// for a type the author never chose and no selection can correct. So the option
// elements carry POSITIONS, and what is written is read back out of the schema's own
// array, where it is still whatever the parsed JSON made it. Four cases decide the
// exact shape of the two mappings below, and each is reachable rather than
// hypothetical:
//
//  1. `undefined` IS UNSET AND `null` IS NOT. `null` is a legal JSON value and a
//     legal `enum` member, so the unset test is strict equality against `undefined`.
//     Do not "simplify" it back to `value ?? ''`: that is the bug, and it reads like
//     a tidy-up.
//  2. `false` AND `0` ARE SELECTABLE VALUES. Any falsy test in this mapping collapses
//     them into unset, which is the same defect `BooleanField.vue` and
//     `needs-attention.js` each record from their own side.
//  3. A VALUE ABSENT FROM `enum` IS NOT UNSET. The position lookup answers `-1` for a
//     stale value a migration left behind. It is bound through unchanged, so the
//     select shows NO selection — folding it into the unset option would show "not
//     set" on a field that is simultaneously reporting an enum-membership error, and
//     would let an incidental interaction erase a real value silently. The field's
//     ordinary error chrome is what speaks.
//  4. COMPARISON IS JSON VALUE EQUALITY. Both sides arrived from parsed JSON, so
//     strict equality is total over every scalar an `enum` can declare and no
//     normalisation question arises. An `enum` declaring one value twice maps both
//     occurrences to the first position; the members are equal, so the written value
//     is identical either way and the collapse is unobservable in the document.

import { computed, defineComponent } from 'vue';
import FieldChrome from '../FieldChrome.vue';
import { useChrome } from '../editor-context.js';
import { FIELD_PROPS, useField } from './use-field.js';

export default defineComponent({
  name: 'WnEnumField',
  components: { FieldChrome },
  props: {
    ...FIELD_PROPS,
    /** A copy of the schema's `enum` array, made by the adapter. */
    enum: { type: Array, default: () => [] },
  },
  setup(props) {
    // Read through a computed rather than used directly in the template, because
    // `enum` is a reserved word and cannot be an identifier there.
    const options = computed(() => (Array.isArray(props.enum) ? props.enum : []));

    return {
      ...useField(props),
      chrome: useChrome(),
      options,
      /**
       * The option position that carries a value, as the DOM spells it.
       *
       * `-1` for a value that is not a member, and it is passed through rather than
       * corrected: no option carries that string, so the select shows no selection.
       * See case 3 in this file's header.
       *
       * @param {unknown} value
       * @returns {string}
       */
      indexOfValue: (value) => String(options.value.findIndex((option) => option === value)),
      /**
       * The schema's own member at an option position.
       *
       * The empty string is the unset option, and `undefined` is the only value this
       * control invents. Everything else is returned out of the array the adapter
       * copied, by reference for an object member and by value for a scalar.
       *
       * @param {string} raw
       * @returns {unknown}
       */
      valueAtIndex: (raw) => (raw === '' ? undefined : options.value[Number(raw)]),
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
      <select
        :id="wrap.controlId"
        class="wn-control wn-control--short"
        :required="wrap.required"
        :aria-describedby="wrap.describedBy"
        :aria-invalid="wrap.invalid ? 'true' : undefined"
        :value="value === undefined ? '' : indexOfValue(value)"
        @change="wrap.onInput(valueAtIndex($event.target.value))"
        @blur="wrap.onBlur()"
      >
        <option value="">{{ chrome('studio.enum.unset') }}</option>
        <option v-for="(option, index) in options" :key="index" :value="index">{{ option }}</option>
      </select>
    </template>
  </FieldChrome>
</template>
