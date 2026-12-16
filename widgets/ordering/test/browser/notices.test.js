// The three states a learner meets when the content is wrong or absent, the catalog fallback under
// a language this bundle does not ship, and the region this widget must not create — all against a
// real element in a real engine.
//
// WHY THIS FILE EARNS THE BROWSER COST. Every claim here is about what a learner's browser actually
// put in a shadow root. The two notices are `04-UI-SPEC.md` E5's `empty` and `error` rows, and what
// makes them right is not the string — it is that the LIST IS REPLACED rather than decorated, which
// is a question about the rendered tree. On this widget that is the sharpest it has been in the
// line: a truncated deck is visibly truncated and a short scale is still a scale, but six steps
// rendered as the four that happened to validate look exactly like a four-step sequence somebody
// meant to publish. The learner arranges those four correctly, the widget scores them against four,
// and the report is a perfect answer to a question nobody wrote. The failure is undetectable
// downstream, so it is refused here and asserted here.
//
// THE LIVE-REGION CHECK IS A DOM QUERY AND NOT A GREP, AND NEITHER REPLACES THE OTHER. `A11Y-005`
// forbids this widget creating a live region, and this file queries the rendered tree after a FULL
// INTERACTION — mount, move, move, move, submit — because the announcement is where the violation
// gets written and a region created in a move handler is invisible to an initial-render assertion.
// The other half is `widgets/ordering/test/no-live-region.test.js`, a scan of the comment-stripped
// source; it is named by PATH so it can be followed from an editor. The two cover different
// failures: a scan is defeated by a region composed from a variable, added in an `updated` hook, or
// set through an attribute setter, and a query cannot see a region that only appears on a code path
// no test happens to drive. DELETING EITHER LOSES SOMETHING.
//
// AND ON THIS WIDGET THE QUERY HALF IS THE ONE DOING THE WORK. The thing that would create a region
// here is not an incidental notice — it is the move announcement, which is the primary feedback for
// the primary operation, written in a handler that only runs when somebody actually presses
// something.
//
// THE ABSENT-KEY CASE IS DRIVEN THROUGH A REAL LANGUAGE TAG rather than by calling the resolver
// directly. A host is free to push any content language, and `zz` resolves to no catalog this
// bundle ships — so the notice renders its KEYS, which is Phase 3's I-2 observed as a learner would
// observe it. Testing the resolver as a function would prove the function works and say nothing
// about whether the component goes through it.
//
// <!-- planner-discipline-allow: aria-live -->
// The live attribute is NAMED in this file, in a selector, on purpose: the check that proves this
// widget creates no live region has to be able to look for one.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  all,
  mount,
  moveEarlier,
  one,
  orderingConfig,
  recordingHost,
  renderedLabels,
  settle,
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
 * Spelled out rather than derived, because the point is the CLOSED list: a role added to this widget
 * that is not here is a role nobody considered, and the assertion below is written so that adding
 * one shows up as a failure rather than as a query that quietly matched nothing.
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

/**
 * A configuration with one item: too few to be an ordering, and a schema violation.
 *
 * @returns {object}
 */
const oneItemOrdering = () =>
  orderingConfig({ items: [{ id: 'step-boil', label: 'The only step' }] });

/**
 * Drive a complete interaction: three moves and a submission.
 *
 * THROUGH THE CONTROLS' OWN CLICKS, not by calling a method by name. A region created by a handler
 * is only created if the handler actually runs, and a test that called the move operation directly
 * would prove the operation is clean while leaving the path a learner takes untested.
 *
 * @param {HTMLElement} element
 * @returns {Promise<void>}
 */
async function rearrangeAndSubmit(element) {
  await moveEarlier(element, 1);
  await moveEarlier(element, 2);
  await moveEarlier(element, 3);
  one(element, 'button.submit').click();
  await settle(element);
}

describe('ordering-unconfigured', () => {
  it('ordering-unconfigured renders neither notice and nothing operable before a configuration arrives', async () => {
    // NOT AN ERROR, AND THE DISTINCTION IS THE WHOLE OF THIS CASE. `LIFECYCLE-023` makes the
    // configuration a property a host sets, and there is a window — however short — in which the
    // element has upgraded and the property has not been written. Rendering the error notice there
    // would accuse a host of publishing broken content for the crime of setting a property on the
    // next line, and the accusation would be visible to a learner.
    //
    // THE PLAN'S OWN WORDING FOR THIS CASE WAS "no content renders the stated notice", AND THAT IS
    // NOT WHAT THIS WIDGET DOES OR WHAT ANY WIDGET IN THE LINE DOES. The settled behaviour is the
    // one above; the notices belong to content that is PRESENT and wrong. Recorded here rather than
    // silently resolved, because a test that had followed the wording would have locked in an
    // accusation the specification forbids.
    const element = track(await mount(undefined));

    expect(one(element, '.notice')).toBeNull();
    expect(one(element, 'fieldset.arrangement')).toBeNull();
    expect(all(element, 'li.item')).toHaveLength(0);
    expect(all(element, 'button')).toHaveLength(0);
  });

  it('ordering-unconfigured still renders its own root region, so the language is right the moment content arrives', async () => {
    // The root carries `lang`, `dir` and the pushed preferences, and it exists in every state
    // including this one. A widget that rendered literally nothing here would apply the content
    // language only on the render AFTER the configuration landed, and the first paint of the
    // author's prompt would be read with the surrounding interface's phonetics.
    const element = track(await mount(undefined, { contentLanguage: 'fr' }));

    const root = one(element, '.root');
    expect(root).not.toBeNull();
    expect(root.getAttribute('lang')).toBe('fr');
  });

  it('ordering-unconfigured is a different state from a list that failed validation', async () => {
    // Asserted as a PAIR, because the two states are only meaningfully distinct if driving one of
    // them produces something driving the other does not. Checking the notice is absent above proves
    // nothing on its own about whether the widget can produce one at all.
    const absent = track(await mount(undefined));
    const invalid = track(await mount({ itemId: 'broken', prompt: 'x', items: 'not an array' }));

    expect(one(absent, '.notice')).toBeNull();
    expect(one(invalid, '.notice')).not.toBeNull();
  });
});

describe('ordering-notices', () => {
  it('renders the empty notice for a list with too few items to put in order', async () => {
    const element = track(await mount(oneItemOrdering()));

    expect(one(element, '.notice-heading').textContent.trim()).toBe(
      'This question has nothing to put in order',
    );
    expect(one(element, '.notice-body').textContent.trim()).toBe(
      'The question was published without enough things to arrange, ' +
        'so there is nothing to show. Ask whoever published this content to correct it.',
    );
    expect(all(element, 'li.item')).toHaveLength(0);
  });

  it('renders the error notice for content that fails the widget-supplied schema', async () => {
    const element = track(await mount({ itemId: 'broken', prompt: 'x', items: 'not an array' }));

    expect(one(element, '.notice-heading').textContent.trim()).toBe(
      'This question could not be loaded',
    );
    expect(one(element, '.notice-body').textContent.trim()).toBe(
      "This activity can't be shown because its settings aren't complete or valid. " +
        "This isn't a problem with your work. " +
        'Please let your instructor or the site administrator know.',
    );
  });

  it('renders no list and no partial list when only some items are usable', async () => {
    // THE CASE THE REQUIREMENT IS ACTUALLY ABOUT, and the one whose failure is invisible. Three good
    // items and one malformed one is not a sequence with a bad step in it — it is a sequence nobody
    // wrote, and a learner who arranges the three that happened to parse has answered a different
    // question from the one that was published, with nothing anywhere saying so.
    const element = track(
      await mount(
        orderingConfig({
          items: [
            { id: 'step-boil', label: 'Boil the water' },
            { id: 'step-pour', label: 'Pour it over the leaves' },
            { id: 'step-wait', label: 'Wait three minutes' },
            { id: 'step-strain', label: 42 },
          ],
        }),
      ),
    );

    expect(one(element, 'ol.items')).toBeNull();
    expect(all(element, 'li.item')).toHaveLength(0);
    expect(element.renderRoot.textContent).not.toContain('Boil the water');
    expect(one(element, '.notice')).not.toBeNull();
  });

  it('refuses a list with two items called the same thing, which the schema cannot', async () => {
    // ── THE CONSTRAINT NO KEYWORD IN THIS DIALECT CAN EXPRESS ──
    //
    // `uniqueItems` compares WHOLE OBJECTS, so two items with the same `id` and different labels
    // are distinct to it and the document validates clean. There is no uniqueness-by-property
    // keyword in JSON Schema 2020-12, and `FORM-041` forbids `pattern` in a form schema outright
    // — its own remedy names widget code as the place a constraint like this belongs.
    //
    // ── WHY IT IS REFUSED RATHER THAN COPED WITH, MEASURED ──
    //
    //   decodeState(encodeStateValue(['b','a','a']), ['a','a','b'])
    //     → {discarded: true, reason: 'duplicate-item'}
    //   scoreArrangement(['a','a','b'], ['a','a','b'])
    //     → 1, having collapsed two items into one
    //
    // The first decides it. The learner's saved arrangement is discarded on EVERY restore, so
    // their work never survives a reload — and the reason reported is `duplicate-item`, which
    // `src/state.js` documents as a statement about the RECORD that does not depend on the
    // content at all. So the operator hunts a corrupt record while the fault is in the author's
    // list. That misattribution is what makes this unfindable rather than merely broken.
    const element = track(
      await mount(
        orderingConfig({
          items: [
            { id: 'step-boil', label: 'Boil the water' },
            { id: 'step-boil', label: 'Boil it again' },
            { id: 'step-wait', label: 'Wait three minutes' },
          ],
        }),
      ),
    );

    // The PACKAGING notice, not a third one: "published in a form this activity cannot read" is
    // true of a list with two items called the same thing, and a specific sentence would be
    // claiming this is a different KIND of mistake from the others that notice covers.
    expect(one(element, '.notice-heading').textContent.trim()).toBe(
      'This question could not be loaded',
    );
    // AND NO LIST AT ALL. A list rendered with two rows carrying the same identifier is the
    // failure — the learner arranges it, the arrangement is discarded on the next mount, and
    // nothing tells anybody.
    expect(one(element, 'ol.items')).toBeNull();
    expect(all(element, 'li.item')).toHaveLength(0);
    expect(element.renderRoot.textContent).not.toContain('Boil the water');
  });

  it('still accepts a list whose LABELS repeat, which is an author’s business', async () => {
    // ANTI-VACUITY, AND A REAL BOUNDARY RATHER THAN A CEREMONIAL ONE. The constraint is on
    // IDENTIFIERS. Two rows that read the same are a question a learner may find hard and a
    // report can still explain — the response is identifiers, the codec round-trips, the score
    // is correct. A check written against labels would refuse content that works, which is the
    // widget taking a pedagogical position it has no business taking.
    const element = track(
      await mount(
        orderingConfig({
          items: [
            { id: 'step-stir-1', label: 'Stir' },
            { id: 'step-stir-2', label: 'Stir' },
            { id: 'step-wait', label: 'Wait three minutes' },
          ],
        }),
      ),
    );

    expect(one(element, '.notice')).toBeNull();
    expect(all(element, 'li.item')).toHaveLength(3);
  });

  it('routes a malformed items field to the error notice and not to the specific one', async () => {
    // THE PRECEDENCE ARGUMENT RUN THE RIGHT WAY ROUND, transcribed from the Rating's own correction.
    // `items: 'not an array'` has zero items by any measurement, so a length check alone routes it
    // to "published without enough things to arrange" — a sentence that sends its author off to add
    // items to a file whose real fault is that it is not a question at all. The specific notice is
    // for a list that is too SHORT; a list that is the wrong SHAPE is a packaging fault.
    const malformed = track(await mount({ itemId: 'broken', prompt: 'x', items: 'not an array' }));
    const tooShort = track(await mount(oneItemOrdering()));

    expect(one(malformed, '.notice-heading').textContent.trim()).toBe(
      'This question could not be loaded',
    );
    expect(one(tooShort, '.notice-heading').textContent.trim()).toBe(
      'This question has nothing to put in order',
    );
  });

  it('says what is wrong in terms an author can act on and says nothing about the learner', async () => {
    // C-1 and C-2: the fault is named, it is not the learner's, and the consequence is stated before
    // the cause. Asserted against the SHIPPED strings rather than a paraphrase, and as an absence of
    // the accusatory register rather than as a presence of a friendly one — a notice that told a
    // learner their arrangement was the problem would still pass every assertion about the notice
    // being present.
    const element = track(await mount({ itemId: 'broken', prompt: 'x', items: 'not an array' }));
    const body = one(element, '.notice-body').textContent.toLowerCase();

    expect(body).toContain("isn't a problem with your work");
    expect(body).not.toContain('your answer');
    expect(body).not.toContain('your order');
    expect(body).not.toContain('you arranged');
  });
});

describe('ordering-catalog-fallback', () => {
  it('renders the key itself, verbatim, when the catalog has no entry for it', async () => {
    // Phase 3's I-2. Never blank and never an English fallback: a raw key on screen is searchable
    // and obviously wrong, a blank notice reads as a design decision, and an English fallback is
    // worst of the three because it looks finished.
    const element = track(await mount(oneItemOrdering(), { contentLanguage: 'zz' }));

    expect(one(element, '.notice-heading').textContent.trim()).toBe('ordering.empty.heading');
    expect(one(element, '.notice-body').textContent.trim()).toBe('ordering.empty.body');
  });

  it('keeps the notice parts, with the key as the heading and body text', async () => {
    // The widget core draws the notices and carries no muted "unresolved" marker: every key the
    // base reads is in this catalog, so an unresolved key can only come from a language this
    // bundle ships nothing for. The key still shows verbatim, and the notice still carries the
    // published parts a host styles it by.
    const element = track(await mount(oneItemOrdering(), { contentLanguage: 'zz' }));

    expect(one(element, '.notice').getAttribute('part')).toBe('notice');
    expect(one(element, '.notice-heading').getAttribute('part')).toBe('notice-heading');
    expect(one(element, '.notice-body').getAttribute('part')).toBe('notice-body');
    expect(one(element, '.notice-heading').textContent.trim()).toBe('ordering.empty.heading');
    expect(one(element, '.notice-body').textContent.trim()).toBe('ordering.empty.body');
  });

  it('shows catalog text, not the key, when the language is shipped', async () => {
    // ANTI-VACUITY for the case above: a notice that always rendered the key would satisfy it.
    const element = track(await mount(oneItemOrdering()));

    expect(one(element, '.notice-heading').textContent.trim()).not.toBe('ordering.empty.heading');
    expect(one(element, '.notice-heading').textContent.trim()).not.toBe('');
    expect(one(element, '.notice-body').textContent.trim()).not.toBe('ordering.empty.body');
  });

  it('renders a control name it cannot resolve as the key, never as a blank name', async () => {
    // THE SAME RULE WHERE IT MATTERS MOST ON THIS WIDGET. A blank notice is an unhelpful sentence; a
    // blank accessible name is a BUTTON NOBODY CAN IDENTIFY, on a widget operated entirely through
    // those buttons. The key on screen is what makes the gap reportable.
    const element = track(await mount(orderingConfig(), { contentLanguage: 'zz' }));

    const control = all(element, 'button.move')[0];
    // The printed words are the icon control's tooltip (widget polish, 2026-12-14).
    expect(control.dataset.tip).toBe('ordering.move.earlier.label');
    expect(control.getAttribute('aria-label')).toBe('ordering.move.earlier.name');
    expect(one(element, 'button.submit').textContent.trim()).toBe('ordering.submit.label');
  });
});

describe('ordering-live-region-absent', () => {
  it('creates no live region across a complete interaction', async () => {
    // THE STATE THE INITIAL-RENDER ASSERTIONS CANNOT REACH: a region created AT MOVE TIME. Creating
    // one to carry the move announcement is the single most natural way to implement announcing a
    // reorder — it is what somebody reaching for the obvious solution writes — and it works
    // perfectly in a manual test, which is what makes it the violation worth a browser test rather
    // than a code review.
    const element = track(await mount(orderingConfig()));
    expect(liveRegions(element)).toHaveLength(0);

    await rearrangeAndSubmit(element);

    // The announcements really happened, so the absence above is not the absence of any
    // announcement at all.
    expect(host.announcements.length).toBeGreaterThan(0);
    expect(one(element, '.recorded')).not.toBeNull();
    expect(renderedLabels(element)).toHaveLength(4);
    expect(liveRegions(element)).toHaveLength(0);
  });

  it('creates no live region in the empty or error state', async () => {
    const empty = track(await mount(oneItemOrdering()));
    const invalid = track(await mount({ itemId: 'broken', prompt: 'x', items: 'not an array' }));

    expect(liveRegions(empty)).toHaveLength(0);
    expect(liveRegions(invalid)).toHaveLength(0);
  });

  it('finds a region when one is present, so the query above is not vacuous', async () => {
    // Six selectors that matched nothing prove nothing: a typo in any of them, or a
    // `querySelectorAll` that stopped traversing the shadow root, produces exactly the empty result
    // the assertions above want. This manufactures one region per selector and requires the query to
    // find it.
    const element = track(await mount(orderingConfig()));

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
