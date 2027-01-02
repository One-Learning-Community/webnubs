// Reading a widget-supplied form schema safely, and reading it the same way twice.
//
// Two walks in this package traverse a form schema: the layout adapter, which
// turns it into a render tree, and the needs-attention derivation, which decides
// whether an author may publish. Both index objects with keys that arrived inside
// widget-supplied JSON, both resolve `$ref`, and both order sibling fields. Those
// three operations are written down once, here, rather than once per walk.
//
// WHY THIS FILE EXISTS RATHER THAN THE TWO WALKS EACH HAVING THEIR OWN COPY: a
// rule enforced in two places has to be written in one, and the rules below are
// security rules. Two copies of a property reader is precisely the arrangement in
// which one of them gets simplified to `source[key]` during a refactor, and the
// copy that was simplified is the one that no longer refuses `__proto__`. The
// repository already makes this argument for the `format` list in
// `@webnubs/form-schema/vocabulary`; this is the same argument about a walk
// instead of about a list.
//
// This module imports nothing. Everything downstream of it in this package
// depends on it, so anything it depended on would be a dependency of the whole
// package's schema-reading surface.

/**
 * Read an own **data** property, without invoking anything and without reaching
 * through the prototype chain.
 *
 * A form schema is authored data that arrived with a widget. `schema[key]` on
 * such an object resolves `constructor`, `__proto__`, `toString` and `valueOf` to
 * something callable on almost any object, and resolves a getter by running it.
 * Going through the descriptor answers the only question a walk actually has —
 * "did this document say anything under this name" — and answers it without
 * running the document's code.
 *
 * `'value' in descriptor` is what rejects an accessor: a schema carrying a getter
 * is not JSON, and reading it would execute widget-supplied code inside a walk
 * whose whole premise is that it does not.
 *
 * @param {unknown} source
 * @param {string} key
 * @returns {unknown} The value, or `undefined` when the property is absent, is
 *   inherited, or is an accessor.
 */
export function readOwn(source, key) {
  if (source === null || typeof source !== 'object') return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(source, key);
  if (descriptor === undefined || !('value' in descriptor)) return undefined;
  return descriptor.value;
}

/**
 * Whether an own data property is present, irrespective of its value.
 *
 * The distinction {@link readOwn} cannot make, and the one MIGRATE-041 turns on:
 * a subschema carrying `"default": false` HAS a default, and a config carrying
 * `"published": false` HAS a value. Both are invisible to a reader that reports
 * only the value, because both values are falsy and one of them is
 * indistinguishable from absent.
 *
 * @param {unknown} source
 * @param {string} key
 * @returns {boolean}
 */
export function hasOwnData(source, key) {
  if (source === null || typeof source !== 'object') return false;
  const descriptor = Object.getOwnPropertyDescriptor(source, key);
  return descriptor !== undefined && 'value' in descriptor;
}

/**
 * RFC 6901 token escaping. `~` first, or the `/` replacement's output would be
 * escaped again by the `~` pass.
 *
 * @param {string} token
 * @returns {string}
 */
export function escapeToken(token) {
  return token.replaceAll('~', '~0').replaceAll('/', '~1');
}

/**
 * Append one already-escaped-on-the-way-in token to a JSON Pointer.
 *
 * @param {string} base
 * @param {string | number} token
 * @returns {string}
 */
export function joinPointer(base, token) {
  return `${base}/${typeof token === 'number' ? token : escapeToken(token)}`;
}

/**
 * The `$ref` forms this package resolves, and the three that it refuses.
 *
 * Resolution is limited to a local pointer into the document itself — `#`
 * followed by a JSON Pointer. That covers `#/$defs/card`, which is the shape a
 * widget uses to describe a repeatable group's item once and point at it, and it
 * is the only shape either walk here has ever needed.
 *
 * Refused, each for its own reason and each reported rather than skipped:
 *
 *  - A remote reference (anything not beginning `#`). Resolving one would mean
 *    fetching a document at author time to decide what a form looks like, which
 *    makes a schema able to name a URL the studio loads. Code and content are
 *    separate privileges here, and this package resolves no URL at all.
 *  - A plain-name anchor (`#card` rather than `#/$defs/card`). It requires an
 *    `$anchor` index over the whole document; nothing in the protocol's own
 *    schemas uses one, and implementing an index nothing exercises is
 *    implementing a thing that is wrong the first time it is used.
 *  - `$dynamicRef`, which FORM-019 forbids outright and which the render-time
 *    validator does not implement either.
 *
 * @param {string} ref
 * @returns {string[] | undefined} The pointer's decoded tokens, or `undefined`
 *   when the reference is not one this package resolves.
 */
function pointerTokens(ref) {
  if (ref === '#') return [];
  if (!ref.startsWith('#/')) return undefined;

  return ref
    .slice(2)
    .split('/')
    .map((token) => decodeURIComponent(token).replaceAll('~1', '/').replaceAll('~0', '~'));
}

/**
 * The verdict a `$ref` resolution produces. Total: every input gets one of the
 * three shapes back, and none of them is a throw.
 *
 * @typedef {{kind: 'schema', schema: object}
 *   | {kind: 'unresolvable', ref: string}
 *   | {kind: 'circular', ref: string}} RefVerdict
 */

/**
 * Follow a subschema's `$ref` chain to the subschema it names.
 *
 * A subschema with no `$ref` resolves to itself. A chain is followed to its end,
 * because `{$ref: '#/$defs/a'}` where `$defs.a` is `{$ref: '#/$defs/b'}` is legal
 * and a one-hop resolver would hand back the intermediate and render nothing.
 *
 * THE RESULT IS A VERDICT RATHER THAN A THROW OR AN `undefined`, and the two
 * failure kinds are distinguished rather than merged. Both callers turn a failure
 * into something the person looking at the studio can act on — a diagnostic node
 * in the form, an entry the refusal summary can name — and "this reference points
 * at nothing" and "this reference points at itself" send a widget author to two
 * different lines of their schema. Returning `undefined` for both would collapse
 * that, and returning nothing at all would render a field-shaped hole, which is
 * the silent failure this project refuses everywhere else.
 *
 * Every hop reads through {@link readOwn}, so a `$defs` key of `__proto__` names
 * nothing rather than naming `Object.prototype`.
 *
 * @param {unknown} subschema The subschema as written, possibly a `$ref`.
 * @param {unknown} root The whole form schema, which is what a `#/…` pointer is
 *   relative to.
 * @returns {RefVerdict | undefined} `undefined` when `subschema` is not an object
 *   at all, which is a schema that describes nothing.
 */
export function resolveRef(subschema, root) {
  if (subschema === null || typeof subschema !== 'object' || Array.isArray(subschema)) {
    return undefined;
  }

  /** @type {Set<object>} Every node already on this chain, so a loop terminates. */
  const seen = new Set();
  let current = /** @type {object} */ (subschema);

  for (;;) {
    const ref = readOwn(current, '$ref');
    if (typeof ref !== 'string') return { kind: 'schema', schema: current };

    // THE MEMBERSHIP ADD IS WHAT THE LOOP NEEDS; THE MATCHING TEST IS NOT HERE.
    // Every `circular` verdict this function produces comes from the test on the
    // RESOLVED TARGET below, and it has to: `current` is only ever assigned from
    // `target`, and `target` was tested against `seen` immediately before that
    // assignment — so a test on `current` at the top of the loop can never be true.
    // It used to be here and it was removed rather than kept as defence in depth,
    // because this function's totality is something a reader is asked to verify BY
    // INSPECTION, and a reader checking that every path terminates should not have to
    // work out that one of the paths cannot be taken. A future edit that assigns
    // `current` from somewhere other than `target` is the edit that would need the
    // test back, and it is the edit that should re-read this comment.
    seen.add(current);

    const tokens = pointerTokens(ref);
    if (tokens === undefined) return { kind: 'unresolvable', ref };

    let target = root;
    for (const token of tokens) {
      target = readOwn(target, token);
    }

    if (target === null || typeof target !== 'object' || Array.isArray(target)) {
      return { kind: 'unresolvable', ref };
    }
    if (seen.has(target)) return { kind: 'circular', ref };

    current = target;
  }
}

/**
 * One entry of {@link orderedFields}.
 *
 * @typedef {{key: string, subschema: unknown, required: boolean}} FieldEntry
 */

/**
 * The `default` a field declares, read along its whole `$ref` chain: the field itself first, then
 * each subschema the chain passes through. The install check (FORM-060) walks the same links, so
 * a default it accepted is one this finds.
 *
 * @param {unknown} subschema
 * @param {unknown} root
 * @returns {{value: unknown} | null} `null` when no link names one.
 */
export function declaredDefault(subschema, root) {
  const seen = new Set();
  let link = subschema;
  while (link !== null && typeof link === 'object' && !seen.has(link)) {
    if (hasOwnData(link, 'default')) return { value: readOwn(link, 'default') };
    seen.add(link);
    const ref = readOwn(link, '$ref');
    const tokens = typeof ref === 'string' ? pointerTokens(ref) : undefined;
    if (tokens === undefined) return null;
    link = tokens.reduce((at, token) => readOwn(at, token), root);
  }
  return null;
}

/**
 * The `properties` of one object subschema, in the order a form presents them.
 *
 * FORM-011 makes `x-grout.order` an integer ordering key, ascending. FORM-012
 * fixes the tie-break: fields carrying equal `order` values, and fields carrying
 * none, are presented in the order their subschemas are declared.
 *
 * THE TIE-BREAK IS REQUIRED RATHER THAN NICE, and the reason is worth stating
 * because a sort that ignores it looks correct in every test anyone writes. Two
 * fields at the same `order` with no stated tie-break fall through to whatever
 * order a host's JSON parser and its own data structures happen to produce. That
 * is stable enough to look right during development and not stable enough to
 * rely on — so an author who writes down where a field is cannot be sure it will
 * be there tomorrow, and describing a form to a colleague stops working.
 *
 * The index is carried into the comparator explicitly rather than leaning on
 * `Array.prototype.sort` being stable. It has been stable since ES2019 and would
 * give the same answer; the difference is that a reader of this file can see the
 * rule, and a reader of the shorter version has to know a specification fact to
 * know whether the code implements FORM-012 or merely happens to.
 *
 * WHERE AN UNANNOTATED FIELD GOES RELATIVE TO AN ANNOTATED ONE IS A CHOICE THIS
 * FILE MAKES AND THE SPECIFICATION DOES NOT. FORM-012 fixes the order of
 * unannotated fields among themselves and says nothing about their position
 * relative to a field carrying `order: 10`. They are placed after every annotated
 * field, so that a schema which annotates nothing is presented entirely in
 * declaration order — the common case — and so that the fields an author
 * deliberately positioned stay contiguous. Recorded here because a reader would
 * otherwise have to guess whether it was decided or inherited.
 *
 * A KNOWN LIMIT OF "DECLARATION ORDER" IN JAVASCRIPT, stated rather than
 * discovered: `Object.keys` returns integer-like keys first, in ascending numeric
 * order, whatever order the document declared them in. A widget whose properties
 * are named `"1"` and `"0"` therefore loses its declaration order on the way
 * through `JSON.parse`, before this function ever sees it. There is no repair
 * available here — the information is gone — and no widget has such a schema. It
 * is written down so that the day one does, the cause is one search away.
 *
 * @param {unknown} objectSchema An already-`$ref`-resolved object subschema.
 * @returns {FieldEntry[]}
 */
export function orderedFields(objectSchema) {
  const properties = readOwn(objectSchema, 'properties');
  if (properties === null || typeof properties !== 'object' || Array.isArray(properties)) {
    return [];
  }

  const requiredList = readOwn(objectSchema, 'required');
  const required = new Set(
    Array.isArray(requiredList) ? requiredList.filter((name) => typeof name === 'string') : [],
  );

  const decorated = Object.keys(properties).map((key, index) => {
    const subschema = readOwn(properties, key);
    const order = readOwn(readOwn(subschema, 'x-grout'), 'order');

    return {
      key,
      subschema,
      required: required.has(key),
      index,
      // An `order` that is not an integer is not an order. FORM-011 makes it an
      // integer, the install gate refuses a schema where it is not, and content
      // reaches a studio by routes that never passed that gate — so a string or a
      // float is treated as absent here rather than coerced into a position
      // nobody wrote.
      order: Number.isInteger(order) ? /** @type {number} */ (order) : Number.POSITIVE_INFINITY,
    };
  });

  decorated.sort((a, b) => (a.order === b.order ? a.index - b.index : a.order - b.order));

  return decorated.map(({ key, subschema, required: isRequired }) => ({
    key,
    subschema,
    required: isRequired,
  }));
}
