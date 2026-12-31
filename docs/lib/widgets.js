// The widgets the docs have a page for, in the gallery's order. The Solid build of true or
// false is left out: it is the same widget, written with another framework.
import { CATALOG } from '../../apps/gallery/src/catalog.js';

export const DOCUMENTED_WIDGETS = CATALOG.filter((entry) => entry.module !== 'true-false-solid');
