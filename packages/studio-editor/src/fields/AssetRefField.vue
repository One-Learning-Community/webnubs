<script>
// `asset-ref` — a file and the details that come with it, drawn as one block.
//
// AN ASSET IS AN OBJECT (FORM-024): its address, and whichever of a description, a transcript,
// a poster and caption tracks the widget declared (FORM-064). Each is an ordinary field, so
// this component draws none of them: it is a fieldset around the controls the adapter emitted,
// the first of which is the address with the button that picks a file (`AssetSrcField.vue`).
//
// AN OPTIONAL ASSET THAT WAS NEVER FILLED IN IS ABSENT, AND ITS MEMBERS ARE NOT HOLES. A
// card's image is optional, and its description is required once there is an image. So while
// this block is optional and holds nothing, the fields inside it are left out of the form's
// own checks (`use-field.js`'s gate); the moment anything is typed into one, they count.
//
// AN OPTIONAL ASSET EMPTIED OUT IS TAKEN AWAY WHOLE. When the last thing in it is cleared the
// block is removed from the settings, because `{src: ''}` is not "no image": it is an image
// with a broken address, and a validator says so.

import { computed, defineComponent } from 'vue';
import { useEditor } from '../editor-context.js';
import { absolutePointer, useItemScope } from '../item-scope.js';
import { sameValue } from './same-value.js';
import { FIELD_PROPS, provideFieldGate } from './use-field.js';

/**
 * Whether a stored asset holds anything: a non-empty text, a track, or any other value.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
function holdsAnything(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.keys(value).some((key) => {
    const member = /** @type {Record<string, unknown>} */ (value)[key];
    if (member === undefined || member === null || member === '') return false;
    return !Array.isArray(member) || member.length > 0;
  });
}

export default defineComponent({
  name: 'WnAssetRefField',
  props: { ...FIELD_PROPS },
  setup(props) {
    const editor = useEditor();
    const scope = useItemScope();
    const pointer = computed(() => absolutePointer(scope.base, props.pointer));
    // `materialise`, not `read`: what a member's own control wrote is an edit under this
    // pointer, and `read` at the block would not see it.
    const stored = () => editor.materialise(pointer.value);
    // Members that are empty, or hold only the default they started with, are nothing of the
    // author's: with the address taken out, such an asset is an empty one.
    const isBlank = (value) => {
      if (!holdsAnything(value)) return true;
      const held = Object.fromEntries(Object.entries(value).filter((member) => holdsAnything({ it: member[1] })));
      return sameValue(held, editor.withDefaults(pointer.value, {}));
    };
    const filled = computed(() => !isBlank(stored()));

    provideFieldGate(computed(() => props.required || filled.value));

    return {
      nested: computed(() => scope.depth > 0),
      pointer,
      // Leaving the block with nothing in it: an optional one goes back to absent.
      tidy: (event) => {
        if (props.required || event.currentTarget.contains(event.relatedTarget)) return;
        const now = stored();
        // Only an asset that is empty. Anything else stored here (a bare address from older
        // content, say) is wrong, and is the author's to see and replace, not to lose on a tab.
        const isObject = now !== null && typeof now === 'object' && !Array.isArray(now);
        if (isObject && isBlank(now)) editor.write(pointer.value, undefined);
      },
    };
  },
});
</script>

<template>
  <fieldset
    class="wn-group wn-asset"
    :class="{ 'wn-group--nested': nested }"
    :data-wn-field="field"
    :data-wn-pointer="pointer"
    @focusout="tidy"
  >
    <legend class="wn-group__legend">{{ label }}</legend>
    <p v-if="description !== ''" class="wn-group__description">{{ description }}</p>
    <slot />
  </fieldset>
</template>
