// Registration sidecar for webnubs-estimate: the only place this distribution calls
// customElements.define (STANDALONE-008, STANDALONE-009). The main module registers
// nothing when it is loaded (MODULE-010).
//
// No presence guard: loading two builds' sidecars into one page throws, and it should.
// Hosts register the main module themselves (MODULE-016). Content references
// webnubs-estimate.js, never this file (STANDALONE-010).
//
// It sits in standalone/ so that a host installing the directory's top-level *.js files
// installs the main module only.

import { WidgetClass, suggestedTagName } from '../webnubs-estimate.js';

customElements.define(suggestedTagName, WidgetClass);
