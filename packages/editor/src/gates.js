// "Require answers to continue": the one gate pattern the editor writes. Each slot after the
// first waits on the one before it being complete, in the container's config order. Anything
// else in `gates` is "custom", shown in plain words and never rewritten unasked.

/**
 * @param {ReadonlyArray<string>} slotIds in config order
 * @returns {Array<{slotId: string, observedSlotId: string, aspect: 'complete', equals: true}>}
 */
export function requireAnswersGates(slotIds) {
  return slotIds.slice(1).map((slotId, at) => ({
    slotId,
    observedSlotId: slotIds[at],
    aspect: 'complete',
    equals: true,
  }));
}

/**
 * Which pattern a stored gate list is.
 *
 * With one slot or none the chain is empty, so an EMPTY list that is present means the switch
 * was turned on and stays on as slots are added; an absent list means it is off. With two or
 * more slots an empty list gates nothing and reads as off.
 *
 * @param {unknown} gates
 * @param {ReadonlyArray<string>} slotIds
 * @returns {'none' | 'require-answers' | 'custom'}
 */
export function gatesMode(gates, slotIds) {
  if (gates === undefined || gates === null) return 'none';
  if (!Array.isArray(gates)) return 'custom';
  if (gates.length === 0) return slotIds.length <= 1 ? 'require-answers' : 'none';
  return JSON.stringify(gates) === JSON.stringify(requireAnswersGates(slotIds))
    ? 'require-answers'
    : 'custom';
}
