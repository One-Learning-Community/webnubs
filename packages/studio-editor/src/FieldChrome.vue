<script>
// The wrapper every field renders inside, and the owner of every piece of chrome
// around it: the label, the description, the error text, and the required marker.
//
// FORM-015 puts this obligation on the host and FORM-016 forbids a widget from
// meeting it. The rationale is worth restating where the code is, because the
// shape of this file is the rationale: the association between a label and its
// control, the wiring of a description, and the announcement of an error are the
// parts of a form most often got wrong, and they are got wrong once per
// implementation rather than once per field only if ONE implementation owns them.
// A host that owns them can be audited once. A form whose chrome is contributed by
// every widget on the page cannot be audited at all.
//
// THE DESCRIPTION REFERENCE ORDER IS A FIXED RULE AND NOT A CONVENTION. The list
// names the description first and the error second, always. Advice about a recommended
// field, when shown, sits between them, and never appears with an error. The two orders read
// differently — one announces what the field is for and then what is wrong with it,
// the other announces the complaint and then explains the field — and only the
// first is right. It is written as a rule here because a later edit that reorders
// them produces output that is still well-formed, still passes every check that
// counts entries, and is only wrong to somebody listening to it.
//
// ABSENT ENTRIES ARE OMITTED RATHER THAN EMITTED EMPTY. An identifier in
// `aria-describedby` that names no element is a dangling reference, and what a
// screen reader does with it is announce nothing where a description should have
// been — the silent failure, again, in the one attribute whose entire job is to
// make something audible. When neither entry is present the attribute is not set at
// all, because `aria-describedby=""` is a list of one empty name.
//
// THE REQUIRED MARKER IS THE TRANSLATED WORD AND NOT A SYMBOL. An asterisk carries
// no accessible name, cannot be localised, and means "footnote" to a substantial
// fraction of the people who see it. UI-SPEC's Copywriting Contract makes the word
// normative; this is where it is rendered.
//
// AND IT IS HIDDEN FROM THE ACCESSIBLE NAME, which is the one decision in this file
// that looks like a mistake and is not. The marker sits INSIDE the label element,
// because it belongs to the label visually and has to wrap with it at 320px. A
// label's exposed text is the control's accessible name, so leaving the word in it
// would make every required field announce as "Title Required, required, edit text":
// the state is already carried by the `required` attribute, which is the mechanism
// built for it and the one a screen reader already speaks. `aria-hidden` on the
// marker removes the duplicate and leaves the accessible name exactly the resolved
// label. Nothing is lost — the word is still visible, still translated, still in a
// catalog, and the requirement still reaches assistive technology.
//
// The one field that cannot use the `required` attribute is the boolean, where it
// would mean "must be CHECKED" rather than "must have a value"; it sets
// `aria-required` instead. See `fields/BooleanField.vue`.
//
// THE INVALID BOUNDARY IS DRAWN ON THIS WRAPPER AND NOT ON THE CONTROL (UI-SPEC
// A-3). For a built-in field either would work. For a custom field the control is
// inside a shadow root the studio cannot paint into, and drawing the rail in one
// place for one kind of field and another place for the other is how two field
// kinds start looking like two products.
//
// `hideChrome` IS THE CUSTOM-FIELD MODE, AND IT HIDES THE CHROME RATHER THAN THE
// WRAPPER. UI-SPEC A-1 and AUTHORING-018 require a host's visible chrome for a custom
// field to be hidden from assistive technology, because the field has already applied
// the same label and description to its own internal control inside its own root, where
// the association resolves (A11Y-002) — so leaving them exposed here would announce every
// custom field's label twice, once as an orphan text node associated with nothing.
//
// Three things change together and none of them is optional:
//
//  1. Each chrome element carries `aria-hidden="true"`. The WRAPPER does not: hiding it
//     would hide the field inside it, which is the whole control.
//  2. The label is rendered as a paragraph rather than a `label`, and carries no `for`.
//     There is no control in this tree for it to name — the control is inside the
//     field's root — so a `for` here would be a dangling reference, which is the silent
//     failure this file exists to prevent.
//  3. No identifier is emitted on the description or the error, and the slot's
//     `describedBy` is absent. AUTHORING-019 forbids setting a label or description
//     REFERENCE on a custom field's element, and an identifier nothing may reference is
//     an invitation to reference it.
//
// The invalid rail and the error text are unchanged in this mode, which is A-3 exactly:
// the studio draws the indication where the studio owns the pixels.

import { computed, defineComponent } from 'vue';
import { adviceIdFor, descriptionIdFor, errorIdFor } from './field-id.js';
import { IconError } from './icons.js';
import { useChrome } from './editor-context.js';

export default defineComponent({
  name: 'WnFieldChrome',
  components: { IconError },
  props: {
    /** The identifier of the control this chrome belongs to. From `field-id.js`. */
    controlId: { type: String, required: true },
    /** Already resolved through the widget field catalog by the layout adapter. */
    label: { type: String, default: '' },
    description: { type: String, default: '' },
    /** Already resolved through the chrome catalog by whoever produced the verdict. */
    error: { type: String, default: '' },
    // Advice about a recommended field left empty (FORM-063). Shown only when there is no error.
    advice: { type: String, default: '' },
    required: { type: Boolean, default: false },
    /** Custom-field mode. See this file's header. */
    hideChrome: { type: Boolean, default: false },
  },
  emits: ['validate', 'field-input'],
  setup(props, { emit }) {
    const descriptionId = computed(() => descriptionIdFor(props.controlId));
    const errorId = computed(() => errorIdFor(props.controlId));

    /**
     * Invalid is derived from the presence of error TEXT rather than taken as a
     * separate flag. A field marked invalid with nothing to say is a field an
     * author cannot fix, and keeping the two in one variable makes that state
     * unrepresentable rather than merely discouraged.
     */
    const invalid = computed(() => props.error !== '');
    const adviceId = computed(() => adviceIdFor(props.controlId));
    const advised = computed(() => props.advice !== '' && !invalid.value);

    return {
      chrome: useChrome(),
      descriptionId,
      errorId,
      invalid,
      adviceId,
      advised,
      describedBy: computed(() => {
        // Absent in custom-field mode, because the elements it would name carry no
        // identifier there and AUTHORING-019 forbids the reference in any case.
        if (props.hideChrome) return undefined;
        const ids = [];
        // Description first. Always. See this file's header.
        if (props.description !== '') ids.push(descriptionId.value);
        if (advised.value) ids.push(adviceId.value);
        if (invalid.value) ids.push(errorId.value);
        return ids.length === 0 ? undefined : ids.join(' ');
      }),
      /** UI-SPEC A-5: validate on blur. The control is in the slot, so the handler goes down. */
      onBlur: () => emit('validate', 'blur'),
      /** A-5's other half: report the edit, and never introduce an error from it. */
      onInput: (value) => emit('field-input', value),
    };
  },
});
</script>

<template>
  <div
    class="wn-field"
    :class="{ 'wn-field--invalid': invalid }"
    :data-wn-invalid="invalid ? 'true' : undefined"
  >
    <component
      :is="hideChrome ? 'p' : 'label'"
      class="wn-field__label"
      :for="hideChrome ? undefined : controlId"
      :aria-hidden="hideChrome ? 'true' : undefined"
    >
      <span class="wn-field__label-text">{{ label }}</span>
      <span v-if="required" class="wn-field__required" aria-hidden="true">{{
        chrome('studio.field.required')
      }}</span>
    </component>

    <p
      v-if="description !== ''"
      :id="hideChrome ? undefined : descriptionId"
      class="wn-field__description"
      :aria-hidden="hideChrome ? 'true' : undefined"
    >
      {{ description }}
    </p>

    <slot
      :control-id="controlId"
      :described-by="describedBy"
      :invalid="invalid"
      :required="required"
      :on-blur="onBlur"
      :on-input="onInput"
    />

    <!--
      ADVICE, NOT AN ERROR AND NOT A LIVE REGION. It is read with the control through
      `aria-describedby`, in the muted foreground, and carries no role: FORM-062 forbids refusing
      anything on a recommended field, and a status message would be a verdict by delivery.
    -->
    <p
      v-if="advised"
      :id="hideChrome ? undefined : adviceId"
      class="wn-field__advice"
      :aria-hidden="hideChrome ? 'true' : undefined"
    >
      {{ advice }}
    </p>

    <p
      v-if="invalid"
      :id="hideChrome ? undefined : errorId"
      class="wn-field__error"
      :aria-hidden="hideChrome ? 'true' : undefined"
    >
      <IconError class="wn-field__error-glyph" />
      <span class="wn-field__error-text">{{ error }}</span>
    </p>
  </div>
</template>

<style>
/*
 * UNSCOPED, DELIBERATELY, AND EVERY SELECTOR PREFIXED. Scoped styles are compiled
 * against the component that OWNS the markup, and the control here arrives through
 * a slot — so it belongs to the field component's scope and not to this one. A
 * scoped stylesheet would therefore need `:slotted()` on every rule that touches a
 * control, which is a mechanism to remember rather than a property to rely on. The
 * `wn-` prefix and the `.wn-studio` scope root do the containment instead, and they
 * do it for the token layer too, so there is one answer rather than two.
 *
 * NO FIXED HEIGHT ANYWHERE IN THIS FILE. WCAG 1.4.12 requires the layout to survive
 * line-height 1.5, letter-spacing 0.12em, word-spacing 0.16em and paragraph spacing
 * 2em, and a fixed-height field row is the standard way to fail it.
 */

.wn-field {
  display: flex;
  flex-direction: column;
  gap: var(--wn-space-sm);
  margin-block-end: var(--wn-space-lg);
  /* The rail is always drawn and is transparent until it is not, so that turning
   * it on does not change the field's inline size and shift the column. */
  border-inline-start: var(--wn-invalid-rail-width) solid transparent;
  padding-inline-start: var(--wn-space-sm);
  transition: border-color var(--wn-motion-duration) linear;
}

.wn-field--invalid {
  border-inline-start-color: var(--wn-danger);
}

.wn-field__label {
  /* Zeroed because in custom-field mode this element is a paragraph rather than a label,
   * and a paragraph's default block margin would put the studio's chrome at a different
   * rhythm from every built-in field's. */
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--wn-space-xs);
  font-size: var(--wn-font-size-label);
  font-weight: var(--wn-font-weight-label);
  line-height: var(--wn-line-height-label);
  color: var(--wn-fg);
}

/* UI-SPEC L-3: labels wrap and never truncate. `anywhere` rather than `break-word`
 * so that an unbroken token — a term with no spaces in it — breaks instead of
 * forcing the whole column to scroll at a 320px viewport. */
.wn-field__label-text {
  overflow-wrap: anywhere;
}

.wn-field__required {
  font-size: var(--wn-font-size-label);
  font-weight: var(--wn-font-weight-regular);
  color: var(--wn-fg-muted);
  border: var(--wn-border-width) solid var(--wn-border-subtle);
  border-radius: var(--wn-space-xs);
  padding-inline: var(--wn-space-xs);
}

.wn-field__description {
  margin: 0;
  font-size: var(--wn-font-size-label);
  font-weight: var(--wn-font-weight-regular);
  line-height: var(--wn-line-height-label);
  color: var(--wn-fg-muted);
  overflow-wrap: anywhere;
}

.wn-field__advice {
  margin: 0;
  font-size: var(--wn-font-size-label);
  font-weight: var(--wn-font-weight-regular);
  line-height: var(--wn-line-height-label);
  color: var(--wn-fg-muted);
  overflow-wrap: anywhere;
}

.wn-field__error {
  display: flex;
  align-items: flex-start;
  gap: var(--wn-space-xs);
  margin: 0;
  font-size: var(--wn-font-size-label);
  font-weight: var(--wn-font-weight-regular);
  line-height: var(--wn-line-height-label);
  /* Colour is never the only signal (1.4.1): the glyph beside this text is what
   * survives removing all colour. */
  color: var(--wn-danger);
  overflow-wrap: anywhere;
}

.wn-field__error-glyph {
  flex: none;
  /* Optically centred on the first line of the text beside it, expressed in the
   * line box rather than as a fixed offset so it follows increased line spacing. */
  margin-block-start: calc((1em * var(--wn-line-height-label) - 1em) / 2);
}

.wn-field__error-text {
  overflow-wrap: anywhere;
}

/*
 * THE CONTROL'S OWN CHROME LIVES HERE RATHER THAN IN SEVEN FIELD FILES, because a
 * control's boundary and its focus ring are chrome, and chrome is this component's
 * job. Seven copies would be seven places for the focus ring's offset to be
 * dropped, and the offset is load-bearing for contrast (see `tokens.css`).
 */

.wn-control {
  inline-size: 100%;
  /* 16px on every text input is functional, not aesthetic: see `tokens.css`. */
  font-family: inherit;
  font-size: var(--wn-font-size-body);
  line-height: var(--wn-line-height-body);
  color: var(--wn-fg);
  /* Every input fill is the dominant surface on every surface — a control tinted
   * to match the panel it sits on loses the boundary that says it is a control. */
  background-color: var(--wn-surface);
  border: var(--wn-border-width) solid var(--wn-border);
  border-radius: var(--wn-space-xs);
  padding-block: var(--wn-space-sm);
  padding-inline: var(--wn-space-sm);
  transition:
    border-color var(--wn-motion-duration) linear,
    outline-color var(--wn-motion-duration) linear;
}

/*
 * A number or a choice keeps its own width instead of stretching across the column: a score of
 * 1 in a box a thousand pixels wide reads as a field waiting for a paragraph. It never grows
 * past the column, so a choice with a long option still fits at 320px. Both `align-self` and
 * `justify-self`, because a field is a flex column and a compact repeat row is a grid.
 */
.wn-control--short {
  box-sizing: border-box;
  inline-size: auto;
  min-inline-size: min(12em, 100%);
  max-inline-size: 100%;
  align-self: flex-start;
  justify-self: start;
}

.wn-control:focus-visible {
  outline: var(--wn-focus-ring-width) solid var(--wn-accent);
  outline-offset: var(--wn-focus-ring-offset);
}

.wn-field--invalid .wn-control {
  border-color: var(--wn-danger);
  border-width: var(--wn-border-width-strong);
}

.wn-control:disabled {
  background-color: var(--wn-surface-sunken);
  color: var(--wn-fg-muted);
}

/*
 * A checkbox sits BESIDE its label, the way every checkbox an author has met does,
 * rather than under it like a text box. The field is a flex column whose items
 * stretch, which drew the box as a centred mark in a full-width strip; as a two-column
 * grid the box takes its own size, and the description and any error line up under
 * the label text.
 */
.wn-field:has(> .wn-control--checkbox) {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  column-gap: var(--wn-space-sm);
  align-items: center;
}

.wn-field:has(> .wn-control--checkbox) > .wn-control--checkbox {
  grid-row: 1;
  grid-column: 1;
}

.wn-field:has(> .wn-control--checkbox) > :not(.wn-control--checkbox) {
  grid-column: 2;
}

/* The accent's third reserved use: the checked or selected mark. */
.wn-control--checkbox {
  inline-size: auto;
  margin: 0;
  min-inline-size: var(--wn-space-md);
  min-block-size: var(--wn-space-md);
  accent-color: var(--wn-accent);
}

/*
 * A neutral control: transparent fill, boundary, ordinary foreground. Every
 * interactive element in this package that is not the harness's one Publish button
 * looks like this, which is what keeps the accent meaning "the thing to press".
 */
.wn-button {
  display: inline-flex;
  align-items: center;
  gap: var(--wn-space-xs);
  /* Both axes, because the 44px floor is about the target and not about the text. */
  min-block-size: var(--wn-target-min);
  min-inline-size: var(--wn-target-min);
  font-family: inherit;
  font-size: var(--wn-font-size-body);
  line-height: var(--wn-line-height-body);
  color: var(--wn-fg);
  background-color: transparent;
  border: var(--wn-border-width) solid var(--wn-border);
  border-radius: var(--wn-space-xs);
  padding-block: var(--wn-space-sm);
  padding-inline: var(--wn-space-md);
  transition: background-color var(--wn-motion-duration) linear;
}

.wn-button:focus-visible {
  outline: var(--wn-focus-ring-width) solid var(--wn-accent);
  outline-offset: var(--wn-focus-ring-offset);
}

.wn-button:disabled {
  color: var(--wn-fg-muted);
  background-color: var(--wn-surface-sunken);
}
</style>
