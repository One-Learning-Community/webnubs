// The states a learner meets when the content is wrong or absent, what an empty submission
// gets instead of a disabled button, the catalog fallback under a language this bundle does
// not ship, and the region this widget must not create — all against a real element in a real
// engine.
//
// WHY THIS FILE EARNS THE BROWSER COST. Every claim here is about what a learner's browser
// actually put in a shadow root. The notice is `04-UI-SPEC.md` E5's `error` row, and what
// makes it right is not the string — it is that the QUESTION IS REPLACED rather than
// decorated, which is a question about the rendered tree. On this widget that is sharper than
// on any earlier one: a field rendered beside a notice is a field a learner will type into,
// and what they typed would be recorded against a question nobody published.
//
// THE LIVE-REGION CHECK IS A DOM QUERY AND NOT A GREP, AND NEITHER REPLACES THE OTHER.
// `A11Y-005` forbids this widget creating a live region, and this file queries the rendered
// tree after a FULL INTERACTION — type, submit, and submit empty — because this widget has
// TWO surfaces that invite the violation and both of them appear only after a submission. The
// confirmation of a recorded answer and the refusal of an empty one are each the sort of thing
// somebody makes speak by giving it `role="status"`; it works perfectly in a manual test,
// which is what makes it a browser test rather than a code review. The other half is a
// comment-stripped source scan at `test/no-live-region.test.js`, which arrives later —
// named by the path it will occupy, so it can be followed from an editor. The two cover different failures: a scan is
// defeated by a region composed from a variable, added by an `updated` hook, or set through
// `setAttribute`, and a query cannot see a region that only appears on a code path no test
// happens to drive. DELETING EITHER LOSES SOMETHING.
//
// THE ABSENT-KEY CASE IS DRIVEN THROUGH A REAL LANGUAGE TAG rather than by calling the
// resolver directly. A host is free to push any content language, and `zz` resolves to no
// catalog this bundle ships — so the notice renders its KEYS, which is Phase 3's I-2 observed
// as a learner would observe it. Testing the resolver as a function would prove the function
// works and say nothing about whether the component goes through it.
//
// <!-- planner-discipline-allow: aria-live -->
// The live attribute is NAMED in this file, in a selector, on purpose: the check that proves
// this widget creates no live region has to be able to look for one.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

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

/**
 * Every ARIA role that carries implicit live semantics.
 *
 * Spelled out rather than derived, because the point is the CLOSED list: a role added to this
 * widget that is not here is a role nobody considered, and the assertion below is written so
 * that adding one shows up as a failure rather than as a query that quietly matched nothing.
 */
const IMPLICITLY_LIVE_ROLES = ['alert', 'status', 'log', 'marquee', 'timer'];

/** Every selector that would find a live region, however it was created. */
const LIVE_REGION_SELECTORS = [
  '[aria-live]',
  ...IMPLICITLY_LIVE_ROLES.map((role) => `[role="${role}"]`),
];

/**
 * @param {HTMLElement} element
 * @returns {HTMLElement[]}
 */
const liveRegions = (element) =>
  LIVE_REGION_SELECTORS.flatMap((selector) => all(element, selector));

describe('short-answer-unconfigured', () => {
  it('short-answer-unconfigured renders no notice and nothing operable before a configuration arrives', async () => {
    // NOT AN ERROR, AND THE DISTINCTION IS THE WHOLE OF THIS CASE. `LIFECYCLE-023` makes the
    // configuration a property a host sets, and there is a window — however short — in which
    // the element has upgraded and the property has not been written. Rendering the error
    // notice there would accuse a host of publishing broken content for the crime of setting a
    // property on the next line, and the accusation would be visible to a learner.
    const element = track(await mount(undefined));

    expect(one(element, '.notice')).toBeNull();
    expect(one(element, 'form.entry')).toBeNull();
    expect(all(element, 'input')).toHaveLength(0);
    expect(all(element, 'button')).toHaveLength(0);
  });

  it('short-answer-unconfigured still renders its own root region, so the language is right the moment content arrives', async () => {
    // The root carries `lang`, `dir` and the pushed preferences, and it exists in every state
    // including this one. A widget that rendered literally nothing here would apply the
    // content language only on the render AFTER the configuration landed, and the first paint
    // of the author's prompt would be read with the surrounding interface's phonetics.
    const element = track(await mount(undefined, { contentLanguage: 'fr' }));

    const root = one(element, '.root');
    expect(root).not.toBeNull();
    expect(root.getAttribute('lang')).toBe('fr');
  });

  it('short-answer-unconfigured is a different state from a question that failed validation', async () => {
    // Asserted as a PAIR, because the two states are only meaningfully distinct if driving one
    // of them produces something driving the other does not. Checking the notice is absent
    // above proves nothing on its own about whether the widget can produce one at all.
    const absent = track(await mount(undefined));
    const invalid = track(await mount({ itemId: 'broken' }));

    expect(one(absent, '.notice')).toBeNull();
    expect(one(invalid, '.notice')).not.toBeNull();
  });
});

describe('short-answer-notices', () => {
  it('renders the error notice, and no field at all, for content that fails the widget-supplied schema', async () => {
    // THE CASE THE REQUIREMENT IS ACTUALLY ABOUT ON THIS WIDGET. A missing prompt is not a
    // question with a piece missing — it is a box with nothing above it, and a learner will
    // type into a box. Whatever they typed would then be recorded against `broken`, a question
    // that was never published, and nothing downstream would say so.
    const element = track(await mount({ itemId: 'broken' }));

    expect(one(element, '.notice-heading').textContent.trim()).toBe(
      'This question could not be loaded',
    );
    expect(one(element, '.notice-body').textContent.trim()).toBe(
      'The question was published in a form this activity cannot read, so it has not been ' +
        'shown. This is a packaging fault, not a problem with your work. ' +
        'Ask an administrator to check the content.',
    );

    expect(all(element, 'input')).toHaveLength(0);
    expect(one(element, 'form.entry')).toBeNull();
  });

  it('refuses a configuration carrying a property the schema does not declare', async () => {
    // `additionalProperties: false` in every branch, taken as far as the renderer. A payload
    // carrying a name-shaped property is what TELEMETRY-022's mechanical half is about, and
    // the author's document is where this widget can still refuse one.
    const element = track(
      await mount(questionConfig({ learnerName: 'Ada Lovelace', answerKey: 'lower pressure' })),
    );

    expect(one(element, '.notice')).not.toBeNull();
    expect(all(element, 'input')).toHaveLength(0);
  });

  it('says what is wrong in terms an author can act on and says nothing about the learner', async () => {
    // C-1 and C-2: the fault is named, it is not the learner's, and the consequence is stated
    // before the cause. Asserted against the SHIPPED strings rather than a paraphrase, and as
    // an absence of the accusatory register rather than as a presence of a friendly one — a
    // notice that told a learner their answer was the problem would still pass every
    // assertion about the notice being present.
    const element = track(await mount({ itemId: 'broken' }));
    const body = one(element, '.notice-body').textContent.toLowerCase();

    expect(body).toContain('not a problem with your work');
    expect(body).not.toContain('your answer');
    expect(body).not.toContain('you entered');
    expect(body).not.toContain('you typed');
  });
});

describe('short-answer-empty-submission', () => {
  it('records nothing and shows a sentence, rather than disabling the control', async () => {
    // UI-SPEC E4's argument taken seriously. The button stays enabled and focusable; what an
    // empty submission produces is a message, in both channels.
    const element = track(await mount(questionConfig()));

    await submit(element);

    expect(host.events).toHaveLength(0);
    expect(one(element, '.recorded')).toBeNull();
    expect(one(element, 'button.submit').disabled).toBe(false);
    expect(one(element, '.hint').textContent.trim()).toBe('Type an answer before submitting.');
    expect(host.announcements).toEqual(['Type an answer before submitting.']);
  });

  it('treats whitespace alone as no answer, and does not trim the answers it does record', async () => {
    // THE TWO HALVES OF ONE DECISION, ASSERTED TOGETHER BECAUSE ONLY THE PAIR IS THE
    // DECISION. Emptiness is judged on the trimmed string, so a field holding three spaces is
    // refused; what is RECORDED is the original, so an answer with a leading space keeps it.
    // A change that collapsed the two — trimming the value because the check trims — would
    // pass either assertion alone.
    const element = track(await mount(questionConfig()));

    await type(element, '   ');
    await submit(element);
    expect(host.events.filter((event) => event.verb === 'item.responded')).toHaveLength(0);
    expect(one(element, '.hint')).not.toBeNull();

    await answer(element, '  lower pressure  ');
    const responded = host.events.filter((event) => event.verb === 'item.responded');
    expect(responded).toHaveLength(1);
    expect(responded[0].payload.response).toBe('  lower pressure  ');
  });

  it('clears the refusal on the next keystroke rather than leaving it standing', async () => {
    // A message saying an answer is needed, under a field that now has one, is a message that
    // is no longer true.
    const element = track(await mount(questionConfig()));

    await submit(element);
    expect(one(element, '.hint')).not.toBeNull();

    await type(element, 'B');
    expect(one(element, '.hint')).toBeNull();
  });

  it('shows no refusal before the learner has submitted anything', async () => {
    // ANTI-VACUITY, and a copywriting decision besides: a page that opens by telling a learner
    // they have not answered yet is a page that opens by complaining.
    const element = track(await mount(questionConfig()));
    expect(one(element, '.hint')).toBeNull();

    await type(element, 'Anything');
    expect(one(element, '.hint')).toBeNull();
  });
});

describe('short-answer-catalog-fallback', () => {
  it('renders the key itself, verbatim, when the catalog has no entry for it', async () => {
    // Phase 3's I-2. Never blank and never an English fallback: a raw key on screen is
    // searchable and obviously wrong, a blank notice reads as a design decision, and an
    // English fallback is worst of the three because it looks finished — a French activity
    // with three English strings reads as a completed translation to everyone except the three
    // people who notice.
    const element = track(await mount({ itemId: 'broken' }, { contentLanguage: 'zz' }));

    expect(one(element, '.notice-heading').textContent.trim()).toBe('shortAnswer.error.heading');
    expect(one(element, '.notice-body').textContent.trim()).toBe('shortAnswer.error.body');
    expect(one(element, '.notice').getAttribute('part')).toBe('notice');
    expect(one(element, '.notice-heading').getAttribute('part')).toBe('notice-heading');
    expect(one(element, '.notice-body').getAttribute('part')).toBe('notice-body');
  });

  it('shows catalog text, not the key, when the language is shipped', async () => {
    // ANTI-VACUITY for the case above: a notice that always rendered the key would satisfy it.
    // The widget core draws the notices and carries no muted "unresolved" marker: an unresolved
    // key can only come from a language this bundle ships nothing for.
    const element = track(await mount({ itemId: 'broken' }));

    expect(one(element, '.notice-heading').textContent.trim()).not.toBe(
      'shortAnswer.error.heading',
    );
    expect(one(element, '.notice-heading').textContent.trim()).not.toBe('');
    expect(one(element, '.notice-body').textContent.trim()).not.toBe('shortAnswer.error.body');
  });

  it('renders the field’s own chrome as keys too, so the fallback is not only a notice rule', async () => {
    // The label and the button are display strings on the same terms the notice is. A
    // resolver wired into one surface and not the other is the defect this case exists for,
    // and it is invisible in English.
    const element = track(await mount(questionConfig(), { contentLanguage: 'zz' }));

    expect(one(element, 'label.field-label').textContent.trim()).toBe('shortAnswer.field.label');
    expect(one(element, 'button.submit').textContent.trim()).toBe('shortAnswer.submit.label');
  });
});

describe('short-answer-live-region-absent', () => {
  it('short-answer-live-region-absent creates no live region across a complete interaction', async () => {
    // THE STATE THE INITIAL-RENDER ASSERTIONS CANNOT REACH: a region created AT SUBMISSION
    // TIME. This widget has two of them — the confirmation and the refusal — and giving either
    // a status role is the single most natural way to make a screen reader speak it. It works
    // perfectly in a manual test, which is what makes it the violation worth a browser test.
    const element = track(await mount(questionConfig()));
    expect(liveRegions(element)).toHaveLength(0);

    await answer(element, 'Because the air pressure is lower.');

    // The confirmation surface exists and was announced — so this is not passing because
    // nothing happened.
    expect(one(element, '.recorded')).not.toBeNull();
    expect(host.announcements.length).toBeGreaterThan(0);
    expect(liveRegions(element)).toHaveLength(0);

    // And again through the refusal, which is the other half of the interaction.
    await type(element, '');
    await submit(element);
    expect(one(element, '.hint')).not.toBeNull();
    expect(liveRegions(element)).toHaveLength(0);
  });

  it('short-answer-live-region-absent creates no live region in the unconfigured or error state', async () => {
    const absent = track(await mount(undefined));
    const invalid = track(await mount({ itemId: 'broken' }));

    expect(liveRegions(absent)).toHaveLength(0);
    expect(liveRegions(invalid)).toHaveLength(0);
  });

  it('short-answer-live-region-absent finds a region when one is present, so the query above is not vacuous', async () => {
    // Six selectors that matched nothing prove nothing: a typo in any of them, or a
    // `querySelectorAll` that stopped traversing the shadow root, produces exactly the empty
    // result the assertions above want. This manufactures one region per selector and requires
    // the query to find it.
    const element = track(await mount(questionConfig()));
    await settle(element);

    for (const [attribute, value] of [
      ['aria-live', 'polite'],
      ...IMPLICITLY_LIVE_ROLES.map((role) => ['role', role]),
    ]) {
      const planted = document.createElement('p');
      planted.setAttribute(attribute, value);
      element.renderRoot.append(planted);

      expect(liveRegions(element), `${attribute}="${value}"`).toHaveLength(1);

      planted.remove();
    }

    expect(liveRegions(element)).toHaveLength(0);
  });
});
