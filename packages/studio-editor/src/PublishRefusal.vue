<script>
// The refusal — MIGRATE-044 made visible, and MIGRATE-045 made visibly absent.
//
// WHAT IT IS ABOUT: ABSENCE, AND NOT VALIDITY. Every entry here is a field that is
// required by its parent subschema, has no `default` of its own, and is not present
// in the config. A field holding a BAD value is not in this list: that is an ordinary
// validation error and it gates publishing through the ordinary path, on the field's
// own chrome, with no reference to migration at all. The specification separates them
// because they are answered by different questions — "is this value acceptable"
// against "is there a value" — and 13-migrations.md's own note gives the cost of
// folding them together: a missing required field reported as a validation error
// tells an author their input was rejected when no input was ever given.
//
// THIS IS THE DISTINCTION AN IMPLEMENTER COLLAPSES FIRST, so it is worth saying where
// the code is: `deriveNeedsAttention` answers the absence question and the validation
// seam answers the other one, and this component renders only the first.
//
// IT NEVER FILLS ANYTHING IN. There is no branch below that supplies, guesses or
// substitutes a value, and there must not be one. MIGRATE-040's rationale is explicit
// that a plausible default is a wrong answer nobody reviews — published under an
// author's name — and §15 exists so the hole is reported instead.
//
// IT TAKES FOCUS AND IT ANNOUNCES, ONCE PER ATTEMPT (UI-SPEC A-6 steps 2 and 3). The
// summary appears at the top of a form the author is not looking at the top of, so
// neither the appearance nor the refusal is perceivable without one of the two: focus
// moves to the heading, which is what puts a keyboard user at the list they have to work
// through, and the one live region carries the sentence for somebody who is not watching
// the screen. The heading takes `tabindex="-1"` — programmatically focusable, and not in
// the tab order, because a heading a user tabs to is a control that does nothing.
//
// PER ATTEMPT AND NOT PER APPEARANCE, AND THE TWO ARE NOT THE SAME COUNT. This file
// once said "ONCE" and drove both effects from `onMounted`, which is once per
// APPEARANCE: `FormRoot` renders this component under a `v-if` that stays true across
// two consecutive refused attempts, so the second refusal patched the living instance
// and no mount hook ran. An author who fixed one field of three and pressed Publish
// again got a changed list on screen, focus left on the button, and silence — which for
// somebody not watching the screen is a refusal that did not happen. WCAG 4.1.3 Status
// Messages is a procurement gate here and a status message delivered once per episode
// is an absent one. The effects are driven by the `attempt` prop below for that reason,
// and it is not redundant with `entries`: two attempts can produce equal lists.
//
// EACH ENTRY IS A BUTTON RATHER THAN AN ANCHOR, AND THE DEVIATION FROM UI-SPEC'S WORD
// "LINK" IS DELIBERATE. An anchor needs a fragment to point at, which means an
// identifier on the target — and for a custom field the target is a custom element
// host in a neighbourhood arranged to carry no IDREF at all (A-2, AUTHORING-019). An
// anchor with no `href` is not a link to assistive technology; it is a span. A button
// is what a control that moves focus actually is, it is keyboard-operable by the
// platform's own rules, and it leaves the focus decision to `focus-field.js`, where
// AUTHORING-023's boolean return is honoured.
//
// NO INNER SCROLL CONTAINER, HOWEVER LONG THE LIST IS (E5 overflow, consistent with
// A-8). Twenty unset fields make the summary longer. A nested scroller inside a form
// is a documented screen-reader and reflow hazard, and it would hide the very list the
// author has been sent here to read.

import { computed, defineComponent, nextTick, ref, watch } from 'vue';
import { useEditor } from './editor-context.js';
import { focusField } from './focus-field.js';
import { fill } from './i18n/fill.js';
import { IconError } from './icons.js';

export default defineComponent({
  name: 'WnPublishRefusal',
  components: { IconError },
  props: {
    /**
     * The needs-attention entries, exactly as `deriveNeedsAttention` returned them.
     *
     * Each carries an absolute `pointer`, an UNRESOLVED `labelKey`, and — for a field
     * inside a repeatable group — the containing item's pointer and zero-based index.
     * Resolution happens here because this is where the locale and the catalogs are;
     * a derivation that returned display text would have to be re-run when a
     * preference changed.
     */
    entries: { type: Array, default: () => [] },

    /**
     * Which refused attempt this is — a monotonic count from `FormRoot`, not a flag.
     *
     * A COUNT RATHER THAN THE ENTRIES, because the entries are not a reliable signal
     * that a second attempt happened: an author who presses Publish twice without
     * changing anything produces an equal list, and one who changes something unrelated
     * produces an equal list too. A count changes on every refusal by construction.
     */
    attempt: { type: Number, default: 0 },

    /**
     * Whose verdict this is: `needs-attention` (MIGRATE-044, the entries above) or `widget`
     * (LIFECYCLE-031, entries from `describeWidgetProblems`, each carrying the widget's own
     * `message` and the `fieldPointer` to focus). The heading and body say which.
     */
    kind: { type: String, default: 'needs-attention' },
  },
  setup(props) {
    const editor = useEditor();
    const chrome = editor.chrome;

    /** The heading, so the refusal can put focus on it the moment it appears. */
    const headingElement = ref(null);

    // A widget refusal in which no problem names a field is said as a whole, not counted: the
    // count would number settings the author has nowhere to find.
    const prefix = computed(() => {
      if (props.kind !== 'widget') return 'studio.publish.refusal';
      const placed = props.entries.some((entry) => entry.fieldPointer !== '');
      return placed ? 'studio.publish.widgetRefusal' : 'studio.publish.widgetRefusal.unplaced';
    });
    const heading = computed(() =>
      prefix.value.endsWith('.unplaced')
        ? chrome(`${prefix.value}.heading`)
        : chrome(`${prefix.value}.heading`, props.entries.length),
    );

    watch(
      // TWO SOURCES, AND EACH COVERS AN ATTEMPT THE OTHER DOES NOT.
      //
      // `attempt` is every refusal after the first: the component is already mounted
      // and already on screen, and this is the only prop guaranteed to differ.
      //
      // `headingElement` is the first one. The template ref goes from `null` to the
      // element as the summary mounts, and that transition is the earliest moment there
      // is anything to focus. `immediate: true` is the obvious way to write "and also
      // on the first appearance" and it is WRONG here — Vue runs an immediate callback
      // synchronously inside `setup`, where the ref is still `null`, so `?.focus()`
      // silently does nothing and the first refusal loses the focus move it had under
      // the mount hook. That was measured, not assumed: `publish-gate.test.js`'s
      // first-press focus assertion fails against the immediate form.
      [() => props.attempt, headingElement],
      () => {
        // Nothing to focus means nothing on screen to announce ABOUT. The pair stays
        // together: a sentence about a summary that is not rendered is a sentence that
        // sends somebody to a place that is not there.
        if (headingElement.value === null) return;

        // A-6 STEP 3, BOTH HALVES, AND NEITHER IS REDUNDANT. Focus serves the person
        // working the keyboard; the announcement serves the person who is not watching
        // the screen and whose focus has not moved anywhere they would notice.
        headingElement.value.focus();
        editor.announce(heading.value);
      },
      // `post`, so the heading's TEXT is the count of THIS attempt before it is read.
      // Pre-flush, the DOM and the computed are still the previous refusal's, and the
      // region would carry the last attempt's sentence about this one.
      { flush: 'post' },
    );

    return {
      chrome,
      heading,
      headingElement,
      body: computed(() => chrome(`${prefix.value}.body`)),
      rows: computed(() =>
        props.entries.map((entry, index) =>
          props.kind === 'widget'
            ? {
                key: `${index}:${entry.pointer}`,
                pointer: entry.fieldPointer,
                text: describeWidgetEntry(entry, editor, chrome),
              }
            : { key: entry.pointer, pointer: entry.pointer, text: describe(entry, editor, chrome) },
        ),
      ),
      /**
       * A-6 step 4. The outcome is not inspected here because there is nothing this
       * component would do differently with it: `focus-field.js` has already applied
       * AUTHORING-023's fallback, and a second attempt from here would be exactly the
       * retry FOCUS-004 forbids.
       *
       * @param {string} pointer
       * @returns {void}
       */
      reveal: async (pointer) => {
        // A field inside a listed repeat's hidden item is shown first; see
        // `editor-context.js` `reveal`. Focus waits for the DOM to show it.
        editor.reveal(pointer);
        await nextTick();
        focusField(pointer);
      },
    };
  },
});

/**
 * What one entry says.
 *
 * THE LABEL COMES FROM THE WIDGET'S OWN CATALOG AND THE ITEM NAME FROM THE STUDIO'S,
 * and the two stores are never merged (FORM-039, UI-SPEC I-1). A translator localising
 * a widget's editor touches the first and never the second, which is the whole content
 * of SCHEMA-04's claim.
 *
 * A subschema carrying no label at all resolves to the POINTER, verbatim. That is the
 * loud failure I-2 prefers: an author sees which field the studio means and can find
 * it, and an administrator sees that a widget shipped a field with no label. The quiet
 * alternative is an entry with no text, which is an unlabelled control in a list whose
 * entire job is to name things.
 *
 * @param {object} entry
 * @param {object} editor
 * @param {(key: string, count?: number) => string} chrome
 * @returns {string}
 */
function describe(entry, editor, chrome) {
  const label = typeof entry.labelKey === 'string' ? editor.field(entry.labelKey) : entry.pointer;
  if (entry.itemIndex === null || entry.itemIndex === undefined) return label;

  return fill(chrome('studio.publish.refusal.entry.inItem'), {
    label,
    // The ordinal is the studio's to phrase, through a plural-aware catalog key —
    // `needs-attention.js` says so where it carries the zero-based index.
    item: chrome('studio.repeat.item', entry.itemIndex + 1),
  });
}

/**
 * What one entry of the widget's own refusal says: the field, as a needs-attention entry names
 * it, then the widget's message. A problem that names no field is its message alone.
 *
 * @param {object} entry A `describeWidgetProblems` entry.
 * @param {object} editor
 * @param {(key: string, count?: number) => string} chrome
 * @returns {string}
 */
function describeWidgetEntry(entry, editor, chrome) {
  if (entry.labelKey === null) return entry.message;
  const field = describe({ ...entry, pointer: entry.fieldPointer }, editor, chrome);
  return fill(chrome('studio.publish.widgetRefusal.entry'), {
    label: field,
    message: entry.message,
  });
}
</script>

<template>
  <section class="wn-refusal">
    <!--
      `tabindex="-1"` so focus can be placed here and the heading is still not a tab
      stop. It is NOT a live region: the studio has exactly one (A-4), the announcement
      goes through it, and `role="alert"` here would be a second one.
    -->
    <h2 ref="headingElement" class="wn-refusal__heading" tabindex="-1">
      <IconError class="wn-refusal__glyph" />
      <span class="wn-refusal__heading-text">{{ heading }}</span>
    </h2>

    <p class="wn-refusal__body">{{ body }}</p>

    <ol class="wn-refusal__list">
      <li v-for="row in rows" :key="row.key" class="wn-refusal__entry">
        <!-- A row that names no field is text: a button here would focus nothing. -->
        <button
          v-if="row.pointer !== ''"
          type="button"
          class="wn-refusal__link"
          @click="reveal(row.pointer)"
        >
          {{ row.text }}
        </button>
        <span v-else class="wn-refusal__text">{{ row.text }}</span>
      </li>
    </ol>
  </section>
</template>

<style>
/*
 * NOT ONE `overflow` DECLARATION AND NO FIXED HEIGHT IN THIS FILE. The first is E5's
 * overflow row — a long list lengthens the summary and introduces no inner scroller —
 * and the second is 1.4.12's text-spacing requirement.
 */

.wn-refusal {
  margin-block-end: var(--wn-space-xl);
  padding: var(--wn-space-md);
  /* The destructive treatment, and it arrives only after an attempted publish. UI-SPEC
   * puts the alarm state on the publish attempt rather than on the open, because
   * MIGRATE-045 forbids gating the open at all — so this surface is one an author
   * reaches by acting, never one they are met with. */
  background-color: var(--wn-danger-tint);
  border-inline-start: var(--wn-invalid-rail-width) solid var(--wn-danger);
  border-radius: var(--wn-space-xs);
}

.wn-refusal__heading {
  display: flex;
  align-items: flex-start;
  gap: var(--wn-space-xs);
  margin-block: 0 var(--wn-space-sm);
  font-size: var(--wn-font-size-heading);
  font-weight: var(--wn-font-weight-heading);
  line-height: var(--wn-line-height-heading);
  color: var(--wn-fg);
}

.wn-refusal__heading:focus-visible {
  outline: var(--wn-focus-ring-width) solid var(--wn-accent);
  outline-offset: var(--wn-focus-ring-offset);
}

.wn-refusal__glyph {
  flex: none;
  color: var(--wn-danger);
  margin-block-start: calc((1em * var(--wn-line-height-heading) - 1em) / 2);
}

.wn-refusal__heading-text,
.wn-refusal__body,
.wn-refusal__text {
  overflow-wrap: anywhere;
}

.wn-refusal__body {
  margin-block: 0 var(--wn-space-md);
  color: var(--wn-fg);
}

.wn-refusal__list {
  margin: 0;
  padding-inline-start: var(--wn-space-lg);
}

.wn-refusal__entry {
  margin-block-end: var(--wn-space-sm);
}

.wn-refusal__entry:last-child {
  margin-block-end: 0;
}

/*
 * A control that looks like a link and is a button, for the reason in this file's
 * header. It is NOT `.wn-button`: a 44px-square bordered box per entry would turn a
 * list of field names into a wall of controls, and the target-size floor is about
 * pointer targets rather than about text in a list, which is why 2.5.5 exempts inline
 * text. The full localized label is here and it WRAPS (L-3) — `start` alignment and
 * `overflow-wrap` rather than any truncation.
 */
.wn-refusal__link {
  display: inline;
  /* A button is an inline block whatever `display` says, and an inline block sits on its LAST
   * line's baseline, so a wrapped entry pulled the list's "1." down to its second line. */
  vertical-align: top;
  margin: 0;
  padding: 0;
  font-family: inherit;
  font-size: var(--wn-font-size-body);
  line-height: var(--wn-line-height-body);
  text-align: start;
  color: var(--wn-danger);
  background-color: transparent;
  border: 0;
  border-radius: var(--wn-space-xs);
  text-decoration: underline;
  overflow-wrap: anywhere;
}

.wn-refusal__link:focus-visible {
  outline: var(--wn-focus-ring-width) solid var(--wn-accent);
  outline-offset: var(--wn-focus-ring-offset);
}
</style>
