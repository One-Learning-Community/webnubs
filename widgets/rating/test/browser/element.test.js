// The scale a learner operates, and the one event operating it produces, in a real engine.
//
// WHY THIS FILE EARNS THE BROWSER COST. Both claims are about things only an engine produces.
// The scale's claim is that its points are OPERABLE — that they are real controls a learner
// can select, grouped and named by the platform — and "operable" is a property of a live
// document rather than of an attribute somebody wrote down. The event's claim is that a
// learner's actual interaction produces it, driven through the same change event a click
// produces, not through a method called by name.
//
// WHAT THIS FILE DELIBERATELY DOES NOT PROVE, NAMED SO THE GAP IS NOT MISTAKEN FOR COVERAGE:
// that the emitted event reaches the SCORM 1.2 adapter's `likert` branch. That is a question
// about the PROJECTION and it is answered in `../adapter-projection.test.js` against a
// recording platform double. D-09 is explicit that a test stopping at the widget's emission
// does not discharge `WIDG-04`, and the two halves are split across two files so neither can
// be mistaken for the whole.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import { all, mount, one, recordingHost, scaleConfig, settle, twoPointScale } from './fixture.js';

let host = null;
const mounted = [];

/** @param {HTMLElement} element */
function track(element) {
  mounted.push(element);
  return element;
}

beforeEach(() => {
  host = recordingHost();
});

afterEach(() => {
  host?.detach();
  host = null;
  while (mounted.length > 0) mounted.pop().remove();
});

/** @param {object[]} events */
const respondedEvents = (events) => events.filter((event) => event.verb === 'item.responded');

describe('the shared look (widget polish, 2026-12-14)', () => {
  it('draws each point as a shared row with an empty ring until it is chosen', async () => {
    const element = track(await mount(scaleConfig()));
    const rows = all(element, '.point');
    expect(rows.every((row) => row.classList.contains('wn-option'))).toBe(true);
    const marks = all(element, '.point input');
    expect(marks.every((mark) => mark.classList.contains('wn-mark--radio'))).toBe(true);
    // The rating bug: every point drew a solid dot. An unchosen ring has no fill.
    for (const mark of marks)
      expect(getComputedStyle(mark).backgroundColor).toBe('rgba(0, 0, 0, 0)');

    marks[2].click();
    await settle(element);
    await new Promise((done) => setTimeout(done, 250));
    // The chosen point is styled from :checked, not from a class (see styles.css).
    const [chosenRow, otherRow] = [2, 1].map((i) => all(element, '.point')[i]);
    expect(getComputedStyle(chosenRow).backgroundColor).toBe('rgb(234, 241, 251)');
    expect(getComputedStyle(otherRow).backgroundColor).toBe('rgb(255, 255, 255)');
    expect(getComputedStyle(all(element, '.point input')[2]).borderTopColor).toBe(
      'rgb(21, 74, 158)',
    );
  });
});

describe('rating-scale', () => {
  it('rating-scale renders every authored point as an operable control carrying its label', async () => {
    const config = scaleConfig();
    const element = track(await mount(config));

    const inputs = all(element, 'input[type="radio"]');
    expect(inputs).toHaveLength(config.points.length);

    // The LABELS are the author's, in the author's order. Asserted as the rendered text
    // rather than against the config object, because the thing in question is what a learner
    // reads and a comparison against the source would pass for a widget that rendered
    // nothing at all.
    expect(all(element, '.point-label').map((span) => span.textContent.trim())).toEqual([
      'Strongly disagree',
      'Disagree',
      'Neither agree nor disagree',
      'Agree',
      'Strongly agree',
    ]);

    // OPERABLE, NOT MERELY PRESENT. Nothing is selected before the learner chooses, every
    // control is enabled, and they are one group rather than five independent ones — a
    // radio group whose members did not share a name would let a learner pick every point
    // at once, which looks correct in a screenshot and is not a scale.
    expect(inputs.some((input) => input.checked)).toBe(false);
    expect(inputs.every((input) => input.disabled === false)).toBe(true);
    expect(new Set(inputs.map((input) => input.name)).size).toBe(1);
  });

  it('rating-scale names the group with the authored prompt, through the platform', async () => {
    const element = track(await mount(scaleConfig()));

    // A `fieldset` with a `legend` is the platform's own grouping construct, which is why
    // this widget ships no keyboard module. Asserting the structure is asserting the
    // accessible name: the legend IS the group's name, computed by the engine.
    const scale = one(element, 'fieldset.scale');
    expect(scale).not.toBeNull();
    expect(scale.querySelector('legend.prompt')).not.toBeNull();

    // The prompt goes through the Markdown tier, so the emphasis the author wrote is a real
    // element rather than literal asterisks on screen.
    expect(one(element, '.prompt').textContent).toContain('met your expectations');
    expect(one(element, '.prompt strong')?.textContent).toBe('agree');
    expect(one(element, '.prompt').textContent).not.toContain('**');
  });

  it('rating-scale renders a two-point scale, the smallest thing that is still one', async () => {
    // The schema's `minItems: 2` and the renderer's `MINIMUM_POINTS` are two enforcement
    // points for one rule, and an off-by-one in either turns this valid question into the
    // empty notice. The boundary is asserted from the inside for that reason.
    const element = track(await mount(twoPointScale()));

    expect(all(element, 'input[type="radio"]')).toHaveLength(2);
    expect(one(element, '.notice')).toBeNull();
  });
});

describe('rating-response-event', () => {
  it('reports the fixed item identifier even when the content carries a left-over itemId', async () => {
    // Content saved before the field was removed can still reach a renderer by a route that
    // never passed the install gate. The payload must not pick the stale value up.
    const element = track(await mount(scaleConfig({ itemId: 'left-over' })));

    all(element, 'input[type="radio"]')[3].click();
    await settle(element);

    expect(respondedEvents(host.events)[0].payload.itemId).toBe('question');
  });

  it('rating-response-event emits one ungraded item.responded carrying the chosen point id', async () => {
    const config = scaleConfig();
    const element = track(await mount(config));

    // DRIVEN AS A LEARNER DRIVES IT. `click()` on the input dispatches the platform's own
    // change event, which is the path a pointer takes; calling the handler by name would
    // assert the handler and say nothing about whether anything is wired to it.
    all(element, 'input[type="radio"]')[3].click();
    await settle(element);

    const responded = respondedEvents(host.events);
    expect(responded).toHaveLength(1);

    const { payload } = responded[0];
    expect(payload.itemId).toBe('question');
    expect(payload.itemKind).toBe('rating');

    // THE IDENTIFIER, NOT THE LABEL AND NOT THE INDEX. The fixture's identifiers coincide
    // with neither, so this assertion cannot be satisfied by a widget that emitted the
    // visible text or the array position.
    expect(payload.response).toBe('agree');
    expect(payload.response).not.toBe(config.points[3].label);

    // THE KEY'S ABSENCE, NOT ITS VALUE. `toBeUndefined()` passes for a payload carrying
    // `judgement: undefined`, which is a different payload — it serialises differently, it
    // reads differently to anyone inspecting the stream, and it is not what TELEMETRY-011's
    // ungraded path describes. `in` is what distinguishes them.
    expect('judgement' in payload).toBe(false);

    // TELEMETRY-012 permits a weight; a single-item rating has nothing to weigh against, and
    // an unnecessary field is a field somebody will read meaning into.
    expect('weight' in payload).toBe(false);
  });

  it('rating-response-event emits attempt.started once, before the response, on first interaction', async () => {
    const element = track(await mount(scaleConfig()));

    all(element, 'input[type="radio"]')[0].click();
    await settle(element);
    all(element, 'input[type="radio"]')[4].click();
    await settle(element);

    const verbs = host.events.map((event) => event.verb);

    // ONCE, however many times the learner changes their mind. The attempt began at the
    // first interaction and does not begin again.
    expect(verbs.filter((verb) => verb === 'attempt.started')).toHaveLength(1);
    expect(verbs[0]).toBe('attempt.started');

    // AND EVERY CHANGE IS ITS OWN RESPONSE. TELEMETRY-024 and TELEMETRY-025 make a host
    // record two events as two and forbid it de-duplicating them, so a learner who reconsiders
    // has genuinely responded twice and the stream says so. This is asserted rather than left
    // implicit because the opposite behaviour — collapsing to the last answer — is what
    // somebody writes when they think of the event as state rather than as a report.
    expect(respondedEvents(host.events).map((event) => event.payload.response)).toEqual([
      'disagree-strong',
      'agree-strong',
    ]);
  });

  it('rating-response-event never emits a scored result, whatever the learner picks', async () => {
    // The prohibition WIDG-04 turns on, asserted at the widget's own boundary. The reason it
    // matters is arithmetic and lives one layer down: `{score: 0, complete: true}` becomes
    // `cmi.core.lesson_status = "failed"` under DEFAULT_PASS_THRESHOLD, so a respondent would
    // be recorded as having failed a survey. `../adapter-projection.test.js` asserts that
    // counterfactual; this asserts the widget never supplies its premise.
    const element = track(await mount(scaleConfig()));

    for (const input of all(element, 'input[type="radio"]')) {
      input.click();
      await settle(element);
    }

    expect(host.events.map((event) => event.verb)).not.toContain('result.scored');
  });

  it('rating-response-event records the selection even when the host announce service throws', async () => {
    // A defective host must not cost the learner their answer. The order in `choosePoint` is
    // what this asserts: the response is recorded before the announcement is attempted, so a
    // throw from `announce` takes the announcement and nothing else.
    host.detach();
    host = recordingHost({ announceThrows: true });

    const element = track(await mount(scaleConfig()));
    all(element, 'input[type="radio"]')[2].click();
    await settle(element);

    expect(respondedEvents(host.events)).toHaveLength(1);
    expect(respondedEvents(host.events)[0].payload.response).toBe('neutral-point');
    expect(one(element, 'input[type="radio"]:checked')).not.toBeNull();
  });
});

describe('rating-focus-and-markdown', () => {
  it('rating-focus keeps focus on the star a learner arrowed to and chose with Space', async () => {
    const element = track(await mount(scaleConfig()));
    const inputs = all(element, 'input[type="radio"]');
    inputs[0].focus();
    await userEvent.keyboard('{ArrowRight}');
    await userEvent.keyboard('{ArrowRight}');
    await userEvent.keyboard(' ');
    await settle(element);

    expect(element.shadowRoot.activeElement).toBe(inputs[2]);
    expect(inputs[2].checked).toBe(true);
    expect(respondedEvents(host.events).map((event) => event.payload.response)).toContain(
      'neutral-point',
    );
  });

  it('rating-focus: the protocol focus() lands on the checked point, or the first when none is', async () => {
    const element = track(await mount(scaleConfig()));
    const inputs = all(element, 'input[type="radio"]');

    expect(element.focus()).toBe(true);
    expect(element.shadowRoot.activeElement).toBe(inputs[0]);

    inputs[3].click();
    await settle(element);
    document.body.focus();
    inputs[3].blur();

    expect(element.focus()).toBe(true);
    expect(element.shadowRoot.activeElement).toBe(inputs[3]);
  });

  it('draws a link in the prompt only for an https address', async () => {
    const element = track(
      await mount(scaleConfig({ prompt: 'Read [the brief](http://example.org/brief) first.' })),
    );
    expect(one(element, '.prompt a')).toBeNull();
    expect(one(element, '.prompt').textContent).toContain('the brief');
  });

  it('rating-markdown keeps focus on a link in the prompt across an unrelated re-render', async () => {
    const element = track(
      await mount(scaleConfig({ prompt: 'Read [the brief](https://example.org/brief) first.' })),
    );
    const link = one(element, '.prompt a');
    expect(link?.getAttribute('href')).toBe('https://example.org/brief');
    link.focus();
    expect(element.shadowRoot.activeElement).toBe(link);

    element.reducedMotion = true;
    await settle(element);
    element.contrast = 'more';
    await settle(element);

    expect(link.isConnected).toBe(true);
    expect(element.shadowRoot.activeElement).toBe(link);
  });
});
