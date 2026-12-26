// The field a learner types into, the event typing in it produces, and the one property of
// this widget that is a security property rather than a rendering one — all in a real engine.
//
// WHY THIS FILE EARNS THE BROWSER COST. Three claims here are about things only an engine
// produces. The field's claim is that it is OPERABLE and NAMED — that it is a real control
// with a real accessible name, which is computed by the engine from markup rather than
// written down in an attribute somebody can assert against itself. The event's claim is that
// a learner's actual interaction produces it, driven through the platform's own `input` and
// `submit` events rather than through a method called by name. And the third claim — that a
// learner's answer containing angle brackets comes back onto the page as CHARACTERS and not
// as an element — is a claim about what a parser did or did not do, which only a parser can
// answer.
//
// WHAT THIS FILE DELIBERATELY DOES NOT PROVE, NAMED SO THE GAP IS NOT MISTAKEN FOR COVERAGE:
// that the emitted event reaches the SCORM 1.2 adapter's `fill-in` branch, or what happens to
// an answer longer than that element's 255-character ceiling. Both were answered
// against a recording platform double, in two files rather than the one this comment
// originally predicted: the projection in `../adapter-projection.test.js`, and the ceiling in
// `packages/telemetry-scorm12/test/overlong-response.test.js`, which lives in the adapter's
// own tree because it is driven through the double's `failOn` injection hook rather than
// through anything this widget emits. D-09 is explicit that a test stopping at the widget's
// emission does not discharge `WIDG-05`.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import {
  all,
  answer,
  mount,
  one,
  questionConfig,
  recordingHost,
  settle,
  submit,
  type,
} from './fixture.js';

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
  it('submits with the shared primary button and rounds the field to match', async () => {
    const host = recordingHost();
    const element = await mount(questionConfig());
    const button = one(element, '.submit');
    expect(button.classList.contains('wn-btn')).toBe(true);
    expect(button.classList.contains('wn-btn--primary')).toBe(true);
    expect(getComputedStyle(button).borderTopLeftRadius).toBe('8px');
    expect(getComputedStyle(one(element, '.field')).borderTopLeftRadius).toBe('8px');
    element.remove();
    host.detach();
  });
});

describe('short-answer-field', () => {
  it('short-answer-field renders the author’s question and one operable, labelled field', async () => {
    const element = track(await mount(questionConfig()));

    const field = one(element, 'input.field');
    expect(field).not.toBeNull();
    expect(field.type).toBe('text');

    // OPERABLE, NOT MERELY PRESENT. Nothing is typed yet, the control is enabled, and it is
    // not read-only — a field that rendered disabled would look correct in a screenshot and
    // be unanswerable.
    expect(field.value).toBe('');
    expect(field.disabled).toBe(false);
    expect(field.readOnly).toBe(false);

    // The prompt goes through the Markdown tier, so the emphasis the author wrote is a real
    // element rather than literal asterisks on screen. This is the assertion that makes the
    // learner-text cases below meaningful: it establishes that a parser IS on the author's
    // path, so their absence from the learner's path is a difference and not a coincidence.
    expect(one(element, '.prompt').textContent).toContain('temperature at altitude');
    expect(one(element, '.prompt strong')?.textContent).toBe('lower');
    expect(one(element, '.prompt').textContent).not.toContain('**');
  });

  it('short-answer-field names the field with a visible label, the same string in both roles', async () => {
    const element = track(await mount(questionConfig()));

    // THE ASSOCIATION IS THE PLATFORM'S, INSIDE ONE SHADOW ROOT. `A11Y-001` bans an IDREF
    // CROSSING a root and does not ban association inside one; both elements below are
    // rendered by this module into its own root, which is what `A11Y-003` asks.
    const label = one(element, 'label.field-label');
    const field = one(element, 'input.field');
    expect(label.getAttribute('for')).toBe(field.id);
    expect(field.id).not.toBe('');

    // The VISIBLE text is the accessible name. A hidden label beside a different `aria-label`
    // satisfies a screen reader and fails WCAG 2.5.3 for a speech-input user, who says the
    // words they can see.
    expect(label.textContent.trim()).toBe('Your answer');

    // The author's question is attached as a DESCRIPTION rather than as the name, because it
    // is block-tier Markdown and may be several paragraphs — a name computed from that is one
    // run-on string announced on every focus.
    const describedBy = field.getAttribute('aria-describedby');
    expect(describedBy).not.toBeNull();
    expect(one(element, `#${describedBy}`)).toBe(one(element, '.prompt'));
  });

  it('short-answer-field renders a submit control that is never disabled, including before anything is typed', async () => {
    // UI-SPEC E4. A disabled control cannot take focus and announces nothing about why it is
    // unavailable, which is the standard way a learner using a screen reader gets stuck. What
    // an empty submission does instead is asserted in `notices.test.js`.
    const element = track(await mount(questionConfig()));

    const button = one(element, 'button.submit');
    expect(button).not.toBeNull();
    expect(button.type).toBe('submit');
    expect(button.disabled).toBe(false);
    expect(button.textContent.trim()).toBe('Submit answer');
  });

  it('short-answer-field shows no confirmation region before anything has been recorded', async () => {
    // Not an empty box and not a placeholder — the region does not exist until there is
    // something true to put in it.
    const element = track(await mount(questionConfig()));

    expect(one(element, '.recorded')).toBeNull();
    expect(one(element, '.hint')).toBeNull();
  });
});

describe('short-answer-response-event', () => {
  it('reports the fixed item identifier even when the content carries a left-over itemId', async () => {
    // Content saved before the field was removed can still reach a renderer by a route that
    // never passed the install gate. The payload must not pick the stale value up.
    const element = track(await mount(questionConfig({ itemId: 'left-over' })));

    await answer(element, 'An answer.');

    expect(respondedEvents(host.events)[0].payload.itemId).toBe('question');
  });

  it('short-answer-response-event emits one ungraded item.responded carrying the learner’s string', async () => {
    const element = track(await mount(questionConfig()));

    const typed = 'Lower air pressure means the vapour pressure matches it sooner.';
    await answer(element, typed);

    const responded = respondedEvents(host.events);
    expect(responded).toHaveLength(1);

    const { payload } = responded[0];
    expect(payload.itemId).toBe('question');
    expect(payload.itemKind).toBe('text-entry');

    // BYTE FOR BYTE. Not trimmed, not normalised, not case-folded, not shortened.
    expect(payload.response).toBe(typed);

    // THE KEY'S ABSENCE, NOT ITS VALUE. `toBeUndefined()` passes for a payload carrying
    // `judgement: undefined`, which is a different payload — it serialises differently, it
    // reads differently to anyone inspecting the stream, and it is not what TELEMETRY-011's
    // ungraded path describes. `in` is what distinguishes them.
    expect('judgement' in payload).toBe(false);

    // TELEMETRY-012 permits a weight; a single-item widget has nothing to weigh against, and
    // an unnecessary field is a field somebody will read meaning into.
    expect('weight' in payload).toBe(false);
  });

  it('short-answer-response-event carries characters outside ASCII through unchanged', async () => {
    // A payload property whose contents the widget does not choose is a property that will
    // carry whatever a learner's keyboard produces. Combining marks, a right-to-left run, CJK
    // and an astral-plane emoji are all in here because each of them is a different way a
    // careless normalisation — a `normalize()`, a charset assumption, a length check counting
    // UTF-16 units — would show up as a changed string rather than as an error.
    const element = track(await mount(questionConfig()));

    const typed = 'Où? — 日本語 · Ω ≈ ç √ ∫ · مرحبا · 🙂 · é';
    await answer(element, typed);

    const { payload } = respondedEvents(host.events)[0];
    expect(payload.response).toBe(typed);
    expect([...payload.response]).toEqual([...typed]);

    // And it comes back onto the page as the same string. `textContent` is the decoded
    // characters, so this is the round trip and not a comparison of two encodings.
    expect(one(element, '.recorded-answer').textContent).toBe(typed);
  });

  it('short-answer-response-event carries angle brackets and an ampersand through unchanged, and renders them as TEXT', async () => {
    // THE CASE THIS WHOLE WIDGET IS WRITTEN AROUND, and it asserts BOTH halves because either
    // one alone is satisfiable by a broken widget. A widget that escaped the string on the way
    // into the payload would render it safely and report something the learner did not type; a
    // widget that carried it faithfully and then parsed it on the way back would report
    // correctly and put an element on the page. Only both together are the property.
    const element = track(await mount(questionConfig()));

    const typed = 'Compare <b>bold</b> & <img src="x"> — 5 < 7 & 7 > 5';
    await answer(element, typed);

    // HALF ONE: the payload is the string, exactly.
    const { payload } = respondedEvents(host.events)[0];
    expect(payload.response).toBe(typed);

    // HALF TWO: the rendered tree carries those characters as TEXT CONTENT, and no element
    // was created from any of them.
    const rendered = one(element, '.recorded-answer');
    expect(rendered.textContent).toBe(typed);
    expect(rendered.children).toHaveLength(0);

    // ASSERTED OVER THE NODE TYPES RATHER THAN OVER A NODE COUNT, and the reason is measured
    // rather than stylistic. Lit delimits a binding with a COMMENT marker, so the child node
    // list here is `[#comment, #text]` — two nodes, node types `[8, 3]`, read off a real
    // Chromium during this plan. A `toHaveLength(1)` looks like the tighter assertion and is
    // simply wrong about what a text binding IS in the DOM; the only way to satisfy it would
    // be to remove the binding. What the claim actually needs is that NO ELEMENT NODE
    // EXISTS — a markup path produces an element, whatever else surrounds it — and that the
    // characters are present as text.
    const nodeTypes = [...rendered.childNodes].map((node) => node.nodeType);
    expect(nodeTypes).not.toContain(Node.ELEMENT_NODE);
    expect(nodeTypes).toContain(Node.TEXT_NODE);
    expect(
      [...rendered.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.data)
        .join(''),
    ).toBe(typed);

    // Asserted over the WHOLE shadow root rather than only inside the confirmation region,
    // because the failure this guards against is a markup path anywhere on the learner's
    // string — an attribute interpolation, a diagnostic, a preview. The prompt's own `strong`
    // is the author's and is asserted present elsewhere; neither of these tags appears in it.
    expect(all(element, 'b')).toHaveLength(0);
    expect(all(element, 'img')).toHaveLength(0);
  });

  it('short-answer-response-event emits attempt.started once, on the first keystroke and before any response', async () => {
    const element = track(await mount(questionConfig()));

    // TYPED BUT NOT SUBMITTED. This is the gap no earlier widget has: on an MCQ, a flashcard
    // and a rating the first interaction and the response are the same event. A learner who
    // writes something and walks away has begun an attempt, and this asserts the widget says
    // so rather than reporting nothing until a submission that never comes.
    await type(element, 'Because');
    expect(host.events.map((event) => event.verb)).toEqual(['attempt.started']);
    expect(respondedEvents(host.events)).toHaveLength(0);

    await type(element, 'Because the pressure is lower');
    await submit(element);
    await type(element, 'Because the pressure is lower up there');
    await submit(element);

    const verbs = host.events.map((event) => event.verb);

    // ONCE, however much the learner rewrites. The attempt began at the first keystroke and
    // does not begin again.
    expect(verbs.filter((verb) => verb === 'attempt.started')).toHaveLength(1);
    expect(verbs[0]).toBe('attempt.started');

    // AND EVERY SUBMISSION IS ITS OWN RESPONSE. TELEMETRY-024 and TELEMETRY-025 make a host
    // record two events as two and forbid it de-duplicating them, so a learner who revises has
    // genuinely responded twice and the stream says so. This is asserted rather than left
    // implicit because the opposite behaviour — collapsing to the last answer — is what
    // somebody writes when they think of the event as state rather than as a report.
    expect(respondedEvents(host.events).map((event) => event.payload.response)).toEqual([
      'Because the pressure is lower',
      'Because the pressure is lower up there',
    ]);
  });

  it('short-answer-response-event emits the same event twice when the learner submits the same answer twice', async () => {
    // TELEMETRY-024 stated the hard way. The two events are byte-identical, which is exactly
    // why a widget that suppressed the second would look like it was being tidy — the
    // vocabulary carries no timestamp and no sequence number, so nothing downstream could tell
    // that anything had been dropped.
    const element = track(await mount(questionConfig()));

    await answer(element, 'Same words');
    await submit(element);

    const responded = respondedEvents(host.events);
    expect(responded).toHaveLength(2);
    expect(responded[0].payload).toEqual(responded[1].payload);
  });

  it('short-answer-response-event never emits a scored result or a progress value, whatever is typed', async () => {
    // THE ABSENCE `WIDG-05` TURNS ON, asserted at the widget's own boundary. A short answer's
    // score is not machine-derivable, so `TELEMETRY-013`'s payload — which binds completion to
    // a score — is not a shape this widget can honestly fill, and the SCORM projection turns a
    // zero-with-completion into a recorded failure.
    //
    // THE SENTENCE THAT USED TO END "cannot yet say answered, not yet marked" IS NOW OUT OF
    // DATE, AND THE CASE IS AMENDED RATHER THAN DELETED. The specification minor
    // settled it: `spec/protocol/05-telemetry.md` §3.5 defines `result.unscored`, whose whole
    // message is that the result of record is final and carries no score. So this widget's
    // stream now carries a THIRD verb, and the two prohibitions this case exists for are
    // unchanged — no score, and no progress fraction on a single-item widget that has none.
    const element = track(await mount(questionConfig()));

    await answer(element, 'A short answer');
    await answer(element, 'A longer and more complete answer');

    const verbs = host.events.map((event) => event.verb);
    expect(verbs).not.toContain('result.scored');
    expect(verbs).not.toContain('progress.changed');
    expect(new Set(verbs)).toEqual(
      new Set(['attempt.started', 'item.responded', 'result.unscored']),
    );

    // AND THE NEW VERB CARRIES NOTHING (`TELEMETRY-036`). An assertion on the verb set alone
    // would pass for a widget that had smuggled a fabricated score into this payload, which is
    // the one edit that would undo everything the two prohibitions above protect.
    for (const event of host.events.filter((entry) => entry.verb === 'result.unscored')) {
      expect(Object.keys(event.payload)).toEqual([]);
    }
  });

  it('short-answer-response-event confirms the answer on the page and announces it through the host', async () => {
    const element = track(await mount(questionConfig()));

    await answer(element, 'Water boils when its vapour pressure equals the air pressure.');

    // BOTH CHANNELS, BECAUSE NEITHER SUBSTITUTES FOR THE OTHER. The visible region is what a
    // sighted learner sees; the announcement is how a screen-reader user learns the same
    // thing, and it goes through the HOST because A11Y-005 forbids this widget owning a
    // region. `notices.test.js` asserts that no region was created here.
    expect(one(element, '.recorded-heading').textContent.trim()).toBe('Answer recorded');
    expect(host.announcements).toEqual(['Your answer was recorded.']);

    // ONE call, not two (A11Y-007): two announcements in one task are a single mutation of
    // the accessibility tree and the first is never spoken.
    expect(host.announcements).toHaveLength(1);
  });

  it('short-answer-response-event keeps the learner’s answer in the field so they can revise it', async () => {
    // The field is not cleared on submission. A cleared box after a submission reads as an
    // instruction to answer again, and a learner correcting one word would retype the
    // paragraph.
    const element = track(await mount(questionConfig()));

    await answer(element, 'Air pressure');
    expect(one(element, 'input.field').value).toBe('Air pressure');
  });

  it('short-answer-response-event records the answer even when the host recordEvent service throws', async () => {
    // A defective host must not cost the learner their answer, and must not cause the widget
    // to send the event twice. CHANNEL-015 makes a genuine failure a resolved verdict, so a
    // service that throws is a host defect; the fixture records BEFORE throwing, which models
    // the harder shape — a host that has already taken the event and then failed.
    host.detach();
    host = recordingHost({ recordEventThrows: true });

    const element = track(await mount(questionConfig()));
    await answer(element, 'Still recorded');

    expect(respondedEvents(host.events)).toHaveLength(1);
    expect(respondedEvents(host.events)[0].payload.response).toBe('Still recorded');

    // The learner is not stopped: the confirmation still renders.
    expect(one(element, '.recorded-answer').textContent).toBe('Still recorded');

    // AND NOTHING IS RETRIED. A second submission produces exactly one more event, not the
    // dropped one plus the new one.
    await settle(element);
    await submit(element);
    expect(respondedEvents(host.events)).toHaveLength(2);
  });

  it('short-answer-response-event records the answer even when the host announce service throws', async () => {
    // The order in `onSubmit` is what this asserts: the response is recorded before the
    // announcement is attempted, so a throw from `announce` takes the announcement and
    // nothing else.
    host.detach();
    host = recordingHost({ announceThrows: true });

    const element = track(await mount(questionConfig()));
    await answer(element, 'Recorded despite the announcement');

    expect(respondedEvents(host.events)).toHaveLength(1);
    expect(one(element, '.recorded-answer').textContent).toBe('Recorded despite the announcement');
  });
});

describe('short-answer-focus-and-markdown', () => {
  it('short-answer-focus keeps focus and text in the field while the widget saves on input', async () => {
    const element = track(await mount(questionConfig()));
    const field = one(element, 'input.field');
    field.focus();
    await userEvent.keyboard('abc');
    await settle(element);

    expect(element.shadowRoot.activeElement).toBe(field);
    expect(field.value).toBe('abc');
    expect(one(element, 'input.field')).toBe(field);
    expect(host.stored).toEqual({ stateVersion: 1, payload: { a: 'abc' } });
  });

  it('short-answer-focus: the protocol focus() lands on the answer field', async () => {
    const element = track(await mount(questionConfig()));

    expect(element.focus()).toBe(true);
    expect(element.shadowRoot.activeElement).toBe(one(element, 'input.field'));
  });

  it('draws a link in the prompt only for an https address', async () => {
    const element = track(
      await mount(questionConfig({ prompt: 'Read [the brief](http://example.org/brief) first.' })),
    );
    expect(one(element, '.prompt a')).toBeNull();
    expect(one(element, '.prompt').textContent).toContain('the brief');
  });

  it('short-answer-markdown keeps focus on a link in the prompt across an unrelated re-render', async () => {
    const element = track(
      await mount(questionConfig({ prompt: 'Read [the brief](https://example.org/brief) first.' })),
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
