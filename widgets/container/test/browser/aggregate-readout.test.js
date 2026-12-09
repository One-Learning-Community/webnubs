// The readout that renders nothing when there is nothing to say, and the two roundings that
// refuse to round to a boundary.
//
// ── WHY THE AGGREGATE IS PUSHED DIRECTLY ONTO THE ELEMENT IN MOST OF THESE CASES ──
//
// `tracer.test.js` drives the aggregate through a real viewer, a real ledger and a real mean,
// and that is the right way to prove the PATH exists. What is under test here is the other
// half: what the readout does with a value it was handed, at four boundary values the ledger
// cannot be persuaded to produce on demand and at three payloads no correct host would ever
// send. A case that had to construct an envelope whose mean is exactly 0.004999 would be a
// test about arithmetic somewhere else, and the malformed cases cannot be produced by the
// viewer at all — the whole point of `aggregate.js` is that it never emits them.
//
// SO ONE CASE STILL GOES THROUGH THE VIEWER, and it is the first one, because the claim that
// matters most in this file is the one this phase turns on: BEFORE ANY CHILD SCORES, THERE IS
// NO READOUT ELEMENT AT ALL. Asserting that against a hand-pushed `{state:'absent'}` would
// leave untested the state a learner actually meets, which is a container the host has mounted
// and not yet had anything to say about.

import { afterEach, describe, expect, it, vi } from 'vitest';

import { boot, containerElement, containerEnvelope, inside, leafElements, settle, teardown } from './fixture.js';

afterEach(teardown);

/** The rendered readout, whitespace-normalised, or `null` when nothing was rendered. */
const readout = (container) => {
  const node = inside(container, '.score');
  return node === null ? null : node.textContent.replace(/\s+/g, ' ').trim();
};

/**
 * Push one aggregate and let the re-render land.
 *
 * @param {any} container
 * @param {unknown} aggregate
 * @returns {Promise<void>}
 */
async function pushAggregate(container, aggregate) {
  container.aggregate = aggregate;
  await settle();
}

describe('container-score-absent-renders-nothing', () => {
  it('container-score-absent-renders-nothing renders NO element before any child scores', async () => {
    const { root } = await boot(containerEnvelope());
    const container = containerElement(root);

    // ── NOT `0%`, NOT AN EM DASH, NOT `Not scored yet`, AND NOT AN EMPTY BOX HOLDING ITS
    // SPACE (AG-3). Asserted three ways, because each of the three would pass one of the
    // others: by selector, so there is no element; by the whole rendered text, so a readout
    // under some other class name is not a pass; and by the character an em dash would be. ──
    expect(container.aggregate).toEqual({ state: 'absent' });
    expect(inside(container, '.score')).toBeNull();
    expect(container.renderRoot.textContent).not.toContain('%');
    expect(container.renderRoot.textContent).not.toContain('—');
    expect(container.renderRoot.textContent).not.toContain('Score so far');

    // ── AND THE ABSENT ARM CARRIES NO NUMERIC KEY UNDER ANY VALUE (AG-2, D-06). A reader that
    // ignored the discriminant must get `undefined` rather than `0`, which is the difference
    // between "no score exists" and "the score is nothing". ──
    expect(Object.keys(container.aggregate)).toEqual(['state']);
    for (const numeric of ['value', 'score', 'scaled', 'percent']) {
      expect(container.aggregate[numeric]).toBeUndefined();
    }

    // ── A SCORED ZERO IS DISTINGUISHABLE FROM ABSENCE ON SCREEN, which is the other half of
    // CONTAINER-015 and is what makes the absence above readable rather than ambiguous. ──
    leafElements(root)[0].score(0);
    await settle();
    expect(readout(container)).toBe('Score so far 0%');
  });

  it('container-score-absent-renders-nothing renders nothing for a malformed payload, and logs', async () => {
    // UI-SPEC E4's `error` row, and `04-UI-SPEC.md` C-2's split applied: the numbers go to the
    // console because the learner cannot act on them and the person who can is not looking at
    // the screen, and the learner gets the honest absence. FALLING BACK TO THE ABSENT
    // PRESENTATION IS THE ONLY FALLBACK THAT CANNOT MISREPORT A SCORE — every other choice puts
    // a number in front of a learner that no host computed, and a rendered `NaN%` is not merely
    // wrong but unreadable.
    const { root } = await boot(containerEnvelope());
    const container = containerElement(root);

    const malformed = [
      { state: 'scored' },
      { state: 'scored', value: 1.5 },
      { state: 'scored', value: -0.1 },
      { state: 'scored', value: Number.NaN },
      { state: 'scored', value: '0.5' },
      { state: 'unknown-arm', value: 0.5 },
      { value: 0.5 },
      'scored',
      42,
    ];

    for (const payload of malformed) {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      await pushAggregate(container, payload);

      expect(readout(container)).toBeNull();
      expect(container.renderRoot.textContent).not.toContain('%');
      expect(container.renderRoot.textContent).not.toContain('NaN');
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0][0])).toContain('[webnubs-container]');

      warn.mockRestore();
      // Back to a state the next push differs from, so `willUpdate` sees a change each time.
      await pushAggregate(container, { state: 'absent' });
    }
  });

  it('container-score-absent-renders-nothing logs nothing for an absence or a value never pushed', async () => {
    // A diagnostic that fires on every container on every page during boot is a console nobody
    // reads, which is the same as no diagnostic. `null` is the host not having spoken yet and
    // `{state:'absent'}` is the host saying there is no score: two different facts, both silent.
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { root } = await boot(containerEnvelope());
    const container = containerElement(root);

    await pushAggregate(container, { state: 'absent' });
    await pushAggregate(container, null);

    expect(readout(container)).toBeNull();
    expect(warn.mock.calls.filter((call) => String(call[0]).includes('[webnubs-container]'))).toHaveLength(0);
    warn.mockRestore();
  });

  it('container-score-absent-renders-nothing never announces the aggregate (AN-4)', async () => {
    // The child announces its own result; the aggregate is a status the learner READS rather
    // than one they are told. Two announcements for one fact is double speech in a single queue
    // that A11Y-006 orders and A11Y-007 spaces, and the second one displaces something else.
    const { root } = await boot(containerEnvelope());
    const container = containerElement(root);

    // ── OBSERVED AT THE HOST'S OWN LIVE REGION AND NOT BY PATCHING THE WIDGET ──
    //
    // The granted services object is FROZEN, which is the grant behaving correctly, and a test
    // that spied on this element's own `announce` method would be asserting that the method it
    // is testing does not call itself. The region the host owns is the place the claim is
    // actually about: A11Y-005 puts exactly one on the page, and what AN-4 forbids is this
    // widget putting anything into it about an aggregate.
    const region = document.querySelector('[data-wn-live-region]');
    expect(region).not.toBeNull();
    expect(region.textContent).toBe('');

    leafElements(root)[0].score(0.5);
    await settle();

    expect(readout(container)).toBe('Score so far 50%');
    expect(region.textContent).toBe('');

    // ── AND A STEP CHANGE DOES ANNOUNCE, so the assertion above is about the AGGREGATE rather
    // than about a widget that was never wired to the queue at all. ──
    container.renderRoot.querySelector('[part="next"]').click();
    await settle();
    expect(region.textContent).toBe('Step 2 of 2: The real question');
  });
});

describe('container-score-rounds-away-from-boundary', () => {
  it('container-score-rounds-away-from-boundary renders 0% only for exactly zero and 100% only for exactly one', async () => {
    const { root } = await boot(containerEnvelope());
    const container = containerElement(root);

    // ── THE FOUR BOUNDARY VALUES, AND THE TWO IN THE MIDDLE ARE THE WHOLE RULE (AG-4) ──
    //
    // A learner who scored something and reads `0%`, and a learner who missed something and
    // reads `100%`, have both been told a fact that is not true — and the information was
    // destroyed at the point of RENDERING rather than at the point of aggregation, which is why
    // the rounding lives in the widget that renders and not in the host that aggregates.
    // Whoever rounds must know whether the value was strictly above zero, and rounding is
    // precisely the operation that forgets.
    const cases = [
      { value: 0, rendered: 'Score so far 0%' },
      { value: 0.000001, rendered: 'Score so far 1%' },
      { value: 0.004, rendered: 'Score so far 1%' },
      { value: 0.996, rendered: 'Score so far 99%' },
      { value: 0.999999, rendered: 'Score so far 99%' },
      { value: 1, rendered: 'Score so far 100%' },
    ];

    for (const { value, rendered } of cases) {
      await pushAggregate(container, { state: 'scored', value });
      expect(readout(container), `value ${value}`).toBe(rendered);
    }
  });

  it('container-score-rounds-away-from-boundary rounds every other value to the nearest whole percent', async () => {
    // The ordinary cases, so the two exceptions above cannot be passing because the function
    // clamps everything into 1..99. `0.625` is the tracer's own mean and renders 63, which is a
    // round-half-up at the midpoint rather than an accident.
    //
    // `0.985` IS THE CASE THAT SEPARATES ORDINARY ROUNDING FROM THE EXCEPTION, and it was
    // written wrongly first: `0.996` was drafted here as "rounds to 100" and belongs in the
    // list above instead, because ordinary rounding takes it TO the boundary and AG-4 then
    // takes it back off. A value only reaches the exception when the rounding itself would have
    // produced 0 or 100 — `0.985` rounds to 99 on its own and the exception never fires.
    const { root } = await boot(containerEnvelope());
    const container = containerElement(root);

    const cases = [
      { value: 0.25, rendered: 'Score so far 25%' },
      { value: 0.5, rendered: 'Score so far 50%' },
      { value: 0.625, rendered: 'Score so far 63%' },
      { value: 0.126, rendered: 'Score so far 13%' },
      { value: 0.985, rendered: 'Score so far 99%' },
      { value: 0.005, rendered: 'Score so far 1%' },
    ];

    for (const { value, rendered } of cases) {
      await pushAggregate(container, { state: 'scored', value });
      expect(readout(container), `value ${value}`).toBe(rendered);
    }
  });

  it('container-score-rounds-away-from-boundary keeps the readout out of the live-region vocabulary (AG-5)', async () => {
    // A11Y-005 forbids a widget creating a live region "including via aria-live or a role with
    // implicit live-region semantics", and the output element carries an implicit status role —
    // which is why it is named here rather than left to be noticed. Asserted over the whole
    // rendered root rather than over the readout, because a live region added anywhere in this
    // widget's chrome would race the host's single queue just as badly.
    const { root } = await boot(containerEnvelope());
    const container = containerElement(root);
    await pushAggregate(container, { state: 'scored', value: 0.4 });

    expect(readout(container)).toBe('Score so far 40%');

    // WALKED AS DOM RATHER THAN SEARCHED AS MARKUP. A markup string would be the shorter test
    // and this repository bans reading one for a reason that applies here too: what the claim
    // is about is the accessibility tree, and the tree is built from elements and attributes
    // rather than from the text that produced them.
    for (const node of container.renderRoot.querySelectorAll('*')) {
      expect(node.hasAttribute('aria-live'), node.localName).toBe(false);
      expect(node.getAttribute('role'), node.localName).not.toBe('status');
      expect(node.getAttribute('role'), node.localName).not.toBe('alert');
      expect(node.localName).not.toBe('output');
    }
    expect(container.renderRoot.querySelector('[aria-live]')).toBeNull();
    expect(container.renderRoot.querySelector('output')).toBeNull();
    expect(container.renderRoot.querySelector('[role="status"]')).toBeNull();
    expect(container.renderRoot.querySelector('[role="alert"]')).toBeNull();
  });

  it('container-score-rounds-away-from-boundary renders no verdict, no threshold and no meter (AG-6, AG-7)', async () => {
    // A container that said `Passed` would be reporting a judgement about a number it did not
    // compute, against a threshold no CONTAINER requirement declares. And progress and score
    // stay in two elements: a single shape encoding both is CONTAINER-015's conflation drawn
    // instead of computed, because a learner who has attempted nothing and one who attempted
    // everything and got everything wrong arrive at the same empty bar.
    const { root } = await boot(containerEnvelope());
    const container = containerElement(root);
    await pushAggregate(container, { state: 'scored', value: 1 });

    const text = container.renderRoot.textContent;
    for (const verdict of ['Passed', 'Not passed', 'Failed', 'Well done', 'Correct', 'Complete']) {
      expect(text).not.toContain(verdict);
    }
    expect(container.renderRoot.querySelector('progress')).toBeNull();
    expect(container.renderRoot.querySelector('meter')).toBeNull();
    expect(container.renderRoot.querySelector('[role="progressbar"]')).toBeNull();

    // The position and the score are two elements, and neither contains the other.
    const position = inside(container, '.step-status');
    const score = inside(container, '.score');
    expect(position.contains(score)).toBe(false);
    expect(score.contains(position)).toBe(false);
  });
});
