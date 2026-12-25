// The authoring module (MODULE-042): one export, `customFields`, keyed by tag name. It registers
// nothing; the editor defines each class under a name of its own. Learners never load it.
import { PlacementField } from './placement.js';

export const customFields = { 'webnubs-image-hotspots-placement': PlacementField };
