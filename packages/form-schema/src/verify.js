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

import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import metaSchema from '../schemas/form-schema.meta.schema.json' with { type: 'json' };
import xWebnubsSchema from '../schemas/x-grout.schema.json' with { type: 'json' };
import xWebnubsRootSchema from '../schemas/x-grout-root.schema.json' with { type: 'json' };
import { FORBIDDEN_KEYWORDS, FORBIDDEN_KEYWORD_NAMES } from './vocabulary.js';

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
  ajv.addSchema(xWebnubsSchema);
  ajv.addSchema(xWebnubsRootSchema);
  // Either shape as a keyword: where each may appear is the meta-schema's business (FORM-044
  // keeps `name` to the root), and compiling the document only asks whether a value is one.
  ajv.addKeyword({
    keyword: 'x-grout',
    metaSchema: { anyOf: [{ $ref: xWebnubsSchema.$id }, { $ref: xWebnubsRootSchema.$id }] },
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
let metaValidator;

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
 * Walk the whole parsed document and report the forbidden keywords wherever they
 * appear, each with the reason that applies to it.
 *
 * WHY THIS EXISTS ALONGSIDE THE META-SCHEMA, which forbids the two dynamic
 * keywords: the meta-schema's recursion works by enumerating the applicator
 * positions a subschema can occupy, and an enumeration that misses a position
 * fails OPEN — the keyword sits somewhere the recursion never reaches, the
 * document validates clean, and the gate reports success. This walk cannot miss
 * a position because it enumerates none. If the two ever disagree, the walk is
 * right and the meta-schema has a hole.
 *
 * It also produces the better message. Ajv's `not` reports `must NOT be valid`,
 * which names neither the keyword nor what to do about it; this names the
 * keyword, the pointer it appeared at, and the requirement.
 *
 * The walk is total, and the cost of that is deliberate and worth stating: a
 * `default` or `const` value that happens to be an object with a key named
 * `$dynamicRef` is refused too, even though no keyword is being used. That is
 * the direction to err in. A widget author can rename a configuration key; a
 * hole in an enumeration cannot be renamed.
 *
 * Keys are read with `Object.entries` rather than by indexing with a key that
 * arrived from widget-supplied JSON. The ordering is the security property
 * rather than a stylistic preference: a string like `constructor` or
 * `__proto__` used as an index resolves to something callable on almost any
 * object, and `entries` never performs an index operation at all.
 *
 * The per-keyword reason is looked up the same way, and for the same reason.
 * Membership is tested against `FORBIDDEN_KEYWORD_NAMES` FIRST; only a key
 * proven to be one of four literal strings is used to find its entry, and the
 * lookup is a linear `find` over a frozen array rather than an index into a map
 * — a map indexed by a key from widget-supplied JSON is precisely what the
 * paragraph above forbids, and reintroducing it to save a message lookup would
 * be trading the security property for nothing.
 *
 * @param {unknown} document
 * @returns {Array<{instancePath: string, message: string}>}
 */
function findForbiddenKeywords(document) {
  /** @type {Array<{instancePath: string, message: string}>} */
  const problems = [];
  const seen = new WeakSet();

  /**
   * @param {unknown} node
   * @param {string} pointer
   */
  const walk = (node, pointer) => {
    if (node === null || typeof node !== 'object') return;
    // A parsed JSON document is acyclic, but this function is exported behaviour
    // reachable with a hand-built object, and a gate that overflows the stack
    // has failed in the one way it must not: by crashing instead of refusing.
    if (seen.has(node)) return;
    seen.add(node);

    if (Array.isArray(node)) {
      for (const [index, child] of node.entries()) walk(child, `${pointer}/${index}`);
      return;
    }

    for (const [key, child] of Object.entries(node)) {
      const childPointer = `${pointer}/${escapePointerToken(key)}`;
      // Membership FIRST, against the names alone. Only a key already proven to
      // be one of the four is used to find the entry carrying its reason.
      if (FORBIDDEN_KEYWORD_NAMES.includes(key)) {
        const entry = FORBIDDEN_KEYWORDS.find((candidate) => candidate.keyword === key);
        problems.push({
          instancePath: childPointer,
          message: `${key} is not permitted in a form schema (${entry.requirement}). ${entry.reason}`,
        });
      }
      walk(child, childPointer);
    }
  };

  walk(document, '');
  return problems;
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
function toProblems(errors) {
  return (errors ?? [])
    .filter((error) => !(error.keyword === 'if' && error.schemaPath.endsWith('/if')))
    .map((error) => ({
      instancePath: error.instancePath,
      message: error.message ?? 'refused by the form schema meta-schema',
    }));
}

/**
 * Verify one parsed `form-schema.json` document.
 *
 * Three stages, in this order, and all three always run so that one refusal
 * does not hide the next.
 *
 * 1. The total walk above, first, because it produces the message that names
 *    the keyword.
 * 2. The meta-schema, as data: the version stamp, the closed `format` set, the
 *    presentation vocabulary's shape.
 * 3. The document compiled as a schema, which is the only stage that can answer
 *    FORM-005 and the only one where strict checking is observable. A
 *    misspelled standard keyword is structurally invisible to stages 1 and 2 —
 *    `mininum` is just an unknown member — and is caught here.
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

  const problems = [...findForbiddenKeywords(document)];

  metaValidator ??= createInstallVerifier();
  if (!metaValidator(document)) problems.push(...toProblems(metaValidator.errors));

  try {
    createDocumentCompiler().compile(document);
  } catch (error) {
    problems.push({
      instancePath: '',
      message:
        `The document is not a schema this validator will compile (FORM-005): ${
          error instanceof Error ? error.message : String(error)
        }`,
    });
  }

  return problems.length === 0 ? { ok: true } : { ok: false, problems };
}
