<script>
// `group` — an object subschema rendered as a panel of fields.
//
// A CONTAINER, AND THEREFORE NOT A FIELD. It renders no control, takes no value,
// and — the part worth stating because its absence looks like an oversight — it does
// NOT register with the editor for validation. A group's own subschema is checked by
// every field inside it; registering the group as well would report one wrong value
// twice, once on the field the author has to fix and once on the panel around it.
// That is the same judgement `checkMarkdown` makes about a non-string value, and the
// same one `needs-attention.js` makes about a group whose stored value is not an
// object: the author is owed one complaint rather than several.
//
// IT USES A FIELDSET AND A LEGEND RATHER THAN A DIV AND A HEADING. A legend is the
// platform's own answer to "what names this set of controls", it is announced when
// focus enters a control inside the set, and it needs no identifier — so there is no
// cross-root reference to get wrong and nothing for UI-SPEC A-1's `aria-hidden` rule
// to interact with. A heading would be a landmark in the reading order and would
// have to be given a level, which a schema of unbounded nesting depth cannot supply
// honestly.
//
// `min-inline-size: 0` on the fieldset is load-bearing rather than cosmetic. A
// fieldset's initial `min-inline-size` is `min-content`, which is the one declaration
// in this package capable of reintroducing the horizontal scroll UI-SPEC L-2 forbids
// — a long unbroken token inside one would widen the whole column at 320px.
//
// THE SURFACE DEPENDS ON WHERE THE GROUP IS, not on what it contains. UI-SPEC E3
// puts a repeated item on the panel surface and anything nested inside one on the
// sunken surface, so the depth comes from the item scope rather than from counting
// anything here.

import { computed, defineComponent } from 'vue';
import { absolutePointer, useItemScope } from '../item-scope.js';
import { FIELD_PROPS } from './use-field.js';

export default defineComponent({
  name: 'WnGroup',
  props: { ...FIELD_PROPS },
  setup(props) {
    const scope = useItemScope();
    return {
      nested: computed(() => scope.depth > 0),
      /*
       * The group's own absolute pointer, emitted on the fieldset so the publish
       * refusal can reach it (`../focus-field.js`). A GROUP CAN NEED ATTENTION: a
       * migration record that added a required defaultless object property leaves a
       * hole exactly the shape of this element, and an entry naming it that reached
       * nothing would be a refusal telling an author to fill in a field it cannot
       * take them to.
       *
       * Composed through the item scope rather than taken from the prop, for
       * `use-field.js`'s reason: inside a repeatable group the adapter emits an
       * item's fields once as a template whose pointers restart at the item.
       */
      pointer: computed(() => absolutePointer(scope.base, props.pointer)),
    };
  },
});
</script>

<template>
  <fieldset
    class="wn-group"
    :class="{ 'wn-group--nested': nested }"
    :data-wn-field="field"
    :data-wn-pointer="pointer"
  >
    <legend class="wn-group__legend">{{ label }}</legend>
    <p v-if="description !== ''" class="wn-group__description">{{ description }}</p>
    <slot />
  </fieldset>
</template>

<style>
.wn-group {
  /* See this file's header: the initial `min-content` is a horizontal scroll
   * waiting for a long token. */
  min-inline-size: 0;
  margin: 0 0 var(--wn-space-xl) 0;
  padding: var(--wn-space-md);
  background-color: var(--wn-surface-panel);
  border: var(--wn-border-width) solid var(--wn-border-subtle);
  border-radius: var(--wn-space-xs);
}

.wn-group--nested {
  background-color: var(--wn-surface-sunken);
}

.wn-group__legend {
  padding-inline: var(--wn-space-xs);
  font-size: var(--wn-font-size-heading);
  font-weight: var(--wn-font-weight-heading);
  line-height: var(--wn-line-height-heading);
  color: var(--wn-fg);
  /* UI-SPEC L-3: wraps, never truncates. */
  overflow-wrap: anywhere;
}

.wn-group__description {
  margin-block: 0 var(--wn-space-lg);
  font-size: var(--wn-font-size-label);
  line-height: var(--wn-line-height-label);
  color: var(--wn-fg-muted);
  overflow-wrap: anywhere;
}
</style>
