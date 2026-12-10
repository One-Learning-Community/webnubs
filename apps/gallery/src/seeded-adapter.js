// The gallery's store for learner state: in memory, and filled before the example boots with
// the saved work the example is meant to show.
//
// It is the viewer's documented adapter surface and nothing more, so an answered example is
// a widget that read its own saved state back through the protocol, the same way it would
// on a learning platform. Each boot gets a new store, so choosing an example again starts it
// over from its seed.

/** Plenty for any example here: the largest saved state is a few hundred bytes. */
const CAPACITY_BYTES = 65536;

const copy = (value) => (value === undefined ? undefined : structuredClone(value));

/**
 * @param {ReadonlyMap<string, unknown>} seeds Saved state by widget id.
 * @param {{onWrite?: (widgetId: string, value: unknown) => void}} [options] `onWrite` sees
 *   every value a widget saves; the page logs them in development, which is how a seed is
 *   captured.
 */
export function createSeededAdapter(seeds, { onWrite } = {}) {
  const store = new Map([...seeds].map(([id, value]) => [id, copy(value)]));

  return {
    capacityBytes: CAPACITY_BYTES,
    capacityProvenance: 'gallery-in-memory',

    /** @param {{widgetId: string}} scope */
    async readState(scope) {
      if (!store.has(scope.widgetId)) return { ok: true, found: false, value: undefined };
      return { ok: true, found: true, value: copy(store.get(scope.widgetId)) };
    },

    /**
     * @param {{widgetId: string}} scope
     * @param {unknown} value
     */
    async writeState(scope, value) {
      store.set(scope.widgetId, copy(value));
      onWrite?.(scope.widgetId, copy(value));
      return { ok: true };
    },
  };
}
