// The prop contract every built-in field declares, and the six lines of wiring
// none of them should write twice.
//
// WHY THE PROP LIST IS A SHARED CONSTANT RATHER THAN SEVEN COPIES. It is the
// interface between `adapt/layout.js` and this directory, and it is a security
// interface: the adapter emits every key `__raw__`-prefixed so that the render
// library takes the value literally, and the library strips the prefix on the way
// in — so what a component declares is the unprefixed name. Seven copies of that
// list is seven chances for one of them to gain a prop the adapter does not emit,
// or to lose one it does, and the symptom in both directions is a field that
// renders empty. the custom-field adapter renders inside the same
// wrapper and must match this list, which is a second reason for it to exist once.
//
// WHY THESE COMPONENTS USE A PLAIN SCRIPT BLOCK RATHER THAN THE SETUP SUGAR. The
// props macro is resolved at compile time and needs its argument to be a literal it
// can read, so it cannot take a spread of an imported constant. Given a choice
// between restating the contract seven times to keep the terser syntax, and using
// the plain form to keep the contract in one place, the contract wins. Stated here
// because the mixed style across this package is otherwise the kind of thing a
// reader assumes is an oversight.
//
// This module imports `vue`, `../editor-context.js` and `../i18n/fill.js`.

import { computed, inject, onBeforeUnmount, onMounted, provide, watch } from 'vue';
import { useEditor } from '../editor-context.js';
import { absolutePointer, useItemScope } from '../item-scope.js';
import { afterPress, watchPresses } from './press.js';

/**
 * The props the layout adapter emits for every field, minus the prefix.
 *
 * `labelKey` and `descriptionKey` are carried alongside the resolved text so that
 * chrome can tell a resolved key from the adapter's own fallback — which displays
 * the property name when a subschema carried no label annotation at all. Neither is
 * displayed; both are diagnostic.
 *
 * @type {Readonly<Record<string, object>>}
 */
export const FIELD_PROPS = Object.freeze({
  pointer: { type: String, default: '' },
  idPart: { type: String, default: '' },
  field: { type: String, default: '' },
  required: { type: Boolean, default: false },
  labelKey: { type: String, default: null },
  label: { type: String, default: '' },
  descriptionKey: { type: String, default: null },
  description: { type: String, default: '' },
  // The widget marked the field as better filled in (FORM-061). Never true on a required field.
  recommended: { type: Boolean, default: false },
  accept: { type: Array, default: () => [] },
  // A slot field's: whether a container may be placed in it (FORM-057).
  containers: { type: Boolean, default: true },
  // A repeat's, chosen by the adapter from its item schema: see `adapt/layout.js`.
  itemLayout: { type: String, default: 'compact' },
  titlePointer: { type: String, default: '' },
  titleMarkdown: { type: Boolean, default: false },
  // A repeat's: the item's first slot field, whose child's label titles the row.
  titleSlotPointer: { type: String, default: '' },
  // A repeat's: the item property it is kept sorted by (FORM-059), or ''.
  sortBy: { type: String, default: '' },
  members: { type: Array, default: () => [] },
  trackMembers: { type: Array, default: () => [] },
});

/**
 * Whether the fields under an optional block count as there.
 *
 * An optional asset that was never filled in is absent, and its members are not holes: an
 * image's description is required once there is an image, not before. A block provides this
 * with a ref that is false while it is optional and absent; a field under it is then left out
 * of the form's own checks (`submit`) and reports nothing when its control is left. Blocks
 * nest, so a block inside an absent block is absent too.
 */
const FIELD_GATE = Symbol('wn.studio-editor.field-gate');

/**
 * @param {import('vue').Ref<boolean>} active
 */
export function provideFieldGate(active) {
  const outer = inject(FIELD_GATE, null);
  provide(
    FIELD_GATE,
    computed(() => active.value && (outer === null || outer.value)),
  );
}

/**
 * Everything a built-in field needs from the editor around it.
 *
 * THE IDENTIFIER IS TAKEN ONCE, HERE, AND NOT RECOMPUTED. `nextId` returns a fresh
 * identifier on every call by design — see `field-id.js` for why it is not
 * memoised on the pointer — so calling it inside a computed property would hand the
 * label a different target on every render and break the association silently.
 * Taking it in setup makes it stable for the life of the component instance, which
 * is exactly the lifetime the association needs.
 *
 * @param {{pointer: string}} props
 * @returns {object}
 */
export function useField(props) {
  const editor = useEditor();
  const controlId = editor.nextId(props.pointer);

  /*
   * THE POINTER A FIELD READS AND WRITES IS NOT THE POINTER THE ADAPTER GAVE IT,
   * inside a repeatable group. The adapter emits an item's fields ONCE, as a
   * template whose pointers restart at the item, so a card's `term` carries `/term`.
   * The absolute pointer is the item's scope composed with that — see
   * `../item-scope.js` for why the composition happens here rather than in the
   * adapter, and why it arrives by injection rather than as a prop.
   *
   * Outside a repeatable group the scope's base is the empty string and this is the
   * identity, so a top-level field is unaffected by construction rather than by a
   * branch somebody has to keep correct.
   */
  const scope = useItemScope();
  const pointer = computed(() => absolutePointer(scope.base, props.pointer));

  // Registration is what lets a publish attempt validate a field nobody has
  // touched. A required field left unset by a migration is precisely the field an
  // author has never blurred, and it is the field MIG-03's gate is about.
  const gate = inject(FIELD_GATE, null);
  const counted = () => gate === null || gate.value;

  // Registered while it counts, so `submit` checks it; taken out, with whatever it had
  // reported, while its block is optional and absent.
  let registered = null;
  const sync = () => {
    const next = counted() ? pointer.value : null;
    if (next === registered) return;
    if (registered !== null) {
      editor.unregister(registered);
      if (next === null) editor.clearError(registered);
    }
    if (next !== null) editor.register(next, props.label);
    registered = next;
  };
  onMounted(() => {
    watchPresses();
    sync();
    watch([counted, pointer], sync);
  });
  onBeforeUnmount(() => {
    if (registered !== null) editor.unregister(registered);
    registered = null;
  });

  const value = computed(() => editor.read(pointer.value));
  const error = computed(() => editor.errorFor(pointer.value));

  // What to tell the author about a recommended field (FORM-063): something while it is empty,
  // nothing once it has a value. Advice, not a verdict: it is never an error and stops nothing.
  const advice = computed(() => {
    if (!props.recommended) return '';
    const now = value.value;
    // Only the fields that hold one value show advice (string, text, both Markdown tiers, url,
    // asset-ref, number, enum). A boolean is never empty, and a group, repeat, slot or custom
    // field does not show it. A string of spaces counts as filled.
    const empty = now === undefined || now === null || now === '';
    return empty ? editor.chrome('studio.field.recommended') : '';
  });

  return {
    editor,
    controlId,
    pointer,
    value,
    error,
    advice,
    /**
     * The wrapper emits this on blur; the editor decides what it means. The field may be gone by
     * the time the press that left it is over (the press removed its item), and then there is
     * nothing to say about it.
     */
    onValidate: () =>
      afterPress(() => {
        if (registered !== null && counted()) editor.validate(pointer.value);
      }),
    /** The wrapper emits this on input; the editor never adds an error from it. */
    onInput: (next) => editor.write(pointer.value, next),
  };
}
