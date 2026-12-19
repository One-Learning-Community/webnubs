// What every part of the whole-asset editor shares: the document, the loaded widget types, and
// the operations that change them. Provided once by WebNubsEditor and injected by WidgetForm,
// InlineChild and ChildrenSettings, so a child form three levels down edits the same document.

import { inject, provide } from 'vue';

const ASSET_EDITOR = Symbol('webnubs.asset-editor');

/** @param {object} context */
export function provideAssetEditor(context) {
  provide(ASSET_EDITOR, context);
}

/** @returns {any} */
export function useAssetEditor() {
  const context = inject(ASSET_EDITOR, null);
  if (context === null) throw new Error('A whole-asset editor part was rendered outside WebNubsEditor.');
  return context;
}
