// Writes the host's own record, one save at a time, and reports only what was saved.
//
// ── THE REPORT FOLLOWS THE SAVE, AND THAT IS THE WHOLE CONTRACT ──
//
// A page records the result it is told. If it were told before the store held the record and
// the tab closed in between, the next boot would replay an older record and report a lower
// score than the page already stored — a learner's grade going down on a reload. So `onSaved`
// runs only after `writeHostRecord` answers `ok`, with the results captured alongside the
// record that write carried. Whatever the page stored, the record also holds.
//
// ── ONE WRITE IN FLIGHT, AND THE LATEST PENDING ONE NEXT ──
//
// Two writes racing could land out of order and leave the store holding the older record. A
// write requested while one is in flight replaces whatever was pending, so a burst of changes
// costs two saves rather than one per change; a coalesced value is simply never reported, and
// the page gets the value the next save carried.
//
// ── NOTHING HERE REACHES A LEARNER OR A WIDGET ──
//
// A refusal — the allocator's, the store's, a throw — is an operator diagnostic. The learner's
// answers are in each widget's own state; the record is the host's bookkeeping, and losing a
// write of it costs a report, never an answer.

/**
 * @param {object} options
 * @param {{writeHostRecord: (value: unknown) => unknown}} options.adapter
 * @param {{admitHostRecord: Function, commitHostRecord: Function, report: Function}} options.allocator
 * @param {{error: Function}} options.logger
 * @param {(results: unknown) => void} options.onSaved Called with a snapshot's `results` once
 *   the record it was written with is stored.
 * @returns {{write: (snapshot: {record: unknown, results: unknown}) => void, settled: () => Promise<void>, stop: () => void}}
 */
export function createRecordWriter({ adapter, allocator, logger, onSaved }) {
  /** @type {{record: unknown, results: unknown} | null} */
  let pending = null;
  /** @type {Promise<void> | null} */
  let running = null;
  let stopped = false;

  const fail = (message, ...detail) =>
    logger.error(`[webnubs] The viewer's record of what it observed was not saved. ${message}`, ...detail);

  /** @param {{record: unknown, results: unknown}} snapshot */
  async function save(snapshot) {
    /** @type {string} */
    let serialised;
    try {
      serialised = JSON.stringify(snapshot.record);
    } catch (error) {
      fail(`It could not be serialised: ${/** @type {any} */ (error)?.message ?? String(error)}`);
      return;
    }

    const decision = allocator.admitHostRecord(serialised);
    if (!decision.admitted) {
      fail(
        'It would exceed the store’s declared capacity, so nothing was written. A reload will ' +
          'rebuild from the last record that was saved.',
        allocator.report(decision),
      );
      return;
    }

    /** @type {any} */
    let result;
    try {
      result = await adapter.writeHostRecord(snapshot.record);
    } catch (error) {
      fail(`The adapter threw: ${/** @type {any} */ (error)?.message ?? String(error)}`);
      return;
    }
    if (result?.ok !== true) {
      fail(`The store answered ${JSON.stringify(result?.code ?? result ?? null)}.`);
      return;
    }

    allocator.commitHostRecord(decision);
    if (stopped) return;
    try {
      onSaved(snapshot.results);
    } catch (error) {
      logger.error(
        `[webnubs] The page's onResult threw, and was contained. ${/** @type {any} */ (error)?.message ?? String(error)}`,
      );
    }
  }

  async function drain() {
    while (pending !== null && !stopped) {
      const snapshot = pending;
      pending = null;
      await save(snapshot);
    }
    running = null;
  }

  return Object.freeze({
    write(snapshot) {
      if (stopped) return;
      pending = snapshot;
      if (running === null) running = drain();
    },
    async settled() {
      while (running !== null) await running;
    },
    stop() {
      stopped = true;
      pending = null;
    },
  });
}
