// The revision check: one comparison, made before a widget adopts a host.
//
// CHANNEL-003 says the announced version is the protocol specification's
// revision — one version line, not a second one invented for the channel.
// CHANNEL-004 says what is done with it: the majors must match and the host's
// minor must be at least the widget's, or the host is refused.
//
// The failure this prevents is quiet rather than loud. A widget written against
// a revision that has a service the host does not implement does not crash on
// adoption; it connects, renders, and then calls into nothing — the learner's
// answers go somewhere that discards them and the report comes back empty
// weeks later. A refusal at connect time converts that into a visible notice at
// the only moment anybody is looking.
//
// The direction is asymmetric and deliberately so: a newer host running an
// older widget is compatible, because a service added by a spec minor is
// additive and an older widget never asks for it. The reverse is not, because
// there is nothing an older host can do about a service it has never heard of.
//
// This module imports only `./codes.js`.

import { PROTOCOL_REVISION } from './codes.js';

/**
 * Three dot-separated non-negative integers, with an optional pre-release tag.
 *
 * Anchored at both ends, so `1.2.3.4` and `v1.2.3` are rejected rather than
 * partially matched — a lenient pattern here would silently accept a revision
 * string from a host that is not speaking this scheme at all, and then compare
 * against whatever fell out of it.
 */
const REVISION = /^(\d+)\.(\d+)\.(\d+)(?:-(.+))?$/;

/**
 * Take a revision string apart.
 *
 * RETURNS `null` RATHER THAN THROWING, AND THAT IS THE DECISION. A malformed
 * revision arrives from a host, which makes it a host defect and not a widget
 * one — and CHANNEL-015 is explicit that a widget's response to a host defect
 * is a verdict rather than an exception. A throw here would surface inside the
 * widget's own discovery path, be attributed to the widget by every stack trace
 * that captured it, and take out a page over a string the widget did not write.
 *
 * @param {unknown} revision The announced revision, from a host or a widget.
 * @returns {{major: number, minor: number, patch: number, pre: string|null}|null}
 *   The parts, or `null` when the input is not a well-formed revision.
 */
export function parseRevision(revision) {
  if (typeof revision !== 'string') return null;

  const match = REVISION.exec(revision);
  if (match === null) return null;

  return {
    major: Number.parseInt(match[1], 10),
    minor: Number.parseInt(match[2], 10),
    patch: Number.parseInt(match[3], 10),
    pre: match[4] ?? null,
  };
}

/**
 * Whether a widget written against one revision may adopt a host announcing
 * another.
 *
 * PATCH AND PRE-RELEASE ARE NEVER CONSULTED, AND THE REASON IS STRUCTURAL
 * RATHER THAN STYLISTIC. LIFECYCLE-017/018 tie the service surface to the
 * minor: a service is added by a specification minor and is optional for widgets
 * that predate it. A patch therefore cannot add or remove anything a widget
 * could depend on, so consulting it would refuse a host over a difference that
 * by construction cannot matter. A pre-release tag says even less — it names a
 * point in the specification's own drafting, not a difference in surface.
 *
 * An unparseable revision on either side is incompatible. That is the only
 * defensible default: "I could not read what you are" is not evidence of
 * agreement, and a check that fell open would be a check that stops existing at
 * exactly the moment something has already gone wrong.
 *
 * The widget's side defaults to this substrate's own revision, because a widget
 * built on this substrate is by definition written against it. The default
 * applies to an omitted argument only: an explicit `null` is a revision that was
 * supplied and could not be read, which is the incompatible case above and not a
 * request for the default.
 *
 * @param {unknown} hostRevision The revision the host announced.
 * @param {unknown} [widgetRevision] The revision the widget was written against.
 *   Defaults to {@link PROTOCOL_REVISION}.
 * @returns {boolean}
 */
export function isCompatible(hostRevision, widgetRevision = PROTOCOL_REVISION) {
  const host = parseRevision(hostRevision);
  const widget = parseRevision(widgetRevision);
  if (host === null || widget === null) return false;

  return host.major === widget.major && host.minor >= widget.minor;
}
