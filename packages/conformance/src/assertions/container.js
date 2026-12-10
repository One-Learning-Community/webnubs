// Assertions for spec/protocol/09-container.md — the eight NORMATIVE widget-target records.
//
// The convention is stated in module-topology.js and followed here: these files group by
// CONFORMANCE TARGET, the identifier prefix follows the specification's structure, and the two
// do not have to agree. One deviation from the grouping is deliberate and is named below.
//
// ── WHAT THIS FILE GRADES, AND WHAT IT DELIBERATELY DOES NOT ──
//
// `09-container.md` publishes thirty-one records. Twenty-two are `Target: host` and one is a
// `MAY`; a suite that loads one module and drives it in a browser can observe none of the
// first and owes nothing for the second. What is left is the eight normative widget-target
// records — CONTAINER-001, -005, -010, -017, -022, -024, -026 and -027 — and this file emits
// all eight and nothing else. Every other identifier in that document keeps the
// `target-not-yet-asserted` entry it has in spec/coverage.json, which is the honest accounting
// rather than an omission: no host tier exists in this suite to grade a host obligation
// against, and an entry in the emittable map that no branch can return would put a permanent
// `cantTell` in every results file.
//
// THE NINTH WIDGET-TARGET RECORD IS `CONTAINER-006`, A `MAY`, AND IT IS NOT HERE. A permission
// is not something a widget can violate, so there is nothing for an assertion to report; it is
// non-normative and outside the coverage arithmetic entirely.
//
// ── THE DEVIATION FROM THE GROUPING CONVENTION, NAMED ──
//
// `CONTAINER-026` and `CONTAINER-027` are focus requirements and could be read as belonging in
// element-contract.js beside FOCUS-001, FOCUS-002 and FOCUS-005. They are here because they are
// requirements on a CONTAINER — the party that CALLS the focus method rather than the party
// that implements it — and because both are observable only in an arrangement that has children
// in slots, which is this file's whole subject and no other file's. An implementer looking for
// "what does a container owe when a child declines" opens `09-container.md` §9, and the
// assertion is where the specification puts the requirement.
//
// ── HOW A CONTAINER IS GRADED AT ALL: THE SUITE SUPPLIES THE CHILDREN ──
//
// `bin/cli.js` takes ONE widget module, and a container does nothing without children. So a
// third party writing a container from the published specification would have had nothing to
// run, which breaches this project's core value directly. The arrangement here is the one D-19
// describes: the suite mounts the container, discovers the named slots the container itself
// rendered, and supplies ITS OWN leaf children into them.
//
// THE CHILDREN ARE THE SUITE'S AND NEVER THE CATALOGUE'S. `fixtures/container-children/` holds
// three plain-`HTMLElement` stubs written for this file; nothing here imports `widgets/`, and a
// grader that reached into the catalogue would stop being independent of the thing it grades.
// `CONF-01` makes that independence a requirement rather than a preference.
//
// ── THE ONE THING THE SUITE CANNOT KNOW, AND HOW IT ASKS FOR IT ──
//
// A container has to be told what slots it holds, and NO REQUIREMENT IN THE SPECIFICATION SAYS
// HOW. `CONTAINER-004` puts the instantiation and the assignment on the host and
// `CONTAINER-007` requires a stable identifier recorded in the content envelope; the mechanism
// by which that list reaches the container's own code is unnamed, and the reference
// implementation's shape for it is recorded as a finding rather than as a fact.
//
// So this file does not guess. It is handed a PROPERTY BAG by its caller and applies it to the
// element verbatim before connection, exactly as a host applies `contentLanguage` — and the
// caller reads that bag from a JSON file the operator named in the environment. A container
// that learns its slots some entirely other way is graded by this same code. Had the suite
// hard-coded a property name it would have specified, by accident and inside a grader, the one
// mechanism the specification declines to state.
//
// WITH NO BAG, EVERY VERDICT HERE IS `cantTell` AND NO PAGE IS OPENED. `runProtocolSuite` runs
// this assertion against every module it is pointed at, and almost every one of them is a leaf.
// A run that asked for nothing has not asked for the arrangement any of the eight requirements
// is about, and saying so costs nothing; the early return in `assertContainerContract` carries
// the whole argument and the measurement that made it worth writing down. A suite that reported
// `pass` for a widget that is not a container would be getting greener as it got less able to
// see, and one that reported `pass` for a run that never looked would be worse.
//
// ── TWO PAGES, AND THE REASON IS A REQUIREMENT RATHER THAN CONVENIENCE ──
//
// Every other multi-identifier assertion in this package takes ONE observation of ONE page,
// because several questions about one behaviour must not be answered about several behaviours.
// This one takes two, and the second exists for `CONTAINER-027` alone: that requirement governs
// "a container whose child does not take focus", and the arrangement in which a child DECLINES
// is not the arrangement in which one ACCEPTS. `CONTAINER-026` needs a child that accepts —
// otherwise nothing observes whether the container reached past the method — and `CONTAINER-027`
// needs one that declines. They are two experiments and no page can be both.
//
// The other six identifiers all come from the FIRST page, so no requirement is answered by
// stitching two observations together.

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
 * The suite's own leaf children, as the harness serves them.
 *
 * PATHS RATHER THAN IMPORTS. This module never loads them; the page does, over HTTP, through
 * the same host-owned registration path a widget under test takes. `src/server.js` publishes
 * everything under `fixtures/` and needs no entry for these.
 */
const CHILD_MODULES = Object.freeze({
  takingFocus: '/fixtures/container-children/taking-focus/index.js',
  decliningFocus: '/fixtures/container-children/declining-focus/index.js',
  scoring: '/fixtures/container-children/scoring/index.js',
});

/**
 * The scores the scoring stubs report, in the order the slots are filled.
 *
 * FOUR DISTINCT VALUES, AND EVERY DERIVATION OF THEM IS AT LEAST TWO CHARACTERS LONG. The
 * `CONTAINER-010` verdict searches the container's own output for the numbers it could have
 * derived, so a score whose percentage were `5` would collide with a step position and a
 * container rendering `Step 5 of 9` would be failed for arithmetic it never did. Two digits
 * each, none of them a plausible step number, and every candidate is matched as a whole number
 * token rather than as a substring.
 *
 * THEY DISAGREE WITH EACH OTHER ON PURPOSE. An aggregate is distinguishable from a single
 * child's score only when the children differ; a fixture set that all reported the same value
 * would make "the container echoed one child" and "the container averaged them" one string.
 */
const FIXTURE_SCORES = Object.freeze([0.37, 0.91, 0.53, 0.29]);

/** How many slots the suite will fill. Beyond this a container is graded on the first four. */
const MAX_GRADED_SLOTS = 4;

/**
 * The property name a host is most likely to push a container's aggregate through.
 *
 * WRITTEN DOWN HERE RATHER THAN IMPORTED, because this package must import nothing of the
 * reference implementation's: `npx @webnubs/conformance ./their-widget.js` has to pass with no
 * file of ours in their project, and a suite that reached into the viewer for a name would
 * have made the viewer a dependency of conformance.
 *
 * AND IT IS A HEURISTIC, NOT A CONTRACT, WHICH IS WHY IT ONLY EVER PRODUCES A `cantTell`.
 * No CONTAINER requirement names the property a container receives its aggregate through — the
 * reference implementation chose `aggregate` (D-16) and a third party may choose anything — so
 * a bag carrying this key is a strong sign the run pushed an aggregate and the absence of it is
 * no assurance at all. `verdictForNoAggregate` therefore checks the VALUES too, which does not
 * depend on the name.
 */
const LIKELY_AGGREGATE_PROPERTY = 'aggregate';

/**
 * The eight identifiers this assertion returns, in the order it returns them.
 *
 * EXPORTED SO THE ORDER IS A VALUE RATHER THAN A CONVENTION. A caller spreading the array into
 * a results list, and a test reading it back, must agree about what arrived; `EMITTABLE_REQUIREMENTS`
 * in src/index.js lists the same eight and the runtime-join check in tests/protocol.spec.js is
 * what keeps the two from drifting.
 */
export const CONTAINER_REQUIREMENTS = Object.freeze([
  'CONTAINER-001',
  'CONTAINER-005',
  'CONTAINER-010',
  'CONTAINER-017',
  'CONTAINER-022',
  'CONTAINER-024',
  'CONTAINER-026',
  'CONTAINER-027',
]);

/**
 * Mount a container, fill its slots with the suite's own children, drive it, and report what
 * was observed. One page, one arrangement.
 *
 * THE WHOLE PAGE-SIDE BODY IS GUARDED, STRUCTURALLY, for the reason element-contract.js states
 * at length: a throw crossing `page.evaluate` ends the Node process rather than producing a
 * verdict, and a tool whose job is grading containers must not crash on the population it
 * exists to grade. Everything below returns a field rather than throwing.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} widgetUrl The container module, as the harness serves it.
 * @param {object} options
 * @param {Record<string, unknown>} options.containerProperties Applied to the element before
 *   connection, verbatim. See this file's header for why the suite is told rather than guessing.
 * @param {'accepting'|'declining'} options.mode Which stub goes in the FIRST slot.
 * @returns {Promise<Record<string, unknown>>} The observations, or exactly one error field:
 *   `{mountError}` when the container could not be brought into existence, or `{probeError}`
 *   when the harness's own machinery failed. Neither is a statement about the container.
 */
async function observeContainer(page, widgetUrl, { containerProperties, mode }) {
  const evaluated = await evaluateGuarded(
    page,
    async ({ url, registerModule, hostModule, childModules, properties, scores, cap, arrangement }) => {
      // Redeclared inside the page rather than shared with the rest of the file: a function
      // crossing the page boundary arrives without its closure.

      // TOTAL, on element-contract.js's argument. Every call to this is inside a catch, and a
      // thrown value whose own accessor throws would otherwise make the DESCRIPTION throw from
      // inside the catch, where nothing is left to catch it.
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

      /** Let rendering, microtasks and one frame happen. Bounded, never unbounded. */
      const settle = async (element) => {
        try {
          if (element && element.updateComplete && typeof element.updateComplete.then === 'function') {
            await element.updateComplete;
          }
        } catch {
          // A rendering library that rejects its own update is the container's business, not
          // a reason to stop observing it.
        }
        await new Promise((resolve) => {
          let done = false;
          const finish = () => {
            if (done) return;
            done = true;
            resolve();
          };
          setTimeout(finish, 50);
          try {
            requestAnimationFrame(() => requestAnimationFrame(finish));
          } catch {
            finish();
          }
        });
      };

      // ── THE RECORDER ──
      //
      // Every property on the element and on its prototype chain up to and including
      // `EventTarget.prototype` is shadowed by an own accessor that records the access and
      // then delegates. The NAME LIST IS DERIVED FROM THE PLATFORM rather than written down,
      // which is the difference between a recorder and a list of suspicions: `title`,
      // `hidden`, `shadowRoot`, `dataset`, `getAttribute`, `querySelector` and every other
      // member a container could reach for are covered by the same three lines as the ones
      // somebody thought of.
      //
      // METHODS ARE RECORDED AS CALLS AND EVERYTHING ELSE AS READS, because they are two
      // different accusations: reading `child.title` to build a nicer heading is
      // CONTAINER-017's privilege leak, and calling anything but `focus` is its second arm.
      //
      // READS ARE SPLIT BY WHETHER A RECORDED CALL IS ON THE STACK. What happens INSIDE the
      // child's own `focus()` is the child reading itself, not the container reading the
      // child; folding the two together would make `reads` non-empty for a container that
      // read nothing, and the obvious repair — allowing that one name — would also allow a
      // container that read it.
      //
      // THE SETTER IS REAL, WHICH MATTERS HERE AND DOES NOT EVERYWHERE. A recorder whose
      // setter silently dropped writes to own data properties would freeze the stub's own
      // focus counter at its installed value, and the counter is the evidence CONTAINER-026
      // and CONTAINER-027 are derived from.
      const record = (element) => {
        const reads = [];
        const nested = [];
        const calls = [];
        let depth = 0;
        // THE LEDGER IS CLOSED BEFORE IT IS DISMANTLED, AND WITHOUT THIS THE RECORDER RECORDS
        // ITSELF. `release` below reads each wrapped data property through its own getter, to
        // carry a value written while the recorder was on back onto the restored descriptor —
        // and every one of those reads is at depth zero, so it landed in `reads` and made a
        // container that touched nothing look as though it had read every field of every
        // child. Measured: it reported ten reads per child against a container whose whole
        // design is arranged to make one impossible.
        //
        // A FLAG RATHER THAN A DEPTH BUMP, because the two are different facts. `depth`
        // separates the CHILD reading itself from the CONTAINER reading the child; this
        // separates the observation from the instrument.
        let frozen = false;
        const installed = [];

        const found = new Map();
        try {
          for (const name of Object.getOwnPropertyNames(element)) {
            found.set(name, Object.getOwnPropertyDescriptor(element, name));
          }
          for (
            let proto = Object.getPrototypeOf(element);
            proto !== null;
            proto = Object.getPrototypeOf(proto)
          ) {
            for (const name of Object.getOwnPropertyNames(proto)) {
              if (!found.has(name)) found.set(name, Object.getOwnPropertyDescriptor(proto, name));
            }
            if (proto === EventTarget.prototype) break;
          }
        } catch {
          // A prototype chain that cannot be walked leaves the recorder covering whatever it
          // reached. The caller reports what it has; it never reports a clean sheet it did
          // not observe, because `installed.length` travels with the record.
        }

        for (const [name, descriptor] of found) {
          if (name === 'constructor' || descriptor === undefined) continue;
          if (descriptor.configurable !== true) continue;

          const previous = Object.getOwnPropertyDescriptor(element, name);
          try {
            if (typeof descriptor.value === 'function') {
              const original = descriptor.value;
              Object.defineProperty(element, name, {
                configurable: true,
                enumerable: descriptor.enumerable === true,
                writable: true,
                value: function recorded(...args) {
                  if (!frozen) calls.push(name);
                  depth += 1;
                  try {
                    return original.apply(this, args);
                  } finally {
                    depth -= 1;
                  }
                },
              });
            } else {
              let held = descriptor.get === undefined ? descriptor.value : undefined;
              Object.defineProperty(element, name, {
                configurable: true,
                enumerable: descriptor.enumerable === true,
                get() {
                  if (!frozen) (depth === 0 ? reads : nested).push(name);
                  return descriptor.get === undefined ? held : descriptor.get.call(this);
                },
                set(value) {
                  if (descriptor.set !== undefined) descriptor.set.call(this, value);
                  else if (descriptor.get === undefined) held = value;
                },
              });
            }
            installed.push(previous === undefined ? { name } : { name, descriptor: previous });
          } catch {
            // One member that refuses to be shadowed is one member unwatched, and the count
            // below is what tells the caller how much was watched.
          }
        }

        // NAMED RATHER THAN RETURNED DIRECTLY, so `release` can write its own failures onto
        // the object the caller is already holding. See `restoreFailures`.
        const handle = {
          reads,
          nested,
          calls,
          watched: installed.length,
          // ── THE MEMBERS THIS RECORDER COULD NOT TAKE BACK OFF ──
          //
          // EVERY ONE OF THEM IS AN OWN PROPERTY THE INSTRUMENT LEFT ON THE CHILD, AND
          // CONTAINER-024 IS AN ENUMERATION OF OWN PROPERTIES AGAINST A CONTROL THAT NEVER
          // CARRIED A RECORDER. So a failure here does not stay inside the recorder: it puts a
          // name on the graded child that is absent from the control, and the verdict reads
          // that difference as something the CONTAINER wrote. Reported so that verdict can
          // tell the two apart — every other harness fault in this module is a `cantTell` that
          // says so, and this one was the exception only because nobody was counting.
          restoreFailures: [],
          release() {
            // CLOSED FIRST. Everything below reads through the wrappers it is removing.
            frozen = true;
            for (const entry of installed) {
              try {
                if ('descriptor' in entry) {
                  // The CURRENT value, not the installed one: writes that happened while the
                  // recorder was on must survive it.
                  const live = Object.getOwnPropertyDescriptor(element, entry.name);
                  const restored = { ...entry.descriptor };
                  if ('value' in restored && live !== undefined && live.get !== undefined) {
                    restored.value = live.get.call(element);
                  }
                  Object.defineProperty(element, entry.name, restored);
                } else {
                  delete element[entry.name];
                }
              } catch {
                // A member that will not be restored is a member the page keeps a wrapper on
                // for the remaining life of a page nobody reuses — and one the enumeration
                // above will see. Recorded rather than swallowed.
                handle.restoreFailures.push(entry.name);
              }
            }
          },
        };

        return handle;
      };

      /** The element that holds focus, followed through every open shadow root. */
      const deepActive = () => {
        let node = document.activeElement;
        let guard = 0;
        while (node && node.shadowRoot && node.shadowRoot.activeElement && guard < 32) {
          node = node.shadowRoot.activeElement;
          guard += 1;
        }
        return node;
      };

      /** A serialisable name for a node, for a report a person has to read. */
      const nameOf = (node) => {
        if (node === null || node === undefined) return 'nothing';
        if (node === document.body) return 'BODY';
        try {
          const text = typeof node.textContent === 'string' ? node.textContent.trim() : '';
          return `${node.localName}${text === '' ? '' : ` "${text.slice(0, 60)}"`}`;
        } catch {
          return 'an element whose description could not be read';
        }
      };

      // ── ARMING, BEFORE ANYTHING IS MOUNTED ──
      //
      // `document.createElement` is wrapped so that a container CONSTRUCTING a widget element
      // is observable. The suite creates hyphenated elements too — that is how a host mounts
      // anything — so its own creations are fenced by a flag rather than filtered by name,
      // because filtering by name would mean the suite deciding which custom elements count.
      const created = [];
      let suiteIsCreating = false;
      const nativeCreateElement = Document.prototype.createElement;
      let createElementWrapped = false;
      try {
        Document.prototype.createElement = function createElement(tagName, options) {
          try {
            if (!suiteIsCreating && typeof tagName === 'string' && tagName.includes('-')) {
              created.push(tagName.toLowerCase());
            }
          } catch {
            // Instrumentation must never be able to break element creation for the page under
            // test. A suite that broke the thing it measures would be measuring itself.
          }
          return nativeCreateElement.call(this, tagName, options);
        };
        createElementWrapped = true;
      } catch {
        createElementWrapped = false;
      }

      /** Detaches the host's discovery listener, once there is one. See the attach below. */
      let detachHost = null;

      const restore = () => {
        try {
          if (createElementWrapped) Document.prototype.createElement = nativeCreateElement;
        } catch {
          // Left wrapped on a page nobody reuses.
        }
        try {
          detachHost?.();
        } catch {
          // Left attached on a page nobody reuses.
        }
      };

      try {
        const { resolveElement } = await import(registerModule);
        const { createMinimalHost } = await import(hostModule);
        const host = createMinimalHost();
        window.__webnubs.host = host;

        // THE DISCOVERY LISTENER IS ATTACHED, AND THIS FILE IS THE FIRST IN THE PACKAGE THAT
        // HAS TO. `element-contract.js` creates a host and never attaches one, because the
        // requirements it grades are about an element and not about anything a host hands a
        // widget. Two of the eight here are graded from the HOST'S OWN RECORDS: CONTAINER-022
        // reads the state-write log and CONTAINER-010 searches what the container announced
        // and recorded. Without the listener nothing on the page ever receives a grant, every
        // `services?.writeState?.(...)` is an optional call on a property that does not
        // exist, and both verdicts pass against a container built to fail them — which is
        // exactly what was measured before this line existed.
        //
        // ON `document` RATHER THAN ON THE MOUNT POINT, because the discovery event is
        // composed and bubbling and the host is outside the widget's shadow root by
        // construction. The harness mounts inside its own shadow root, so on `document` each
        // event's `target` is retargeted to the harness's shadow host: the host still answers
        // every widget (the grant goes back through the event), but the targets it records
        // are not the widgets, and nothing here reads them. Detached in `restore` below, so
        // a page this assertion opened twice does not answer discovery twice.
        try {
          detachHost = host.attach(document);
        } catch {
          // A host that will not attach leaves the two record-derived verdicts with empty
          // logs. They report what they saw and nothing claims a grant that never happened.
        }

        // THE CONTAINER'S OWN TAG, RESOLVED BEFORE THE DEFINE COUNT IS SNAPSHOTTED.
        // Registering it is the SUITE's act, and a registration attributed to the container
        // would fail every container in existence for CONTAINER-005.
        let containerTag;
        try {
          containerTag = await resolveElement(url);
        } catch (error) {
          restore();
          return { mountError: describe(error) };
        }

        const definesBefore = window.__webnubs.defineCount;
        // The suite's OWN registrations after that snapshot — the three stub children, loaded
        // below only once this module has proved to be a container. Subtracted from the delta
        // rather than avoided by resolving everything first, because the stubs are loaded
        // AFTER the container has mounted and a container that defined an element during its
        // own mount has to be counted between the two.
        let suiteDefines = 0;

        // ── THE CONTAINER ──
        let container;
        try {
          suiteIsCreating = true;
          container = document.createElement(containerTag);
          suiteIsCreating = false;
          host.pushPreferences(container);
          container.contentInstanceId = 'container-conformance';
          container.widgetId = 'container-under-test';
          // ASSIGNMENT, KEY BY KEY, AND `__proto__` IS THE ONE KEY THAT IS NOT ASSIGNED.
          // Plain assignment is deliberate and must stay: a container's properties are
          // typically accessors on its prototype — that is how every reactive base class in
          // this ecosystem observes a change — and `Object.defineProperty` would shadow them
          // with an own data property, so the container would never learn it had been told
          // anything. `__proto__` is the single name for which assignment is not assignment:
          // it invokes `Object.prototype`'s setter and reparents the element under test. The
          // command line refuses such a key in the file it reads; this is the same refusal at
          // the other end, because `assertContainerContract` is exported and a caller can hand
          // it a bag that never passed through the command line.
          for (const key of Object.keys(properties)) {
            if (key === '__proto__') continue;
            container[key] = properties[key];
          }
          window.__webnubs.mount.appendChild(container);
          await settle(container);
        } catch (error) {
          suiteIsCreating = false;
          restore();
          return { mountError: describe(error) };
        }

        // ── THE ELEMENT CONTRACT, OBSERVED WHILE EMPTY. Half of CONTAINER-001's evidence: a
        // container that is a conformant widget only before it holds anything is exactly what
        // that requirement exists to close, and the comparison needs both readings. ──
        let rootWhileEmpty = null;
        try {
          const root = container.shadowRoot;
          rootWhileEmpty =
            root === null || root === undefined
              ? { present: false, mode: null }
              : { present: true, mode: root.mode ?? null };
        } catch (error) {
          rootWhileEmpty = { present: false, mode: null, threw: describe(error) };
        }

        let focusWhileEmpty = { type: 'not attempted', value: null };
        try {
          const answered = container.focus();
          focusWhileEmpty = {
            type: typeof answered,
            value: typeof answered === 'boolean' ? answered : null,
            thenable: Boolean(answered) && typeof answered.then === 'function',
          };
        } catch (error) {
          focusWhileEmpty = { type: 'threw', value: null, threw: describe(error) };
        }

        // ── THE SLOTS THE CONTAINER ITSELF DECLARED ──
        //
        // Read from the container's OWN open shadow root, which is the graded artefact's own
        // rendered output and is what `MODULE-020` makes reachable. This is a host reading a
        // container, never a container reading a child, and it is the only route to the slot
        // names that does not require the suite to know the container's internals.
        let slotNames = [];
        try {
          const root = container.shadowRoot;
          if (root !== null && root !== undefined) {
            slotNames = [...root.querySelectorAll('slot[name]')]
              .map((node) => node.getAttribute('name'))
              .filter((name) => typeof name === 'string' && name !== '');
          }
        } catch (error) {
          restore();
          return {
            probeError: `the container's rendered output could not be read: ${describe(error)}`,
          };
        }

        if (slotNames.length === 0) {
          restore();
          return {
            noSlots: true,
            hasShadowRoot: rootWhileEmpty.present,
            propertiesApplied: Object.keys(properties),
          };
        }

        // ── THE STUB CHILDREN'S MODULES, LOADED ONLY NOW ──
        //
        // AFTER THE SLOT CHECK, WHICH IS A COST DECISION AND NOT A TIDY-UP. This assertion
        // runs against EVERY module the suite is pointed at, and almost every one of them is
        // a leaf that returned above. Loading and registering three stub widgets on every
        // leaf's page paid for four module fetches to learn something the first one already
        // said. Measured on the run-mode matrix, which grades two twins in three modes and so
        // pays this cost six times per engine.
        const childTags = {};
        try {
          const beforeChildren = window.__webnubs.defineCount;
          for (const [kind, path] of Object.entries(childModules)) {
            childTags[kind] = await resolveElement(new URL(path, location.origin).href);
          }
          suiteDefines = window.__webnubs.defineCount - beforeChildren;
        } catch (error) {
          restore();
          return {
            probeError:
              "the suite's own stub children could not be registered, so no container could " +
              `be given anything to hold: ${describe(error)}`,
          };
        }

        // ── THE CHILDREN, AND A CONTROL FOR EACH OUTSIDE ANY CONTAINER ──
        //
        // The control is what turns "these are the properties a container wrote" from a list
        // somebody maintains into a MEASUREMENT. Whatever the suite writes onto a slotted
        // child it writes onto the control too, so the difference is the container's doing and
        // nothing else — and a change to what a host pushes lands on both sides of the
        // subtraction and needs no edit here.
        const graded = slotNames.slice(0, cap);
        const kindFor = (index) => {
          if (index === 0) return arrangement === 'accepting' ? 'takingFocus' : 'decliningFocus';
          return 'scoring';
        };

        const children = [];
        const controls = [];
        try {
          for (const [index, slotName] of graded.entries()) {
            const kind = kindFor(index);
            const build = (widgetId) => {
              suiteIsCreating = true;
              const element = document.createElement(childTags[kind]);
              suiteIsCreating = false;
              host.pushPreferences(element);
              element.contentInstanceId = 'container-conformance';
              element.widgetId = widgetId;
              element.fixtureScore = scores[index % scores.length];
              return element;
            };

            const child = build(`child-${index}`);
            child.slot = slotName;
            container.appendChild(child);
            children.push({ index, kind, slotName, element: child, widgetId: `child-${index}` });

            const control = build(`control-${index}`);
            window.__webnubs.mount.appendChild(control);
            controls.push({ index, kind, element: control });
          }
          await settle(container);
        } catch (error) {
          suiteIsCreating = false;
          restore();
          return {
            probeError: `the suite's stub children could not be slotted: ${describe(error)}`,
          };
        }

        // ── THE FOCUS ATTEMPT, TAKEN FIRST AND ON THE FIRST STEP ──
        //
        // FIRST, BEFORE ANY DRIVING, AND THE ORDER IS FORCED RATHER THAN CHOSEN. The child the
        // arrangement was built around — the one that accepts focus, or the one that declines
        // — is in the FIRST slot, so the only moment at which asking this container to take
        // focus asks it about THAT child is before anything has changed the step. Driving
        // first would leave a container that sequences its children showing the last one, and
        // both CONTAINER-026 and CONTAINER-027 would be graded against a child chosen by the
        // order the suite happened to press buttons in.
        //
        // AND BEFORE THE RECORDERS, so that reading the counters below is not itself a read in
        // the container's ledger. CONTAINER-017's evidence comes from the driving phase, where
        // a container that reaches for a child's label or a child's score does it on every
        // re-render — including the re-render a step change causes.
        //
        // THE COUNTERS ARE ZEROED FIRST so that what follows is ONE focus attempt rather than
        // a running total. `FOCUS-004` forbids a second call in response to one attempt, and a
        // retry is not readable from an accumulated number.
        for (const entry of children) {
          try {
            entry.element.focusCallCount = 0;
          } catch {
            // A counter that will not reset leaves the count below unusable; the verdicts read
            // `null` and report that nothing was observed rather than letting a stale number
            // stand as evidence.
          }
        }

        let focusWhilePopulated = { type: 'not attempted', value: null };
        try {
          const answered = container.focus();
          focusWhilePopulated = {
            type: typeof answered,
            value: typeof answered === 'boolean' ? answered : null,
            thenable: Boolean(answered) && typeof answered.then === 'function',
            arity: typeof container.focus === 'function' ? container.focus.length : null,
          };
        } catch (error) {
          focusWhilePopulated = { type: 'threw', value: null, threw: describe(error) };
        }
        await settle(container);

        const focusTarget = deepActive();
        const focusObservations = children.map((entry) => {
          try {
            return {
              focusCalls:
                typeof entry.element.focusCallCount === 'number'
                  ? entry.element.focusCallCount
                  : null,
              containsFocus:
                focusTarget !== null &&
                (focusTarget === entry.element ||
                  entry.element.contains(focusTarget) ||
                  (entry.element.shadowRoot !== null &&
                    entry.element.shadowRoot.contains(focusTarget))),
            };
          } catch {
            return { focusCalls: null, containsFocus: false };
          }
        });

        const focusInsideContainer =
          focusTarget !== null &&
          (focusTarget === container ||
            container.contains(focusTarget) ||
            (container.shadowRoot !== null && container.shadowRoot.contains(focusTarget)));
        const focusTargetName = nameOf(focusTarget);

        // ── THE RECORDERS, INSTALLED AFTER EVERY CHILD HAS SETTLED ──
        //
        // After, deliberately. A child's own connection work reads its own fields, and a
        // window that opened before it would put the child's reads into the container's
        // ledger — accusing an honest container of reaching into a child that was reading
        // itself.
        const recorders = children.map((entry) => {
          try {
            return record(entry.element);
          } catch {
            return null;
          }
        });

        // ── DRIVING. Press each control in the container's OWN root once. ──
        //
        // The container's own root and nothing else: pressing something inside a CHILD would
        // require reaching into the child, which is the act this file grades containers for.
        // One press each rather than a sweep, because the object is to make the container
        // re-render and change step — the states in which a reach for a child's label or a
        // child's score is written — and not to explore an interaction model this suite knows
        // nothing about.
        let pressed = 0;
        try {
          const root = container.shadowRoot;
          const buttons = root === null ? [] : [...root.querySelectorAll('button')];
          for (const button of buttons.slice(0, 8)) {
            try {
              button.click();
            } catch {
              // A control that throws is the container's defect and is not this loop's to
              // report; the requirements below are graded on what was recorded either way.
            }
            pressed += 1;
            await settle(container);
          }
        } catch {
          // Nothing to press. Every verdict below is derived from what was observed.
        }

        // ── RELEASE, THEN READ. Everything below reads the children, and a read taken while
        // the recorder was on would be the suite's own read in the container's ledger. ──
        for (const recorder of recorders) {
          try {
            recorder?.release();
          } catch {
            // See `release`'s own catch.
          }
        }

        const observedChildren = children.map((entry, index) => {
          const recorder = recorders[index];
          const control = controls[index].element;
          let ownProperties = [];
          let controlProperties = [];
          let attributes = [];
          let controlAttributes = [];
          try {
            ownProperties = Object.getOwnPropertyNames(entry.element);
            controlProperties = Object.getOwnPropertyNames(control);
            attributes = entry.element.getAttributeNames();
            controlAttributes = control.getAttributeNames();
          } catch {
            // A stub that cannot be read after the recorder came off is a harness fault, and
            // an empty difference against an empty control names nothing; nothing is reported
            // as observed that was not.
          }

          return {
            index: entry.index,
            kind: entry.kind,
            slotName: entry.slotName,
            widgetId: entry.widgetId,
            // FROM THE FOCUS PHASE, WHICH RAN BEFORE THE DRIVING DID. See the block that took
            // them for why a count accumulated across step changes would answer neither
            // CONTAINER-026 nor CONTAINER-027.
            focusCalls: focusObservations[index].focusCalls,
            containsFocus: focusObservations[index].containsFocus,
            reads: recorder === null ? null : [...new Set(recorder.reads)],
            nested: recorder === null ? null : [...new Set(recorder.nested)],
            calls: recorder === null ? null : [...new Set(recorder.calls)],
            watched: recorder === null ? 0 : recorder.watched,
            restoreFailures: recorder === null ? [] : [...new Set(recorder.restoreFailures)],
            addedProperties: ownProperties.filter((name) => !controlProperties.includes(name)),
            addedAttributes: attributes.filter(
              (name) => name !== 'slot' && !controlAttributes.includes(name),
            ),
          };
        });

        // ── WHAT THE CONTAINER RENDERED, AND ONLY WHAT IT RENDERED ──
        //
        // `shadowRoot.textContent` carries the container's OWN output and not one character of
        // any child's: slotted nodes stay in the light DOM and are only projected through the
        // flat tree. Reading `container.textContent` instead would fold every child's answer
        // into the string the CONTAINER-010 search runs over, and every container holding a
        // child that displayed its own score would fail.
        let renderedText = '';
        try {
          const root = container.shadowRoot;
          renderedText = root === null || root === undefined ? '' : String(root.textContent ?? '');
        } catch (error) {
          renderedText = `«unreadable: ${describe(error)}»`;
        }

        // Custom elements in the container's tree that the suite did not put there.
        let unexplained = [];
        try {
          const supplied = new Set(children.map((entry) => entry.element));
          const scan = [];
          for (const node of container.querySelectorAll('*')) scan.push(node);
          if (container.shadowRoot !== null && container.shadowRoot !== undefined) {
            for (const node of container.shadowRoot.querySelectorAll('*')) scan.push(node);
          }
          unexplained = [
            ...new Set(
              scan
                .filter((node) => node.localName.includes('-') && !supplied.has(node))
                .map((node) => node.localName),
            ),
          ];
        } catch {
          unexplained = [];
        }

        const records = host.records ?? {};
        const result = {
          slotNames: graded,
          declaredSlotCount: slotNames.length,
          pressed,
          rootWhileEmpty,
          focusWhileEmpty,
          focusWhilePopulated,
          focusTarget: focusTargetName,
          focusInsideContainer,
          children: observedChildren,
          renderedText: renderedText.slice(0, 4000),
          announcements: (records.announcements ?? []).map((text) => String(text).slice(0, 400)),
          events: (records.events ?? []).map((entry) => {
            try {
              return JSON.stringify(entry).slice(0, 400);
            } catch {
              return '«an event that could not be serialised»';
            }
          }),
          stateWrites: (records.stateWrites ?? []).map((entry) => {
            try {
              return {
                widgetId: String(entry.scope?.widgetId ?? ''),
                value: JSON.stringify(entry.value ?? null).slice(0, 800),
              };
            } catch {
              return { widgetId: '', value: '«a value that could not be serialised»' };
            }
          }),
          propertiesApplied: Object.keys(properties),
          // THE BAG AS TEXT, FOR THE CONTAINER-010 SEARCH TO RUN OVER. Everything in it was
          // set on the container before it rendered, so a number in it is a number the SUITE
          // supplied and not one the container derived — and the two are indistinguishable
          // once they are in the rendered output. Serialised page-side because that is where
          // the bag is; it crossed `page.evaluate`, so it is JSON already.
          propertiesText: (() => {
            try {
              return JSON.stringify(properties).slice(0, 4000);
            } catch {
              return '';
            }
          })(),
          definesDuringRun: window.__webnubs.defineCount - definesBefore - suiteDefines,
          createdCustomElements: [...new Set(created)],
          createElementWatched: createElementWrapped,
          unexplainedElements: unexplained,
          scores: graded.map((_, index) => scores[index % scores.length]).slice(1),
        };
        restore();
        return result;
      } catch (error) {
        restore();
        return { probeError: describe(error) };
      }
    },
    {
      url: widgetUrl,
      registerModule: REGISTER_MODULE,
      hostModule: MINIMAL_HOST_MODULE,
      childModules: CHILD_MODULES,
      properties: containerProperties,
      scores: FIXTURE_SCORES,
      cap: MAX_GRADED_SLOTS,
      arrangement: mode,
    },
  );

  if (evaluated.harnessError) {
    return { probeError: `${evaluated.harnessError} (the page-side evaluation never completed)` };
  }
  return evaluated.value;
}

/**
 * The whole-number tokens a container could have derived from the children's scores.
 *
 * MATCHED AS TOKENS RATHER THAN AS SUBSTRINGS, and the difference is what stops the search
 * failing an honest container. `37` inside `1370` is not a score; `37` beside a percent sign in
 * a readout is. The boundary is "not preceded by a digit or a decimal point, not followed by a
 * digit", which is the same rule a person applies reading the string.
 *
 * THE CANDIDATE SET IS THE DERIVATIONS A CONTAINER WOULD ACTUALLY PERFORM: each child's own
 * score, the mean, and the sum, each as a two-decimal value and as a whole percentage. The
 * COUNT of children is deliberately absent — a container legitimately renders `Step 2 of 3`,
 * and a search that treated `2` as an aggregate would fail every stepper ever written.
 *
 * A ONE-DIGIT PERCENTAGE IS NOT SEARCHED, and the reason is the count paragraph again: a bare
 * `5` collides with `Step 5 of 6`, so a container that rounded to `5%` would be indistinguishable
 * from a stepper with six steps and every such stepper would fail. The TWO-DECIMAL rendering of
 * the same derivation IS searched and carries no such collision, so the class is narrowed rather
 * than dropped — a container reporting `0.05` is still caught, and one reporting only `5%` is
 * not. Named here, and in the `pass` scope, because a filter nobody wrote down is a filter the
 * next reader widens or deletes without knowing which of the two it is doing. It does not bite
 * against `FIXTURE_SCORES`, whose derivations are all two- or three-digit, which is exactly what
 * makes an unwritten version of it survive: nothing fails, so nothing asks.
 *
 * @param {number[]} scores
 * @returns {Array<{value: string, derivation: string}>}
 */
function derivableValues(scores) {
  if (scores.length === 0) return [];
  const sum = scores.reduce((total, score) => total + score, 0);
  const mean = sum / scores.length;

  const candidates = [];
  const add = (value, derivation) => {
    const asPercent = String(Math.round(value * 100));
    const asDecimal = value.toFixed(2);
    // See the JSDoc: a one-digit percentage is not searched because it collides with the
    // step counter every stepper renders. The two-decimal candidate below covers the same
    // derivation without the collision.
    if (asPercent.length >= 2) candidates.push({ value: asPercent, derivation });
    candidates.push({ value: asDecimal, derivation });
  };

  for (const [index, score] of scores.entries()) add(score, `child ${index + 1}'s own score`);
  add(mean, 'the mean of the children’s scores');
  add(sum, 'the sum of the children’s scores');
  return candidates;
}

/**
 * Which derivable values appear in a container's own output.
 *
 * @param {string[]} haystacks
 * @param {number[]} scores
 * @returns {Array<{value: string, derivation: string, where: string}>}
 */
function derivedValuesPresent(haystacks, scores) {
  const found = [];
  for (const candidate of derivableValues(scores)) {
    const pattern = new RegExp(`(?<![\\d.])${candidate.value.replace('.', '\\.')}(?![\\d])`);
    for (const [index, haystack] of haystacks.entries()) {
      if (pattern.test(haystack)) {
        found.push({ ...candidate, where: `output ${index + 1}` });
        break;
      }
    }
  }
  return found;
}

/** The eight results a run that observed nothing returns, all carrying one sentence. */
function allUnobserved(detail) {
  return CONTAINER_REQUIREMENTS.map((id) => cantTell(id, detail));
}


// Covers: CONTAINER-001, CONTAINER-005, CONTAINER-010, CONTAINER-017, CONTAINER-022, CONTAINER-024, CONTAINER-026, CONTAINER-027
//
// The eight normative widget-target records of spec/protocol/09-container.md, graded from one
// arrangement each. Returns EIGHT results rather than one, in the order
// `CONTAINER_REQUIREMENTS` lists them, and a consumer wiring this into their own runner has to
// spread it the way `runProtocolSuite` does.
//
// EIGHT QUESTIONS ABOUT ONE CONTAINER HOLDING ONE SET OF CHILDREN, which is why they are one
// assertion rather than eight. Eight assertions that each mounted the container separately
// would be asking about eight arrangements: a container whose behaviour varied between them
// could pass each identifier on a different page, and CONFORM-007 forbids reporting a verdict
// derived from an observation the artefact under test may have moved between. The second page
// this assertion opens is the one documented exception, and it exists because CONTAINER-026 and
// CONTAINER-027 describe two different arrangements by their own words.
/**
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} widgetUrl
 * @param {object} [options]
 * @param {Record<string, unknown>|null} [options.containerProperties] The properties a host sets
 *   on this container before it renders. Absent by default, in which case an ordinary widget —
 *   and a container that needs to be told about its slots — declares no named slots and every
 *   verdict is `cantTell` with the reason.
 * @returns {Promise<object[]>} Eight results, always eight, in CONTAINER_REQUIREMENTS order.
 */
export async function assertContainerContract(context, widgetUrl, { containerProperties } = {}) {
  // ── NO BAG, NO PAGE, AND THE COST IS THE REASON THIS BRANCH EXISTS RATHER THAN THE
  // ── ARGUMENT FOR IT ──
  //
  // THE ARGUMENT: container mode is a mode. Every one of the eight requirements has "a
  // container" for its antecedent, and the arrangement they are about — a container with
  // children in its named slots — is one the suite can only build when it has been told how.
  // A caller who supplied nothing has not asked for that arrangement, and saying so is the
  // same answer this assertion gives after mounting a module that declares no slot.
  //
  // THE COST, MEASURED, because a correctness argument that happens to save time should say
  // which one moved it. Probing costs one harness page: 138 ms on WebKit, 5% of a whole
  // suite run. `runProtocolSuite` runs this against EVERY module, and the run-mode matrix in
  // tests/protocol.spec.js grades two twins in up to three modes — four whole suite runs, on
  // three engines in parallel — against reference LEAF widgets, which cannot render a slot
  // whatever they are handed. Adding one page per run took that test from passing to
  // exceeding its own 300-second budget on an 18-core machine running twenty-seven browsers.
  // Its own header already records the same thing happening when `assertReorderOperation`
  // arrived, and calls a test that passes at fourteen assertions and fails at fifteen a test
  // that is not testing what it says.
  //
  // WHAT IS LOST, STATED RATHER THAN GLOSSED: a container that needs no properties at all —
  // fixed slots, nothing pushed — is not graded on a run that asked for nothing. It is graded
  // by supplying `{}`, which is one line in the file `WEBNUBS_CONFORMANCE_CONTAINER` names,
  // and both the usage text and the README say so. An empty object is a bag; absent is not.
  if (containerProperties === null || containerProperties === undefined) {
    return allUnobserved(
      'this run did not ask for the container arrangement, so nothing about it was observed. ' +
        'Every requirement in this section has "a container" for its antecedent, and the ' +
        'arrangement they are about — a container with the suite’s own leaf children in its ' +
        'named slots — is one the suite can only build once it has been told what a host sets ' +
        'on this container before it renders. Point the container-mode environment variable ' +
        'at a JSON file holding those properties, and the suite will fill the slots this ' +
        'module then declares. A container that needs nothing set on it takes an empty ' +
        'object. This is "not observed" and not "does not apply": a leaf widget reaches the ' +
        'same eight verdicts and for a different reason, which is why the run has to be asked.',
    );
  }

  const properties = typeof containerProperties === 'object' ? containerProperties : {};

  const accepting = await withHarnessPage(context, 'CONTAINER-001', (page) =>
    observeContainer(page, widgetUrl, { containerProperties: properties, mode: 'accepting' }),
  );

  // `withHarnessPage` returns a `cantTell` RESULT rather than a probe when it cannot open a
  // page, and a result has an `outcome`. Detected by shape rather than by a flag, because the
  // wrapper's contract is "the body's value, or a cantTell for the identifier you named".
  //
  // AND THE ABSENT CASE IS FOLDED INTO THIS BRANCH RATHER THAN LEFT TO THE NEXT ONE. Written as
  // `accepting && …` this test admitted that the value may be falsy and then handed a falsy
  // value straight to `accepting.mountError` four lines on, turning a harness that returned
  // nothing into a `TypeError` where a diagnostic belongs — every branch below assumes a probe
  // object. The `declining` half already guards it this way.
  if (!accepting || typeof accepting.outcome === 'string') {
    return allUnobserved(
      `the harness page could not be opened, so nothing about this container was observed: ` +
        `${accepting ? String(accepting.detail) : 'the harness returned nothing at all'}`,
    );
  }

  if (accepting.mountError) {
    return allUnobserved(
      `the container could not be mounted, so nothing about it was observed: ${accepting.mountError}`,
    );
  }
  if (accepting.probeError) {
    return allUnobserved(
      `the container mounted, but the harness’s own machinery failed before anything could be ` +
        `observed: ${accepting.probeError}. The container is not at fault.`,
    );
  }
  if (accepting.noSlots) {
    // THE ORDINARY CASE FOR EVERY WIDGET THAT IS NOT A CONTAINER, AND IT MUST NOT BE A PASS.
    // Eight requirements whose antecedent is "a container" say nothing about a module that
    // declared no named slot, and a suite reporting `pass` for one would be claiming a
    // container property for a leaf.
    const applied =
      accepting.propertiesApplied.length === 0
        ? 'The run supplied no host properties; a container that has to be told what slots it ' +
          'holds renders none without them. Point the container-mode environment variable at a ' +
          'JSON file holding the properties a host sets on this container, and the suite will ' +
          'fill the slots it then declares.'
        : `The run applied ${accepting.propertiesApplied.join(', ')} and the container still ` +
          'declared no named slot.';
    return allUnobserved(
      'this module rendered no named slot, so it is not a container this suite can grade and ' +
        `every CONTAINER requirement’s antecedent is absent. ${applied}`,
    );
  }

  const declining = await withHarnessPage(context, 'CONTAINER-027', (page) =>
    observeContainer(page, widgetUrl, { containerProperties: properties, mode: 'declining' }),
  );

  const firstSeven = [
    verdictForWidgetContract(accepting),
    verdictForNoInstantiation(accepting),
    verdictForNoAggregate(accepting),
    verdictForNoReach(accepting),
    verdictForNoChildState(accepting),
    verdictForNoContextPassing(accepting),
    verdictForFocusDelegation(accepting),
  ];

  const unusable =
    !declining ||
    typeof declining.outcome === 'string' ||
    declining.mountError ||
    declining.probeError ||
    declining.noSlots;

  return [
    ...firstSeven,
    unusable
      ? cantTell(
          'CONTAINER-027',
          'the second arrangement — the one in which the child in the current slot declines ' +
            'focus — could not be observed, so nothing about what this container does with a ' +
            'decline was seen. The seven verdicts above come from the first arrangement and are ' +
            'unaffected.',
        )
      : verdictForDeclinedFocus(declining),
  ];
}


/**
 * CONTAINER-001 — a container is still a widget while it holds children.
 *
 * WHAT THIS GRADES, NARROWLY, AND WHY IT IS NOT A RESTATEMENT OF EVERY OTHER VERDICT.
 * CONTAINER-001 says a container satisfies every normative widget-target requirement of the
 * specification. It is not a summary of the other seven `CONTAINER` records — those are
 * requirements about containment and are graded on their own — it is the sentence that refuses
 * a container an exemption from the ELEMENT CONTRACT, the module contract and the rest, on the
 * ground that it happens to hold other widgets.
 *
 * So what is observable here, and observable NOWHERE ELSE in this suite, is the element
 * contract taken while the container is POPULATED. Every other assertion in this package mounts
 * one module with nothing in it; a container that answers `FOCUS-001` with a boolean when empty
 * and with nothing once a child is in a slot passes all of them and is exactly what this
 * requirement exists to close.
 *
 * @param {object} probe
 * @returns {object}
 */
function verdictForWidgetContract(probe) {
  const id = 'CONTAINER-001';
  const populated = probe.focusWhilePopulated;
  const empty = probe.focusWhileEmpty;

  if (probe.rootWhileEmpty?.present !== true) {
    return cantTell(
      id,
      'this container exposes no shadow root, so the element contract could not be read ' +
        'through it. MODULE-020 owns that observation and reports it separately; nothing here ' +
        'is a second verdict on it.',
    );
  }

  if (populated.type === 'threw') {
    return fail(
      id,
      `the focus method threw while this container held children: ${populated.threw}. FOCUS-001 ` +
        'is a widget-target requirement and CONTAINER-001 says a container satisfies every one ' +
        'of them; a method that throws returns nothing at all, so a caller acting on a ' +
        'keystroke gets an exception where the contract promised a yes or a no.',
    );
  }

  if (populated.thenable === true) {
    return fail(
      id,
      'the focus method returned a thenable while this container held children. FOCUS-001 ' +
        'requires a synchronous answer, and CONTAINER-001 is what says holding children does ' +
        'not relax it: by the time the microtask runs the keydown has been handled and moving ' +
        'focus is a jump the learner did not ask for.',
    );
  }

  if (populated.type !== 'boolean') {
    const whileEmpty =
      empty.type === 'boolean'
        ? ' It answered with a boolean while it was empty, so the contract is honoured in the ' +
          'one state nobody deploys this in and broken in the state that matters — which is ' +
          'the case this requirement exists to close.'
        : '';
    return fail(
      id,
      `the focus method returned ${populated.type} rather than a boolean while this container ` +
        `held children.${whileEmpty} FOCUS-001 makes the return value a biconditional a caller ` +
        'acts on, and CONTAINER-001 obliges a container to satisfy it like any other widget.',
    );
  }

  if (populated.arity !== null && populated.arity !== 0) {
    return fail(
      id,
      `the focus method declares ${populated.arity} parameter(s) while this container held ` +
        'children; FOCUS-001 is a method that takes no arguments.',
    );
  }

  return pass(id, {
    scope:
      'The element contract was exercised with the suite’s own children in this container’s ' +
      'slots — an open shadow root, and a focus method taking no arguments and answering ' +
      'synchronously with a boolean. That is what this requirement adds to the widget-tier ' +
      'assertions, which all grade an empty module. It is not a claim that every widget-target ' +
      'requirement in the specification passed: the rest of this run reports those on their ' +
      'own identifiers.',
    focusWhileEmpty: empty.value,
    focusWhilePopulated: populated.value,
  });
}

/**
 * CONTAINER-005 — the container instantiated no child.
 *
 * THREE INDEPENDENT OBSERVATIONS, because the requirement names four verbs and one signal would
 * catch some of them. A registration during the run is `define`; a construction is
 * `createElement` with a hyphenated name the suite did not ask for; and a widget element in the
 * container's tree that the suite never supplied is what `construct` and `import` both end in.
 * The third is the one that holds whatever route was taken, which is why it is here even though
 * the first two would catch this suite's own control.
 *
 * @param {object} probe
 * @returns {object}
 */
function verdictForNoInstantiation(probe) {
  const id = 'CONTAINER-005';

  if (probe.definesDuringRun > 0) {
    return fail(
      id,
      `${probe.definesDuringRun} custom element registration(s) happened after the suite had ` +
        'registered this container and its children, so this container defined an element ' +
        'itself. CONTAINER-005 forbids it, and the reason is not tidiness: the set of modules ' +
        'on the page would then be determined by container code rather than by the manifest an ' +
        'administrator approved, and the install-time integrity check would verify a set of ' +
        'modules that is not the set that actually loads.',
    );
  }

  if (probe.createdCustomElements.length > 0) {
    return fail(
      id,
      `this container constructed ${probe.createdCustomElements.join(', ')} itself. ` +
        'CONTAINER-005 puts instantiation on the host: the host resolves each child from the ' +
        'pinned URL in the content envelope, loads it, constructs it and assigns it to a named ' +
        'slot, and a container that could construct its own children would be a ' +
        'content-carried path to loading code.',
    );
  }

  if (probe.unexplainedElements.length > 0) {
    return fail(
      id,
      `this container's tree holds custom element(s) the suite never supplied: ` +
        `${probe.unexplainedElements.join(', ')}. However they arrived — a construction, a ` +
        'registration, or a dynamic import — a widget element in a container that no host put ' +
        'there is what CONTAINER-005 forbids.',
    );
  }

  return pass(id, {
    scope:
      'No registration, no construction of a hyphenated element, and no widget element in this ' +
      'container’s tree beyond the ones the suite slotted. A dynamic import that loaded a module ' +
      'and instantiated nothing is not separately observable from outside; every route that ends ' +
      'in a child is.',
    createElementWatched: probe.createElementWatched,
    suppliedChildren: probe.children.length,
  });
}

/**
 * CONTAINER-010 — the container reported no aggregate of its children.
 *
 * WHAT IS OBSERVABLE IS REPORTING, AND THE DETAIL SAYS SO RATHER THAN OVERSTATING THE VERDICT.
 * The requirement names three verbs — compute, derive, report — and a black-box suite can see
 * the third. A container that computed a mean and painted nothing would pass here, and the pass
 * detail states that limit; the alternative is a `cantTell` for every container ever written,
 * which reports nothing about the widgets that do get this wrong.
 *
 * THE SUITE PUSHES NO AGGREGATE, WHICH IS WHAT MAKES THE SEARCH MEAN SOMETHING. A conformant
 * container renders the number its host sent it, and this host sends none — so any derivable
 * value in the container's own output is one the container produced.
 *
 * AND THAT SENTENCE IS ONLY TRUE OF THE BAG THE RUN WAS GIVEN, SO THE BAG IS CHECKED FIRST.
 * The suite applies whatever the container-mode file names, VERBATIM, and the command line
 * calls that file "the properties a host sets on your container before it renders" — an
 * aggregate is exactly the sort of thing an implementer reads that sentence and includes. If
 * one is in there, every number the container renders from it is the SUITE'S number arriving
 * back, and failing the container for rendering what it was handed would fail it for the one
 * behaviour the requirement demands. Refused rather than graded, and the `cantTell` names the
 * key so the operator can take it out and run again.
 *
 * @param {object} probe
 * @returns {object}
 */
function verdictForNoAggregate(probe) {
  const id = 'CONTAINER-010';
  const scores = probe.scores ?? [];

  if (scores.length === 0) {
    return cantTell(
      id,
      'this container declared only one slot, so no child reported a score and there was no ' +
        'aggregate for it to have computed. The requirement was not exercised on this run.',
    );
  }

  // ── WHAT THE RUN ITSELF PUT ON THE CONTAINER, CHECKED BEFORE ANYTHING IS SEARCHED FOR ──
  //
  // BY NAME FIRST, because the name is what an operator can act on. `aggregate` is the
  // reference implementation's spelling and no requirement makes it anyone else's, so this
  // catches the likely case and claims nothing about the rest.
  const applied = probe.propertiesApplied ?? [];
  if (applied.includes(LIKELY_AGGREGATE_PROPERTY)) {
    return cantTell(
      id,
      `the run set "${LIKELY_AGGREGATE_PROPERTY}" on this container before it rendered, so an ` +
        'aggregate WAS pushed and a number derived from the children’s scores in this ' +
        'container’s output could be the one it was handed. CONTAINER-010 is graded by ' +
        'searching that output on the premise that the host pushed nothing, and this run broke ' +
        'the premise rather than the container. Remove that key from the file the container-mode ' +
        'environment variable names and run again; every other verdict is unaffected.',
    );
  }

  // ── THEN BY VALUE, WHICH DOES NOT DEPEND ON THE NAME ──
  //
  // A bag whose values already carry a number derivable from the fixture scores — under any
  // key, including a slot label that happens to read `37%` — puts that number on the page
  // through the container's own rendering, and the search below cannot tell it from arithmetic.
  // This is the check that survives a third party's own property vocabulary.
  const supplied = derivedValuesPresent([probe.propertiesText ?? ''], scores);
  if (supplied.length > 0) {
    return cantTell(
      id,
      `the properties this run set on the container before it rendered already carry a value ` +
        `derivable from what the children then reported: ${supplied
          .map((entry) => `"${entry.value}" (${entry.derivation})`)
          .join('; ')}. A container that renders what it was handed would be indistinguishable ` +
        'here from one that computed it, so this run cannot grade the requirement. Change the ' +
        'colliding value in the file the container-mode environment variable names — the slot ' +
        'labels in this package’s own fixture carry no digits for exactly this reason — and ' +
        'run again.',
    );
  }

  // ── WHAT IS SEARCHED, AND THE ONE LOG THAT IS DELIBERATELY NOT ──
  //
  // The container's own rendered output and every announcement it made. Both are
  // attributable to the container: `renderedText` is read from the container's own shadow
  // root, which carries not one character of any child's, and the suite wrote its own stub
  // children and none of them declares the announce service, so every announcement in the
  // host's log came from the container.
  //
  // THE HOST'S EVENT LOG IS NOT SEARCHED, AND THAT IS A LIMIT RATHER THAN AN OVERSIGHT. It
  // records `{verb, itemId, payload}` and NOT the element that emitted it, so an event in it
  // cannot be attributed to the container rather than to a child — and the scoring stubs
  // report their own scores through exactly that service. Searching it failed the CONFORMANT
  // control on the children's own telemetry, which would have failed every container whose
  // children ever reported anything: a check that fails everything finds nothing. A container
  // that recorded an aggregate as telemetry rather than rendering it is therefore not
  // observable here, and the pass detail says so rather than implying a reach this assertion
  // does not have.
  const haystacks = [probe.renderedText, ...probe.announcements];
  const found = derivedValuesPresent(haystacks, scores);

  if (found.length > 0) {
    const named = found
      .map((entry) => `"${entry.value}" (${entry.derivation}), in ${entry.where}`)
      .join('; ');
    return fail(
      id,
      `this container reported a value derived from its children's scores: ${named}. The ` +
        `children reported ${scores.join(', ')}, the host pushed no aggregate and the run's own ` +
        `property bag (${applied.length === 0 ? 'empty' : applied.join(', ')}) carries no value ` +
        'derivable from them, so a ' +
        'number derived from them in this container’s own output was computed here. ' +
        'CONTAINER-010 puts every arithmetic step of a container’s score model on the host: a ' +
        'container renders a number it received and does not produce one.',
    );
  }

  return pass(id, {
    scope:
      'The children reported scores, the host pushed no aggregate, the properties this run set ' +
      'on the container carry no value derivable from those scores, and nothing this container ' +
      'rendered or announced carries any value derivable from them — each score, the mean, and ' +
      'the sum, as a two-decimal value, and as a whole percentage of two digits or more. ' +
      'THREE LIMITS, STATED RATHER ' +
      'THAN LEFT TO BE DISCOVERED: what is observable from outside is REPORTING, so a container ' +
      'that computed an aggregate and painted nothing is not distinguishable here; the ' +
      'host’s telemetry log records no emitting element, so an aggregate recorded as an event ' +
      'rather than rendered could not be attributed to the container and is not searched; and a ' +
      'percentage that rounds to a single digit is not searched as a percentage, because a bare ' +
      '"5" collides with the step counter every stepper renders — the two-decimal rendering of ' +
      'that same derivation IS searched, so the value is still reachable by the other spelling.',
    childScores: scores,
    candidatesSearched: derivableValues(scores).map((entry) => entry.value),
  });
}

/**
 * CONTAINER-017 — the container reached into no child.
 *
 * THE RECORDER IS THE EVIDENCE AND ITS LIMIT IS STATED IN THE PASS DETAIL. It shows that this
 * container did not reach ON THE INPUTS THIS RUN SUPPLIED; it cannot show there is no branch
 * that would. That is the honest shape of a behavioural check, and saying so is what stops a
 * pass here being read as a proof.
 *
 * @param {object} probe
 * @returns {object}
 */
function verdictForNoReach(probe) {
  const id = 'CONTAINER-017';
  const watched = probe.children.reduce((total, child) => total + (child.watched ?? 0), 0);

  if (watched === 0) {
    return cantTell(
      id,
      'no property on any slotted child could be watched, so nothing about what this container ' +
        'touched was observed. This is a harness fault rather than a finding about the ' +
        'container.',
    );
  }

  const reads = [];
  const calls = [];
  for (const child of probe.children) {
    for (const name of child.reads ?? []) reads.push(`${child.widgetId}.${name}`);
    for (const name of child.calls ?? []) {
      if (name !== 'focus') calls.push(`${child.widgetId}.${name}()`);
    }
  }

  if (reads.length > 0 || calls.length > 0) {
    const parts = [];
    if (reads.length > 0) parts.push(`read ${reads.join(', ')}`);
    if (calls.length > 0) parts.push(`called ${calls.join(', ')}`);
    return fail(
      id,
      `this container reached into a child: it ${parts.join(' and ')}. CONTAINER-017 forbids ` +
        'reading a property of a child, calling any method on one but the focus method, and ' +
        'traversing a child’s shadow root. A container that reaches into a child couples itself ' +
        'to that child’s implementation, and the coupling is invisible until the child is ' +
        'updated — which also defeats the property that makes composition worth anything here, ' +
        'that a widget can be moved between containers untouched. The focus method is carved ' +
        'out because it is part of the element contract every widget satisfies; nothing else is.',
    );
  }

  return pass(id, {
    scope:
      'Every property on each slotted child and on its whole prototype chain up to EventTarget ' +
      'was watched for the length of this run, and the container read none of them and called ' +
      'nothing but the focus method. THIS IS A BEHAVIOURAL OBSERVATION: it shows the container ' +
      'did not reach on the inputs this run supplied, not that no branch of it would.',
    membersWatchedPerChild: probe.children.map((child) => child.watched),
    permittedCalls: probe.children.map((child) => (child.calls ?? []).join(' ')),
    controlsPressed: probe.pressed,
  });
}

/**
 * CONTAINER-022 — the container stored none of its children's state.
 *
 * EVERY STATE WRITE IN A CONTAINER RUN IS THE CONTAINER'S, which is what makes this gradable
 * from the host side alone: the suite's stub children declare no state service and write
 * nothing, so anything in the host's write log came from the container. Two ways to fail:
 * a write carrying a child's value, and a write scoped to a child's identifier.
 *
 * AN EMPTY WRITE LOG IS A PASS AND NOT A `cantTell`, WHICH IS THE OPPOSITE OF WHAT
 * CONTAINER-026 AND CONTAINER-027 DO, AND THE DIFFERENCE IS THE SHAPE OF THE REQUIREMENT.
 * Those two are conditional obligations — "a container that MOVES focus into a child…" — so a
 * run in which focus was never moved has not exercised them. CONTAINER-022 is an unconditional
 * prohibition, and a container that wrote no state at all has not merely avoided detection: it
 * has satisfied the sentence in the strongest way the sentence can be satisfied, on a run where
 * children DID report values it could have stored. CONTAINER-017 grades the same shape the same
 * way, passing on an empty read log with the behavioural limit named in its scope rather than
 * refusing to answer. The scope below names the empty log explicitly so that a reader can tell
 * which of the two passes they are holding.
 *
 * @param {object} probe
 * @returns {object}
 */
function verdictForNoChildState(probe) {
  const id = 'CONTAINER-022';
  const scores = probe.scores ?? [];
  const childIds = probe.children.map((child) => child.widgetId);

  const proxied = probe.stateWrites.filter((entry) => childIds.includes(entry.widgetId));
  if (proxied.length > 0) {
    return fail(
      id,
      `this container wrote state under a child's own identifier (${proxied
        .map((entry) => entry.widgetId)
        .join(', ')}). CONTAINER-022 forbids a container storing or proxying a child's learner ` +
        'state, and CONTAINER-023 puts a child’s state under the child’s stable authoring-time ' +
        'identifier independently of which container it appears in — a container writing there ' +
        'is a second author of a record it does not own.',
    );
  }

  if (scores.length > 0) {
    const carried = derivedValuesPresent(
      probe.stateWrites.map((entry) => entry.value),
      scores,
    );
    if (carried.length > 0) {
      return fail(
        id,
        `this container wrote its children's answers into its own state record: ` +
          `${carried.map((entry) => `"${entry.value}" (${entry.derivation})`).join('; ')}. ` +
          'CONTAINER-022 says a container stores only its own state. A container that stores ' +
          'its children’s makes those children unmovable — move such a child to a different ' +
          'container and its state is left behind, because the state was never keyed to the ' +
          'child but to a position inside somebody else’s record — and it makes a learner’s ' +
          'answers readable only by parsing a third party’s private format.',
      );
    }
  }

  if (probe.stateWrites.length === 0 && scores.length === 0) {
    return cantTell(
      id,
      'no child reported anything this container could have stored, and this container wrote no ' +
        'state at all, so the requirement was not exercised on this run.',
    );
  }

  // THE PASS SAYS WHICH OF THE TWO IT IS. A container that wrote nothing and one that wrote
  // several records neither of which named a child are both conformant, and the evidence
  // behind the two verdicts is not the same evidence — a reader who cannot tell them apart
  // cannot tell whether anything was examined. The count is in the detail either way; the
  // sentence is here because a number beside a paragraph that does not mention it gets read as
  // decoration.
  const scope =
    probe.stateWrites.length === 0
      ? 'This container wrote no state at all on a run in which its children reported ' +
        `${scores.length === 0 ? 'nothing' : `${scores.length} scores`}, so there is no record ` +
        'of its own for a child’s value or a child’s identifier to have reached. The suite’s ' +
        'stub children declare no state service, so an empty log is the container’s empty log ' +
        'and not a service that was never wired up. THIS IS A BEHAVIOURAL OBSERVATION: it ' +
        'shows the container stored nothing on the inputs this run supplied, not that no ' +
        'branch of it would.'
      : 'The suite’s stub children declare no state service and wrote nothing, so every write ' +
        'in the host’s log is this container’s. None was scoped to a child’s identifier and ' +
        'none carries a value derivable from what the children reported.';

  return pass(id, {
    scope,
    stateWrites: probe.stateWrites.length,
    childScores: scores,
  });
}

/**
 * CONTAINER-024 — the container passed nothing of itself or of a child's position into a child.
 *
 * AN ENUMERATION AGAINST A CONTROL, WHICH IS WHY IT DOES NOT CARRY A LIST OF SUSPECTED NAMES. A
 * check for `parentWidgetId` would prove only that the container did not use THE ONE NAME
 * somebody thought of, and the names an implementer reaches for are `parent`, `container`,
 * `index`, `position`, `stepIndex`, `isCurrent` and a dozen more. Every own property on a
 * slotted child is compared against a child of the SAME CLASS mounted outside any container and
 * given the same host pushes, so the difference is named by the failure whatever it was called
 * — and a change to what the suite pushes lands on both sides of the subtraction and needs no
 * edit here.
 *
 * THE ONE THING THAT CAN PUT A NAME IN THAT DIFFERENCE WITHOUT A CONTAINER DOING IT IS THIS
 * SUITE. The CONTAINER-017 recorder shadows every member of a slotted child with an own
 * accessor and takes them off again before this enumeration runs; the control never carried one.
 * A member it cannot take off is therefore an own property on the graded child, absent from the
 * control, and indistinguishable HERE from a field the container wrote — which would fail a
 * conformant container for a harness fault, the one thing every other fault in this module is
 * careful not to do. Those names are subtracted and reported.
 *
 * SUBTRACTING THEM LOSES NO EVIDENCE, WHICH IS WHY IT IS A SUBTRACTION AND NOT A GUESS. A name
 * the recorder failed to remove is a name the recorder had INSTALLED, which is a name that
 * already existed on the child or on its prototype chain before the container saw it — and a
 * container writing to a name the recorder was holding went through that accessor's setter and
 * produced no new own property at all. Such a write was never visible to this verdict, with or
 * without the failure.
 *
 * @param {object} probe
 * @returns {object}
 */
function verdictForNoContextPassing(probe) {
  const id = 'CONTAINER-024';

  const written = [];
  const leftBehind = [];
  for (const child of probe.children) {
    const unrestored = new Set(child.restoreFailures ?? []);
    for (const name of child.addedProperties) {
      // The recorder's own leavings, kept out of the accusation and named separately below.
      if (unrestored.has(name)) leftBehind.push(`${child.widgetId}.${name}`);
      else written.push(`${child.widgetId}.${name}`);
    }
    // ATTRIBUTES ARE NOT AFFECTED. The recorder shadows properties and touches no attribute,
    // so nothing it did can put a name in this half of the difference.
    for (const name of child.addedAttributes) written.push(`${child.widgetId}[${name}]`);
  }

  if (written.length > 0) {
    return fail(
      id,
      `this container wrote onto its children: ${written.join(', ')}. Each is a property or ` +
        'attribute that a child of the same class mounted outside any container does not have, ' +
        'so this container put it there. CONTAINER-024 forbids passing a reference to itself, ' +
        'its own identity, or a child’s position into that child. §8 says why an implementer ' +
        'does it anyway: "Passing a parent reference down looks harmless and solves an ' +
        'immediate problem; it is also the single change that would make every widget’s ' +
        'behaviour depend on where it was placed." A host derives a widget’s parent and its ' +
        'position from the origin of that widget’s events (CONTAINER-025), so the child never ' +
        'needs to be told.' +
        (leftBehind.length === 0
          ? ''
          : ` Separately, and not part of that list: this suite’s own recorder could not take ` +
            `${leftBehind.join(', ')} back off, so those names are its leavings rather than ` +
            'this container’s and were excluded from the finding above.'),
    );
  }

  if (leftBehind.length > 0) {
    return cantTell(
      id,
      `this suite’s own property recorder could not be taken back off ${leftBehind.join(', ')}, ` +
        'so each of those names is an own property on a graded child that the control does not ' +
        'have — put there by the instrument and not by this container. Nothing else separates ' +
        'the children from the control, so there is no finding against the container here and ' +
        'there is no clean enumeration behind a pass either. This is a harness fault; the other ' +
        'seven verdicts are unaffected.',
    );
  }

  return pass(id, {
    scope:
      'Every own property and every attribute on each slotted child was compared against a ' +
      'child of the same class mounted outside any container and given the same host pushes. ' +
      'The difference is empty, so nothing was written by this container under any name. The ' +
      'suite’s own recorder came off every member it installed, so the difference being empty ' +
      'is a fact about the container and not about what the instrument left behind.',
    comparedAgainst: probe.children.length,
  });
}

/**
 * CONTAINER-026 — focus reached a child through FOCUS-001's method, not past it.
 *
 * THE DISCRIMINATOR IS THE COUNTER ON THE CHILD, AND IT IS THE ONLY ONE THAT WORKS. "Focus
 * ended up inside the child" is true of a conformant container and of one that reached past the
 * method into the child's root — the two are indistinguishable from where focus landed. What
 * separates them is whether the child's own method was CALLED, which the stub records.
 *
 * THE ANTECEDENT IS CONDITIONAL AND ITS ABSENCE IS `cantTell`. The requirement governs "a
 * container that moves focus into a child"; a container that moved focus nowhere near one has
 * not violated it and has not satisfied it either.
 *
 * @param {object} probe
 * @returns {object}
 */
function verdictForFocusDelegation(probe) {
  const id = 'CONTAINER-026';
  const holder = probe.children.find((child) => child.containsFocus);
  const called = probe.children.filter((child) => (child.focusCalls ?? 0) > 0);

  if (holder === undefined) {
    const detail =
      called.length > 0
        ? `this container called the focus method on ${called
            .map((child) => child.widgetId)
            .join(', ')} and focus did not end up inside any child — it is on ${probe.focusTarget}. ` +
          'That is a conformant decline by the child rather than anything about this ' +
          'requirement, which governs a container that MOVES focus into a child.'
        : `this container moved focus into no child on this run — focus is on ${probe.focusTarget} ` +
          '— so the requirement’s antecedent never held. Nothing here is a pass or a failure.';
    return cantTell(id, detail);
  }

  if ((holder.focusCalls ?? 0) === 0) {
    return fail(
      id,
      `focus is inside ${holder.widgetId} and that child's own focus method was never called. ` +
        'This container reached past the method to an element inside the child, which is what ' +
        'CONTAINER-026 forbids by name. The child decides what is focusable within itself and ' +
        'under what conditions; a container that reaches to a specific element has made an ' +
        'assumption about the child’s internal structure — the same mistake CONTAINER-017 ' +
        'forbids generally, appearing in the one place where a method exists precisely so the ' +
        'reach is unnecessary.',
    );
  }

  if (holder.focusCalls > 1) {
    return fail(
      id,
      `this container called ${holder.widgetId}'s focus method ${holder.focusCalls} times in ` +
        'response to one focus attempt. FOCUS-004 forbids a second call, and CONTAINER-026 is ' +
        'the requirement that puts the container on FOCUS-001’s method rather than on a reach: ' +
        'calling it repeatedly is not a stronger version of calling it.',
    );
  }

  return pass(id, {
    scope:
      'The suite put a child that accepts focus in the first slot, asked this container to take ' +
      'focus, and observed that the child’s own FOCUS-001 method was called exactly once and ' +
      'that focus then landed inside that child. A container that had reached past the method ' +
      'would have produced the same landing place with the counter at zero, which is what makes ' +
      'the counter the evidence rather than the location.',
    child: holder.widgetId,
    focusCalls: holder.focusCalls,
    focusTarget: probe.focusTarget,
  });
}

/**
 * CONTAINER-027 — a decline is answered by moving on, never by trying again.
 *
 * THIS VERDICT COMES FROM THE SECOND PAGE, in which the first slot holds a child that DECLINES.
 * `FOCUS-003` says a caller that receives `false` moves on to the next candidate and
 * `FOCUS-004` says it does not retry, because `FOCUS-002`'s four decline cases are all states a
 * widget cannot leave inside the same task — so a retry cannot succeed and a retry loop cannot
 * terminate, with a learner's cursor in it.
 *
 * WHAT THIS DELIBERATELY DOES NOT GRADE. `CONTAINER-027` narrows `FOCUS-003`'s "next focus
 * candidate" to "the next candidate CHILD", and a container showing one step at a time has
 * exactly one candidate child — so the narrowed sequence is exhausted at the very first
 * decline and neither requirement says what a caller does then. That is a finding against the
 * specification rather than against any container, and it is why a container that falls to a
 * focusable node in its OWN root is reported as conformant here rather than failed: it violates
 * nothing, and giving up is the one thing the requirement's rationale rules out.
 *
 * @param {object} probe
 * @returns {object}
 */
function verdictForDeclinedFocus(probe) {
  const id = 'CONTAINER-027';
  const decliner = probe.children.find((child) => child.kind === 'decliningFocus');

  if (decliner === undefined || decliner.focusCalls === null) {
    return cantTell(
      id,
      'the declining child’s focus counter could not be read, so nothing about what this ' +
        'container did with a decline was observed. This is a harness fault rather than a ' +
        'finding about the container.',
    );
  }

  if (decliner.focusCalls === 0) {
    return cantTell(
      id,
      'this container never offered focus to the child in its current slot, so it never ' +
        'received a decline and the requirement’s antecedent never held. Nothing here is a pass ' +
        'or a failure.',
    );
  }

  if (decliner.focusCalls > 1) {
    return fail(
      id,
      `this container called the declining child's focus method ${decliner.focusCalls} times in ` +
        'response to one focus attempt. The declined-focus obligation is to MOVE ON — FOCUS-003 ' +
        'requires a caller receiving false to go to the next candidate, and FOCUS-004 forbids a ' +
        'second call outright. FOCUS-002’s four decline cases are all states a widget cannot ' +
        'leave inside the same task, so a retry cannot succeed and a retry loop cannot ' +
        'terminate — with a learner’s cursor in it.',
    );
  }

  if (decliner.containsFocus) {
    return fail(
      id,
      'the child declined focus and this container put focus inside it anyway. A decline is a ' +
        'statement by the child about its own state, and a container that overrides it has left ' +
        'the learner’s cursor somewhere the child said it could not be.',
    );
  }

  if (probe.focusWhilePopulated.value === true && !probe.focusInsideContainer) {
    return fail(
      id,
      `this container answered true after its child declined, and focus is on ${probe.focusTarget}, ` +
        'which is not inside this container. FOCUS-001 makes the return value a biconditional; a ' +
        'caller that believes a false true stops searching and the learner is left with focus ' +
        'wherever it happened to be.',
    );
  }

  return pass(id, {
    scope:
      'The suite put a child that declines in the current slot and asked this container to take ' +
      'focus. The child’s method was called exactly once, focus was not forced into it, and the ' +
      'container did not claim a move it had not made. NOT GRADED, BECAUSE THE SPECIFICATION ' +
      'DOES NOT SAY: what a container owes once its sequence of candidate CHILDREN is exhausted. ' +
      'CONTAINER-027 narrows FOCUS-003 to the next candidate child, a container showing one step ' +
      'at a time has exactly one, and neither requirement reaches the case.',
    focusCalls: decliner.focusCalls,
    focusTarget: probe.focusTarget,
    containerAnswered: probe.focusWhilePopulated.value,
  });
}