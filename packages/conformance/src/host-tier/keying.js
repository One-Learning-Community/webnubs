// The learner-state key, and the record an operator can retrieve afterwards.
//
// One observation, two verdicts. The probe mounts under two content instances carrying the
// SAME widget identifier, writes a distinct marker from each, and reads back. A host keying
// by the tuple hands each page its own marker; a host keying by widgetId alone hands the
// second page the first page's.
//
// WHY THIS IS WORTH A PAGE EACH. Nothing cheaper shows it. A single instance cannot
// distinguish the two keys, and a host's own tests almost never mount one widgetId twice --
// which is why this defect survives into production and arrives as a learner seeing answers
// they gave somewhere else.
//
// ── ENVELOPE-013 IS NOT GRADED HERE, AND THIS IS THE ARGUMENT RATHER THAN A DEFERRAL ──
//
// If you have come here because you noticed that this rig looks like it already asks
// ENVELOPE-013's question: that is the belief `05.6-GRADABILITY.md` recorded, it is wrong,
// and reading the probe is what showed it. This is a CORRECTED CLAIM, not a convenient
// omission. It is held to `state.js`'s standard for arguing an unfalsifiable requirement at
// the site, in that file's four moves.
//
// THE PREMISE. ENVELOPE-013 obliges a host that has an enclosing attempt, session or
// placement context of its own to take the content-instance component of the state key from
// THAT context, rather than from the envelope's `contentInstanceId`. It is a claim about
// WHICH OF TWO AVAILABLE SOURCES a host used. It is not a claim about the key being
// distinct per content instance — that is ENVELOPE-011 and -012, which this file does grade,
// and the resemblance is the trap.
//
// WHAT THE TIER CAN AND CANNOT OBSERVE. The rig observes exactly one JSON blob, under the
// `ENVELOPE-KEYING-READBACK` observation, carrying `priorRead`, `written` and `readBack`.
// Nothing in it reports where the content-instance component came from; a key's PROVENANCE
// is not a thing a read-back can carry. The reference page derives the content instance from
// the case name -- `apps/viewer-harness/src/host-conformance.js:83` builds
// `contentInstanceId` as `grout-host-conformance-${caseName}` -- so the two page cases this
// file drives vary the envelope's `contentInstanceId` AND the enclosing attempt context
// TOGETHER. A host that took the component from either source produces observations that are
// identical, member for member. Separating them needs a THIRD arrangement: the same
// `contentInstanceId` under a different attempt context, or the reverse. That is a probe
// change AND at least one new `pageUrl` case.
//
// WHY THE ALTERNATIVE WAS REJECTED. A new `pageUrl` case is a BROWSER case, and criterion 4
// scopes this tranche to the offline adapter channel because the WebKit trigger stands at
// roughly eleven more tests of any shape — a wall measured, not estimated, before any 05.6
// work began. It is also a new row in the `init` README's case list, which
// `test/host-cli-contract.test.js:56-63` pins. Taking ENVELOPE-013 would have cost the one
// thing the whole tranche was shaped to avoid spending, for one identifier.
//
// WHAT WOULD HAVE TO CHANGE TO GET THE `fail` BACK. A probe that reports the PROVENANCE of
// the content-instance component of the key -- which source it read -- together with a page
// case that varies the enclosing attempt context while holding `contentInstanceId` fixed.
// That is the third tranche's work, alongside the band-C requirements that also need a
// rendered page.
//
// ENVELOPE-013 therefore stays OUT of `KEYING_REQUIREMENTS` and out of
// `HOST_EMITTABLE_REQUIREMENTS`: an identifier no branch can return would put a permanent
// cantTell in every results file and call it coverage. It keeps its `spec/coverage.json`
// entry, with a citation pointing here. The entry is the report; this is the reasoning.

import { cantTell, fail, pass } from '../assertions/support.js';
import { callAdapter } from './adapter.js';

/**
 * ENVELOPE-013 IS ABSENT FROM THIS LIST AND ITS ABSENCE IS A CONCLUSION, NOT A GAP.
 * It sits between these two in the specification and asks a different question — which of
 * two available sources a host took the content-instance component from, rather than
 * whether the component is present. See this file's header for the argument and for what
 * would have to change to get the `fail` back.
 */
export const KEYING_REQUIREMENTS = Object.freeze(['ENVELOPE-011', 'ENVELOPE-012']);

/**
 * STATE-007 IS ABSENT FROM THIS LIST AND ITS ABSENCE IS A CONCLUSION, NOT A GAP.
 *
 * It was IN this list until the 05.6 review read the call site, and what it found is the
 * arrangement `index.js` forbids in its own words: an identifier no branch can return, sitting
 * inside the map the coverage gate believes, which "would put a permanent cantTell in every
 * results file and call it coverage." Twelve identifiers were already out of that map for
 * exactly this reason, each argued at its site. This is the thirteenth, and it was inside. Its
 * removal is a CORRECTED CLAIM rather than a convenient omission, and it is held to
 * `state.js`'s standard for arguing an unfalsifiable requirement at the site, in that file's
 * four moves.
 *
 * WHAT THE TIER CAN AND CANNOT OBSERVE. `assertOperatorRecord` grades whether the operator log
 * HOLDS a record of an event THIS RUN PRODUCED -- that is what `priorRun` is for, so the
 * assertion never asks the log for a record of something that never happened. A failed write it
 * can observe: `runHostSuite` derives `writeFailed` from the STATE-014 results the state-budget
 * page produced, so STATE-018 has all three verdicts available to it. A state DISCARD it cannot
 * observe at all. `discardReported` was supplied as a literal `false` at the one call site;
 * nothing in this tier makes a widget discard its learner state, and no page case reports a
 * discard, so there was no derivation to make. `verdictFor`'s `if (!happened)` branch was
 * therefore the ONLY branch STATE-007 could ever take, in every run, against every host,
 * conformant or not.
 *
 * WHY THE ALTERNATIVE WAS REJECTED HERE. The alternative is to make a discard observable, which
 * means the in-page probe reporting one: a probe change and at least one more page case. A page
 * case is a BROWSER case, and phase 05.6 criterion 4 scopes this tranche to the offline adapter
 * channel because the WebKit trigger stands at roughly eleven more tests of any shape -- a wall
 * measured, not estimated, before any 05.6 work began. This change is a defect closure, and
 * spending the one budget the tranche was shaped to protect is not what a defect closure is for.
 *
 * WHAT WOULD HAVE TO CHANGE TO GET THE `fail` BACK. `runHostSuite` deriving `discardReported`
 * from the results the way it already derives `writeFailed` from STATE-014 -- which needs a
 * probe that makes a widget discard learner state and reports the discard, so that there is a
 * STATE-006 observation to derive from. Nothing on the host's side has to move: the
 * operator-log request below still asks for `state-discard` records, so a host that already
 * writes them is graded the day the probe lands. On that day this identifier returns to this
 * list and leaves `spec/coverage.json` in the same change, and `notYetAssertedCeiling` comes
 * back down by one.
 *
 * STATE-007 therefore keeps its `spec/coverage.json` register entry, with a citation pointing
 * here. The entry is the report; this is the reasoning.
 */
export const OPERATOR_REQUIREMENTS = Object.freeze(['STATE-018']);

function readBack(record) {
  const observation = (record?.observations ?? []).find((o) => o.id === 'ENVELOPE-KEYING-READBACK');
  if (!observation) return null;
  try {
    return JSON.parse(observation.detail);
  } catch {
    return null;
  }
}

// Covers: ENVELOPE-011, ENVELOPE-012
/**
 * @param {object} first The record from the first content instance.
 * @param {object} second The record from the second, carrying the SAME widgetId.
 * @returns {object[]} Two results, in KEYING_REQUIREMENTS order.
 */
export function assertHostStateKeying(first, second) {
  const a = first?.done === true ? readBack(first) : null;
  const b = second?.done === true ? readBack(second) : null;
  if (a === null || b === null) {
    return KEYING_REQUIREMENTS.map((id) =>
      cantTell(
        id,
        'Both content instances have to reach the probe for this comparison, and at least ' +
          'one did not. Nothing here is a statement about the host state key.',
      ),
    );
  }

  // THE PRIOR READ IS THE EVIDENCE, NOT THE READ-BACK. The probe reads before it writes,
  // because a host keying by widgetId alone hands the second instance whatever the first
  // stored -- and writing first would overwrite that evidence with our own value and read it
  // straight back, which is precisely what a CORRECT host also does. The post-write read is
  // kept in the detail so a reader can see the whole exchange, but it cannot discriminate.
  const bleed = b.priorRead?.marker === a.written.marker && a.written.marker !== b.written.marker;
  if (bleed) {
    const detail =
      `Before writing anything, the second content instance read ${JSON.stringify(b.priorRead)} ` +
      `-- the FIRST instance's value, under the same widgetId. ` +
      `The host is keying learner state by the widget identifier alone. A learner opening ` +
      `two pieces of content that share a widget sees the answers they gave in the other one, ` +
      `and nothing in the widget can detect it or refuse.`;
    return [fail('ENVELOPE-011', detail), fail('ENVELOPE-012', detail)];
  }
  const detail =
    `The second content instance did not see the first instance's value before writing its ` +
    `own (it read ${JSON.stringify(b.priorRead)}), and each read back what it wrote ` +
    `(${JSON.stringify(a.readBack)} and ${JSON.stringify(b.readBack)}) under one shared ` +
    `widgetId. The key carries the content-instance component.`;
  return [pass('ENVELOPE-011', detail), pass('ENVELOPE-012', detail)];
}

// Covers: STATE-018
/**
 * The requirement is about what an OPERATOR can retrieve afterwards, which no probe inside a
 * page can see. The descriptor's optional `operatorLog` command is the only route, and a host
 * that exposes none gets cantTell -- a host is not failed for lacking a hook this tier
 * invented, only for having one and not writing to it.
 *
 * `priorRun` names what the run actually produced, so the assertion never asks the log to
 * hold a record of something that never happened. STATE-007 is not graded here and the reason
 * is above `OPERATOR_REQUIREMENTS`: no run produces a state discard, so nothing but the
 * `!happened` branch was ever reachable for it.
 *
 * @param {object|null} command
 * @param {{writeFailed: boolean}} priorRun
 * @returns {Promise<object[]>} One result, in OPERATOR_REQUIREMENTS order.
 */
export async function assertOperatorRecord(command, priorRun) {
  if (command === null) {
    return OPERATOR_REQUIREMENTS.map((id) =>
      cantTell(
        id,
        'The host descriptor declares no "operatorLog" command. STATE-018 is an obligation ' +
          'to make something retrievable by an operator, which nothing inside the page can ' +
          'observe. A host without this hook is not graded here and is not failed.',
      ),
    );
  }
  const answer = await callAdapter(command, { want: ['state-discard', 'state-write-failed'] });
  if (!answer.ok) {
    return OPERATOR_REQUIREMENTS.map((id) =>
      cantTell(
        id,
        `The operator-log adapter did not answer (${answer.fault}).\n\n${answer.detail}`,
      ),
    );
  }
  const records = Array.isArray(answer.response.records) ? answer.response.records : [];
  const holds = (kind) => records.some((entry) => entry && entry.kind === kind);

  const verdictFor = (id, kind, happened, why) => {
    if (!happened) {
      return cantTell(
        id,
        `This run produced no ${kind}, so there is nothing the log could be asked to hold.`,
      );
    }
    return holds(kind)
      ? pass(id, `The operator log holds a ${kind} record from this run.`)
      : fail(id, why);
  };

  return [
    verdictFor(
      'STATE-018',
      'state-write-failed',
      priorRun.writeFailed,
      'A learner-state write failed during this run and the operator log holds no record of ' +
        'it. STATE-014 already requires telling the widget; STATE-018 is the separate ' +
        'obligation to surface it where a human can see it, because a widget fallback is ' +
        'invisible from outside and the learner work is gone either way.',
    ),
  ];
}
