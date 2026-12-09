// The capability grant: what a widget gets back from `connect()`.
//
// CHANNEL-008 gives a widget a declaration; CHANNEL-010 says what enforcement
// looks like from the widget's side. The answer here is structural rather than
// procedural — the object a widget receives carries only the services it
// declared, and every other declarable name is bound to a function that throws
// naming itself. There is no code path by which an undeclared call reaches a
// service, so there is no check a host implementer can forget to write.
//
// A HOST IMPLEMENTS THIS SAME ATTENUATION INDEPENDENTLY, AND THAT DUPLICATION IS
// DELIBERATE. The conformance suite's hosts write their own copy from the
// published specification text rather than importing this one: a suite that
// imported the reference client could not fail a reference client that was
// wrong. It is also the only enforcement that exists for a widget written
// without this package — a hand-rolled vanilla widget never calls `buildGrant`,
// so the client half protects it not at all and the host's wire-level refusal is
// the whole of its enforcement.
//
// This module imports only `./codes.js`.

import { DECLARABLE } from './codes.js';

/**
 * Build the object a widget calls host services through.
 *
 * The grant is assembled by picking from {@link DECLARABLE} rather than by
 * wrapping `services` in a `Proxy`. A proxy would express the same rule in fewer
 * lines and would cost the thing the rule exists to buy: a trap frame is
 * anonymous in a stack trace and opaque in a debugger, so the refusal a
 * developer actually hits would arrive from nowhere in particular. The set is
 * closed at four, so enumerating it costs nothing and buys a named function at
 * every refusal site. That legibility is what CHANNEL-010 is asking for.
 *
 * Every declared name is validated against the closed set BEFORE it is used to
 * index `services`. The ordering is the security property rather than a
 * stylistic preference: a declaration is data that arrived with the widget, and
 * a string like `constructor` or `__proto__` used as an index resolves to
 * something callable on almost any object. Checking first means such a string
 * never reaches an index operation at all.
 *
 * @param {Record<string, Function>} services Every service the host implements.
 * @param {readonly string[]} [declared] The widget's frozen `capabilities`
 *   export. An absent declaration is an empty declaration — never a full grant.
 * @param {string} widgetName The widget's name, for the refusal message.
 * @returns {Readonly<Record<string, Function>>} A frozen grant whose own keys
 *   are exactly {@link DECLARABLE}, in that order.
 */
export function buildGrant(services, declared, widgetName) {
  const names = declared ?? [];

  for (const name of names) {
    if (!DECLARABLE.includes(name)) {
      throw new Error(
        `${widgetName} declared the host service "${String(name)}", which does not exist. ` +
          `The declarable services are: ${DECLARABLE.join(', ')}. This is a defect in the ` +
          "widget's manifest rather than a runtime condition, so it is refused here rather " +
          'than ignored — a declaration nobody reads is an audit record that lies.',
      );
    }
  }

  const granted = new Set(names);

  /** @type {Record<string, Function>} */
  const grant = {};
  for (const name of DECLARABLE) {
    grant[name] = granted.has(name) ? services[name] : refuse(name, widgetName);
  }

  // Frozen so a widget cannot patch a thrower out of its own grant and then
  // claim conformance.
  //
  // THIS IS AN HONESTY BOUNDARY AND NOT A SECURITY BOUNDARY, AND THE SOURCE SAYS
  // WHICH RATHER THAN LETTING A READER INFER THE STRONGER CLAIM. The widget and
  // this object share a realm and the same privileges: a determined widget can
  // reach the host's services by other routes and reconstruct anything it likes.
  // What the freeze buys is that doing so is a deliberate act rather than an
  // assignment, which is what makes a capability declaration a truthful record
  // of what a widget does. INTEGRITY-011's honesty requirement is why this
  // paragraph exists: calling this freeze a security boundary would be a claim
  // the design cannot keep, and the host's own wire-level refusal is what
  // actually enforces the rule.
  return Object.freeze(grant);
}

/**
 * Build the function bound to an undeclared name.
 *
 * THE ONLY THROW IN THE WHOLE SERVICE SURFACE. CHANNEL-015 makes every genuine
 * failure a resolved `{ok: false, code}`, because a failure is a runtime
 * condition a widget is expected to handle. This is not one: it is a programming
 * mistake, in the widget, discoverable before the widget ever ships, and a
 * mistake that resolved quietly would be a mistake nobody found.
 *
 * IT IS THROWN HERE, IN THE WIDGET'S OWN REALM, RATHER THAN MARSHALLED BACK FROM
 * THE HOST, AND THAT IS FORCED RATHER THAN CHOSEN. Structured clone preserves
 * only `name`, `message` and an implementation-defined `stack` on an `Error`; it
 * drops every own property of a subclass and rebuilds the value with a built-in
 * prototype. A refusal that crossed a transport would therefore arrive with no
 * `code`, the wrong prototype, and a stack from the wrong realm — defeating the
 * one legibility requirement it exists to serve. The host's wire-level refusal
 * is a `{ok: false, code: 'refused'}` response, which is a plain object and
 * clones intact.
 *
 * @param {string} service The undeclared service name.
 * @param {string} widgetName
 * @returns {Function}
 */
function refuse(service, widgetName) {
  // A function declaration rather than an arrow, because the name is the point:
  // the stack frame a developer reads says `refused` rather than `<anonymous>`.
  return function refused() {
    throw new Error(
      `${widgetName} called the host service "${service}", which it did not declare. ` +
        `Add "${service}" to the module's \`capabilities\` export and reinstall the widget:\n` +
        `  export const capabilities = Object.freeze([..., '${service}']);`,
    );
  };
}
