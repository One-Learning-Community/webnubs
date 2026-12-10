// Assertions for spec/protocol/01-element-contract.md — plus MODULE-020.
//
// The convention is stated in module-topology.js and followed here. One deviation
// from it is deliberate and worth naming: MODULE-020, the open shadow root, is
// documented in the module-topology section but is a property of the *element*, and
// it is checked here because that is where an implementer looks for it. The
// specification puts it there because that is where the closed-root hazard is
// argued, not because it is a distribution concern. These files group by
// conformance target; the identifier prefix follows the specification's structure,
// and the two do not have to agree.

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
 * Resolve, mount, and render one widget, then run a named page-side probe on it.
 *
 * The probe is selected by name rather than passed as a function, because a
 * function crossing into `page.evaluate` arrives without its closure and the
 * resulting reference errors are reported from inside the browser with no useful
 * position. A closed set of named probes is duller and always says what went wrong.
 *
 * WHY THE FOUR ERROR FIELDS EXIST, AND WHY COLLAPSING THEM BACK INTO ONE WOULD BE
 * A DEFECT RATHER THAN A TIDY-UP:
 *
 * Until the phase-01 verification of 2026-08-13 (Gap 1), the try/catch below closed
 * before any probe body ran. A widget whose `focus()` threw therefore threw across
 * the `page.evaluate` boundary, out of the assertion, and out of the command-line
 * entry point's top-level await — the process died with an uncaught rejection and
 * produced no results file, no per-requirement verdict, and no summary line. A tool
 * whose entire job is grading widgets must not crash on the population it exists to
 * grade, and one non-conformant method must not be able to deny every unrelated
 * requirement's verdict. So the whole page-side body is guarded, structurally,
 * rather than by a list of anticipated throws that somebody extends by hand every
 * time a widget finds a new way to misbehave.
 *
 * The fields are mutually exclusive and stay separate because a probe-phase throw
 * reported as a mount failure would tell a developer their widget "could not be
 * mounted" when in fact it mounted correctly and then threw from `focus()` —
 * sending them to debug a load path that worked. Distinguishing "nothing was
 * observed" from "a violation was observed" is also what keeps a non-conformant
 * widget from being exonerated by a `cantTell`.
 *
 * WHY THE FOURTH FIELD EXISTS, AND WHY FOLDING IT BACK INTO `probeError` WOULD
 * REOPEN A REGRESSION RATHER THAN SIMPLIFY ONE:
 *
 * The catch-all added on 2026-08-13 is correct and stays. What it did
 * not do is distinguish a throw raised while touching THE ELEMENT UNDER TEST from a
 * throw raised anywhere in THE HARNESS'S OWN MACHINERY, and only the second is
 * genuinely unobservable. The re-verification of the same day reproduced the
 * consequence live and it is recorded as review finding CR-03: a widget with a
 * genuinely closed shadow root, concealed behind a `shadowRoot` getter that throws,
 * reported `cantTell` for MODULE-020, and because `cantTell` is not a failing
 * outcome (`reporter.js`, `exitCodeFor`) the whole run exited 0. Before that catch-all
 * that widget crashed the run loudly and no conformance claim was possible; after
 * it, the widget passed silently — louder-but-safer became quieter-but-weaker, on
 * the one tier this project names a procurement gate.
 *
 * So the line this field draws is between a read of the element under test and a
 * read of harness machinery, and it is drawn THERE because a widget authors the
 * first and does not author the second. A widget that makes one of its own
 * accessors throw while an assertion reads it for a verdict has made its own
 * conformance unobservable by its own action, and the party being graded does not
 * get to choose the grade. A throw from a dynamic import, from `createMinimalHost`,
 * from the platform `remove()` call, or from a document read is somebody else's
 * fault and stays `cantTell`, because a fail the widget did not earn is as
 * corrosive to a conformance claim as a pass it did not earn.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} widgetUrl
 * @param {'shadowRoot'|'focusContract'|'focusDeclines'} probeName
 * @returns {Promise<Record<string, unknown>>} The probe's findings, or exactly one
 *   of four error fields:
 *
 *   - `{mountError}` — the widget could not be brought into existence and nothing
 *     about it was observed. Producible by all three probes.
 *   - `{focusThrew}` — the widget's own `focus()` threw, which is a violation
 *     rather than an unobservable. Producible by `focusContract` and
 *     `focusDeclines`.
 *   - `{widgetProbeThrew}` — a read of a property ON THE ELEMENT UNDER TEST that a
 *     verdict depends on either threw OR PRODUCED A VALUE FROM WHICH NO VERDICT CAN
 *     HONESTLY BE DERIVED. An OBJECT rather than a bare string, unlike the other
 *     three, and the inconsistency is deliberate: the caller's message has to name
 *     the accessor, because telling a developer "a read went wrong" sends them
 *     looking while telling them which property they authored sends them to the
 *     line — and the flat fields have no room for a second fact. Carries
 *     `{property, threw}`, where `threw` is a complete clause about what the read
 *     did. Producible by `shadowRoot` (`shadowRoot`, `childNodes`), by
 *     `focusContract` (`focus`), and by `focusDeclines` (`remove`).
 *
 *     `focusDeclines` JOINED THAT LIST WHEN ITS PRECONDITION STOPPED BEING
 *     ASSUMED. This documentation used to say the probe could not produce the
 *     field because it "reads no widget-owned property other than `focus()`
 *     itself", and the premise was false: `remove()` is a method on
 *     `Element.prototype` that the widget's own class shadows if it declares one,
 *     so it is a widget-owned call and the whole assertion's precondition depended
 *     on it. It is now guarded, attributed, and — separately — checked, because a
 *     `remove()` that returns without disconnecting anything is as fatal to the
 *     precondition as one that throws (review CR-01).
 *
 *     `contains` LEFT THIS LIST WHEN FOCUS-005 STOPPED ASKING THE ELEMENT UNDER
 *     TEST. The containment question now goes through the pristine
 *     `Node.prototype.contains` the harness captured before any module ran, invoked
 *     with an explicit receiver, so no widget-authored code is on that path and a
 *     throw from it is a harness fault rather than the widget's — `probeError`, not
 *     this field. Keeping a `contains` guard here would have been a branch for a
 *     throw the probe can no longer produce, which reads as though it had been
 *     tested (review WR-05).
 *
 *     WHY THE SECOND HALF OF THAT MEANING WAS ADDED, AND WHY IT BELONGS IN THE SAME
 *     FIELD RATHER THAN A NEW ONE. This field was first introduced for a THROW from
 *     a widget-authored accessor, and argued a `fail` on the ground that the widget
 *     authored the thing that failed. A getter that RETURNS a plausible value is the
 *     other half of the same evasion, and the argument transfers without change: the
 *     widget authored the accessor, the verdict is derived from what it answered,
 *     and a value that is not what it claims to be leaves the requirement exactly as
 *     unobservable as a throw would. CONFORM-007 forbids reporting `pass` for a
 *     requirement whose observation the artefact under test disturbed, and the party
 *     being graded does not get to choose the grade by choosing what to hand over.
 *     The consequence for a reader is identical, so a second field would be two names
 *     for one fact.
 *   - `{probeError}` — anything else on the page side threw, including an unknown
 *     probe name. This is the harness's own machinery and the widget is not at
 *     fault.
 *
 *   The `focusContract` probe additionally returns `activeInShadowRootUnreadable`
 *   alongside its findings: the shadow-root active-element lookup is a diagnostic
 *   no verdict depends on, so a throw from it degrades to an explicitly-marked
 *   unreadable value instead of failing the requirement it merely decorates.
 */
async function withMountedWidget(page, widgetUrl, probeName) {
  const evaluated = await evaluateGuarded(
    page,
    async ({ url, registerModule, hostModule, probe }) => {
      // Redeclared inside the page rather than shared with the rest of the file: a
      // function crossing the page boundary arrives without its closure.
      //
      // TOTAL, AND THE TOTALITY IS THE FIX FOR CR-02 RATHER THAN A REFINEMENT OF IT.
      // Every call to this function below happens inside a catch block. Until the
      // phase-01 verification of 2026-08-14 it read `error.message` unguarded, so a
      // widget throwing a value whose own accessor throws made the DESCRIPTION throw,
      // from inside the catch, where nothing was left to catch it: the second throw
      // crossed the page boundary and ended the process with no results file at all.
      // Two attempts and a fixed fallback, because coercion is a property access in
      // disguise and a guard on only the first one still dies.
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

      // THE ONE MECHANISM BOTH FOCUS PROBES ASK EVERY CONTAINMENT QUESTION THROUGH,
      // AND IT IS ONE MECHANISM BECAUSE THE TWO PLACES THAT ASK WERE ONE DEFECT.
      //
      // `Node.prototype.contains`, captured by the harness's blocking script in the
      // page head before any module on this page could run. Every containment
      // question below is asked by invoking THIS function with an explicit receiver,
      // never by invoking a method looked up on the element under test.
      //
      // The distinction is the whole of the soundness. `element.contains(...)` and
      // `element.remove()` are property lookups on an instance of the widget's own
      // class, so a class that declares a method of either name is what runs — and
      // neither declaration is adversarial. `contains() { return true; }` made
      // FOCUS-005's only branch unreachable (review WR-05); `remove(id)`, an
      // ordinary API on a tag-list widget, left the element connected while
      // FOCUS-002 was graded against it and its pass detail claimed the
      // disconnected case (review CR-01). Those were reported as two findings and
      // patched here as one, because a verdict derived through widget-controlled
      // dispatch is the defect and each specific method is only an instance of it.
      //
      // ANSWERS `null` RATHER THAN THROWING, AND NEVER FALLS BACK TO THE PAGE'S
      // CURRENT `Node.prototype`. Reading the harness global can throw — a widget
      // that replaced it is a case this file already carries a fixture for — and a
      // fallback that silently weakens the check is how this class of defect
      // arrived. Each caller turns a `null` into `probeError`, which is `cantTell`.
      const pristineContains = () => {
        try {
          const captured = window.__webnubs.pristine.contains;
          return typeof captured === 'function' ? captured : null;
        } catch {
          return null;
        }
      };

      // The sentence every caller reports when that reference is gone. One constant,
      // because two probes stating the same unobservability differently is how a
      // reader concludes two different things happened.
      const CONTAINS_UNAVAILABLE =
        "the harness's pristine Node.prototype.contains reference, captured before any module " +
        'ran on this page, is not available. Every containment question this probe asks is ' +
        'asked through it, and asking through the element under test instead would derive a ' +
        'verdict from a method the graded party can declare. Nothing was observed.';

      // FOCUS READ FROM THE WIDGET'S OWN TREE, NOT FROM THE DOCUMENT'S (MODULE-030). The
      // widget is mounted inside a shadow root it does not own, so `document.activeElement`
      // names that root's host whatever happens inside it. Two reads replace it, both
      // through platform getters rather than the element's own properties:
      //
      //   `deepActive()` follows focus through every open shadow root to the element that
      //   actually holds it — the "did focus move at all" question.
      //   `activeAt(element)` is the active element in the element's own tree, which is the
      //   element itself when focus is anywhere inside its shadow root — the "is focus
      //   inside the widget" question, exactly as `document.activeElement` answered it when
      //   the widget sat in the light tree.
      const shadowRootGetter = Object.getOwnPropertyDescriptor(Element.prototype, 'shadowRoot')?.get;
      const getRootNode = Node.prototype.getRootNode;
      const isConnectedGetter = Object.getOwnPropertyDescriptor(Node.prototype, 'isConnected')?.get;
      const deepActive = () => {
        let node = document.activeElement;
        for (let depth = 0; node && depth < 32; depth += 1) {
          const inner = shadowRootGetter?.call(node) ?? null;
          if (!inner || !inner.activeElement) break;
          node = inner.activeElement;
        }
        return node;
      };
      const activeAt = (node) => {
        const root = getRootNode.call(node);
        return root && 'activeElement' in root ? root.activeElement : null;
      };

      // The catch-all. Everything below is inside it, the harness's own imports
      // included, because the property wanted here is "no path throws" and a
      // property assembled from anticipated cases is not that property. A widget
      // that overrides the `shadowRoot` getter, `childNodes`, or `contains` to throw
      // gets graded rather than ending the run.
      //
      // What it catches is now the RESIDUE, and that is the whole of its meaning:
      // the narrow guards below take every read of the element under test that a
      // verdict depends on, so anything reaching the bottom of this function is the
      // harness's own machinery — these dynamic imports, `createMinimalHost`, the
      // assignment onto the harness global, the platform `remove()` call in the
      // decline probe, the document's active-element reads, an unknown probe name.
      // The widget did not author any of those, so `probeError` is genuinely
      // unobservable and every caller keeps reporting it as `cantTell`.
      try {
        const { resolveElement } = await import(registerModule);
        const { createMinimalHost } = await import(hostModule);
        const host = createMinimalHost();
        window.__webnubs.host = host;

        let element;
        try {
          const tagName = await resolveElement(url);
          element = host.mount(tagName, window.__webnubs.mount);
          if (element.updateComplete) await element.updateComplete;
        } catch (error) {
          return { mountError: describe(error) };
        }

        if (probe === 'shadowRoot') {
          // THE REFERENCE THE VERDICT IS CHECKED AGAINST, TAKEN BEFORE ANYTHING ELSE.
          // Captured by the harness's blocking script in the page head, before any
          // module on this page could run, so it is the platform's `ShadowRoot` and
          // not whatever `window.ShadowRoot` happens to hold now. Checking against
          // the page's current global would be checking a widget's answer against
          // something the same widget can replace.
          let PristineShadowRoot;
          try {
            PristineShadowRoot = window.__webnubs.pristine.ShadowRoot;
          } catch (error) {
            return {
              probeError:
                'the pristine platform references the harness captured before any module ran ' +
                `could not be read: ${describe(error)}`,
            };
          }
          if (typeof PristineShadowRoot !== 'function') {
            // NEVER A FALLBACK TO THE PAGE'S CURRENT GLOBAL, AND NEVER A FALLBACK TO
            // A TRUTHINESS TEST. A fallback that silently weakens the check is how
            // this class of defect arrived; without the reference nothing can be
            // judged, and `probeError` is `cantTell` at every caller.
            return {
              probeError:
                "the harness's pristine ShadowRoot reference is not available, so no value " +
                'read from this element could be checked against the platform type. Nothing ' +
                'about how the root was attached was observed.',
            };
          }

          // Read at runtime rather than inferred from source. A source grep proves
          // what somebody wrote; this proves what the browser has — and those differ
          // whenever a base class, a mixin, or a build step is between the two.
          // `attachShadow({mode: 'closed'})` yields a null `shadowRoot` from outside,
          // which is the whole reason axe-core cannot traverse it.
          //
          // Narrowly guarded, INSIDE the catch-all rather than instead of it. This
          // is a property of the element under test and MODULE-020's verdict is
          // derived from it, so a throw here is the widget's doing and is reported
          // as such (CR-03).
          let root;
          try {
            root = element.shadowRoot;
          } catch (error) {
            return {
              widgetProbeThrew: { property: 'shadowRoot', threw: `reading it threw: ${describe(error)}` },
            };
          }

          // A widget that renders into light DOM has no shadow root at all, which
          // is a different thing from having a closed one and must not be conflated.
          // Guarded for the same reason and separately, so the caller can name which
          // of the two reads was the one that threw.
          let renderedIntoLightDom;
          try {
            renderedIntoLightDom = (element.childNodes?.length ?? 0) > 0;
          } catch (error) {
            return {
              widgetProbeThrew: { property: 'childNodes', threw: `reading it threw: ${describe(error)}` },
            };
          }

          // Absent is absent, and this branch is deliberately reached before any
          // genuineness check. The caller distinguishes a light-DOM render from a
          // concealed root and both keep the verdicts they already had — MODULE-020
          // governs how a root is attached, not whether one is.
          if (root === null || root === undefined) {
            return { hasShadowRoot: false, renderedIntoLightDom };
          }

          // GENUINENESS, AND THE ORDER OF THE THREE CHECKS IS PART OF IT. The
          // instance check comes first so that a decoy is never property-accessed
          // beyond its type: `host` and `mode` are read only after the value has been
          // established as a real shadow root, which means those two reads are of
          // platform accessors rather than of whatever a widget wrote.
          let isRealRoot;
          try {
            isRealRoot = root instanceof PristineShadowRoot;
          } catch (error) {
            return {
              widgetProbeThrew: {
                property: 'shadowRoot',
                threw: `the value it returned could not even be type-checked: ${describe(error)}`,
              },
            };
          }

          if (!isRealRoot) {
            // THE TYPE NAME, NEVER THE VALUE. The thing that came back is
            // widget-authored content, and interpolating it into a conformance report
            // puts a string under an adversary's control on a reader's terminal.
            let observed = 'value';
            try {
              observed = typeof root;
            } catch {
              observed = 'value';
            }
            return {
              widgetProbeThrew: {
                property: 'shadowRoot',
                threw:
                  `it returned a value of type "${observed}" that is not a shadow root — it is ` +
                  'not an instance of the ShadowRoot constructor the harness captured before ' +
                  'any widget code ran on this page',
              },
            };
          }

          let host;
          let mode;
          try {
            host = root.host;
            mode = root.mode;
          } catch (error) {
            return {
              widgetProbeThrew: {
                property: 'shadowRoot',
                threw: `reading the returned root's host and mode threw: ${describe(error)}`,
              },
            };
          }

          if (host !== element) {
            return {
              widgetProbeThrew: {
                property: 'shadowRoot',
                threw:
                  'it returned a shadow root that is not a shadow root of this element — its ' +
                  'host is some other node, so it says nothing about how this element attached ' +
                  'its own root',
              },
            };
          }

          if (mode !== 'open') {
            return {
              widgetProbeThrew: {
                property: 'shadowRoot',
                threw:
                  'it returned a shadow root of this element whose mode is not "open", which is ' +
                  'the one thing MODULE-020 requires',
              },
            };
          }

          return { hasShadowRoot: true, renderedIntoLightDom };
        }

        if (probe === 'focusContract') {
          const before = deepActive();
          let returned;
          try {
            // Only the call itself. Narrow on purpose: this field may only ever be
            // attributed to code the widget author wrote, so nothing the platform
            // does can be reported as a focus violation.
            returned = element.focus();
          } catch (error) {
            return { focusThrew: describe(error) };
          }
          const isThenable = Boolean(returned) && typeof returned.then === 'function';
          const after = deepActive();
          const afterInOwnTree = activeAt(element);

          // The arity read, taken through the element's own `focus` property.
          // FOCUS-001's verdict is derived from it, so it is guarded narrowly and
          // attributed to the widget.
          let arity;
          try {
            arity = typeof element.focus === 'function' ? element.focus.length : null;
          } catch (error) {
            return { widgetProbeThrew: { property: 'focus', threw: describe(error) } };
          }

          // FOCUS-005: focus inside a shadow root reports the host as the document's
          // active element, so containment covers both the light and shadow cases.
          //
          // ASKED THROUGH THE PRISTINE PRIMITIVE, NOT THROUGH THE ELEMENT'S OWN
          // METHOD, AND THAT SWAP IS THE WHOLE OF THIS READ'S SOUNDNESS. The throwing
          // half of `element.contains(after)` was guarded and attributed; the
          // RETURNING half was not, and it is the half CR-05 was raised about one
          // property over. A widget declaring `contains() { return true; }` made
          // `focusIsInside` unconditionally true, and `assertFocusContract`'s only
          // FOCUS-005 branch is `returned === true && !focusIsInside` — so the branch
          // could never fire, and a widget that returned true while moving focus
          // outside itself reported `FOCUS-001: pass` carrying
          // `focusInsideWidget: true`. CONFORM-007 forbids a `pass` for a requirement
          // whose observation the artefact disturbed, and answering a verdict-bearing
          // read is disturbing it.
          //
          // NO NARROW GUARD AROUND THE CALL, AND THE ABSENCE IS NOW CORRECT WHERE IT
          // WOULD PREVIOUSLY HAVE BEEN A GAP. What runs here is a platform method with
          // an explicit receiver, so no widget-authored code is on this path and a
          // throw from it is a harness or platform fault. Attributing that to the
          // widget through `widgetProbeThrew` would be a `fail` it did not earn; the
          // catch-all reports it as `probeError`, which is `cantTell`, and that is the
          // disposition this file gives every other read the widget did not author.
          const contains = pristineContains();
          if (contains === null) return { probeError: CONTAINS_UNAVAILABLE };
          const focusIsInside =
            afterInOwnTree === element ||
            (afterInOwnTree !== null && contains.call(element, afterInOwnTree));

          // THE ONE READ NO VERDICT DEPENDS ON, AND IT GETS A DIFFERENT TREATMENT
          // ON PURPOSE. This decorates the pass detail and nothing branches on it,
          // so a widget whose focus contract is honoured must not be failed because
          // this could not be read — that would make the attribution fix a blunt
          // instrument. It degrades instead. TWO FACTS MUST NOT COLLAPSE INTO ONE
          // VALUE: `null` already means "this element has no shadow root", and a
          // reader of a pass detail who cannot tell that apart from "the read threw"
          // has been told something false, so the failed read gets its own boolean.
          let activeInShadowRoot = null;
          let activeInShadowRootUnreadable = false;
          try {
            activeInShadowRoot = element.shadowRoot
              ? element.shadowRoot.activeElement !== null
              : null;
          } catch {
            activeInShadowRoot = null;
            activeInShadowRootUnreadable = true;
          }

          return {
            type: typeof returned,
            isThenable,
            returned: typeof returned === 'boolean' ? returned : null,
            arity,
            focusIsInside,
            focusMoved: before !== after,
            activeInShadowRoot,
            activeInShadowRootUnreadable,
          };
        }

        if (probe === 'focusDeclines') {
          // TAKEN BEFORE THE ELEMENT IS TOUCHED, because it is what the touch is
          // checked with. Same reference, same reason, and the same failure
          // disposition as the FOCUS-005 read above: this probe and that one asked
          // the same containment question through the same widget-controlled
          // dispatch, and they are fixed together because they were one defect.
          const contains = pristineContains();
          if (contains === null) return { probeError: CONTAINS_UNAVAILABLE };

          // NARROWLY GUARDED AND ATTRIBUTED TO THE WIDGET, WHICH REVERSES WHAT THIS
          // LINE USED TO CLAIM. The comment here read "`remove()` is a platform
          // call, so a throw from it is a probe failure" — and it was false.
          // `remove()` is a method on `Element.prototype`, and `element` is an
          // instance of the widget's own `WidgetClass`, so the lookup goes through
          // the widget's prototype chain first exactly as `shadowRoot` and
          // `contains` do. A widget whose `remove()` throws had made this
          // assertion's precondition unobtainable by its own action and was
          // rewarded with `probeError` -> `cantTell` — the CR-03 disposition this
          // file rejected seventy lines above: the party being graded does not get
          // to choose the grade.
          try {
            element.remove();
          } catch (error) {
            return {
              widgetProbeThrew: {
                property: 'remove',
                threw: `calling it threw: ${describe(error)}`,
              },
            };
          }

          // THE PRECONDITION, CHECKED RATHER THAN ASSUMED, AND ITS ABSENCE WAS THE
          // BLOCKER (review CR-01). Nothing in this probe or in
          // `assertFocusDeclines` ever confirmed that the call above disconnected
          // anything. `remove` is shadowed by any class declaring a method of that
          // name, and a tag-list widget exposing `remove(id)` for its own items is
          // an ordinary API whose collision with `ChildNode.remove` is an accident
          // rather than a design. Under the old probe that widget's `remove()` ran,
          // removed nothing, and FOCUS-002 was then graded against a CONNECTED
          // element while the result file carried "Only the disconnected case is
          // inducible from outside the widget" as the detail of a `pass`. That is
          // CONFORM-007 in so many words, on §7.1's tier 2 rather than tier 3: the
          // widget targets nothing, detects nothing, and reads no property of the
          // harness.
          //
          // ASKED OF THE DOCUMENT RATHER THAN OF THE MOUNT POINT, because the
          // document is the question FOCUS-002 asks — its fourth enumerated case is
          // "not connected to the document", and a `remove()` that detached the
          // element from the mount point and reattached it elsewhere in the page
          // would satisfy a mount-scoped check while leaving the element connected.
          // Through `Node.prototype`'s `isConnected` getter rather than
          // `document.contains`: the widget sits inside a shadow root (MODULE-030),
          // which `contains` does not cross, and the platform getter is not reachable
          // from the widget's prototype chain.
          if (isConnectedGetter === undefined) return { probeError: CONTAINS_UNAVAILABLE };
          if (isConnectedGetter.call(element)) {
            return {
              widgetProbeThrew: {
                property: 'remove',
                threw:
                  'calling it left the element connected to the document, so the disconnected ' +
                  'case FOCUS-002 enumerates was never entered and nothing about it was ' +
                  'observed',
              },
            };
          }

          const before = deepActive();
          let returned;
          try {
            returned = element.focus();
          } catch (error) {
            return { focusThrew: describe(error) };
          }
          const after = deepActive();
          return {
            type: typeof returned,
            returned: typeof returned === 'boolean' ? returned : null,
            focusMoved: before !== after,
          };
        }

        // A harness fault of the same class as anything else the catch-all sees:
        // nothing about the widget was observed, and the widget is not at fault.
        return { probeError: `unknown probe "${probe}"` };
      } catch (error) {
        return { probeError: describe(error) };
      }
    },
    {
      url: widgetUrl,
      registerModule: REGISTER_MODULE,
      hostModule: MINIMAL_HOST_MODULE,
      probe: probeName,
    },
  );

  // A rejection at the page boundary is folded into `probeError`, which every caller
  // already maps to `cantTell`. It belongs there and not in `widgetProbeThrew`: what
  // reaches here is the page having gone away or an evaluation that never completed,
  // and the widget authored neither.
  if (evaluated.harnessError) {
    return { probeError: `${evaluated.harnessError} (the page-side evaluation never completed)` };
  }
  return evaluated.value;
}

// Covers: MODULE-020
//
// An open shadow root is not an encapsulation preference. axe-core cannot traverse
// a closed root at all — not "with difficulty", at all — so a widget with a closed
// root does not fail the automated accessibility tier; it makes that tier
// structurally impossible to run, and an accessibility claim about it rests on
// nothing. Accessibility conformance is a gate rather than a grade, so an
// untestable widget is a non-conformant one, and saying so as a structural
// requirement is cheaper than discovering it as an unexplained empty result.
/**
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} widgetUrl
 * @returns {Promise<object>}
 */
export async function assertOpenShadowRoot(context, widgetUrl) {
  const id = 'MODULE-020';
  return withHarnessPage(context, id, async (page) => {
    const probe = await withMountedWidget(page, widgetUrl, 'shadowRoot');
    if (probe.mountError)
      return cantTell(id, `the widget could not be mounted: ${probe.mountError}`);
    if (probe.widgetProbeThrew) {
      // CHECKED BEFORE `probeError`, AND A `fail` RATHER THAN A `cantTell`. The
      // argument in full, because this branch is the one a later reader will be
      // tempted to soften back into "the suite could not see":
      //
      // MODULE-020 requires the element to attach its shadow root with mode open.
      // An open root is BY DEFINITION the one reachable through the element's own
      // `shadowRoot` property, and a property that throws is not that. The suite
      // cannot distinguish a widget deliberately concealing a closed root from one
      // whose accessor is merely broken, and it does not need to: neither can be
      // traversed by the accessibility tooling the automated tier is built on,
      // which is the consequence MODULE-020 exists to prevent.
      //
      // Reporting `cantTell` here would let the party being graded choose its own
      // grade — a widget could convert an observable violation into an
      // unobservable one by making its own accessor throw — and a run that does so
      // exits 0 on the tier this project names a procurement gate. That is CR-03,
      // reproduced live by the phase-01 verification of 2026-08-13.
      //
      // THE SAME BRANCH NOW ALSO CATCHES THE OTHER HALF OF THAT EVASION: a getter
      // that returns quietly rather than throwing. CR-05 recorded a widget with a
      // genuinely closed root whose own `shadowRoot` getter answered with a plain
      // object; the verdict was a truthiness test, so it passed and the run exited 0.
      // CONFORM-007 forbids `pass` for a requirement whose observation the artefact
      // disturbed, and answering a verdict-bearing read with something that is not
      // what it claims to be is disturbing it.
      return fail(
        id,
        `this element's own ${probe.widgetProbeThrew.property} property yielded nothing a ` +
          `verdict can honestly be derived from — ${probe.widgetProbeThrew.threw}. ` +
          'MODULE-020 requires the element to attach its shadow root with ' +
          "attachShadow({ mode: 'open' }), and an open root is the one reachable through the " +
          "element's own shadowRoot property. A property that throws is not that, and neither " +
          'is one that answers with something which is not an open shadow root belonging to ' +
          'this element. A root the suite cannot reach cannot be traversed by the ' +
          'accessibility tooling the automated tier is built on, whether it is closed or ' +
          'merely concealed, and that is the consequence this requirement exists to prevent. ' +
          'The widget authored this accessor, so this is a violation it caused and not a ' +
          'property the suite failed to observe.',
      );
    }
    if (probe.probeError) {
      // Not a pass, and the distinction is the point of having three outcomes: the
      // probe never got to read the root, so nothing about how the root was attached
      // was observed. An assertion that reported `pass` here would get greener as it
      // got less able to see. Unchanged by the CR-03 fix and deliberately so: what
      // reaches here is the harness's own machinery, which the widget did not
      // author, and a fail the widget did not earn is as corrosive to a conformance
      // claim as a pass it did not earn.
      return cantTell(
        id,
        'the widget mounted, but reading its shadow root threw, so how the root was attached ' +
          `was never observed: ${probe.probeError}`,
      );
    }

    if (probe.hasShadowRoot) return pass(id);

    if (probe.renderedIntoLightDom) {
      return cantTell(
        id,
        'this element has no shadow root and rendered into light DOM instead. MODULE-020 ' +
          'governs how a shadow root is attached, not whether one is; a widget that attaches ' +
          'none is outside what this assertion can judge.',
      );
    }

    return fail(
      id,
      'the element exposes no shadow root after rendering, which is what a closed root looks ' +
        'like from outside. A closed root cannot be traversed by the accessibility tooling ' +
        'the conformance suite is built on, so the automated tier cannot run against it. Use ' +
        "attachShadow({ mode: 'open' }).",
    );
  });
}

// Covers: MODULE-030
//
// A host may place every widget inside a shadow root of its own, and the reference
// viewer does. A widget that finds itself through the document works in a light tree
// and silently fails there. So the same widget is mounted twice on one page — once in a
// light-tree container, once inside a shadow root the widget does not own, each with a
// minimal host listening beside it — and the two are compared. The requirement is that
// the second behaves exactly as the first, so the verdict is a comparison: whether each
// rendered, and whether each found its host.
//
// A widget that renders nothing even in the light tree gives nothing to compare, and
// that is `cantTell`, not a pass.
/**
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} widgetUrl
 * @returns {Promise<object>}
 */
export async function assertWorksInForeignShadowRoot(context, widgetUrl) {
  const id = 'MODULE-030';
  return withHarnessPage(context, id, async (page) => {
    const evaluated = await evaluateGuarded(
      page,
      async ({ url, registerModule, hostModule }) => {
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
            // Coercion threw too.
          }
          return 'a thrown value whose own description could not be read';
        };

        try {
          const { resolveElement } = await import(registerModule);
          const { createMinimalHost } = await import(hostModule);

          // The harness's foreign shadow root, and a light-tree container beside it.
          const shadowMount = window.__webnubs.mount;
          const shadowRootNode = shadowMount.getRootNode();
          if (!(shadowRootNode instanceof window.__webnubs.pristine.ShadowRoot)) {
            return { probeError: 'the harness mount is not inside a shadow root' };
          }
          const lightMount = document.createElement('div');
          document.body.append(lightMount);

          // ONE HOST PER PLACE, each listening at its own mount, so each widget's
          // discovery is answered by the host beside it and recorded there.
          const lightHost = createMinimalHost();
          const shadowHost = createMinimalHost();
          lightHost.attach(lightMount);
          shadowHost.attach(shadowMount);

          let lightElement;
          let shadowElement;
          try {
            const tagName = await resolveElement(url);
            lightElement = lightHost.mount(tagName, lightMount);
            shadowElement = shadowHost.mount(tagName, shadowMount);
          } catch (error) {
            return { mountError: describe(error) };
          }

          // Let both render: every update the widgets schedule, and a few frames.
          for (let turn = 0; turn < 5; turn += 1) {
            await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
            for (const element of [lightElement, shadowElement]) {
              try {
                if (element.updateComplete) await element.updateComplete;
              } catch {
                // A rejected update is observed below as whatever rendered.
              }
            }
          }

          // Through the platform's own getters, never through the element's properties,
          // so a widget cannot answer for itself what it rendered.
          const shadowRootOf = Object.getOwnPropertyDescriptor(Element.prototype, 'shadowRoot')?.get;

          const textOf = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent')?.get;
          const querySelectorAll = Element.prototype.querySelectorAll;
          const fragmentQuery = DocumentFragment.prototype.querySelectorAll;

          /**
           * What a mounted element rendered: how many elements, and what text, through its
           * own open shadow root and every open root nested in it. WHAT, not WHETHER: Lit
           * leaves template markers in a root that rendered nothing, so "has any child" is
           * true for every Lit widget and could never fail one.
           */
          const rendered = (element) => {
            let elements = 0;
            let text = '';
            const visit = (root, query) => {
              for (const node of query.call(root, '*')) {
                elements += 1;
                const inner = shadowRootOf?.call(node) ?? null;
                if (inner) visit(inner, fragmentQuery);
              }
              text += ` ${textOf?.call(root) ?? ''}`;
            };
            const own = shadowRootOf?.call(element) ?? null;
            if (own) visit(own, fragmentQuery);
            else visit(element, querySelectorAll);
            return { elements, text: text.replace(/\s+/g, ' ').trim() };
          };
          const discovered = (host, element) =>
            host.records.discoveries.some((entry) => entry.target === element && entry.answered);

          const result = {
            light: { rendered: rendered(lightElement), discovered: discovered(lightHost, lightElement) },
            shadow: { rendered: rendered(shadowElement), discovered: discovered(shadowHost, shadowElement) },
          };
          lightMount.remove();
          return result;
        } catch (error) {
          return { probeError: describe(error) };
        }
      },
      { url: widgetUrl, registerModule: REGISTER_MODULE, hostModule: MINIMAL_HOST_MODULE },
    );

    if (evaluated.harnessError) {
      return cantTell(id, `the page-side evaluation never completed: ${evaluated.harnessError}`);
    }
    const probe = evaluated.value;
    if (probe.mountError) return cantTell(id, `the widget could not be mounted: ${probe.mountError}`);
    if (probe.probeError) {
      return cantTell(id, `the probe could not observe the widget: ${probe.probeError}`);
    }

    const detail = { light: probe.light, shadow: probe.shadow };
    if (probe.light.rendered.elements === 0) {
      return cantTell(id, {
        ...detail,
        reason:
          'the widget rendered no element even in a light-tree container, so there is nothing ' +
          'to compare the foreign shadow root against.',
      });
    }

    // Both copies got identical inputs from identical hosts, so a working widget renders
    // the same thing in both places and finds its host from both.
    const differences = [];
    const { light, shadow } = probe;
    if (shadow.rendered.elements !== light.rendered.elements) {
      differences.push(
        `it rendered ${shadow.rendered.elements} element(s) there against ${light.rendered.elements} in a light tree`,
      );
    }
    if (shadow.rendered.text !== light.rendered.text) {
      differences.push('its rendered text differed from the light-tree copy');
    }
    if (shadow.discovered !== light.discovered) {
      differences.push(
        shadow.discovered
          ? 'it found its host there but not in a light tree'
          : 'it never found its host there, though it did in a light tree',
      );
    }
    if (differences.length === 0) return pass(id, detail);

    return fail(id, {
      ...detail,
      reason:
        `inside a shadow root it does not own, the widget behaved differently: ${differences.join('; ')}. ` +
        'MODULE-030 requires a widget to work there exactly as in a light tree. The usual cause ' +
        'is a widget finding itself or its parts through the document — document.querySelector, ' +
        'document.activeElement or document.elementFromPoint — which cannot see into a shadow ' +
        'root. Use the element itself and its own root instead.',
    });
  });
}

// Covers: FOCUS-001, FOCUS-005
//
// A container moves focus into a widget in response to a keystroke, which means it
// has one synchronous opportunity: once the keydown is handled, the browser may
// have moved focus elsewhere, and a focus change after that is a jump the learner
// did not ask for. That constraint fixes the signature — no arguments, synchronous,
// boolean.
//
// A promise-returning focus lets a widget finish an animation before answering
// truthfully, and it is rejected: it moves the handoff across a microtask, and a
// focus handoff that crosses a microtask is a documented source of focus-loss bugs.
// A void focus is the one-shot break the return value exists to avoid.
//
// FOCUS-005 is checked in the same call because a return value is only worth having
// if it is honest. A `true` after moving focus somewhere else — or after moving
// nothing — makes a container stop searching and leaves the learner's focus wherever
// it happened to be.
/**
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} widgetUrl
 * @returns {Promise<object>}
 */
export async function assertFocusContract(context, widgetUrl) {
  const id = 'FOCUS-001';
  return withHarnessPage(context, id, async (page) => {
    const probe = await withMountedWidget(page, widgetUrl, 'focusContract');
    if (probe.mountError)
      return cantTell(id, `the widget could not be mounted: ${probe.mountError}`);
    if (probe.focusThrew) {
      return fail(
        id,
        `focus threw: ${probe.focusThrew}. This is a violation rather than something that ` +
          'could not be observed. FOCUS-001 requires a method that takes no arguments and ' +
          'returns a boolean synchronously, and a method that throws returns nothing at all: ' +
          'a container calling it on a keystroke gets an exception where it needed a yes or ' +
          'no, which is the same one-shot break the boolean return exists to prevent.',
      );
    }
    if (probe.widgetProbeThrew) {
      // Checked before `probeError`, and a `fail` for the same reason
      // `assertOpenShadowRoot`'s branch is: FOCUS-001's verdict is derived from
      // this read, and the widget authored the property that threw.
      return fail(
        id,
        `reading this element's own ${probe.widgetProbeThrew.property} property threw: ` +
          `${probe.widgetProbeThrew.threw}. FOCUS-001's verdict is derived from that read — ` +
          'the contract is a method taking no arguments that returns true if and only if the ' +
          'call moved focus into the widget, and neither half of that can be judged without ' +
          'it. A widget whose own accessor throws has made its own contract unobservable by ' +
          'its own action, and is not exonerated by that: an outcome that does not fail the ' +
          'run must not be purchasable by the party being graded.',
      );
    }
    if (probe.probeError) {
      // Unchanged, and still `cantTell`. What reaches here is the harness's own
      // machinery — the widget did not author it, and accusing a widget of a
      // harness fault is the mirror-image defect of exonerating it for its own.
      return cantTell(
        id,
        `the widget mounted, but the focus probe itself threw, so the contract was never ` +
          `exercised: ${probe.probeError}`,
      );
    }

    if (probe.isThenable) {
      return fail(
        id,
        'focus returned a thenable. The method must return synchronously: a caller acting on ' +
          'a keystroke cannot await an answer, because by the time the microtask runs the ' +
          'keydown has been handled and moving focus is a jump the learner did not ask for.',
      );
    }
    if (probe.type !== 'boolean') {
      return fail(
        id,
        `focus returned ${probe.type}, not a boolean. A method returning nothing is the ` +
          'one-shot break this return value exists to avoid — it cannot be added later ' +
          'without changing a contract third parties have already implemented.',
      );
    }
    if (probe.arity !== 0) {
      return fail(
        id,
        `focus declares ${probe.arity} parameter${probe.arity === 1 ? '' : 's'}; the contract ` +
          'is a method that takes no arguments.',
      );
    }

    if (probe.returned === true && !probe.focusIsInside) {
      return fail(
        'FOCUS-005',
        'focus returned true, but the element that now holds focus is not inside the widget. ' +
          'A container that believes a false true stops searching, and the learner is left ' +
          'with focus wherever it happened to be.',
      );
    }

    if (probe.returned === false) {
      if (probe.focusMoved) {
        // WHY THIS BRANCH IS KEYED TO FOCUS-001 AND MUST NOT BE KEYED BACK TO
        // FOCUS-002, WHICH IT WAS UNTIL THE PHASE-01 VERIFICATION OF 2026-08-13
        // (review finding CR-01). Three facts, and they are separable:
        //
        //   1. FOCUS-002 governs four enumerated decline cases — no focusable
        //      content, a collapsed or hidden region, not yet hydrated, not
        //      connected. A widget reaching this branch is connected, hydrated,
        //      and visible, so it is in none of them. The identifier is the join
        //      key to the specification, so the old key sent a developer to a
        //      paragraph that did not govern their defect.
        //   2. FOCUS-002 is owned by `assertFocusDeclines`, which always emits
        //      it. `runProtocolSuite` runs both focus assertions in one array, so
        //      two results keyed alike reached `mergeAcrossEngines` in one run.
        //   3. That merge overwrote by identifier. The `fail` this branch
        //      produced was replaced by the later `pass`, the results file
        //      recorded only `FOCUS-002: pass`, and the run exited 0.
        //
        // Exclusive ownership is now checked from source by the identifier-map
        // test in tests/protocol.spec.js, and a collision is a thrown error in
        // the merge. Restoring the old key as a tidy-up would fail both.
        return fail(
          id,
          'focus moved focus into the widget and returned false. FOCUS-001 makes the return ' +
            'value a biconditional — true if and only if the call moved focus into the widget ' +
            '— so these two facts cannot both be reported by a conformant widget. A container ' +
            'that believes the false moves on to the next candidate while the learner’s ' +
            'focus has already been taken, which is the failure the boolean return exists to ' +
            'prevent.',
        );
      }
      return pass(id, 'focus returned false without moving focus, which is a conformant decline.');
    }

    return pass(id, {
      returned: probe.returned,
      focusInsideWidget: probe.focusIsInside,
      // A decoration, not a verdict. The marker travels with it because `null`
      // already means "this element has no shadow root" and a reader who cannot
      // tell that apart from "the read threw" has been told something false.
      activeInShadowRoot: probe.activeInShadowRoot,
      activeInShadowRootUnreadable: probe.activeInShadowRootUnreadable,
    });
  });
}

// Covers: FOCUS-002
//
// Four cases are enumerated: no focusable content, a collapsed or hidden region,
// not yet hydrated, and not connected to the document. Only the fourth can be
// induced from outside an arbitrary widget, and this assertion says so in its
// detail rather than reporting a pass that reads as though all four had been
// checked.
//
// The fourth is the one a caller reaches by holding a reference across a re-render,
// and the specification enumerates it because the plausible alternative reading is
// that a disconnected element should focus itself in anticipation of reinsertion.
// It should not: focus on a disconnected element goes nowhere the learner can see,
// and a widget returning true would have told the caller a lie the caller cannot
// check cheaply.
/**
 * @param {import('@playwright/test').BrowserContext} context
 * @param {string} widgetUrl
 * @returns {Promise<object>}
 */
export async function assertFocusDeclines(context, widgetUrl) {
  const id = 'FOCUS-002';
  const scope =
    'Only the disconnected case is inducible from outside the widget; the other three ' +
    'enumerated cases were not exercised by this run.';

  return withHarnessPage(context, id, async (page) => {
    const probe = await withMountedWidget(page, widgetUrl, 'focusDeclines');
    if (probe.mountError)
      return cantTell(id, `the widget could not be mounted: ${probe.mountError}`);
    if (probe.focusThrew) {
      return fail(
        id,
        `focus threw on an element that is not connected to the document: ${probe.focusThrew}. ` +
          'A disconnected widget is required to decline — return false, move nothing — and ' +
          'throwing is not a decline: a caller cannot distinguish it from a broken host, and ' +
          'the disconnected case is the one FOCUS-002 exists to pin down. ' +
          scope,
      );
    }
    if (probe.widgetProbeThrew) {
      // THIS BRANCH REPLACES A COMMENT THAT CERTIFIED ITS OWN ABSENCE, AND THE
      // COMMENT IS WHY THE GAP SURVIVED SIX ROUNDS. It read: no `widgetProbeThrew`
      // branch here, because "`remove()` and the document's active-element reads
      // are platform calls the widget did not author", so the probe cannot produce
      // the field and a branch on it would be a dead branch. Every clause after the
      // first depended on the first, and the first was wrong. `remove()` is a
      // method on `Element.prototype`; `element` is an instance of the widget's own
      // class; the lookup goes through the widget's prototype chain first. A
      // comment that certifies a property is load-bearing in this file, and this
      // one certified a hole.
      //
      // `fail` RATHER THAN `cantTell`, ON `assertOpenShadowRoot`'S REASONING
      // UNCHANGED. FOCUS-002's entire subject is the disconnected case, and the
      // only way this assertion can reach it is by asking the element to remove
      // itself. A widget whose `remove()` throws, or whose `remove()` returns
      // having disconnected nothing, has made this requirement unobservable by its
      // own action — and an outcome that does not fail the run must not be
      // purchasable by the party being graded. The alternative was watched: the
      // returning case produced `pass` with a detail asserting the disconnected
      // case had been exercised, and the throwing case produced `cantTell`, so the
      // widget chose between two grades it had not earned.
      //
      // NOT A VIOLATION OF ANY REQUIREMENT ABOUT `remove` — there is none, and the
      // message says so. What is reported is that FOCUS-002 could not be observed
      // and that the widget's own method is why, which is the distinction
      // CONFORM-008 draws and the reason this message names the method rather than
      // the requirement.
      return fail(
        id,
        `this element's own remove method yielded nothing this requirement can be observed ` +
          `through — ${probe.widgetProbeThrew.threw}. FOCUS-002 governs a widget that is not ` +
          'connected to the document, and asking the element to remove itself is the only way ' +
          'that case can be induced from outside an arbitrary widget. No requirement here ' +
          'forbids declaring a method called remove — a list widget with its own remove(id) is ' +
          'an ordinary design — but a suite cannot grade a case it was prevented from ' +
          'entering, and reporting the disconnected case as passed would be reporting an ' +
          'observation that never happened. A widget that makes its own conformance ' +
          'unobservable by its own action is not exonerated by that. ' +
          scope,
      );
    }
    if (probe.probeError) {
      return cantTell(
        id,
        `the widget mounted, but the decline probe itself threw, so the disconnected case was ` +
          `never exercised: ${probe.probeError}`,
      );
    }

    if (probe.type !== 'boolean') {
      return fail(id, `a disconnected widget's focus returned ${probe.type}, not a boolean.`);
    }
    if (probe.returned !== false) {
      return fail(
        id,
        'focus returned true on an element that is not connected to the document. A ' +
          'disconnected widget is inert in both directions — it neither reports nor accepts ' +
          `focus. ${scope}`,
      );
    }
    if (probe.focusMoved) {
      return fail(
        id,
        `focus returned false from a disconnected element but moved focus anyway. ${scope}`,
      );
    }

    return pass(id, scope);
  });
}
