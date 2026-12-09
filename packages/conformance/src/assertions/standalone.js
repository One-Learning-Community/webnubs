// Assertions for spec/protocol/04-standalone.md.
//
// BOTH DIRECTIONS OF THE SIDECAR CARVE-OUT ARE ASSERTED IN THIS FILE, AND NEITHER
// IS MEANINGFUL ALONE. "The sidecar registers" is satisfied by a distribution whose
// main module also registers — which is the violation. "The main module does not
// register" is satisfied by a distribution that registers nowhere, which is a
// standalone widget that cannot be put on a page. An implementation can be wrong in
// either direction while passing the other check, so tests/protocol.spec.js runs
// them as a pair and this file keeps them adjacent.
//
// Why the carve-out exists at all: a widget module never registers its own element
// (MODULE-010), because that prohibition is what lets a host own naming and lets two
// pinned builds coexist. But a bare element on a page with no host needs registering
// by someone, and the only remaining candidate is the distribution itself. Making it
// a separate entry point rather than a flag or an import side effect is what keeps
// the MODULE-010 assertion unconditional — a flag would make it conditional on the
// flag, and a side-effectful main module would make it simply false.
//
// The two directions must run on separate pages. A host and a sidecar registering
// the same build in one document collide on the duplicate constructor, which is a
// real property (MODULE-017) and not something to work around by ordering.

import {
  cantTell,
  fail,
  importModuleInPage,
  pass,
  readRegisteredNames,
  recorderIsArmed,
  withHarnessPage,
} from './support.js';

// Covers: STANDALONE-008
//
// The sidecar is permitted, not required — a distribution that ships none is
// conformant and simply has no standalone story. So a run with no sidecar reports
// cantTell, which is the honest answer: nothing was checked.
/**
 * @param {import('@playwright/test').BrowserContext} context
 * @param {object} options
 * @param {string|null} options.sidecarUrl
 * @param {string} options.suggestedTagName The name the main module exports.
 * @returns {Promise<object>}
 */
export async function assertSidecarRegisters(context, { sidecarUrl, suggestedTagName }) {
  const id = 'STANDALONE-008';

  if (!sidecarUrl) {
    return cantTell(
      id,
      'no registration sidecar was supplied, so standalone registration was not exercised. ' +
        'A sidecar is optional; a distribution without one cannot be placed on a page that ' +
        'has no host.',
    );
  }

  return withHarnessPage(context, id, async (page) => {
    const armed = await recorderIsArmed(page);
    if (!armed.ready) return cantTell(id, armed.reason);

    const imported = await importModuleInPage(page, sidecarUrl);
    if (imported.harnessError) {
      // Not a `fail`, unlike the load failure below. A sidecar that will not load has
      // failed to do the one thing a sidecar exists to do; a harness that could not
      // ask the page to load it has observed nothing at all.
      return cantTell(
        id,
        `what the sidecar ${sidecarUrl} registers was never observed, because the harness ` +
          `could not complete the import: ${imported.harnessError}`,
      );
    }
    if (imported.loadError) {
      return fail(id, `the sidecar ${sidecarUrl} did not load: ${imported.loadError}`);
    }

    const recorded = await readRegisteredNames(page);

    // The three-step verdict rule stated in full above `assertNoSelfRegistration` in
    // module-topology.js. Applied in the same order here, with this assertion's own
    // wording: streamed names first, then a disturbed observation as `cantTell`, then
    // the verdict. The order matters in the opposite direction for this one — an
    // empty stream is a FAILURE for a sidecar, whose whole job is to register, so the
    // disturbance branch has to be checked before that conclusion is drawn or a
    // sidecar would be failed for a harness fault it did not cause.
    //
    // THIS FUNCTION APPLIES THAT RULE AT TWO DECISION POINTS RATHER THAN ONE, AND
    // BOTH ARE REQUIRED. A sidecar is the only artefact in the protocol for which
    // both terminal verdicts are load-bearing: an empty stream earns `fail`, and a
    // stream carrying the suggested name earns `pass`. A disturbed observation must
    // not be allowed to reach either of them. Consulting the disturbance fields
    // before the `fail` and not before the `pass` is what the 2026-08-14
    // re-verification found, and it is the mirror image of the forged-recorder
    // vector this phase already closes for MODULE-010: that one erases the evidence
    // of a violation, this one erases the evidence of a compliance.
    const names = recorded.names;

    if (names.length === 0) {
      if (recorded.unreadable) {
        return cantTell(
          id,
          `what the sidecar ${sidecarUrl} registered was never observed: ${recorded.unreadable}`,
        );
      }
      if (recorded.interference) {
        // `pass` would exonerate a sidecar precisely to the extent that importing it
        // disabled the observation (CONFORM-007), and `fail` would accuse it of a
        // violation nobody saw.
        return cantTell(
          id,
          `the sidecar ${sidecarUrl} was imported, nothing reached the harness's registration ` +
            "record, and the harness's registry recorder disagreed with its own bookkeeping " +
            `immediately afterwards, so what the sidecar registered was not observed: ` +
            `${recorded.interference}`,
        );
      }

      return fail(
        id,
        `importing ${sidecarUrl} registered nothing. A registration sidecar's only behaviour ` +
          "is to import the widget's main module and register its element under the suggested " +
          'tag name that module exports.',
      );
    }
    if (names.length > 1) {
      return fail(
        id,
        `importing ${sidecarUrl} registered ${names.length} elements (${names.join(', ')}). ` +
          'A sidecar registers exactly one: its own widget.',
      );
    }
    if (names[0] !== suggestedTagName) {
      return fail(
        id,
        `the sidecar registered "${names[0]}" but the main module suggests ` +
          `"${suggestedTagName}". The sidecar registers under the suggested name, so that a ` +
          'bare element on a page with no host is the name the author documented.',
      );
    }

    // THE SECOND DECISION POINT, AND IT IS NOT A DUPLICATE OF THE ONE IN THE
    // EMPTY-STREAM BRANCH ABOVE. DO NOT COLLAPSE THE TWO INTO ONE PLACE — a later
    // tidy-up that hoisted all four checks would reopen exactly one of the two
    // defects, and the diff would read as a simplification.
    //
    // The two placements answer different questions. Up there, the question is
    // whether an unobserved registration may be charged as a violation, and the
    // answer is no: for a sidecar an empty stream is a failure, and a disturbed
    // observation must not be mistaken for one. Down here, the question is whether a
    // recorded registration whose evidence was then rewritten may be certified, and
    // the answer is also no — that is precisely what CONFORM-007 forbids, and the
    // wrong verdict here is the more expensive of the two, because a positive
    // conformance claim is the artefact a registry publishes.
    //
    // The `names.length > 1` and name-mismatch branches deliberately stay ABOVE this
    // one. A streamed name is an event that left the page when it occurred, so a
    // stream carrying the wrong name or too many names is an observed violation and
    // step 1 of the canonical rule judges it. A sidecar that injects extra names into
    // its own stream harms only its own verdict.
    if (recorded.unreadable) {
      return cantTell(
        id,
        `the sidecar ${sidecarUrl} was observed registering "${names[0]}", but the harness's ` +
          `registry recorder could not then be read back, so that registration cannot be ` +
          `reported as observed: ${recorded.unreadable}`,
      );
    }
    if (recorded.interference) {
      return cantTell(
        id,
        `the sidecar ${sidecarUrl} was observed registering "${names[0]}", and the harness's ` +
          "registry recorder then disagreed with its own bookkeeping, so what the sidecar " +
          'registered cannot be reported as observed. This is not "nothing was seen" — the ' +
          'registration reached the harness — it is a positive claim the suite declines to ' +
          `certify, because the observation behind it was disturbed: ${recorded.interference}`,
      );
    }

    return pass(id, { registered: names[0] });
  });
}

// Covers: STANDALONE-009
//
// The distribution-side counterpart of MODULE-010, and not a duplicate of it.
// MODULE-010 is a rule about a widget module: importing it must not mutate the
// element registry. STANDALONE-009 is a rule about the whole distribution: no module
// other than the sidecar registers. A distribution can satisfy the first for the
// entry point the suite happens to be pointed at and violate the second in a second
// module the suite never imported, which is why this takes the main module URL
// explicitly rather than assuming it is the one already under test.
/**
 * @param {import('@playwright/test').BrowserContext} context
 * @param {object} options
 * @param {string} options.mainUrl
 * @returns {Promise<object>}
 */
export async function assertMainModuleDoesNotRegister(context, { mainUrl }) {
  const id = 'STANDALONE-009';
  return withHarnessPage(context, id, async (page) => {
    const armed = await recorderIsArmed(page);
    if (!armed.ready) return cantTell(id, armed.reason);

    const imported = await importModuleInPage(page, mainUrl);
    if (imported.harnessError) {
      return cantTell(
        id,
        `nothing about ${mainUrl} could be observed, because the harness could not complete ` +
          `the import: ${imported.harnessError}`,
      );
    }
    if (imported.loadError) {
      return cantTell(
        id,
        `${mainUrl} did not load, so nothing could be observed: ${imported.loadError}`,
      );
    }

    const recorded = await readRegisteredNames(page);

    // The three-step verdict rule stated in full above `assertNoSelfRegistration` in
    // module-topology.js, in the same order, with the main-module wording. What is
    // unobserved in the middle branch is not "did this one file register" but "did
    // any module in this distribution", which is the whole difference between
    // STANDALONE-009 and MODULE-010.
    const names = recorded.names;

    if (names.length > 0) {
      return fail(
        id,
        `${mainUrl} is the main module and it registered ${names.join(', ')}. Registration is ` +
          'permitted in a registration sidecar and nowhere else — a separate entry point, so ' +
          "that which module registers is visible in the distribution's file list.",
      );
    }

    if (recorded.unreadable) {
      return cantTell(
        id,
        `whether this distribution registered an element outside its sidecar was never ` +
          `observed: ${recorded.unreadable}`,
      );
    }
    if (recorded.interference) {
      return cantTell(
        id,
        `${mainUrl} was imported as the main module, nothing reached the harness's ` +
          "registration record, and the harness's registry recorder disagreed with its own " +
          'bookkeeping immediately afterwards, so whether this distribution registered an ' +
          `element outside its sidecar was not observed: ${recorded.interference}`,
      );
    }

    return pass(id);
  });
}
