// The three preference properties are pushed BY the host and are not reachable THROUGH
// the grant — asserted as the grant's own key list.
//
// ── WHY A NODE TEST IS THE RIGHT PLACE FOR THIS ──
//
// The question is what keys an object has. It is not a question about rendering, about a
// shadow root, about a media feature, or about anything an engine answers differently from
// any other engine, so a browser would add a Playwright start and nothing else. The rest of
// the preference work is in `test/browser/preferences.test.js` for the opposite reason: a
// media feature has no meaning outside an engine that has one. Splitting on that line is
// the same directory convention `packages/viewer/vitest.config.ts` states — a file directly
// under `test/` runs in the node project, a file under `test/browser/` runs in a browser —
// and `packages/conformance/test/widget-root.test.js` records the same distinction for the
// `test` versus `tests` split one package over.
//
// ── WHAT IS ACTUALLY AT RISK ──
//
// A11Y-010 and A11Y-011 oblige the host to SUPPLY three properties, and LIFECYCLE-023 says
// when. None of the three is a service, none is declarable, and a widget never asks for
// them: the host assigns them onto the element and CHANNEL-008 closes the declarable set at
// four. The failure this file exists to make loud is a later hand deciding the tidy place
// for a preference is the object the widget already holds — a `pushPreferences`, a
// `preferences`, a `getContrast`. That would widen the declarable set by accident, with no
// requirement behind it, and every existing test would stay green because a wider grant
// breaks nothing a widget does.
//
// `packages/widget-base/test/grant.test.js` asserts exactly this invariant for the default
// host. The reference viewer is the host this project points third parties at, and it
// should not be the one where the invariant is merely believed.
//
// ── WHAT THIS FILE ADDS THAT THE BROWSER TIER CANNOT, MEASURED ──
//
// Two browser cases already compare the grant's key list to the same four:
// `test/browser/end-to-end.test.js` and `test/browser/viewer-boot.test.js`. So this file
// was probed against the failure it is really for — a grant built by enumerating the BOUND
// SERVICES instead of the closed declarable list — and the result is why it exists. Under
// that change the whole browser project stayed GREEN, all 138 cases, and this file went
// RED. The reason is that the viewer's binding happens to carry exactly the declarable
// four today, so a grant built from the binding and a grant built from the list are the
// same object, and a case that observes a real widget's real grant cannot tell them apart.
// It becomes able to tell them apart on the day somebody adds a host-initiated member to
// the binding — which is the day it stops being able to report it.
//
// The stand-in below is wider than four for that reason, and the discrimination is asserted
// rather than described.
//
// ── ORDERED, NOT FOUR PRESENCE CHECKS ──
//
// The assertion below is one comparison against an ordered list, following that same file.
// Four `toHaveProperty` checks would pass against a grant carrying a fifth key, which is
// precisely the change being guarded against. Order is included because both this host and
// the substrate build their grant by walking their declarable list, so key order IS the
// list's order — and `packages/viewer/test/protocol-parity.test.js` already pins the two
// lists to each other, which makes the order a fact rather than an accident.

import { describe, expect, it } from 'vitest';

import { buildViewerGrant } from '../src/index.js';

/** The four names CHANNEL-008 closes the declarable set at, in the order it closes them. */
const DECLARABLE = ['readState', 'writeState', 'recordEvent', 'announce'];

/** A widget's name, used only in refusals. */
const WIDGET = 'vendor-thing';

/**
 * A bound service object carrying MORE than the four, which is the whole test.
 *
 * The viewer's real `bindFor` returns exactly the declarable four today, so a stand-in that
 * also returned four could not distinguish a builder that walks the closed list from one
 * that enumerates whatever it was handed — the two would agree on every input. The extra
 * members are named after the two host-initiated operations the substrate's own binding
 * carries plus a preference-shaped one, so this stand-in is the shape the viewer's binding
 * would have on the day somebody adds one.
 *
 * @returns {Record<string, Function>}
 */
function boundWithExtras() {
  return {
    readState: async () => ({ ok: true, found: false, value: undefined }),
    writeState: async () => ({ ok: true }),
    recordEvent: () => undefined,
    announce: () => undefined,

    pushPreferences: () => undefined,
    focus: () => true,
    contrast: () => 'no-preference',
  };
}

describe('the viewer grant carries no preference member', () => {
  it('has exactly the four declarable names as its own keys, in order', () => {
    const grant = buildViewerGrant(boundWithExtras(), ['readState'], WIDGET, () => {});

    expect(Object.keys(grant)).toEqual(DECLARABLE);
  });

  it('drops every member of the binding that is not declarable, whatever the widget asked for', () => {
    // Asked for ALL FOUR, so nothing below can be explained by attenuation. A widget with
    // the widest authority this protocol grants still cannot reach a host-initiated
    // operation, because the operation is not on the list the grant is built from.
    const grant = buildViewerGrant(boundWithExtras(), [...DECLARABLE], WIDGET, () => {});

    expect(Object.keys(grant)).toEqual(DECLARABLE);
    expect(grant).not.toHaveProperty('pushPreferences');
    expect(grant).not.toHaveProperty('focus');
    expect(grant).not.toHaveProperty('contrast');
    expect(grant).not.toHaveProperty('reducedMotion');
    expect(grant).not.toHaveProperty('contentLanguage');
  });

  it('is frozen, so a widget cannot add the member itself', () => {
    // The other direction of the same boundary. An unfrozen grant would let a widget write
    // a name onto the object it holds and then read it back, which proves nothing about the
    // host but would make any assertion taken from a widget's own view of its grant
    // meaningless.
    expect(Object.isFrozen(buildViewerGrant(boundWithExtras(), [], WIDGET, () => {}))).toBe(true);
  });

  it('the stand-in really did carry more than four, so the comparison had something to drop', () => {
    // ANTI-VACUITY. Every assertion above is satisfied by a builder handed a four-member
    // object, and satisfied for the wrong reason. This is the case that says the input was
    // wider than the output.
    expect(Object.keys(boundWithExtras()).length).toBeGreaterThan(DECLARABLE.length);
  });
});
