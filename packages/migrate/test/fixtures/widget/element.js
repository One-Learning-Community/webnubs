// The element entry point — the one a host's render path resolves.
//
// This file is a widget vendor's artifact, not the reference implementation's,
// and it is deliberately written the way a third party with no knowledge of this
// toolchain would write one: a plain `HTMLElement`, no framework, no decorators,
// no build step. That is the thesis the whole protocol is built to support, so
// the fixture that stands in for a vendor had better not quietly assume
// otherwise.
//
// WHAT THIS FILE IS FOR IN THIS PHASE IS THE ABSENCE, NOT THE PRESENCE. MIGRATE-009
// requires a widget's migration records to be published on an entry point distinct
// from the one a host imports to render, and MIGRATE-011 forbids a render path
// from resolving the records entry at all. A split nobody can observe is a split
// nobody keeps, so `../../convergence.test.js` imports both targets and asserts
// that the records live on one of them and not on this one. The rendering itself
// is beside the point here and is correspondingly boring.
//
// THE CLASS IS DEFINED INSIDE THE FUNCTION RATHER THAN AT MODULE SCOPE, and that
// is load-bearing rather than a style choice. `class extends HTMLElement` is
// evaluated when the module is evaluated, and `HTMLElement` does not exist under
// Node — so a module-scope class would make this file unimportable in exactly the
// environment the split has to be checked in. Deferring it also means importing
// this module has no side effect at all: nothing is registered until a caller asks
// for it, which is what lets a test import both entry points and compare them
// without a document in the room.

/** The tag name a host renders this widget under. */
export const TAG_NAME = 'prompt-card-fixture';

/**
 * Build and register the element.
 *
 * @param {CustomElementRegistry} [registry] The registry to define into.
 *   Defaulted rather than reached for at module scope, so that resolving this
 *   module requires no DOM.
 * @returns {string} The registered tag name.
 */
export function definePromptCard(registry = customElements) {
  if (registry.get(TAG_NAME) !== undefined) return TAG_NAME;

  class PromptCard extends HTMLElement {
    // `static properties` in plain JS rather than decorators: copying this file
    // must not make anybody's tsconfig a prerequisite for writing a widget.
    static observedAttributes = ['heading'];

    constructor() {
      super();
      // Open, always. A closed root cannot be traversed by axe-core, so the
      // automated half of the accessibility tier could not run against it.
      this.attachShadow({ mode: 'open' });
    }

    connectedCallback() {
      // Text, built as DOM. No markup string is formed at any point in this file.
      const heading = document.createElement('h2');
      heading.textContent = this.getAttribute('heading') ?? '';
      this.shadowRoot.replaceChildren(heading);
    }
  }

  registry.define(TAG_NAME, PromptCard);
  return TAG_NAME;
}
