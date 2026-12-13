// What frame-boot.js reads from its document, as plain functions so a test can call them.
// Used by frame-boot.js alone, so the bundler inlines it: no shared chunk the import map would
// not pin.

export const DATA_FORMAT = 1;

/**
 * @param {ParentNode} doc
 * @returns {{ok: true, block: any} | {ok: false, error: Error}}
 */
export function readFrameBlock(doc) {
  try {
    const element = doc.querySelector('[data-grout-data]');
    if (element === null) throw new Error('no data block');
    const block = JSON.parse(element.textContent);
    if (block?.dataFormat !== DATA_FORMAT) throw new Error(`unsupported data format ${String(block?.dataFormat)}`);
    return { ok: true, block };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error : new Error(String(error)) };
  }
}

/**
 * Say a boot failed in the status line. A page with no status line still gets the original
 * error logged, never a second error that hides it.
 *
 * @param {Element | null} status
 * @param {Error} error
 */
export function reportFrameFailure(status, error) {
  if (status === null) {
    console.error('[grout-host]', error);
    return;
  }
  status.textContent = `boot failed: ${error.message}`;
  status.dataset.ok = 'false';
}
