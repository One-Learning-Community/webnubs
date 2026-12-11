// The three states a learner meets when the content is wrong or absent, the catalog fallback
// under a language this bundle does not ship, and the region this widget must not create —
// all against a real element in a real engine.
//
// WHY THIS FILE EARNS THE BROWSER COST. Every claim here is about what a learner's browser
// actually put in a shadow root. The two notices are `04-UI-SPEC.md` E5's `empty` and `error`
// rows, and what makes them right is not the string — it is that the SCALE IS REPLACED rather
// than decorated, which is a question about the rendered tree. On this widget that is sharper
// than on the Flashcard: a truncated deck is visibly truncated, but a five-point scale
// rendered as the three points that happened to validate looks exactly like a three-point
// scale somebody meant to publish, to the learner and to everyone reading the report
// afterwards. The failure is undetectable downstream, so it is refused here and asserted here.
//
// THE LIVE-REGION CHECK IS A DOM QUERY AND NOT A GREP, AND NEITHER REPLACES THE OTHER.
// `A11Y-005` forbids this widget creating a live region, and this file queries the rendered
// tree after a FULL INTERACTION — mount, choose, choose again — because the announcement is
// where the violation gets written and a region created in a change handler is invisible to
// an initial-render assertion. The other half is `test/no-live-region.test.js`, written after this file —
// named by PATH, so it can be followed from an editor. Its own header names this file back. The two
// cover different failures: a scan is defeated by a region composed from a variable, added by
// an `updated` hook, or set through `setAttribute`, and a query cannot see a region that only
// appears on a code path no test happens to drive. DELETING EITHER LOSES SOMETHING.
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

import { all, mount, one, recordingHost, scaleConfig, settle } from './fixture.js';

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

/**
 * Drive a complete interaction: pick a point, then change the answer.
 *
 * THROUGH THE PLATFORM'S OWN CHANGE EVENT, not by calling a method by name. A region created
 * by a handler is only created if the handler actually runs, and a test that called
 * `choosePoint` directly would prove the handler is clean while leaving the path a learner
 * takes untested.
 *
 * @param {HTMLElement} element
 * @returns {Promise<void>}
 */
async function chooseTwoPoints(element) {
  const inputs = all(element, 'input[type="radio"]');
  inputs[3].click();
  await settle(element);
  inputs[1].click();
  await settle(element);
}

describe('rating-unconfigured', () => {
  it('rating-unconfigured renders neither notice and nothing operable before a configuration arrives', async () => {
    // NOT AN ERROR, AND THE DISTINCTION IS THE WHOLE OF THIS CASE. `LIFECYCLE-023` makes the
    // configuration a property a host sets, and there is a window — however short — in which
    // the element has upgraded and the property has not been written. Rendering the error
    // notice there would accuse a host of publishing broken content for the crime of setting
    // a property on the next line, and the accusation would be visible to a learner.
    const element = track(await mount(undefined));

    expect(one(element, '.notice')).toBeNull();
    expect(one(element, '.scale')).toBeNull();
    expect(all(element, 'input')).toHaveLength(0);
  });

  it('rating-unconfigured still renders its own root region, so the language is right the moment content arrives', async () => {
    // The root carries `lang`, `dir` and the pushed preferences, and it exists in every state
    // including this one. A widget that rendered literally nothing here would apply the
    // content language only on the render AFTER the configuration landed, and the first paint
    // of the author's prompt would be read with the surrounding interface's phonetics.
    const element = track(await mount(undefined, { contentLanguage: 'fr' }));

    const root = one(element, '.root');
    expect(root).not.toBeNull();
    expect(root.getAttribute('lang')).toBe('fr');
  });

  it('rating-unconfigured is a different state from a scale that failed validation', async () => {
    // Asserted as a PAIR, because the two states are only meaningfully distinct if driving
    // one of them produces something driving the other does not. Checking the notice is
    // absent above proves nothing on its own about whether the widget can produce one at all.
    const absent = track(await mount(undefined));
    const invalid = track(await mount({ points: 'not an array' }));

    expect(one(absent, '.notice')).toBeNull();
    expect(one(invalid, '.notice')).not.toBeNull();
  });
});

describe('rating-notices', () => {
  it('renders the empty notice for a scale with too few points to choose between', async () => {
    const element = track(
      await mount(scaleConfig({ points: [{ id: 'only', label: 'The only point' }] })),
    );

    expect(one(element, '.notice-heading').textContent.trim()).toBe(
      'This question has nothing to choose from',
    );
    expect(one(element, '.notice-body').textContent.trim()).toBe(
      'The question was published without any answers to pick between. ' +
        'There is nothing to show. Ask whoever published this content to correct it.',
    );
  });

  it('renders the error notice for content that fails the widget-supplied schema', async () => {
    const element = track(await mount({ itemId: 'broken', points: 'not an array' }));

    expect(one(element, '.notice-heading').textContent.trim()).toBe(
      'This question could not be loaded',
    );
    expect(one(element, '.notice-body').textContent.trim()).toBe(
      'The question was published in a form this activity cannot read, so it has not been ' +
        'shown. This is a packaging fault, not a problem with your work. ' +
        'Ask an administrator to check the content.',
    );
  });

  it('renders no scale and no partial scale when only some points are usable', async () => {
    // THE CASE THE REQUIREMENT IS ACTUALLY ABOUT, and the one whose failure is invisible. Four
    // good points and one malformed one is not a scale with a bad point in it — it is a scale
    // nobody wrote, and a learner answering the four that happened to parse has answered a
    // different question from the one that was published, with nothing anywhere saying so.
    const element = track(
      await mount(
        scaleConfig({
          points: [
            { id: 'disagree-strong', label: 'Strongly disagree' },
            { id: 'disagree', label: 'Disagree' },
            { id: 'neutral-point', label: 'Neither agree nor disagree' },
            { id: 'agree', label: 'Agree' },
            { id: 'agree-strong', label: 42 },
          ],
        }),
      ),
    );

    expect(one(element, '.scale')).toBeNull();
    expect(all(element, 'input')).toHaveLength(0);
    expect(element.renderRoot.textContent).not.toContain('Strongly disagree');
    expect(one(element, '.notice')).not.toBeNull();
  });

  it('routes a malformed points field to the error notice and not to the specific one', async () => {
    // THE PRECEDENCE ARGUMENT RUN THE RIGHT WAY ROUND, and the regression this case exists
    // for. `points: 'not an array'` has zero points by any measurement, so a length check
    // alone routes it to "published without any answers to pick between" — a sentence that
    // sends its author off to add points to a file whose real fault is that it is not a
    // question at all. The specific notice is for a scale that is too SHORT; a scale that is
    // the wrong SHAPE is a packaging fault.
    const malformed = track(await mount({ itemId: 'broken', points: 'not an array' }));
    const tooShort = track(
      await mount(scaleConfig({ points: [{ id: 'only', label: 'The only point' }] })),
    );

    expect(one(malformed, '.notice-heading').textContent.trim()).toBe(
      'This question could not be loaded',
    );
    expect(one(tooShort, '.notice-heading').textContent.trim()).toBe(
      'This question has nothing to choose from',
    );
  });

  it('says what is wrong in terms an author can act on and says nothing about the learner', async () => {
    // C-1 and C-2: the fault is named, it is not the learner's, and the consequence is stated
    // before the cause. Asserted against the SHIPPED strings rather than a paraphrase, and as
    // an absence of the accusatory register rather than as a presence of a friendly one — a
    // notice that told a learner their answer was the problem would still pass every
    // assertion about the notice being present.
    const element = track(await mount({ itemId: 'broken', points: 'not an array' }));
    const body = one(element, '.notice-body').textContent.toLowerCase();

    expect(body).toContain('not a problem with your work');
    expect(body).not.toContain('your answer');
    expect(body).not.toContain('you entered');
    expect(body).not.toContain('you selected');
  });
});

describe('rating-catalog-fallback', () => {
  it('rating-catalog-fallback renders the key itself, verbatim, when the catalog has no entry for it', async () => {
    // Phase 3's I-2. Never blank and never an English fallback: a raw key on screen is
    // searchable and obviously wrong, a blank notice reads as a design decision, and an
    // English fallback is worst of the three because it looks finished — a French activity
    // with three English strings reads as a completed translation to everyone except the
    // three people who notice.
    const element = track(
      await mount(scaleConfig({ points: [{ id: 'only', label: 'The only point' }] }), {
        contentLanguage: 'zz',
      }),
    );

    expect(one(element, '.notice-heading').textContent.trim()).toBe('rating.empty.heading');
    expect(one(element, '.notice-body').textContent.trim()).toBe('rating.empty.body');
  });

  it('rating-catalog-fallback keeps the notice parts, with the key as the heading and body text', async () => {
    // The widget core draws the notices and carries no muted "unresolved" marker: every key the
    // base reads is in this catalog, so an unresolved key can only come from a language this
    // bundle ships nothing for. The key still shows verbatim, and the notice still carries the
    // published parts a host styles it by.
    const element = track(
      await mount(scaleConfig({ points: [{ id: 'only', label: 'The only point' }] }), {
        contentLanguage: 'zz',
      }),
    );

    expect(one(element, '.notice').getAttribute('part')).toBe('notice');
    expect(one(element, '.notice-heading').getAttribute('part')).toBe('notice-heading');
    expect(one(element, '.notice-body').getAttribute('part')).toBe('notice-body');
    expect(one(element, '.notice-heading').textContent.trim()).toBe('rating.empty.heading');
    expect(one(element, '.notice-body').textContent.trim()).toBe('rating.empty.body');
  });

  it('rating-catalog-fallback shows catalog text, not the key, when the language is shipped', async () => {
    // ANTI-VACUITY for the case above: a notice that always rendered the key would satisfy it.
    const element = track(
      await mount(scaleConfig({ points: [{ id: 'only', label: 'The only point' }] })),
    );

    expect(one(element, '.notice-heading').textContent.trim()).not.toBe('rating.empty.heading');
    expect(one(element, '.notice-heading').textContent.trim()).not.toBe('');
    expect(one(element, '.notice-body').textContent.trim()).not.toBe('rating.empty.body');
  });
});

describe('rating-live-region-absent', () => {
  it('rating-live-region-absent creates no live region across a complete interaction', async () => {
    // THE STATE THE INITIAL-RENDER ASSERTIONS CANNOT REACH: a region created AT SELECTION
    // TIME. Creating one to carry the announcement is the single most natural way to
    // implement announcing a choice — it is what somebody reaching for the obvious solution
    // writes — and it works perfectly in a manual test, which is what makes it the violation
    // worth a browser test rather than a code review.
    const element = track(await mount(scaleConfig()));
    expect(liveRegions(element)).toHaveLength(0);

    await chooseTwoPoints(element);

    expect(host.announcements.length).toBeGreaterThan(0);
    expect(liveRegions(element)).toHaveLength(0);
  });

  it('rating-live-region-absent creates no live region in the empty or error state', async () => {
    const empty = track(
      await mount(scaleConfig({ points: [{ id: 'only', label: 'The only point' }] })),
    );
    const invalid = track(await mount({ itemId: 'broken', points: 'not an array' }));

    expect(liveRegions(empty)).toHaveLength(0);
    expect(liveRegions(invalid)).toHaveLength(0);
  });

  it('rating-live-region-absent finds a region when one is present, so the query above is not vacuous', async () => {
    // Six selectors that matched nothing prove nothing: a typo in any of them, or a
    // `querySelectorAll` that stopped traversing the shadow root, produces exactly the empty
    // result the assertions above want. This manufactures one region per selector and
    // requires the query to find it.
    const element = track(await mount(scaleConfig()));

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
