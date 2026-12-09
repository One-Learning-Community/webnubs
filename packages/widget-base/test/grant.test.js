// The capability rule, asserted against the closed set rather than against a
// sample.
//
// The fake host below implements all SIX services, including the two
// host-initiated ones a widget can never declare. That is not padding: the
// central claim is that a grant carries no key outside `DECLARABLE`, and a fake
// that only implemented the four declarable names would make that claim vacuous
// — the grant would contain nothing extra because there was nothing extra to
// contain.
//
// Every refusal assertion is about the message's content, not its wording. What
// CHAN-02 asks for is that a developer who hits the refusal knows which service,
// which widget, and which line to edit; a test that pinned the exact sentence
// would fail on every improvement to it while proving none of that.

import { describe, expect, it } from 'vitest';
import { DECLARABLE } from '../src/codes.js';
import { buildGrant } from '../src/grant.js';

const WIDGET = 'acme-flashcard';

/**
 * A host implementing the whole closed six. The two host-initiated names are
 * present precisely so their absence from a grant means something.
 */
function fakeServices() {
  return {
    readState: async () => ({ ok: true, found: false, value: undefined }),
    writeState: async () => ({ ok: true }),
    recordEvent: () => undefined,
    announce: () => undefined,
    pushPreferences: () => undefined,
    focus: () => true,
  };
}

describe('buildGrant', () => {
  it('has exactly the declarable names as its own keys, in DECLARABLE order', () => {
    const grant = buildGrant(fakeServices(), ['readState'], WIDGET);
    expect(Object.keys(grant)).toEqual(['readState', 'writeState', 'recordEvent', 'announce']);
    expect(Object.keys(grant)).toEqual([...DECLARABLE]);
  });

  it('carries no key from the two host-initiated services', () => {
    const grant = buildGrant(fakeServices(), ['readState'], WIDGET);
    expect(grant).not.toHaveProperty('pushPreferences');
    expect(grant).not.toHaveProperty('focus');
  });

  it('binds a declared name to the host function itself, not to a wrapper', () => {
    // Identity rather than behaviour: a wrapper would put an extra frame in every
    // stack trace through every granted call, for no gain.
    const services = fakeServices();
    const grant = buildGrant(services, ['readState'], WIDGET);
    expect(grant.readState).toBe(services.readState);
  });

  it('is frozen', () => {
    expect(Object.isFrozen(buildGrant(fakeServices(), ['readState'], WIDGET))).toBe(true);
  });

  it('throws from every undeclared name', () => {
    const grant = buildGrant(fakeServices(), ['readState'], WIDGET);
    expect(() => grant.writeState()).toThrow(Error);
    expect(() => grant.recordEvent()).toThrow(Error);
    expect(() => grant.announce()).toThrow(Error);
  });

  it('names the service, the widget, and the export to edit in the refusal', () => {
    const grant = buildGrant(fakeServices(), ['readState'], WIDGET);
    let thrown;
    try {
      grant.writeState();
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Error);
    expect(thrown.message).toContain('writeState');
    expect(thrown.message).toContain(WIDGET);
    expect(thrown.message).toContain('capabilities');
  });

  it('refuses through a named function, so a stack frame reads', () => {
    const grant = buildGrant(fakeServices(), ['readState'], WIDGET);
    expect(grant.writeState.name.length).toBeGreaterThan(0);
  });

  it('grants nothing for an empty declaration', () => {
    // An empty declaration is an empty grant, never a full one. This is the
    // failure direction that matters: a builder that read "no capabilities" as
    // "no restrictions" would pass every other test in this file.
    const grant = buildGrant(fakeServices(), [], 'w');
    for (const name of DECLARABLE) {
      expect(() => grant[name]()).toThrow(Error);
    }
  });

  it('reads an absent declaration exactly as an empty one', () => {
    const grant = buildGrant(fakeServices(), undefined, 'w');
    for (const name of DECLARABLE) {
      expect(() => grant[name]()).toThrow(Error);
    }
  });

  it('refuses a declared name outside the closed set, at build time', () => {
    let thrown;
    try {
      buildGrant(fakeServices(), ['readState', 'somethingElse'], 'w');
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Error);
    expect(thrown.message).toContain('somethingElse');
    for (const name of DECLARABLE) {
      expect(thrown.message).toContain(name);
    }
  });

  it('refuses a name that would otherwise reach an index operation', () => {
    // a declaration is used to index the services object, so a string
    // that names something on the prototype chain must be refused before it gets
    // there rather than after.
    expect(() => buildGrant(fakeServices(), ['__proto__'], 'w')).toThrow(Error);
    expect(() => buildGrant(fakeServices(), ['constructor'], 'w')).toThrow(Error);
  });

  it('accepts a duplicate entry', () => {
    // Harmless, and not worth a second failure mode. A widget listing a service
    // twice has made a tidiness mistake, not an authorization one.
    const services = fakeServices();
    const grant = buildGrant(services, ['readState', 'readState'], 'w');
    expect(grant.readState).toBe(services.readState);
  });
});
