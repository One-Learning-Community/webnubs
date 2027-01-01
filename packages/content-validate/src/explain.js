// What to tell an author about a value the validator refuses: one plain sentence for each thing
// that is wrong, at the place it is wrong.
//
// WHY THIS DOES NOT READ THE VALIDATOR'S ERROR LIST. A validator reports how its check went: the
// inside of a `contains` at every item that did not match, the wrapper around a failing property,
// a declared setting as "additional" because its value failed. And no two libraries report the
// same list for the same value. The Laravel package runs another one, and an author has to read
// the same sentence from both. So the verdict stays the validator's, and the explanation asks it
// about one rule at a time: walk the form schema beside the value, and for each rule on the way
// ask whether the value satisfies that rule alone. `php/laravel`'s `Explain` is this file in PHP,
// and `test/fixtures/explanations.json` holds both to the same answers.
//
// WHOSE SENTENCE. The widget's, when `x-grout.messages` beside the rule names one (FORM-067),
// since only the widget knows that one matching item means one correct option. Otherwise the
// host's, from `sentences.en.json`. None of them names the field: whoever shows one already has.
//
// AUTHORING ONLY. This is its own export so that nothing on a learner's page carries it.

import { MESSAGE_RULES } from '@webnubs/form-schema/vocabulary';
import { validate } from './index.js';
import { ABSENT, normalise } from './normalise.js';
import SENTENCES from './sentences.en.json' with { type: 'json' };

export { SENTENCES };

/** The protocol's own field checks, which come with sentences written for authors. */
const FIELD_CHECKS = new Set(['url', 'asset-ref', 'markdown', 'markdown-inline']);

/** Rules about the value they sit on that no widget can word, and that need no sentence of their own. */
const OTHER_RULES = Object.freeze(['propertyNames']);

/** Rules that depend on everything else beside them, so they are judged with it and not alone. */
const UNEVALUATED = Object.freeze(['unevaluatedProperties', 'unevaluatedItems']);

/** Keywords holding named subschemas, where a name is never a keyword. */
const MAPS = new Set(['properties', '$defs', 'dependentSchemas']);

/** Keywords holding data, where a `$ref` is a value and not a reference. */
const DATA = new Set(['enum', 'const', 'default', 'examples']);

/** Which of several failures at one place is said. Lower wins. */
const RANK = Object.freeze({
  type: 0,
  required: 1,
  minItems: 2,
  maxItems: 3,
  rule: 10,
  other: 50,
  check: 60,
});

/**
 * @typedef {{pointer: string, message: string}} Explanation
 * @typedef {{pointer: string, rank: number, message: string, own?: boolean}} Failure
 *   `own` marks a sentence the widget supplied.
 */

/**
 * Explain why a value is refused.
 *
 * @param {unknown} value
 * @param {unknown} schema The widget's form schema, or one field's subschema.
 * @param {{metadata?: unknown, resolve?: (key: string) => string}} [context] `metadata` as
 *   `validate` takes it. `resolve` is the widget catalog's resolver; without it a widget's
 *   sentence shows as its key.
 * @returns {Explanation[]} At most one per pointer, in the order the schema presents them. Empty
 *   exactly when `validate` accepts the value.
 */
export function explain(value, schema, context) {
  const verdict = validate(value, schema, { metadata: context?.metadata });
  if (verdict.valid) return [];

  const plainSchema = normalise(schema);
  const plainValue = normalise(value);
  const walk = new Walk(plainSchema, context?.resolve);
  walk.visit(plainSchema, plainValue === ABSENT ? null : plainValue, '');
  for (const error of verdict.errors) {
    if (!FIELD_CHECKS.has(error.keyword)) continue;
    walk.failures.push({ pointer: error.instancePath, rank: RANK.check, message: error.message });
  }

  const said = onePerPlace(
    walk.failures.map((failure) => walk.insideCustom(failure)),
    walk.places,
  );
  return said.length > 0 ? said : [{ pointer: '', message: SENTENCES.other }];
}

class Walk {
  /** @param {unknown} root @param {((key: string) => string) | undefined} resolve */
  constructor(root, resolve) {
    this.root = root;
    this.resolve = resolve;
    /** @type {Failure[]} */
    this.failures = [];
    /** Pointers of custom fields holding an object or a list. */
    this.custom = new Set();
    /** Every place the walk came to, in the order the schema presents them. */
    this.places = new Set();
    /** Where each subschema has been applied, so a shape that refers to itself ends. */
    this.applied = new Map();
    this.rehomed = undefined;
  }

  /** Apply one subschema to one value: its own rules first, then everything it leads to. */
  visit(schema, value, pointer) {
    this.places.add(pointer);
    if (schema === false) this.fail(pointer, RANK.other, SENTENCES.other);
    if (!isObject(schema)) return;
    const seen = this.applied.get(schema) ?? new Set();
    if (seen.has(pointer)) return;
    this.applied.set(schema, seen.add(pointer));

    const has = (key) => Object.hasOwn(schema, key);
    const annotation = own(schema, 'x-grout');
    if (own(annotation, 'field') === 'custom' && value !== null && typeof value === 'object') {
      this.custom.add(pointer);
    }

    if (has('$ref')) this.visit(this.target(schema.$ref), value, pointer);

    if (has('type') && !this.accepts(schema, ['type'], value)) {
      const whole = typeof value === 'number' && [schema.type].flat().includes('integer');
      this.fail(pointer, RANK.type, whole ? SENTENCES.integer : SENTENCES.type);
      return;
    }

    for (const rule of MESSAGE_RULES) {
      const keywords = rule === 'contains' ? ['contains', 'minContains', 'maxContains'] : [rule];
      if (!has(rule) || this.accepts(schema, keywords.filter(has), value)) continue;
      this.failRule(rule, schema, value, pointer);
    }
    for (const rule of OTHER_RULES) {
      if (has(rule) && !this.accepts(schema, [rule], value))
        this.fail(pointer, RANK.other, SENTENCES.other);
    }

    for (const rule of UNEVALUATED.filter(has)) {
      const all = Object.keys(schema);
      const rest = all.filter((keyword) => keyword !== rule);
      if (!this.accepts(schema, all, value) && this.accepts(schema, rest, value)) {
        this.fail(pointer, RANK.other, SENTENCES.other);
      }
    }

    if (isObject(value)) this.visitObject(schema, value, pointer);
    if (Array.isArray(value)) this.visitList(schema, value, pointer);

    for (const branch of list(schema.allOf)) this.visit(branch, value, pointer);
    if (has('if')) {
      const branch = this.accepts({ allOf: [schema.if] }, ['allOf'], value) ? 'then' : 'else';
      if (has(branch)) this.visit(schema[branch], value, pointer);
    }
  }

  visitObject(schema, value, pointer) {
    const properties = isObject(own(schema, 'properties')) ? schema.properties : {};
    const wanted = [...list(own(schema, 'required'))];
    const dependents = own(schema, 'dependentRequired');
    for (const [name, needs] of Object.entries(isObject(dependents) ? dependents : {})) {
      if (Object.hasOwn(value, name)) wanted.push(...list(needs));
    }
    for (const name of wanted) {
      if (typeof name === 'string' && !Object.hasOwn(value, name)) {
        this.fail(at(pointer, name), RANK.required, SENTENCES.required);
      }
    }
    for (const [name, subschema] of Object.entries(properties)) {
      this.places.add(at(pointer, name));
      if (Object.hasOwn(value, name)) this.visit(subschema, value[name], at(pointer, name));
    }
    if (Object.hasOwn(schema, 'additionalProperties')) {
      for (const name of Object.keys(value)) {
        if (Object.hasOwn(properties, name)) continue;
        if (schema.additionalProperties === false) {
          this.fail(at(pointer, name), RANK.other, fill(SENTENCES.undeclared, { name }));
        } else {
          this.visit(schema.additionalProperties, value[name], at(pointer, name));
        }
      }
    }
    const dependent = own(schema, 'dependentSchemas');
    if (isObject(dependent)) {
      for (const [name, subschema] of Object.entries(dependent)) {
        if (Object.hasOwn(value, name)) this.visit(subschema, value, pointer);
      }
    }
  }

  visitList(schema, value, pointer) {
    const places = list(own(schema, 'prefixItems'));
    value.forEach((item, index) => {
      const subschema = index < places.length ? places[index] : own(schema, 'items');
      this.visit(subschema, item, at(pointer, String(index)));
    });
  }

  /** Whether a value satisfies these keywords of a subschema, and nothing else of it. */
  accepts(schema, keywords, value) {
    const alone = Object.fromEntries(keywords.map((keyword) => [keyword, schema[keyword]]));
    if (!JSON.stringify(alone).includes('"$ref"')) return validate(value, bare(alone)).valid;
    // A reference inside the rule still has to land, so the whole document comes along under a
    // name of its own, with every reference pointed at it there.
    this.rehomed ??= bare(this.root, rehome);
    return validate(value, { ...bare(alone, rehome), $defs: { root: this.rehomed } }).valid;
  }

  failRule(rule, schema, value, pointer) {
    const rank = RANK[rule] ?? RANK.rule + MESSAGE_RULES.indexOf(rule);
    // An empty box is an empty box, whatever length the rule asks for.
    if (rule === 'minLength' && value === '') {
      this.fail(pointer, RANK.required, SENTENCES.required);
      return;
    }
    const key = own(own(own(schema, 'x-grout'), 'messages'), rule);
    if (typeof key === 'string' && key !== '') {
      const text = typeof this.resolve === 'function' ? this.resolve(key) : key;
      const message = typeof text === 'string' && text.trim() !== '' ? text : key;
      this.failures.push({ pointer, rank, message, own: true });
      return;
    }
    this.fail(pointer, rank, hostSentence(rule, schema[rule]));
  }

  fail(pointer, rank, message) {
    this.failures.push({ pointer, rank, message });
  }

  /**
   * A failure inside a custom field is the custom field's: its control drew the author something
   * other than the settings underneath, so their names and limits would mean nothing.
   *
   * @param {Failure} failure
   * @returns {Failure}
   */
  insideCustom(failure) {
    for (const pointer of this.custom) {
      const here = failure.pointer === pointer && !failure.own;
      if (here || failure.pointer.startsWith(`${pointer}/`)) {
        return { pointer, rank: RANK.other, message: SENTENCES.other };
      }
    }
    return failure;
  }

  /** The subschema a same-document `$ref` names, or undefined. */
  target(ref) {
    if (typeof ref !== 'string' || !ref.startsWith('#')) return undefined;
    let fragment;
    try {
      fragment = decodeURIComponent(ref.slice(1));
    } catch {
      return undefined;
    }
    let node = this.root;
    for (const token of fragment.split('/').slice(1)) {
      node = own(node, token.replaceAll('~1', '/').replaceAll('~0', '~'));
    }
    return node;
  }
}

/** The host's sentence for a rule, by what the rule asks for. */
function hostSentence(rule, asked) {
  if (rule === 'format') return own(SENTENCES, `format.${asked}`) ?? SENTENCES.other;
  const sentence =
    (asked === 1 ? own(SENTENCES, `${rule}.one`) : undefined) ?? own(SENTENCES, rule);
  return sentence === undefined ? SENTENCES.other : fill(sentence, { n: String(asked) });
}

/** The best failure at each pointer, in the order the places come, then any place not among them. */
function onePerPlace(failures, places) {
  /** @type {Map<string, Failure>} */
  const best = new Map();
  for (const failure of failures) {
    const held = best.get(failure.pointer);
    if (held === undefined || failure.rank < held.rank) best.set(failure.pointer, failure);
  }
  return [...new Set([...places, ...best.keys()])]
    .filter((pointer) => best.has(pointer))
    .map((pointer) => ({ pointer, message: best.get(pointer).message }));
}

/** Where a same-document reference points once the document sits under `#/$defs/root`. */
const rehome = (ref) => (ref.startsWith('#') ? `#/$defs/root${ref.slice(1)}` : ref);

/**
 * A copy of a schema with the annotations and its own `$id` left out, so that only the JSON Schema
 * rules are asked about, and with every reference passed through `refer`.
 *
 * @param {unknown} schema
 * @param {(ref: string) => string} [refer]
 */
function bare(schema, refer = (ref) => ref) {
  if (Array.isArray(schema)) return schema.map((branch) => bare(branch, refer));
  if (!isObject(schema)) return schema;
  const copy = {};
  for (const [keyword, held] of Object.entries(schema)) {
    if (keyword === 'x-grout' || keyword === '$id') continue;
    if (keyword === '$ref' && typeof held === 'string') copy[keyword] = refer(held);
    else if (DATA.has(keyword)) copy[keyword] = held;
    else if (MAPS.has(keyword) && isObject(held)) {
      copy[keyword] = Object.fromEntries(
        Object.entries(held).map(([name, subschema]) => [name, bare(subschema, refer)]),
      );
    } else copy[keyword] = bare(held, refer);
  }
  return copy;
}

const fill = (sentence, values) =>
  sentence.replace(/\{(\w+)\}/g, (whole, name) => own(values, name) ?? whole);
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const list = (value) => (Array.isArray(value) ? value : []);
const own = (source, key) =>
  source !== null && typeof source === 'object' && Object.hasOwn(source, key)
    ? source[key]
    : undefined;
const at = (pointer, name) => `${pointer}/${name.replaceAll('~', '~0').replaceAll('/', '~1')}`;
