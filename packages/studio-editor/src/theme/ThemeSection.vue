<script>
// The Theme section: an input per declared token, the author's values for this widget entry.
//
// BUILT FROM THE DECLARATIONS ALONE. Nothing here knows any widget: every token gets a text
// input checked against its type's syntax, and each shows the
// description the widget wrote. A colour also gets a picker, but only while the colour in force
// is six-digit hex: a picker can show nothing else, and would show `transparent` as black. A
// value that is not one of its type is held in the input with
// a message and not emitted. A colour drawn `on` another colour is measured against it, and a
// pair under 4.5:1 is warned about but still emitted: the choice is the author's, and a
// learner who asks for more contrast never gets it (A11Y-030).
//
// CLOSED UNTIL THE AUTHOR OPENS IT, AND GROUPED BY TYPE. A widget may declare dozens of tokens,
// and the section sits between the form and the embedder's Save, so open it would put every one
// of them between an author and saving. The heading is the disclosure (a button inside the
// heading, so the heading stays a heading). Inside, colours and font stacks come first, the
// tokens an author is likeliest to want; lengths, numbers and times wait behind "More settings".
// Type is the only grouping this section can know: it knows no widget, and a declaration carries
// no "advanced" marker. A group holding a value marked not valid stays open whatever the author
// last chose, so "fix it in the Theme section" always points at something on screen.
import { computed, defineComponent, ref } from 'vue';

import { isTokenValue, typeOfSyntax } from '@webnubs/content-validate/tokens';

import { useChrome } from '../editor-context.js';
import { fill } from '../i18n/fill.js';
import { contrastRatio } from './contrast.js';

const HEX6 = /^#[0-9a-f]{6}$/i;

/** The types shown when the section opens; the rest wait behind "More settings". */
const FIRST = new Set(['color', 'font-family']);

export default defineComponent({
  name: 'WnThemeSection',
  props: {
    /** `[{name, syntax, default, description, on?}]`, the widget's declared tokens. */
    declarations: { type: Array, required: true },
    /** The entry's current `tokens`. */
    tokens: { type: Object, default: () => ({}) },
    /** A container's section themes the whole group. */
    group: { type: Boolean, default: false },
    /** What each input's id starts with, so several sections on one page keep their ids apart. */
    idPrefix: { type: String, default: 'wn-theme' },
    /** The embedder's heading, in place of "Theme". */
    heading: { type: String, default: undefined },
    /** The heading's level, for an embedder that nests the section under its own heading. */
    headingLevel: { type: Number, default: 2, validator: (level) => level >= 2 && level <= 6 },
    /**
     * Values to start from in place of each declared default: the host's, under the author's
     * (ENVELOPE-038). Shown as the host's, measured for contrast, and what reset returns to.
     */
    baseline: { type: Object, default: () => ({}) },
    /** Start open, with "More settings" open too, for a page whose whole job is theming. */
    open: { type: Boolean, default: false },
  },
  emits: ['tokens', 'invalid'],
  setup(props, { emit }) {
    const chrome = useChrome();
    /** What is typed but not valid, by token name, so the input keeps it. */
    const drafts = ref({});
    /** What the author last chose for each disclosure. */
    const opened = ref(props.open);
    const moreOpened = ref(props.open);

    const rows = computed(() =>
      props.declarations
        .map((declaration) => ({ ...declaration, type: typeOfSyntax(declaration.syntax) }))
        .filter((row) => row.type !== undefined),
    );
    const byName = computed(() => new Map(rows.value.map((row) => [row.name, row])));
    // With either group empty there is nothing to hold back: every row shows when the section opens.
    const firstRows = computed(() => {
      const first = rows.value.filter((row) => FIRST.has(row.type));
      return first.length === 0 || first.length === rows.value.length ? rows.value : first;
    });
    const moreRows = computed(() => rows.value.filter((row) => !firstRows.value.includes(row)));
    const holdsDraft = (list) => list.some((row) => drafts.value[row.name] !== undefined);
    const isOpen = computed(() => opened.value || holdsDraft(rows.value));
    const moreIsOpen = computed(() => moreOpened.value || holdsDraft(moreRows.value));
    const baseOf = (row) => props.baseline?.[row.name];
    const current = (row) => props.tokens?.[row.name] ?? baseOf(row) ?? row.default ?? '';

    const valueOf = (row) => drafts.value[row.name] ?? props.tokens?.[row.name] ?? '';
    /** The colour a picker can show, or undefined when the colour in force is not six-digit hex. */
    const pickable = (row) => {
      if (row.type !== 'color') return undefined;
      const value = current(row);
      return HEX6.test(value) ? value.toLowerCase() : undefined;
    };

    const problemOf = (row) => {
      const draft = drafts.value[row.name];
      return draft === undefined ? '' : chrome(`studio.theme.invalid.${row.type}`);
    };

    const warningOf = (row) => {
      if (row.type !== 'color' || row.on === undefined) return '';
      const other = byName.value.get(row.on);
      if (other === undefined) return '';
      const ratio = contrastRatio(current(row), current(other));
      return ratio !== null && ratio < 4.5
        ? fill(chrome('studio.theme.low-contrast'), {
            // The sentence ends with its own full stop; a description usually does too.
            other: (other.description ?? other.name).replace(/\.+$/, ''),
          })
        : '';
    };

    /** A copy of `record` without `name`. */
    const without = (record, name) =>
      Object.fromEntries(Object.entries(record ?? {}).filter(([key]) => key !== name));

    const set = (row, value) => {
      const text = String(value).trim();
      if (text === '' || isTokenValue(row.type, text)) {
        drafts.value = without(drafts.value, row.name);
        const others = without(props.tokens, row.name);
        emit('tokens', text === '' ? others : { ...others, [row.name]: text });
      } else {
        drafts.value = { ...drafts.value, [row.name]: text };
      }
      // The names whose input holds text that was not emitted, so an embedder that saves can
      // refuse to report a save of values the author can still see marked as not valid.
      emit('invalid', Object.keys(drafts.value));
    };

    const reset = (row) => set(row, '');
    const idOf = (row) => `${props.idPrefix}-${row.name.slice(2)}`;
    /**
     * A group held open by a value marked not valid does not close: the click takes focus to that
     * value instead, so it does something the author can see, and records nothing, so the group
     * does not snap shut under them once the value is fixed.
     */
    const focusDraft = (list) => {
      const row = list.find((candidate) => drafts.value[candidate.name] !== undefined);
      if (row === undefined) return false;
      document.getElementById(idOf(row))?.focus();
      return true;
    };
    const toggle = () => {
      if (!focusDraft(rows.value)) opened.value = !opened.value;
    };
    const toggleMore = () => {
      if (!focusDraft(moreRows.value)) moreOpened.value = !moreOpened.value;
    };

    const startingPoint = (row) =>
      baseOf(row) === undefined
        ? fill(chrome('studio.theme.default'), { value: row.default })
        : fill(chrome('studio.theme.baseline'), { value: baseOf(row) });

    return {
      firstRows,
      moreRows,
      isOpen,
      moreIsOpen,
      toggle,
      toggleMore,
      chrome,
      rows,
      startingPoint, valueOf, pickable, problemOf, warningOf, set, reset, idOf, fill };
  },
});
</script>

<template>
  <section class="wn-theme" data-wn-theme>
    <component :is="`h${headingLevel}`" class="wn-theme__heading">
      <button
        type="button"
        class="wn-theme__toggle"
        :aria-expanded="isOpen ? 'true' : 'false'"
        :aria-controls="`${idPrefix}__body`"
        @click="toggle"
      >
        {{ heading ?? chrome(group ? 'studio.theme.heading-group' : 'studio.theme.heading') }}
      </button>
    </component>
    <div :id="`${idPrefix}__body`" class="wn-theme__body" :hidden="!isOpen">
      <template v-for="list in moreRows.length === 0 ? [firstRows] : [firstRows, moreRows]" :key="list === firstRows ? 'first' : 'more'">
        <button
          v-if="list !== firstRows"
          type="button"
          class="wn-theme__toggle wn-theme__toggle--more"
          :aria-expanded="moreIsOpen ? 'true' : 'false'"
          :aria-controls="`${idPrefix}__more`"
          @click="toggleMore"
        >
          {{ chrome('studio.theme.more') }}
        </button>
        <div
          :id="list === firstRows ? undefined : `${idPrefix}__more`"
          class="wn-theme__group"
          :hidden="list !== firstRows && !moreIsOpen"
        >
          <div v-for="row in list" :key="row.name" class="wn-theme__row" :data-wn-token="row.name">
            <label class="wn-theme__label" :for="idOf(row)">{{ row.description ?? row.name }}</label>
            <!--
              THE PICKER COMES BEFORE THE TEXT FIELD IN THE DOCUMENT, and the grid draws it after. Typing
              a colour no picker can show and pressing Tab removes the picker as focus moves to it, which
              would leave focus on the page body; from the text field, Tab now always reaches Reset.
            -->
            <input
              v-if="pickable(row) !== undefined"
              type="color"
              class="wn-theme__picker"
              :aria-label="fill(chrome('studio.theme.pick'), { name: (row.description ?? row.name).replace(/\.+$/, '') })"
              :value="pickable(row)"
              @change="set(row, $event.target.value)"
            />
            <input
              :id="idOf(row)"
              type="text"
              class="wn-control wn-theme__text"
              :value="valueOf(row)"
              :aria-invalid="problemOf(row) === '' ? undefined : 'true'"
              @change="set(row, $event.target.value)"
            />
            <button type="button" class="wn-button wn-theme__reset" @click="reset(row)">
              {{ chrome('studio.theme.reset') }}
            </button>
            <p class="wn-theme__default">
              {{ startingPoint(row) }} <code class="wn-theme__name">{{ row.name }}</code>
            </p>
            <p v-if="problemOf(row) !== ''" class="wn-theme__problem">{{ problemOf(row) }}</p>
            <p v-if="warningOf(row) !== ''" class="wn-theme__warning">{{ warningOf(row) }}</p>
          </div>
        </div>
      </template>
    </div>
  </section>
</template>

<style>
.wn-theme {
  box-sizing: border-box;
  inline-size: 100%;
  max-inline-size: var(--wn-form-max-inline-size);
  margin-inline: auto;
  margin-block-start: var(--wn-space-xl);
  padding-inline: var(--wn-space-md);
}

.wn-theme__heading {
  margin: 0;
  font-size: var(--wn-font-size-heading);
  font-weight: var(--wn-font-weight-heading);
  line-height: var(--wn-line-height-heading);
}

/* A disclosure: the whole heading is the target, with a chevron that turns when it opens. */
.wn-theme__toggle {
  display: flex;
  align-items: center;
  gap: var(--wn-space-sm);
  inline-size: 100%;
  min-block-size: var(--wn-target-min);
  padding-block: var(--wn-space-xs);
  padding-inline: 0;
  font: inherit;
  color: var(--wn-fg);
  text-align: start;
  background: none;
  border: none;
  border-block-end: var(--wn-border-width) solid var(--wn-border-subtle);
  cursor: pointer;
}

.wn-theme__toggle::before {
  content: '';
  flex: none;
  inline-size: 0.5em;
  block-size: 0.5em;
  border-inline-end: 2px solid currentColor;
  border-block-end: 2px solid currentColor;
  transform: rotate(-45deg);
  transition: transform var(--wn-motion-duration) linear;
}

.wn-theme__toggle[aria-expanded='true']::before {
  transform: rotate(45deg);
}

.wn-theme__toggle:focus-visible {
  outline: var(--wn-focus-ring-width) solid var(--wn-accent);
  outline-offset: var(--wn-focus-ring-offset);
}

.wn-theme__toggle--more {
  margin-block: var(--wn-space-md);
  font-size: var(--wn-font-size-body);
  font-weight: var(--wn-font-weight-label);
  line-height: var(--wn-line-height-body);
}

.wn-theme__body {
  padding-block-start: var(--wn-space-md);
}

.wn-theme__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  /* Dense, so the text field, later in the document than the picker, still fills column one. */
  grid-auto-flow: row dense;
  gap: var(--wn-space-xs) var(--wn-space-sm);
  align-items: center;
  margin-block-end: var(--wn-space-lg);
}

.wn-theme__label {
  grid-column: 1 / -1;
  font-size: var(--wn-font-size-label);
  font-weight: var(--wn-font-weight-label);
  line-height: var(--wn-line-height-label);
  color: var(--wn-fg);
  overflow-wrap: anywhere;
}

/* The text field, the picker and Reset keep their columns whatever is present. */
.wn-theme__text {
  grid-column: 1;
  box-sizing: border-box;
  min-inline-size: 0;
}

.wn-theme__picker {
  grid-column: 2;
  box-sizing: border-box;
  inline-size: var(--wn-target-min);
  block-size: var(--wn-target-min);
  padding: 2px;
  background-color: var(--wn-surface);
  border: var(--wn-border-width) solid var(--wn-border);
  border-radius: var(--wn-space-xs);
  cursor: pointer;
}

.wn-theme__picker:focus-visible {
  outline: var(--wn-focus-ring-width) solid var(--wn-accent);
  outline-offset: var(--wn-focus-ring-offset);
}

.wn-theme__reset {
  grid-column: 3;
}

.wn-theme__default,
.wn-theme__problem,
.wn-theme__warning {
  grid-column: 1 / -1;
  margin: 0;
  font-size: var(--wn-font-size-label);
  line-height: var(--wn-line-height-label);
  color: var(--wn-fg-muted);
  overflow-wrap: anywhere;
}

.wn-theme__name {
  font-family: inherit;
}

/* A separator for the eye only: the alternative text after the slash is empty. */
.wn-theme__name::before {
  content: '· ' / '';
}

.wn-theme__problem {
  color: var(--wn-danger);
}
</style>
