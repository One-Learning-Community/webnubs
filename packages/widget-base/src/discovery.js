// Discovery: one event out, one of four answers back, all of it before the dispatch
// returns.
//
// STANDALONE-003 requires a widget to dispatch a composed, bubbling discovery event and
// STANDALONE-004 requires a host to answer it during that dispatch. CHANNEL-001 names
// the event and CHANNEL-002 says what an answer consists of. This file is the widget's
// half of that exchange, and it is deliberately small enough to be reimplemented from
// the specification in a dozen lines — a vanilla widget that never imports this package
// must be able to write the same thing, or the whole substrate has quietly become
// mandatory.
//
// EVERYTHING AFTER THE DISPATCH IS STILL SYNCHRONOUS, AND THAT IS THE ENTIRE MECHANISM
// RATHER THAN AN IMPLEMENTATION DETAIL. `dispatchEvent` runs its listeners and returns;
// a host that mutated the detail has already done so. So "no host is present" and "a
// host is present and unusable" are both decided with no timer, no deadline, and no
// guess — which is the property the split handshake of CHANNEL-002 exists to buy. A
// widget that had to wait could not tell an absent host from a slow one, and would have
// to pick a number that is wrong on somebody's machine.
//
// This module imports `./codes.js` and `./version.js`.

import { HOST_EVENT_TYPE, HOST_EXPECTED_ATTRIBUTE, PROTOCOL_REVISION } from './codes.js';
import { isCompatible } from './version.js';

/**
 * Whether the page this element belongs to said a host was expected on it (D-15).
 *
 * READ FROM THE ELEMENT'S OWN `ownerDocument`, NEVER FROM A GLOBAL, AND THE REASON IS
 * TWOFOLD. The main entry of this package reaches for no global at all — not a platform
 * one, not a bare specifier — and `test/no-lit-in-main.test.js` walks its graph to keep
 * that true; a global reached from here would be the first exception, added quietly, for
 * a diagnostic. It is also what makes the deferred isolation tier correct rather than
 * subtly wrong: `ownerDocument` for an element inside a frame is the FRAME's, which is
 * where the marker has to have been re-planted, exactly as import-map integrity has to be
 * re-declared across that same boundary. That re-planting is a known constraint on that
 * tier and is not work for this phase — recorded here so it is a constraint somebody
 * already found rather than a bug somebody will.
 *
 * An `EventTarget` that is not an element has no `ownerDocument`, which reads as "no
 * marker" and lands on the bare-page path. That is the right answer and not a fallback:
 * an object with no page cannot be on a page that expected a host.
 *
 * @param {EventTarget} element
 * @returns {boolean}
 */
function hostWasExpected(element) {
  const root = /** @type {{ownerDocument?: {documentElement?: Element}}} */ (element).ownerDocument
    ?.documentElement;

  return root?.hasAttribute?.(HOST_EXPECTED_ATTRIBUTE) === true;
}

/**
 * Dispatch the discovery event and read the answer back off it.
 *
 * Runs once per element, at first connection, and its outcome is final for the life of
 * the element (CHANNEL-006). This function does not enforce that — `connectHost` in
 * `./index.js` owns the memoisation, because "once per element" is a property of the
 * element and this function does not have one to hang state on. What makes the
 * once-only rule safe is the host-side obligation of STANDALONE-011: a host attaches
 * its listener before it registers the element and before it connects the element to
 * the page. The two requirements are meaningless apart, and a host that violates
 * that one turns every widget it connects into a widget with a no-op host.
 *
 * The capability declaration is deliberately not a parameter here. Discovery decides
 * whether there is a host worth talking to; what the widget may ask that host for is
 * `connect`'s business, and passing the declaration through a function that cannot act
 * on it would suggest otherwise.
 *
 * @param {EventTarget} element The widget element. An `EventTarget` rather than an
 *   `HTMLElement` in the type, because that is genuinely all this needs and the wider
 *   claim would be a lie in a test.
 * @param {{revision?: string}} [widget] The revision the widget was written against.
 *   Defaults to this substrate's own, which is what a widget built on this substrate
 *   is by definition written against.
 * @returns {{kind: 'default'} | {kind: 'expected'} | {kind: 'incompatible', hostRevision: unknown, widgetRevision: string} | {kind: 'connect', connect: Function, hostRevision: unknown}}
 */
export function acquireHost(element, { revision = PROTOCOL_REVISION } = {}) {
  // A mutable detail object with `null` sentinels rather than absent keys. That is a
  // decision and not a style: it makes "no host answered" and "a host answered with
  // nothing" one case reached by one check. Optional keys would have permitted a third
  // state — present but `undefined` — that means the same thing, reads differently,
  // and is the sort of distinction two conformant implementations end up on opposite
  // sides of.
  const detail = { version: null, connect: null };

  element.dispatchEvent(
    new CustomEvent(HOST_EVENT_TYPE, {
      detail,
      // Bubbling and composed because the host is outside the widget's shadow root by
      // construction (STANDALONE-003) and may be several ancestors away — a viewer
      // that wraps a page of widgets listens once, at the top, rather than per element.
      //
      // Halting the event once it has been answered is the HOST's obligation, inside
      // its own listener, and it is load-bearing there: without it the outermost host
      // on a page with two would also answer and would overwrite the nearest one's
      // answer. Nearest-host-wins is what makes two hosts on one page work at all. It
      // is not this file's job and must not be done here — a widget that halted its
      // own event would prevent every host except the first from ever seeing it, which
      // is the same bug with the winner chosen the other way round.
      bubbles: true,
      composed: true,
    }),
  );

  // --- everything below this line is still synchronous ---

  if (typeof detail.connect !== 'function') {
    // NOBODY ANSWERED, AND THAT IS TWO DIFFERENT FACTS WEARING ONE SHAPE (D-15). The
    // split is on the marker and on nothing else, because from inside a widget the two
    // pages are otherwise byte-for-byte identical: the event went out, nothing came back.
    if (hostWasExpected(element)) {
      // A host was expected here and none arrived. The page said so before it started
      // the work that could fail, so this is a page whose viewer did not finish booting
      // — a module that 404'd, an integrity refusal, scripts in the wrong order.
      //
      // LOUD, FOR THE REASON THE `incompatible` BRANCH BELOW IS LOUD, AND THE CASE IS
      // WORSE HERE RATHER THAN MILDER. There the substitution is refused because a
      // working host is present on the page; here there is no host at all, so the widget
      // does adopt the no-op — it must, or the learner loses a usable activity on top of
      // losing the recording of it. What it must not do is adopt it *silently*. A widget
      // quietly talking to a no-op on a page that expected a host renders, accepts a
      // learner's answers, and routes every one of them and every telemetry event into
      // nowhere, and nobody notices until a report comes back empty weeks later with no
      // error anywhere to explain it. Refusing visibly beats degrading invisibly; where
      // refusing is not available, saying so beats staying quiet.
      //
      // No revisions are carried. Nothing announced one — that is the whole condition —
      // and inventing a value to fill the shape would put a fact on this object that
      // nobody stated.
      return { kind: 'expected' };
    }

    // Not an error and not a degraded mode. STANDALONE-005 makes this the ordinary
    // contract with a host that performs no effect, and §1 of `04-standalone.md` is
    // explicit that a widget must not branch on it. The caller substitutes the default
    // host and carries on.
    //
    // UNCHANGED, IN BEHAVIOUR AND IN SILENCE, AND KEEPING IT SO IS HALF OF D-15. A
    // genuinely bare page is the deployment `04-standalone.md` exists to guarantee. A
    // diagnostic here — any diagnostic, however gentle — would break the bare-page
    // contract outright, and it would do it on the one deployment nobody is watching.
    return { kind: 'default' };
  }

  if (!isCompatible(detail.version, revision)) {
    // CHANNEL-005: refused, and DELIBERATELY NOT the default host. Substituting the
    // no-op here would be the worst outcome available rather than a graceful one — on
    // a page that has a working host, a widget quietly talking to a no-op renders,
    // accepts a learner's answers, and routes every one of them and every telemetry
    // event into nowhere. Nobody notices until a report comes back empty, weeks later,
    // with no error anywhere to explain it. Refusing visibly beats degrading invisibly.
    //
    // Both revisions are carried out so the notice the caller renders can name both.
    // The host's is passed through exactly as announced, unparsed and unrepaired: it
    // may be malformed, and a malformed revision is precisely the thing the person
    // assembling the page needs to see rather than a tidied version of it.
    return { kind: 'incompatible', hostRevision: detail.version, widgetRevision: revision };
  }

  // The announced revision travels with the connect function rather than being dropped
  // once it has served the comparison. A widget that adopted a host and then could not
  // say which revision it adopted has thrown away the one fact a support conversation
  // starts from, and re-dispatching to ask again is not available — CHANNEL-006 makes
  // this the only discovery this element will ever perform.
  return { kind: 'connect', connect: detail.connect, hostRevision: detail.version };
}
