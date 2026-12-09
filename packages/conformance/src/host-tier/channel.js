// The host side of the discovery handshake and the capability grant.
//
// Nine verdicts, computed in Node from the probe's record. The probe makes no judgement and
// this file never touches a browser — one rule set, in one place, testable against a planted
// record. A probe that graded would be a second implementation of these rules, free to drift
// from the one the reporter prints.
//
// EVERY IDENTIFIER IS GENUINELY RETURNABLE FROM EVERY BRANCH: pass when the probe observed
// the behaviour, fail when it observed the contrary, cantTell when it could not observe —
// including the whole-record case where the page never reached the probe at all.

import { cantTell, fail, pass } from '../assertions/support.js';

/** The identifiers this assertion emits, in the order it emits them. */
export const CHANNEL_HOST_REQUIREMENTS = Object.freeze([
  'CHANNEL-002',
  'CHANNEL-003',
  'CHANNEL-010',
  'CHANNEL-011',
  'CHANNEL-012',
  'CHANNEL-013',
  'CHANNEL-015',
  'CHANNEL-016',
  'CHANNEL-017',
]);

/** What each identifier means when it fails, in the administrator's terms. */
const WHEN_FAILED = Object.freeze({
  'CHANNEL-002':
    'The host did not set BOTH the protocol revision and a connect function on the ' +
    'discovery event before the dispatch returned. A host that fills them in a microtask ' +
    'is invisible to every widget that reads the detail synchronously, which is every ' +
    'widget written against the published handshake.',
  'CHANNEL-003':
    'The revision the host announced is not a specification revision. A widget compares ' +
    'majors and minors against it under CHANNEL-004/-005, and refuses a host it cannot read.',
  'CHANNEL-010':
    'The grant does not carry every declarable service name. A name the widget did not ' +
    'declare must still be present and bound to a function that throws — a missing property ' +
    'turns a permission error into a TypeError with no service named in it.',
  'CHANNEL-011':
    'The host did not refuse a call naming a service the widget never declared. ' +
    'CHANNEL-011 is independent of the grant object: attenuating the object alone leaves a ' +
    'host that answers anything reaching the wire by another route.',
  'CHANNEL-012': 'The host did not grant a service the widget declared.',
  'CHANNEL-013':
    'A state service did not accept a final options argument carrying an AbortSignal. The ' +
    'deadline is the caller’s under CHANNEL-014, so a host that ignores the signal leaves a ' +
    'widget no way to stop waiting.',
  'CHANNEL-015':
    'A host service call rejected or threw. Every genuine failure is a RESOLVED ' +
    '{ok:false, code}; a throw pushes a conformant widget into the standalone branch that ' +
    '04-standalone.md §1 exists to eliminate.',
  'CHANNEL-016':
    'An unsuccessful call resolved without a code from the closed set: timeout, aborted, ' +
    'refused, transport, payload, budget. A widget cannot act on a code it cannot recognise.',
  'CHANNEL-017':
    'recordEvent or announce returned something other than undefined. A return value here ' +
    'is a promise somebody will await, and neither service has an answer to give.',
});

// Covers: CHANNEL-002, CHANNEL-003, CHANNEL-010, CHANNEL-011, CHANNEL-012, CHANNEL-013, CHANNEL-015, CHANNEL-016, CHANNEL-017
/**
 * @param {{done: boolean, observations: Array<{id: string, ok: boolean|null, detail: string}>}} record
 * @returns {object[]} Nine results, in CHANNEL_HOST_REQUIREMENTS order.
 */
export function assertHostChannelContract(record) {
  if (!record || record.done !== true) {
    return CHANNEL_HOST_REQUIREMENTS.map((id) =>
      cantTell(
        id,
        'The probe did not finish its sequence in the host’s page, so nothing was ' +
          'observed. This is not a failing host — it is an unanswered question.',
      ),
    );
  }
  const seen = new Map((record.observations ?? []).map((o) => [o.id, o]));
  return CHANNEL_HOST_REQUIREMENTS.map((id) => {
    const observation = seen.get(id);
    if (!observation || observation.ok === null) {
      return cantTell(
        id,
        `The probe reached the host but made no observation for ${id}: ` +
          `${observation?.detail ?? 'the sequence stopped before this point.'}`,
      );
    }
    return observation.ok
      ? pass(id, observation.detail)
      : fail(id, `${WHEN_FAILED[id]}\n\nObserved: ${observation.detail}`);
  });
}
