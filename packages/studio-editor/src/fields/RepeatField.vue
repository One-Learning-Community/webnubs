<script>
// `repeat` — a repeatable group, and the place the accessible-by-construction claim
// is most easily lost.
//
// Every behaviour below carries the reason it is that way, because each one has an
// obvious alternative that looks better in a screenshot and fails somebody.
//
// ZERO ITEMS RENDERS A LINE AND THE ADD CONTROL, NEVER A BARE HEADING. An empty
// panel with a title and nothing under it reads as a form that failed to load. The
// line names the item, so an author knows what they would be adding.
//
// THE HEADER ALWAYS STATES THE COUNT (UI-SPEC A-9), so "many" is legible without
// counting. It goes through a plural-aware catalog key, because "1 items" is the
// kind of thing that reads as carelessness in English and as broken grammar in a
// language with more than two categories.
//
// REORDER IS OPERABLE BY CONTROL (A-7). Dragging may be added later as an
// enhancement and must never be the only path: a drag-only affordance fails 2.1.1
// Keyboard outright, at Level A, and it fails it for everybody using a keyboard
// rather than for a minority.
//
// DISABLED CONTROLS STAY IN THE DOM AND STAY PERCEIVABLE. With one item both reorder
// controls are rendered and both are disabled, occupying exactly the space they will
// occupy with two — so adding a second item does not reflow the control set under
// somebody's pointer. Rendering them conditionally is the obvious alternative and it
// moves the Remove control sideways the moment a second item appears, which is how a
// person ends up deleting the item they were trying to reorder.
//
// NO INNER SCROLL CONTAINER, EVER (A-8). Twenty items make the page longer. A nested
// scroller inside a form is a documented screen-reader and reflow hazard, and there
// is no virtualisation in this phase — so there is nothing to trade it against.
//
// REMOVE IS A TWO-STEP CONFIRMATION ONLY WHEN THE ITEM HOLDS A VALUE. The control
// becomes the question, with a destructive-filled confirm and a neutral cancel;
// focus moves to the confirm, and the escape key cancels and returns focus to the
// control that opened it. An ENTIRELY EMPTY item is removed on the first activation,
// because confirming the deletion of nothing is friction with no protective value —
// and an author who has just pressed Add and changed their mind is the commonest
// case there is. "Holds a value" counts `false` and `0` as values, which is
// `needs-attention.js`'s rule and for its reason: a falsy test asks a different
// question and disagrees exactly on the values authors are least likely to report.
//
// NO CONTROL IS ICON-ONLY. Every one renders its 16 pixel glyph beside its visible,
// localised text, so the accessible name IS the visible name — 2.5.3 Label in Name —
// and every string still resolves through a catalog. An `aria-label` standing in for
// absent visible text is not permitted here: it is invisible to sighted users, it
// drifts from the catalog, and it is the standard way an icon control ships
// untranslated.
//
// TWO LAYOUTS, CHOSEN BY THE ADAPTER FROM THE ITEM SCHEMA (`../adapt/layout.js`).
// A big item — one holding a multi-line field, or more than three fields — gets the
// LIST layout: a numbered list of the items, titled from one of their fields, and the
// selected item's form. Every other repeat is COMPACT: one row per item. Eight
// flashcards stacked as eight open forms is a long page in which an author loses count
// of which card they are on, and the list is what fixes that.
//
// IN THE LIST LAYOUT EVERY ITEM STAYS MOUNTED AND THE UNSELECTED ONES ARE `hidden`.
// Unmounting them looks tidier and is wrong: `editor.submit()` validates the fields that
// are MOUNTED, and the publish gate refuses on the errors that produces, so an unmounted
// card's invalid value would publish. Hidden-but-mounted keeps that gate exactly as it
// was, and the errors it records are what marks a row "Needs attention". A refusal entry
// naming a field in a hidden item reaches it through `editor.reveal`, which selects the
// item before focus moves.
//
// THE ITEMS ARE KEYED BY INDEX, DELIBERATELY, AND THAT IS WHAT MAKES THE POINTERS
// STABLE. A field inside item 2 addresses `/cards/2/term`; keying by a value identity
// would move a component instance to a new index while the pointer it captured at
// setup still named the old one. Keying by index means the instance at position 2 is
// always the field at position 2, a reorder changes the VALUES it reads rather than
// the address it reads them from, and there is no moment where the two disagree.

import { computed, defineComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { parseInline } from '@webnubs/markdown';
import { useEditor } from '../editor-context.js';
import { absolutePointer, itemPointer, provideItemScope, useItemScope } from '../item-scope.js';
import { fill } from '../i18n/fill.js';
import { IconAdd, IconMoveDown, IconMoveUp, IconRemove } from '../icons.js';
import { FIELD_PROPS } from './use-field.js';

/**
 * The per-item scope provider.
 *
 * A component rather than a call in the parent, because `provide` is per component
 * INSTANCE and each item needs its own base pointer. It is defined here rather than
 * exported because it has no use outside this file and a second caller would be a
 * second thing deciding what an item's pointer looks like.
 *
 * The scope is provided ONCE, from the props as they stand at setup. That is correct
 * only because the items are keyed by index, so an instance's base never changes —
 * see this file's header. It is stated here as well because "provide is not
 * reactive" is the kind of thing a reader assumes is a bug.
 */
const ItemScope = defineComponent({
  name: 'WnRepeatItemScope',
  props: {
    base: { type: String, required: true },
    depth: { type: Number, required: true },
  },
  setup(props, { slots }) {
    provideItemScope(props.base, props.depth);
    return () => slots.default?.();
  },
});

/**
 * Whether a value holds anything an author would be sorry to lose.
 *
 * `false` and `0` ARE values. An empty string, `null` and `undefined` are not. This
 * is `needs-attention.js`'s distinction, made for its reason: a falsy test agrees
 * with this one on almost every fixture anybody writes and disagrees on exactly the
 * values an author is least likely to report as a bug.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
function holdsValue(value) {
  if (value === undefined || value === null || value === '') return false;
  if (Array.isArray(value)) return value.some((entry) => holdsValue(entry));
  if (typeof value === 'object') return Object.values(value).some((entry) => holdsValue(entry));
  return true;
}

/** The sentinel for "no item is awaiting confirmation". */
const NONE = -1;

/**
 * The text of a markdown-inline source, without its markup: `**light**` titles a row as
 * "light". Parsed rather than stripped with a pattern, so the row says what the learner
 * will read.
 *
 * @param {string} source
 * @returns {string}
 */
function plainText(source) {
  const parts = [];
  const walk = (node) => {
    if (typeof node.value === 'string') parts.push(node.value);
    if (Array.isArray(node.children)) node.children.forEach(walk);
  };
  walk(parseInline(source));
  return parts.join('');
}

export default defineComponent({
  name: 'WnRepeatGroup',
  components: { IconAdd, IconMoveDown, IconMoveUp, IconRemove, ItemScope },
  props: { ...FIELD_PROPS },
  setup(props) {
    const editor = useEditor();
    const scope = useItemScope();
    const chrome = editor.chrome;

    /** This group's own absolute pointer — the item template's is relative to it. */
    const pointer = computed(() => absolutePointer(scope.base, props.pointer));

    /**
     * What the form draws. Read rather than materialised: the count and the item
     * positions are all this needs, and `read` is the cheap reactive path every
     * field already uses.
     */
    const items = computed(() => {
      const value = editor.read(pointer.value);
      return Array.isArray(value) ? value : [];
    });

    /**
     * The array a structural change is applied to — MATERIALISED rather than read.
     *
     * The difference is every edit an author has made to a field inside an item since
     * the last structural change. `read` returns the array as last written; folding
     * those edits in is what stops a reorder from discarding them. See
     * `editor-context.js`.
     *
     * @returns {unknown[]}
     */
    function current() {
      const value = editor.materialise(pointer.value);
      return Array.isArray(value) ? [...value] : [];
    }

    const confirming = ref(NONE);

    const listed = computed(() => props.itemLayout === 'list');
    /** The item the list layout shows. UI state, never content. */
    const selected = ref(0);
    watch(
      () => items.value.length,
      (length) => {
        if (selected.value > length - 1) selected.value = Math.max(0, length - 1);
      },
    );

    const idBase = editor.nextId(props.pointer);
    const numbers = new Intl.NumberFormat(editor.locale);

    /** @type {Map<number, HTMLElement>} */
    const pickControls = new Map();
    /** @type {Map<number, HTMLElement>} */
    const itemElements = new Map();
    const addControl = ref(null);

    /** @param {number} index @returns {string} */
    function rowTitle(index) {
      const fallback = chrome('studio.repeat.untitled');
      if (props.titlePointer === '') return fallback;
      const value = editor.read(itemPointer(pointer.value, index) + props.titlePointer);
      if (typeof value !== 'string') return fallback;
      const text = (props.titleMarkdown ? plainText(value) : value).trim();
      return text === '' ? fallback : text;
    }

    /** @param {number} index @returns {boolean} */
    function needsAttention(index) {
      const base = itemPointer(pointer.value, index);
      return Object.keys(editor.state.errors).some(
        (key) => key === base || key.startsWith(`${base}/`),
      );
    }

    /*
     * A half-asked removal belongs to the item it was asked about. Leaving it open while
     * another item is shown would bring the author back to a "Remove this item?" they no
     * longer remember asking.
     */
    watch(selected, () => {
      confirming.value = NONE;
    });

    /** @param {number} index */
    function select(index) {
      selected.value = index;
    }

    /*
     * A refusal entry naming a field inside one of this group's items selects that item.
     * The pointer is absolute; the segment after this group's own is the index.
     */
    let stopRevealing = () => {};
    onMounted(() => {
      stopRevealing = editor.onReveal((target) => {
        if (!listed.value) return;
        const prefix = `${pointer.value}/`;
        if (!target.startsWith(prefix)) return;
        const index = Number(target.slice(prefix.length).split('/')[0]);
        if (Number.isInteger(index) && index >= 0 && index < items.value.length) {
          selected.value = index;
        }
      });
    });
    onBeforeUnmount(() => stopRevealing());
    /** @type {Map<number, HTMLElement>} */
    const removeControls = new Map();
    /** @type {Map<number, HTMLElement>} */
    const confirmControls = new Map();

    const bind = (registry) => (index) => (el) => {
      if (el === null) registry.delete(index);
      else registry.set(index, el);
    };

    /** @param {unknown[]} next */
    function commit(next) {
      confirming.value = NONE;
      editor.write(pointer.value, next);
    }

    /** @param {number} index @param {number} delta */
    async function move(index, delta) {
      const next = current();
      const target = index + delta;
      if (target < 0 || target >= next.length) return;
      [next[index], next[target]] = [next[target], next[index]];
      commit(next);
      editor.reindexErrors(pointer.value, (at) => (at === index ? target : at === target ? index : at));
      if (!listed.value) return;

      // The item moves and stays selected, so its form is now a different element:
      // focus follows it to the same move control, or the other one when the item has
      // reached the end and that control is disabled.
      selected.value = target;
      await nextTick();
      const moves = [...(itemElements.get(target)?.querySelectorAll('.wn-repeat__move') ?? [])];
      const same = moves[delta < 0 ? 0 : 1];
      (same && !same.disabled ? same : moves.find((control) => !control.disabled))?.focus();
    }

    /** @param {number} index */
    async function removeAt(index) {
      const next = current();
      next.splice(index, 1);
      commit(next);
      editor.reindexErrors(pointer.value, (at) => (at === index ? null : at > index ? at - 1 : at));
      if (!listed.value) return;

      // The neighbour that took its place, or the new last one; Add when none remain.
      selected.value = Math.max(0, Math.min(index, next.length - 1));
      await nextTick();
      (next.length === 0 ? addControl.value : pickControls.get(selected.value))?.focus();
    }

    async function add() {
      commit([...current(), {}]);
      if (!listed.value) return;
      selected.value = items.value.length - 1;
      await nextTick();
      itemElements.get(selected.value)?.querySelector('.wn-control')?.focus();
    }

    /**
     * The first activation of Remove. Either the removal itself, or the question.
     *
     * @param {number} index
     */
    async function askRemove(index) {
      if (!holdsValue(editor.materialise(itemPointer(pointer.value, index)))) {
        removeAt(index);
        return;
      }
      confirming.value = index;
      // Focus moves to the confirm, which is what makes the question reachable
      // without hunting for it and what makes the escape key below meaningful.
      await nextTick();
      confirmControls.get(index)?.focus();
    }

    /** @param {number} index */
    async function cancelRemove(index) {
      confirming.value = NONE;
      // Back where it came from. Focus left somewhere arbitrary after a cancel is
      // how a keyboard user loses their place in a long form.
      await nextTick();
      removeControls.get(index)?.focus();
    }

    return {
      chrome,
      items,
      confirming,
      /*
       * The group's own absolute pointer, emitted on the fieldset so the publish
       * refusal can reach it (`../focus-field.js`). The array itself can be the thing
       * needing attention — a record that added a required defaultless repeatable
       * group leaves exactly that — and the entries for fields INSIDE an item carry
       * their own item-scoped pointers, which the fields themselves emit.
       */
      pointer,
      nested: computed(() => scope.depth > 0),
      depth: computed(() => scope.depth),
      countLine: computed(() => chrome('studio.repeat.count', items.value.length)),
      emptyLine: computed(() => fill(chrome('studio.repeat.empty'), { itemLabel: props.label })),
      addLabel: computed(() => fill(chrome('studio.repeat.add'), { itemLabel: props.label })),
      baseFor: (index) => itemPointer(pointer.value, index),
      setRemoveControl: bind(removeControls),
      setConfirmControl: bind(confirmControls),
      move,
      askRemove,
      cancelRemove,
      removeAt,
      add,
      listed,
      selected,
      select,
      rowTitle,
      needsAttention,
      addControl,
      setPickControl: bind(pickControls),
      setItemElement: bind(itemElements),
      itemId: (index) => `${idBase}-item-${index}`,
      headingId: (index) => `${idBase}-heading-${index}`,
      rowNumber: (index) => numbers.format(index + 1),
      itemHeading: (index) =>
        fill(chrome('studio.repeat.itemHeading'), {
          itemLabel: props.label,
          n: numbers.format(index + 1),
          total: numbers.format(items.value.length),
        }),
    };
  },
});
</script>

<template>
  <fieldset
    class="wn-repeat"
    :class="{ 'wn-repeat--nested': nested, 'wn-repeat--list': listed }"
    :data-wn-field="field"
    :data-wn-pointer="pointer"
  >
    <legend class="wn-repeat__legend">
      <span class="wn-repeat__legend-label">{{ label }}</span>
      <span class="wn-repeat__count">{{ countLine }}</span>
    </legend>

    <p v-if="description !== ''" class="wn-repeat__description">{{ description }}</p>

    <p v-if="items.length === 0" class="wn-repeat__empty">{{ emptyLine }}</p>

    <ol v-else-if="!listed" class="wn-repeat__items">
      <li
        v-for="(item, index) in items"
        :key="index"
        class="wn-repeat__item wn-repeat__item--row"
        :class="{ 'wn-repeat__item--nested': nested }"
        :data-wn-item="index"
      >
        <span class="wn-repeat__row-pos">{{ rowNumber(index) }}</span>

        <div class="wn-repeat__row-fields">
          <ItemScope :base="baseFor(index)" :depth="depth + 1">
            <slot />
          </ItemScope>
        </div>

        <div class="wn-repeat__item-controls">
          <button
            type="button"
            class="wn-button wn-repeat__control wn-repeat__move"
            :disabled="index === 0"
            @click="move(index, -1)"
          >
            <IconMoveUp />
            <span>{{ chrome('studio.repeat.moveUp') }}</span>
          </button>

          <button
            type="button"
            class="wn-button wn-repeat__control wn-repeat__move"
            :disabled="index === items.length - 1"
            @click="move(index, 1)"
          >
            <IconMoveDown />
            <span>{{ chrome('studio.repeat.moveDown') }}</span>
          </button>

          <button
            v-if="confirming !== index"
            :ref="setRemoveControl(index)"
            type="button"
            class="wn-button wn-repeat__control wn-repeat__remove"
            @click="askRemove(index)"
          >
            <IconRemove />
            <span>{{ chrome('studio.repeat.remove') }}</span>
          </button>

          <span v-else class="wn-repeat__confirm" @keydown.esc.stop="cancelRemove(index)">
            <span class="wn-repeat__confirm-question">{{
              chrome('studio.repeat.confirm.question')
            }}</span>
            <button
              :ref="setConfirmControl(index)"
              type="button"
              class="wn-button wn-button--danger"
              @click="removeAt(index)"
            >
              <IconRemove />
              <span>{{ chrome('studio.repeat.confirm.confirm') }}</span>
            </button>
            <button type="button" class="wn-button" @click="cancelRemove(index)">
              <span>{{ chrome('studio.repeat.confirm.cancel') }}</span>
            </button>
          </span>
        </div>
      </li>
    </ol>

    <div v-else class="wn-repeat__body">
      <div class="wn-repeat__split">
        <ol class="wn-repeat__index">
          <li v-for="(item, index) in items" :key="index">
            <button
              :ref="setPickControl(index)"
              type="button"
              class="wn-repeat__pick"
              :aria-current="index === selected ? 'true' : null"
              :aria-controls="itemId(index)"
              @click="select(index)"
            >
              <span class="wn-repeat__pick-pos">{{ rowNumber(index) }}</span>
              <span class="wn-repeat__pick-title">{{ rowTitle(index) }}</span>
              <span v-if="needsAttention(index)" class="wn-repeat__pick-attention">{{
                chrome('studio.repeat.attention')
              }}</span>
            </button>
          </li>
        </ol>

        <div class="wn-repeat__items">
          <div
            v-for="(item, index) in items"
            :id="itemId(index)"
            :key="index"
            :ref="setItemElement(index)"
            class="wn-repeat__item"
            :class="{ 'wn-repeat__item--nested': nested }"
            role="group"
            :aria-labelledby="headingId(index)"
            :hidden="index !== selected"
            :data-wn-item="index"
          >
            <div class="wn-repeat__item-header">
              <p :id="headingId(index)" class="wn-repeat__item-title">{{ itemHeading(index) }}</p>

              <div class="wn-repeat__item-controls">
                <button
                  type="button"
                  class="wn-button wn-repeat__control wn-repeat__move"
                  :disabled="index === 0"
                  @click="move(index, -1)"
                >
                  <IconMoveUp />
                  <span>{{ chrome('studio.repeat.moveUp') }}</span>
                </button>

                <button
                  type="button"
                  class="wn-button wn-repeat__control wn-repeat__move"
                  :disabled="index === items.length - 1"
                  @click="move(index, 1)"
                >
                  <IconMoveDown />
                  <span>{{ chrome('studio.repeat.moveDown') }}</span>
                </button>

                <button
                  v-if="confirming !== index"
                  :ref="setRemoveControl(index)"
                  type="button"
                  class="wn-button wn-repeat__control wn-repeat__remove"
                  @click="askRemove(index)"
                >
                  <IconRemove />
                  <span>{{ chrome('studio.repeat.remove') }}</span>
                </button>

                <span v-else class="wn-repeat__confirm" @keydown.esc.stop="cancelRemove(index)">
                  <span class="wn-repeat__confirm-question">{{
                    chrome('studio.repeat.confirm.question')
                  }}</span>
                  <button
                    :ref="setConfirmControl(index)"
                    type="button"
                    class="wn-button wn-button--danger"
                    @click="removeAt(index)"
                  >
                    <IconRemove />
                    <span>{{ chrome('studio.repeat.confirm.confirm') }}</span>
                  </button>
                  <button type="button" class="wn-button" @click="cancelRemove(index)">
                    <span>{{ chrome('studio.repeat.confirm.cancel') }}</span>
                  </button>
                </span>
              </div>
            </div>

            <ItemScope :base="baseFor(index)" :depth="depth + 1">
              <slot />
            </ItemScope>
          </div>
        </div>
      </div>
    </div>

    <button ref="addControl" type="button" class="wn-button wn-repeat__add" @click="add()">
      <IconAdd />
      <span>{{ addLabel }}</span>
    </button>
  </fieldset>
</template>

<style>
/*
 * NOT ONE `overflow` DECLARATION IN THIS FILE, AND THAT IS THE POINT (UI-SPEC A-8).
 * A group never introduces an inner scroll container: twenty items make the page
 * longer. `test/repeat-group.test.js` measures every element between the group root
 * and the item cards for a scrolling height that exceeds its client height, so a
 * later `overflow: auto` added to "tidy up a long group" is a failing test rather
 * than a screen-reader defect nobody can see.
 *
 * NO FIXED HEIGHT EITHER, for 1.4.12's text-spacing requirement.
 */

.wn-repeat {
  /* A fieldset's initial `min-inline-size` is `min-content`; see `GroupField.vue`. */
  min-inline-size: 0;
  margin: 0 0 var(--wn-space-xl) 0;
  padding: var(--wn-space-md);
  background-color: var(--wn-surface-panel);
  border: var(--wn-border-width) solid var(--wn-border-subtle);
  border-radius: var(--wn-space-xs);
}

.wn-repeat--nested {
  background-color: var(--wn-surface-sunken);
}

.wn-repeat__legend {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--wn-space-sm);
  padding-inline: var(--wn-space-xs);
}

.wn-repeat__legend-label {
  font-size: var(--wn-font-size-heading);
  font-weight: var(--wn-font-weight-heading);
  line-height: var(--wn-line-height-heading);
  color: var(--wn-fg);
  overflow-wrap: anywhere;
}

.wn-repeat__count,
.wn-repeat__description,
.wn-repeat__empty {
  font-size: var(--wn-font-size-label);
  font-weight: var(--wn-font-weight-regular);
  line-height: var(--wn-line-height-label);
  color: var(--wn-fg-muted);
  overflow-wrap: anywhere;
}

.wn-repeat__description,
.wn-repeat__empty {
  margin-block: 0 var(--wn-space-md);
}

.wn-repeat__items {
  margin: 0 0 var(--wn-space-md) 0;
  padding: 0;
  /* The list is a list to assistive technology and unadorned to the eye. The marker
   * is removed rather than the semantics: the count in the header is the visible
   * enumeration, and a decimal marker beside a card titled "Item 3" says it twice. */
  list-style: none;
}

.wn-repeat__item {
  padding: var(--wn-space-md);
  margin-block-end: var(--wn-space-md);
  background-color: var(--wn-surface);
  border: var(--wn-border-width) solid var(--wn-border-subtle);
  border-radius: var(--wn-space-xs);
}

.wn-repeat__item[hidden] {
  display: none;
}

.wn-repeat__item--nested {
  background-color: var(--wn-surface-sunken);
}

/*
 * A COMPACT ROW: the number, the item's fields, its controls, on one line when there is
 * room and wrapping when there is not. Aligned to the end, so the controls sit level with
 * the inputs rather than with the labels above them.
 */
.wn-repeat__item--row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--wn-space-sm) var(--wn-space-md);
  padding-block: var(--wn-space-sm);
}

.wn-repeat__row-pos {
  align-self: center;
  min-inline-size: 1.5em;
  font-size: var(--wn-font-size-label);
  color: var(--wn-fg-muted);
  font-variant-numeric: tabular-nums;
}

.wn-repeat__row-fields {
  flex: 1 1 10rem;
  min-inline-size: 0;
}

/* More than one field: the fields take the whole line and the controls go under them. */
.wn-repeat__row-fields:has(> :nth-child(2)) {
  flex-basis: 100%;
}

.wn-repeat__row-fields > * > :last-child,
.wn-repeat__row-fields > :last-child {
  margin-block-end: 0;
}

.wn-repeat__item-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--wn-space-sm);
  margin-block-end: var(--wn-space-lg);
}

.wn-repeat__item-title {
  margin: 0;
  font-size: var(--wn-font-size-label);
  font-weight: var(--wn-font-weight-label);
  line-height: var(--wn-line-height-label);
  overflow-wrap: anywhere;
}

.wn-repeat__item-controls,
.wn-repeat__confirm {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--wn-space-sm);
}

.wn-repeat__confirm-question {
  font-size: var(--wn-font-size-label);
  line-height: var(--wn-line-height-label);
  overflow-wrap: anywhere;
}

/*
 * THE LIST LAYOUT. The list and the form stack in a narrow column and sit side by side
 * when the GROUP is wide enough — a container query rather than a viewport one, because
 * the studio is embedded and its width is the embedder's, not the window's.
 */
.wn-repeat__body {
  container-type: inline-size;
  margin-block-end: var(--wn-space-md);
}

.wn-repeat__split {
  display: grid;
  gap: var(--wn-space-md);
  align-items: start;
}

@container (min-width: 40rem) {
  .wn-repeat__split {
    grid-template-columns: minmax(12rem, 1fr) 2fr;
  }
}

.wn-repeat__index {
  margin: 0;
  padding: 0;
  list-style: none;
  background-color: var(--wn-surface);
  border: var(--wn-border-width) solid var(--wn-border-subtle);
  border-radius: var(--wn-space-xs);
}

.wn-repeat__index > li + li {
  border-block-start: var(--wn-border-width) solid var(--wn-border-subtle);
}

.wn-repeat__pick {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--wn-space-sm);
  inline-size: 100%;
  padding: var(--wn-space-sm) var(--wn-space-md);
  font: inherit;
  font-size: var(--wn-font-size-label);
  line-height: var(--wn-line-height-label);
  color: var(--wn-fg);
  text-align: start;
  background: none;
  border: 0;
  cursor: pointer;
}

.wn-repeat__pick:focus-visible {
  outline: var(--wn-focus-ring-width) solid var(--wn-accent);
  outline-offset: calc(-1 * var(--wn-focus-ring-width));
}

.wn-repeat__pick[aria-current='true'] {
  font-weight: var(--wn-font-weight-label);
  background-color: var(--wn-surface-panel);
  box-shadow: inset var(--wn-space-xs) 0 0 var(--wn-accent);
}

.wn-repeat__pick-pos {
  color: var(--wn-fg-muted);
  font-variant-numeric: tabular-nums;
}

.wn-repeat__pick-title {
  flex: 1 1 8rem;
  min-inline-size: 0;
  overflow-wrap: anywhere;
}

.wn-repeat__pick-attention {
  color: var(--wn-danger);
  font-weight: var(--wn-font-weight-label);
}

.wn-repeat__split > .wn-repeat__items > .wn-repeat__item {
  margin-block-end: 0;
}

/*
 * The one destructive fill in the package. It is not the accent: the accent is
 * reserved for four things and "the thing to press" is one of them, which a
 * confirmation to delete something is not.
 */
.wn-button--danger {
  color: var(--wn-on-danger);
  background-color: var(--wn-danger);
  border-color: var(--wn-danger);
}

/*
 * Controls wrap rather than truncate, which is UI-SPEC L-3 applied to a control's
 * own text. `white-space: nowrap` here would look tidier at every viewport except
 * the one a translated `Move down` overflows.
 */
.wn-repeat__control span,
.wn-repeat__add span {
  overflow-wrap: anywhere;
}
</style>
