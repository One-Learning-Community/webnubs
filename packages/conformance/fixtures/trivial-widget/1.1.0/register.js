// The registration sidecar for pinned build 1.1.0.
//
// THIS FILE AND ITS TWIN IN THE SIBLING BUILD ARE THE ONLY FILES IN THIS
// REPOSITORY THAT REGISTER A CUSTOM ELEMENT. That is not tidiness; it is what
// keeps the no-self-registration rule testable.
//
// MODULE-010 prohibits a widget module from calling the registry's define method
// during evaluation or registering anything as a side effect of being imported,
// and the conformance suite asserts it by wrapping the registry and then
// importing the widget's main module. If the main module registered behind a
// flag, or if this sidecar merely re-exported it, that assertion would be
// conditional or vacuous. STANDALONE-008 carves this file out as the single
// permitted registration site precisely so the prohibition can be a flat one
// everywhere else, and STANDALONE-009 says in those words that this is the only
// place registration is permitted.
//
// There is deliberately no `customElements.get()` guard. Loading both builds'
// sidecars into one page throws, and the throw is the point: two pinned versions
// of one widget cannot coexist through the standalone path. That is exactly why
// MODULE-016 gives registration to the host and MODULE-017 keys the host's cache
// by the pinned module URL rather than by the tag name. Swallowing the throw here
// would hide the reason those requirements exist.
//
// Content references the main module, never this file (STANDALONE-010).

import { WidgetClass, suggestedTagName } from './index.js';

customElements.define(suggestedTagName, WidgetClass);
