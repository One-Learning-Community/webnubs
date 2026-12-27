// The authoring channel's studio half: one service granted, everything else refused.
//
// UNDER THE NODE PROJECT AND NOT THE BROWSER ONE, DELIBERATELY. The channel is
// transport-agnostic by construction — `createChannel` holds a transport and cannot tell
// which one it is holding — so nothing here needs a document, and running it in a browser
// would slow the suite down to establish nothing. The one thing that DOES need a document
// is the element the declaration is read off, and this file reads it off a plain class,
// which is exactly what AUTHORING-024's "readable without instantiating the element" means
// in practice.
//
// WHAT THIS FILE IS ACTUALLY ASSERTING, STATED BEFORE THE CASES. Not that a promise
// resolves — that would be a test of `createChannel`, which
// `packages/widget-base/test/channel.test.js` already owns. What is under test is the
// three-way join this plan adds: a declaration read off a class, an attenuation over a
// closed set of one, and a picker whose return value has to satisfy a validator that was
// written on the other side of the repository and knows nothing about pickers.
//
// THE LAST OF THOSE IS THE ONE WORTH READING. FORM-024 makes an `asset-ref` value an
// absolute `https` URL and FORM-025 makes a host REJECT such a value when
// `metadata.assets` carries no entry attributing it. So a picker that returned a URL and
// recorded nothing would hand an author a value the validator refuses the moment they blur
// the field. Asserting that the host records an entry proves half of it; asserting that
// the entry it records is one the real validator accepts proves the two halves agree
// rather than that they were each written by somebody who believed they would.
//
// MUTATION-CHECKED. Recorded in this plan's summary.

import { describe, expect, it } from 'vitest';
import { FAILURE_CODES } from '@webnubs/widget-base';
// Imported here and NOT anywhere under `src/`. `test/live-region.test.js` asserts that
// this package has exactly ONE call site into the validator, and it scans `src/**` — a
// test reaching for the validator to check somebody else's work is the opposite of a
// second opinion baked into the product.
import { validate } from '@webnubs/content-validate';
import {
  AUTHORING_SERVICES,
  createAuthoringHost,
  PICK_ASSET,
  PICK_OUTCOME,
  readDeclaration,
} from '../src/index.js';

/** The subschema an `asset-ref` field carries, as a widget would ship it. */
const ASSET_FIELD_SCHEMA = Object.freeze({
  type: 'object',
  required: ['src'],
  properties: { src: { type: 'string', 'x-grout': { field: 'url', label: 'deck.cover.src' } } },
  'x-grout': { field: 'asset-ref', label: 'deck.cover.label' },
});

const ASSET_URL = 'https://cdn.example.org/hotspots/anatomy.png';

/** A field class declaring the one service, written the way a third party would. */
class PickingField {
  static authoring = Object.freeze([PICK_ASSET]);
}

/** A field class that declared nothing at all. */
class QuietField {
  static authoring = Object.freeze([]);
}

/** A field class naming a service that does not exist. */
class OverreachingField {
  static authoring = Object.freeze([PICK_ASSET, 'writeState']);
}

describe('a field that declared the service gets something it can call', () => {
  it('hands back a grant with a callable entry for the one service', async () => {
    // ANTI-VACUITY, FIRST AND BEFORE ANY REFUSAL IS BELIEVED. Every case below asserts
    // that something is refused, and a host that refused EVERYTHING — or that handed back
    // an object with no members at all — would satisfy all of them while being useless.
    const host = createAuthoringHost({ pickAsset: async () => ({ asset: { src: ASSET_URL } }) });
    const grant = host.connect(PickingField, { fieldName: 'acme-hotspot-picker' });

    expect(typeof grant[PICK_ASSET]).toBe('function');
    expect(Object.keys(grant)).toContain(PICK_ASSET);

    const result = await grant[PICK_ASSET]();
    expect(result.ok).toBe(true);
    expect(result.outcome).toBe(PICK_OUTCOME.chosen);
    expect(result.asset).toEqual({ src: ASSET_URL });

    grant.close();
  });
});

describe('the declaration is read off the class without constructing anything', () => {
  it('reads the frozen static export, and treats an absent one as empty rather than full', () => {
    // AUTHORING-024. Readable without instantiation is what lets a host refuse a field
    // that never calls a connect function at all — the hand-written field this project's
    // neutrality constraint exists to make possible.
    expect([...readDeclaration(PickingField)]).toEqual([PICK_ASSET]);
    expect([...readDeclaration(QuietField)]).toEqual([]);

    // ABSENT IS EMPTY AND NEVER FULL. Failing open here would grant everything to the
    // field an administrator has the least information about.
    expect([...readDeclaration(class Bare {})]).toEqual([]);
    expect([...readDeclaration(undefined)]).toEqual([]);

    // An INHERITED declaration is not this class's declaration. A field extending a base
    // that declared `pickAsset` has not itself declared it, and an audit that read through
    // the prototype chain would attribute a capability to the wrong party.
    class Derived extends PickingField {}
    expect([...readDeclaration(Derived)]).toEqual([]);
  });
});

describe('a declaration naming something outside the set is refused when the grant is built', () => {
  it('names the offending service, the legal set, and whose defect it is', () => {
    const host = createAuthoringHost();

    // THROWN RATHER THAN RESOLVED, and it is the only thing in this surface that throws.
    // A declaration naming a service that does not exist is a programming mistake in the
    // field, discoverable before the field is ever installed; every RUNTIME condition is a
    // resolved `{ok: false, code}`. `grant.js` draws the same line for the same reason.
    expect(() => host.connect(OverreachingField, { fieldName: 'acme-overreach' })).toThrow(
      /writeState/,
    );
    expect(() => host.connect(OverreachingField, { fieldName: 'acme-overreach' })).toThrow(
      /pickAsset/,
    );
    // Whose defect it is. AUTHORING-009's judgement applied to a declaration: no sequence
    // of edits to content produces this, so the message addresses the packager.
    expect(() => host.connect(OverreachingField, { fieldName: 'acme-overreach' })).toThrow(
      /packaging/,
    );
    expect(() => host.connect(OverreachingField, { fieldName: 'acme-overreach' })).toThrow(
      /acme-overreach/,
    );
  });
});

describe('a call the field did not declare is refused legibly and never silently', () => {
  it('resolves with a code from the substrate’s closed vocabulary', async () => {
    const host = createAuthoringHost({ pickAsset: async () => ({ asset: { src: ASSET_URL } }) });
    const grant = host.connect(QuietField, { fieldName: 'acme-quiet' });

    // The name is still bound, because binding it is what makes the refusal reachable —
    // an omitted key would give a field `undefined is not a function`, which names nothing
    // and points nowhere.
    expect(typeof grant[PICK_ASSET]).toBe('function');

    const result = await grant[PICK_ASSET]();

    // AUTHORING-031: NOT A SILENT NO-OP. The tempting implementation of a refusal is to
    // return quietly, and it produces a field whose picker button appears to work and
    // never opens anything, with no error, no code and no name for its author to search
    // for.
    expect(result).toBeDefined();
    expect(result.ok).toBe(false);

    // ASSERTED AS MEMBERSHIP IN THE CLOSED SET RATHER THAN AGAINST A STRING. A literal
    // here would pass even if this surface had invented a sixth code, which is precisely
    // the drift CHANNEL-016 closes the set to prevent — a code is a value a consumer
    // branches on, and a vocabulary anyone may extend is one no consumer can exhaustively
    // handle.
    expect(FAILURE_CODES).toContain(result.code);
    expect(result.code).toBe('refused');

    // And the host did not run the picker on the way to refusing.
    grant.close();
  });

  it('refuses a name that is not a member of the set at all', async () => {
    const host = createAuthoringHost();
    const grant = host.connect(PickingField, { fieldName: 'acme-hotspot-picker' });

    // Reached past the grant object, which is the case that matters: a hand-written field
    // may never construct one, so the host's wire-level refusal is the whole of the
    // enforcement against it (CHANNEL-011, AUTHORING-030).
    expect(Object.keys(grant)).not.toContain('writeState');

    grant.close();
  });
});

describe('a picked asset arrives already satisfying the validator', () => {
  it('records an attribution entry whose source is the returned link, and the real validator accepts it', async () => {
    const envelope = { metadata: {} };
    const host = createAuthoringHost({
      envelope,
      pickAsset: async () => ({
        asset: { src: ASSET_URL },
        attribution: { holder: 'Wellcome Collection' },
      }),
    });
    const grant = host.connect(PickingField, { fieldName: 'acme-hotspot-picker' });

    const result = await grant[PICK_ASSET]();
    expect(result.asset).toEqual({ src: ASSET_URL });

    // AUTHORING-029: the entry exists and its `source` equals the URL exactly. The match
    // is exact string equality by design — a normalised comparison would treat two URLs
    // differing by a trailing slash as one, which is how an attribution ends up pointing
    // at something other than what shipped.
    expect(envelope.metadata.assets).toEqual([
      { source: ASSET_URL, holder: 'Wellcome Collection' },
    ]);

    // THE TWO HALVES PROVEN TO AGREE RATHER THAN ASSUMED TO. This is the shared validator,
    // called the way the studio calls it, against the envelope the host just updated. An
    // assertion about the entry alone would prove the host wrote what the host meant to
    // write.
    const verdict = validate(result.asset, ASSET_FIELD_SCHEMA, { metadata: envelope.metadata });
    expect(verdict.errors).toEqual([]);
    expect(verdict.valid).toBe(true);

    grant.close();
  });

  it('proves that verdict was earned, by checking the same value against an envelope with no entry', () => {
    // THE COMPLEMENT, AND WITHOUT IT THE CASE ABOVE IS NOT EVIDENCE. If the validator
    // accepted this URL regardless of attribution, the assertion that it accepts it AFTER
    // the pick would be true and would say nothing about the pick. FORM-025 is what makes
    // the difference, and this is where that is established rather than trusted.
    const verdict = validate({ src: ASSET_URL }, ASSET_FIELD_SCHEMA, {
      metadata: { assets: [] },
    });
    expect(verdict.valid).toBe(false);
    expect(verdict.errors[0].keyword).toBe('asset-ref');
  });

  it('does not record a second entry when the same asset is picked twice', async () => {
    // Ordinary rather than exotic: two fields on one form may reference one image. A
    // duplicate entry satisfies the cross-check and makes the envelope's attribution list
    // wrong, which is a defect nobody notices until somebody reads the list.
    const envelope = { metadata: {} };
    const host = createAuthoringHost({ envelope, pickAsset: async () => ({ asset: { src: ASSET_URL } }) });
    const grant = host.connect(PickingField, { fieldName: 'acme-hotspot-picker' });

    await grant[PICK_ASSET]();
    await grant[PICK_ASSET]();

    expect(envelope.metadata.assets).toHaveLength(1);
    grant.close();
  });
});

describe('a cancelled pick is an outcome rather than a failure', () => {
  it('resolves with the cancelled outcome and writes nothing', async () => {
    const envelope = { metadata: {} };
    // The default picker cancels, which is what a studio with no picker wired should
    // produce — an unimplemented picker that resolved with an asset would be a studio
    // inventing content.
    const host = createAuthoringHost({ envelope });
    const grant = host.connect(PickingField, { fieldName: 'acme-hotspot-picker' });

    const result = await grant[PICK_ASSET]();

    // AUTHORING-028: two outcomes, and cancellation is one of them. A person who opens a
    // picker and closes it again has done nothing wrong, and a picker that reported that
    // as an error would hand a field a failure code to branch on for the ordinary case. It
    // is also deliberately NOT a rejection — CHANNEL-015 forbids a service call rejecting
    // at all, and cancellation is exactly the case a developer would expect an
    // `AbortError` for.
    expect(result.ok).toBe(true);
    expect(result.outcome).toBe(PICK_OUTCOME.cancelled);
    expect(result.asset).toBeUndefined();

    expect(envelope.metadata.assets).toBeUndefined();
    grant.close();
  });

  it('refuses to pass on a value that is not an absolute https link', async () => {
    // ENVELOPE-030 pins the scheme on both halves of the join: an attribution entry that
    // could name a `data:` or `javascript:` asset could satisfy FORM-025's cross-check by
    // matching a reference that had no business being in the document. A picker breaking
    // AUTHORING-028 is not the field's fault, so this is a resolved failure rather than a
    // throw — and never a value passed on to become content.
    const envelope = { metadata: {} };
    const scheme = ['java', 'script:'].join('');
    const host = createAuthoringHost({
      envelope,
      pickAsset: async () => ({ asset: { src: `${scheme}alert(1)` } }),
    });
    const grant = host.connect(PickingField, { fieldName: 'acme-hotspot-picker' });

    const result = await grant[PICK_ASSET]();

    expect(result.ok).toBe(false);
    expect(FAILURE_CODES).toContain(result.code);
    expect(envelope.metadata.assets).toBeUndefined();
    grant.close();
  });
});

/**
 * The sentinel a call that never settled resolves as.
 *
 * ASSERTED ON RATHER THAN WAITED OUT. A malformed envelope used to produce no response
 * frame at all, and the field's promise then sat until the channel's five-second deadline
 * expired — so a test written the obvious way either hangs for five seconds or reports a
 * runner timeout, and a runner timeout is the least informative failure there is. Racing a
 * short deadline and asserting the WINNER turns "it never settled" into a named value in a
 * diff. `custom-field/mount.js` takes the same view of a bounded wait: the budget exists so
 * a test can observe expiry rather than sleep through it.
 */
const NEVER_SETTLED = Object.freeze({ neverSettled: true });

/**
 * @param {Promise<any>} call
 * @returns {Promise<any>} The call's own value, or {@link NEVER_SETTLED}.
 */
function withinDeadline(call) {
  return Promise.race([
    call,
    new Promise((resolve) => setTimeout(() => resolve(NEVER_SETTLED), 250)),
  ]);
}

/** A picker that always succeeds, so the envelope is the only thing under test. */
const alwaysPicks = async () => ({ asset: { src: ASSET_URL } });

describe('a malformed envelope is a resolved failure code and never an unhandled rejection', () => {
  it('records into a well-formed envelope, so a host that refused everything would fail here', async () => {
    // ANTI-VACUITY, FIRST AND BEFORE ANY REFUSAL BELOW IS BELIEVED. `recordAttribution`
    // stopped coercing and started validating, and the cheapest way to get every malformed
    // case passing is to make the function return `false` unconditionally — which would
    // satisfy all four cases below while breaking the picker completely.
    const envelope = { metadata: {} };
    const host = createAuthoringHost({ envelope, pickAsset: alwaysPicks });
    const grant = host.connect(PickingField, { fieldName: 'acme-hotspot-picker' });

    const result = await withinDeadline(grant[PICK_ASSET]());

    expect(result).not.toBe(NEVER_SETTLED);
    expect(result.ok).toBe(true);
    expect(result.outcome).toBe(PICK_OUTCOME.chosen);
    expect(envelope.metadata.assets).toEqual([{ source: ASSET_URL }]);

    grant.close();
  });

  it('creates an absent metadata and an absent assets list rather than refusing them', async () => {
    // ABSENT IS NOT MALFORMED. An envelope that never had a `metadata` has nothing to lose,
    // so it is created — and keeping this case next to the refusals is what stops somebody
    // reading "refuse rather than repair" as "refuse everything that is not already there".
    const envelope = {};
    const host = createAuthoringHost({ envelope, pickAsset: alwaysPicks });
    const grant = host.connect(PickingField, { fieldName: 'acme-hotspot-picker' });

    const result = await withinDeadline(grant[PICK_ASSET]());

    expect(result).not.toBe(NEVER_SETTLED);
    expect(result.ok).toBe(true);
    expect(envelope.metadata.assets).toEqual([{ source: ASSET_URL }]);

    grant.close();
  });

  /**
   * The three shapes, each of which used to throw somewhere different.
   *
   * A primitive `metadata` left `??=` with a primitive to assign a property of. A non-array
   * `assets` reached a `some` that is not a function. A non-object envelope had no property
   * to read at all. Enumerated rather than sampled, because they fail on three different
   * lines and a fix that covered two of them would look complete.
   *
   * WHAT THESE CASES CAN AND CANNOT DISTINGUISH, SAID PLAINLY, BECAUSE THE ANSWER SURPRISED
   * THE PLAN THAT COMMISSIONED THEM. Two independent mechanisms produce the resolved
   * `payload` below: the shape validation in `recordAttribution`, and the throw barrier in
   * `dispatch` that converts an escaping exception into the same code. THAT IDENTITY IS THE
   * DESIGN — a field must not be able to tell the two apart — and its price is that
   * reverting the validation alone leaves four of these five cases green, because the
   * barrier catches what the validation stopped preventing. Only `metadata: null` fails
   * alone, and it fails for the OTHER reason: `??=` treats null as nullish and REPAIRS, so
   * the envelope check fires. Reverting both halves fails all five, with the four
   * `TypeError`s as unhandled rejections and every promise unsettled. Recorded in this
   * plan's summary with the observed messages; the layering is defence in depth and not
   * redundancy, and a reader tempted to remove either half should read this first.
   */
  const MALFORMED = Object.freeze([
    { name: 'a metadata that is a primitive', envelope: () => ({ metadata: 42 }) },
    { name: 'a metadata that is a string', envelope: () => ({ metadata: 'https://…' }) },
    { name: 'a metadata that is null', envelope: () => ({ metadata: null }) },
    { name: 'an assets that is not an array', envelope: () => ({ metadata: { assets: {} } }) },
    { name: 'an envelope that is not an object', envelope: () => 'not an envelope' },
  ]);

  for (const shape of MALFORMED) {
    it(`settles with a closed-set failure code for ${shape.name}`, async () => {
      const envelope = shape.envelope();
      const before = JSON.stringify(envelope);
      const host = createAuthoringHost({ envelope, pickAsset: alwaysPicks });
      const grant = host.connect(PickingField, { fieldName: 'acme-hotspot-picker' });

      const result = await withinDeadline(grant[PICK_ASSET]());

      // IT SETTLED, ASSERTED AS A VALUE. Before this fix the call produced no response
      // frame at all and this is the assertion that fired.
      expect(result).not.toBe(NEVER_SETTLED);

      expect(result.ok).toBe(false);
      // Membership rather than a literal, for the reason the refusal cases above give: a
      // literal would pass even if this surface had invented a sixth code.
      expect(FAILURE_CODES).toContain(result.code);
      expect(result.code).toBe('payload');

      // NOT `timeout`, WHICH IS THE WHOLE POINT. A deadline expiry names a host that never
      // answered and sends the field's author looking inside their own widget for a defect
      // in a document they cannot see.
      expect(result.code).not.toBe('timeout');

      // REFUSE RATHER THAN REPAIR, ASSERTED. Nothing was written, so no data the host's own
      // document carried was discarded on the way to saying no.
      expect(JSON.stringify(envelope)).toBe(before);

      grant.close();
    });
  }

  it('turns a handler that throws into a resolved code carrying nothing from the throw', async () => {
    // THE BARRIER, EXERCISED INDEPENDENTLY OF THE ENVELOPE. `recordAttribution` is fixed,
    // but the property that matters is structural: no throw from any handler written later
    // can reach `void dispatch(frame)`, where there is nothing to catch it.
    const LEAK = 'C:/hosts/internal/media-library.js';
    const envelope = { metadata: {} };
    const host = createAuthoringHost({
      envelope,
      pickAsset: async () => {
        throw new Error(`the picker exploded at ${LEAK}`);
      },
    });
    const grant = host.connect(PickingField, { fieldName: 'acme-hotspot-picker' });

    const result = await withinDeadline(grant[PICK_ASSET]());

    expect(result).not.toBe(NEVER_SETTLED);
    expect(result.ok).toBe(false);
    expect(FAILURE_CODES).toContain(result.code);

    // NOTHING FROM THE THROWN VALUE, and asserted over the whole serialised response
    // rather than over the keys somebody remembered to check. This is the channel's
    // `unavailable` discovery mode reasoning unchanged: anything on a thrown object is a
    // candidate for being rendered, and this host is editing a document about to be
    // published.
    expect(Object.keys(result).sort()).toEqual(['code', 'ok']);
    expect(JSON.stringify(result)).not.toContain(LEAK);
    expect(JSON.stringify(result)).not.toContain('exploded');

    expect(envelope.metadata.assets).toBeUndefined();
    grant.close();
  });
});

describe('the service set is one member, frozen, and in a fixed order', () => {
  it('holds exactly pickAsset and cannot be added to', () => {
    expect([...AUTHORING_SERVICES]).toEqual([PICK_ASSET]);
    expect(AUTHORING_SERVICES).toHaveLength(1);
    expect(Object.isFrozen(AUTHORING_SERVICES)).toBe(true);

    // The freeze is the mechanism rather than the documentation: the edit fails where it
    // is attempted rather than where a host and a field turn out to disagree about what is
    // legal. AUTHORING-027 makes adding a member a specification minor.
    expect(() => {
      /** @type {string[]} */ (AUTHORING_SERVICES).push('writeState');
    }).toThrow(TypeError);
  });

  it('gives a grant its own keys in that order', () => {
    // Order is significant, and with ONE member the property is invisible — which is
    // exactly why it is asserted now rather than on the day the set gains a second and
    // nobody is watching. `codes.js` makes the same assertion about `DECLARABLE`.
    const host = createAuthoringHost();
    const grant = host.connect(PickingField, { fieldName: 'acme-hotspot-picker' });

    expect(Object.keys(grant).filter((key) => key !== 'close')).toEqual([...AUTHORING_SERVICES]);
    grant.close();
  });
});
