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
import { computed, defineComponent, ref } from 'vue';

import { isTokenValue, typeOfSyntax } from '@webnubs/content-validate/tokens';

import { useChrome } from '../editor-context.js';
import { fill } from '../i18n/fill.js';
import { contrastRatio } from './contrast.js';

const HEX6 = /^#[0-9a-f]{6}$/i;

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
  },
  emits: ['tokens', 'invalid'],
  setup(props, { emit }) {
    const chrome = useChrome();
    /** What is typed but not valid, by token name, so the input keeps it. */
    const drafts = ref({});

    const rows = computed(() =>
      props.declarations
        .map((declaration) => ({ ...declaration, type: typeOfSyntax(declaration.syntax) }))
        .filter((row) => row.type !== undefined),
    );
    const byName = computed(() => new Map(rows.value.map((row) => [row.name, row])));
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

    const startingPoint = (row) =>
      baseOf(row) === undefined
        ? fill(chrome('studio.theme.default'), { value: row.default })
        : fill(chrome('studio.theme.baseline'), { value: baseOf(row) });

    return { chrome, rows, startingPoint, valueOf, pickable, problemOf, warningOf, set, reset, idOf, fill };
  },
});
</script>

<template>
  <section class="wn-theme" data-wn-theme>
    <component :is="`h${headingLevel}`" class="wn-theme__heading">
      {{ heading ?? chrome(group ? 'studio.theme.heading-group' : 'studio.theme.heading') }}
    </component>
    <div v-for="row in rows" :key="row.name" class="wn-theme__row" :data-wn-token="row.name">
      <label class="wn-theme__label" :for="idOf(row)">{{ row.description ?? row.name }}</label>
      <code class="wn-theme__name">{{ row.name }}</code>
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
        class="wn-theme__text"
        :value="valueOf(row)"
        :aria-invalid="problemOf(row) === '' ? undefined : 'true'"
        @change="set(row, $event.target.value)"
      />
      <button type="button" class="wn-theme__reset" @click="reset(row)">
        {{ chrome('studio.theme.reset') }}
      </button>
      <p class="wn-theme__default">
        {{ startingPoint(row) }}
      </p>
      <p v-if="problemOf(row) !== ''" class="wn-theme__problem">{{ problemOf(row) }}</p>
      <p v-if="warningOf(row) !== ''" class="wn-theme__warning">{{ warningOf(row) }}</p>
    </div>
  </section>
</template>

<style>
.wn-theme {
  box-sizing: border-box;
  inline-size: 100%;
  max-inline-size: var(--wn-form-max-inline-size);
  margin-inline: auto;
  padding-inline: var(--wn-space-md);
}

.wn-theme__row {
  display: grid;
  grid-template-columns: 1fr auto auto;
  /* Dense, so the text field, later in the document than the picker, still fills column one. */
  grid-auto-flow: row dense;
  gap: var(--wn-space-xs) var(--wn-space-sm);
  align-items: center;
  margin-block-end: var(--wn-space-md);
}

.wn-theme__label {
  grid-column: 1 / -1;
}

/* The text field, the picker and Reset keep their columns whatever is present. */
.wn-theme__text {
  grid-column: 1;
}

.wn-theme__picker {
  grid-column: 2;
}

.wn-theme__reset {
  grid-column: 3;
}

.wn-theme__name,
.wn-theme__default,
.wn-theme__problem,
.wn-theme__warning {
  grid-column: 1 / -1;
  margin: 0;
}
</style>
