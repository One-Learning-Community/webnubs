// FORM-064: the form of an `asset-ref` field's subschema.
//
// An asset field's value is an object: `src`, and whichever of `alt`, `transcript`, `poster`
// and `tracks` the widget reads. Each member is an ordinary field in a fixed form, so two
// widgets cannot ask a host's media library for the same thing in two shapes. The JSON Schema
// meta-schema cannot say this, because it depends on the annotation beside the keywords.
//
// Every problem points at the keyword to change. The PHP port is
// `php/laravel/src/Validation/FormSchema/AssetShape.php`; `spec/cases/form-schema/asset-ref.json`
// holds the two to the same verdicts.

/** A member's name, the `type` it must have and the fields it may be drawn as. */
const MEMBERS = Object.freeze({
  src: Object.freeze({ type: 'string', fields: Object.freeze(['url']) }),
  alt: Object.freeze({ type: 'string', fields: Object.freeze(['string', 'text']) }),
  transcript: Object.freeze({ type: 'string', fields: Object.freeze(['markdown']) }),
  poster: Object.freeze({ type: 'string', fields: Object.freeze(['url']) }),
  tracks: Object.freeze({ type: 'array', fields: Object.freeze(['repeat']) }),
});

/** A caption track's members. `kind` is an enum, so it has no `type` to hold it to. */
const TRACK_MEMBERS = Object.freeze({
  src: Object.freeze({ type: 'string', fields: Object.freeze(['url']) }),
  lang: Object.freeze({ type: 'string', fields: Object.freeze(['string']) }),
  label: Object.freeze({ type: 'string', fields: Object.freeze(['string']) }),
  kind: Object.freeze({ type: null, fields: Object.freeze(['enum']) }),
});

/** The values a track's `kind` may offer. */
export const TRACK_KINDS = Object.freeze(['captions', 'subtitles']);

/** The members an asset value may carry, in the order a form draws them. */
export const ASSET_MEMBERS = Object.freeze(Object.keys(MEMBERS));

/** @param {unknown} value */
function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * @param {unknown} source
 * @param {string} key
 * @returns {unknown}
 */
function own(source, key) {
  return isRecord(source) && Object.hasOwn(source, key) ? source[key] : undefined;
}

/**
 * An object subschema held to a member table: its type, that it requires what it must, and
 * that each property is a member in its form.
 *
 * @param {Record<string, unknown>} schema
 * @param {string} pointer
 * @param {Readonly<Record<string, {type: string | null, fields: ReadonlyArray<string>}>>} table
 * @param {ReadonlyArray<string>} mustRequire
 * @param {string} what What this object is, for the messages.
 * @returns {Array<{instancePath: string, message: string}>}
 */
function heldTo(schema, pointer, table, mustRequire, what) {
  /** @type {Array<{instancePath: string, message: string}>} */
  const problems = [];
  if (own(schema, 'type') !== 'object') {
    problems.push({
      instancePath: `${pointer}/type`,
      message: `${what} is an object, so its type must be "object" (FORM-064).`,
    });
  }
  const required = own(schema, 'required');
  const missing = mustRequire.filter(
    (name) => !Array.isArray(required) || !required.includes(name),
  );
  if (missing.length > 0) {
    problems.push({
      instancePath: `${pointer}/required`,
      message: `${what} must list ${missing.map((name) => `"${name}"`).join(' and ')} in required (FORM-064).`,
    });
  }
  const properties = own(schema, 'properties');
  if (!isRecord(properties) || mustRequire.some((name) => !Object.hasOwn(properties, name))) {
    problems.push({
      instancePath: `${pointer}/properties`,
      message: `${what} must declare ${mustRequire.map((name) => `"${name}"`).join(' and ')} in properties (FORM-064).`,
    });
  }
  if (!isRecord(properties)) return problems;

  for (const name of Object.keys(properties)) {
    const at = `${pointer}/properties/${name.replaceAll('~', '~0').replaceAll('/', '~1')}`;
    if (!Object.hasOwn(table, name)) {
      problems.push({
        instancePath: at,
        message:
          `${JSON.stringify(name)} is not a member ${what.toLowerCase()} may have (FORM-064). ` +
          `The members are ${Object.keys(table).join(', ')}.`,
      });
      continue;
    }
    const rule = table[name];
    const member = properties[name];
    if (rule.type !== null && own(member, 'type') !== rule.type) {
      problems.push({
        instancePath: `${at}/type`,
        message: `"${name}" must have type "${rule.type}" (FORM-064).`,
      });
    }
    if (!rule.fields.includes(/** @type {string} */ (own(own(member, 'x-grout'), 'field')))) {
      problems.push({
        instancePath: `${at}/x-grout/field`,
        message: `"${name}" must be drawn as ${rule.fields.map((field) => `"${field}"`).join(' or ')} (FORM-064).`,
      });
    }
  }
  return problems;
}

/**
 * What is wrong with the form of an `asset-ref` subschema. Empty when nothing is.
 *
 * @param {Record<string, unknown>} schema A subschema whose `x-grout.field` is `asset-ref`.
 * @param {string} pointer Where it sits in the document.
 * @returns {Array<{instancePath: string, message: string}>}
 */
export function assetShapeProblems(schema, pointer) {
  const problems = heldTo(schema, pointer, MEMBERS, ['src'], 'An asset field');

  const tracks = own(own(schema, 'properties'), 'tracks');
  if (!isRecord(tracks)) return problems;

  const at = `${pointer}/properties/tracks/items`;
  const items = own(tracks, 'items');
  if (!isRecord(items)) {
    problems.push({
      instancePath: at,
      message: 'tracks must have an items subschema describing one track (FORM-064).',
    });
    return problems;
  }
  if (own(own(items, 'x-grout'), 'field') !== 'group') {
    problems.push({
      instancePath: `${at}/x-grout/field`,
      message: 'A track must be drawn as "group" (FORM-064).',
    });
  }
  problems.push(...heldTo(items, at, TRACK_MEMBERS, ['src', 'lang'], 'A track'));

  const kind = own(own(items, 'properties'), 'kind');
  if (isRecord(kind)) {
    const offered = own(kind, 'enum');
    const good =
      Array.isArray(offered) &&
      offered.length > 0 &&
      offered.every((value) => TRACK_KINDS.includes(value));
    if (!good) {
      problems.push({
        instancePath: `${at}/properties/kind/enum`,
        message: `A track's kind may offer only ${TRACK_KINDS.map((value) => `"${value}"`).join(' and ')} (FORM-064).`,
      });
    }
  }
  return problems;
}
