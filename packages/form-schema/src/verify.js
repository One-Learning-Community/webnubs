// The install-time gate. Node only.
//
// Every setting below is a claim, and `test/forbidden-keywords.test.js` is the
// only thing that makes any of them true. A validator configured wrongly does
// not fail — it accepts, quietly and forever, and the acceptance is
// indistinguishable from a gate doing its job. So each refusal class in this
// file has a test that breaks the thing the gate is supposed to catch and
// asserts the gate refuses for the right reason and names the cause.
//
// THE TIER IS THE POINT. Ajv compiles a schema by generating JavaScript source
// and calling `new Function` on it. That is safe here — install-time
// verification is a deliberate administrative action, on a machine an
// administrator controls, before anybody has decided to trust the widget's
// bytes — and it is exactly what this project refuses in a browser, where a
// CSP-constrained LMS embedding does not grant `script-src 'unsafe-eval'` and
// where the repository's own lint config bans `new Function` by name. This
// module is therefore never imported by a browser package, and the package it
// lives in publishes no browser entry point. That absence is what a boundary
// rule asserts, and `.dependency-cruiser.cjs` carries that rule.
//
// The render-time counterpart is `@webnubs/content-validate`, which validates
// content against a widget-supplied schema with `@cfworker/json-schema` and
// generates no code at all.

import { assetShapeProblems } from './asset-shape.js';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import metaSchema from '../schemas/form-schema.meta.schema.json' with { type: 'json' };
import xWebnubsSchema from '../schemas/x-grout.schema.json' with { type: 'json' };
import xWebnubsRootSchema from '../schemas/x-grout-root.schema.json' with { type: 'json' };
import xWebnubsMessagesSchema from '../schemas/x-grout-messages.schema.json' with { type: 'json' };
import {
  FORBIDDEN_KEYWORDS,
  FORBIDDEN_KEYWORD_NAMES,
  KNOWN_KEYWORDS,
  MESSAGE_RULES,
  SUBSCHEMA_POSITIONS,
} from './vocabulary.js';

/**
 * A 2020-12 entry point configured the one way this gate is correct.
 *
 * `allErrors: true` because an administrator refusing an install needs the
 * whole list. Stopping at the first problem turns one refusal into as many
 * round trips as the schema has mistakes, and each round trip is a re-review of
 * a third-party artifact.
 *
 * `strictSchema` stays ON, and this is the setting most likely to be turned off
 * by somebody solving the wrong problem. Ajv reports every schema key that is
 * not a known keyword, and it has no `x-` prefix exemption — so a widget's
 * `x-grout` object makes an unconfigured gate die with `unknown keyword`. The
 * documented workaround, `strictSchema: false`, also stops the gate reporting
 * `mininum`, `requird`, and `additionalPropertes`, which is the entire class of
 * error the gate exists to catch. Registering the keyword instead keeps strict
 * checking on for every other key AND makes Ajv enforce the presentation
 * vocabulary's shape, which is FORM-006 implemented as configuration rather
 * than as a second validator nobody maintains.
 *
 * The keyword's meta-schema is a `$ref` to the already-added vocabulary
 * document rather than the document itself: passing the object would compile it
 * a second time under an `$id` this instance has already seen, and Ajv refuses
 * a duplicate.
 *
 * @returns {import('ajv').default}
 */
function createAjv() {
  const ajv = new Ajv2020({ allErrors: true, strictSchema: true });
  addFormats(ajv);
  ajv.addSchema(xWebnubsMessagesSchema);
  ajv.addSchema(xWebnubsSchema);
  ajv.addSchema(xWebnubsRootSchema);
  // Any of the three shapes as a keyword: where each may appear is the meta-schema's business (FORM-044
  // keeps `name` to the root), and compiling the document only asks whether a value is one.
  ajv.addKeyword({
    keyword: 'x-grout',
    metaSchema: {
      anyOf: [
        { $ref: xWebnubsSchema.$id },
        { $ref: xWebnubsRootSchema.$id },
        { $ref: xWebnubsMessagesSchema.$id },
      ],
    },
  });
  return ajv;
}

/**
 * Compile the meta-schema and return the compiled validation function.
 *
 * The returned function validates a `form-schema.json` document as DATA. That
 * is the first of the gate's two questions — does the document say the things a
 * form schema is required to say, and none of the things it is forbidden to
 * say. The second question, whether the document is a valid schema at all
 * (FORM-005), is answered by compiling it, which is a different operation on a
 * different instance; see `verifyFormSchema`.
 *
 * @returns {import('ajv').ValidateFunction}
 */
export function createInstallVerifier() {
  return createAjv().compile(metaSchema);
}

/**
 * An entry point that can compile a widget's document as a schema.
 *
 * A fresh instance per document, never a shared one. Compiling registers the
 * document's own `$id` and every `$anchor` in it, so a second document — or the
 * same document twice — collides on an instance that has already seen them, and
 * the collision surfaces as a refusal of a schema that is perfectly fine.
 *
 * `configVersion` is registered for the same reason `x-grout` is: it is not a
 * JSON Schema keyword, so strict checking would report it, and the alternative
 * of stripping it before compiling would mean the bytes that were checked are
 * not the bytes that were reviewed.
 *
 * @returns {import('ajv').default}
 */
function createDocumentCompiler() {
  const ajv = createAjv();
  ajv.addKeyword({ keyword: 'configVersion', metaSchema: { type: 'integer', minimum: 1 } });
  return ajv;
}

/** Lazily compiled once: the meta-schema is fixed, and compiling it is not free. */
/** The one dialect a form schema is written in (FORM-005, FORM-052). */
const DIALECT = 'https://json-schema.org/draft/2020-12/schema';

let metaValidator;

/** @type {import('ajv/dist/2020.js').default | undefined} */
let documentCompiler;

/**
 * Escape one JSON Pointer reference token (RFC 6901).
 *
 * A property name containing `/` or `~` produces a pointer that resolves
 * somewhere else entirely if it is not escaped, and "somewhere else entirely"
 * in a refusal message is worse than no pointer at all.
 *
 * @param {string} token
 * @returns {string}
 */
function escapePointerToken(token) {
  return token.replaceAll('~', '~0').replaceAll('/', '~1');
}

/**
 * Walk every subschema of the document and report the keywords the gate refuses by name:
 * the four forbidden ones (FORM-019, FORM-041), each with the reason that applies to it,
 * and any key that is not a keyword at all (FORM-045). Every problem points at the
 * keyword itself (FORM-046).
 *
 * ONLY SUBSCHEMA POSITIONS ARE WALKED, and that is what makes the result correct rather
 * than merely cautious. A property NAME under `properties` is a field name, and the values
 * of `const`, `default`, `enum` and `examples` are data: a `$dynamicRef` key inside a
 * `default` object is not a use of `$dynamicRef`, and a field called `mininum` is not a
 * misspelt keyword. Refusing either would refuse documents the specification permits.
 *
 * WHY NOTHING CAN HIDE FROM IT, which is the property the meta-schema's own recursion
 * cannot promise: every key of every subschema is checked against `KNOWN_KEYWORDS`. A
 * forbidden keyword can therefore sit only under a known keyword that holds subschemas —
 * every one of which is in `SUBSCHEMA_POSITIONS` and is walked — or under a known keyword
 * that holds data, where it is not a keyword use, or under an unknown key, which is itself
 * refused. A draft-07 `definitions` block carrying `$dynamicRef` is refused at
 * `/definitions`, the key that is wrong. The one way round it is a `$ref` pointing into
 * data, which would make a validator compile that data as a schema; every `$ref` is
 * therefore held to the positions this walk reached (FORM-048).
 *
 * Keys are read with `Object.entries` rather than by indexing with a key that arrived from
 * widget-supplied JSON. A string like `constructor` or `__proto__` used as an index
 * resolves to something callable on almost any object, and `entries` never performs an
 * index operation at all. The per-keyword reason is found by membership in
 * `FORBIDDEN_KEYWORD_NAMES` first and a linear `find` second, for the same reason.
 *
 * @param {unknown} document
 * @returns {Array<{instancePath: string, message: string}>}
 */
function findKeywordProblems(document) {
  /** @type {Array<{instancePath: string, message: string}>} */
  const problems = [];
  const seen = new WeakSet();
  /** Every pointer the walk reached as a subschema: the places a `$ref` may land. */
  const subschemaAt = new Set();
  /** The subschema at each of those pointers, so a chain of references can be followed. */
  const subschemaObjects = new Map();
  /** @type {Array<{at: string, ref: unknown}>} */
  const refs = [];

  /**
   * @param {unknown} schema
   * @param {string} pointer
   */
  const walk = (schema, pointer) => {
    // A boolean subschema has no keywords; anything else that is not an object is a shape
    // error the meta-schema reports.
    if (schema === null || typeof schema !== 'object' || Array.isArray(schema)) return;
    // A parsed JSON document is acyclic, but this function is reachable with a hand-built
    // object, and a gate that overflows the stack has crashed instead of refusing.
    if (seen.has(schema)) return;
    seen.add(schema);
    subschemaAt.add(pointer);
    subschemaObjects.set(pointer, schema);
    problems.push(...noEffectProblems(schema, pointer));
    problems.push(...fieldShapeProblems(schema, pointer));

    for (const [key, value] of Object.entries(schema)) {
      const at = `${pointer}/${escapePointerToken(key)}`;
      if (key === '$ref') refs.push({ at, ref: value, holder: pointer });
      if (key === '$schema' && value !== DIALECT) {
        problems.push({
          instancePath: at,
          message:
            `$schema names ${JSON.stringify(value)}, but a form schema is JSON Schema 2020-12 ` +
            `throughout (FORM-052). Write "${DIALECT}", or leave $schema out.`,
        });
      }
      if (key === '$anchor') {
        problems.push({
          instancePath: at,
          message:
            '$anchor is not permitted in a form schema (FORM-048). A $ref may name a subschema ' +
            'only by a JSON Pointer, so an anchor has nothing to do, and one fewer way to ' +
            'resolve a reference is one fewer place for two hosts to disagree.',
        });
      }

      if (FORBIDDEN_KEYWORD_NAMES.includes(key)) {
        const entry = FORBIDDEN_KEYWORDS.find((candidate) => candidate.keyword === key);
        problems.push({
          instancePath: at,
          message: `${key} is not permitted in a form schema (${entry.requirement}). ${entry.reason}`,
        });
      } else if (!KNOWN_KEYWORDS.has(key)) {
        problems.push({
          instancePath: at,
          message:
            `${key} is not a JSON Schema 2020-12 keyword or one this specification defines ` +
            '(FORM-045). A validator skips a keyword it does not know, so whatever it was meant ' +
            'to constrain would be enforced nowhere. Check the spelling, or remove it.',
        });
      }

      if (SUBSCHEMA_POSITIONS.map.includes(key)) {
        if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
          for (const [name, child] of Object.entries(value)) {
            walk(child, `${at}/${escapePointerToken(name)}`);
          }
        }
      } else if (SUBSCHEMA_POSITIONS.array.includes(key)) {
        if (Array.isArray(value)) value.forEach((child, index) => walk(child, `${at}/${index}`));
      } else if (SUBSCHEMA_POSITIONS.single.includes(key)) {
        walk(value, at);
      }
    }
  };

  walk(document, '');

  problems.push(...requiredBooleanProblems(subschemaObjects));

  // A `$ref` is resolved by the validator as a pointer into the document, and a pointer can
  // land anywhere — inside a `default` value, say, which the walk above rightly treats as
  // data. A validator would then compile that data as a schema, with whatever keywords it
  // carries, and none of them was checked. So a reference must land where the walk went:
  // the root or a subschema position, named by a JSON Pointer. Anything else is refused at
  // the `$ref` (FORM-048).
  // FORM-058: slot fields are recorded where properties and items reach them, so a `$ref` that
  // lands on one, or on a subschema holding one, would show a slot field no host records.
  const slotsAt = [...subschemaObjects]
    .filter(([, schema]) => {
      const annotation = Object.hasOwn(schema, 'x-grout') ? schema['x-grout'] : undefined;
      return annotation !== null && typeof annotation === 'object' && annotation.field === 'slot';
    })
    .map(([pointer]) => pointer);
  for (const { at, ref, holder } of refs) {
    const target = refTarget(ref);
    if (
      landsOnSubschema(ref, subschemaAt) &&
      slotsAt.some((slot) => target === '' || slot === target || slot.startsWith(`${target}/`))
    ) {
      problems.push({
        instancePath: at,
        message:
          `This $ref (${JSON.stringify(ref)}) reaches a slot field (FORM-058). A slot field is ` +
          'recorded at install only where properties and items reach it, so one reached ' +
          'through a $ref would never be recorded, and content using it could not be saved. ' +
          'Write the slot field out where it is used.',
      });
    }
    if (landsOnSubschema(ref, subschemaAt)) {
      if (refLoopsBack(holder, subschemaObjects)) {
        problems.push({
          instancePath: at,
          message:
            `This $ref (${JSON.stringify(ref)}), followed through $ref alone, comes back to the ` +
            'subschema that holds it (FORM-048). A reference that never reaches a schema that ' +
            'says anything leaves every value unjudged.',
        });
      }
      continue;
    }
    problems.push({
      instancePath: at,
      message:
        `This $ref (${JSON.stringify(ref)}) does not point at a subschema of this document ` +
        '(FORM-048). A form schema may refer only to its own root or, by a JSON Pointer, to a ' +
        'place where a subschema sits: a reference into a data value would ' +
        'make that data a schema nobody checked.',
    });
  }
  return problems;
}

/**
 * Whether a `$ref` value names, by a same-document fragment, the root or a subschema the
 * walk reached.
 *
 * @param {unknown} ref
 * @param {Set<string>} subschemaAt RFC 6901 pointers, as the walk wrote them
 */
/** A property name JavaScript iterates by number, ahead of the rest, whatever its place. */
const ARRAY_INDEX = /^(0|[1-9][0-9]*)$/;

/**
 * Whether a subschema pointer is one slot-fields.js walks to: `properties/<key>` and `items`
 * steps from the root, nothing else (FORM-058). A key named like an array index is refused
 * too: JavaScript would list it before every other key, and a host in another language in
 * the order written, so the two would read slot ids in different orders.
 *
 * @param {string} pointer
 */
function recordedAt(pointer) {
  return onFieldPath(pointer, (name) => !ARRAY_INDEX.test(name));
}

/**
 * Whether a subschema pointer is reached through `properties` and `items` alone.
 *
 * @param {string} pointer
 * @param {(name: string) => boolean} [allowed] the property names that count
 */
function onFieldPath(pointer, allowed = () => true) {
  const tokens = pointer.split('/').slice(1);
  for (let i = 0; i < tokens.length;) {
    if (tokens[i] === 'properties' && i + 1 < tokens.length && allowed(tokens[i + 1])) i += 2;
    else if (tokens[i] === 'items') i += 1;
    else return false;
  }
  return true;
}

/**
 * FORM-056 and FORM-059: what the annotation says that the meta-schema cannot see, because
 * it needs the subschema around the annotation. A slot field holds a slot id, so it is a
 * string; a repeat sorted by a property must have that property on its item.
 *
 * @param {Record<string, unknown>} schema
 * @param {string} pointer
 * @returns {Array<{instancePath: string, message: string}>}
 */
function fieldShapeProblems(schema, pointer) {
  const annotation = Object.hasOwn(schema, 'x-grout') ? schema['x-grout'] : undefined;
  if (annotation === null || typeof annotation !== 'object' || Array.isArray(annotation)) return [];
  /** @type {Array<{instancePath: string, message: string}>} */
  const problems = [];
  problems.push(...messageProblems(schema, annotation, pointer));
  if (annotation.field === 'slot' && !recordedAt(pointer)) {
    problems.push({
      instancePath: `${pointer}/x-grout/field`,
      message:
        'A slot field must be reached from the root through properties and items alone, under ' +
        'property names that are not array indexes like "0", where a host records it at install ' +
        '(FORM-058). One inside $defs, an allOf or any other applicator is never recorded, so ' +
        'content using it could not be saved. Move it into properties or items, and rename ' +
        'any numeric property on the way.',
    });
  }
  if (annotation.field === 'slot' && schema.type !== 'string') {
    problems.push({
      instancePath: `${pointer}/type`,
      message: 'A slot field holds the id of a slot, so its type must be "string" (FORM-056).',
    });
  }
  if (annotation.field === 'asset-ref') problems.push(...assetShapeProblems(schema, pointer));
  if (annotation.field === 'repeat' && typeof annotation.sortBy === 'string') {
    const items = Object.hasOwn(schema, 'items') ? schema.items : undefined;
    const properties =
      items !== null && typeof items === 'object' && Object.hasOwn(items, 'properties')
        ? items.properties
        : undefined;
    const named =
      properties !== null &&
      typeof properties === 'object' &&
      Object.hasOwn(properties, annotation.sortBy);
    if (!named) {
      problems.push({
        instancePath: `${pointer}/x-grout/sortBy`,
        message:
          `x-grout.sortBy names ${JSON.stringify(annotation.sortBy)}, which is not a property ` +
          "of this repeat's item (FORM-059).",
      });
    }
  }
  return problems;
}

/**
 * FORM-065 and FORM-066: what the annotation's shape cannot say about `messages`. Each one names
 * a rule its own subschema has; the root has none of its own to name; and a property the form
 * draws needs its label and field beside them.
 *
 * @param {Record<string, unknown>} schema
 * @param {Record<string, unknown>} annotation
 * @param {string} pointer
 * @returns {Array<{instancePath: string, message: string}>}
 */
function messageProblems(schema, annotation, pointer) {
  if (!Object.hasOwn(annotation, 'messages')) return [];
  const at = `${pointer}/x-grout`;
  if (pointer === '') {
    return [
      {
        instancePath: `${at}/messages`,
        message:
          "A form schema's root x-grout may not carry messages (FORM-065). Put the sentence on the " +
          'subschema that holds the rule.',
      },
    ];
  }
  const out = [];
  const drawn = /\/properties\/[^/]*$/.test(pointer) && onFieldPath(pointer);
  if (drawn && Object.keys(annotation).length === 1) {
    out.push({
      instancePath: at,
      message:
        'This property is drawn as a field, so its x-grout needs a label and a field beside ' +
        'messages (FORM-008, FORM-010).',
    });
  }
  const messages = annotation.messages;
  if (messages === null || typeof messages !== 'object' || Array.isArray(messages)) return out;
  for (const rule of Object.keys(messages)) {
    if (!MESSAGE_RULES.includes(rule) || Object.hasOwn(schema, rule)) continue;
    out.push({
      instancePath: `${at}/messages/${rule}`,
      message:
        `x-grout.messages has a sentence for "${rule}", and this subschema has no "${rule}" ` +
        '(FORM-066). It would never be shown. Put it on the subschema that has the rule.',
    });
  }
  return out;
}

/**
 * FORM-051: keywords that do nothing where they sit, or that no value can satisfy.
 *
 * Each is something a JSON Schema validator silently ignores or always fails, so a widget
 * author who wrote it meant a constraint they are not getting. Ajv's strict mode refuses all
 * of them at compile time, but names no location; this names the keyword, as FORM-046
 * requires, and states the rule where a host in another language can read it.
 *
 * @param {Record<string, unknown>} schema
 * @param {string} pointer
 * @returns {Array<{instancePath: string, message: string}>}
 */
function noEffectProblems(schema, pointer) {
  const has = (key) => Object.hasOwn(schema, key);
  const at = (key) => `${pointer}/${key}`;
  const out = [];
  const refuse = (key, why) =>
    out.push({
      instancePath: at(key),
      message: `${why} (FORM-051). Remove it, or add what it needs.`,
    });

  if (has('if') && !has('then') && !has('else')) {
    refuse('if', '"if" with neither "then" nor "else" has no effect');
  }
  for (const key of ['then', 'else']) {
    if (has(key) && !has('if')) refuse(key, `"${key}" without "if" has no effect`);
  }
  for (const key of ['minContains', 'maxContains']) {
    if (has(key) && !has('contains')) refuse(key, `"${key}" without "contains" has no effect`);
  }
  if (has('contains') && schema.minContains === 0 && !has('maxContains')) {
    refuse('minContains', '"minContains": 0 with no "maxContains" makes "contains" have no effect');
  }
  if (
    has('contains') &&
    typeof schema.minContains === 'number' &&
    typeof schema.maxContains === 'number' &&
    schema.minContains > schema.maxContains
  ) {
    refuse(
      'minContains',
      '"minContains" greater than "maxContains" is a rule no value can satisfy',
    );
  }
  if (Array.isArray(schema.enum) && schema.enum.length === 0) {
    refuse('enum', 'An empty "enum" is a rule no value can satisfy');
  }
  return out;
}

/**
 * FORM-060: a property that is required, drawn as a checkbox (`x-grout.field` is `boolean`) and
 * carries no `default` cannot be drawn honestly. A checkbox shows "no" for a value that is unset, so the author sees a box that
 * already reads as answered and the save is refused as required. Reported at the property.
 *
 * Field and default are read through `$ref` (a reference may carry siblings of its own), and the
 * test for a default is the key being present, never its truthiness: `false` is a default.
 * Only a `required` beside the `properties` it names is read, as FORM-060 states.
 *
 * @param {Map<string, any>} subschemas every subschema the walk reached, by pointer
 * @returns {Array<{instancePath: string, message: string}>}
 */
function requiredBooleanProblems(subschemas) {
  const out = [];
  for (const [pointer, schema] of subschemas) {
    if (!Array.isArray(schema.required)) continue;
    const properties = schema.properties;
    if (properties === null || typeof properties !== 'object' || Array.isArray(properties))
      continue;
    for (const name of schema.required) {
      if (typeof name !== 'string' || !Object.hasOwn(properties, name)) continue;
      const at = `${pointer}/properties/${escapePointerToken(name)}`;
      const chain = [];
      const seen = new Set();
      let step = subschemas.get(at);
      while (step !== undefined && !seen.has(step)) {
        seen.add(step);
        chain.push(step);
        const target = refTarget(step.$ref);
        step = target === undefined ? undefined : subschemas.get(target);
      }
      // The checkbox comes from the annotation, never from `type` (FORM-007): a boolean-valued
      // enum drawn as a select shows "not set" honestly, and a field with no type is still a box.
      const isCheckbox = chain.some((link) => {
        const annotation = Object.hasOwn(link, 'x-grout') ? link['x-grout'] : undefined;
        return (
          annotation !== null && typeof annotation === 'object' && annotation.field === 'boolean'
        );
      });
      const hasDefault = chain.some((link) => Object.hasOwn(link, 'default'));
      if (isCheckbox && !hasDefault) {
        out.push({
          instancePath: at,
          message:
            `"${name}" is a required checkbox (field "boolean") with no default (FORM-060). A checkbox cannot show ` +
            'that nothing is chosen: an author who leaves it alone sees "no" while the value is ' +
            'unset, and the save is refused as required. Give it a "default", or, if the author ' +
            'must decide and no answer is neutral, make it an "enum" of two values with no default.',
        });
      }
    }
  }
  return out;
}

/** The pointer a same-document `$ref` names, or undefined. */
function refTarget(ref) {
  if (typeof ref !== 'string' || !ref.startsWith('#')) return undefined;
  try {
    return decodeURIComponent(ref.slice(1));
  } catch {
    return undefined;
  }
}

/**
 * Whether following `$ref` from the subschema at `holder`, through each target's own `$ref`,
 * comes back to `holder`. A recursive group is not such a loop: it descends through
 * `properties` or `items` between references, which this follows no further than `$ref`.
 *
 * @param {string} holder
 * @param {Map<string, unknown>} subschemas
 */
function refLoopsBack(holder, subschemas) {
  const seen = new Set();
  let current = holder;
  for (;;) {
    const schema = /** @type {any} */ (subschemas.get(current));
    const next = refTarget(schema?.$ref);
    if (next === undefined || !subschemas.has(next)) return false;
    if (next === holder) return true;
    if (seen.has(next)) return false;
    seen.add(next);
    current = next;
  }
}

function landsOnSubschema(ref, subschemaAt) {
  const fragment = refTarget(ref);
  return fragment !== undefined && (fragment === '' || subschemaAt.has(fragment));
}

/**
 * Reduce Ajv's error objects to the two fields a refusal may carry.
 *
 * An Ajv error also carries `schemaPath`, `keyword`, `params`, and sometimes a
 * reference to the schema itself. Those describe the shape of this project's
 * meta-schema, not the widget author's mistake, and an administrator's console
 * is not the place for them — they are internal structure escaping through a
 * diagnostic, which is the same class of leak as a stack trace in a rendered
 * error.
 *
 * The `if` errors are dropped, and only those. They are an artifact of the
 * meta-schema's boolean-subschema type guard, they say `must match "then"
 * schema` and nothing else, and they are emitted once per ancestor level — so a
 * single real problem three levels down arrives with four lines of structural
 * noise attached. They never carry information that is not already in the
 * specific error beneath them, because `allErrors` guarantees that error is
 * reported too.
 *
 * @param {import('ajv').ErrorObject[] | null | undefined} errors
 * @returns {Array<{instancePath: string, message: string}>}
 */
function toProblems(errors, document) {
  return (errors ?? [])
    .filter((error) => !(error.keyword === 'if' && error.schemaPath.endsWith('/if')))
    .map((error) => ({
      instancePath: error.instancePath,
      message:
        acceptFault(document, error.instancePath) ??
        error.message ??
        'refused by the form schema meta-schema',
    }));
}

/**
 * What to say when the failure is `x-grout.accept` (FORM-053). A bare "must NOT be valid" doesn't tell
 * an admin which member is wrong or where it may appear. Undefined for any other failure.
 *
 * @param {unknown} document
 * @param {string} instancePath
 * @returns {string | undefined}
 */
function acceptFault(document, instancePath) {
  const tokens = instancePath
    .split('/')
    .slice(1)
    .map((token) => token.replaceAll('~1', '/').replaceAll('~0', '~'));
  const at = tokens.lastIndexOf('x-grout');
  if (at === -1) return undefined;

  if (tokens[at + 1] === 'accept' && fieldAt(document, tokens.slice(0, at + 1)) === 'slot') {
    return (
      'x-grout.accept on a slot field must be a non-empty list of unique widget descriptor ' +
      'names, such as "@webnubs/widget-mcq" (FORM-057).'
    );
  }
  if (tokens[at + 1] === 'accept') {
    return (
      'x-grout.accept must be a non-empty list of unique lowercase media types, each type/subtype ' +
      'or type/*, such as "image/*" or "application/pdf" (FORM-053).'
    );
  }
  if (at === tokens.length - 1) {
    let node = document;
    for (const token of tokens)
      node = node !== null && typeof node === 'object' ? node[token] : undefined;
    if (
      node !== null &&
      typeof node === 'object' &&
      'accept' in node &&
      node.field !== 'asset-ref' &&
      node.field !== 'slot'
    ) {
      return (
        'x-grout.accept is only allowed on an asset-ref or slot field (FORM-053). Remove it, or ' +
        'make this field one of those.'
      );
    }
  }
  return undefined;
}

/**
 * The `field` of the annotation at `tokens`, or undefined.
 *
 * @param {unknown} document
 * @param {string[]} tokens
 */
function fieldAt(document, tokens) {
  let node = document;
  for (const token of tokens)
    node = node !== null && typeof node === 'object' ? node[token] : undefined;
  return node !== null && typeof node === 'object' ? node.field : undefined;
}

/**
 * Verify one parsed `form-schema.json` document.
 *
 * Three stages, in this order, and all three always run so that one refusal
 * does not hide the next.
 *
 * 1. The keyword walk above, first, because it names the keyword and points at
 *    it: a forbidden keyword with its reason, and a key that is not a keyword
 *    at all (`mininum`), at the key's own location.
 * 2. The meta-schema, as data: the version stamp, the closed `format` set, the
 *    presentation vocabulary's shape.
 * 3. The document compiled as a schema, which is the only stage that can answer
 *    FORM-005. Ajv's strict mode also refuses an unknown keyword here, at the
 *    document root; stage 1 has already named the same key where it sits, and a
 *    reader comparing locations keeps the deeper one.
 *
 * @param {unknown} document a parsed JSON value, not a string
 * @returns {{ok: true} | {ok: false, problems: Array<{instancePath: string, message: string}>}}
 */
export function verifyFormSchema(document) {
  if (document === null || typeof document !== 'object' || Array.isArray(document)) {
    return {
      ok: false,
      problems: [
        {
          instancePath: '',
          message:
            'A form-schema.json document must be a JSON object. Pass the parsed ' +
            'value rather than the file contents.',
        },
      ],
    };
  }

  const problems = [...findKeywordProblems(document)];

  metaValidator ??= createInstallVerifier();
  if (!metaValidator(document)) problems.push(...toProblems(metaValidator.errors, document));

  // FORM-005, with locations: the document against the JSON Schema 2020-12 meta-schema, each
  // failure at the place in the document it names.
  documentCompiler ??= createDocumentCompiler();
  let validSchema;
  try {
    validSchema = documentCompiler.validateSchema(document);
  } catch (error) {
    problems.push({
      instancePath: '',
      message: `This could not be checked as JSON Schema 2020-12 (FORM-005): ${
        error instanceof Error ? error.message : String(error)
      }`,
    });
    validSchema = true;
  }
  if (!validSchema) {
    for (const error of documentCompiler.errors ?? []) {
      problems.push({
        instancePath: error.instancePath,
        message: `This is not valid JSON Schema 2020-12 (FORM-005): ${error.message ?? 'refused'}.`,
      });
    }
  }

  // The compile is a backstop for anything the stages above did not name, so it runs only on
  // a document they all accepted; its failure has no location.
  if (problems.length > 0) return { ok: false, problems };
  try {
    createDocumentCompiler().compile(document);
  } catch (error) {
    problems.push({
      instancePath: '',
      message: `The document is not a schema this validator will compile (FORM-005): ${
        error instanceof Error ? error.message : String(error)
      }`,
    });
  }

  return problems.length === 0 ? { ok: true } : { ok: false, problems };
}
