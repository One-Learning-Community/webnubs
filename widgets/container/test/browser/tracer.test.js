// One authored container, two children, one score — every layer, in one run.
//
// THIS FILE IS DELIBERATELY NOT SIX FILES. Each layer on the path has a plausible unit test
// that would pass while the path was broken: a plan that computes a slot list nobody mounts,
// a ledger that computes a mean nobody pushes, an element that renders a percent nobody
// sends. The two failures this slice exists to catch are joins rather than layers —
// attribution across the box nesting, and where a child's mount surface lives — and a join
// is not visible from either side of it.
//
// So there is one `describe` and its name carries the `container-tracer-end-to-end` selector
// `test-selectors.json` registered before any of this existed. What it asserts, in order, is
// the sentence the plan was written to prove: the host reads the slot list from the
// container's own envelope entry, instantiates both children, assigns each to its named slot,
// one child emits `result.scored`, the host computes the aggregate under `mean` and pushes it
// to the container as a property, and the container renders a number it did not compute and
// cannot compute.

import { afterEach, describe, expect, it } from 'vitest';

import {
  allInside,
  boot,
  containerElement,
  containerEnvelope,
  inside,
  leafElements,
  settle,
  stackOf,
  teardown,
} from './fixture.js';

afterEach(teardown);

/** The rendered readout, or `null` when the container rendered none at all. */
const readout = (container) => {
  const node = inside(container, '.score');
  return node === null ? null : node.textContent.replace(/\s+/g, ' ').trim();
};

describe('container-tracer-end-to-end', () => {
  it('container-tracer-end-to-end runs the whole path: slots the host filled, a mean the host computed', async () => {
    const { root, stats } = await boot(containerEnvelope());

    // ── THE BLOB PROBE ACTUALLY RAN. Asserted rather than assumed, because a page that
    // cannot import verified bytes returns from `boot` having mounted nothing, and every
    // assertion below would then be failing for a reason that has nothing to do with
    // containers. ──
    expect(stats.blobImport).toBe(true);

    // ── THE HOST INSTANTIATED THREE WIDGETS FROM AN ENVELOPE THAT NAMES ONE MOUNT POINT.
    // `widgets` counts the envelope's entries; `mounted` counts the elements that reached
    // `ready`. Two of the three were reached only through the container's slot list. ──
    expect(stats.widgets).toBe(3);
    expect(stats.mounted).toBe(3);
    expect(stats.refused).toBe(0);

    // ── ONE TOP-LEVEL MOUNT BOX, NOT THREE. The children were subtracted from the page's own
    // stack by `container-plan.js`, and nothing in the envelope marked them as claimed. ──
    expect(stackOf(root).querySelectorAll(':scope > .wn-mount')).toHaveLength(1);

    const container = containerElement(root);
    expect(container).toBeDefined();

    // ── THE CONTAINER RENDERS ONE NAMED SLOT PER AUTHORED SLOT, IN THE AUTHORED ORDER, AND
    // NOTHING THAT COULD BECOME AN ELEMENT (UI-SPEC CS-1). ──
    expect(allInside(container, 'slot').map((slot) => slot.name)).toEqual(['intro', 'finale']);

    // ── THE SLOT LIST IT RECEIVED CARRIES NO CHILD IDENTITY (CONTAINER-024). The container
    // is told where the places are and what they are called, and never who is in them. ──
    expect(container.slots.map((place) => Object.keys(place).sort())).toEqual([
      ['label', 'slotId'],
      ['label', 'slotId'],
    ]);

    // ── BOTH CHILDREN ARE ON THE PAGE, IN THE CONTAINER'S LIGHT DOM, EACH IN ITS OWN
    // HOST-OWNED MOUNT BOX CARRYING THE SLOT THE HOST ASSIGNED. The assignment is an act the
    // host performed on a node the host owns, which is what leaves CONTAINER-005,
    // CONTAINER-017 and CONTAINER-024 satisfied by there being no container code at all. ──
    const leaves = leafElements(root);
    expect(leaves).toHaveLength(2);
    expect(leaves.map((leaf) => leaf.parentElement.getAttribute('slot'))).toEqual([
      'intro',
      'finale',
    ]);
    for (const leaf of leaves) {
      expect(leaf.parentElement.parentElement).toBe(container);
      expect(leaf.parentElement.classList.contains('wn-mount')).toBe(true);
    }

    // ── AND BOTH CHILDREN FOUND THE HOST. A child whose discovery went unanswered would have
    // no `recordEvent` to call, so every aggregate assertion below would be about a widget
    // that never spoke. ──
    for (const leaf of leaves) {
      expect(leaf.discovered.answered).toBe(true);
      expect(leaf.discovered.version).toBe('0.10.0-draft');
    }

    // ── BEFORE ANY SCORE, THE READOUT IS ABSENT FROM THE DOM ENTIRELY (CONTAINER-014,
    // UI-SPEC AG-3). Not `0%`, not an em dash, not an empty box holding its space — no node.
    // Asserted twice: by selector, and by the container's whole rendered text, so a readout
    // rendered under some other class name is not a pass. ──
    expect(readout(container)).toBeNull();
    expect(container.renderRoot.textContent).not.toContain('%');
    expect(container.aggregate).toEqual({ state: 'absent' });
    expect(Object.keys(container.aggregate)).toEqual(['state']);

    // ── ONE CHILD SCORES. The event goes out through the granted `recordEvent`, reaches the
    // host's sink with the context the host derived beside it, and the host recomputes. ──
    leaves[0].score(0.25);
    await settle();

    expect(readout(container)).toBe('Score so far 25%');

    // ── THE SECOND CHILD SCORES, AND NOW THE NUMBER IS ONE NEITHER CHILD REPORTED. 0.25 and
    // 1 have a mean of 0.625, which renders as 63%. That is the assertion that distinguishes
    // an aggregate from a pass-through: no child emitted 63, no child could have computed it,
    // and the container has no arithmetic with which to have derived it. ──
    leaves[1].score(1);
    await settle();

    expect(readout(container)).toBe('Score so far 63%');
    expect(container.aggregate.state).toBe('scored');
    expect(container.aggregate.value).toBe(0.625);

    // ── THE PUSHED ARM CARRIES EXACTLY ONE NUMERIC MEMBER, AND IT IS UNROUNDED ──
    //
    // 0.625 travels; 63 does not. UI-SPEC AG-4's away-from-the-boundary rule needs to know
    // whether a value was strictly above 0, which rounding destroys, so the rounding is the
    // readout's and the number the host sends is the number the host computed. A second
    // pre-rounded key here would be two representations of one fact travelling together.
    expect(Object.keys(container.aggregate).sort()).toEqual(['state', 'value']);
  });

  it('container-tracer-end-to-end recomputes on result.scored and on result.unscored, and on nothing else', async () => {
    // CONTAINER-013's trigger set asserted as a SET, through the whole stack. A ledger that
    // recomputed on any recorded event would satisfy every assertion in the case above and
    // would still be wrong.
    //
    // ── THE SET IS NOW TWO, AND THIS CASE IS BUILT SO THAT THE SECOND MEMBER CHANGES A
    // ── NUMBER ON SCREEN ──
    //
    // A minor of `09-container.md` amended CONTAINER-013 to name "every `result.scored` and
    // every `result.unscored` event", and added §4.4's CONTAINER-031: a child that emitted
    // `result.unscored` "**MUST** be excluded from its container's aggregate score, under every
    // aggregation policy and under both unattempted-child policies".
    //
    // THE ENVELOPE OVERRIDES THE UNATTEMPTED POLICY TO `count-as-zero` FOR EXACTLY THAT
    // REASON. Under this file's default of `exclude-from-denominator` an ungradable child was
    // already outside the denominator, so the case would read identically against the
    // pre-amendment host and prove nothing. Under `count-as-zero` the old host gave that child
    // a 0 and reported 50%; this one excludes it and reports 100%. The difference is the
    // requirement, and it is visible in rendered text at the end of the path.
    const { root } = await boot(containerEnvelope({ unattemptedChildPolicy: 'count-as-zero' }));
    const container = containerElement(root);
    const leaves = leafElements(root);

    // The first child's attempt is over and no number for it is derivable. The host recomputes
    // — and CONTAINER-014 still answers, because no child has emitted a SCORED event. §4.4
    // says so for this case in as many words.
    leaves[0].unscored();
    await settle();
    expect(readout(container)).toBeNull();
    expect(container.aggregate).toEqual({ state: 'absent' });

    // The second child scores 1. The ungradable child is out of the denominator rather than in
    // it at 0, so the mean is over one participant. `Score so far 50%` here would be the
    // conflation TELEMETRY-037 refuses one layer down, arriving at the aggregation step.
    leaves[1].score(1);
    await settle();
    expect(readout(container)).toBe('Score so far 100%');
    expect(container.aggregate.value).toBe(1);

    // And a verb outside the set moves nothing. `progress.changed` is a real member of
    // TELEMETRY-001's enumeration rather than an invented string, so this asserts the trigger
    // set is a set of two and not a match on everything the sink is handed.
    leaves[1].services.recordEvent({ verb: 'progress.changed', payload: { ratio: 0.5 } });
    await settle();
    expect(readout(container)).toBe('Score so far 100%');
  });

  it('container-tracer-end-to-end keeps the most recent score per child and never merges two', async () => {
    // TELEMETRY-026 makes the most recent scored event within one attempt authoritative for
    // that widget and TELEMETRY-027 forbids merging two payloads. A ledger that accumulated
    // rather than replaced would read 0.5 + 1 over one child and report a number above the
    // scale; one that kept the first would never move.
    const { root } = await boot(containerEnvelope());
    const container = containerElement(root);
    const leaves = leafElements(root);

    leaves[0].score(1);
    await settle();
    expect(readout(container)).toBe('Score so far 100%');

    leaves[0].score(0);
    await settle();

    // Exactly zero, and it renders `0%` rather than nothing — which is the other half of
    // CONTAINER-015. Absence renders no node at all; a scored zero is a number a learner is
    // entitled to read, and the two are distinguishable on screen.
    expect(readout(container)).toBe('Score so far 0%');
    expect(container.aggregate.state).toBe('scored');
  });

  it('container-tracer-end-to-end counts an unattempted child in the denominator when the policy says so', async () => {
    // The two CONTAINER-012 policies give different answers to the same events, which is the
    // only way to show that the policy on the envelope is read rather than defaulted.
    // `exclude-from-denominator` above made one child scoring 0.25 read 25%; `count-as-zero`
    // makes the same event read 13% — 0.25 over two children is 0.125, which rounds to 13.
    const { root } = await boot(
      containerEnvelope({ unattemptedChildPolicy: 'count-as-zero' }),
    );
    const container = containerElement(root);
    const leaves = leafElements(root);

    expect(readout(container)).toBeNull();

    leaves[0].score(0.25);
    await settle();

    expect(readout(container)).toBe('Score so far 13%');
  });
});
