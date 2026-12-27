// Plain functions over the form schema and the edited document. No imports, so node tests them.
//
// OWN DATA PROPERTIES ONLY. A pointer token is an unescaped fragment of a schema property name,
// which is widget-supplied, and a `$ref` fragment arrives the same way. A bare index would read
// `constructor` or `__proto__` off Object.prototype and walk into it, and a getter on a schema
// would run widget-supplied code. So every read goes through readOwn(), which answers undefined
// for an absent, inherited or accessor property (seam.js's `readOwn` argument).

/**
 * @param {unknown} source
 * @param {string} key
 * @returns {unknown}
 */
function readOwn(source, key) {
  if (source === null || typeof source !== 'object') return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(source, key);
  if (descriptor === undefined || !('value' in descriptor)) return undefined;
  return descriptor.value;
}

/** Follow one same-document `$ref` into `$defs`; anything else is returned as it is. */
function deref(formSchema, subschema) {
  const ref = readOwn(subschema, '$ref');
  if (typeof ref !== 'string' || !ref.startsWith('#/$defs/')) return subschema;
  return readOwn(readOwn(formSchema, '$defs'), ref.slice('#/$defs/'.length));
}

/** @param {string} pointer @returns {string[]} */
function tokens(pointer) {
  return pointer
    .slice(1)
    .split('/')
    .map((token) => token.replaceAll('~1', '/').replaceAll('~0', '~'));
}

/**
 * The catalog key the form schema labels a field with (`x-grout.label`), or null.
 *
 * Walks `properties`, `items` (a numeric token) and same-document `$ref`s. The caller resolves
 * the key through the studio's resolver, so a refused field is named the way the form names it.
 *
 * @param {unknown} formSchema
 * @param {unknown} pointer
 * @returns {string | null}
 */
export function labelKeyAt(formSchema, pointer) {
  if (typeof pointer !== 'string' || pointer === '' || !pointer.startsWith('/')) return null;

  let current = deref(formSchema, formSchema);
  for (const token of tokens(pointer)) {
    current = /^\d+$/.test(token) ? readOwn(current, 'items') : readOwn(readOwn(current, 'properties'), token);
    current = deref(formSchema, current);
    if (current === undefined) return null;
  }

  const label = readOwn(readOwn(current, 'x-grout'), 'label');
  return typeof label === 'string' ? label : null;
}

/** Define an own, enumerable, writable data property: `__proto__` stays data, never a prototype. */
function defineOwn(target, key, value) {
  Object.defineProperty(target, key, { value, writable: true, enumerable: true, configurable: true });
}

/** A deep copy of a JSON-shaped value, own enumerable keys only, written with defineOwn. */
function cloneData(value) {
  if (Array.isArray(value)) return value.map((entry) => cloneData(entry));
  if (value === null || typeof value !== 'object') return value;
  const copy = {};
  for (const key of Object.keys(value)) defineOwn(copy, key, cloneData(value[key]));
  return copy;
}

/**
 * Fold one FormRoot `change` into a config, returning a FRESH structure; the input is never
 * written to, and the written value is cloned in, so nothing aliases FormRoot's edit map.
 *
 * Mirrors the editor's own `write` + `setAtPointer` (packages/studio-editor/src/editor-context.js,
 * on no barrel): `''` replaces the whole document; tokens are unescaped; a missing container is
 * chosen by the NEXT token, an array for a decimal integer and an object otherwise; plain-object
 * hops read through readOwn and write through defineOwn, so a `__proto__` token is data.
 *
 * @param {unknown} config
 * @param {{pointer: string, value: unknown}} change
 * @returns {unknown}
 */
export function applyChange(config, { pointer, value }) {
  if (pointer === '') return cloneData(value);

  const path = tokens(pointer);
  const container = (token) => (/^\d+$/.test(token) ? [] : {});
  const root = config === null || typeof config !== 'object' ? container(path[0]) : cloneData(config);

  let current = root;
  for (let index = 0; index < path.length - 1; index += 1) {
    const token = path[index];
    let next = Array.isArray(current) ? current[Number(token)] : readOwn(current, token);
    if (next === null || typeof next !== 'object') {
      next = container(path[index + 1]);
      if (Array.isArray(current)) current[Number(token)] = next;
      else defineOwn(current, token, next);
    }
    current = next;
  }

  const last = path.at(-1);
  if (Array.isArray(current)) current[Number(last)] = cloneData(value);
  else if (value === undefined) delete current[last];
  else defineOwn(current, last, cloneData(value));
  return root;
}

/**
 * A fresh content envelope with one entry's config and configVersion replaced together, in one
 * literal (ENVELOPE-029). Every other entry, and every other member of that entry, is passed
 * through as it is, except `tokens` when given: the entry's theme values are set to it, and an
 * empty object removes them (ENVELOPE-036).
 *
 * @param {{widgets: Array<object>}} content
 * @param {string} widgetId
 * @param {unknown} config
 * @param {number} configVersion
 * @param {Record<string, string>} [tokens]
 * @returns {object}
 */
export function withEntryConfig(content, widgetId, config, configVersion, tokens) {
  return {
    ...content,
    widgets: content.widgets.map((entry) => {
      if (entry.widgetId !== widgetId) return entry;
      const next = { ...entry, config, configVersion };
      if (tokens === undefined) return next;
      if (Object.keys(tokens).length === 0) {
        delete next.tokens;
        return next;
      }
      return { ...next, tokens };
    }),
  };
}

/**
 * The value at a pointer, reading own data properties only; undefined when absent.
 *
 * @param {unknown} config
 * @param {string} pointer
 * @returns {unknown}
 */
export function readAt(config, pointer) {
  if (pointer === '') return config;
  let current = config;
  for (const token of tokens(pointer)) {
    current = Array.isArray(current) ? (/^\d+$/.test(token) ? current[Number(token)] : undefined) : readOwn(current, token);
    if (current === undefined) return undefined;
  }
  return current;
}

/**
 * Where an error belongs in the form. A missing required property is reported at its object,
 * with the name only in the message (the validator writes it unescaped between the outer
 * quotes); it belongs at the property itself, so the list names that field by its label and
 * the editor focuses it.
 *
 * @param {{instancePath?: unknown, keyword?: unknown, message?: unknown}} error
 */
function problemPointer(error) {
  const at = typeof error?.instancePath === 'string' ? error.instancePath : '';
  if (error?.keyword !== 'required' || typeof error.message !== 'string') return at;
  const missing = /required property "(.*)"\.?$/s.exec(error.message);
  if (missing === null) return at;
  return `${at}/${missing[1].replaceAll('~', '~0').replaceAll('/', '~1')}`;
}

/**
 * The problems to list when the FORM refuses a publish over values that are present but not
 * valid. FormRoot's own gate stops that publish and, by design, renders no summary and moves no
 * focus (the field's chrome is its whole answer), so the page lists the problems itself.
 *
 * One entry per pointer the whole-document verdict names, in its order, DEEPEST ONLY: the
 * validator also reports each failing ancestor ("Items did not match schema" at `/options`, and
 * so on up to the root), and those name no field an author edits. A pointer is dropped when
 * another listed pointer lies below it; an ancestor with nothing failing below it stays. The
 * message is the
 * field chrome's own (`messageFor`, the validation seam) when it has one, and the validator's
 * otherwise. Never empty: a refused form with nothing to name still says so.
 *
 * @param {{errors: ReadonlyArray<{instancePath: string, message: string}>}} verdict
 * @param {unknown} config
 * @param {(pointer: string, value: unknown) => string | null} messageFor
 * @returns {Array<{pointer: string, message: string}>}
 */
export function localProblems(verdict, config, messageFor) {
  const errors = verdict?.errors ?? [];
  const pointers = errors.map(problemPointer);
  const hasDescendant = (pointer) => pointers.some((other) => other !== pointer && other.startsWith(`${pointer}/`));
  const seen = new Set();
  const problems = [];
  for (const [index, error] of errors.entries()) {
    const pointer = pointers[index];
    if (seen.has(pointer) || hasDescendant(pointer)) continue;
    seen.add(pointer);
    const chrome = messageFor(pointer, readAt(config, pointer));
    problems.push({ pointer, message: typeof chrome === 'string' && chrome !== '' ? chrome : String(error?.message ?? '') });
  }
  if (problems.length === 0) {
    problems.push({ pointer: '', message: 'Some fields are marked as not valid in the form.' });
  }
  return problems;
}
