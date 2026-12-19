// ENVELOPE-048: a container's config and its entry's `slots` name the same slots, in the same
// order. A host loads children from `slots` without reading any schema; the container presents
// them where its config puts them. If the two disagreed, a child would load and never be shown,
// or a placement would point at nothing.
//
// The caller says where each module keeps its slot ids (FORM-058, recorded at install), so this
// file reads no schema and, like envelope-structure.js, imports nothing that judges shape and
// never throws.

import { slotIdsIn } from '@webnubs/form-schema/slot-fields';

/**
 * The fault codes this check reports, in the order ENVELOPE-048 lists them.
 *
 * @type {ReadonlyArray<string>}
 */
export const SLOT_AGREEMENT_CODES = Object.freeze([
  'slots-without-slot-field',
  'config-slot-missing',
  'config-slot-unknown',
  'config-slot-repeated',
  'slot-order',
]);

/**
 * @typedef {{pattern: string, accept?: string[], containers: boolean}} SlotField
 * @typedef {{code: string, pointer: string, message: string}} AgreementFault
 */

/**
 * Check every entry's config against its slots.
 *
 * @param {unknown} envelope A content document.
 * @param {(entry: any) => ReadonlyArray<SlotField> | undefined} slotFieldsFor The slot fields
 *   of the entry's module, or `undefined` when the module is unknown, which skips the entry.
 * @returns {Readonly<{valid: boolean, faults: ReadonlyArray<AgreementFault>}>}
 */
export function validateSlotAgreement(envelope, slotFieldsFor) {
  /** @type {AgreementFault[]} */
  const faults = [];
  const widgets = /** @type {any} */ (envelope)?.widgets;
  if (Array.isArray(widgets)) {
    widgets.forEach((entry, index) => {
      if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return;
      const slotFields = slotFieldsFor(entry);
      if (slotFields === undefined) return;
      faults.push(...entryFaults(entry, index, slotFields));
    });
  }
  return Object.freeze({ valid: faults.length === 0, faults: Object.freeze(faults) });
}

/**
 * @param {any} entry
 * @param {number} index
 * @param {ReadonlyArray<SlotField>} slotFields
 * @returns {AgreementFault[]}
 */
function entryFaults(entry, index, slotFields) {
  const id = String(entry.widgetId);
  const slots = Array.isArray(entry.slots) ? entry.slots : [];
  const at = `/widgets/${index}`;

  if (slotFields.length === 0) {
    if (!Object.hasOwn(entry, 'slots')) return [];
    return [
      fault(
        'slots-without-slot-field',
        `${at}/slots`,
        `The entry "${id}" carries slots, but its widget has no slot field to place them with, ` +
          'so none of them would be shown. ENVELOPE-048.',
      ),
    ];
  }

  const slotIds = slots.map((slot) => (typeof slot?.slotId === 'string' ? slot.slotId : undefined));
  const inConfig = slotIdsIn(entry.config, slotFields);
  /** @type {AgreementFault[]} */
  const out = [];

  const configSet = new Set(inConfig.map((found) => found.slotId));
  slotIds.forEach((slotId, slotIndex) => {
    if (slotId !== undefined && !configSet.has(slotId)) {
      out.push(
        fault(
          'config-slot-missing',
          `${at}/slots/${slotIndex}`,
          `The slot "${slotId}" of "${id}" is not placed anywhere in its settings, so its child ` +
            'would load and never be shown. ENVELOPE-048.',
        ),
      );
    }
  });

  const entrySet = new Set(slotIds.filter((slotId) => slotId !== undefined));
  const seen = new Set();
  for (const { slotId, pointer } of inConfig) {
    const configPointer = `${at}/config${pointer}`;
    if (seen.has(slotId)) {
      out.push(
        fault(
          'config-slot-repeated',
          configPointer,
          `"${id}" places the slot "${slotId}" twice in its settings; a slot is placed once. ` +
            'ENVELOPE-048.',
        ),
      );
    } else if (!entrySet.has(slotId)) {
      out.push(
        fault(
          'config-slot-unknown',
          configPointer,
          `"${id}" places a slot "${slotId}" its entry does not have, so that place would show ` +
            'nothing. ENVELOPE-048.',
        ),
      );
    }
    seen.add(slotId);
  }

  if (out.length === 0) {
    const configOrder = inConfig.map((found) => found.slotId);
    const same =
      configOrder.length === slotIds.length && configOrder.every((slotId, i) => slotId === slotIds[i]);
    if (!same) {
      out.push(
        fault(
          'slot-order',
          `${at}/slots`,
          `The slots of "${id}" are listed in a different order from where its settings place ` +
            'them. The order of slots is the order the container presents its children in. ' +
            'ENVELOPE-048.',
        ),
      );
    }
  }
  return out;
}

/**
 * @param {string} code
 * @param {string} pointer
 * @param {string} message
 * @returns {AgreementFault}
 */
function fault(code, pointer, message) {
  return Object.freeze({ code, pointer, message });
}
