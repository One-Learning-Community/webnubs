// What the tier assumes about a host it did not write, and nothing more.
//
// Every field here is a field somebody integrating a PHP host has to fill in before they
// can learn whether their host is correct, so the set is deliberately small: where the
// page is, and how to invoke the host's own installer, validator, operator log, migration
// runner, authoring path and render path. There is no field for a framework, a language, a
// runtime, or a directory layout, because a tier that needed any of those could only grade
// hosts shaped like the reference one.
//
// ── THE SMALLNESS ARGUMENT WAS REVISED, NOT QUIETLY OUTGROWN ──
//
// That argument was written when there were three commands and it now has to carry six, so
// it is restated rather than left to rot. The set is still deliberately small, and what
// keeps it small is that the commands are grouped BY SUBJECT rather than split thin — one
// command per area of the host a requirement family asks about, not one per requirement:
//
//   migrate    answers runner questions
//   authoring  answers open / needs-attention / publish
//   render     answers render-path questions
//
// Each carries an `ask` discriminator in its request so that a subject with several
// questions stays one command. Splitting per question would have produced eight or nine
// fields and abandoned the argument; grouping is what keeps it true at six. A later tranche
// that wants a new question should add an `ask` to an existing subject before it adds a
// field here.
//
// ── THE COMMANDS ARE ADDITIVE AT CONTRACT VERSION 1 ──
//
// DESCRIPTOR_VERSION stays 1 across this widening, deliberately and after a decision gate
// declined a bump to 2. The three new fields are OPTIONAL: `parseCommand` maps an absent
// field to `null`, and an assertion handed `null` returns cantTell for its whole identifier
// list without spawning anything. So a `grout-host.json` written before these commands
// existed keeps loading, keeps being graded on exactly what it declares, and is reported as
// "not determined" on what it does not — which is the same treatment an omitted `install`
// has always had. Nothing here reinterprets a field an older descriptor already carried,
// and that is the property that makes the widening safe without a version bump.
//
// EVERY REFUSAL NAMES THE FIELD AND WHAT WAS EXPECTED. A descriptor is the first thing an
// integrator writes and the first thing they get wrong, and a refusal reading "invalid
// descriptor" sends them to read this file's source — which is the boundary leaking.

/** The contract version this tier implements. Bumped only by a breaking field change. */
export const DESCRIPTOR_VERSION = 1;

/**
 * How long an adapter command may run before the tier stops waiting.
 *
 * Generous: an install that verifies a handful of hashes finishes in milliseconds, and a
 * host that shells out to a package manager can still take seconds. The bound exists so
 * that a hung adapter produces a reported fault rather than a run that never ends.
 */
const DEFAULT_COMMAND_TIMEOUT_MS = 30_000;

/**
 * The six adapter commands, in the order the usage text lists them.
 *
 * Every one is optional. A descriptor naming none of them still loads; it is simply graded
 * on nothing an adapter could have answered.
 *
 * EXPORTED RATHER THAN MODULE-PRIVATE, for the reason the outcome set in `adapter.js` is: the
 * generated `init` README is the only document a third-party host implementer ever sees, and
 * it described two of these six commands as reserved for a whole release with every test
 * green, because nothing derived the document from here. `test/host-cli-contract.test.js` now
 * does, and a test restating the names would drift the same way the README did.
 */
export const COMMANDS = Object.freeze([
  'install',
  'validateEnvelope',
  'operatorLog',
  'migrate',
  'authoring',
  'render',
]);

function parseCommand(value, field) {
  if (value === undefined || value === null) return { ok: true, command: null };
  if (typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, reason: `"${field}" must be an object carrying a "command" array.` };
  }
  if (!Array.isArray(value.command) || value.command.length === 0) {
    return {
      ok: false,
      reason:
        `"${field}.command" must be a non-empty array of strings — the executable followed by ` +
        `its arguments, e.g. ["php", "artisan", "webnubs:install"]. An empty array names nothing ` +
        `to spawn, and the tier will not guess a default.`,
    };
  }
  if (!value.command.every((part) => typeof part === 'string')) {
    return { ok: false, reason: `Every member of "${field}.command" must be a string.` };
  }
  const timeoutMs = value.timeoutMs === undefined ? DEFAULT_COMMAND_TIMEOUT_MS : value.timeoutMs;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return { ok: false, reason: `"${field}.timeoutMs" must be a positive number of milliseconds.` };
  }
  return {
    ok: true,
    command: {
      command: [...value.command],
      cwd: typeof value.cwd === 'string' ? value.cwd : null,
      timeoutMs,
    },
  };
}

/**
 * Parse and validate a `grout-host.json` descriptor.
 *
 * @param {string} text The file's contents.
 * @param {{path: string}} options The path the operator typed, used in every refusal.
 * @returns {{ok: true, descriptor: object}|{ok: false, reason: string}}
 */
export function loadDescriptor(text, { path }) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return {
      ok: false,
      reason: `${path} is not valid JSON: ${String((error && error.message) || error)}`,
    };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, reason: `${path} must hold a JSON object.` };
  }
  if (parsed.descriptorVersion !== DESCRIPTOR_VERSION) {
    return {
      ok: false,
      reason:
        `${path} declares descriptorVersion ${JSON.stringify(parsed.descriptorVersion)}; this ` +
        `tier implements ${DESCRIPTOR_VERSION}. The field is not decoration — a descriptor from ` +
        `a later tier may name commands this one would spawn with the wrong protocol.`,
    };
  }
  if (typeof parsed.name !== 'string' || parsed.name.trim() === '') {
    return { ok: false, reason: `${path} must carry a non-empty "name" — it labels the report.` };
  }
  if (typeof parsed.pageUrl !== 'string' || parsed.pageUrl.trim() === '') {
    return { ok: false, reason: `${path} must carry a "pageUrl".` };
  }
  if (!parsed.pageUrl.includes('{case}')) {
    return {
      ok: false,
      reason:
        `"pageUrl" must carry the {case} placeholder: the tier asks for several pages and ` +
        `substitutes a case name for it. Without one every case would load the same page, and ` +
        `the run would grade one arrangement while reporting on several.`,
    };
  }

  const descriptor = { name: parsed.name, pageUrl: parsed.pageUrl };
  for (const field of COMMANDS) {
    const parsedCommand = parseCommand(parsed[field], field);
    if (!parsedCommand.ok) return { ok: false, reason: `${path}: ${parsedCommand.reason}` };
    descriptor[field] = parsedCommand.command;
  }
  return { ok: true, descriptor };
}
