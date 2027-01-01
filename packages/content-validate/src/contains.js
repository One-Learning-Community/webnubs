// `contains` with `maxContains` and no `minContains` still wants one match: 2020-12 says an absent
// `minContains` is 1. `@cfworker/json-schema` reads it as 0 there, so a list with no match passed
// in the browser and was refused by a host on another library (FORM-026). Writing the 1 down makes
// it read the rule as the standard does.
//
// The library also reports every item it tried against a `contains` that failed. Those are tries,
// not problems: no one of them has to match, and what is wrong is wrong with the list.

import { SUBSCHEMA_POSITIONS } from '@webnubs/form-schema/vocabulary';

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * Write the absent `minContains` into a schema, wherever a subschema sits. A value under `enum` or
 * `const` that only looks like the rule is data, and is left alone.
 *
 * @template T
 * @param {T} schema A plain copy this package made. It is changed in place.
 * @returns {T} the same schema
 */
export function stateMinContains(schema) {
  if (!isObject(schema)) return schema;
  const has = (key) => Object.hasOwn(schema, key);
  if (has('contains') && has('maxContains') && !has('minContains')) schema.minContains = 1;

  for (const key of SUBSCHEMA_POSITIONS.single) if (has(key)) stateMinContains(schema[key]);
  for (const key of SUBSCHEMA_POSITIONS.array) {
    if (has(key) && Array.isArray(schema[key])) schema[key].forEach(stateMinContains);
  }
  for (const key of SUBSCHEMA_POSITIONS.map) {
    if (has(key) && isObject(schema[key])) Object.values(schema[key]).forEach(stateMinContains);
  }
  return schema;
}

/**
 * Leave out what was reported inside a failed `contains`, and keep the rule's own failure.
 *
 * @param {ReadonlyArray<{keyword: string, keywordLocation: string, instanceLocation: string, error: string}>} units
 */
export function withoutTries(units) {
  const tried = units
    .filter(({ keyword }) => keyword === 'contains' || keyword === 'minContains')
    .map(({ keywordLocation, instanceLocation }) => ({
      rule: `${keywordLocation.slice(0, keywordLocation.lastIndexOf('/'))}/contains/`,
      list: `${instanceLocation}/`,
    }));
  if (tried.length === 0) return units;
  return units.filter(
    (unit) =>
      !tried.some(
        ({ rule, list }) =>
          `${unit.keywordLocation}/`.startsWith(rule) && unit.instanceLocation.startsWith(list),
      ),
  );
}
