// The host-call guards: one call to a host service that the widget does not depend on.
//
// INTERNAL. Not an export subpath: `./state` re-exports both and `./attempts` imports them by
// relative path, so no host gains an import-map row. Lit-free and import-free.
//
// A HOST THAT THROWS IS DEFECTIVE (CHANNEL-015: every genuine failure is a resolved verdict).
// The widget survives it rather than let the exception out of a learner's handler: telemetry
// and announcements are reports ABOUT an interaction, never steps IN it, so a dropped one is a
// degradation of the record and not a loss to the learner. The line goes to the console
// because the learner cannot act on it and the operator is not looking at the screen. The
// wording is the four reference widgets' own, from before this module existed (F-86).

const DEFAULT_PREFIX = '[@webnubs/widget-base]';

/**
 * Hand one event to the host's telemetry service, and survive a throw.
 *
 * @param {{recordEvent: (event: object) => unknown} | undefined} services Undefined sends nothing.
 * @param {{verb: string, payload: object}} event
 * @param {string} [logPrefix] The nub's own console prefix, such as `[webnubs-rating]`.
 * @returns {void}
 */
export function recordEventOrWarn(services, event, logPrefix = DEFAULT_PREFIX) {
  if (services === undefined) return;
  try {
    services.recordEvent(event);
  } catch (error) {
    console.warn(
      `${logPrefix} The host recordEvent service threw rather than returning; ` +
        `the interaction completed and the "${event.verb}" event was dropped. ` +
        `This is a host defect (CHANNEL-015): ${error}`,
    );
  }
}

/**
 * Hand one message to the host's live region (A11Y-005), and survive a throw.
 *
 * @param {{announce: (text: string) => unknown} | undefined} services Undefined sends nothing.
 * @param {string} text
 * @param {string} [logPrefix]
 * @returns {void}
 */
export function announceOrWarn(services, text, logPrefix = DEFAULT_PREFIX) {
  if (services === undefined) return;
  try {
    services.announce(text);
  } catch (error) {
    console.warn(
      `${logPrefix} The host announce service threw rather than returning; ` +
        'the interaction completed and the announcement was dropped. ' +
        `This is a host defect (CHANNEL-015): ${error}`,
    );
  }
}
