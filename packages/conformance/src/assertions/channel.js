// Assertions for spec/protocol/10-host-channel.md.
//
// SEVERAL OF THESE ARE MEANINGLESS ALONE, IN THE SAME WAY THE STANDALONE PAIR IS,
// AND THE FILE KEEPS THEM ADJACENT FOR THE SAME REASON. "The widget dispatched a
// discovery event" is satisfied by a widget that dispatches one on every
// reconnection, which is the CHANNEL-006 violation. "The widget refused an
// incompatible host" is satisfied by a widget that refuses every host, including the
// compatible one it is graded against everywhere else in this suite. "The widget
// called only what it declared" is satisfied by a widget that declares everything
// and by a widget that calls nothing at all. Each check is a half, and the halves
// only mean something because the other assertions in this package run beside them
// on the same fixture.
//
// WHAT THIS FILE GRADES IS A WIDGET, AND NOTHING HERE GRADES A HOST. CHANNEL-010,
// CHANNEL-011, CHANNEL-012 and CHANNEL-022 are obligations the specification puts on
// a host. They are exercised as self-tests against this suite's OWN host in
// tests/protocol.spec.js, and they are deliberately absent from every `// Covers:`
// comment below and from `EMITTABLE_REQUIREMENTS` — a host requirement graded as a
// widget verdict would key an entry in a widget's results file to a claim that widget
// never made. The obligations exist normatively for the viewer of a later phase, and
// the suite's own host is held to them where that host lives.
//
// TWO THINGS THIS FILE DELIBERATELY DOES NOT DO, WRITTEN DOWN SO THE OMISSIONS READ
// AS DECISIONS RATHER THAN AS GAPS:
//
// 1. IT DOES NOT GRADE OVER-DECLARATION. A widget that declares `writeState` and
//    never calls it is not reported as anything. Whether a declared capability is
//    ever exercised is not observable without executing every code path of an
//    arbitrary widget, so any check would be a heuristic — and a heuristic verdict
//    in a conformance report is exactly what the bounded-attestation section warns
//    against. A declaration is a CEILING and never a floor (CHANNEL-012 says so of
//    the host side), so an unexercised declaration violates nothing in the first
//    place. If it is ever cheap to detect, it belongs in the report as a note and
//    never as an outcome.
//
// 2. IT DOES NOT ASSERT THE FRAMING OF ANY TRANSPORT. CHANNEL-019 forbids a host
//    requiring a widget to know the framing that carries host services over a
//    message port, so a suite that asserted one would be asserting the thing the
//    specification refuses to fix. What is graded instead is the property
//    CHANNEL-020 states over the whole specification: two whole result sets, one per
//    transport, compared as sets.
//
// THE THREE-STEP VERDICT RULE APPLIES IN EVERY CONTEXT-TAKING ASSERTION HERE, in the
// order module-topology.js states it: an observed violation is judged first, a
// disturbed observation is `cantTell` and never `pass` and never `fail`, and only
// then the terminal verdict. `cantTell` is reported separately and is never folded
// into the pass count, because a check that could not run is not a check that passed
// and a report that blurred the two would get greener the less it could see.

import {
  HOSTILE_HOST_MODULE,
  MINIMAL_HOST_MODULE,
  PORT_HOST_MODULE,
  REGISTER_MODULE,
  cantTell,
  evaluateGuarded,
  fail,
  pass,
  withHarnessPage,
} from './support.js';

/**
 * How one run of the suite differs from the reference run.
 *
 * TWO INDEPENDENT AXES AND NOT ONE MODE ENUM, because the specification states two
 * independent properties over the whole document: CHANNEL-020 is about the transport
 * that carries host services and CHANNEL-021 is about a host that is slow or does not
 * answer. Collapsing them into one "mode" would make a divergence unattributable —
 * the entire value of a double run is that exactly one thing changed between the two.
 *
 * THE DEFAULT IS THE REFERENCE RUN, so every existing caller keeps the behaviour it
 * had and a run that asked for no comparison is bit-for-bit the run it was before
 * this plan.
 */
export const REFERENCE_RUN = Object.freeze({
  hostMode: 'cooperative',
  transport: 'same-realm',
  seed: '0',
  engine: 'unknown',
});

/**
 * Fill a partial run description in, so a caller may name only what it is changing.
 *
 * @param {object} [run]
 * @returns {{hostMode: string, transport: string, seed: string, engine: string}}
 */
function runOrReference(run) {
  return { ...REFERENCE_RUN, ...(run ?? {}) };
}

/**
 * The revision this file's incompatible host announces.
 *
 * A major nobody will ever publish, rather than "one ahead of whatever the suite's
 * host announces". The arithmetic version was written first and is wrong in a way
 * that only shows up years later: CHANNEL-004 makes compatibility a comparison
 * between the HOST's revision and the WIDGET's, and this assertion does not know the
 * widget's — it is not exported, and CHANNEL-003 makes it a fact about when the
 * widget was written rather than something a host can ask for. Deriving the
 * announcement from the suite's own revision therefore grades the widget against a
 * number that moves, and a widget that legitimately claims a later major would one
 * day be handed a COMPATIBLE revision by an assertion whose whole subject is refusal.
 * A fixed, absurd major cannot become compatible with anything.
 *
 * It is also the token the notice is checked for, which is why it is spelled as a
 * revision rather than as a word: the notice has to name the host's announced
 * revision, and a value that did not look like one would let a widget pass this check
 * by printing something else entirely.
 */
const INCOMPATIBLE_REVISION = '999.0.0';

/**
 * How the two cross-run assertions compare a pair of whole result sets.
 *
 * NOT `mergeAcrossEngines`, AND THE TWO MUST NOT BE CONFUSED. That merge combines the
 * SAME run's verdicts across three browser engines and takes the worst. This compares
 * TWO DIFFERENT RUNS of the same widget and asks whether they agree, which is a
 * different question with a different answer for the same inputs.
 *
 * The rule follows the specification's own merge table rather than inventing a second
 * logic. `pass` beside `pass` agrees. `pass` beside `fail` is the divergence the double
 * run exists to produce, and it is the one thing reported as a violation. A `cantTell`
 * on either side is NOT a divergence: it is an unmade observation, and reporting a
 * disagreement for one would raise a false alarm on every observation the second run
 * legitimately prevented. `fail` beside `fail` agrees — both runs saw the same
 * violation, which is a finding for the assertion that owns that requirement and not
 * for this one.
 *
 * @param {object[]} first
 * @param {object[]} second
 * @returns {{compared: number, unobserved: number, diverged: string[], onlyInOne: string[]}}
 */
function compareRunOutcomes(first, second) {
  const outcomesOf = (results) => {
    const map = new Map();
    for (const entry of results) {
      if (!entry || typeof entry.requirementId !== 'string') continue;
      map.set(entry.requirementId, entry.outcome);
    }
    return map;
  };

  const left = outcomesOf(first);
  const right = outcomesOf(second);

  const diverged = [];
  const onlyInOne = [];
  let compared = 0;
  let unobserved = 0;

  for (const [identifier, outcome] of left) {
    if (!right.has(identifier)) {
      onlyInOne.push(identifier);
      continue;
    }
    const other = right.get(identifier);
    if (outcome === 'cantTell' || other === 'cantTell') {
      unobserved += 1;
      continue;
    }
    compared += 1;
    if (outcome !== other) diverged.push(`${identifier} (${outcome} then ${other})`);
  }
  for (const identifier of right.keys()) {
    if (!left.has(identifier)) onlyInOne.push(identifier);
  }

  return { compared, unobserved, diverged: diverged.sort(), onlyInOne: onlyInOne.sort() };
}

/**
 * The verdict both cross-run assertions produce, keyed to the caller's identifier.
 *
 * Shared because the two are one property stated over two different second runs, and
 * two copies of this branch structure would eventually disagree about what an unmade
 * observation means — which is the exact ambiguity the specification's merge table
 * exists to close.
 *
 * @param {string} id
 * @param {object[]|null|undefined} first
 * @param {object[]|null|undefined} second
 * @param {{firstLabel: string, secondLabel: string, requirement: string}} wording
 * @returns {object}
 */
function verdictForRunPair(id, first, second, wording) {
  if (!Array.isArray(first) || !Array.isArray(second)) {
    return cantTell(
      id,
      `this run graded the widget under ${wording.firstLabel} only, so there was no second ` +
        'result set to compare against and nothing about this requirement was observed. It ' +
        'is a property over two whole runs and cannot be computed inside one.',
    );
  }
  if (first.length === 0 || second.length === 0) {
    return cantTell(
      id,
      `one of the two result sets is empty, so no requirement could be compared across ` +
        `${wording.firstLabel} and ${wording.secondLabel}.`,
    );
  }

  const { compared, unobserved, diverged, onlyInOne } = compareRunOutcomes(first, second);

  if (diverged.length > 0) {
    return fail(
      id,
      `${diverged.length} requirement${diverged.length === 1 ? '' : 's'} reached a different ` +
        `verdict under ${wording.firstLabel} than under ${wording.secondLabel}: ` +
        `${diverged.join(', ')}. ${wording.requirement}`,
    );
  }

  if (onlyInOne.length > 0) {
    return cantTell(
      id,
      `the two runs did not report on the same requirements — ${onlyInOne.join(', ')} appears ` +
        'in one result set and not the other — so the comparison this requirement is about ' +
        'was never made. That is a defect in how the two runs were requested rather than an ' +
        'observation about the widget.',
    );
  }

  if (compared === 0) {
    return cantTell(
      id,
      `both runs completed but every requirement reported "not determined" in at least one of ` +
        `them, so nothing was actually compared. ${unobserved} requirement` +
        `${unobserved === 1 ? ' was' : 's were'} unobserved.`,
    );
  }

  return pass(id, {
    compared,
    unobserved,
    firstRun: wording.firstLabel,
    secondRun: wording.secondLabel,
  });
}

/**
 * Mount a widget under a host of this file's making and run one named page-side probe.
 *
 * The probe is selected by name rather than passed as a function, for the reason
 * element-contract.js gives at its own equivalent: a function crossing into the page
 * arrives without its closure, and the reference errors that follow are reported from
 * inside the browser with no useful position. A closed set of named probes is duller
 * and always says what went wrong.
 *
 * THE HOST IS ATTACHED BEFORE THE ELEMENT EXISTS, ON EVERY PROBE, AND THE ORDER IS
 * STANDALONE-011 RATHER THAN TIDINESS. CHANNEL-006 makes a widget's discovery attempt
 * final for the life of the element, and that rule is only reasonable because a host
 * is required to be listening before it connects a widget element. A harness that
 * attached afterwards would grade every widget as having permanently adopted the
 * default no-op host, and every channel verdict in this file would be about the
 * harness.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} widgetUrl
 * @param {'discovery'|'versionRefusal'|'capabilities'|'declaredCalls'|'payloads'} probeName
 * @returns {Promise<Record<string, unknown>>} The probe's findings, or exactly one of
 *   three error fields, which carry the same meanings they carry in
 *   element-contract.js: `{mountError}` — nothing about the widget was observed;
 *   `{widgetProbeThrew: {property, threw}}` — a read of a property ON THE ELEMENT OR
 *   MODULE UNDER TEST that a verdict depends on threw or answered with something no
 *   verdict can honestly be derived from; `{probeError}` — the harness's own machinery
 *   threw, and the widget is not at fault.
 */
async function withChannelProbe(page, widgetUrl, probeName, run, requirementId) {
  const { hostMode, transport, seed, engine } = runOrReference(run);
  const evaluated = await evaluateGuarded(
    page,
    async ({
      url,
      registerModule,
      hostModule,
      hostileModule,
      portHostModule,
      probe,
      incompatibleRevision,
      mode,
      carriage,
      runSeed,
      engineName,
      requirement,
    }) => {
      // Redeclared inside the page rather than shared with the rest of this file: a
      // function crossing the page boundary arrives without its closure. Total for the
      // reason every page-side describer in this package is total — it is called from
      // inside a catch block, so a throw from here has nowhere left to land, and
      // coercion is a property access in disguise so one guard is not enough.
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

      // WIDGET-AUTHORED TEXT NEVER REACHES A REPORT UNTRANSFORMED. A capability name
      // is chosen by the party being graded, and interpolating one into a conformance
      // report puts a string under an adversary's control on a reader's terminal. The
      // declarable names are plain identifiers, so this is lossless for every
      // conformant input and a refusal to render anything else.
      const safeName = (value) => {
        try {
          if (typeof value !== 'string') return `<${typeof value}>`;
          const trimmed = value.slice(0, 40).replace(/[^A-Za-z0-9_.-]/g, '?');
          return trimmed === '' ? '<empty>' : trimmed;
        } catch {
          return '<unreadable>';
        }
      };

      // Macrotasks rather than microtasks. A connection resolves across at least one
      // task on both twins — the substrate's direct transport hops deliberately, and a
      // hand-rolled widget's `.then` is a microtask on top of it — and a probe that
      // waited only for microtasks would read a widget that had not connected yet and
      // report it as one that never did.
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

        if (probe === 'capabilities') {
          let namespace;
          try {
            namespace = await import(url);
          } catch (error) {
            return { mountError: `the widget's main module did not load: ${describe(error)}` };
          }

          let declaration;
          try {
            declaration = namespace.capabilities;
          } catch (error) {
            return {
              widgetProbeThrew: {
                property: 'capabilities',
                threw: `reading the export threw: ${describe(error)}`,
              },
            };
          }

          const present = declaration !== undefined && declaration !== null;
          const isArray = Array.isArray(declaration);

          let frozen = false;
          let entries = [];
          if (isArray) {
            try {
              frozen = Object.isFrozen(declaration);
            } catch {
              frozen = false;
            }
            try {
              entries = declaration.map(safeName);
            } catch (error) {
              return {
                widgetProbeThrew: {
                  property: 'capabilities',
                  threw: `reading its entries threw: ${describe(error)}`,
                },
              };
            }
          }

          return {
            present,
            isArray,
            frozen,
            entries,
            declarable: [...DECLARABLE_SERVICES],
            undeclarable: entries.filter((entry) => !DECLARABLE_SERVICES.includes(entry)),
          };
        }

        const mountPoint = window.__webnubs.mount;

        // THE HOST THE COMPARISON RUNS DIFFER IN, AND THE ONLY THING THEY DIFFER IN.
        // A cooperative run gets the minimal host untouched; an uncooperative one gets
        // the same object decorated, per requirement, from the printed run seed. The
        // decoration is a parameter rather than an import inside the decorator, which
        // is what lets the same decorated object be served over either transport.
        let host = createMinimalHost();
        if (mode === 'uncooperative') {
          const { createHostileHost } = await import(hostileModule);
          host = createHostileHost({
            host,
            seed: runSeed,
            engine: engineName,
            requirementId: requirement,
          });
        }
        window.__webnubs.host = host;

        // THE TRANSPORT THE OTHER COMPARISON DIFFERS IN, APPLIED AT THE FORWARDING STEP
        // AND NOWHERE ELSE. This is the load-bearing decision in the isolated run and
        // it is worth stating plainly: what changes between the same-realm run and the
        // isolated one is HOW A GRANTED CALL IS CARRIED, and nothing else. The probe
        // keeps its own grant, its own recording, its own mount, and its own listener.
        //
        // WHY THAT RESTRAINT IS THE POINT RATHER THAN A SHORTCUT. CHANNEL-020's
        // comparison means something only if exactly one thing changed between the two
        // runs. A second run that also moved the observation apparatus — a different
        // grant, a different listener, a different realm to read the shadow root from —
        // could diverge for a reason belonging to the apparatus, and no reader of the
        // report could tell that from a widget whose satisfaction depended on the
        // transport. Then the one finding the comparison exists to produce would be
        // indistinguishable from the noise around it.
        //
        // WHAT IS ON THE OTHER END IS THE SHIPPED PORT HOST, NOT A STAND-IN. Frames
        // cross a real `MessageChannel`, `createPortHost` dispatches them through the
        // host's transport-neutral `invoke`, and a value that cannot be cloned fails at
        // `postMessage` exactly as it would across a document boundary. The realm
        // boundary itself — the frame document and its agent — is proved separately by
        // the frame tests and by the port round-trip preflight the command line runs
        // before it grades anything in this mode.
        let portHost = null;
        let clientPort = null;
        /** @type {Map<number, (response: unknown) => void>} */
        const pending = new Map();
        let nextCallId = 1;

        /**
         * Carry one granted call to the host.
         *
         * Same-realm: a direct call, which is what every run did before this plan.
         * Isolated: a correlated frame over a real port, settled by the response.
         *
         * RESOLVES AND NEVER REJECTS, on both paths, because CHANNEL-015 forbids a
         * host call producing an unhandled rejection at a widget that omitted a
         * `try`. A payload that cannot cross becomes `payload` from CHANNEL-016's
         * closed set rather than a `DataCloneError` thrown at the caller's own line.
         *
         * @param {string} service
         * @param {unknown[]} args
         * @returns {unknown}
         */
        const forward = (service, args) => {
          if (carriage !== 'isolated') return host.services[service](...args);

          const correlated = service === 'readState' || service === 'writeState';

          if (clientPort === null) {
            return correlated ? Promise.resolve({ ok: false, code: 'transport' }) : undefined;
          }

          if (!correlated) {
            // No correlation id, so nothing is posted back and nothing can be awaited
            // through the back door. CHANNEL-017, and LIFECYCLE-021/022 behind it.
            try {
              clientPort.postMessage({ kind: 'call', service, args });
            } catch {
              // Dropped: there is no id to report it on and nothing may be returned.
            }
            return undefined;
          }

          // ONLY THE PAYLOAD TRAVELS, AND THE TRAILING OPTIONS ARGUMENT DOES NOT.
          // CHANNEL-013 requires the two request/response services to accept a final
          // options argument carrying an `AbortSignal`; an `AbortSignal` is not
          // structured-cloneable and was never meant to cross anything. Posted whole,
          // the frame throws `DataCloneError` and every conformant widget's first state
          // read comes back `payload` — which was measured here before this line
          // existed, and is exactly the shape of failure that would have been reported
          // as the widget's rather than the transport's.
          //
          // Cancellation is consumed at the caller, where CHANNEL-014 puts the
          // deadline, and travels as the `cancel` frame the port host already knows —
          // best-effort by construction, because the call has already settled at this
          // end by the time that frame arrives.
          const last = args.length === 0 ? undefined : args[args.length - 1];
          let options = null;
          try {
            if (last !== null && typeof last === 'object' && !Array.isArray(last) && 'signal' in last) {
              options = last;
            }
          } catch {
            options = null;
          }
          const payload = options === null ? args : args.slice(0, args.length - 1);

          return new Promise((settle) => {
            const id = nextCallId;
            nextCallId += 1;
            pending.set(id, (response) => {
              if (!pending.has(id)) return;
              pending.delete(id);
              settle(response);
            });
            try {
              clientPort.postMessage({ kind: 'call', id, service, args: payload });
            } catch {
              pending.delete(id);
              settle({ ok: false, code: 'payload' });
              return;
            }
            try {
              options?.signal?.addEventListener?.(
                'abort',
                () => {
                  try {
                    clientPort.postMessage({ kind: 'cancel', id });
                  } catch {
                    // Nothing left to say it on, and the caller's own deadline has
                    // already settled the call.
                  }
                },
                { once: true },
              );
            } catch {
              // A widget-supplied `signal` that is not an event target. The call is
              // already in flight and uncancellable, which is conformant and merely
              // wasteful — CHANNEL-014's deadline still ends it at the caller.
            }
          });
        };

        // Declared before any listener is registered, so a listener can compare the
        // event's target against it without a temporal dead zone. It is still `null`
        // when a widget dispatches before it has been created, which is impossible —
        // and a probe that assumed so rather than recording it would have nothing to
        // say if it ever happened.
        let element = null;
        let detach = null;

        /** @type {Array<{type: string, composed: boolean, bubbles: boolean, fromWidget: boolean}>} */
        const discoveries = [];
        let connectCalls = 0;

        /** @type {Array<{service: string}>} */
        const refusals = [];
        /** @type {Array<{service: string, index: number}>} */
        const payloadFailures = [];
        let serviceCalls = 0;

        let declared = [];
        if (probe === 'declaredCalls' || probe === 'payloads') {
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
        }

        // BUILT AFTER THE DECLARATION IS READ, BECAUSE THE WIRE ENFORCES THAT
        // DECLARATION. `createPortHost` consults `declared` on every frame and refuses
        // an undeclared name before it is used to index anything (CHANNEL-011), which
        // is what makes the rule enforceable against a hand-rolled widget that never
        // builds a grant at all.
        if (carriage === 'isolated') {
          const { createPortHost } = await import(portHostModule);
          const channel = new MessageChannel();
          clientPort = channel.port2;
          // Assigned rather than added, which is the port host's own discipline for
          // the reason its header shouts: a port whose queue was never enabled queues
          // every frame in silence, and that is bit-for-bit the never-resolving
          // signature the uncooperative run exists to produce. A suite broken that way
          // would make the two runs AGREE and nothing in the output would look wrong.
          clientPort.onmessage = (event) => {
            const frame = event.data;
            if (frame?.kind === 'response') pending.get(frame.id)?.(frame.response);
          };
          portHost = createPortHost({
            host,
            port: channel.port1,
            // The MODULE'S STATIC EXPORT for the probe that grades CHANNEL-009 and the
            // whole declarable set for the one that grades CHANNEL-018 — exactly the
            // split the two grants below make in the same-realm case, carried onto the
            // wire so both runs enforce the same rule in the same place.
            declared: probe === 'declaredCalls' ? declared : [...DECLARABLE_SERVICES],
          });
        }

        // THE DECLARATION THIS GRANT IS BUILT FROM IS THE MODULE'S STATIC EXPORT AND
        // NOT WHATEVER THE WIDGET SENDS AT CONNECT TIME. CHANNEL-009 is a rule about
        // the `capabilities` export, so a host that enforced against the connect
        // request would be enforcing against a value the widget can choose per call —
        // and a widget that declared two services statically and requested four at
        // connect time would pass. The export is the audit record; this is what makes
        // it one.
        const buildRecordingGrant = () => {
          const grant = {};
          for (const name of DECLARABLE_SERVICES) {
            if (declared.includes(name)) {
              grant[name] = (...args) => forward(name, args);
            } else {
              grant[name] = () => {
                refusals.push({ service: name });
                // Thrown, because that is what CHANNEL-010 requires of an undeclared
                // name on a grant: a message in the caller's realm naming the service
                // and the one line that would permit the call. A recording host that
                // returned quietly would have graded the widget while changing what
                // the widget experienced.
                throw new Error(
                  `this widget called the host service "${name}", which its capabilities ` +
                    `export does not declare. Add "${name}" to that export and reinstall.`,
                );
              };
            }
          }
          return Object.freeze(grant);
        };

        // EVERY DECLARABLE SERVICE IS GRANTED FOR THE PAYLOAD PROBE, WHICH IS NOT AN
        // OVERSIGHT AND IS NOT A SECOND OPINION ABOUT CHANNEL-009. A widget that calls
        // past its declaration is failed by `assertCallsOnlyDeclaredServices` and by
        // that assertion alone. If this probe refused the same call, the argument it
        // was carrying would never be inspected, and one violation would silently
        // conceal the other — so the two probes grade one requirement each, and each
        // one grants exactly what its own question needs.
        const buildPreflightingGrant = () => {
          const optionsTaking = ['readState', 'writeState'];
          const payloadArgsOf = (service, args) => {
            if (!optionsTaking.includes(service) || args.length === 0) return args;
            const last = args[args.length - 1];
            let isOptions;
            try {
              isOptions =
                last !== null &&
                typeof last === 'object' &&
                !Array.isArray(last) &&
                'signal' in last;
            } catch {
              isOptions = false;
            }
            // THE FINAL OPTIONS ARGUMENT IS EXCLUDED, AND THE EXCLUSION IS THE
            // SPECIFICATION RATHER THAN A CONVENIENCE. CHANNEL-013 requires the two
            // request/response services to accept a final options argument carrying an
            // `AbortSignal`, and an `AbortSignal` is not a structured-cloneable value
            // and was never meant to cross anything: cancellation is consumed at the
            // caller, where CHANNEL-014's deadline also lives, and only the payload
            // travels. A preflight that cloned it would fail every conformant widget
            // in the world on its first state read.
            return isOptions ? args.slice(0, args.length - 1) : args;
          };

          const grant = {};
          for (const name of DECLARABLE_SERVICES) {
            grant[name] = (...args) => {
              serviceCalls += 1;
              const payloads = payloadArgsOf(name, args);
              for (let index = 0; index < payloads.length; index += 1) {
                try {
                  structuredClone(payloads[index]);
                } catch {
                  // The thrown value is DELIBERATELY NOT CARRIED. A `DataCloneError`
                  // message can quote the offending value, and this file does not put
                  // widget-authored content into a report. The service and the
                  // argument position are what a developer needs to find the line.
                  payloadFailures.push({ service: name, index });
                }
              }
              return forward(name, args);
            };
          }
          return Object.freeze(grant);
        };

        const onDiscovery = (event) => {
          if (probe === 'discovery') {
            let target;
            try {
              target = event.target;
            } catch {
              target = null;
            }
            discoveries.push({
              type: event.type,
              composed: event.composed === true,
              bubbles: event.bubbles === true,
              fromWidget: element !== null && target === element,
            });
          }

          if (probe === 'versionRefusal') {
            event.detail.version = incompatibleRevision;
            event.detail.connect = async () => {
              connectCalls += 1;
              return Object.freeze({});
            };
            event.stopPropagation();
            return;
          }

          if (probe === 'declaredCalls' || probe === 'payloads') {
            const grant =
              probe === 'declaredCalls' ? buildRecordingGrant() : buildPreflightingGrant();
            event.detail.version = HOST_REVISION;
            event.detail.connect = async () => {
              connectCalls += 1;
              return grant;
            };
            event.stopPropagation();
          }
        };

        // REGISTERED BEFORE THE SUITE'S OWN HOST, AND BOTH RUN. Listeners for one event
        // type on one target run in registration order, and the minimal host's
        // `stopPropagation` halts the walk up the tree without touching its siblings on
        // the node it fired on — which is what lets the `discovery` probe watch a real
        // handshake rather than a simulated one.
        mountPoint.addEventListener(DISCOVERY_EVENT_TYPE, onDiscovery);
        if (probe === 'discovery') detach = host.attach(mountPoint);

        try {
          let tagName;
          try {
            tagName = await resolveElement(url);
            element = document.createElement(tagName);
            // Pushed before connection, because LIFECYCLE-023 requires the language and
            // the preferences to arrive before the widget first renders. Written out
            // rather than delegated to the host's `mount`, because that helper creates
            // the element itself and the discovery listener above has to be holding the
            // reference before the element is connected.
            host.pushPreferences(element);
            mountPoint.appendChild(element);
            if (element.updateComplete) await element.updateComplete;
          } catch (error) {
            return { mountError: describe(error) };
          }

          await nextTasks(3);
          if (element.updateComplete) await element.updateComplete;

          if (probe === 'discovery') {
            const duringFirstConnection = discoveries.length;

            // The reconnection. `removeChild` and `appendChild` are called on the
            // harness's own mount point rather than `element.remove()` on the widget,
            // for the reason element-contract.js records at its own decline probe: a
            // widget declaring `remove(id)` for its own list items shadows
            // `ChildNode.remove`, and a probe that dispatched through the graded
            // party's prototype chain would be asking the widget to disconnect itself
            // and taking its word for it.
            try {
              mountPoint.removeChild(element);
              await nextTasks(2);
              mountPoint.appendChild(element);
            } catch (error) {
              return {
                probeError: `the harness could not reconnect the element it mounted: ${describe(error)}`,
              };
            }

            await nextTasks(3);
            if (element.updateComplete) await element.updateComplete;

            return {
              discoveries,
              duringFirstConnection,
              duringReconnection: discoveries.length - duringFirstConnection,
            };
          }

          if (probe === 'versionRefusal') {
            let root;
            try {
              root = element.shadowRoot;
            } catch (error) {
              return {
                widgetProbeThrew: {
                  property: 'shadowRoot',
                  threw: `reading it threw: ${describe(error)}`,
                },
              };
            }

            let rendered = '';
            try {
              rendered = root === null || root === undefined ? '' : String(root.textContent ?? '');
            } catch (error) {
              return {
                widgetProbeThrew: {
                  property: 'shadowRoot',
                  threw: `reading the text it rendered threw: ${describe(error)}`,
                },
              };
            }

            // ONLY THE MATCHED TOKENS CROSS BACK, NEVER THE NOTICE. The notice is
            // widget-authored text addressed to a page author, and the assertion's
            // question is whether it names two revisions — which the tokens answer
            // completely. Returning the prose as well would put a widget-chosen string
            // into a conformance report for no gain in what is graded.
            const tokens = [];
            const matcher = /\d+\.\d+\.\d+(?:-[A-Za-z0-9.]+)?/g;
            for (const match of rendered.matchAll(matcher)) {
              if (!tokens.includes(match[0])) tokens.push(match[0]);
            }

            return {
              connectCalls,
              hasShadowRoot: root !== null && root !== undefined,
              renderedSomething: rendered.trim() !== '',
              revisionTokens: tokens,
            };
          }

          // The two service probes share an exercise phase. A widget's state read
          // happens on connection; its telemetry happens when a learner does something,
          // so the probe does the one thing every interactive widget in this repository
          // offers — it presses the first button in the widget's own shadow root — and
          // reports whether it found one, so an assertion that observed nothing can say
          // whether there was anything to observe.
          let pressedControl = false;
          try {
            const root = element.shadowRoot;
            const control =
              root === null || root === undefined ? null : root.querySelector('button');
            if (control !== null) {
              control.click();
              pressedControl = true;
            }
          } catch {
            pressedControl = false;
          }

          await nextTasks(3);
          if (element.updateComplete) await element.updateComplete;

          // WHAT THE RUN ACTUALLY DID, RETURNED SO A COMPARISON CANNOT BE VACUOUS.
          // An uncooperative run that quietly failed to decorate, or an isolated run
          // that quietly fell back to a direct call, would produce a result set
          // IDENTICAL to the reference run's — and the cross-run assertion would report
          // a confident `pass` for a comparison that never happened. That is the
          // anti-vacuity hazard this whole phase keeps finding, and the only defence is
          // for the run to say what it carried rather than for a reader to assume it.
          const carried = {
            hostMode: mode,
            transport: carriage,
            // Draws are made only by the two request/response services, so a widget
            // that reads no state legitimately draws nothing. Reported either way.
            hostileDraws: Array.isArray(host.records?.hostileDraws)
              ? host.records.hostileDraws.length
              : 0,
            portCalls: portHost === null ? 0 : portHost.records.calls.length,
            portNotifications: portHost === null ? 0 : portHost.records.notifications.length,
          };

          if (probe === 'declaredCalls') {
            return {
              carried,
              declared,
              connectCalls,
              pressedControl,
              refusals,
              // The wire-level half of the same guarantee. The grant above is
              // client-side and a hand-rolled widget may never construct one, so a
              // refusal recorded by the host's own transport-neutral entry point counts
              // exactly as much as one recorded by the grant.
              wireRefusals: host.records.refusals.map((entry) => ({
                service: safeName(entry.service),
              })),
            };
          }

          return {
            carried,
            declared,
            connectCalls,
            pressedControl,
            serviceCalls,
            payloadFailures,
          };
        } finally {
          mountPoint.removeEventListener(DISCOVERY_EVENT_TYPE, onDiscovery);
          if (detach !== null) {
            try {
              detach();
            } catch {
              // A listener that will not detach is a leak inside a page this harness is
              // about to close. It costs nothing a verdict depends on.
            }
          }
          // Both ends of the channel, on every path. An entangled pair left open holds
          // this page's task source alive, and a call left pending forever holds its
          // caller's continuation with it. Outstanding calls settle with `transport`
          // from CHANNEL-016's closed set rather than being abandoned — the frame
          // agent's own disposition, for its own reason.
          if (portHost !== null) {
            try {
              portHost.close();
            } catch {
              // Teardown after the observation. Nothing a verdict depends on.
            }
          }
          if (clientPort !== null) {
            for (const settle of [...pending.values()]) settle({ ok: false, code: 'transport' });
            pending.clear();
            try {
              clientPort.onmessage = null;
              clientPort.close();
            } catch {
              // Same.
            }
          }
        }
      } catch (error) {
        return { probeError: describe(error) };
      }
    },
    {
      url: widgetUrl,
      registerModule: REGISTER_MODULE,
      hostModule: MINIMAL_HOST_MODULE,
      hostileModule: HOSTILE_HOST_MODULE,
      portHostModule: PORT_HOST_MODULE,
      probe: probeName,
      incompatibleRevision: INCOMPATIBLE_REVISION,
      mode: hostMode,
      carriage: transport,
      runSeed: seed,
      engineName: engine,
      requirement: requirementId,
    },
  );

  // A rejection at the page boundary is folded into `probeError`, which every caller
  // maps to `cantTell`. It belongs there and not in `widgetProbeThrew`: what reaches
  // here is the page having gone away or an evaluation that never completed, and the
  // widget authored neither.
  if (evaluated.harnessError) {
    return { probeError: `${evaluated.harnessError} (the page-side evaluation never completed)` };
  }
  return evaluated.value;
}

// Covers: CHANNEL-001, CHANNEL-006
//
// TWO HALVES OF ONE HANDSHAKE, AND NEITHER IS WORTH ANYTHING ALONE. "An event of the
// normative type reached a host" is satisfied by a widget that dispatches one on
// every reconnection, which is the CHANNEL-006 violation — and a widget moved between
// two parents is reconnected, so this is an ordinary accident rather than an
// adversarial one. "No second event" is satisfied by a widget that never dispatched a
// first. They are graded in one mount because separating them would let a widget pass
// each check on a different page.
//
// The reconnection is induced by the harness's own mount point rather than by asking
// the element to remove itself, so nothing in this probe dispatches through the graded
// party's prototype chain.
/**
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} widgetUrl
 * @returns {Promise<object>}
 */
export async function assertDiscoveryHandshake(context, widgetUrl, run) {
  const id = 'CHANNEL-001';
  return withHarnessPage(context, id, async (page) => {
    const probe = await withChannelProbe(page, widgetUrl, 'discovery', run, id);

    if (probe.mountError) {
      return cantTell(id, `the widget could not be mounted: ${probe.mountError}`);
    }
    if (probe.widgetProbeThrew) {
      return fail(
        id,
        `this element's own ${probe.widgetProbeThrew.property} property yielded nothing a ` +
          `verdict can honestly be derived from — ${probe.widgetProbeThrew.threw}. A widget ` +
          'that makes its own handshake unobservable by its own action is not exonerated by ' +
          'that.',
      );
    }
    if (probe.probeError) {
      return cantTell(
        id,
        'the widget mounted, but the discovery probe itself threw, so the handshake was never ' +
          `observed: ${probe.probeError}`,
      );
    }

    // STEP 1 OF THE THREE-STEP RULE: an observed violation. A widget that dispatched a
    // second event during reconnection did so where the harness was watching, and no
    // later branch may convert that into an unmade observation.
    if (probe.duringReconnection > 0) {
      return fail(
        'CHANNEL-006',
        `this widget dispatched ${probe.duringReconnection} further discovery event` +
          `${probe.duringReconnection === 1 ? '' : 's'} when it was disconnected and ` +
          'reconnected. A widget attempts host discovery exactly once, when it first connects ' +
          'to a document, and the outcome of that attempt is final for the life of the ' +
          'element. An element moved between two parents is reconnected, so a widget that ' +
          'rediscovers can change hosts partway through its life — and it then owes an answer ' +
          'for state it already read from the host it is leaving and for telemetry it already ' +
          'emitted into it. Guard the dispatch on a flag set at first connection.',
      );
    }

    if (probe.duringFirstConnection === 0) {
      return fail(
        id,
        'no host-discovery event reached a host listening on this element’s ancestor while ' +
          'it was being connected. A widget’s host-discovery event must have the type ' +
          '"webnubs:host": an unnamed event is not a handshake, and two conformant ' +
          'implementations that chose different names would miss each other entirely. Dispatch ' +
          'a CustomEvent of that type from the element, composed and bubbling, in ' +
          'connectedCallback.',
      );
    }

    const first = probe.discoveries[0];

    if (!first.composed || !first.bubbles) {
      return fail(
        id,
        `the discovery event was dispatched with composed=${first.composed} and ` +
          `bubbles=${first.bubbles}. A host sits outside the widget’s shadow root by ` +
          'construction, so an event that is not both composed and bubbling cannot reach one — ' +
          'and a widget dispatching it would be talking to nobody while looking as though it ' +
          'had tried.',
      );
    }

    if (!first.fromWidget) {
      return fail(
        id,
        'a discovery event of the right type reached the host, but its target is not the widget ' +
          'element. The handshake identifies the widget by the event’s target, so a host ' +
          'cannot answer an event dispatched from somewhere else — it has nothing to connect.',
      );
    }

    return pass(id, {
      dispatched: probe.duringFirstConnection,
      redispatchedOnReconnection: probe.duringReconnection,
    });
  });
}

// Covers: CHANNEL-004, CHANNEL-005
//
// A HOST IS OFFERED THAT NO WIDGET CAN EVER BE COMPATIBLE WITH, and the widget is
// graded on two separate things it must then do: not adopt it, and say so where the
// person who assembled the page will see it.
//
// The second half is the one that is easy to leave out and expensive to leave out.
// CHANNEL-005 forbids substituting the default no-op host for a host that was refused,
// and the reason is that the substitution is invisible: on a page that has a working
// host, a widget quietly talking to a no-op renders, accepts a learner's answers, and
// routes every one of them and every telemetry event into nowhere. Nobody notices
// until a report comes back empty weeks later. So "did not adopt" is not enough on its
// own — a widget that silently rendered nothing would satisfy it — and the notice is
// what makes the refusal visible.
/**
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} widgetUrl
 * @returns {Promise<object>}
 */
export async function assertVersionCompatibility(context, widgetUrl, run) {
  const id = 'CHANNEL-004';
  return withHarnessPage(context, id, async (page) => {
    const probe = await withChannelProbe(page, widgetUrl, 'versionRefusal', run, id);

    if (probe.mountError) {
      return cantTell(id, `the widget could not be mounted: ${probe.mountError}`);
    }
    if (probe.widgetProbeThrew) {
      return fail(
        id,
        `this element's own ${probe.widgetProbeThrew.property} property yielded nothing a ` +
          `verdict can honestly be derived from — ${probe.widgetProbeThrew.threw}. CHANNEL-005 ` +
          'requires the refusal to be rendered inside the widget’s own shadow root, and a ' +
          'root that cannot be read is a notice nobody can be shown to have written.',
      );
    }
    if (probe.probeError) {
      return cantTell(
        id,
        'the widget mounted, but the version probe itself threw, so what it did with an ' +
          `incompatible host was never observed: ${probe.probeError}`,
      );
    }

    // STEP 1: the observed violation. Calling connect on a host announcing major 999 is
    // adopting a host whose major cannot match any widget's.
    if (probe.connectCalls > 0) {
      return fail(
        id,
        `this widget connected to a host announcing revision ${INCOMPATIBLE_REVISION}. A widget ` +
          'treats a host as compatible if and only if the two announced major revisions are ' +
          'equal and the host’s minor revision is at least the widget’s. Services are ' +
          'added by a minor revision, so a newer host has everything an older widget will ask ' +
          'for and the reverse does not hold — which is why the major comparison is equality ' +
          'and not "at least".',
      );
    }

    if (!probe.hasShadowRoot) {
      return fail(
        'CHANNEL-005',
        'this widget refused the incompatible host and then rendered no shadow root at all, so ' +
          'the person who assembled the page is shown nothing. The notice is what makes a ' +
          'refusal visible: without it, refusing and silently doing nothing are the same thing ' +
          'to everybody looking at the page.',
      );
    }

    if (!probe.renderedSomething) {
      return fail(
        'CHANNEL-005',
        'this widget refused the incompatible host and rendered nothing into its shadow root. ' +
          'A widget that discovers an incompatible host renders a notice naming both the ' +
          'host’s announced revision and its own, addressed to the person who assembled ' +
          'the page, because that person is the only one who can act on it.',
      );
    }

    if (!probe.revisionTokens.includes(INCOMPATIBLE_REVISION)) {
      return fail(
        'CHANNEL-005',
        `this widget rendered a notice that does not name the revision the host announced ` +
          `(${INCOMPATIBLE_REVISION}). A page author reading "this content cannot run here" ` +
          'learns nothing they can act on; the two revisions and the fact that they do not ' +
          'match are the whole of what makes the notice actionable.',
      );
    }

    if (probe.revisionTokens.length < 2) {
      return fail(
        'CHANNEL-005',
        `this widget’s notice names the host’s revision (${INCOMPATIBLE_REVISION}) and ` +
          'no second one, so it does not say what this widget needs. Both revisions are ' +
          'required: a page author who knows only what the page provides cannot tell whether ' +
          'to update the page or the widget.',
      );
    }

    return pass(id, {
      announced: INCOMPATIBLE_REVISION,
      adopted: false,
      revisionsNamedInNotice: probe.revisionTokens.length,
    });
  });
}

// Covers: CHANNEL-007, CHANNEL-008
//
// READ FROM THE MODULE NAMESPACE AND NOT FROM AN INSTANCE, which is the whole point of
// the requirement rather than an implementation convenience. A static export is
// readable without instantiating the widget, without a document, and without a host,
// so the administrator approving an install reads exactly the array the host will
// later enforce against. A value computed at construction time could differ between
// the audit and the run, and the difference would be undetectable from a manifest.
//
// The set is closed at four rather than six, and the two absences are the interesting
// part: preferences are pushed to a widget and focus is mandatory on every widget, so
// neither is declinable by a widget or refusable by a host, and listing them would
// suggest otherwise.
/**
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} widgetUrl
 * @returns {Promise<object>}
 */
export async function assertCapabilityDeclaration(context, widgetUrl, run) {
  const id = 'CHANNEL-007';
  return withHarnessPage(context, id, async (page) => {
    const probe = await withChannelProbe(page, widgetUrl, 'capabilities', run, id);

    if (probe.mountError) {
      return cantTell(id, probe.mountError);
    }
    if (probe.widgetProbeThrew) {
      return fail(
        id,
        `this module's own ${probe.widgetProbeThrew.property} export yielded nothing a verdict ` +
          `can honestly be derived from — ${probe.widgetProbeThrew.threw}. The declaration is ` +
          'read by three parties who must not be able to disagree — the administrator auditing ' +
          'an install, the host at connect time, and this suite — and an export that cannot be ' +
          'read is a declaration none of them has.',
      );
    }
    if (probe.probeError) {
      return cantTell(
        id,
        `the widget's capability declaration was never read: ${probe.probeError}`,
      );
    }

    if (!probe.present) {
      return fail(
        id,
        "this widget's main module exports no `capabilities`. A widget's main module must " +
          'export a frozen array named `capabilities`, alongside the element class and the ' +
          'suggested tag name it already exports. Write ' +
          '`export const capabilities = Object.freeze([]);` and list what the widget calls; an ' +
          'empty array is a complete and honest declaration for a widget that calls nothing.',
      );
    }

    if (!probe.isArray) {
      return fail(
        id,
        "this widget's `capabilities` export is not an array. It is read as one by an " +
          'administrator approving an install, by a host at connect time, and by this suite, ' +
          'so its shape is part of the contract rather than a detail of the widget.',
      );
    }

    // STEP 1 BEFORE THE FROZEN CHECK, DELIBERATELY. An undeclarable member is a defect
    // in the declaration's CONTENT and is legible whether or not the array is frozen;
    // reporting "not frozen" first would send an author to fix the wrapper around a
    // list that is wrong anyway.
    if (probe.undeclarable.length > 0) {
      return fail(
        'CHANNEL-008',
        `this widget declares ${probe.undeclarable.join(', ')}, which ` +
          `${probe.undeclarable.length === 1 ? 'is not a service' : 'are not services'} a widget ` +
          `may declare. The declarable services are: ${probe.declarable.join(', ')}. The set is ` +
          'closed at four rather than six because the other two members of the service surface ' +
          'are host-initiated — preferences are pushed to a widget and focus is mandatory on ' +
          'every widget — so neither is declinable by a widget or refusable by a host.',
      );
    }

    if (!probe.frozen) {
      return fail(
        id,
        "this widget's `capabilities` export is an array and is not frozen. Freezing is what " +
          'makes the array an auditor read the array a host enforces against; an unfrozen one ' +
          'can be rewritten between the audit and the run, and the difference would be ' +
          'invisible in a manifest. Wrap it: `Object.freeze([...])`.',
      );
    }

    return pass(id, { declared: probe.entries });
  });
}

// Covers: CHANNEL-009
//
// THE OBLIGATION THE DECLARATION CREATES ON THE WIDGET'S SIDE. The two host-side
// requirements that make it observable rather than a promise are deliberately not
// graded here: they are obligations on a host, and this suite grades widgets.
//
// The host this assertion mounts the widget under builds its grant from the module's
// STATIC `capabilities` export rather than from whatever the widget sends at connect
// time, because that is what the requirement is about. A host that enforced against
// the connect request would be enforcing against a value the widget chooses per call,
// and a widget declaring two services statically while requesting four at connect time
// would pass a check whose entire subject is the export.
//
// WHAT THIS CANNOT SEE, STATED RATHER THAN LEFT TO BE DISCOVERED: a call on a code
// path this run never entered. The exercise below connects the widget and presses the
// first control in its shadow root, which is what an interactive widget's telemetry
// hangs off; a service call reachable only from a path neither of those enters is not
// observed, and the detail of a pass says what was exercised so that a reader is not
// told more than was checked.
/**
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} widgetUrl
 * @returns {Promise<object>}
 */
export async function assertCallsOnlyDeclaredServices(context, widgetUrl, run) {
  const id = 'CHANNEL-009';
  return withHarnessPage(context, id, async (page) => {
    const probe = await withChannelProbe(page, widgetUrl, 'declaredCalls', run, id);

    if (probe.mountError) {
      return cantTell(id, `the widget could not be mounted: ${probe.mountError}`);
    }
    if (probe.widgetProbeThrew) {
      return fail(
        id,
        `this element's own ${probe.widgetProbeThrew.property} property yielded nothing a ` +
          `verdict can honestly be derived from — ${probe.widgetProbeThrew.threw}.`,
      );
    }
    if (probe.probeError) {
      return cantTell(
        id,
        'the widget mounted, but the capability probe itself threw, so what it called was never ' +
          `observed: ${probe.probeError}`,
      );
    }

    const reached = [
      ...probe.refusals.map((entry) => entry.service),
      ...probe.wireRefusals.map((entry) => entry.service),
    ];
    const undeclaredCalls = [...new Set(reached)].sort();

    // STEP 1: the observed violation, and the message shape is the point of it. Naming
    // the service, the declaration the widget shipped, and the one-line edit that would
    // permit the call is the difference between a report an author acts on and a report
    // they open the specification to interpret.
    if (undeclaredCalls.length > 0) {
      const shipped =
        probe.declared.length === 0
          ? 'an empty array'
          : `[${probe.declared.map((entry) => `'${entry}'`).join(', ')}]`;
      return fail(
        id,
        `this widget called ${undeclaredCalls.join(', ')}, which its \`capabilities\` export ` +
          `does not declare. The declaration it shipped is ${shipped}. A widget must not call a ` +
          'host service it did not declare in that export, because the export is what an ' +
          'administrator approves at install time and what a host enforces against on the wire ' +
          '— a call past it reaches a function that throws in a real deployment, whatever it ' +
          'did in development. The one-line fix is to add the service to the export: ' +
          `\`export const capabilities = Object.freeze([${[...probe.declared, ...undeclaredCalls]
            .map((entry) => `'${entry}'`)
            .join(', ')}]);\`.`,
      );
    }

    if (probe.connectCalls === 0) {
      return cantTell(
        id,
        'this widget never connected to the host, so it never had a grant to call past. ' +
          'Nothing about what it calls was observed on this run — which is not the same as ' +
          'having observed that it calls nothing.',
      );
    }

    return pass(id, {
      declared: probe.declared,
      carried: probe.carried,
      exercised: probe.pressedControl
        ? 'connected, and the first control in the shadow root was pressed'
        : 'connected; the widget exposes no button in its shadow root, so no interaction path ' +
          'was exercised',
    });
  });
}

// Covers: CHANNEL-018
//
// GRADED IN A REAL BROWSER BECAUSE THE ALGORITHM IS THE BROWSER'S. The parity test in
// the node project says so in a comment and this assertion is the other half of that
// pair: the DOM-node case cannot be reached at all outside a document, and a
// hand-written list of permitted types would disagree with the platform on some edge —
// getters, private fields, a proxy — and the disagreement would surface as a widget
// that passes a conformance suite and fails in production.
//
// The asymmetry this closes is the one most likely to falsify the transport claim.
// Functions, DOM nodes, symbols and proxies cannot cross a message port at all, and a
// class instance that does cross arrives stripped of its prototype, its accessors and
// its private fields. A widget developed against a same-realm host can pass any of
// those and work perfectly — right up until the first time anyone runs it under
// isolation, at which point it fails in a way that looks nothing like the change that
// caused it, because the change was made months earlier by somebody else.
/**
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} widgetUrl
 * @returns {Promise<object>}
 */
export async function assertPayloadsSurviveTransport(context, widgetUrl, run) {
  const id = 'CHANNEL-018';
  return withHarnessPage(context, id, async (page) => {
    const probe = await withChannelProbe(page, widgetUrl, 'payloads', run, id);

    if (probe.mountError) {
      return cantTell(id, `the widget could not be mounted: ${probe.mountError}`);
    }
    if (probe.widgetProbeThrew) {
      return fail(
        id,
        `this element's own ${probe.widgetProbeThrew.property} property yielded nothing a ` +
          `verdict can honestly be derived from — ${probe.widgetProbeThrew.threw}.`,
      );
    }
    if (probe.probeError) {
      return cantTell(
        id,
        'the widget mounted, but the payload probe itself threw, so what it passed to a host ' +
          `service was never observed: ${probe.probeError}`,
      );
    }

    // STEP 1: the observed violation. Each entry is one argument the platform's own
    // clone algorithm refused, observed at the moment the widget passed it.
    if (probe.payloadFailures.length > 0) {
      const named = probe.payloadFailures
        .map((entry) => `argument ${entry.index + 1} of ${entry.service}`)
        .join(', ');
      return fail(
        id,
        `${named} could not be cloned by the structured clone algorithm. Every argument and ` +
          'every response crossing the host-services channel must be a value that algorithm ' +
          'can clone: functions, DOM nodes, symbols and proxies cannot be transferred at all, ' +
          'and a class instance that does cross arrives stripped of its prototype, its ' +
          'accessors and its private fields. This widget works against a same-realm host and ' +
          'breaks the first time it is run under isolation — which is by definition the ' +
          'deployment nobody is testing daily. Pass plain JSON data.',
      );
    }

    if (probe.serviceCalls === 0) {
      return cantTell(
        id,
        'this widget called no host service on this run, so no argument crossed the channel and ' +
          'nothing about what it passes was observed. That is not the same as having observed ' +
          'that everything it passes can cross.',
      );
    }

    return pass(id, {
      argumentsChecked: probe.serviceCalls,
      carried: probe.carried,
      exercised: probe.pressedControl
        ? 'connected, and the first control in the shadow root was pressed'
        : 'connected; the widget exposes no button in its shadow root, so no interaction path ' +
          'was exercised',
    });
  });
}

// Covers: CHANNEL-020
//
// SHAPED LIKE AN ASSERTION AND CALLED FROM THE COMMAND LINE RATHER THAN FROM
// `runProtocolSuite`, WHICH IS DELIBERATE AND IS NOT AN OVERSIGHT. A cross-run
// property cannot be computed inside a single run: this one takes two whole result
// sets, and `runProtocolSuite` produces one. It keeps the assertion shape — an
// exported async function whose first statement names the requirement it owns —
// because that shape is what the exclusive-ownership check in tests/protocol.spec.js
// reads from source, and moving it anywhere else would take CHANNEL-020 out of the
// check that stops two assertions from claiming one requirement.
//
// It takes no browser context because it needs none. Everything it compares was
// observed by assertions that did.
/**
 * @param {object} options
 * @param {object[]} options.sameRealm The whole result set from a run whose host was
 *   called directly, in one document.
 * @param {object[]} options.isolated The whole result set from a run whose host was
 *   reached across a message port.
 * @returns {Promise<object>}
 */
export async function assertVerdictsSurviveTheTransport({ sameRealm, isolated }) {
  const id = 'CHANNEL-020';
  return verdictForRunPair(id, sameRealm, isolated, {
    firstLabel: 'a same-realm host',
    secondLabel: 'an isolated host reached across a message port',
    requirement:
      'A widget’s satisfaction of any requirement must not depend on which transport ' +
      'carries its host services. This is stated as a property over the whole specification ' +
      'rather than as a list of requirements somebody judged transport-sensitive, because a ' +
      'list would be wrong the moment a requirement was added and nobody updated it — and it ' +
      'would be wrong silently.',
  });
}

// Covers: CHANNEL-021
//
// THE SAME SHAPE AS THE TRANSPORT COMPARISON ABOVE AND A DIFFERENT SUBJECT, and the
// two are separate assertions rather than one parameterised assertion because they own
// different requirement identifiers and a reader of a results file is entitled to know
// which comparison produced a finding.
//
// What this catches that a dedicated block of channel tests cannot: a widget that
// awaits correctly, checks `ok` correctly, and handles every failure code correctly,
// and is still broken because its render path assumed the answer had already arrived.
// Nothing in a channel-shaped test looks at that. Stated as a property over every
// requirement, it is checkable by grading the widget twice and comparing.
/**
 * @param {object} options
 * @param {object[]} options.cooperative The whole result set from a run against a host
 *   that answers.
 * @param {object[]} options.uncooperative The whole result set from a run against a
 *   host that delays, refuses, and sometimes never answers at all.
 * @returns {Promise<object>}
 */
export async function assertVerdictsSurviveAnUncooperativeHost({ cooperative, uncooperative }) {
  const id = 'CHANNEL-021';
  return verdictForRunPair(id, cooperative, uncooperative, {
    firstLabel: 'a cooperative host',
    secondLabel: 'an uncooperative host',
    requirement:
      'A widget’s satisfaction of any requirement must not depend on a host service call ' +
      'resolving quickly, or at all. A requirement that held under a host which answered and ' +
      'failed under one which did not is a widget whose correctness was borrowed from the ' +
      'host’s speed — and a learner on a slow connection is the person who finds that out.',
  });
}
