// The one thing a field inside a repeatable item knows that a top-level field
// does not: where in the document its item actually sits.
//
// WHY A SCOPE EXISTS AT ALL. `adapt/layout.js` emits a repeatable group's item
// subtree ONCE, as a TEMPLATE, and restarts its pointers at the item — so the
// `term` field of a card carries the pointer `/term`, not `/cards/2/term`. That is
// the only shape the adapter can emit, because it is a function of the schema alone
// and has never seen a config: it cannot know how many items exist. The absolute
// pointer is therefore composed at render time, by the component that does know the
// index, and every field below it has to pick the composition up.
//
// WHY INJECTION RATHER THAN A PROP. The same reason `editor-context.js` gives. The
// tree between a repeatable group and the fields inside one of its items is built by
// `FormKitSchema` out of the adapter's nodes, so there is no place to add a prop:
// the intermediate components are the library's, and the only channel through them
// is a node's `props` object — the position `adapt/layout.js` proves is COMPILED for
// any string beginning with `$`. Injection goes around the library entirely.
//
// AND IT COMPOSES BY NESTING, which is what makes a repeatable group inside a
// repeatable group work. Each item provides `outer base + this group's pointer +
// the index`, so a field three levels down reads one value and gets the whole path.
// A scheme that stored an index list and joined it somewhere else would have two
// places that had to agree about escaping.
//
// THE DEPTH IS CARRIED BESIDE THE BASE, AND IT IS PRESENTATION RATHER THAN ADDRESS.
// UI-SPEC E3 puts a repeated item on the panel surface and an item NESTED inside
// another on the sunken one, and the component cannot tell which it is by looking at
// itself. It is on this object rather than derived from counting slashes in the base
// because a config pointer's slash count is a property of the SCHEMA's shape — an
// object group adds one too — and the two answers differ exactly when a widget nests
// a group inside an item, which is the ordinary case.
//
// This module imports `vue` and `./schema/read.js`.

import { inject, provide } from 'vue';
import { escapeToken } from './schema/read.js';

/**
 * The injection key.
 *
 * A symbol for the same reason `EDITOR_CONTEXT` is one: two editor packages on one
 * page, or an embedding application that happened to pick the same word, cannot
 * inject into each other.
 */
export const ITEM_SCOPE = Symbol('wn.studio-editor.item-scope');

/**
 * The scope a field gets when it is not inside a repeatable item: no prefix at all,
 * and the outermost presentation depth.
 *
 * Frozen and shared. Nothing writes to a scope — a new one is provided per item —
 * so one object is correct rather than merely economical.
 *
 * @type {Readonly<{base: string, depth: number}>}
 */
export const ROOT_SCOPE = Object.freeze({ base: '', depth: 0 });

/**
 * The scope in force at this point in the tree.
 *
 * @returns {Readonly<{base: string, depth: number}>}
 */
export function useItemScope() {
  return inject(ITEM_SCOPE, ROOT_SCOPE);
}

/**
 * Provide the scope for one repeatable item's subtree.
 *
 * @param {string} base The item's absolute config pointer.
 * @param {number} depth
 * @returns {void}
 */
export function provideItemScope(base, depth) {
  provide(ITEM_SCOPE, Object.freeze({ base, depth }));
}

/**
 * Compose a template pointer against the scope it is rendered in.
 *
 * `''` in either position is meaningful and neither is an error: a field at the root
 * of an item template carries the empty pointer, and a top-level field is rendered
 * in the root scope. Both cases have to produce a pointer the config resolver
 * accepts, and the empty string is the pointer to the document itself.
 *
 * @param {string} base
 * @param {string} pointer A pointer relative to the item, from the adapter.
 * @returns {string}
 */
export function absolutePointer(base, pointer) {
  if (base === '') return pointer;
  return pointer === '' ? base : `${base}${pointer}`;
}

/**
 * The pointer of one item of a repeatable group.
 *
 * The index goes through the same escaping every other pointer token does, even
 * though a decimal integer has nothing in it to escape. The alternative — a template
 * literal here and `escapeToken` everywhere else — is two ways of building a pointer
 * in one package, and the day they disagree is the day a property name contains a
 * slash.
 *
 * @param {string} groupPointer The group's own absolute pointer.
 * @param {number} index
 * @returns {string}
 */
export function itemPointer(groupPointer, index) {
  return `${groupPointer}/${escapeToken(String(index))}`;
}
