// The telemetry tier: how a widget represents an attempt whose score is not derivable.
//
// ONE FILE PER SPECIFICATION SECTION IS THIS DIRECTORY'S CONVENTION, AND THIS IS THE FIRST
// TELEMETRY FILE. Measured when this file was written, `EMITTABLE_REQUIREMENTS` carried no
// TELEMETRY identifier at all: every requirement in spec/protocol/05-telemetry.md was
// resolved by a register entry rather than by anything that could grade a widget. So this
// file is not a gap being filled — it is the section's first assertion, and the shape it
// sets is the shape the rest of the section will follow.
//
// ── WHAT IS OBSERVABLE HERE, AND WHAT IS NOT, STATED BEFORE THE CODE BECAUSE IT DECIDES
//    EVERY BRANCH BELOW ──
//
// A conformance suite sees a widget from outside. It can observe WHICH events a widget
// handed to a host and WHAT WAS IN THEM. It cannot observe whether a score for an attempt
// was derivable, because derivability is a fact about the widget's own subject matter — a
// short answer needs a person, a rating has no correct answer, a multiple-choice question
// grades itself — and nothing crosses the host-services channel that says which kind of
// widget this is.
//
// THAT LIMIT IS WHY `result.unscored` IS TREATED AS TESTIMONY RATHER THAN AS DATA. A widget
// that emits one has asserted, in its own voice, that this attempt's result of record is
// final and that no score for it is derivable. That assertion is the antecedent of
// TELEMETRY-037, and it is the only source for it a black-box suite will ever have. So the
// verdicts below are conditioned on it: a widget that never emits `result.unscored` is not
// graded on TELEMETRY-036 or TELEMETRY-037 at all, and saying `cantTell` is the honest
// answer rather than a shortfall. An assertion that returned `pass` there would be a suite
// getting greener as it got less able to see, which is the failure support.js's OUTCOMES
// docstring names.
//
// ── WHY TELEMETRY-037 AND TELEMETRY-038 ARE NOT ONE REQUIREMENT GRADED TWICE ──
//
// They fail on overlapping evidence and they are different questions, and the difference is
// the SCOPE OF THE WINDOW.
//
// TELEMETRY-038 is about ONE ATTEMPT: a widget must not emit both a `result.scored` and a
// `result.unscored` within it. The harm is ambiguity — the host has been told two things
// about one result of record, and §6 makes the most recent `result.scored` authoritative
// only WITHIN ITS OWN KIND and deliberately does not arbitrate across kinds. So the
// question is asked per attempt, delimited by `attempt.started`.
//
// TELEMETRY-037 is about the WIDGET. Its antecedent is "a widget whose result of record is
// final and for which no score is derivable", and TELEMETRY-038's own rationale is what
// makes that a property of the widget rather than of the attempt: "A widget either derived a
// score for this attempt or it did not, and that is a fact about the widget rather than a
// state it passes through." A widget that emitted `result.unscored` anywhere has testified
// to that fact about itself; a `result.scored` from it, in ANY attempt, is the event
// TELEMETRY-037 requires it not to emit.
//
// So TELEMETRY-037's fault is strictly wider than TELEMETRY-038's, and the two verdicts
// come apart on a real widget: `fixtures/telemetry-controls/scored-after-unscored/` puts the
// two result events in two different attempts and is failed by TELEMETRY-037 alone. That
// fixture exists for no other reason. Without it the two identifiers would produce identical
// verdicts on every input this package can build, which is what a requirement that has
// quietly stopped being graded looks like from the outside.
//
// ── THE PAGE BOUNDARY ──
//
// One crossing, through `evaluateGuarded`, like every other assertion here. Nothing in this
// file calls a Playwright page primitive directly; the reason is in support.js's header and
// the structural test in tests/protocol.spec.js is what keeps it true.
//
// ── WHAT CROSSES BACK ──
//
// NOT THE EVENTS. A telemetry payload is widget-authored — a learner's typed answer travels
// in one — and two separate things forbid carrying it here. It may not be structured-
// cloneable at all, in which case the crossing itself would fail and the fault would be
// reported as the harness's. And it is content under the graded party's control, which this
// package does not render into a conformance report; channel.js makes the same refusal at
// its own `safeName`. What crosses is a summary computed in the page: the verb of each
// event, matched against the closed set this section defines, and the NAMES of the keys a
// result payload carried, each sanitised. A learner's answer never leaves the browser.

import {
  MINIMAL_HOST_MODULE,
  REGISTER_MODULE,
  cantTell,
  evaluateGuarded,
  fail,
  pass,
  withHarnessPage,
} from './support.js';

/**
 * The identifier this assertion opens a page for, and therefore the one that owns the
 * harness fault path.
 *
 * TELEMETRY-036 rather than either of the others, because it is the one whose subject —
 * the payload of an event that was emitted — is decided entirely by an observation this
 * page makes. The other two are decided by the same observation, so the choice costs
 * nothing beyond which identifier carries the sentence when no page could be opened; the
 * completion pass in src/index.js appends the other two.
 */
const PAGE_FAULT_ID = 'TELEMETRY-036';

/** The two result-of-record verbs §3.3 and §3.5 define. Nothing else is a result. */
const SCORED = 'result.scored';
const UNSCORED = 'result.unscored';

/**
 * The three identifiers, in the order every path out of this assertion returns them.
 *
 * Held as a constant rather than spelled at each `return`, so that the "always three, always
 * in this order" property is one line a reader can check rather than a claim about six
 * branches. The order is the specification's.
 */
const IDENTIFIERS = Object.freeze(['TELEMETRY-036', 'TELEMETRY-037', 'TELEMETRY-038']);

/**
 * The same sentence for all three identifiers, when nothing about any of them was observed.
 *
 * @param {string} detail
 * @returns {object[]}
 */
function allUnobserved(detail) {
  return IDENTIFIERS.map((id) => cantTell(id, detail));
}

/**
 * Mount a widget under the suite's own host, press its first control, and report what it
 * told the host.
 *
 * THE HOST IS ATTACHED BEFORE THE ELEMENT EXISTS. CHANNEL-006 makes a widget's discovery
 * attempt final for the life of the element, and STANDALONE-011 is why that is reasonable:
 * a host is required to be listening before it connects a widget element. A harness that
 * listened afterwards would grade every widget as having permanently adopted the default
 * no-op host, which records nothing, and every verdict in this file would be about the
 * harness.
 *
 * THE FIRST BUTTON IN THE SHADOW ROOT IS PRESSED, WHICH IS THE SAME EXERCISE PHASE THE TWO
 * SERVICE PROBES IN channel.js USE AND FOR THE SAME REASON. A widget's state read happens on
 * connection; its telemetry happens when a learner does something. Whether a control was
 * found is reported either way, so an assertion that observed no events can say whether
 * there was anything to press — "no events" and "no interface to produce one" are different
 * facts and a verdict that conflated them would accuse a widget of silence it never had the
 * chance to break.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} widgetUrl
 * @param {unknown} [config] The configuration the operator supplied, set on the element as
 *   a host sets it (LIFECYCLE-008) before it is connected. Absent, the widget is mounted with
 *   none, which is what every run did before the operator could supply one.
 * @returns {Promise<Record<string, unknown>>} The probe's findings, or exactly one of the
 *   three error fields channel.js and element-contract.js use with the same meanings:
 *   `{mountError}` — nothing about the widget was observed; `{widgetProbeThrew}` — a read of
 *   a property on the element under test that a verdict depends on threw; `{probeError}` —
 *   the harness's own machinery threw and the widget is not at fault.
 */
async function withTelemetryProbe(page, widgetUrl, config) {
  const evaluated = await evaluateGuarded(
    page,
    async ({ url, registerModule, hostModule, scoredVerb, unscoredVerb, widgetConfig }) => {
      // Redeclared inside the page rather than shared with the rest of this file: a function
      // crossing the page boundary arrives without its closure. Total for the reason every
      // page-side describer in this package is total — it is called from inside a catch
      // block, so a throw from here has nowhere left to land, and coercion is a property
      // access in disguise so one guard is not enough.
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

      // WIDGET-AUTHORED TEXT NEVER REACHES A REPORT UNTRANSFORMED. A payload key is named by
      // the party being graded, and interpolating one into a conformance report puts a
      // string under an adversary's control on a reader's terminal. Lossless for every
      // identifier-shaped name and a refusal to render anything else.
      const safeName = (value) => {
        try {
          if (typeof value !== 'string') return `<${typeof value}>`;
          const trimmed = value.slice(0, 40).replace(/[^A-Za-z0-9_.-]/g, '?');
          return trimmed === '' ? '<empty>' : trimmed;
        } catch {
          return '<unreadable>';
        }
      };

      // Macrotasks rather than microtasks, for the reason channel.js gives at its own: a
      // connection resolves across at least one task on both twins, and a probe that waited
      // only for microtasks would read a widget that had not connected yet.
      const nextTasks = async (times) => {
        for (let index = 0; index < times; index += 1) {
          await new Promise((resolve) => {
            window.setTimeout(resolve, 0);
          });
        }
      };

      try {
        const { resolveElement } = await import(registerModule);
        const { DECLARABLE_SERVICES, DISCOVERY_EVENT_TYPE, HOST_REVISION, createMinimalHost } =
          await import(hostModule);

        let declared = [];
        try {
          const namespace = await import(url);
          const exported = namespace.capabilities;
          if (Array.isArray(exported)) {
            declared = [...exported].filter(
              (entry) => typeof entry === 'string' && DECLARABLE_SERVICES.includes(entry),
            );
          }
        } catch (error) {
          return { mountError: `the widget's main module did not load: ${describe(error)}` };
        }

        const host = createMinimalHost();
        window.__webnubs.host = host;
        const mountPoint = window.__webnubs.mount;

        let connectCalls = 0;
        let element = null;

        // EVERY DECLARED SERVICE IS FORWARDED TO THE SUITE'S OWN HOST, AND AN UNDECLARED ONE
        // THROWS — which is CHANNEL-010's shape and not a second opinion about CHANNEL-009.
        // A widget that calls past its declaration is failed by
        // `assertCallsOnlyDeclaredServices` and by that assertion alone; what matters here is
        // only that the widget experiences the same host it would experience anywhere else,
        // so that what it emits is a fact about the widget rather than about this probe.
        const buildGrant = () => {
          const grant = {};
          for (const name of DECLARABLE_SERVICES) {
            grant[name] = declared.includes(name)
              ? (...args) => host.services[name](...args)
              : () => {
                  throw new Error(
                    `this widget called the host service "${name}", which its capabilities ` +
                      `export does not declare. Add "${name}" to that export and reinstall.`,
                  );
                };
          }
          return Object.freeze(grant);
        };

        const onDiscovery = (event) => {
          event.detail.version = HOST_REVISION;
          const grant = buildGrant();
          event.detail.connect = async () => {
            connectCalls += 1;
            return grant;
          };
          event.stopPropagation();
        };

        mountPoint.addEventListener(DISCOVERY_EVENT_TYPE, onDiscovery);

        try {
          let tagName;
          try {
            tagName = await resolveElement(url);
            element = document.createElement(tagName);
            // The same steps in the same order as the minimal host's `mount`: preferences,
            // then the operator's configuration when there is one, both before connection:
            // LIFECYCLE-023 and LIFECYCLE-010 require them before the widget first renders.
            host.pushPreferences(element);
            if (widgetConfig !== null) host.configure(element, widgetConfig);
            mountPoint.appendChild(element);
            if (element.updateComplete) await element.updateComplete;
          } catch (error) {
            return { mountError: describe(error) };
          }

          await nextTasks(3);
          if (element.updateComplete) await element.updateComplete;

          // ── THE EXERCISE PHASE, AND IT IS WIDER THAN channel.js's ON PURPOSE ──
          //
          // The two service probes next door press the first BUTTON in the shadow root, which
          // is enough for their question: they ask what a widget CALLS, and a widget that
          // reaches a host at all reaches it on connection. This tier asks what a widget SAYS
          // ABOUT AN ATTEMPT, and an attempt does not exist until a learner has done
          // something — so a probe that could only press buttons would report `cantTell` for
          // every widget whose interface is a radio group or a text field, and the `cantTell`
          // would be a fact about the probe wearing the shape of a fact about the widget.
          // Measured: the reference Rating widget's controls are `input[type="radio"]` and it
          // renders no button at all, so the button-only probe never reached it.
          //
          // TWO STEPS, IN THIS ORDER, BECAUSE A SUBMIT-STYLE WIDGET NEEDS BOTH. Text fields
          // are filled first and the non-text control is activated second: a widget that
          // refuses an empty submission — which is the correct behaviour and is what the
          // reference Short Answer does — would otherwise be pressed while empty, refuse, and
          // report nothing.
          //
          // NOTHING HERE IS A CONFORMANCE REQUIREMENT AND NO VERDICT DEPENDS ON A WIDGET
          // HAVING ANY OF THESE CONTROLS. What was exercised is reported alongside every
          // verdict, so a `cantTell` can say whether there was anything to interact with.
          let pressedControl = false;
          let filledField = false;
          try {
            const root = element.shadowRoot;
            const controls =
              root === null || root === undefined
                ? []
                : [...root.querySelectorAll('button, input, select, textarea')];

            // A control a learner types into rather than activates. `type` is read through
            // the property, which the platform normalises — an `input` with no `type`
            // attribute reports `text`.
            const isTextEntry = (node) => {
              try {
                if (node.localName === 'textarea') return true;
                if (node.localName !== 'input') return false;
                return ['text', 'search', 'email', 'url', 'tel', 'number'].includes(node.type);
              } catch {
                return false;
              }
            };

            for (const node of controls.filter(isTextEntry)) {
              try {
                // ORDINARY PROSE, AND DELIBERATELY NOT A PAYLOAD PROBE. This string is
                // whatever a learner might type; a widget's handling of hostile input is a
                // different tier's question, and putting it here would make a telemetry
                // verdict depend on an escaping bug.
                node.value = 'A conformance suite answered this.';
                node.dispatchEvent(new Event('input', { bubbles: true }));
                node.dispatchEvent(new Event('change', { bubbles: true }));
                filledField = true;
              } catch {
                // A control that refuses to be written to is not this tier's finding.
              }
            }

            const activatable = controls.find((node) => !isTextEntry(node));
            if (activatable !== undefined) {
              activatable.click();
              pressedControl = true;
            }
          } catch {
            pressedControl = false;
          }

          await nextTasks(3);
          if (element.updateComplete) await element.updateComplete;

          // ── THE OBSERVATION, REDUCED IN THE PAGE ──
          //
          // The host stores each event exactly as it was handed over, deliberately, so that
          // its log can answer questions later plans ask of it. What crosses back is a
          // summary: the verb, and — for a result of record only — the names of the keys its
          // payload carried. A learner's typed answer is in an `item.responded` payload and
          // has no business in a conformance report or in a Node process.
          //
          // TOTAL. Every property read is guarded, because a widget may hand the host a
          // proxy whose `get` trap throws, and a summariser that died here would report the
          // whole run as a harness fault against a widget that merely emitted something odd.
          const recorded = Array.isArray(host.records?.events) ? host.records.events : [];
          const summary = [];
          let summaryError = null;
          for (const event of recorded) {
            let verb;
            try {
              verb = typeof event?.verb === 'string' ? event.verb : null;
            } catch (error) {
              summaryError = `reading an emitted event's verb threw: ${describe(error)}`;
              break;
            }

            if (verb !== scoredVerb && verb !== unscoredVerb) {
              // Not a result of record. Only the verb is kept, and only so that attempts can
              // be delimited; nothing from the payload is read at all.
              summary.push({ verb: verb === null ? null : safeName(verb), payloadKeys: null });
              continue;
            }

            let payloadKeys;
            try {
              const payload = event.payload;
              payloadKeys =
                payload !== null && typeof payload === 'object'
                  ? Object.keys(payload).map(safeName)
                  : false;
            } catch (error) {
              summaryError = `reading an emitted result payload threw: ${describe(error)}`;
              break;
            }

            summary.push({ verb, payloadKeys });
          }

          if (summaryError !== null)
            return { widgetProbeThrew: { property: 'the emitted event', threw: summaryError } };

          return { connectCalls, pressedControl, filledField, declared, summary };
        } finally {
          mountPoint.removeEventListener(DISCOVERY_EVENT_TYPE, onDiscovery);
        }
      } catch (error) {
        return { probeError: describe(error) };
      }
    },
    {
      url: widgetUrl,
      registerModule: REGISTER_MODULE,
      hostModule: MINIMAL_HOST_MODULE,
      scoredVerb: SCORED,
      unscoredVerb: UNSCORED,
      widgetConfig: config === undefined ? null : config,
    },
  );

  // A rejection at the page boundary is folded into `probeError`, which the caller maps to
  // `cantTell` on all three identifiers. It belongs there and not in `widgetProbeThrew`:
  // what reaches here is the page having gone away or an evaluation that never completed,
  // and the widget authored neither.
  if (evaluated.harnessError) {
    return { probeError: `${evaluated.harnessError} (the page-side evaluation never completed)` };
  }
  return evaluated.value;
}

/**
 * Split a run's events into attempts at each `attempt.started`.
 *
 * Events emitted BEFORE the first `attempt.started` form their own group rather than being
 * discarded. A widget that reports a result without ever starting an attempt has a different
 * problem — TELEMETRY-026 is where it lives — and dropping those events here would let a
 * widget escape TELEMETRY-038 by never opening an attempt at all.
 *
 * @param {Array<{verb: string|null}>} summary
 * @returns {Array<Array<{verb: string|null}>>}
 */
function attemptsIn(summary) {
  const attempts = [[]];
  for (const entry of summary) {
    if (entry.verb === 'attempt.started') attempts.push([]);
    attempts[attempts.length - 1].push(entry);
  }
  return attempts.filter((group) => group.length > 0);
}

/** How this file describes what a run exercised, on every graded path. */
function exercisedBy(probe) {
  // SAID IN FULL ON EVERY VERDICT, INCLUDING THE PASSES. A reader of a `cantTell` needs to
  // know whether the widget was silent or merely never touched, and a reader of a `pass`
  // needs to know how much of the widget the run actually reached — a pass earned from one
  // click is a smaller claim than the identifier alone conveys, and saying so is cheaper than
  // letting somebody assume otherwise.
  const done = [];
  if (probe.filledField) done.push('every text field in the shadow root was filled');
  if (probe.pressedControl) done.push('the first control that is not a text field was activated');
  return done.length === 0
    ? 'connected; the widget exposes no button, input, select or textarea in its shadow root, ' +
        'so no interaction path was exercised'
    : `connected, and ${done.join(', then ')}`;
}

// Covers: TELEMETRY-036, TELEMETRY-037, TELEMETRY-038
//
// THREE IDENTIFIERS FROM ONE OBSERVATION, AND THE ARRAY IS UNCONDITIONAL. Every path out of
// this function returns three results in `IDENTIFIERS` order, so a caller never has to ask
// which it got — the same discipline `assertSingleSubstrateCopy` states for its pair, and
// for a sharper reason here. All three questions are asked of ONE event stream from ONE
// attempt sequence, and three assertions that each mounted the widget separately would be
// asking about three different runs: a widget whose behaviour varied between them could pass
// each identifier on a different page, which is exactly the split-evidence failure the
// discovery handshake's own docstring refuses.
//
// `runProtocolSuite` spreads the array.
/**
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} widgetUrl
 * @param {{config?: unknown}} [options] `config` is the widget configuration the operator
 *   supplied with `--config`. The suite invents none: a leaf that renders nothing interactive
 *   without content is graded on that empty state unless somebody hands it content.
 * @returns {Promise<object[]>} Three results, always, in IDENTIFIERS order.
 */
export async function assertUnscoredResult(context, widgetUrl, { config } = {}) {
  const graded = await withHarnessPage(context, PAGE_FAULT_ID, async (page) => {
    const probe = await withTelemetryProbe(page, widgetUrl, config);

    if (probe.mountError) {
      return allUnobserved(`the widget could not be mounted: ${probe.mountError}`);
    }
    if (probe.probeError) {
      return allUnobserved(
        'the widget mounted, but the telemetry probe itself threw, so what it emitted was ' +
          `never observed: ${probe.probeError}`,
      );
    }
    if (probe.widgetProbeThrew) {
      // A FAILURE RATHER THAN AN UNOBSERVED CASE, AND THE DISTINCTION IS THE SAME ONE
      // channel.js DRAWS. The harness reached the widget's own event and the widget's own
      // event refused to be read. That is a fact about the widget: a host cannot record what
      // it cannot inspect, and every requirement in this section is about what the host was
      // told.
      const detail =
        `${probe.widgetProbeThrew.property} yielded nothing a verdict can honestly be ` +
        `derived from — ${probe.widgetProbeThrew.threw}. Every event handed to a host is ` +
        'recorded as given; a value whose own properties throw when read cannot be projected ' +
        'onto any reporting system and cannot be validated against the event schema.';
      return IDENTIFIERS.map((id) => fail(id, detail));
    }

    if (probe.connectCalls === 0) {
      return allUnobserved(
        'this widget never connected to the host, so it had no recording service to emit ' +
          'through. Nothing about what it reports was observed on this run — which is not ' +
          'the same as having observed that it reports nothing.',
      );
    }

    const summary = Array.isArray(probe.summary) ? probe.summary : [];
    const unscored = summary.filter((entry) => entry.verb === UNSCORED);
    const scored = summary.filter((entry) => entry.verb === SCORED);
    const exercised = exercisedBy(probe);

    return [
      verdictForPayload(unscored, exercised),
      verdictForVerbChoice(unscored, scored, exercised),
      verdictForCoOccurrence(summary, unscored, scored, exercised),
    ];
  });

  // THE HARNESS FAULT PATH. `withHarnessPage` returns a single `cantTell` for the identifier
  // it was handed when no page could be opened, and this function's contract is three
  // results. Mapping its sentence onto the other two here rather than leaving them to the
  // completion pass keeps the shape unconditional — the same move, for the same reason,
  // that module-topology.js makes for MODULE-028. The array is the discriminator, because a
  // result object is not one.
  if (!Array.isArray(graded)) {
    return [
      graded,
      cantTell('TELEMETRY-037', graded.detail),
      cantTell('TELEMETRY-038', graded.detail),
    ];
  }
  return graded;
}

/**
 * TELEMETRY-036: the payload of a `result.unscored` event is an empty object.
 *
 * @param {Array<{payloadKeys: string[]|false|null}>} unscored
 * @param {string} exercised
 * @returns {object}
 */
function verdictForPayload(unscored, exercised) {
  const id = 'TELEMETRY-036';

  if (unscored.length === 0) {
    return cantTell(
      id,
      `this widget emitted no \`${UNSCORED}\` event on this run, so it produced no payload ` +
        'for this requirement to be about. That is not a finding against the widget: plenty ' +
        'of widgets derive a score for every attempt and have no occasion to emit one. It ' +
        `is also not a pass — nothing was observed. The widget ${exercised}.`,
    );
  }

  const notAnObject = unscored.filter((entry) => entry.payloadKeys === false);
  if (notAnObject.length > 0) {
    return fail(
      id,
      `this widget emitted a \`${UNSCORED}\` event whose \`payload\` is not an object. ` +
        'Every event in this vocabulary carries a `payload`, and this one carries an empty ' +
        'object: the three top-level properties are the same three on every event, so a ' +
        'reader never has to ask which verbs have one. Emit `payload: {}`.',
    );
  }

  const withKeys = unscored.filter((entry) => entry.payloadKeys.length > 0);
  if (withKeys.length > 0) {
    const named = [...new Set(withKeys.flatMap((entry) => entry.payloadKeys))].sort().join(', ');
    return fail(
      id,
      `this widget emitted a \`${UNSCORED}\` event carrying ${named}. TELEMETRY-036 makes ` +
        'that payload an empty object, and the emptiness is the representation rather than ' +
        'a field nobody has needed yet — the verb is the whole message, as it is for ' +
        '`attempt.started`. A `complete` boolean in particular is the one this refuses on ' +
        'purpose: its false value would say "there is a result of record, it has no score, ' +
        'and the work is not finished", which is what `progress.changed` already says under ' +
        'TELEMETRY-019, and two spellings of one fact hand every reader a choice for no ' +
        `gain. Emit \`payload: {}\`. The widget ${exercised}.`,
    );
  }

  return pass(id, { unscoredEvents: unscored.length, exercised });
}

/**
 * TELEMETRY-037: a widget whose result of record is final and unscorable emits
 * `result.unscored` rather than `result.scored`.
 *
 * THE ANTECEDENT IS ESTABLISHED BY THE WIDGET'S OWN TESTIMONY AND THERE IS NO OTHER SOURCE
 * FOR IT. Derivability is internal — a suite cannot tell a rating from a graded question by
 * watching the channel — so this grades only widgets that have said, by emitting
 * `result.unscored` at least once, that they are widgets for which no score is derivable.
 * TELEMETRY-038's rationale is what licenses reading a single such event as a statement
 * about the widget rather than about one attempt: "A widget either derived a score for this
 * attempt or it did not, and that is a fact about the widget rather than a state it passes
 * through."
 *
 * @param {object[]} unscored
 * @param {object[]} scored
 * @param {string} exercised
 * @returns {object}
 */
function verdictForVerbChoice(unscored, scored, exercised) {
  const id = 'TELEMETRY-037';

  if (unscored.length === 0) {
    return cantTell(
      id,
      `this widget emitted no \`${UNSCORED}\` event on this run. Whether a score for an ` +
        'attempt is derivable is a fact about the widget’s own subject matter, and nothing ' +
        'crossing the host-services channel carries it — so a widget that never says it ' +
        'cannot derive one has not been observed to reach the situation this requirement is ' +
        'about, and reporting a pass for it would be grading the requirement against silence. ' +
        `The widget ${exercised}.`,
    );
  }

  if (scored.length > 0) {
    return fail(
      id,
      `this widget emitted \`${UNSCORED}\` — its own statement that no score for its result ` +
        `of record is derivable — and also emitted \`${SCORED}\`. Whether a score can be ` +
        'derived is a fact about the widget rather than a state it passes through, so having ' +
        'said it cannot derive one, every final result it reports has to be reported the same ' +
        'way. The scored event is the one this requirement forbids: an adapter projecting its ' +
        'number against a pass threshold writes a mark into a gradebook that no learner ' +
        `earned. Remove the \`${SCORED}\` emission. The widget ${exercised}.`,
    );
  }

  return pass(id, { unscoredEvents: unscored.length, scoredEvents: 0, exercised });
}

/**
 * TELEMETRY-038: a widget does not emit both a `result.scored` and a `result.unscored`
 * within one attempt.
 *
 * ASKED PER ATTEMPT, WHICH IS WHAT MAKES IT A DIFFERENT QUESTION FROM TELEMETRY-037 RATHER
 * THAN THE SAME ONE ASKED TWICE. The harm this one names is ambiguity inside a single
 * attempt: §6 makes the most recent `result.scored` authoritative within its own kind and
 * deliberately does not arbitrate across kinds, so a host handed both has been told two
 * things about one result of record and has no rule for choosing. A widget that puts the two
 * in different attempts leaves nothing for that rule to arbitrate and passes here — and is
 * still failed by TELEMETRY-037, which is the whole reason
 * `fixtures/telemetry-controls/scored-after-unscored/` exists.
 *
 * @param {object[]} summary
 * @param {object[]} unscored
 * @param {object[]} scored
 * @param {string} exercised
 * @returns {object}
 */
function verdictForCoOccurrence(summary, unscored, scored, exercised) {
  const id = 'TELEMETRY-038';

  if (unscored.length === 0 && scored.length === 0) {
    return cantTell(
      id,
      'this widget reported no result of record at all on this run — neither ' +
        `\`${SCORED}\` nor \`${UNSCORED}\` — so there was no attempt in which the two could ` +
        `have collided. Nothing about this requirement was observed. The widget ${exercised}.`,
    );
  }

  const attempts = attemptsIn(summary);
  const collided = attempts.filter(
    (group) =>
      group.some((entry) => entry.verb === SCORED) &&
      group.some((entry) => entry.verb === UNSCORED),
  );

  if (collided.length > 0) {
    return fail(
      id,
      `${collided.length} of this widget’s ${attempts.length} attempt` +
        `${attempts.length === 1 ? '' : 's'} carried both a \`${SCORED}\` and a ` +
        `\`${UNSCORED}\` event. That tells the host two different things about one result of ` +
        'record, and nothing in this specification says which is the answer: §6 makes the ' +
        'most recent `result.scored` authoritative within its own kind and deliberately does ' +
        'not arbitrate across kinds, because these two events are not two values of one ' +
        `thing. Emit one or the other. The widget ${exercised}.`,
    );
  }

  return pass(id, { attempts: attempts.length, scoredEvents: scored.length, exercised });
}
