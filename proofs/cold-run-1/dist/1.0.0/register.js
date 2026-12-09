// acme-two-bucket-sort build 1.0.0
// Registration sidecar (STANDALONE-008). The only file that registers the element.
// Content must reference the main module, never this file (STANDALONE-010).
import { WidgetClass, suggestedTagName } from './two-bucket-sort.js';

customElements.define(suggestedTagName, WidgetClass);
