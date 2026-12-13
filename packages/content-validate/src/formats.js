// The six `format` checks of `11-form-schema.md` §8.1, defined by their standards and
// installed in place of the render-time validator's own.
//
// WHY OUR OWN. `@cfworker/json-schema` asserts formats with patterns that stray from the
// definitions §8.1 names: its `time` accepts a value with no offset, its `date-time` accepts a
// space between date and time, its `uuid` accepts a `urn:uuid:` prefix. A PHP host using a
// different library strays somewhere else, and FORM-026 (one verdict at author time and at
// render time) is broken along the keyword that looks most standard. So the protocol owns the
// six checks, written as plain patterns over ASCII that read the same in JavaScript and PCRE,
// and every implementation runs the shared cases in `spec/cases/settings/format.json`.
// `webnubs/laravel` carries these same pattern strings, and a test there compares them.
//
// HOW THEY ARE INSTALLED. cfworker reads its format table, the exported `format` object, at
// the moment it checks a string. `installFormats` replaces the six entries in that table and
// removes every other one, so a name outside §8.1 is skipped, as a closed set requires. The table
// belongs to the copy of cfworker bundled with this package's consumers, and nothing else on a
// learner's page uses it. It is a function called by `validate`, not a top-level statement here,
// because this package declares `sideEffects: false` and a bundler may drop a module whose only
// effect is at load.

import { format as cfworkerFormats } from '@cfworker/json-schema';
import { IMPLEMENTED_FORMATS } from '@webnubs/form-schema/vocabulary';

const DIGIT = '[0-9]';
const HEX = '[0-9A-Fa-f]';
const PCT = `%${HEX}{2}`;
const DEC_OCTET = `(?:25[0-5]|2[0-4]${DIGIT}|1${DIGIT}{2}|[1-9]?${DIGIT})`;
const IPV4 = `${DEC_OCTET}(?:\\.${DEC_OCTET}){3}`;
const H16 = `${HEX}{1,4}`;
const LS32 = `(?:${H16}:${H16}|${IPV4})`;
const IPV6 = [
  `(?:${H16}:){6}${LS32}`,
  `::(?:${H16}:){5}${LS32}`,
  `(?:${H16})?::(?:${H16}:){4}${LS32}`,
  `(?:(?:${H16}:){0,1}${H16})?::(?:${H16}:){3}${LS32}`,
  `(?:(?:${H16}:){0,2}${H16})?::(?:${H16}:){2}${LS32}`,
  `(?:(?:${H16}:){0,3}${H16})?::${H16}:${LS32}`,
  `(?:(?:${H16}:){0,4}${H16})?::${LS32}`,
  `(?:(?:${H16}:){0,5}${H16})?::${H16}`,
  `(?:(?:${H16}:){0,6}${H16})?::`,
]
  .map((alternative) => `(?:${alternative})`)
  .join('|');
const IPVFUTURE = `[vV]${HEX}+\\.[A-Za-z0-9\\-._~!$&'()*+,;=:]+`;
const PCHAR = `(?:[A-Za-z0-9\\-._~!$&'()*+,;=:@]|${PCT})`;
const AUTHORITY =
  `(?:(?:[A-Za-z0-9\\-._~!$&'()*+,;=:]|${PCT})*@)?` +
  `(?:\\[(?:${IPV6}|${IPVFUTURE})\\]|${IPV4}|(?:[A-Za-z0-9\\-._~!$&'()*+,;=]|${PCT})*)` +
  `(?::${DIGIT}*)?`;
const HIER_PART =
  `(?://${AUTHORITY}(?:/${PCHAR}*)*` +
  `|/(?:${PCHAR}+(?:/${PCHAR}*)*)?` +
  `|${PCHAR}+(?:/${PCHAR}*)*` +
  `|)`;

const FULL_DATE = `(${DIGIT}{4})-(${DIGIT}{2})-(${DIGIT}{2})`;
const FULL_TIME =
  `(?:[01]${DIGIT}|2[0-3]):[0-5]${DIGIT}:(?:[0-5]${DIGIT}|60)(?:\\.${DIGIT}+)?` +
  `(?:[Zz]|[+-](?:[01]${DIGIT}|2[0-3]):[0-5]${DIGIT})`;
const ATEXT = "[A-Za-z0-9!#$%&'*+\\-/=?^_`{|}~]";
const SUB_DOMAIN = '[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?';

/**
 * The pattern sources, unanchored. Exported so a second implementation can compare its own
 * copies against these strings rather than against a description of them.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const FORMAT_PATTERNS = Object.freeze({
  date: FULL_DATE,
  time: FULL_TIME,
  'date-time': `${FULL_DATE}[Tt]${FULL_TIME}`,
  email: `${ATEXT}+(?:\\.${ATEXT}+)*@${SUB_DOMAIN}(?:\\.${SUB_DOMAIN})*`,
  uri: `[A-Za-z][A-Za-z0-9+\\-.]*:${HIER_PART}(?:\\?(?:${PCHAR}|[/?])*)?(?:#(?:${PCHAR}|[/?])*)?`,
  uuid: `${HEX}{8}-${HEX}{4}-${HEX}{4}-${HEX}{4}-${HEX}{12}`,
});

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** RFC 3339 §5.7: the day must exist in its month, February 29th only in a leap year. */
function dayExists(year, month, day) {
  if (month < 1 || month > 12 || day < 1) return false;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const last = month === 2 && leap ? 29 : DAYS_IN_MONTH[month - 1];
  return day <= last;
}

const anchored = (source) => new RegExp(`^(?:${source})$`);
const PATTERN = Object.fromEntries(
  Object.entries(FORMAT_PATTERNS).map(([name, source]) => [name, anchored(source)]),
);

/**
 * The six checks. Each takes a string (cfworker calls a format check only for one).
 *
 * @type {Readonly<Record<string, (value: string) => boolean>>}
 */
export const FORMAT_CHECKS = Object.freeze({
  date(value) {
    const match = PATTERN.date.exec(value);
    return match !== null && dayExists(Number(match[1]), Number(match[2]), Number(match[3]));
  },
  time: (value) => PATTERN.time.test(value),
  'date-time'(value) {
    const match = PATTERN['date-time'].exec(value);
    return match !== null && dayExists(Number(match[1]), Number(match[2]), Number(match[3]));
  },
  email: (value) => PATTERN.email.test(value),
  uri: (value) => PATTERN.uri.test(value),
  uuid: (value) => PATTERN.uuid.test(value),
});

if (
  Object.keys(FORMAT_CHECKS).length !== IMPLEMENTED_FORMATS.length ||
  !IMPLEMENTED_FORMATS.every((name) => Object.hasOwn(FORMAT_CHECKS, name))
) {
  throw new Error('@webnubs/content-validate: the format checks and IMPLEMENTED_FORMATS differ');
}

let installed = false;

/** Put the six checks into cfworker's format table, once. */
export function installFormats() {
  if (installed) return;
  for (const name of Object.keys(cfworkerFormats)) delete cfworkerFormats[name];
  Object.assign(cfworkerFormats, FORMAT_CHECKS);
  installed = true;
}
