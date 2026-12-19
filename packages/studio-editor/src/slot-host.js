// The slot host: what a slot field (FORM-056) asks of whoever holds the whole asset.
//
// A slot field's value is a slot id. What fills the slot lives on the content entry, and the
// entry belongs to the editor that holds the whole document, not to the one widget's form this
// package renders. So the field asks a host, provided by an ancestor, to create, describe, open,
// clear and render children. Without one (the gallery, the workbench, the harness, which edit a
// single widget) the field shows a notice and nothing else.
//
// The host interface:
//
//   typesFor({accept, containers})  → [{module, name}]   widgets this field may hold (FORM-057)
//   describe(slotId)                → {label, name, container, failed?} | null
//   create(pointer, module)         → Promise<slotId>    makes the child and its slot
//   clear(slotId)                   → void               removes the child and all under it
//   open(slotId)                    → void               a container child opens a level down
//   component                       a Vue component rendered with `{slotId}` for a leaf child,
//                                   which shows its label and its own settings in place

import { inject, provide } from 'vue';

/** The injection key a slot host is provided under. */
export const SLOT_HOST = Symbol('webnubs.slot-host');

/**
 * Provide a slot host to every form below the calling component.
 *
 * @param {object} host
 */
export function provideSlotHost(host) {
  provide(SLOT_HOST, host);
}

/**
 * The slot host above this component, or null.
 *
 * @returns {object | null}
 */
export function useSlotHost() {
  return inject(SLOT_HOST, null);
}

/** The injection key under which a sorted repeat lets its slot fields hold off a re-sort. */
export const SORT_HOLD = Symbol('webnubs.repeat-sort-hold');

/**
 * Let the fields of a sorted repeat hold off its re-sort while they finish a change. `hold()`
 * answers a release function; the repeat sorts, if it still needs to, once every hold is released.
 *
 * @param {() => () => void} hold
 */
export function provideSortHold(hold) {
  provide(SORT_HOLD, hold);
}

/**
 * The nearest sorted repeat's hold, or one that holds nothing.
 *
 * @returns {() => () => void}
 */
export function useSortHold() {
  return inject(SORT_HOLD, () => () => {});
}
