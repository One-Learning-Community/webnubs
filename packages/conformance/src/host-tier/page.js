// How the tier reaches a host's page, and the three ways that can go wrong.
//
// THE HOST SERVES THE PAGE. The tier does not mount the probe, does not inject a script,
// and does not run its own server -- because every one of those would be the tier grading
// its own arrangement rather than the host's. The host installs the probe as it would
// install any widget, serves a page mounting it, and the tier reads the record.
//
// A PAGE THAT NEVER REACHED THE PROBE IS NOT A FAILING HOST. It is an unanswered question:
// the host may not have installed the probe, the URL may be wrong, the page may have thrown
// before mounting. All of those come back as `ok: false` with a reason, which the assertions
// turn into cantTell -- never into a verdict about the requirements.
//
// -- NOTHING HERE CROSSES INTO THE PAGE --
//
// Both crossings live in `src/assertions/support.js` beside the widget tier's, and that is
// a structural rule this package asserts about itself rather than a preference: an
// unguarded crossing rejects into Node, escapes the assertion and the runner, and lands in
// the top-level backstop — so a host that merely stopped listening would end the process
// instead of producing a verdict saying so. `acquireHostPage` and `readProbeRecord` hold
// the never-rejects contract; this file only decides what their failures MEAN.

import { acquireHostPage, closeQuietly, readProbeRecord } from '../assertions/support.js';

/** How long to wait for a probe to finish its sequence. */
const PROBE_TIMEOUT_MS = 30_000;

/**
 * Open one case against a host and read the probe's record.
 *
 * @param {import('playwright').BrowserContext} context
 * @param {{name: string, pageUrl: string}} descriptor
 * @param {string} caseName
 * @returns {Promise<{ok: true, record: object, url: string}|{ok: false, reason: string}>}
 */
export async function openHostCase(context, descriptor, caseName) {
  const url = descriptor.pageUrl.replaceAll('{case}', encodeURIComponent(caseName));

  const opened = await acquireHostPage(context, url);
  if (opened.harnessError !== undefined) {
    return {
      ok: false,
      reason:
        `${opened.harnessError}\n\nThe host must serve a page that mounts ` +
        `<grout-host-probe case="…">, installed the same way it installs any widget.`,
    };
  }

  const { page, status } = opened;
  try {
    if (status !== null && status >= 400) {
      return {
        ok: false,
        reason:
          `${descriptor.name} answered ${status} for ${url}. The tier asks the host to serve ` +
          `one page per case and substitutes the case name for {case}.`,
      };
    }

    const read = await readProbeRecord(page, PROBE_TIMEOUT_MS);
    if (read.harnessError !== undefined) {
      return {
        ok: false,
        reason:
          `${read.harnessError}\n\nThe page at ${url} loaded, so the host is serving — but ` +
          `nothing on it reported itself as the probe. Check that the page mounts ` +
          `<grout-host-probe case="…"> and that the module was installed unmodified.`,
      };
    }

    if (read.value.error) {
      return {
        ok: false,
        reason:
          `The probe threw inside ${descriptor.name}'s page: ${read.value.error}\n\n` +
          `That is a fault in the probe or in how the host mounted it, and is reported as ` +
          `undetermined rather than as a verdict about the host.`,
      };
    }

    return { ok: true, record: read.value, url };
  } finally {
    await closeQuietly(page, 'host page');
  }
}
