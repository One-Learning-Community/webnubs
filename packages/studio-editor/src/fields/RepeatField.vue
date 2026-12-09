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
// THE ITEMS ARE KEYED BY INDEX, DELIBERATELY, AND THAT IS WHAT MAKES THE POINTERS
// STABLE. A field inside item 2 addresses `/cards/2/term`; keying by a value identity
// would move a component instance to a new index while the pointer it captured at
// setup still named the old one. Keying by index means the instance at position 2 is
// always the field at position 2, a reorder changes the VALUES it reads rather than
// the address it reads them from, and there is no moment where the two disagree.

import { computed, defineComponent, nextTick, ref } from 'vue';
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
    function move(index, delta) {
      const next = current();
      const target = index + delta;
      if (target < 0 || target >= next.length) return;
      [next[index], next[target]] = [next[target], next[index]];
      commit(next);
    }

    /** @param {number} index */
    function removeAt(index) {
      const next = current();
      next.splice(index, 1);
      commit(next);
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
      itemTitle: (index) => chrome('studio.repeat.item', index + 1),
      baseFor: (index) => itemPointer(pointer.value, index),
      setRemoveControl: bind(removeControls),
      setConfirmControl: bind(confirmControls),
      move,
      askRemove,
      cancelRemove,
      removeAt,
      add: () => commit([...current(), {}]),
    };
  },
});
</script>

<template>
  <fieldset
    class="wn-repeat"
    :class="{ 'wn-repeat--nested': nested }"
    :data-wn-field="field"
    :data-wn-pointer="pointer"
  >
    <legend class="wn-repeat__legend">
      <span class="wn-repeat__legend-label">{{ label }}</span>
      <span class="wn-repeat__count">{{ countLine }}</span>
    </legend>

    <p v-if="description !== ''" class="wn-repeat__description">{{ description }}</p>

    <p v-if="items.length === 0" class="wn-repeat__empty">{{ emptyLine }}</p>

    <ol v-else class="wn-repeat__items">
      <li
        v-for="(item, index) in items"
        :key="index"
        class="wn-repeat__item"
        :class="{ 'wn-repeat__item--nested': nested }"
        :data-wn-item="index"
      >
        <div class="wn-repeat__item-header">
          <p class="wn-repeat__item-title">{{ itemTitle(index) }}</p>

          <div class="wn-repeat__item-controls">
            <button
              type="button"
              class="wn-button wn-repeat__control"
              :disabled="index === 0"
              @click="move(index, -1)"
            >
              <IconMoveUp />
              <span>{{ chrome('studio.repeat.moveUp') }}</span>
            </button>

            <button
              type="button"
              class="wn-button wn-repeat__control"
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
      </li>
    </ol>

    <button type="button" class="wn-button wn-repeat__add" @click="add()">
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

.wn-repeat__item--nested {
  background-color: var(--wn-surface-sunken);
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
