// What the suite's own host delivers to a widget, and what it must not touch on the way.
//
// The suite is the party that grades LIFECYCLE-023, so the suite's host has to satisfy
// it. Until this file existed, nothing here checked that: `pushPreferences` assigned an
// object onto a name of its own invention, no reference widget read that name, and a
// widget that ignored the push entirely would have been graded identically to one that
// honoured it. The requirement was enforced by a host that did not meet it.
//
// EVIDENCE IS A VALUE READ BACK OFF THE ELEMENT, NEVER A RECORD THAT THE PUSH RAN. The
// host keeps a diagnostic log of its own pushes and that log is deliberately not read
// here: it proves the code path executed, which is a fact about the host's control flow
// and not about what arrived on the widget. An assertion over that log stays green when
// the assignment target is misspelled, which is the whole defect this file closes.
//
// `in` AS WELL AS THE VALUE, IN EVERY CASE. A property left undefined is a property the
// widget's own default answers — silently, and in either direction. `false` and absent
// are the same to a widget that initialises its own field to `false`, and they are not
// the same fact: one is the embedding's answer and the other is nobody's.
//
// THE SECOND SUBJECT IS A NEGATIVE CONTROL, NOT A SECOND HAPPY PATH. The MCQ declared
// `preferences()` as a method and called it during render. A host assigning an object
// over that name replaces the method with a plain object, the widget throws on its first
// render, and the tier reports every requirement it needed a mounted widget for as
// "cannot tell". That was measured. The collision case reproduces the MCQ's exact shape
// so the defect cannot come back unobserved.
//
// THE FIXTURES ARE BUILT HERE AND IMPORT NOTHING OF OURS. Reaching for a real widget, or
// for the reference substrate, would make this file fail for reasons that have nothing to
// do with the host — and CONF-01 forbids the second one outright: a suite that imported
// the implementation it grades could not fail that implementation.
// `conformance-suite-must-not-import-widget-base` in `.dependency-cruiser.cjs` enforces
// it rather than trusting it, and this file sits inside that rule's scope.
//
// This spec lives in `test/` (singular). `packages/conformance/tests/` is the Playwright
// directory, and the root `vitest.config.ts` node project includes
// `packages/*/test/**/*.test.{js,ts}`. Nothing here needs a browser: `pushPreferences`
// takes whatever object it is handed, and `mount()` — which does need a document — is
// deliberately out of scope for this file.

import { describe, expect, it } from 'vitest';

import {
  DEFAULT_LANGUAGE,
  DEFAULT_PREFERENCES,
  createMinimalHost,
} from '../src/host/minimal-host.js';

/** The three properties LIFECYCLE-023 names, by way of A11Y-010 and A11Y-011. */
const PUSHED = ['contentLanguage', 'reducedMotion', 'contrast'];

/** The four states A11Y-011 allows `contrast` to carry. */
const CONTRAST_STATES = ['no-preference', 'more', 'less', 'custom'];

/**
 * A stand-in for a widget element, with nothing on it but the members a real element
 * would already have.
 *
 * `lang` starts as the empty string because that is what an unset `lang` reflects as on
 * a real HTMLElement, and the assertion this fixture serves is that the push leaves it
 * alone. A host writing a document language onto `lang` produces a value a widget cannot
 * use as evidence: `lang` is a real property on every element and carries an inherited
 * answer whether or not any host supplied one.
 *
 * @returns {object}
 */
function plainElement() {
  return { lang: '' };
}

/**
 * The three pushed properties, read off an element, with their presence alongside.
 *
 * @param {object} element
 * @returns {object}
 */
function snapshot(element) {
  return {
    contentLanguage: element.contentLanguage,
    reducedMotion: element.reducedMotion,
    contrast: element.contrast,
    pushed: PUSHED.every((name) => name in element),
  };
}

describe('the minimal host preference push delivers what LIFECYCLE-023 names', () => {
  it('lands the three named properties on the element, each present and not merely undefined', () => {
    const host = createMinimalHost();
    const element = plainElement();

    host.pushPreferences(element);

    expect(snapshot(element)).toEqual({
      contentLanguage: DEFAULT_LANGUAGE,
      reducedMotion: DEFAULT_PREFERENCES.reducedMotion,
      contrast: DEFAULT_PREFERENCES.contrast,
      pushed: true,
    });

    // Stated one at a time as well as together, because the object comparison above is
    // written against the same constants the host reads and would be satisfied by three
    // `undefined`s if those constants ever lost their members.
    expect('contentLanguage' in element).toBe(true);
    expect('reducedMotion' in element).toBe(true);
    expect('contrast' in element).toBe(true);
    expect(typeof element.contentLanguage).toBe('string');
    expect(typeof element.reducedMotion).toBe('boolean');
    expect(CONTRAST_STATES).toContain(element.contrast);
  });

  it('carries the host options through to the element rather than the fixed defaults', () => {
    const host = createMinimalHost({
      language: 'cy',
      preferences: { reducedMotion: true, contrast: 'more' },
    });
    const element = plainElement();

    host.pushPreferences(element);

    expect(snapshot(element)).toEqual({
      contentLanguage: 'cy',
      reducedMotion: true,
      contrast: 'more',
      pushed: true,
    });
  });

  it('fills the member a partial preferences object omitted', () => {
    // THE OPTION'S OWN TYPE MAKES BOTH MEMBERS OPTIONAL, and a whole-object default fires
    // only for `undefined` — so `{reducedMotion: true}` used to deliver
    // `contrast: undefined`. `'contrast' in element` was still `true`, which is what the
    // presence checks above read, so the value sat outside A11Y-011's four states while
    // every existing case stayed green. `pushPreferences` claims "EVERY BRANCH SETS BOTH
    // PREFERENCES, INCLUDING THE NOT-PREFERRED ONE"; this is the branch that made it false.
    const element = plainElement();

    createMinimalHost({ preferences: { reducedMotion: true } }).pushPreferences(element);

    // The member that WAS supplied is carried through — the anti-vacuity half, without
    // which a host that ignored the option entirely would satisfy the line below.
    expect(element.reducedMotion).toBe(true);
    expect(CONTRAST_STATES).toContain(element.contrast);
    expect(element.contrast).toBe(DEFAULT_PREFERENCES.contrast);

    // The other direction, so neither member is filled only by accident of which one the
    // implementation happens to read first.
    const second = plainElement();
    createMinimalHost({ preferences: { contrast: 'more' } }).pushPreferences(second);

    expect(second.contrast).toBe('more');
    expect(typeof second.reducedMotion).toBe('boolean');
    expect(second.reducedMotion).toBe(DEFAULT_PREFERENCES.reducedMotion);
  });

  it('does not throw at a widget for `preferences: null`, in a host whose contract is that it does not throw', () => {
    // `preferences = DEFAULT_PREFERENCES` fires for `undefined` and NOT for `null`, so the
    // destructure below used to raise a `TypeError` out of the suite's own host. A widget
    // graded by a host that threw during mount is a widget reported as "cannot tell".
    const element = plainElement();

    expect(() => createMinimalHost({ preferences: null }).pushPreferences(element)).not.toThrow();
    expect(snapshot(element)).toEqual({
      contentLanguage: DEFAULT_LANGUAGE,
      reducedMotion: DEFAULT_PREFERENCES.reducedMotion,
      contrast: DEFAULT_PREFERENCES.contrast,
      pushed: true,
    });
  });

  it('assigns no object-shaped preference bag and leaves the element `lang` untouched', () => {
    const host = createMinimalHost();
    const element = plainElement();

    host.pushPreferences(element);

    // A11Y-011 names two media features and no container for them. An unnamespaced bag
    // is a name the host invented, and every invented name is a name some widget owns.
    expect('preferences' in element).toBe(false);
    expect(element.lang).toBe('');
  });
});

describe('the minimal host preference push does not overwrite a member the widget owns', () => {
  /**
   * The MCQ's exact shape: `preferences` declared as a method on the class and called
   * during render. Written out here rather than imported, because the point is the
   * collision and not the widget.
   */
  class WidgetDeclaringPreferencesAsAMethod {
    lang = '';

    preferences() {
      return '--wn-motion-duration:0ms';
    }

    render() {
      return this.preferences();
    }
  }

  it('leaves a `preferences()` method callable after the push', () => {
    const host = createMinimalHost();
    const element = new WidgetDeclaringPreferencesAsAMethod();

    host.pushPreferences(element);

    expect(typeof element.preferences).toBe('function');
    // The failing render, spelled out: this is the call that threw and left the tier
    // unable to mount the widget at all.
    expect(() => element.render()).not.toThrow();
    expect(element.render()).toBe('--wn-motion-duration:0ms');
  });

  it('still delivers all three named properties to a widget carrying that method', () => {
    const host = createMinimalHost();
    const element = new WidgetDeclaringPreferencesAsAMethod();

    host.pushPreferences(element);

    expect(snapshot(element)).toEqual({
      contentLanguage: DEFAULT_LANGUAGE,
      reducedMotion: DEFAULT_PREFERENCES.reducedMotion,
      contrast: DEFAULT_PREFERENCES.contrast,
      pushed: true,
    });
  });
});
