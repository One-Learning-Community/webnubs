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
// REORDER IS BY A GRIP, AND THE GRIP WORKS FROM THE KEYBOARD (A-7). Every row has a
// grip button, through `@rozie-ui/sortable-list-vue` in handle mode: drag it, or focus
// it and press Space to lift, the arrow keys (and Home, End, Page Up, Page Down) to
// move, Space to drop and Escape to cancel, with each step spoken from the catalog.
// Move up and Move down were removed for it (Dan, 2026-12-17). A drag-only affordance
// would fail 2.1.1 Keyboard outright, at Level A, for everybody using a keyboard, so
// the keyboard path is what keeps this the accessible design rather than a regression.
// Only the grip starts a drag or a lift: a row's fields keep their own clicks, text
// selection and Space key. Each move is applied by `reorderTo` to the MATERIALISED
// array, never to the copy the sortable list hands back, which is the value as last
// written and would drop every edit made inside an item since.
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
// TWO CONTROLS ARE ICON-ONLY, AND ONLY TWO: THE GRIP AND A COMPACT ROW'S REMOVE CROSS.
// They are what lets a simple row sit on one line (Dan, 2026-12-17). Each is named
// from the catalog after the row it acts on ("Reorder light", "Remove light", or the
// item's number when it has no title), so a screen reader can tell twenty of them
// apart, and the cross shows its name as a tooltip. Every other control renders its
// 16 pixel glyph beside its visible, localised text, so the accessible name IS the
// visible name (2.5.3 Label in Name), and no `aria-label` stands in for absent text.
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
// The package's source component, not its built entry. The built entry injects the list's CSS
// as a style element from JavaScript, which a content security policy without
// `unsafe-inline` refuses; compiled from source, the CSS goes into the studio's stylesheet
// with everything else (`@webnubs/editor`'s editor.css).
import SortableList from '@rozie-ui/sortable-list-vue/source';
import { parseInline } from '@webnubs/markdown';
import { useEditor } from '../editor-context.js';
import { errorIdFor } from '../field-id.js';
import { absolutePointer, itemPointer, provideItemScope, useItemScope } from '../item-scope.js';
import { fill } from '../i18n/fill.js';
import { numberFormatter } from '../i18n/resolve.js';
import { IconAdd, IconError, IconGrip, IconRemove } from '../icons.js';
import { provideSortHold, useSlotHost } from '../slot-host.js';
import { sameValue } from './same-value.js';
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
  components: { IconAdd, IconError, IconGrip, IconRemove, ItemScope, SortableList },
  props: { ...FIELD_PROPS },
  setup(props) {
    const editor = useEditor();
    const scope = useItemScope();
    const chrome = editor.chrome;
    const slotHost = useSlotHost();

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
    const formatNumber = numberFormatter(editor.locale);

    /** @type {Map<number, HTMLElement>} */
    const pickControls = new Map();
    /** @type {Map<number, HTMLElement>} */
    const itemElements = new Map();
    const addControl = ref(null);

    /**
     * The text of a title field's value, without markup; '' when there is none.
     *
     * @param {unknown} value @returns {string}
     */
    function titleText(value) {
      if (typeof value !== 'string') return '';
      return (props.titleMarkdown ? plainText(value) : value).trim();
    }

    /**
     * The value at the title pointer inside one item's own value.
     *
     * @param {unknown} item @returns {unknown}
     */
    function titleValueOf(item) {
      if (props.titlePointer === '') return undefined;
      return props.titlePointer
        .split('/')
        .slice(1)
        .map((segment) => segment.replaceAll('~1', '/').replaceAll('~0', '~'))
        .reduce((at, key) => (at !== null && typeof at === 'object' ? at[key] : undefined), item);
    }

    /**
     * The label of the child an item's slot field holds, from the slot host; '' when there is
     * no slot field, no host, or no child yet.
     *
     * @param {number} index @returns {string}
     */
    function slotTitle(index) {
      if (props.titleSlotPointer === '' || slotHost === null) return '';
      const id = editor.read(itemPointer(pointer.value, index) + props.titleSlotPointer);
      if (typeof id !== 'string' || id === '') return '';
      const child = slotHost.describe(id);
      return child === null ? '' : String(child.label || child.name || '').trim();
    }

    /** @param {number} index @returns {string} */
    function rowTitle(index) {
      const fromSlot = slotTitle(index);
      if (fromSlot !== '') return fromSlot;
      if (props.titlePointer === '') return chrome('studio.repeat.untitled');
      const text = titleText(editor.read(itemPointer(pointer.value, index) + props.titlePointer));
      return text === '' ? chrome('studio.repeat.untitled') : text;
    }

    /**
     * The words a control acting on one item names it by: its title, or its number when
     * it has none. "Remove Untitled" would not say which one.
     *
     * @param {number} index @returns {string}
     */
    function itemName(index) {
      const title = rowTitle(index);
      return title === chrome('studio.repeat.untitled')
        ? chrome('studio.repeat.item', index + 1)
        : title;
    }

    /**
     * What a screen reader hears while an item is moved by keyboard, from the catalog.
     * The component hands over 1-based positions; they are formatted here like every
     * other number this group shows.
     */
    const say = (key) => (context) =>
      fill(chrome(key), {
        label: context.label,
        position: formatNumber(context.position ?? 0),
        total: formatNumber(context.total ?? 0),
      });
    const announcements = {
      lifted: say('studio.repeat.announce.lifted'),
      moved: say('studio.repeat.announce.moved'),
      dropped: say('studio.repeat.announce.dropped'),
      atStart: say('studio.repeat.announce.atStart'),
      atEnd: say('studio.repeat.announce.atEnd'),
      cancelledReturned: say('studio.repeat.announce.cancelled'),
    };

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
    /**
     * Select the item a pointer falls in, if it is one of this group's own items. The
     * item's element is shown at once rather than at the next render, because
     * `focusField` moves focus in the same task and a hidden control cannot take it;
     * the render that follows agrees with what is set here.
     *
     * @param {string} target An absolute pointer.
     */
    function revealPointer(target) {
      if (!listed.value) return;
      const prefix = `${pointer.value}/`;
      if (!target.startsWith(prefix)) return;
      const index = Number(target.slice(prefix.length).split('/')[0]);
      if (!Number.isInteger(index) || index < 0 || index >= items.value.length) return;
      selected.value = index;
      const element = itemElements.get(index);
      if (element) element.hidden = false;
    }

    /** @param {CustomEvent<{pointer: string}>} event */
    function onRevealEvent(event) {
      revealPointer(event.detail.pointer);
    }

    let stopRevealing = () => {};
    onMounted(() => {
      stopRevealing = editor.onReveal(revealPointer);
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

    /**
     * Move one item to a new position: a drag, or one keystroke of a keyboard move.
     *
     * Applied to the MATERIALISED array, never to the array the sortable list hands
     * back: that one is `items`, which is the value as last written and would drop
     * every edit made inside an item since. Errors move with their item, and in the
     * list layout so does the selection.
     *
     * @param {number} from @param {number} to
     */
    function reorderTo(from, to) {
      const next = current();
      if (from === to || from < 0 || to < 0 || from >= next.length || to >= next.length) return;
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      commit(next);
      const map = (at) => {
        if (at === from) return to;
        if (from < to && at > from && at <= to) return at - 1;
        if (to < from && at >= to && at < from) return at + 1;
        return at;
      };
      editor.reindexErrors(pointer.value, map);
      selected.value = map(selected.value);
    }

    /**
     * Put a dragged row's element back where it was before the move is written.
     *
     * SortableJS moves the row's element itself during a drag. The sortable list is
     * meant to put it back so the framework can re-render from the data, but in
     * 0.3.3 an UPWARD drag puts it back in front of the wrong sibling, which leaves
     * it where it was dropped. With identity keys the framework would move the
     * elements anyway and hide that; these rows are keyed by index, so the framework
     * re-renders each element in place and the misplaced one would show the wrong row.
     * Ordering the rows by their key (their index before the move) is exactly the
     * order the framework expects to find.
     *
     * @param {HTMLElement | undefined} list
     */
    function restoreRowOrder(list) {
      if (!list) return;
      const rows = [...list.children].filter((row) => row.classList.contains('rozie-sortable-item'));
      const sorted = [...rows].sort((a, b) => Number(a.dataset.id) - Number(b.dataset.id));
      if (sorted.every((row, at) => row === rows[at])) return;
      const after = rows.at(-1)?.nextSibling ?? null;
      for (const row of sorted) list.insertBefore(row, after);
    }

    /**
     * End a keyboard lift where the item is when focus leaves this list's grips.
     *
     * The sortable list keeps a lift until Space, Enter or Escape, wherever focus has
     * gone; an author who lifted an item, clicked into a field and later pressed an
     * arrow key on another grip would move the first item. Moving between this list's
     * own grips is the list refocusing the moved item's grip, and keeps the lift.
     * Enter is what drops: sent to the lifted item's grip, it ends the lift through the
     * list's own path, which says "Dropped" and leaves focus where the author put it.
     *
     * @param {FocusEvent} event
     */
    function onGripFocusOut(event) {
      const root = /** @type {HTMLElement} */ (event.currentTarget);
      const next = /** @type {Element | null} */ (event.relatedTarget);
      const handle = `.wn-repeat__grip--d${scope.depth}`;
      if (next && root.contains(next) && next.matches(handle)) return;
      const lifted = root.querySelector(`.rozie-sortable-item-lifted ${handle}`);
      if (!lifted) return;
      lifted.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    }

    /** The grip a Space or Enter was last pressed on, until that key's click has passed. */
    let keyedGrip = null;

    /** @param {KeyboardEvent} event */
    function onGripKey(event) {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      if (event.type === 'keydown') {
        keyedGrip = event.currentTarget;
        return;
      }
      // keyup: any click that key makes is dispatched in this same task.
      const grip = event.currentTarget;
      setTimeout(() => {
        if (keyedGrip === grip) keyedGrip = null;
      });
    }

    /**
     * A click on a grip that no pointer made lifts the item, as Space would.
     *
     * The sortable list reads keys only. A screen reader in browse mode turns Space or
     * Enter on a button into a click and keeps the arrow keys for itself, so without
     * this the grip did nothing at all there (Dan, 2026-12-17). A real Space or Enter
     * never reaches here: the list cancels the key, so the button's click does not
     * fire. A mouse click has a `detail` of 1 or more and is the start of a drag.
     *
     * @param {MouseEvent} event
     */
    function onGripClick(event) {
      if (event.detail !== 0) return;
      // The click a browser makes from the Space or Enter the list has already acted
      // on (Firefox fires it from Space's keyup even when the keydown was cancelled).
      if (keyedGrip === event.currentTarget) {
        keyedGrip = null;
        return;
      }
      event.currentTarget.dispatchEvent(
        new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }),
      );
    }

    /** @param {{oldIndex: number, newIndex: number, interaction: string, from?: HTMLElement}} event */
    function onReorder(event) {
      if (event.interaction === 'pointer') restoreRowOrder(event.from);
      reorderTo(event.oldIndex, event.newIndex);
    }

    /**
     * Keep a sorted repeat in order (FORM-059): ascending by the `sortBy` property, items
     * without a number or string there last, ties in their existing order. Run when the
     * list opens and when focus leaves it, so an item never moves under the author's cursor.
     * Errors and the selection move with their items, and the moved item's new position is
     * announced.
     */
    function sortIfNeeded() {
      if (props.sortBy === '') return;
      const list = current();
      const keyOf = (item) => {
        const value = item !== null && typeof item === 'object' ? item[props.sortBy] : undefined;
        return typeof value === 'number' || typeof value === 'string' ? value : undefined;
      };
      const order = list
        .map((item, at) => ({ at, key: keyOf(item) }))
        .sort((a, b) => {
          if (a.key === undefined || b.key === undefined) {
            return a.key === undefined ? (b.key === undefined ? a.at - b.at : 1) : -1;
          }
          if (a.key < b.key) return -1;
          if (a.key > b.key) return 1;
          return a.at - b.at;
        })
        .map((entry) => entry.at);
      if (order.every((from, to) => from === to)) return;
      commit(order.map((from) => list[from]));
      const map = (at) => order.indexOf(at);
      editor.reindexErrors(pointer.value, map);
      const before = selected.value;
      selected.value = map(before);
      if (listed.value && selected.value !== before) {
        editor.announce(
          fill(chrome('studio.repeat.sorted'), {
            label: props.label,
            position: formatNumber(selected.value + 1),
          }),
        );
      }
    }

    // While a field inside is finishing a change (a slot field making its child), a re-sort
    // waits: the change is written at the item's current position. Once every hold is released
    // the list sorts, unless focus is back inside it.
    let holds = 0;
    let sortWanted = false;
    let group = /** @type {HTMLElement | null} */ (null);
    provideSortHold(() => {
      holds += 1;
      let released = false;
      return () => {
        if (released) return;
        released = true;
        holds -= 1;
        if (holds > 0 || !sortWanted) return;
        sortWanted = false;
        nextTick(() => {
          if (group !== null && group.contains(document.activeElement)) return;
          sortIfNeeded();
        });
      };
    });

    /** @param {FocusEvent} event */
    function onGroupFocusOut(event) {
      const fieldset = /** @type {HTMLElement} */ (event.currentTarget);
      group = fieldset;
      const next = /** @type {Node | null} */ (event.relatedTarget);
      if (next !== null && fieldset.contains(next)) return;
      if (holds > 0) {
        sortWanted = true;
        return;
      }
      sortIfNeeded();
    }

    onMounted(sortIfNeeded);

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

    /** What an item at `index` holds before an author touches it: its required defaults. */
    const startingItem = (index) => editor.withDefaults(itemPointer(pointer.value, index), {});

    async function add() {
      const next = current();
      commit([...next, startingItem(next.length)]);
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
      const item = editor.materialise(itemPointer(pointer.value, index));
      // Nothing is lost with an item that is empty, or still as Add made it.
      if (!holdsValue(item) || sameValue(item, startingItem(index))) {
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
      /* What is wrong with the list as a whole. Never an item's: no row is marked for it. */
      error: computed(() => editor.listErrorFor(pointer.value)),
      errorId: errorIdFor(idBase),
      nested: computed(() => scope.depth > 0),
      depth: computed(() => scope.depth),
      countLine: computed(() => chrome('studio.repeat.count', items.value.length)),
      emptyLine: computed(() => fill(chrome('studio.repeat.empty'), { itemLabel: props.label })),
      addLabel: computed(() => fill(chrome('studio.repeat.add'), { itemLabel: props.label })),
      baseFor: (index) => itemPointer(pointer.value, index),
      setRemoveControl: bind(removeControls),
      setConfirmControl: bind(confirmControls),
      onReorder,
      onGripFocusOut,
      onGripClick,
      onGripKey,
      onRevealEvent,
      onGroupFocusOut,
      announcements,
      instructions: computed(() => chrome('studio.repeat.instructions')),
      /*
       * Keyed by index, like everything else here (see this file's header). The grip
       * class carries the depth so a repeat's handle selector never matches the grips
       * of a repeat nested inside one of its items.
       */
      indexKey: (item, index) => index,
      gripClass: computed(() => `wn-repeat__grip--d${scope.depth}`),
      gripHandle: computed(() => `.wn-repeat__grip--d${scope.depth}`),
      /*
       * The name a keyboard move speaks. The sortable list names the item that moved
       * before the move is written, when `index` is where it is GOING and still holds
       * another item; so the item is found by identity among the items as they stand
       * and its title read at that position, which includes a title typed since the
       * last write. The number, when it has no title, is the one it is going to.
       */
      labelFor: (item, index) => {
        // Escape's message comes after the original order has been written back, when
        // the item handed over is no longer among the items: its own value then.
        const at = items.value.indexOf(item);
        const title = at >= 0 ? rowTitle(at) : titleText(titleValueOf(item)) || chrome('studio.repeat.untitled');
        return title === chrome('studio.repeat.untitled') ? chrome('studio.repeat.item', index + 1) : title;
      },
      /** A catalog template naming one item: `Reorder {title}`, `Remove {title}`. */
      nameFor: (template, index) => fill(template, { title: itemName(index) }),
      /*
       * The sortable list's own write of the reordered array, which is the value as
       * last written. Ignored: `onReorder` applies the same move to the materialised
       * array. Bound at all because an unbound list keeps a private copy of its items.
       */
      ignoreWrite: () => {},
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
      rowNumber: (index) => formatNumber(index + 1),
      itemHeading: (index) =>
        fill(chrome('studio.repeat.itemHeading'), {
          itemLabel: props.label,
          n: formatNumber(index + 1),
          total: formatNumber(items.value.length),
        }),
    };
  },
});
</script>

<template>
  <fieldset
    class="wn-repeat"
    :class="{ 'wn-repeat--nested': nested, 'wn-repeat--list': listed, 'wn-repeat--invalid': error !== '' }"
    :aria-describedby="error === '' ? undefined : errorId"
    :data-wn-field="field"
    :data-wn-pointer="pointer"
    @wn-reveal="onRevealEvent"
    @focusout="onGroupFocusOut"
  >
    <legend class="wn-repeat__legend">
      <span class="wn-repeat__legend-label">{{ label }}</span>
      <span class="wn-repeat__count">{{ countLine }}</span>
    </legend>

    <p v-if="description !== ''" class="wn-repeat__description">{{ description }}</p>

    <p v-if="error !== ''" :id="errorId" class="wn-field__error wn-repeat__error">
      <IconError class="wn-field__error-glyph" />
      <span class="wn-field__error-text">{{ error }}</span>
    </p>

    <p v-if="items.length === 0" class="wn-repeat__empty">{{ emptyLine }}</p>

    <SortableList
      v-else-if="!listed"
      class="wn-repeat__sortable"
      list-class="wn-repeat__items"
      :items="items"
      :item-key="indexKey"
      :handle="gripHandle"
      keyboard-trigger="handle"
      :label-for="labelFor"
      :list-label="label"
      :keyboard-instructions="instructions"
      :announcements="announcements"
      @update:items="ignoreWrite"
      @reorder="onReorder"
      @focusout="onGripFocusOut"
    >
      <template #default="{ index, instructionsId }">
        <div
          class="wn-repeat__item wn-repeat__item--row"
          :class="{ 'wn-repeat__item--nested': nested }"
          :data-wn-item="index"
        >
          <button
            v-if="sortBy === ''"
            type="button"
            class="wn-repeat__grip"
            :class="gripClass"
            :aria-label="nameFor(chrome('studio.repeat.grip'), index)"
            :aria-describedby="instructionsId"
            @click="onGripClick"
            @keydown="onGripKey"
            @keyup="onGripKey"
          >
            <IconGrip />
          </button>

          <span class="wn-repeat__row-pos">{{ rowNumber(index) }}</span>

          <div class="wn-repeat__row-fields">
            <ItemScope :base="baseFor(index)" :depth="depth + 1">
              <slot />
            </ItemScope>
          </div>

          <button
            v-if="confirming !== index"
            :ref="setRemoveControl(index)"
            type="button"
            class="wn-repeat__remove wn-repeat__cross"
            :aria-label="nameFor(chrome('studio.repeat.removeItem'), index)"
            :title="nameFor(chrome('studio.repeat.removeItem'), index)"
            @click="askRemove(index)"
          >
            <IconRemove />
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
      </template>
    </SortableList>

    <div v-else class="wn-repeat__body">
      <div class="wn-repeat__split">
        <SortableList
          class="wn-repeat__sortable-index"
          list-class="wn-repeat__index"
          :items="items"
          :item-key="indexKey"
          :handle="gripHandle"
          keyboard-trigger="handle"
          :label-for="labelFor"
          :list-label="label"
          :keyboard-instructions="instructions"
          :announcements="announcements"
          @update:items="ignoreWrite"
          @reorder="onReorder"
          @focusout="onGripFocusOut"
        >
          <template #default="{ index, instructionsId }">
            <div class="wn-repeat__index-row">
              <button
                v-if="sortBy === ''"
                type="button"
                class="wn-repeat__grip"
                :class="gripClass"
                :aria-label="nameFor(chrome('studio.repeat.grip'), index)"
                :aria-describedby="instructionsId"
                @click="onGripClick"
                @keydown="onGripKey"
                @keyup="onGripKey"
              >
                <IconGrip />
              </button>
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
            </div>
          </template>
        </SortableList>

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

.wn-repeat--invalid {
  border-inline-start: var(--wn-invalid-rail-width) solid var(--wn-danger);
  /* The rail is wider than the border it replaces; taken from the padding, so nothing moves. */
  padding-inline-start: calc(
    var(--wn-space-md) - var(--wn-invalid-rail-width) + var(--wn-border-width)
  );
}

.wn-repeat__error {
  margin-block-end: var(--wn-space-md);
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
 * A COMPACT ROW, ON ONE LINE: the grip, the number, the item's fields, and the remove
 * cross at the far right. The fields take whatever the two small controls leave, however
 * many there are. Aligned to the end, so the controls sit level with the inputs rather
 * than with the labels above them. The removal question, when asked, takes a line of
 * its own under the row.
 */
.wn-repeat__item--row {
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr) auto;
  align-items: end;
  gap: var(--wn-space-sm);
  padding-block: var(--wn-space-sm);
}

/*
 * Several fields stack into a tall item. Pinned to its foot, the grip and the cross
 * would sit beside the last field and read as belonging to it; centred, they read as
 * acting on the whole item, the way the number already does.
 */
.wn-repeat__item--row:has(> .wn-repeat__row-fields > :nth-child(2)) > :is(.wn-repeat__grip, .wn-repeat__cross) {
  align-self: center;
}

.wn-repeat__item--row > .wn-repeat__confirm {
  grid-column: 1 / -1;
}

.wn-repeat__row-pos {
  align-self: center;
  min-inline-size: 1.5em;
  font-size: var(--wn-font-size-label);
  color: var(--wn-fg-muted);
  font-variant-numeric: tabular-nums;
}

.wn-repeat__row-fields {
  min-inline-size: 0;
}

.wn-repeat__row-fields > * > :last-child,
.wn-repeat__row-fields > :last-child {
  margin-block-end: 0;
}

/*
 * The grip and the cross: icon-only, square, and at least 24 pixels a side (2.5.8's
 * minimum target). The grip is muted until it is pointed at; the cross is always the
 * danger colour, because it deletes.
 */
.wn-repeat__grip,
.wn-repeat__cross {
  display: inline-grid;
  place-items: center;
  min-inline-size: 2rem;
  min-block-size: 2rem;
  padding: 0;
  font: inherit;
  background: none;
  border: var(--wn-border-width) solid transparent;
  border-radius: var(--wn-space-xs);
  cursor: pointer;
}

.wn-repeat__grip {
  color: var(--wn-fg-muted);
  cursor: grab;
  touch-action: none;
}

.wn-repeat__grip:hover {
  color: var(--wn-fg);
}

.wn-repeat__cross {
  color: var(--wn-danger);
}

.wn-repeat__cross:hover {
  border-color: var(--wn-danger);
}

.wn-repeat__grip:focus-visible,
.wn-repeat__cross:focus-visible {
  outline: var(--wn-focus-ring-width) solid var(--wn-accent);
  outline-offset: 0;
}

/*
 * THE SORTABLE LIST'S TWO ESSENTIAL RULES, RESTATED HERE. The list's CSS is compiled into this
 * package's stylesheet (RepeatField imports its source component, see the import), so these
 * normally duplicate it. They stay for a consumer that loads the list's built entry instead,
 * whose CSS arrives as a script-written style element that a content security policy without
 * `unsafe-inline` refuses: without them the spoken move messages print under the list and a
 * lifted item looks like any other. Clipped rather than `overflow: hidden`, which this file
 * never uses. The list's own focus and lift ring takes the accent, not its default blue.
 */
.wn-repeat {
  --rozie-sortable-list-ring: var(--wn-accent);
}

.wn-repeat .rozie-sortable-aria-live {
  position: absolute;
  inline-size: 1px;
  block-size: 1px;
  margin: -1px;
  padding: 0;
  border: 0;
  white-space: nowrap;
  clip-path: inset(50%);
}

/* A lifted item: the accent ring, on the item itself, which covers the library's own
 * tint and ring on the wrapper behind it. */
.wn-repeat .rozie-sortable-item-lifted > :is(.wn-repeat__item, .wn-repeat__index-row) {
  outline: var(--wn-focus-ring-width) solid var(--wn-accent);
  outline-offset: calc(-1 * var(--wn-focus-ring-width));
}

/* The sortable list's own wrapper: the items' list keeps the spacing it had as an `ol`. */
.wn-repeat__sortable {
  margin: 0 0 var(--wn-space-md) 0;
}

.wn-repeat__sortable > .wn-repeat__items > * + * {
  margin-block-start: var(--wn-space-md);
}

.wn-repeat__sortable > .wn-repeat__items > * > .wn-repeat__item {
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

.wn-repeat__index > * + * {
  border-block-start: var(--wn-border-width) solid var(--wn-border-subtle);
}

.wn-repeat__index-row {
  display: flex;
  align-items: center;
  padding-inline-start: var(--wn-space-xs);
}

.wn-repeat__pick {
  flex: 1 1 auto;
  min-inline-size: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--wn-space-sm);
  padding: var(--wn-space-sm) var(--wn-space-md) var(--wn-space-sm) var(--wn-space-xs);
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
 * the one a translated `Remove` overflows.
 */
.wn-repeat__control span,
.wn-repeat__add span {
  overflow-wrap: anywhere;
}
</style>
