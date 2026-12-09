<script>
// The custom-field slot: a shell over `./custom-field/`, and deliberately nothing more.
//
// THIS SCRIPT BLOCK HOLDS NO LOGIC, AND THE EMPTINESS IS A SECURITY PROPERTY RATHER THAN
// A STYLE. `test/no-remote-fields.test.js` proves that the custom-field mount path
// resolves no address by WALKING ITS SOURCE TEXT, and that walk matches specifiers with a
// regular expression rather than a parser — which is the right choice for the reason
// `no-lit-in-main.test.js` gives, and which has one consequence: IT CANNOT READ A
// SINGLE-FILE COMPONENT'S SCRIPT BLOCK. Logic put here is invisible to it, and the check
// would go on reporting clean, which is worse than not having the check at all.
//
// So every decision lives in a plain module the walk can read, and the same test asserts
// this block's thinness directly — so that moving resolution logic into the one place the
// walk is blind to is a failing test rather than a silent widening. That assertion was
// deliberately broken and observed to fire before this file was believed.
//
// THE THREE CHROME RULES THIS COMPONENT IS RESPONSIBLE FOR ARE IN THE TEMPLATE, EACH WITH
// ITS OWN COMMENT, BECAUSE EACH FAILS INDEPENDENTLY AND EACH FAILS SILENTLY.

import FieldChrome from './FieldChrome.vue';
import { useCustomFieldSlot } from './custom-field/slot.js';
import { FIELD_PROPS } from './fields/use-field.js';
import { defineComponent } from 'vue';

export default defineComponent({
  name: 'WnCustomFieldSlot',
  components: { FieldChrome },
  props: {
    ...FIELD_PROPS,
    /** `x-grout.element` (AUTHORING-001), carried verbatim and resolved by nobody here. */
    element: { type: String, default: null },
  },
  setup: (props) => useCustomFieldSlot(props),
});
</script>

<template>
  <!--
    THE ERROR STATE RENDERS INSTEAD OF THE FIELD AND NEVER BESIDE IT (AUTHORING-006,
    AUTHORING-007). An empty region is the failure this specification objects to most
    consistently, and the reason it is prohibited rather than discouraged is that a blank
    space in a form is indistinguishable from a design decision: nothing about it says a
    field is missing, so an author fills in the fields they can see, publishes content
    missing a value nobody told them about, and the defect surfaces weeks later.

    NO `label` ELEMENT AND NO REFERENCE ATTRIBUTE ANYWHERE IN THIS BRANCH. There is no
    control for a label to name, and a `for` naming nothing is a dangling reference — the
    silent accessibility failure the whole of `FieldChrome.vue` is arranged against.
    `fields/UnbuiltField.vue` reached the same arrangement from the same constraint.
  -->
  <section
    v-if="state === 'error'"
    class="wn-field wn-custom-field--unavailable"
    :data-wn-pointer="pointer"
  >
    <p class="wn-custom-field__label">{{ label }}</p>
    <p class="wn-custom-field__message">{{ errorText }}</p>
    <!-- C-1 / AUTHORING-009: a packaging fault, said plainly, addressed to whoever can
         act on it. No sequence of edits to content produces this state, so telling an
         author their content is broken would send them to fix something they cannot
         reach — and they would spend real time on it first. -->
    <p class="wn-custom-field__advice">{{ chrome('studio.diagnostic.advice') }}</p>
  </section>

  <!--
    RULE 1 — THE VISIBLE CHROME IS HIDDEN FROM ASSISTIVE TECHNOLOGY (A-1, AUTHORING-018).
    One visual presentation, one accessible presentation. The studio's label is on screen
    and the field has applied the same string to its own control inside its own root,
    where the association resolves (A11Y-002) — so without the hiding a screen reader user
    meets the label twice: once as an orphan text node associated with nothing, and once
    as the control's accessible name. Omit it in the other direction, by hiding nothing
    and pushing nothing, and the result is a visible label that labels nothing and a
    control with no accessible name, on a page where nothing reports an error.

    The WRAPPER is not hidden — only its chrome is. Hiding the wrapper would take the
    field with it.

    RULE 3 — THE INVALID INDICATION IS DRAWN ON THE STUDIO'S OWN WRAPPER (A-3,
    AUTHORING-020). `FieldChrome` draws the danger rail on its inline start and the error
    text below, from `error` alone. The studio cannot paint inside another party's shadow
    root: it has no selector that crosses, and this specification gives it no mechanism
    and deliberately requires no `::part()` to exist. A field MAY additionally reflect
    invalidity internally and the studio never assumes it does.
  -->
  <FieldChrome
    v-else
    :data-wn-pointer="pointer"
    :control-id="controlId"
    :label="label"
    :description="description"
    :error="error"
    :required="required"
    hide-chrome
  >
    <!--
      RULE 2 — NO LABEL REFERENCE AND NO DESCRIPTION REFERENCE ON THE HOST ELEMENT
      (A-2, AUTHORING-019). Pointing `aria-labelledby` at the studio's own label is legal
      — both live in the studio's tree and the IDREF resolves — and it is still wrong for
      two reasons that have nothing to do with the shadow boundary. It names the custom
      element host, which is a wrapper and not a control, so the accessible name lands on
      something a user cannot operate. And it competes with the association the field made
      inside its own root, leaving two names for one field with no specified precedence.

      LAYOUT: A BLOCK-LEVEL FULL-WIDTH BOX AND NOTHING ELSE (A-10, AUTHORING-010). The
      field sizes itself and is the only party that can. See the stylesheet below.

      Every key in `bindings` forces a DOM property assignment. See `custom-field/bindings.js`
      for why an unforced one is a load-order race rather than a preference. The class, the
      bindings and the focusout handler are carried by the vnode below rather than written
      here, and that is the WR-05 fix: `<component :is="tag">` compiles to
      `resolveDynamicComponent`, which consults Vue's component registry before it treats
      the string as an element name — so an embedder's own globally registered component
      would take the widget's place. `custom-field/slot.js` builds the element with `h()`,
      which never asks a component registry anything.

      A VNODE PASSED TO `:is` IS NOT A NAME AND IS NEVER LOOKED UP. `resolveDynamicComponent`
      returns a non-string through untouched, and `createVNode` clones it — the branch its
      own source comments as "createVNode receiving an existing vnode. This happens in cases
      like <component :is='vnode'/>". Verified against `@vue/runtime-core@3.5.41`.
    -->
    <component :is="hostElement" />

    <!--
      UI-SPEC E2 loading / A-11: until the definition arrives the slot draws a
      field-shaped placeholder, never an empty box. The element is rendered underneath it
      rather than withheld, so it upgrades in place the moment its definition registers —
      see `custom-field/mount.js` for why withholding it would break the property push
      this whole surface depends on.
    -->
    <span v-if="state === 'pending'" class="wn-custom-field__placeholder" aria-hidden="true"></span>
  </FieldChrome>
</template>

<style>
/*
 * A-10 / AUTHORING-010 IN TWO DECLARATIONS, AND THERE IS DELIBERATELY NO THIRD. A custom
 * element with no host styling is `display: inline`, and an inline box cannot lay out a
 * field — so block-level and full inline size is the MINIMUM a host must impose rather
 * than a concession. Everything past that is the field's.
 *
 * NO FIXED HEIGHT AND NO INNER SCROLLER. A host that fixed a custom field's height would
 * break the first field whose label wraps to two lines in German, the first field that
 * grows as an author adds a hotspot, and every field an author zooms to 200% — and it
 * would break them INVISIBLY, by clipping, because a fixed height clips rather than
 * errors.
 */
.wn-custom-field__host {
  display: block;
  inline-size: 100%;
}

/* Shaped like the form root's own busy placeholder, because it means the same thing and
 * two shapes for one meaning is two things for somebody to learn. Hidden from assistive
 * technology and carrying no text, so there is nothing to focus and nothing to announce
 * while a definition is still arriving. */
.wn-custom-field__placeholder {
  display: block;
  inline-size: 100%;
  block-size: calc(2em * var(--wn-line-height-body));
  background-color: var(--wn-surface-panel);
  border-radius: var(--wn-space-xs);
}

.wn-custom-field--unavailable {
  background-color: var(--wn-danger-tint);
  padding: var(--wn-space-md);
}

.wn-custom-field__label {
  margin: 0;
  font-size: var(--wn-font-size-label);
  font-weight: var(--wn-font-weight-label);
  line-height: var(--wn-line-height-label);
  overflow-wrap: anywhere;
}

.wn-custom-field__message {
  margin: 0;
  font-size: var(--wn-font-size-label);
  line-height: var(--wn-line-height-label);
  /* Colour is never the only signal here either: the sentence itself names the artefact,
   * so removing all colour removes nothing an administrator needs. */
  color: var(--wn-danger);
  overflow-wrap: anywhere;
}

.wn-custom-field__advice {
  margin: 0;
  font-size: var(--wn-font-size-label);
  line-height: var(--wn-line-height-label);
  color: var(--wn-fg-muted);
  overflow-wrap: anywhere;
}
</style>
