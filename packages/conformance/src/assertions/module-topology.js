// Assertions for spec/protocol/03-module-topology.md.
//
// THE CONVENTION THIS DIRECTORY FOLLOWS, ESTABLISHED HERE AND COPIED BY EVERY
// LATER SECTION:
//
//   1. One file per specification area.
//   2. A `// Covers: <ID>[, <ID>...]` comment immediately above each exported
//      assertion. The join key between an assertion and the sentence it enforces
//      belongs in the source, where someone reading the assertion is standing —
//      not only in a table somewhere else. tests/protocol.spec.js extracts these
//      comments and asserts every identifier in them exists in the extracted
//      specification, so a typo or a renamed requirement fails the run instead of
//      producing a result keyed to nothing.
//   3. Every assertion returns exactly `{ requirementId, outcome, detail }`, with
//      the outcome one of pass, fail, cantTell.
//   4. An assertion takes a browser context and owns its own page, because several
//      of them measure *when* something happened relative to page load.
//
// Three of the assertions below carry the weight of this phase. Every other
// requirement in the specification can be revised at a 0.x minor if it turns out
// wrong. These three cannot: they are the module topology, and the topology is one
// decision written as five clauses. A requirement with no assertion behind it is a
// claim, so these are the first three written.
//
// EVERY CROSSING OF THE PAGE BOUNDARY IN packages/conformance/src IS A GUARDED ONE,
// AND ALL OF THEM LIVE IN support.js. A throw crossing that boundary does not fail an
// assertion — it rejects into Node, escapes `bin/cli.js`, and ends the process with no
// verdict for any requirement at all. There are three crossing primitives this package
// uses and three guarded sites that own them: `evaluateGuarded` for page-side
// evaluation, `acquireHarnessPage` for page creation and navigation, and
// `ensureDefineRecorder` for binding exposure. Each turns a rejection into a
// `cantTell` or a recorded fault, and each is the sole call site of its primitive.
//
// THIS PARAGRAPH USED TO SAY "THE ONLY PLACE THE PAGE BOUNDARY IS CROSSED" AND MEAN
// ONLY page-side evaluation. `newPage` and `goto` crossed it
// too, unguarded, and the structural test that was supposed to keep this comment
// honest scanned for `.evaluate(` alone — so the comment claimed a wide property while
// the build enforced a narrow one. One injected navigation failure at the third
// assertion of a conformant run cost all fourteen requirements their verdict and two
// of the three engines their turn.
//
// The property is enforced by a test, not by this comment. tests/protocol.spec.js
// reads every source file under packages/conformance/src, strips comment lines, and
// fails if any file other than support.js crosses at all — or if a crossing inside
// support.js sits outside one of the three guarded sites. So a new crossing anywhere
// cannot be added without either routing it through a guard or breaking the build.
//
// A LINE-NUMBERED INVENTORY USED TO STAND HERE AND IT IS GONE ON PURPOSE. It listed
// seven sites by file and line and declared the property true of all of them. It was
// accurate when written and stale one edit later, and it certified a property the
// code did not have. A checklist that goes stale silently is
// worse than none, because the next reader uses it to decide the property still
// holds rather than checking.

import {
  MINIMAL_HOST_MODULE,
  REGISTER_MODULE,
  cantTell,
  evaluateGuarded,
  fail,
  importModuleInPage,
  pass,
  readRegisteredNames,
  recorderIsArmed,
  withHarnessPage,
} from './support.js';

// Covers: MODULE-010
//
// The load-bearing one. "A widget module MUST NOT call customElements.define()
// during its evaluation, nor register any element as a side effect of being
// imported" is what makes host-owned naming possible and what lets two pinned
// versions of one widget coexist — and it is not checkable after the fact, because
// a registration that already happened leaves nothing behind that distinguishes it
// from a registration the host performed.
//
// SO THE ORDERING IS THE ASSERTION. The recorder wraps the registry in a blocking
// classic script in the harness page's head, before any module on the page can run.
// Then this navigates. Then it verifies the recorder is armed and has seen nothing.
// Only then does it import. An instrumentation hook installed after the page loaded
// would miss exactly the calls it exists to catch, and the test would pass.
/**
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} widgetUrl
 * @returns {Promise<object>}
 */
export async function assertNoSelfRegistration(context, widgetUrl) {
  const id = 'MODULE-010';
  return withHarnessPage(context, id, async (page) => {
    const armed = await recorderIsArmed(page);
    if (!armed.ready) return cantTell(id, armed.reason);

    const imported = await importModuleInPage(page, widgetUrl);
    if (imported.harnessError) {
      return cantTell(
        id,
        `whether ${widgetUrl} registers an element could not be observed, because the ` +
          `harness itself could not complete the import: ${imported.harnessError}`,
      );
    }
    if (imported.loadError) {
      return cantTell(
        id,
        `${widgetUrl} did not load, so whether it registers an element could not be ` +
          `observed: ${imported.loadError}`,
      );
    }

    const recorded = await readRegisteredNames(page);

    // THE VERDICT RULE FOR EVERY CONSUMER OF THE REGISTRATION RECORD, STATED ONCE
    // HERE AND CITED FROM THE OTHER TWO RATHER THAN RESTATED IN THREE REGISTERS.
    //
    //   1. Streamed names non-empty — judge them exactly as this assertion always
    //      has. A registration that happened cannot be erased: the record left the
    //      page at the moment of the call, so whatever the page did afterwards, a
    //      violation WAS observed and CONFORM-008 obliges the verdict it earns.
    //   2. Otherwise, interference or unreadability — `cantTell`, never `pass`. The
    //      observation was disturbed, and CONFORM-007 forbids reporting `pass` for a
    //      requirement whose observation the artefact under test disturbed. This is
    //      the branch that keeps the harness-clobbering fixture at `cantTell` while
    //      the forged-recorder vector reaches `fail`.
    //   3. Otherwise — `pass`.
    //
    // WHY 2 IS cantTell AND NOT fail, ARGUED RATHER THAN ASSUMED. No requirement in
    // spec/requirements.json forbids a widget from writing to the harness's own
    // global. A `fail` there would be keyed to a requirement whose violation was
    // never observed — the mirror image of reporting `pass` for something unseen, and
    // no better. Promoting it to a violation needs a new normative requirement, which
    // means a specification change; CONFORM-003 makes published identifiers
    // immutable, so it is not a change a gap-closure plan may make. Recorded as
    // an accepted risk, not silently dropped.
    const names = recorded.names;

    if (names.length > 0) {
      // The detail names the element, because that is the fact the developer needs.
      // "one define call was recorded" sends them looking; "it registered
      // acme-flashcard" sends them to the line.
      return fail(
        id,
        `importing ${widgetUrl} registered ${names.length === 1 ? 'an element' : 'elements'}: ` +
          `${names.join(', ')}. Move the registration into a separate entry point — a ` +
          'registration sidecar (STANDALONE-008) is the one place it is permitted.',
      );
    }

    if (recorded.unreadable) {
      return cantTell(
        id,
        `whether ${widgetUrl} registered an element could not be observed: ${recorded.unreadable}`,
      );
    }
    if (recorded.interference) {
      return cantTell(
        id,
        `the registry recorder was confirmed armed and empty immediately before ${widgetUrl} ` +
          'was imported, and its own bookkeeping disagreed with itself immediately after, so ' +
          "this module's own evaluation is what disturbed the harness's registry " +
          `instrumentation: ${recorded.interference} No registration reached the harness from ` +
          'this page, so nothing was observed to judge.',
      );
    }

    return pass(id);
  });
}

/**
 * The host-supplied substrates that publish no version registry in production, by the bare
 * specifier the harness page's import map carries. A page that loads one of them cannot have
 * its copies counted, and MODULE-006 and MODULE-028 never pass over it. Carried into the page
 * as data, as the registry table is. A substrate that gains a registry leaves this list in
 * the same commit that adds the registry.
 */
const UNCOUNTED_SUBSTRATES = Object.freeze(['solid-js']);

// Covers: MODULE-006, MODULE-007, MODULE-028, MODULE-029
//
// FOUR IDENTIFIERS: TWO EMITTED, AND TWO SATISFIED BY THIS FUNCTION EXISTING.
//
// MODULE-006 is the claim about the widget substrate — exactly one copy per page,
// however many widgets are on it. MODULE-028 is that same claim generalised to every
// host-provided runtime module, and this function returns BOTH from every branch it
// can reach. They are computed from ONE page observation over TWO name sets: the
// substrate's three registries answer MODULE-006, and every registry in the table
// answers MODULE-028.
//
// THE TWO VERDICTS ARE COMPUTED SEPARATELY RATHER THAN ONE DERIVED FROM THE OTHER,
// AND THAT IS THE WHOLE CARE IN THIS CHANGE. A conformance claim recorded against
// MODULE-006 has to mean after the generalisation what it meant before it, so a
// Markdown registry the page publishes as something other than an array must report
// `cantTell` for MODULE-028 and leave the substrate's three readable counts still
// answering MODULE-006. One shared short-circuit would have let one member's shape
// decide the other requirement's verdict.
//
// MODULE-007 AND MODULE-029 ARE NOT EMITTED AND MUST NOT BE ADDED TO
// `EMITTABLE_REQUIREMENTS`. Each obliges a conformance assertion to *count* copies
// after every widget has been instantiated — MODULE-007 for the substrate, MODULE-029
// for each host-provided runtime module the page's widgets import. An obligation on
// this suite is satisfied by this function existing rather than reported by it, so no
// branch can return either, and adding either to the map would put a verdict in every
// results file that nothing can produce. Their honest home is a `review-verified`
// entry in spec/coverage.json, which is where both of them sit.
//
// MODULE-007 is why this function exists at all:
// it requires a conformance assertion to *count* the copies after every widget has
// been instantiated, because the failure degrades quietly. Two substrate copies
// produce a working page with a doubled cost and a class of registration bug that
// appears only when two widgets interact, and nothing a reader of the code can see
// says which page has one copy and which has two.
//
// VERIFIED FACT, AND DO NOT DELETE THIS ASSERTION ON THE STRENGTH OF ASSUMING
// OTHERWISE: the substrate's version-tracking globals are pushed in the PRODUCTION
// build, not only in development. lit-html's production bundle contains
// `(globalThis.litHtmlVersions ??= []).push("3.3.1")`; only the multi-version
// *warning* is development-only. The count is therefore valid against the shipped
// artefacts a host actually serves, which is the only place it matters.
/**
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string[]} widgetUrls Every widget the page should instantiate.
 * @returns {Promise<object[]>} TWO results, always and in this order: MODULE-006 over
 *   the widget substrate's registries, then MODULE-028 over every host-provided
 *   runtime module's. This is the one assertion in the suite that returns more than
 *   one result, and `runProtocolSuite` spreads it into the results array. The pair is
 *   returned from a single call rather than from two exported assertions because both
 *   verdicts must come from ONE observation of ONE page — two pages would be two
 *   observations of a page that may have moved between them, which is what CONFORM-007
 *   forbids reporting from.
 *
 *   The page-side outcome they are derived from carries exactly one of four shapes:
 *   `{counts, unreadableCounts, substrateNames}` with the findings, where
 *   `unreadableCounts` names the registries that exist on the page but are not arrays
 *   and `counts` carries the rest, INCLUDING the zeroes; `{error}` when the
 *   instantiation loop threw, which is a widget the harness could not bring into
 *   existence; `{probeError}` when the harness's own page-side setup threw before any
 *   widget was judged; or `{readbackError}` when the version counts could not be read
 *   after the widgets had been instantiated.
 *
 *   `{unreadableCounts}` USED TO BE A FIFTH, MUTUALLY EXCLUSIVE SHAPE and is now a
 *   field of the findings, because one unreadable member must not withhold the counts
 *   the other requirement is graded from.
 */
export async function assertSingleSubstrateCopy(context, widgetUrls) {
  const id = 'MODULE-006';
  const graded = await withHarnessPage(context, id, async (page) => {
    const evaluated = await evaluateGuarded(
      page,
      async ({ urls, registerModule, hostModule, uncountedSubstrates }) => {
        // Redeclared inside the page rather than shared with the rest of the file: a
        // function crossing the page boundary arrives without its closure. TOTAL, and
        // the totality is not decoration: every call to it below is inside a catch
        // block, so a throw from here has nowhere left to land and becomes the process
        // death this whole file is arranged to prevent.
        const describe = (error) => {
          try {
            const message = error === null || error === undefined ? null : error.message;
            if (typeof message === 'string' && message !== '') return message.slice(0, 400);
          } catch {
            // The value's own accessor threw; try coercion.
          }
          try {
            const coerced = String(error);
            if (typeof coerced === 'string' && coerced !== '') return coerced.slice(0, 400);
          } catch {
            // Coercion is a property access in disguise, and it threw too.
          }
          return 'a thrown value whose own description could not be read';
        };

        // The catch-all, and everything below is inside it — the harness's own dynamic
        // imports, the host construction, and the assignment onto the harness global
        // included. A throw crossing the page boundary ends the Node process rather
        // than producing a verdict, reproduced live against this package on
        // 2026-08-13, and the property wanted here is "no path throws" rather than a
        // list of anticipated throws that somebody extends by hand.
        try {
          // THE RESOURCE BUFFER IS WIDENED BEFORE ANYTHING IS LOADED, AND A FULL ONE IS A FAULT.
          // Which uncountable substrates the page loaded is read from its resource entries
          // below; a default buffer of 250 that filled would drop the entry and let the page
          // fall back to a pass. Detecting the full buffer is the other half: an event, or
          // entries at the limit, and either is reported as unreadable rather than guessed.
          const bufferLimit = 5000;
          let bufferFull = false;
          try {
            performance.setResourceTimingBufferSize(bufferLimit);
            performance.addEventListener('resourcetimingbufferfull', () => {
              bufferFull = true;
            });
          } catch {
            // Read back below: a page that cannot size its buffer cannot vouch for its entries.
            bufferFull = true;
          }

          const { resolveElement } = await import(registerModule);
          const { createMinimalHost } = await import(hostModule);
          const host = createMinimalHost();
          window.__webnubs.host = host;

          try {
            for (const url of urls) {
              const tagName = await resolveElement(url);
              const element = host.mount(tagName, window.__webnubs.mount);
              // MODULE-007 counts after instantiation, so wait for the element to
              // have actually rendered — a substrate that is imported lazily on first
              // render would otherwise be counted before it arrived.
              if (element.updateComplete) await element.updateComplete;
            }
          } catch (error) {
            return { error: describe(error) };
          }

          // Guarded separately rather than left to the catch-all above, for the same
          // reason the repeat-resolve is: a readback throw reported as a setup failure
          // sends the reader to a phase that worked. This read is also the only shape
          // here a widget can actually reach, because it runs after the widgets have
          // been imported and instantiated.
          //
          // EACH REGISTRY IS REQUIRED TO BE AN ARRAY BEFORE ITS LENGTH IS COUNTED. A
          // global that exists but is not an array is not zero copies — it is an
          // UNREADABLE count, and folding it into the zero-total branch below would
          // report "no substrate was found" about a page where one demonstrably was.
          // Absent is still zero: a widget that declares no framework publishes no
          // version global at all, and that case is the genuine zero this keeps
          // distinct — as is a host-provided runtime module the page SUPPLIES but no
          // widget on it imports, which is never evaluated and therefore announces
          // nothing. MODULE-027 states that case in as many words: a widget that
          // renders no Markdown is graded exactly as one that does, and it has no way
          // to make a contrary verdict go away, because it cannot cause a module it
          // does not import to load.
          //
          // A widget that rewrites the LENGTH of a real array is a tier-3 targeted
          // forgery, out of scope under CONFORM-009, and this is not an attempt at it.
          // The check is a type check, not an authenticity check, and saying so here
          // stops a later reader mistaking one for the other.
          try {
            // THE TABLE OF HOST-PROVIDED RUNTIME MODULE REGISTRIES, DECLARED INSIDE THE
            // PAGE FOR THE SAME REASON `describe` ABOVE IS: a function crossing the page
            // boundary arrives without its closure, so a table shared with the rest of
            // this file would be `undefined` here.
            //
            // WHICH NAMES ARE THE SUBSTRATE'S IS CARRIED BACK AS DATA RATHER THAN
            // RESTATED ON THE NODE SIDE. Two lists of three names either side of the
            // boundary drift, and the drift is silent because both halves keep running —
            // the general count would simply stop being general, or MODULE-006 would
            // quietly acquire a member.
            //
            // `groutMarkdownVersions` IS SPECIFICATION TEXT, NOT THIS PACKAGE'S CHOICE.
            // MODULE-027 names it, and it is the parser's entry in this table for the
            // same reason the three above are the substrate's: a registry is the only
            // thing a page can be interrogated about, so a member that publishes none
            // cannot be counted by anybody.
            const registries = [
              { name: 'litHtmlVersions', substrate: true },
              { name: 'litElementVersions', substrate: true },
              { name: 'reactiveElementVersions', substrate: true },
              { name: 'groutMarkdownVersions', substrate: false },
            ];
            const counts = {};
            const notArrays = [];
            const substrateNames = [];
            for (const entry of registries) {
              const name = entry.name;
              if (entry.substrate) substrateNames.push(name);
              const value = globalThis[name];
              if (value === undefined || value === null) {
                counts[name] = 0;
                continue;
              }
              if (!Array.isArray(value)) {
                notArrays.push(name);
                continue;
              }
              counts[name] = value.length;
            }
            // NOT RETURNED EARLY ON THE FIRST UNREADABLE NAME, AND THE CHANGE FROM DOING
            // SO IS WHAT KEEPS MODULE-006 EXACTLY WHERE IT WAS. Both name sets are graded
            // from this one observation, so an unreadable registry has to arrive ALONGSIDE
            // the readable counts rather than in place of them. The distinction the
            // capitalised paragraph above draws is preserved by the caller, per name set:
            // an unreadable name inside a set is that set's `cantTell`, and a name outside
            // it changes nothing about that set's verdict.
            // WHICH UNCOUNTABLE SUBSTRATES THE PAGE ACTUALLY LOADED, FROM THE SAME PAGE.
            // A substrate with no version registry cannot be counted, and a count that
            // ignores it is not a pass about the page: a Lit widget beside a Solid one
            // would be graded as Lit alone. The harness page owns the import map, so a
            // substrate is loaded when the URL its specifier (or one of its subpaths)
            // maps to appears among the page's resource entries. Evaluated after the
            // widgets are instantiated, for the same reason the counts are.
            const loadedUncounted = [];
            try {
              const mapText = document.querySelector('script[type="importmap"]')?.textContent;
              const imports = (mapText ? JSON.parse(mapText).imports : null) ?? {};
              const entries = performance.getEntriesByType('resource');
              if (bufferFull || entries.length >= bufferLimit) {
                return {
                  readbackError:
                    'the page resource buffer was full or could not be sized, so which ' +
                    'substrates it loaded could not be read',
                };
              }
              const fetched = new Set(entries.map((entry) => entry.name));
              for (const specifier of uncountedSubstrates) {
                const mapped = Object.entries(imports).filter(
                  ([key]) => key === specifier || key.startsWith(`${specifier}/`),
                );
                if (
                  mapped.some(([, target]) => fetched.has(new URL(target, document.baseURI).href))
                ) {
                  loadedUncounted.push(specifier);
                }
              }
            } catch (error) {
              return { readbackError: describe(error) };
            }
            return { counts, unreadableCounts: notArrays, substrateNames, loadedUncounted };
          } catch (error) {
            return { readbackError: describe(error) };
          }
        } catch (error) {
          return { probeError: describe(error) };
        }
      },
      {
        urls: widgetUrls,
        registerModule: REGISTER_MODULE,
        hostModule: MINIMAL_HOST_MODULE,
        uncountedSubstrates: UNCOUNTED_SUBSTRATES,
      },
    );

    // A rejection at the page boundary is folded into the probe-error field this
    // assertion already maps to `cantTell`. Nothing about the widget was observed:
    // the page went away, or the evaluation never completed.
    const outcome = evaluated.harnessError
      ? { probeError: `${evaluated.harnessError} (the page-side evaluation never completed)` }
      : evaluated.value;

    // Checked before the existing branches, so an unclassified field cannot fall
    // through into a verdict about the widget.
    // THE THREE TERMINAL FAULTS REACH BOTH IDENTIFIERS WITH ONE SENTENCE EACH. Nothing
    // was counted for either name set, so withholding MODULE-028 here and leaving the
    // completion pass in src/index.js to invent it would tell a reader the assertion was
    // never reached — when in fact it ran and could not see.
    if (outcome.probeError) {
      const detail =
        "the harness's own page-side setup for this assertion threw before the widgets could " +
        `be judged, so nothing about them was observed: ${outcome.probeError}. This is a ` +
        'harness fault, not a widget fault.';
      return [cantTell(id, detail), cantTell('MODULE-028', detail)];
    }
    if (outcome.readbackError) {
      const detail =
        'the widgets were instantiated, but reading back the host-provided runtime module ' +
        'version registries this assertion counts threw, so no copy count was observed: ' +
        `${outcome.readbackError}`;
      return [cantTell(id, detail), cantTell('MODULE-028', detail)];
    }
    if (outcome.error) {
      const detail = `the widgets could not all be instantiated: ${outcome.error}`;
      return [cantTell(id, detail), cantTell('MODULE-028', detail)];
    }

    const { counts, unreadableCounts, substrateNames, loadedUncounted = [] } = outcome;
    const substrate = new Set(substrateNames);
    const everyName = [...Object.keys(counts), ...unreadableCounts].sort();

    /**
     * Grade one name set from the single observation above.
     *
     * THE THREE-WAY VERDICT LIVES HERE AND IS APPLIED PER NAME SET. An unreadable
     * registry INSIDE the set is that set's `cantTell` — "a registry is there and its
     * copies could not be counted", which is neither the zero-total branch nor a pass.
     * A registry absent from the page is a genuine zero. A registry unreadable OUTSIDE
     * the set changes nothing about this set, which is the property that keeps
     * MODULE-006 answering about the substrate after the count was generalised.
     *
     * @param {string} identifier
     * @param {string[]} names
     * @param {{unreadable: (names: string[]) => string, none: string,
     *   duplicated: (pairs: [string, number][]) => string}} wording
     */
    const gradeCopies = (identifier, names, wording) => {
      const unreadable = names.filter((name) => unreadableCounts.includes(name));
      if (unreadable.length > 0) return cantTell(identifier, wording.unreadable(unreadable));

      const observed = Object.fromEntries(names.map((name) => [name, counts[name]]));
      const total = Object.values(observed).reduce((sum, n) => sum + n, 0);

      const duplicated = Object.entries(observed).filter(([, n]) => n > 1);
      if (duplicated.length > 0) return fail(identifier, wording.duplicated(duplicated));
      // A PASS NEEDS EVERY LOADED SUBSTRATE TO HAVE BEEN COUNTED. A loaded one with no
      // registry was not counted at all, so the honest verdict is that the page was not
      // fully observed. A duplicate among the counted ones is still a failure, above:
      // what was counted is still a finding.
      if (loadedUncounted.length > 0) {
        return cantTell(
          identifier,
          `the page loaded ${loadedUncounted.join(' and ')}, which publishes no version ` +
            'registry and therefore cannot be counted from outside. The copies that could be ' +
            `counted number ${JSON.stringify(observed)}, but a count that leaves a loaded ` +
            'substrate out is not a verdict about the page.',
        );
      }
      // AFTER THE UNCOUNTED CHECK, NOT BEFORE: a page whose only substrate is uncountable has a
      // zero total too, and the zero wording ("these widgets use no substrate") would be false
      // about it. Order: unreadable, duplicate, uncounted, zero, pass.
      if (total === 0) return cantTell(identifier, wording.none);
      return pass(identifier, observed);
    };

    const instantiated = `${widgetUrls.length} widget${widgetUrls.length === 1 ? '' : 's'}`;

    return [
      gradeCopies(
        id,
        everyName.filter((name) => substrate.has(name)),
        {
          unreadable: (names) =>
            `the page publishes ${names.join(' and ')} as something other than ` +
            'an array, so the number of substrate copies could not be counted from it. A ' +
            'substrate version registry is an array of version strings; a value of any other ' +
            'shape is an unreadable count rather than a count of zero.',
          // A widget that declares no framework is a first-class case (MODULE-002), and
          // it publishes no version global. So does a substrate that simply does not
          // track versions. The two are indistinguishable from here, and neither is a
          // pass: reporting one would be claiming to have counted something.
          none:
            'no widget-substrate version registry was found on the page. Either these widgets ' +
            'use no substrate, which satisfies MODULE-006 vacuously, or they use one that ' +
            'publishes no version global and therefore cannot be counted from outside.',
          duplicated: (pairs) =>
            `more than one copy of the widget substrate is on the page after instantiating ` +
            `${instantiated}: ${pairs.map(([name, n]) => `${name}×${n}`).join(', ')}. ` +
            'A substrate bundled into a widget rather than imported by bare specifier is the ' +
            'usual cause (MODULE-001).',
        },
      ),
      gradeCopies('MODULE-028', everyName, {
        unreadable: (names) =>
          `the page publishes ${names.join(' and ')} as something other than an array, so the ` +
          'number of copies of that host-provided runtime module could not be counted from it. ' +
          'A version registry is an array of version strings; a value of any other shape is an ' +
          'unreadable count rather than a count of zero (MODULE-027).',
        // NOT A FAILURE, AND NOT A PASS EITHER. A page whose widgets import no
        // host-provided runtime module at all conforms — MODULE-027 says so in as many
        // words — but from here it is indistinguishable from a page whose members
        // publish no registry, and reporting a pass would be claiming to have counted
        // something. `cantTell` is the honest verdict, and it is not a finding against
        // the widget.
        none:
          'no host-provided runtime module version registry was found on the page. Either ' +
          'these widgets import none of the set — which satisfies MODULE-028 vacuously and is ' +
          'a conforming page rather than a fault — or they import members that publish no ' +
          'version registry and therefore cannot be counted from outside.',
        duplicated: (pairs) =>
          'more than one copy of a host-provided runtime module is on the page after ' +
          `instantiating ${instantiated}: ` +
          `${pairs.map(([name, n]) => `${name}×${n}`).join(', ')}. ` +
          'A member bundled into a widget rather than imported by bare specifier is the usual ' +
          'cause (MODULE-022), and a second copy of the Markdown parser is a second tokenizer ' +
          'configuration nobody on the page can see.',
      }),
    ];
  });

  // WHAT `withHarnessPage` RETURNS WHEN IT COULD NOT OPEN A PAGE IS A SINGLE RESULT FOR
  // THE IDENTIFIER IT WAS HANDED, AND THIS IS THE ONE CALL SITE THAT OWES TWO. Mapping
  // its sentence onto MODULE-028 rather than leaving that identifier to the completion
  // pass keeps the pair's shape unconditional: every path out of this function returns
  // two results, so a caller never has to ask which it got. The array is the
  // discriminator, because a result object is not one.
  if (!Array.isArray(graded)) return [graded, cantTell('MODULE-028', graded.detail)];
  return graded;
}

// Covers: MODULE-017, MODULE-018, MODULE-019
//
// This is the assertion the URL-keyed cache exists to make true, and the reason
// MODULE-017 is written the way it is. Two independently pinned builds of one
// widget suggest the same tag name — they are the same widget — so the host must
// derive two distinct resolved names and register both, and it can only do that if
// its cache is keyed by pinned module URL. A cache keyed by tag name registers the
// first build and throws on the second.
//
// The check that both *rendered distinguishable content* is not padding. "Both
// registered" is satisfiable by a host that registered one class twice under two
// names, and "both are in the DOM" is satisfiable by one element rendered twice.
// Comparing what each build actually put on the page is the only version of this
// that cannot pass on the wrong thing, which is why the fixture's two builds differ
// in exactly one visible respect and nothing else.
/**
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} firstUrl A pinned build.
 * @param {string} secondUrl A different pinned build of the same widget.
 * @returns {Promise<object>} A result. The page-side outcome it is derived from
 *   carries the findings, or one of three terminal errors: `{error}` when the render
 *   loop threw; `{repeatError}` when the MODULE-018 repeat-resolve threw; or
 *   `{probeError}` when the harness's own page-side setup threw before either build
 *   was judged. They stay separate because their messages send a reader to different
 *   places, and a message that sends a reader to a phase that worked is worse than no
 *   message.
 *
 *   `{readbackError}` is NOT one of them: it arrives ALONGSIDE the findings, because
 *   a failure to read the host cache afterwards must not discard a violation the
 *   render loop already observed.
 *
 *   THE REGISTRATION COUNT COMES FROM `readRegisteredNames`, NOT FROM THE RAW
 *   PER-PAGE LOG, and the outcome a reader most needs to find is the one that
 *   follows from it: a recorder the harness could not attach to the browser context
 *   reports `cantTell` and says so as a harness fault. It does not report a
 *   MODULE-017 `fail`, which is what a count of zero read from an empty raw log used
 *   to produce for a widget that may be entirely conformant (CONFORM-008). A record
 *   disturbed after the builds ran is `cantTell` for the same reason (CONFORM-007).
 */
export async function assertTwoPinnedVersionsCoexist(context, firstUrl, secondUrl) {
  const id = 'MODULE-017';

  if (!secondUrl) {
    return cantTell(
      id,
      'only one pinned build was supplied, so coexistence was not exercised. Point the suite ' +
        'at a second pinned build of the same widget to check it — this is the one requirement ' +
        'in the module topology that a single-build run cannot reach.',
    );
  }

  if (firstUrl === secondUrl) {
    return cantTell(
      id,
      'coexistence needs two different pinned module URLs; the same URL was given twice.',
    );
  }

  return withHarnessPage(context, id, async (page) => {
    const evaluated = await evaluateGuarded(
      page,
      async ({ urls, registerModule, hostModule }) => {
        // Redeclared inside the page rather than shared with the rest of the file: a
        // function crossing the page boundary arrives without its closure. TOTAL, and
        // the totality is not decoration: every call to it below is inside a catch
        // block, so a throw from here has nowhere left to land and becomes the process
        // death this whole file is arranged to prevent.
        const describe = (error) => {
          try {
            const message = error === null || error === undefined ? null : error.message;
            if (typeof message === 'string' && message !== '') return message.slice(0, 400);
          } catch {
            // The value's own accessor threw; try coercion.
          }
          try {
            const coerced = String(error);
            if (typeof coerced === 'string' && coerced !== '') return coerced.slice(0, 400);
          } catch {
            // Coercion is a property access in disguise, and it threw too.
          }
          return 'a thrown value whose own description could not be read';
        };

        // The catch-all, and everything below is inside it — the harness's own dynamic
        // imports, the host construction, and the assignment onto the harness global
        // included. A throw crossing the page boundary ends the Node process rather
        // than producing a verdict, reproduced live against this package on
        // 2026-08-13, and the property wanted here is "no path throws" rather than a
        // list of anticipated throws that somebody extends by hand.
        try {
          const { resolveElement, resolvedCount } = await import(registerModule);
          const { createMinimalHost } = await import(hostModule);
          const host = createMinimalHost();
          window.__webnubs.host = host;

          const rendered = [];
          try {
            for (const url of urls) {
              const tagName = await resolveElement(url);
              const element = host.mount(tagName, window.__webnubs.mount);
              if (element.updateComplete) await element.updateComplete;
              const root = element.shadowRoot ?? element;
              rendered.push({ url, tagName, text: (root.textContent ?? '').trim() });
            }
          } catch (error) {
            return { error: describe(error) };
          }

          // MODULE-018: at most one import and one registration per pinned URL. Asking
          // for the first URL again must be answered from the cache rather than by a
          // second registration, and the cache size is what proves it.
          //
          // Guarded, because this call sits after the render loop's catch has closed
          // and a throw here would cross the `page.evaluate` boundary — which ends the
          // process rather than producing a verdict. Guarded SEPARATELY rather than by
          // widening the loop's try: that catch's message is about registering and
          // rendering the two builds, and reporting a repeat-resolve throw through it
          // would send the reader to the wrong loop.
          let repeatTag;
          try {
            repeatTag = await resolveElement(urls[0]);
          } catch (error) {
            return { repeatError: describe(error) };
          }

          // The final readback, guarded separately for the same reason. It no longer
          // reads the harness global's recorded calls — the registration count comes
          // from the Node-side stream now, which removes one of this body's failure
          // modes outright and one of a widget's routes into it.
          //
          // THE FINDINGS ARE RETURNED ALONGSIDE THE READBACK ERROR RATHER THAN
          // INSTEAD OF IT. The render loop has already
          // gathered everything MODULE-017's verdict is derived from; returning only
          // an error here would discard an observation the assertion had already
          // made, and CONFORM-008 obliges `fail` when a violation was observed.
          let resolvedUrls = null;
          let readbackError = null;
          try {
            resolvedUrls = resolvedCount();
          } catch (error) {
            readbackError = describe(error);
          }
          return { rendered, repeatTag, resolvedUrls, readbackError };
        } catch (error) {
          return { probeError: describe(error) };
        }
      },
      {
        urls: [firstUrl, secondUrl],
        registerModule: REGISTER_MODULE,
        hostModule: MINIMAL_HOST_MODULE,
      },
    );

    // A rejection at the page boundary is folded into the probe-error field this
    // assertion already maps to `cantTell`. Nothing about the two builds was
    // observed: the page went away, or the evaluation never completed.
    const outcome = evaluated.harnessError
      ? { probeError: `${evaluated.harnessError} (the page-side evaluation never completed)` }
      : evaluated.value;

    // Checked before the existing branches, so an unclassified field cannot fall
    // through into a verdict about the widget.
    if (outcome.probeError) {
      return cantTell(
        id,
        "the harness's own page-side setup for this assertion threw before the two builds " +
          `could be judged, so nothing about their coexistence was observed: ` +
          `${outcome.probeError}. This is a harness fault, not a widget fault.`,
      );
    }
    if (outcome.error) {
      return fail(
        id,
        `the two pinned builds could not both be registered and rendered: ${outcome.error}. ` +
          'A NotSupportedError here is the duplicate-name-or-constructor throw MODULE-017 ' +
          'exists to prevent — the host cache is probably keyed by tag name.',
      );
    }

    if (outcome.repeatError) {
      return fail(
        'MODULE-018',
        `re-resolving an already-resolved pinned URL threw: ${outcome.repeatError}. ` +
          'MODULE-018 permits at most one import and one registration per pinned URL for the ' +
          'lifetime of a page, so the second resolve must be answered from the cache and ' +
          'cannot fail. A throw here means the host attempted the import or the registration ' +
          'again.',
      );
    }

    const [first, second] = outcome.rendered;

    // EVERY FINDINGS-DERIVED VERDICT IS EVALUATED BEFORE THE READBACK-ERROR BRANCH
    // BELOW, AND THE ORDER IS NORMATIVE RATHER THAN TASTEFUL. The render loop above
    // has already observed everything these branches judge. CONFORM-008 obliges a
    // `fail` once a violation has been observed, so a later failure inside this same
    // assertion must not be able to discard a finding it had already made — which is
    // exactly what a readback-error branch placed above these did.
    //
    // THE REGISTRATION COUNT COMES FROM THE SAME DISTURBANCE-AWARE READBACK EVERY
    // OTHER CONSUMER OF THE RECORD USES, AND THAT IS THE CHANGE THAT MATTERS HERE.
    // It used to come from the raw per-page stream, which returns an empty log with
    // no signal at all for a page the recorder never reached — so a failure to attach
    // the binding to the browser context, a fault `ensureDefineRecorder`'s own
    // documentation names as possible because a third party embedding
    // `runProtocolSuite` may already have claimed the name, was indistinguishable
    // from "zero registrations occurred" and reported as a MODULE-017 `fail` against
    // the widget. CONFORM-008 requires the opposite disposition, and the readback is
    // where the fault surfaces: `withHarnessPage` awaits the attachment and discards
    // the result, so nothing at the call site can see it.
    const recorded = await readRegisteredNames(page);
    const registered = recorded.names;

    // THE BRANCH ORDER BELOW IS NORMATIVE UNDER CONFORM-007 AND CONFORM-008 RATHER
    // THAN A MATTER OF TASTE, AND IT EXTENDS THE RULE STATED IMMEDIATELY ABOVE.
    // Branches 1 to 3 are render-loop observations and nothing later may discard
    // them. Branches 4 and 5 say the record itself cannot support a verdict. Only
    // then is the count judged, so a count of zero is reached only when the record is
    // known to be both readable and undisturbed.
    //
    //   1. Both builds resolved to the same tag name — `fail`.
    //   2. Either build rendered nothing — `fail`.
    //   3. Both rendered identical content — `cantTell`, indeterminate on its own
    //      evidence.
    //   4. The readback reports unreadability — `cantTell`, a harness fault.
    //   5. The readback reports interference — `cantTell`, a disturbed record.
    //   6. The streamed name count is not two — `fail`.
    //
    // MOVING THE TWO RENDERED-CONTENT BRANCHES ABOVE THE COUNT BRANCH IS DELIBERATE
    // AND NOT INCIDENTAL. Each is a violation the render loop already observed, and
    // CONFORM-008 obliges the verdict an observed violation earns even when the
    // registration record turns out afterwards to be unreadable.
    if (first.tagName === second.tagName) {
      return fail(
        id,
        `both pinned builds resolved to the same tag name "${first.tagName}", so only one of ` +
          'them is on the page. A host derives the resolved name from the suggested name plus ' +
          'a discriminator that distinguishes two pinned URLs.',
      );
    }

    if (first.text === '' || second.text === '') {
      return fail(
        id,
        'a pinned build registered but rendered nothing, so coexistence was not demonstrated. ' +
          `Rendered content was ${JSON.stringify(first.text)} and ${JSON.stringify(second.text)}.`,
      );
    }

    if (first.text === second.text) {
      return cantTell(
        id,
        'both builds registered under distinct tag names and both rendered, but they rendered ' +
          `identical content (${JSON.stringify(first.text)}), so this run cannot distinguish ` +
          'two coexisting builds from one build rendered twice. Give the two pinned builds one ' +
          'visible difference and re-run.',
      );
    }

    if (recorded.unreadable) {
      return cantTell(
        id,
        'the harness could not attach or reach its registration recorder, so nothing about ' +
          'what the two pinned builds registered was observed and the registration count this ' +
          `verdict needs does not exist: ${recorded.unreadable} This is a harness or browser ` +
          'fault rather than a widget fault.',
      );
    }
    if (recorded.interference) {
      return cantTell(
        id,
        "both builds were instantiated and judged, and the harness's registry recorder then " +
          'disagreed with its own bookkeeping, so the registration record the count is derived ' +
          `from was disturbed after the builds ran and cannot support a verdict: ` +
          `${recorded.interference}`,
      );
    }

    if (registered.length !== 2) {
      return fail(
        id,
        `expected exactly two registrations for two pinned builds; the registration record ` +
          `holds ${registered.length}: ${registered.join(', ') || '(none)'}.`,
      );
    }

    // ONLY NOW. Every verdict above is derived from an observation the render loop
    // had already made; this is the first branch that needs the readback, so it is
    // the first place a readback failure can honestly stop the assertion.
    if (outcome.readbackError) {
      return cantTell(
        id,
        'both builds were instantiated and judged, but reading back the host cache this ' +
          `assertion's MODULE-018 check depends on threw, so the cache was never inspected: ` +
          `${outcome.readbackError}. This read happens after widget code has run, so a widget ` +
          "that disturbs the harness's own page state reaches it. Nothing observed before this " +
          'point was discarded — the findings above were evaluated first (CONFORM-008).',
      );
    }

    if (outcome.repeatTag !== first.tagName || outcome.resolvedUrls !== 2) {
      return fail(
        'MODULE-018',
        `re-resolving ${first.url} produced a second registration rather than the cached ` +
          `tag name (cache holds ${outcome.resolvedUrls} URLs, repeat resolved to ` +
          `"${outcome.repeatTag}"). MODULE-018 permits at most one import and one ` +
          'registration per pinned URL for the lifetime of a page.',
      );
    }

    return pass(id, {
      first: { tagName: first.tagName, text: first.text },
      second: { tagName: second.tagName, text: second.text },
    });
  });
}

// Covers: MODULE-011, MODULE-012, MODULE-013, MODULE-014
//
// The export pair is the whole module contract, and it is the first thing an
// implementer gets wrong. Checked here rather than only in the command-line entry
// point so that it appears in the machine-readable results as a requirement rather
// than as a usage error the report never mentions.
/**
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} widgetUrl
 * @param {object} [options]
 * @param {boolean} [options.thirdParty] When true, the reserved-prefix rule applies.
 * @returns {Promise<object>}
 */
export async function assertExportShape(context, widgetUrl, { thirdParty = false } = {}) {
  const id = 'MODULE-011';
  return withHarnessPage(context, id, async (page) => {
    const exported = await describeExportsOnPage(page, widgetUrl);

    if (exported.harnessError) {
      return cantTell(
        id,
        `the export shape of ${widgetUrl} was never read, because the harness could not ` +
          `complete the page-side evaluation: ${exported.harnessError}. This is a harness or ` +
          'browser fault rather than a widget fault.',
      );
    }
    if (exported.error) {
      return cantTell(id, `${widgetUrl} did not load: ${exported.error}`);
    }
    if (!exported.hasWidgetClass) {
      return fail(
        id,
        `${widgetUrl} exports no WidgetClass. A widget module exports the element class and ` +
          'a suggested tag name; neither is read from a filename or a manifest, because both ' +
          'must survive being served from an arbitrary URL.',
      );
    }
    if (!exported.hasSuggestedTagName) {
      return fail(
        'MODULE-014',
        `${widgetUrl} exports no usable suggestedTagName (its type is ` +
          `${exported.suggestedTagNameType}). A host rejects this by name rather than ` +
          'deriving a tag name from the URL, the filename, or a counter — those turn a ' +
          'malformed distribution into a widget registered under a name nobody chose.',
      );
    }
    if (!exported.suggestedTagName.includes('-')) {
      return fail(
        'MODULE-012',
        `the suggested tag name "${exported.suggestedTagName}" carries no vendor prefix. ` +
          'Without one, two independently authored widgets that both call themselves a ' +
          'flashcard are the same suggestion.',
      );
    }
    if (thirdParty && exported.suggestedTagName.startsWith('webnubs-')) {
      return fail(
        'MODULE-013',
        `the suggested tag name "${exported.suggestedTagName}" uses the webnubs- prefix, which ` +
          'is reserved to this project. Nothing prevents it technically; the conformance suite ' +
          'reports it, which is the whole mechanism by which a naming reservation means anything.',
      );
    }

    return pass(id, { suggestedTagName: exported.suggestedTagName });
  });
}

/**
 * Read a widget module's exports from inside the page.
 *
 * Shared with the command-line entry point's preflight, which needs the same facts
 * to tell a developer whether their file was missing or merely the wrong shape —
 * and needs them before it spends thirty seconds running the rest of the suite.
 * Exported from this file rather than duplicated, so the error the CLI prints and
 * the requirement the report records can never describe different things.
 *
 * The `harnessError` field is distinct from `error` and the distinction decides who
 * gets blamed. `error` means the module would not load, which is a fact about the
 * module and the operator's problem to fix. `harnessError` means the question never
 * reached the page, which is a fact about the browser — the command line reports it
 * as an unready environment rather than telling the operator their module is broken.
 *
 * @param {import('@playwright/test').Page} page A page already on the harness.
 * @param {string} widgetUrl
 * @returns {Promise<{error?: string, harnessError?: string, hasWidgetClass?: boolean,
 *   hasSuggestedTagName?: boolean, suggestedTagName?: string, suggestedTagNameType?: string,
 *   names?: string[]}>}
 */
export function describeExportsOnPage(page, widgetUrl) {
  // NOT DECLARED `async`, AND THAT IS A CONSTRAINT RATHER THAN A STYLE CHOICE. The
  // source-scanning tests in tests/protocol.spec.js count `export async function`
  // declarations per file and require exactly one `// Covers:` comment for each,
  // because that equality is what lets the identifier-ownership map attribute every
  // emitted identifier to exactly one assertion. This is a shared helper — it owns no
  // requirement and carries no covers comment — so declaring it `async` would make it
  // read as a tenth assertion to that scan and break an invariant it has nothing to
  // do with. It returns a promise either way.
  return evaluateGuarded(
    page,
    async (url) => {
      // Redeclared inside the page rather than shared with the rest of the file: a
      // function crossing the page boundary arrives without its closure. TOTAL,
      // because it is called from inside a catch block and a throw from there has
      // nowhere left to land.
      const describe = (error) => {
        try {
          const message = error === null || error === undefined ? null : error.message;
          if (typeof message === 'string' && message !== '') return message.slice(0, 400);
        } catch {
          // The value's own accessor threw; try coercion.
        }
        try {
          const coerced = String(error);
          if (typeof coerced === 'string' && coerced !== '') return coerced.slice(0, 400);
        } catch {
          // Coercion is a property access in disguise, and it threw too.
        }
        return 'a thrown value whose own description could not be read';
      };

      // The namespace reads are inside the guard, not only the import. Reading a
      // property of a module namespace is not the inert operation it looks like: a
      // binding still in the temporal dead zone under a circular import throws
      // `ReferenceError` on access. Unguarded, that throw would cross the page
      // boundary and end the command-line process during preflight — before a single
      // assertion had run — instead of producing the usage message this function's
      // `{error}` shape exists to produce.
      try {
        const namespace = await import(url);
        const suggested = namespace.suggestedTagName;
        const isString = typeof suggested === 'string';
        return {
          hasWidgetClass: typeof namespace.WidgetClass === 'function',
          // Reported as a boolean and a type name alongside the value, rather than as a
          // sentinel string. A sentinel is a value a caller has to remember to test for,
          // and the one caller who forgets reports a widget whose suggested tag name is
          // literally "<undefined>".
          hasSuggestedTagName: isString && suggested.trim() !== '',
          suggestedTagName: isString ? suggested : '',
          suggestedTagNameType: typeof suggested,
          names: Object.keys(namespace),
        };
      } catch (error) {
        return { error: describe(error) };
      }
    },
    widgetUrl,
  ).then((evaluated) =>
    evaluated.harnessError ? { harnessError: evaluated.harnessError } : evaluated.value,
  );
}
