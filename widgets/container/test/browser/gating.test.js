// Gating, as the container sees it — and the four rules that make "as the container sees it"
// a boundary rather than a phrase.
//
// ── WHY THE AVAILABILITY MAP IS PUSHED DIRECTLY ONTO THE ELEMENT HERE ──
//
// `./fixture.js` boots a REAL viewer, and everything in `tracer.test.js` goes through it for
// the reason that file states: a fixture that computed the mean itself would be a fixture
// asserting the fixture. This file departs from that deliberately and narrowly. The claims
// below are about WHAT THE CONTAINER DOES WITH A MAP IT WAS HANDED — that navigation ignores
// it, that the surface renders one word from it and nothing else, that a step which becomes
// unavailable while current stays put. None of those is a claim about the host's evaluator,
// which is `packages/viewer/src/gating.js` and has its own
// tests. Driving them through a host that also has to be built to make them run would make
// this file fail for reasons that have nothing to do with the container, and would assert the
// widget-facing contract only where the two happened to agree.
//
// THE PROPERTY NAME IS PART OF THE CONTRACT AND IS ASSERTED HERE AS SUCH. `slotAvailability`
// is what a third-party container implementer has to match, and a property name invented in
// passing is a contract nobody wrote down. The host's evaluator names the same three properties from
// the host's side; if the two ever disagree, this file is where it shows up as a red test
// rather than as a container that silently never locks anything.

import { afterEach, describe, expect, it } from 'vitest';

import {
  allInside,
  boot,
  containerElement,
  containerEnvelope,
  inside,
  settle,
  teardown,
} from './fixture.js';

afterEach(teardown);

/** The status line's whole visible text, whitespace-normalised. */
const status = (container) => inside(container, '.step-status').textContent.replace(/\s+/g, ' ').trim();

/** The `Locked` marker, or `null` when the container rendered none. */
const lockedMarker = (container) => inside(container, '.step-locked');

/** The two step controls, in rendered order. */
const controls = (container) => allInside(container, '.step-control');

/** The step wrapper the container is currently showing. */
const visibleSteps = (container) =>
  allInside(container, '.step').filter((pane) => !pane.classList.contains('is-hidden'));

/**
 * Push a per-slot availability map and let the re-render land.
 *
 * @param {any} container
 * @param {Record<string, boolean>} map
 * @returns {Promise<void>}
 */
async function pushAvailability(container, map) {
  container.slotAvailability = map;
  await settle();
}

describe('container-locked-marker', () => {
  it('container-locked-marker renders the lock as text and says nothing else about gating (GT-4)', async () => {
    const { root } = await boot(containerEnvelope());
    const container = containerElement(root);

    // ── AN UNGATED STEP RENDERS NO MARKER AT ALL. Asserted first so the positive case below
    // cannot be passing because the marker is always there. ──
    expect(lockedMarker(container)).toBeNull();
    expect(status(container)).toBe('Step 1 of 2');

    await pushAvailability(container, { intro: false, finale: true });

    // ── THE MARKER IS A WORD, IN THE STATUS LINE, BESIDE THE POSITION. Not a hue, not a
    // filled dot, not an icon, and not an attribute on something else — which is WCAG 1.4.1
    // held to: removing every colour from this container must leave the lock state readable. ──
    expect(lockedMarker(container)).not.toBeNull();
    expect(status(container)).toBe('Step 1 of 2 Locked');
  });

  it('container-locked-marker renders NO condition, sibling, aspect or reason (GT-3)', async () => {
    // The leak CONTAINER-019's rationale calls "worse than the direct element access
    // CONTAINER-017 forbids — worse because it is sanctioned". The container's whole rendered
    // text is searched rather than one element, so a reason rendered somewhere else in the
    // chrome is not a pass.
    const { root } = await boot(containerEnvelope());
    const container = containerElement(root);

    // A MANUFACTURED COUNTEREXAMPLE. The host is specified to push booleans and nothing else;
    // this pushes a payload of the shape a well-meaning host would send if it wanted to be
    // helpful, and the container must render nothing from it. The map's VALUES are the smuggle
    // vector, so an object here is not a boolean and therefore not `false` — which is the
    // reading that makes the step available, and is the right direction to fail in.
    await pushAvailability(container, {
      intro: { available: false, reason: 'Answer the warm up first', awaiting: 'child-beta', aspect: 'complete' },
      finale: true,
    });

    const rendered = container.renderRoot.textContent;
    for (const leak of ['Answer the warm up first', 'child-beta', 'complete', 'available']) {
      expect(rendered).not.toContain(leak);
    }
  });

  it('container-locked-marker leaves every step reachable in authored order (GT-1)', async () => {
    // `CONTAINER-021`'s rationale has the host tell a child it is gated "so it can announce the
    // state", and a child the learner can never reach announces to nobody. A container that
    // refused to navigate into a locked step would have replaced the child's announcement with
    // its own silence.
    const { root } = await boot(containerEnvelope());
    const container = containerElement(root);

    await pushAvailability(container, { intro: true, finale: false });
    expect(status(container)).toBe('Step 1 of 2');

    const [previous, next] = controls(container);
    expect(previous.textContent.trim()).toBe('Previous step');
    expect(next.textContent.trim()).toBe('Next step');

    next.click();
    await settle();

    // THE MOVE HAPPENED, INTO THE UNAVAILABLE STEP, and the lock is rendered there.
    expect(status(container)).toBe('Step 2 of 2 Locked');
    expect(visibleSteps(container)).toHaveLength(1);
  });

  it('container-locked-marker keeps a step that becomes unavailable while current (GT-5)', async () => {
    // The container never moves a learner off a step. Doing so would discard their focus and
    // their place mid-answer, on a state change they did not cause.
    const { root } = await boot(containerEnvelope());
    const container = containerElement(root);

    const [, next] = controls(container);
    next.click();
    await settle();
    expect(status(container)).toBe('Step 2 of 2');

    await pushAvailability(container, { intro: true, finale: false });

    expect(status(container)).toBe('Step 2 of 2 Locked');
    expect(visibleSteps(container)).toHaveLength(1);
    expect(inside(container, '.step-heading').textContent.trim()).toBe('The real question');
  });

  it('container-locked-marker treats an absent entry as available, never as closed', async () => {
    // Absence of a gate is not a closed gate. The host's evaluator is specified to return an
    // entry for every slot including ungated ones, so this should not arise — and the direction
    // to fail in when it does is the one that does not lock a learner out of content nobody
    // gated, with a `Locked` marker and no way to find out why.
    const { root } = await boot(containerEnvelope());
    const container = containerElement(root);

    await pushAvailability(container, { finale: false });
    expect(lockedMarker(container)).toBeNull();

    await pushAvailability(container, Object.create(null));
    expect(lockedMarker(container)).toBeNull();

    await pushAvailability(container, 'not a map');
    expect(lockedMarker(container)).toBeNull();
  });

  it('container-locked-marker reads the map as own data and not through the prototype chain', async () => {
    // The keys are AUTHORED slot identifiers, so the map is indexed with a string an author
    // typed. A container that indexed it directly would resolve `constructor` and `toString` to
    // inherited members — and a slot innocently named `constructor` would read a function,
    // which is not `false`, so the practical failure here is subtler than a crash: it is a
    // container whose locking silently depends on what an author called a slot.
    const { root } = await boot(
      containerEnvelope({
        slots: [
          { slotId: 'constructor', childWidgetId: 'child-alpha', label: 'Warm up' },
          { slotId: '__proto__', childWidgetId: 'child-beta', label: 'The real question' },
        ],
      }),
    );
    const container = containerElement(root);

    expect(lockedMarker(container)).toBeNull();

    await pushAvailability(container, { constructor: false });
    expect(lockedMarker(container)).not.toBeNull();
    expect(status(container)).toBe('Step 1 of 2 Locked');
  });
});

describe('container-step-sequencing', () => {
  it('container-step-sequencing renders the Empty state and no chrome band at zero slots', async () => {
    const { root } = await boot(containerEnvelope({ slots: [] }));
    const container = containerElement(root);

    // THE NOTICE REPLACES THE WHOLE LAYOUT. No chrome band around nothing, and no controls over
    // an empty box — asserted as the ABSENCE of each rather than only as the presence of the
    // notice, because a notice rendered above a band is still a band.
    expect(inside(container, '.notice')).not.toBeNull();
    expect(inside(container, '.notice-heading').textContent.trim()).toBe(
      'This activity has no steps',
    );
    expect(inside(container, '.band')).toBeNull();
    expect(controls(container)).toHaveLength(0);
    expect(allInside(container, 'slot')).toHaveLength(0);
  });

  it('container-step-sequencing renders neither control at total === 1, and still says Step 1 of 1', async () => {
    const { root } = await boot(
      containerEnvelope({
        slots: [{ slotId: 'only', childWidgetId: 'child-alpha', label: 'The only question' }],
      }),
    );
    const container = containerElement(root);

    // SQ-5. A one-step container has no ends, so it has nothing for a control to refuse at —
    // and two controls that can never do anything in either direction are chrome that
    // misdescribes what the widget does. Nothing about the position is concealed.
    expect(controls(container)).toHaveLength(0);
    expect(status(container)).toBe('Step 1 of 1');
    expect(visibleSteps(container)).toHaveLength(1);
  });

  it('container-step-sequencing renders both controls at every step of a sequence, never disabled', async () => {
    const { root } = await boot(
      containerEnvelope({
        slots: [
          { slotId: 'one', childWidgetId: 'child-alpha', label: 'First' },
          { slotId: 'two', childWidgetId: 'child-beta', label: 'Second' },
        ],
      }),
    );
    const container = containerElement(root);

    // SQ-3 and SQ-4, asserted at BOTH extremities rather than at one. The `disabled` property
    // is read on the live elements, so a control greyed out by a later stylesheet edit fails
    // here even though the source scan for the word would still pass.
    for (const step of [0, 1]) {
      if (step === 1) {
        controls(container)[1].click();
        await settle();
      }
      const [previous, next] = controls(container);
      expect(previous.disabled).toBe(false);
      expect(next.disabled).toBe(false);
      expect(previous.hasAttribute('disabled')).toBe(false);
      expect(next.hasAttribute('disabled')).toBe(false);
    }
  });

  it('container-step-sequencing refuses at both ends without changing the step', async () => {
    const { root } = await boot(containerEnvelope());
    const container = containerElement(root);

    // AT STEP 1, `Previous step` REFUSES. The step does not change and nothing wraps round to
    // the end — a control that moves backward and arrives at the last step is a control whose
    // name is false.
    controls(container)[0].click();
    await settle();
    expect(status(container)).toBe('Step 1 of 2');

    controls(container)[1].click();
    await settle();
    expect(status(container)).toBe('Step 2 of 2');

    // AT STEP `total`, `Next step` REFUSES, on the same terms.
    controls(container)[1].click();
    await settle();
    expect(status(container)).toBe('Step 2 of 2');
  });

  it('container-step-sequencing moves exactly one visible slot, never two and never none', async () => {
    // The adjacency claim, asserted as an INVARIANT across the move rather than as two
    // snapshots. A render that showed both panes for one frame, or neither, would satisfy a
    // pair of before/after assertions and would still be the defect.
    const { root } = await boot(containerEnvelope());
    const container = containerElement(root);

    const panes = allInside(container, '.step');
    expect(panes).toHaveLength(2);
    expect(visibleSteps(container)).toEqual([panes[0]]);

    controls(container)[1].click();
    await settle();

    expect(allInside(container, '.step')).toHaveLength(2);
    expect(visibleSteps(container)).toHaveLength(1);
    expect(visibleSteps(container)[0].querySelector('slot').name).toBe('finale');

    controls(container)[0].click();
    await settle();

    expect(visibleSteps(container)).toHaveLength(1);
    expect(visibleSteps(container)[0].querySelector('slot').name).toBe('intro');
  });

  it('container-step-sequencing takes the authored order and never re-derives it (SL-3)', async () => {
    // The order is the pushed list's order. Not sorted, not document order of what mounted, and
    // not a count of assigned children — which would be `assignedElements` and is the
    // CONTAINER-017 violation this package is arranged to make unreachable. The slot ids here
    // are in reverse alphabetical order against their labels, so a sort on either would show up.
    const { root } = await boot(
      containerEnvelope({
        slots: [
          { slotId: 'zeta', childWidgetId: 'child-alpha', label: 'Alpha' },
          { slotId: 'alpha', childWidgetId: 'child-beta', label: 'Zeta' },
        ],
      }),
    );
    const container = containerElement(root);

    expect(allInside(container, 'slot').map((slot) => slot.name)).toEqual(['zeta', 'alpha']);
    expect(inside(container, '.step-heading').textContent.trim()).toBe('Alpha');
  });

  it('container-step-sequencing falls back to the position when a slot has no authored label (CW-2)', async () => {
    // Never blank, never the child's resolved tag name — MODULE-019 forbids anything depending
    // on it and it means nothing to a learner — and never a label read off the child, which
    // CONTAINER-017 forbids outright and which is the most likely violation in this package.
    const { root } = await boot(
      containerEnvelope({
        slots: [
          { slotId: 'one', childWidgetId: 'child-alpha' },
          { slotId: 'two', childWidgetId: 'child-beta', label: 'The real question' },
        ],
      }),
    );
    const container = containerElement(root);

    expect(inside(container, '.step-heading').textContent.trim()).toBe('Step 1 of 2');

    controls(container)[1].click();
    await settle();
    expect(inside(container, '.step-heading').textContent.trim()).toBe('The real question');
  });

  it('container-step-sequencing renders the refusal notice for a slot list it cannot lay out', async () => {
    const { root } = await boot(containerEnvelope());
    const container = containerElement(root);

    // A PLACE WITH NO USABLE IDENTIFIER IS A STRUCTURE, NOT AN EMPTINESS, and the two get
    // different sentences because they are different facts about the content.
    container.slots = [{ label: 'Nameless' }];
    await settle();

    expect(inside(container, '.notice-heading').textContent.trim()).toBe(
      'This activity could not be loaded',
    );
    expect(inside(container, '.band')).toBeNull();
  });
});
