// The registration sidecar for pinned build 1.0.0.
//
// MODULE-010 prohibits a widget module from calling the registry's define method during
// its evaluation, or registering anything as a side effect of being imported, and the
// conformance suite asserts it by wrapping the registry and then importing the widget's
// main module. If the main module registered behind a flag, or if this sidecar merely
// re-exported it, that assertion would be conditional or vacuous. STANDALONE-008 carves
// this file out as the single permitted registration site precisely so the prohibition
// can be a flat one everywhere else, and STANDALONE-009 says in those words that this is
// the only place registration is permitted.
//
// There is deliberately no registry-presence guard before the call below. Loading two
// pinned builds' sidecars into one page throws, and the throw is the point: two pinned
// versions of one widget cannot coexist through the standalone path. That is exactly why
// MODULE-016 gives registration to the host and MODULE-017 keys the host's cache by the
// pinned module URL rather than by the tag name. Swallowing the throw here would hide the
// reason those two requirements exist.
//
// Content references the main module, never this file (STANDALONE-010). That is also what
// resolves the tension in this file's build: `vite.config.register.js` builds this entry
// self-contained, so the artefact beside it carries its own copy of Lit and of the
// substrate — which MODULE-001 forbids in a widget module, and this is not one. No page
// ever loads both.

import { WidgetClass, suggestedTagName } from './index.js';

customElements.define(suggestedTagName, WidgetClass);
