// The channel's vocabulary. Seven constants, no behaviour, no dependencies.
//
// This file is the one place the strings and numbers that cross the host
// boundary are written down: the discovery event type (CHANNEL-001), the
// protocol revision this substrate implements (CHANNEL-003), the services a
// widget may declare (CHANNEL-008), the default call deadline (CHANNEL-014),
// the failure codes a service call can resolve with (CHANNEL-016), the
// reference transport's frame kinds (CHANNEL-019), and the page-level attribute
// that says a host was expected on this page (D-15).
//
// What it deliberately is not: a configuration surface. Nothing here reads an
// environment, takes an override, or is computed. A value that can be different
// on two machines is a value two implementations can disagree about while both
// pass their own tests, and every constant below is one both ends of a
// connection have to spell identically for anything to work at all.
//
// THESE SETS ARE CLOSED. ADDING A MEMBER TO `DECLARABLE`, `FAILURE_CODES`, OR
// `FRAME_KINDS` IS A SPECIFICATION MINOR AND NOT AN EDIT TO THIS FILE. They are
// frozen so that the edit fails at the point it is attempted rather than at the
// point a host and a widget turn out to disagree about what is legal. The
// concrete failure this prevents: a name added here and nowhere else is a name
// a widget can declare, a host has never heard of, and no test covers — it
// resolves to `undefined` at the call site and reads as a widget bug.
//
// This module has no imports. Not a sibling, not a platform global. Everything
// downstream in the channel depends on it, so anything it depended on would be
// a dependency of the whole channel.

/**
 * The host-discovery event type (CHANNEL-001).
 *
 * A widget dispatches this composed, bubbling event once and reads the answer
 * back off it synchronously, before dispatch returns. The colon is not
 * decoration: an event name that could collide with a host page's own events is
 * a name a host page can accidentally answer.
 */
export const HOST_EVENT_TYPE = 'webnubs:host';

/**
 * The protocol revision this substrate implements (CHANNEL-003).
 *
 * ONE VERSION LINE, AND IT IS THE SPECIFICATION'S. This string moves when the
 * specification's revision moves and with nothing else — not with this
 * package's semver, not with a bug fix, not with a refactor. A second version
 * line for the channel would mean "conformant to 0.4" named two different
 * things depending on which document a reader had open.
 *
 * It reads `0.10.0-draft` because that is what `spec/README.md` and every
 * `spec/protocol/*.md` carry. It drifted one minor behind them twice, which is the
 * exact defect the paragraph above describes, and nothing failed either time;
 * `test/protocol-revision.test.js` now ties it to `spec/README.md`. Moving it is not a compatibility event:
 * CHANNEL-004 makes a host compatible when its minor is greater than or equal to
 * the widget's, so a widget built against the previous draft minor still
 * connects to a host announcing this one.
 *
 * DO NOT BUMP THE SAME LITERAL WHERE IT APPEARS IN A CONFORMANCE FIXTURE. There
 * it records the revision a fixture widget was written against — a fact about
 * the past, and the input that makes the older-widget-still-connects path
 * testable at all. Bumping the two in step deletes the only case that exercises
 * it.
 */
export const PROTOCOL_REVISION = '0.10.0-draft';

/**
 * The page-level attribute that says a host was expected here (D-15).
 *
 * An embedder that is about to boot a viewer sets this on the page's root
 * element, SYNCHRONOUSLY, before the first thing that can fail. Discovery reads
 * it to tell two absences apart that are otherwise identical from inside a
 * widget: a page that never had a host, and a page whose host was supposed to be
 * there and is not. The first is STANDALONE-005's ordinary contract and stays
 * silent; the second is a page where every write and every telemetry event is
 * being discarded while the page looks healthy, and it says so.
 *
 * AN ATTRIBUTE RATHER THAN A PROPERTY, AND THAT IS THE POINT RATHER THAN A
 * STYLE. This is a diagnostic whose whole job is to be findable by the person
 * looking for it; an attribute shows up in developer tools next to the element
 * carrying it, and a property on some object does not.
 *
 * IT IS NOT A SECURITY CONTROL AND MUST NEVER BE READ AS ONE. Any script on the
 * page can set it or remove it — and a script on the page can already do far
 * worse to a widget than mislead it about whether a host was expected. It buys
 * one thing: a page that is broken says so instead of looking fine.
 *
 * IT IS ALSO NOT A CHANNEL. One attribute with one meaning. It must not grow
 * into a context object, a configuration surface, or a second handshake beside
 * the plain-event one — that handshake is the whole contract, and a second one
 * is two things to keep in step for as long as this protocol exists.
 *
 * NOT A MEMBER OF ANY OF THE THREE FROZEN SETS ABOVE, so no specification minor
 * is involved in its arrival. It names a page-level convention between an
 * embedder and a widget, not a value that crosses the service boundary.
 *
 * The writer's copy of this string lives in `packages/viewer/src/marker.js`.
 * That duplication is deliberate; see that file's header for what keeps the two
 * in step.
 */
export const HOST_EXPECTED_ATTRIBUTE = 'data-webnubs-host-expected';

/**
 * The services a widget may declare, and therefore may call (CHANNEL-008).
 *
 * Four rather than six, and the two absences are the interesting part. The
 * closed service surface has six members; the other two are host-initiated.
 * Preference push is received, not called, so there is nothing for a widget to
 * declare. `focus()` is mandatory on every widget under FOCUS-001, so it is
 * neither declinable by a widget nor refusable by a host. What is left is
 * exactly the widget-to-host direction, which is what makes a capability
 * declaration mean one thing: what this widget calls.
 *
 * Order is significant and is the order of a grant's own keys. A test asserts
 * that, so a reordering here is a failing test rather than a surprise in a
 * debugger.
 */
export const DECLARABLE = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

/**
 * The complete set of failure codes a service call can resolve with
 * (CHANNEL-016).
 *
 * - `timeout` — no response arrived before the call's deadline elapsed.
 * - `aborted` — the caller's `AbortSignal` fired before a response arrived.
 * - `refused` — the host declined the call; a capability it was never granted
 *   is the case this exists for.
 * - `transport` — the connection to the host failed or went away mid-call.
 * - `payload` — the argument or the response could not cross the transport.
 * - `budget` — the host declined the write because committing it in full would
 *   exceed the capacity of the store the state is written to (STATE-014).
 *
 * Closed for the same reason the telemetry verb set is closed: a code is a
 * value a consumer branches on, and a vocabulary anyone may extend is a
 * vocabulary no consumer can exhaustively handle. A condition that does not fit
 * one of the six is a condition the specification has not described yet, and
 * describing it is the work — inventing a seventh string here is not.
 *
 * `budget` arrived through that ceremony rather than around it: CHANNEL-016 was
 * amended to a six-member set in `spec/protocol/10-host-channel.md` first, and
 * this line follows it. It is emphatically not a reuse of `refused`. `refused`
 * means the widget named a service it never declared — permanent, and the only
 * correct response is to stop calling. `budget` means the write was permitted,
 * well-formed, and too large. One code for both facts forces a widget to either
 * retry a permanently-refused call forever or abandon a write it could have made
 * fit, which is the decision STATE-014 exists to leave with it.
 */
export const FAILURE_CODES = Object.freeze([
  'timeout',
  'aborted',
  'refused',
  'transport',
  'payload',
  'budget',
]);

/**
 * The reference transport's frame kinds (CHANNEL-019).
 *
 * DELIBERATELY NOT NORMATIVE. This framing is how this implementation's port
 * transport happens to speak; it is a reference-implementation detail and must
 * never be required of a widget author. Specifying it would make it a permanent
 * public contract and would put the whole of it on the vanilla implementer this
 * project exists to serve, who by construction speaks only the direct-call
 * contract and never sees a frame at all.
 */
export const FRAME_KINDS = Object.freeze(['call', 'response', 'cancel', 'push']);

/**
 * The default deadline for one request/response service call, in milliseconds
 * (CHANNEL-014).
 *
 * The digit is not the decision. What is decided is that the deadline is owned
 * by the client and is overridable per call: a caller that knows its own
 * embedding can say so, and a host cannot impose a wait a widget did not agree
 * to. Five seconds is far past any real answer and far short of a learner
 * deciding the page is broken.
 */
export const DEFAULT_TIMEOUT_MS = 5_000;
