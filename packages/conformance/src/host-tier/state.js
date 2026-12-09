// The learner-state budget: how much a host accepts, and how it measures.
//
// -- THE ONE INFERENCE IN THIS TIER, AND ITS LIMITS --
//
// STATE-008 ("measure in encoded bytes") and STATE-009 ("do not measure in characters") are
// not observable from any single write. A host that accepts a payload and a host that
// accepts every payload are the same observation. So the probe sweeps a size ladder TWICE,
// once with one-byte characters and once with three-byte characters, and this file reads
// where the two sweeps stopped:
//
//   same BYTE count in both       -> the host measures bytes. STATE-008 passes.
//   same CHARACTER count in both  -> the host measures characters. STATE-009 fails.
//   no refusal in either          -> cantTell for both, naming the range that was swept.
//
// THE THIRD CASE IS NOT A PASS AND THE DISTINCTION IS THE WHOLE POINT. A host whose store
// swallowed everything the probe sent has demonstrated nothing about how it measures. A
// tier that scored silence as conformance would hand the measurement property to every
// deployment with a generous store, and the requirement would stop meaning anything the
// first time one of them had a small one.
//
// The ladder's ceiling is read from the observation rather than restated here, because
// "we could not tell" is only actionable if the reader knows how hard we looked -- and a
// second copy of that number, in a file edited for different reasons, would eventually make
// the sentence a lie. The probe cannot import a shared constant: it imports nothing, by
// construction (F-02). So the number travels with the measurement.
//
// -- STATE-010 HAS NO `fail` BRANCH, AND ITS ABSENCE IS A CONCLUSION RATHER THAN A GAP --
//
// If you have come here because you noticed that nothing in this file can fail STATE-010:
// that is deliberate, this paragraph is the argument, and the argument is written here rather
// than in a planning directory because you would not have found it there.
//
// STATE-010 obliges a host to accept a whole-attempt learner state payload of at least 4096
// encoded bytes. Under STATE-012 the whole-attempt total is every widget's payload TOGETHER
// WITH THE HOST'S OWN BOOKKEEPING, so the requirement is a claim about the host's store
// capacity C -- not about how much payload a widget can hand it.
//
// A widget-side probe cannot observe C. It observes only its own accepted and refused payload
// sizes, and those bound C - F, where F is the host's own framing. F is not on any channel the
// probe has: the host does not declare it, and ENVELOPE-007 puts no upper bound on a
// `widgetId` length, so F is not bounded from above by anything either. The consequence is an
// ASYMMETRY, and it is total:
//
//   The host ACCEPTED 4096 bytes  -> it carried a record of at least 4096 bytes. CONCLUSIVE.
//                                    F >= 0 can only make the record larger, never smaller.
//   The host REFUSED 4096 bytes   -> either C < 4096 (a real violation) or F is large enough
//                                    to explain it (perfectly conformant). NOT SEPARABLE.
//
// And "large enough" is not a demanding condition. A single byte of framing on a store of
// exactly 4096 -- the SCORM 1.2 `cmi.suspend_data` floor, the commonest store there is --
// already accounts for the refusal. So EVERY refusal at the floor is explicable by framing,
// and a `fail` branch here would be this tier asserting something it has no way to know.
//
// THE TIER THEREFORE GRADES STATE-010 pass-or-cantTell. Phase 05.5's Task 15 rule -- an
// assertion that has never been seen to fail is a function that returns `pass` -- is knowingly
// EXCEPTED for this one identifier, not overlooked. The rule is a good one and it is being
// paid for here: what it buys elsewhere is the guarantee that a verdict is falsifiable, and
// that guarantee is exactly what is unavailable. The honest move is to say so. The alternative
// considered and rejected was a capacity-declaration command in `grout-host.json`, which would
// have restored falsifiability by asking the host to state C -- rejected because a tier that
// grades a host on the host's own declaration of the thing under test has not measured it.
//
// THE `fail` THIS TIER USED TO PRODUCE WAS REAL BUT ACCIDENTAL, AND THAT IS WORTH KNOWING.
// `fixtures/wrong-host/` declares a 3000-character budget with no framing at all, and it IS a
// genuine STATE-010 violation. The old code caught it by luck: that fixture's F is zero, so
// its capacity and its acceptance boundary coincide, and the probe silently assumed every host
// was shaped the same way. The first CONFORMANT host the tier was pointed at -- this
// repository's own reference viewer, on a 4096-byte store with 67 bytes of framing -- was
// failed for obeying the requirement. A rule that holds only for hosts that store nothing of
// their own is not the rule; it is the fixture.
//
// If a later reader wants the `fail` back, the thing to change is not this file. It is to give
// the tier a channel to C that does not run through the host's own say-so.

import { cantTell, fail, pass } from '../assertions/support.js';

export const STATE_HOST_REQUIREMENTS = Object.freeze([
  'STATE-008',
  'STATE-009',
  'STATE-010',
  'STATE-011',
  'STATE-014',
  'STATE-015',
  'STATE-016',
  'STATE-017',
]);

// NO ENTRY FOR STATE-010, AND ITS ABSENCE IS LOAD BEARING. The sentence that stood here
// described the floor as an allowance for one widget's payload -- "the host refused a
// 4096-byte whole-attempt payload", offered as a violation -- which is the same defect the
// probe carried, restated in prose for an operator to read. STATE-010 has no failure sentence
// now because it has no failure branch; see this file's header for why.
/**
 * The floor STATE-010 names, in encoded bytes.
 *
 * Named once and read from here by both the verdict and its explanation, so the number an
 * operator is told is the number that was compared against. The probe cannot share it — it
 * imports nothing (F-02) — so the probe carries its own offer size in the measurement, and
 * this file quotes what the probe actually offered wherever the two could differ.
 */
const FLOOR_BYTES = 4096;

const WHEN_FAILED = Object.freeze({
  'STATE-011':
    'The host refused a payload for exceeding 4096 bytes even though its store accepts more. ' +
    'The floor is a floor, not a ceiling.',
  'STATE-014':
    'A write the host could not commit within the budget was not reported to the widget that ' +
    'attempted it. A widget that is never told cannot fall back, and the learner loses work ' +
    'silently.',
  'STATE-015':
    'The host reported success for a write it did not commit in full. Every later read is a ' +
    'lie the widget has no way to detect.',
  'STATE-016':
    'The host shortened a payload to make it fit. A truncated learner state is a corrupt one: ' +
    'discard-to-clean-start is the required fallback precisely so that nothing has to reason ' +
    'about half a payload.',
  'STATE-017':
    'The host committed part of a payload. A write that cannot be committed in full is not ' +
    'committed at all.',
});

function readSweeps(record) {
  const observation = (record.observations ?? []).find((o) => o.id === 'STATE-BUDGET-SWEEP');
  if (!observation) return null;
  try {
    return JSON.parse(observation.detail);
  } catch {
    return null;
  }
}

/**
 * What the probe offered at the floor, and what came back.
 *
 * Read the same way the sweep is read, for the same reason: it is a MEASUREMENT the probe
 * published, not a verdict it reached. A record from an older probe carries no such
 * observation and gets `null` here, which becomes a cantTell rather than anything else --
 * a renamed or dropped observation must not be able to quietly become a pass.
 *
 * @param {{observations?: object[]}} record
 * @returns {{offeredBytes: number, accepted: boolean|null, code: string|null}|null}
 */
function readFloorOffer(record) {
  const observation = (record.observations ?? []).find((o) => o.id === 'STATE-FLOOR-OFFER');
  if (!observation) return null;
  try {
    const parsed = JSON.parse(observation.detail);
    return parsed !== null && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * The largest payload the host was observed to carry, across both sweeps and the floor offer.
 *
 * This is the only quantity in the file that can DEMONSTRATE the floor, so it is derived from
 * every place a demonstration could come from rather than from the offer alone. A host with a
 * generous store refuses nothing on the ladder and would otherwise have to be graded on the
 * offer by itself.
 *
 * @param {object|null} sweeps
 * @param {object|null} floor
 * @returns {number} `0` when nothing was observed to be accepted.
 */
function largestAcceptedBytes(sweeps, floor) {
  const candidates = [0];
  for (const sweep of [sweeps?.ascii, sweeps?.wide]) {
    if (Number.isFinite(sweep?.lastAccepted?.bytes)) candidates.push(sweep.lastAccepted.bytes);
  }
  if (floor?.accepted === true && Number.isFinite(floor.offeredBytes)) {
    candidates.push(floor.offeredBytes);
  }
  return Math.max(...candidates);
}

/**
 * STATE-010, graded pass-or-cantTell. See this file's header for why there is no third case.
 *
 * @param {object} record
 * @returns {object} One result.
 */
function floorVerdict(record) {
  const floor = readFloorOffer(record);
  const sweeps = readSweeps(record);
  const carried = largestAcceptedBytes(sweeps, floor);

  if (carried >= FLOOR_BYTES) {
    return pass(
      'STATE-010',
      `The host carried a whole-attempt record of at least ${carried} encoded bytes, which ` +
        `is the ${FLOOR_BYTES}-byte floor or more. This direction is conclusive and the ` +
        `other is not: the host's own framing can only make the record it wrote LARGER than ` +
        `the payload it was handed, so no framing figure could take this back.`,
    );
  }

  if (floor === null) {
    return cantTell(
      'STATE-010',
      `The probe recorded no answer to its offer at the ${FLOOR_BYTES}-byte floor, and no ` +
        `sweep rung at or above it was accepted either, so nothing was observed that could ` +
        `demonstrate the floor.`,
    );
  }

  // REFUSED, OR NOT OFFERED AT ALL. Either way this is where the asymmetry bites.
  const shortfall = Math.max(0, FLOOR_BYTES - carried);
  const answered =
    floor.called === false
      ? 'writeState was not granted, so the offer was never made'
      : floor.threw
        ? `the host threw: ${floor.threw}`
        : `the host refused with code ${JSON.stringify(floor.code ?? null)}`;

  return cantTell(
    'STATE-010',
    `The host did not demonstrate the ${FLOOR_BYTES}-byte floor: offered ` +
      `${floor.offeredBytes ?? FLOOR_BYTES} encoded bytes as one widget's payload and ` +
      `${answered}. The largest payload it was observed to carry was ${carried} encoded ` +
      `bytes.

` +
      `THIS IS NOT A VIOLATION, AND THE TIER CANNOT MAKE IT ONE. STATE-010 is a claim about ` +
      `the host's whole-attempt store capacity, which under STATE-012 holds every widget's ` +
      `payload TOGETHER WITH THE HOST'S OWN FRAMING. This probe is a widget: it observes ` +
      `payload sizes, so it bounds capacity-minus-framing and never the capacity. The ` +
      `framing is not on any channel the probe has, and ENVELOPE-007 bounds no widgetId ` +
      `length, so it is not bounded from above either.

` +
      `A framing of ${shortfall} encoded bytes would place this host's acceptance boundary ` +
      `exactly at the largest payload it was seen to carry, and its store would then be a ` +
      `conformant one. So would far less: on a store of exactly ${FLOOR_BYTES} bytes — the ` +
      `SCORM 1.2 suspend-data floor — one byte of framing already accounts for this refusal. ` +
      `Reported as undetermined because every one of those hosts is conformant and this ` +
      `instrument cannot tell them from a host whose store is genuinely too small.`,
  );
}

function measurementVerdicts(record) {
  const sweeps = readSweeps(record);
  if (!sweeps || !sweeps.ascii || !sweeps.wide) {
    return [
      cantTell('STATE-008', 'The probe recorded no budget sweep, so no measurement was observed.'),
      cantTell('STATE-009', 'The probe recorded no budget sweep, so no measurement was observed.'),
    ];
  }
  const { ascii, wide, ceilingCharacters } = sweeps;
  if (ascii.refusedAtCharacters === null && wide.refusedAtCharacters === null) {
    const detail =
      `The host accepted every payload the probe sent, up to ${ceilingCharacters} characters ` +
      `in both a one-byte and a three-byte encoding. No refusal means no observable boundary, ` +
      `and no boundary means nothing was demonstrated about HOW this host measures. Reported ` +
      `as undetermined rather than as a pass: a generous store is not a measurement property, ` +
      `and it stops looking like one the first time a deployment has a small one.`;
    return [cantTell('STATE-008', detail), cantTell('STATE-009', detail)];
  }
  if (ascii.refusedAtCharacters === null || wide.refusedAtCharacters === null) {
    const detail =
      `Only one of the two sweeps found a boundary (one-byte: ${JSON.stringify(ascii)}, ` +
      `three-byte: ${JSON.stringify(wide)}). The comparison that separates a byte measurement ` +
      `from a character measurement needs both.`;
    return [cantTell('STATE-008', detail), cantTell('STATE-009', detail)];
  }

  // BOTH SWEEPS REFUSED. THE TEST IS INTERVAL CONSISTENCY, NOT A RATIO.
  //
  // Each sweep bounds the host's budget: it accepted the last rung and refused the next, so
  // under a given unit the budget lies in [lastAccepted, refused). Run that for both
  // encodings and only ONE unit can be consistent — a host measuring bytes produces two
  // byte-intervals that overlap and two character-intervals that cannot, and the reverse for
  // a host measuring characters.
  //
  // THIS REPLACED A RATIO COMPARISON THAT TIED, AND THE TIE PICKED THE WRONG ANSWER. On a
  // doubling ladder against a three-byte encoding, a byte-measuring host refuses the wide
  // sweep at half the character count and one-and-a-half times the byte count — so
  // |1.5 - 1| and |0.5 - 1| are both 0.5, the comparison fell through to "characters", and
  // the tier told a CORRECT host that it measured the wrong thing. Found by pointing the
  // tier at the reference viewer, which is the only reason it was found at all.
  //
  // WHEN BOTH UNITS ARE CONSISTENT THE ANSWER IS cantTell. That happens when the ladder is
  // too coarse to separate them, and it is an honest answer: the run did not establish how
  // this host measures. Reporting a pass there would be the tier guessing.
  const overlaps = (a, b) => Math.max(a[0], b[0]) < Math.min(a[1], b[1]);
  const byteInterval = (sweep) => [sweep.lastAccepted?.bytes ?? 0, sweep.refusedAtBytes];
  const charInterval = (sweep) => [sweep.lastAccepted?.characters ?? 0, sweep.refusedAtCharacters];

  const bytesConsistent = overlaps(byteInterval(ascii), byteInterval(wide));
  const charactersConsistent = overlaps(charInterval(ascii), charInterval(wide));

  const evidence =
    `one-byte encoding: accepted ${JSON.stringify(ascii.lastAccepted)}, refused ` +
    `${ascii.refusedAtBytes} bytes / ${ascii.refusedAtCharacters} characters. ` +
    `three-byte encoding: accepted ${JSON.stringify(wide.lastAccepted)}, refused ` +
    `${wide.refusedAtBytes} bytes / ${wide.refusedAtCharacters} characters.`;

  if (bytesConsistent && !charactersConsistent) {
    const detail =
      `The two sweeps bound one budget in BYTES and cannot be reconciled in characters, so ` +
      `the host measures the serialised payload rather than the string. ${evidence}`;
    return [pass('STATE-008', detail), pass('STATE-009', detail)];
  }
  if (charactersConsistent && !bytesConsistent) {
    const detail =
      `The two sweeps bound one budget in CHARACTERS and cannot be reconciled in bytes, so ` +
      `the host measures the string rather than the serialised payload. A host measuring ` +
      `characters accepts several times its own budget whenever content is not ASCII, and ` +
      `refuses conformant content whenever it is — and neither is visible to the widget, ` +
      `which is told only "budget". ${evidence}`;
    return [fail('STATE-008', detail), fail('STATE-009', detail)];
  }
  const detail =
    `The sweep could not separate the two measurements: ` +
    `${bytesConsistent ? 'both' : 'neither'} unit is consistent with the boundaries found. ` +
    `The ladder is too coarse here to tell a byte budget from a character one, and a verdict ` +
    `either way would be a guess. ${evidence}`;
  return [cantTell('STATE-008', detail), cantTell('STATE-009', detail)];
}

// Covers: STATE-008, STATE-009, STATE-010, STATE-011, STATE-014, STATE-015, STATE-016, STATE-017
/**
 * @param {{done: boolean, observations: object[]}} record
 * @returns {object[]} Eight results, in STATE_HOST_REQUIREMENTS order.
 */
export function assertHostStateBudget(record) {
  if (!record || record.done !== true) {
    return STATE_HOST_REQUIREMENTS.map((id) =>
      cantTell(id, 'The probe did not finish its sequence in the host page.'),
    );
  }
  const [state008, state009] = measurementVerdicts(record);
  const seen = new Map((record.observations ?? []).map((o) => [o.id, o]));

  // STATE-010 IS NOT IN THE LIST BELOW, AND THAT IS THE CORRECTION. That list maps an
  // observation's boolean straight onto a verdict, which is the right shape for the five
  // identifiers it still carries — each of those is something the probe genuinely observed —
  // and precisely the wrong shape for STATE-010, whose answer has to be derived from what was
  // accepted rather than read off what was refused. See this file's header.
  const state010 = floorVerdict(record);

  const direct = ['STATE-011', 'STATE-014', 'STATE-015', 'STATE-016', 'STATE-017'].map(
    (id) => {
      const observation = seen.get(id);
      if (!observation || observation.ok === null) {
        return cantTell(
          id,
          observation?.detail
            ? `${id} was not determined: ${observation.detail}`
            : `The probe made no observation for ${id}.`,
        );
      }
      return observation.ok
        ? pass(id, observation.detail)
        : fail(id, `${WHEN_FAILED[id]}\n\nObserved: ${observation.detail}`);
    },
  );
  // Spliced back into STATE_HOST_REQUIREMENTS order, which the covers join and every
  // consumer of the results file depend on.
  return [state008, state009, state010, ...direct];
}
