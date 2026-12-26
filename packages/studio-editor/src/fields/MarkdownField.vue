<script>
// `markdown` and `markdown-inline` — both tiers, one plain multi-line control.
//
// A PLAIN CONTROL AND NOT A RICH EDITING SURFACE, AND THAT IS A RESOLVED DISCRETION
// ITEM RATHER THAN AN OVERSIGHT. `03-UI-SPEC.md` settles it in its scope note: the
// WYSIWYG Markdown surface is out of this phase, and the reason given is that the
// flattening report below already covers the paste-from-a-word-processor failure
// mode a rich surface is usually reached for, and a rich surface is studio PRODUCT
// work rather than protocol work. Stated here so a later contributor reads the
// absence as a decision and finds the argument rather than assuming nobody thought
// about it.
//
// ONE COMPONENT FOR TWO FIELD TYPES. `adapt/builtins.js` argues the two tiers get two
// NAMES because the editors could differ in what they offer an author; today they do
// not, so `library.js` maps both names here. The names stay two, so the day the block
// tier gets a different surface is an edit to that map rather than to the vocabulary.
//
// THE MONOSPACE STACK IS ONE OF EXACTLY TWO PLACES IT IS USED (`tokens.css`, and
// UI-SPEC's Typography section names both), and only for the BLOCK tier. Block Markdown
// is a syntax an author aligns by eye — a table, an indented code block, a nested list —
// and a proportional face makes that alignment lie. Inline Markdown can hold none of
// those, and is most often a few words (an answer option, a matching item), so it is one
// line tall in the form's own font and grows as the author types.
//
// IT GROWS AND THEN SCROLLS. The control's block size follows its content up to a
// bounded maximum expressed in line boxes, after which it scrolls WITHIN ITSELF. That
// keeps the label, the error text and the flattening report on screen together, which
// is the whole point: a control that grew without limit puts its own report below the
// fold at exactly the moment the report has something to say. A textarea scrolling
// internally is not the inner-scroller hazard UI-SPEC A-8 forbids — that rule is
// about a container wrapped around form REGIONS, and this is a single control whose
// own overflow behaviour is what the platform gives every text area.
//
// THE SIZING IS DONE IN SCRIPT RATHER THAN WITH `field-sizing: content`, which would
// be the tidier declaration and is not yet available in every engine this project
// supports. Recomputing on mount and on every edit means the size also survives a
// user stylesheet that changes line height — which is what a fixed `rows` would fail
// (WCAG 1.4.12).

import { computed, defineComponent, nextTick, onMounted, ref, watch } from 'vue';
import FieldChrome from '../FieldChrome.vue';
import { useEditor } from '../editor-context.js';
import { describeFlattening, flattenedTypes } from '../flattening.js';
import { FIELD_PROPS, useField } from './use-field.js';

/** The field type whose values the inline tier flattens. */
const INLINE = 'markdown-inline';

export default defineComponent({
  name: 'WnMarkdownField',
  components: { FieldChrome },
  props: { ...FIELD_PROPS },
  setup(props) {
    const field = useField(props);
    const editor = useEditor();

    const control = ref(null);

    /**
     * Follow the content, up to the bound the stylesheet sets.
     *
     * `auto` first, then the scroll height: without the reset the control can only
     * ever grow, because a control already tall enough for its content reports a
     * scroll height equal to its own height. `max-block-size` in the stylesheet is
     * what stops it, so this function never has to know the limit.
     */
    function resize() {
      const el = control.value;
      if (el === null) return;
      el.style.blockSize = 'auto';
      // The size set is the border box and the scroll height leaves the border out, so add it
      // back: measured, because an invalid field draws a thicker one.
      el.style.blockSize = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
    }

    onMounted(resize);
    // On the VALUE rather than on the input event, so a value arriving from a
    // migration or from a reordered repeatable item is sized too.
    watch(field.value, () => nextTick(resize));

    const removed = computed(() =>
      props.field === INLINE ? flattenedTypes(field.value.value) : [],
    );

    return {
      ...field,
      control,
      resize,
      inline: computed(() => props.field === INLINE),
      chrome: editor.chrome,
      report: computed(() => describeFlattening(removed.value, editor.chrome, editor.locale)),
      /*
       * THE KEY, AND THE RESOLVER CALL STAYS IN THE TEMPLATE. Resolving it here and
       * exposing the finished string would work and would be marginally tidier, and
       * `test/no-display-literals.test.js` would then have no way to tell this
       * attribute from `:placeholder="'Write in Markdown'"` — which is exactly the
       * bound-literal form that check exists to catch. Keeping the call visible keeps
       * the rule mechanical.
       */
      placeholderKey: computed(() =>
        props.field === INLINE
          ? 'studio.markdownInline.placeholder'
          : 'studio.markdown.placeholder',
      ),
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
      <textarea
        :id="wrap.controlId"
        ref="control"
        :class="['wn-control', 'wn-control--markdown', { 'wn-control--markdown-inline': inline }]"
        :rows="inline ? 1 : 4"
        :placeholder="chrome(placeholderKey)"
        :required="wrap.required"
        :aria-describedby="wrap.describedBy"
        :aria-invalid="wrap.invalid ? 'true' : undefined"
        :value="value ?? ''"
        @input="wrap.onInput($event.target.value)"
        @blur="wrap.onBlur()"
      ></textarea>

      <!--
        THE FLATTENING REPORT, AND IT IS NEITHER THE ERROR ELEMENT NOR A LIVE REGION.
        It sits after the control and before the error position, in the muted
        foreground. It carries no `role`, no `aria-live`, and no identifier in
        `aria-describedby`: FORM-023 makes this explicitly not a verdict, and a report
        delivered as a status message is a verdict by delivery even when it is not one
        by wording. See `flattening.js` for the specification text.
      -->
      <p v-if="report !== ''" class="wn-markdown__report">{{ report }}</p>
    </template>
  </FieldChrome>
</template>

<style>
.wn-control--markdown {
  /* The script sizes this in pixels, so the border and padding have to be inside the
   * number it sets or the control grows by its own padding on every edit. */
  box-sizing: border-box;
  font-family: var(--wn-font-mono);
  /*
   * A MINIMUM AND A MAXIMUM, BOTH IN LINE BOXES RATHER THAN IN PIXELS. Expressed this
   * way they follow the reader's line height, so a user stylesheet that raises it
   * (WCAG 1.4.12) makes the control taller rather than making its text clip. A pixel
   * height here would be the fixed height the rest of this package refuses.
   */
  min-block-size: calc(4em * var(--wn-line-height-body));
  max-block-size: calc(20em * var(--wn-line-height-body));
  overflow-y: auto;
  /* Manual resizing stays available; the script sets the size, the author overrides
   * it. `resize: block` rather than `both`, because horizontal resizing is what
   * reintroduces the 320px horizontal scroll. */
  resize: block;
  /* UI-SPEC E7 long-text: an unbroken token — a URL with no spaces in it — breaks
   * rather than forcing the column to scroll sideways. */
  overflow-wrap: anywhere;
}

/* The inline tier: one line to start, in the form's font. The minimum is one line box and
 * the control's own padding and its thicker invalid border, so the script's size never falls under it. */
.wn-control--markdown-inline {
  font-family: inherit;
  min-block-size: calc(
    1em * var(--wn-line-height-body) + 2 * var(--wn-space-sm) + 2 * var(--wn-border-width-strong)
  );
}

/* The placeholder is muted, which is the whole of E7's empty state: there is no
 * separate empty presentation for a text control, because the control IS the
 * presentation. */
.wn-control--markdown::placeholder {
  color: var(--wn-fg-muted);
  opacity: 1;
}

.wn-markdown__report {
  margin: 0;
  font-size: var(--wn-font-size-label);
  font-weight: var(--wn-font-weight-regular);
  line-height: var(--wn-line-height-label);
  /* Muted, and never the danger colour. See the template comment and `flattening.js`. */
  color: var(--wn-fg-muted);
  overflow-wrap: anywhere;
}
</style>
