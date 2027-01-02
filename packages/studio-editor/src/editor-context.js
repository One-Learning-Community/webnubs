// The one object every field in one editor reads from, and how it gets there.
//
// PROVIDED AND INJECTED RATHER THAN THREADED THROUGH THE RENDER TREE, and the
// reason is structural rather than ergonomic. The tree between the form root and a
// field is built by `FormKitSchema` out of the layout adapter's nodes, so there is
// no place to add a prop: the intermediate components are the library's, and the
// only channel through them is a node's `props` object — which is the position
// `adapt/layout.js` proves is COMPILED for any string beginning with `$`, and which
// is therefore the last place to put a live object. Injection goes around the
// library entirely, which is what makes the widget-supplied half of the tree
// inert data and the studio-supplied half live state, with no overlap.
//
// WHY THE VALUES ARE KEYED BY JSON POINTER AND NOT NESTED. A field knows its own
// pointer and nothing else — the adapter gives it one — and a flat map keyed by
// pointer means reading a value is one lookup rather than a walk that has to agree
// with the walk that produced the pointer. It also closes a prototype question by
// construction: every pointer a field carries begins with `/`, so no pointer can
// equal `__proto__`, `constructor` or any other inherited member name. The reads
// below still go through an own-property check, because defence in depth is cheaper
// than an argument, but the guarantee is the shape of the key.
//
// OWN DATA PROPERTIES ON THE WRITE SIDE TOO, AND THAT SENTENCE IS LOAD-BEARING RATHER
// THAN DECORATIVE. A whole POINTER cannot be `__proto__`; a TOKEN inside one can, and
// so can a key in the config itself. `JSON.parse` produces `__proto__` as an own data
// property and `Object.keys` enumerates it, and a pointer token is an unescaped
// fragment of a schema property name, which is widget-supplied. `target[key] = value`
// with a key like that does not do what it reads as doing: it resolves the accessor
// `Object.prototype` inherits, replaces `target`'s prototype, and creates no own
// property — so the value is dropped from the document AND the document's prototype
// is chosen by whoever authored the content. Reading with the same bare index is the
// matching hazard: it answers `Object.prototype`, which a walk will happily descend
// into and write onto. `cloneData` and `setAtPointer` therefore define rather than
// assign, and read through `readOwn` rather than by index, wherever the target is a
// plain object. That is why the shorter form is not an available simplification.
//
// VALIDATION IS A SEAM HERE AND AN IMPLEMENTATION SOMEWHERE ELSE. This package never
// validates — that is `@webnubs/content-validate`, and a second validation path in
// the editor would be a second answer to "is this content valid", which is the
// author-time versus render-time divergence SCHEMA-03 exists to prevent. So the
// context takes a `validateField` callback and calls it; wiring it to the real
// validator is a later plan's work. The DEFAULT IS A FUNCTION THAT FINDS NOTHING
// WRONG rather than one that throws, because an editor mounted without a validator
// must still edit.
//
// This module imports `vue`, `./field-id.js`, `./i18n/resolve.js`, `./i18n/chrome-en.js`
// and `./schema/read.js`.

import { computed, inject, reactive } from 'vue';
import { createAnnouncer } from './announce.js';
import { createCustomFieldRegistry } from './custom-field/registry.js';
import { resolvePreferences } from './custom-field/bindings.js';
import { fillDefaults } from './fill-defaults.js';
import { createFieldIds } from './field-id.js';
import { fill } from './i18n/fill.js';
import { createResolver } from './i18n/resolve.js';
import { CHROME_EN } from './i18n/chrome-en.js';
import { readOwn } from './schema/read.js';

/**
 * The injection key.
 *
 * A symbol rather than a string, so that two editor packages on one page — or this
 * package and an embedding application that happened to pick the same word — cannot
 * inject into each other.
 */
export const EDITOR_CONTEXT = Symbol('wn.studio-editor.context');

/**
 * Resolve a JSON Pointer against a document.
 *
 * RFC 6901 unescaping, `~1` before `~0`, or a token containing a literal `~1`
 * would be unescaped twice. Every hop reads an own data property, so a pointer
 * naming `constructor` resolves to nothing rather than to a function.
 *
 * @param {unknown} document
 * @param {string} pointer
 * @returns {unknown} `undefined` for any pointer the document does not carry,
 *   which is the same answer as "the value is absent" — and that conflation is
 *   correct here, because an editor's question is what to put in the control.
 */
function resolvePointer(document, pointer) {
  if (pointer === '') return document;
  if (typeof pointer !== 'string' || !pointer.startsWith('/')) return undefined;

  let current = document;
  for (const token of pointer.slice(1).split('/')) {
    const key = token.replaceAll('~1', '/').replaceAll('~0', '~');
    current = Array.isArray(current) ? current[Number(key)] : readOwn(current, key);
    if (current === undefined) return undefined;
  }
  return current;
}

/**
 * The chrome resolver: the host's two catalogs, then the studio's own English
 * source, then the key.
 *
 * FOUR TIERS RATHER THAN FORM-031's THREE, and the extra one is added BELOW the
 * specified ones rather than in front of them. The order a host cares about is
 * unchanged — an administrator's override still wins, and a host chrome bundle
 * still wins over anything the studio ships. What changes is what happens when
 * both are silent: for a widget's catalog that is a missing translation and the key
 * is the right thing to render, and for the studio's own keyspace it is simply an
 * embedder who supplied no catalog, where the source text is the answer. The
 * verbatim-key tier is still there underneath, so a key absent from all three is
 * still loud.
 *
 * @param {{platform?: unknown, bundle?: unknown}} catalogs
 * @param {string} locale
 * @returns {(key: string, count?: number) => string}
 */
function chromeResolver(catalogs, locale) {
  const host = createResolver(catalogs?.platform, catalogs?.bundle, locale);
  const source = createResolver(undefined, CHROME_EN, locale);

  return function chrome(key, count) {
    const resolved = host(key, count);
    // The host resolver returns the BASE KEY when it resolves nothing, which is
    // what makes this comparison a test for "unresolved" rather than a string
    // heuristic. A host catalog whose translation is literally equal to the key
    // would fall through to the source text, which is the same string; the case is
    // reachable and harmless.
    return resolved === key ? source(key, count) : resolved;
  };
}

/**
 * Create an own data property, whatever the key is called.
 *
 * THE ONE WRITE PRIMITIVE THE TWO HELPERS BELOW USE, and it exists because
 * `target[key] = value` IS NOT A PROPERTY CREATION WHEN THE KEY IS `__proto__`.
 * That assignment resolves the accessor `Object.prototype` inherits, so it replaces
 * `target`'s prototype and creates no own property at all — the value is silently
 * lost from the document and the object acquires a prototype the content chose.
 * `Object.defineProperty` goes through `[[DefineOwnProperty]]`, which consults no
 * setter and therefore treats every key alike.
 *
 * The descriptor is `writable`, `enumerable` and `configurable` deliberately: that
 * is exactly what an ordinary assignment would have produced for every key that is
 * not the dangerous one, so nothing about the shape of the result changes.
 *
 * @param {Record<string, unknown>} target
 * @param {string} key
 * @param {unknown} value
 * @returns {void}
 */
function defineOwn(target, key, value) {
  Object.defineProperty(target, key, {
    value,
    writable: true,
    enumerable: true,
    configurable: true,
  });
}

/**
 * A deep copy of a JSON-shaped value.
 *
 * HAND-WRITTEN RATHER THAN `structuredClone`, for one reason: the values here are
 * routinely Vue reactive proxies, and the clone has to come out as plain data a
 * caller can hold and hand back. This walk reads through a proxy and writes into
 * ordinary objects, and it is total — anything that is not an array or a plain
 * object is returned as it stands, which is right for every value JSON can hold.
 *
 * Own data properties only, because the source may be an object assembled from
 * authored content and an inherited member is not part of the document.
 *
 * WHY THE READ IS A PLAIN INDEX AND THE WRITE IS NOT. `Object.keys` has already
 * answered the own-property question for the read, and the source here is routinely
 * a Vue reactive proxy — whose `getOwnPropertyDescriptor` trap is NOT implemented,
 * so a descriptor-based read would go around the proxy and register no dependency
 * (the same fact the `state` block below is written around). The WRITE has no such
 * excuse and no such constraint: the target is a fresh plain object, and a bare
 * computed assignment there does not do what it reads as doing.
 *
 * @template T
 * @param {T} value
 * @returns {T}
 */
function cloneData(value) {
  if (Array.isArray(value)) return /** @type {T} */ (value.map((entry) => cloneData(entry)));
  if (value === null || typeof value !== 'object') return value;

  /** @type {Record<string, unknown>} */
  const copy = {};
  for (const key of Object.keys(value)) {
    defineOwn(copy, key, cloneData(/** @type {Record<string, unknown>} */ (value)[key]));
  }
  return /** @type {T} */ (copy);
}

/**
 * Write a value into a cloned structure at a relative pointer, creating the
 * containers on the way.
 *
 * The container it creates is chosen by the NEXT token rather than by the value
 * being written: a token that is a decimal integer makes an array and anything else
 * makes an object. That is the only information available, and getting it wrong
 * produces an object with the keys `0` and `1` where an array belongs — a structure
 * that serialises to JSON without complaint and validates as the wrong type.
 *
 * EVERY HOP THROUGH A PLAIN OBJECT USES THE DESCRIPTOR DISCIPLINE, on both the read
 * and the write, and the read is the half that is easy to leave behind. A token here
 * derives from a schema property name, which is widget-supplied — so `__proto__` is a
 * token this can be handed. `current['__proto__']` answers `Object.prototype`, an
 * object, so the "is there already a container here" test says yes and the walk
 * descends into `Object.prototype` and writes the author's value onto it. Fixing only
 * the assignments would leave that read intact and turn a lost property into global
 * prototype pollution. `readOwn` is the same reader `resolvePointer` above uses, for
 * the same reason, on the same kind of token.
 *
 * ARRAYS KEEP INDEX ASSIGNMENT. An index is a numeric token, the array case is split
 * out already, and routing one through a property definition would stop `length` from
 * tracking the write — a semantic change where there is no hazard to answer.
 *
 * @param {unknown} root
 * @param {string} pointer A pointer relative to `root`, beginning with `/`.
 * @param {unknown} value
 * @returns {unknown} The root, which may itself have been replaced.
 */
function setAtPointer(root, pointer, value) {
  const tokens = pointer
    .slice(1)
    .split('/')
    .map((token) => token.replaceAll('~1', '/').replaceAll('~0', '~'));

  const container = (token) => (/^\d+$/.test(token) ? [] : {});
  let current = root === null || typeof root !== 'object' ? container(tokens[0]) : root;
  const result = current;

  for (let index = 0; index < tokens.length - 1; index += 1) {
    const token = tokens[index];
    const key = Array.isArray(current) ? Number(token) : token;
    let next = Array.isArray(current)
      ? current[/** @type {number} */ (key)]
      : readOwn(current, /** @type {string} */ (key));
    if (next === null || typeof next !== 'object') {
      next = container(tokens[index + 1]);
      if (Array.isArray(current)) {
        current[/** @type {number} */ (key)] = next;
      } else {
        defineOwn(
          /** @type {Record<string, unknown>} */ (current),
          /** @type {string} */ (key),
          next,
        );
      }
    }
    current = next;
  }

  const last = /** @type {string} */ (tokens.at(-1));
  if (Array.isArray(current)) {
    current[Number(last)] = value;
  } else if (value === undefined) {
    // Writing nothing takes the member out. An optional block that was emptied is absent,
    // and a key holding `undefined` is neither absent nor a value a validator can judge.
    delete (/** @type {Record<string, unknown>} */ (current)[last]);
  } else {
    defineOwn(/** @type {Record<string, unknown>} */ (current), last, value);
  }
  return result;
}

/**
 * Build the context for one editor.
 *
 * @param {object} [options]
 * @param {object | (() => object)} [options.config] The content being edited. A
 *   function is accepted so a component can hand in a live reference to a prop
 *   without this module having to know what a prop is.
 * @param {{field?: object, chrome?: object}} [options.catalogs] Each half is
 *   `{platform, bundle}`. Two stores, never merged: FORM-039.
 * @param {string} [options.locale]
 * @param {(pointer: string, value: unknown) => (string | null)} [options.validateField]
 *   The seam. Returns the error text for a field, or `null`.
 * @param {(change: {pointer: string, value: unknown}) => void} [options.onChange]
 * @param {string} [options.discriminator] Passed to {@link createFieldIds}.
 * @param {unknown} [options.installedWidget] The install verifier's record for the widget
 *   this form's schema came from. Its `customFieldTags` is the set of element names a
 *   `custom` field may resolve to, and absence means an empty set rather than a
 *   permissive one.
 * @param {{reducedMotion?: boolean, contrast?: string}} [options.preferences] What the
 *   embedder knows about the person at the keyboard. Omitted members are read from the
 *   platform's media features, which the host may do and a custom field may not.
 * @param {((request: {accept: string[], kind: string | null, pointer: string}) => Promise<{outcome: string, source?: string}>) | null} [options.pickAsset]
 *   The embedder's asset picker for built-in `asset-ref` fields, called with what the field
 *   accepts. `null` leaves the pick button disabled, with its note.
 * @param {() => unknown} [options.readFormSchema] Reads the widget's form schema, whose required
 *   fields' defaults a new list item and a new group start with.
 * @param {() => (Function | null)} [options.readPickAsset] Reads the current picker,
 *   for an embedder whose picker can change after mount. Wins over `pickAsset`.
 * @returns {object} The context. Frozen: a field reads it and calls it, and never
 *   reassigns part of it.
 */
export function createEditorContext(options = {}) {
  const {
    config = {},
    catalogs = {},
    locale = 'en',
    validateField = () => null,
    onChange = () => {},
    discriminator,
    canAnnounce = () => true,
    schedule,
    installedWidget,
    preferences,
    pickAsset = null,
  } = options;

  // A picker, or a function that reads the current one. FormRoot hands in a reader so
  // a prop that arrives after mount is still seen (the `validateField` lesson).
  const readPickAsset = options.readPickAsset ?? (() => pickAsset);

  // What the embedder's last whole check found wrong with lists. Shown on the list and kept out of
  // `state.errors`: it is the answer to a Save, so it neither stops one nor marks an item.
  const readListErrors = options.readListErrors ?? (() => null);

  // The widget's form schema, for the defaults a new list item or a new group starts with
  // (FORM-068). With none, nothing is filled in.
  const readFormSchema = options.readFormSchema ?? (() => null);

  const readConfig = typeof config === 'function' ? config : () => config;
  const nextId = createFieldIds(discriminator);

  /*
   * THE SET OF ELEMENT TAGS A CUSTOM FIELD MAY RESOLVE TO, BUILT ONCE PER EDITOR AND
   * NEVER AGAIN (AUTHORING-002, AUTHORING-004). It is derived here rather than reached
   * for by each slot, because a registry a component built for itself would be a registry
   * a component could build differently — and the property SCHEMA-02 rests on is that
   * there is ONE set, fixed when the widget was installed. An editor mounted without an
   * install record gets an empty one and every custom field renders the not-installed
   * error state naming its tag, which is loud; the alternative default is to allow
   * anything, which fails open on exactly the path this is about.
   */
  const customFields = createCustomFieldRegistry(installedWidget);

  /*
   * PUSHED AT A CUSTOM FIELD, NEVER READ BY ONE (AUTHORING-021, AUTHORING-022). Resolved
   * once here rather than per field, so every field in one editor is told the same thing.
   * The host reading a media feature is correct and the field reading the same one is
   * not — see `custom-field/bindings.js` for why that asymmetry is not arbitrary.
   */
  const resolvedPreferences = resolvePreferences(preferences);
  const announcer = createAnnouncer({ enabled: canAnnounce, schedule });
  const field = createResolver(catalogs.field?.platform, catalogs.field?.bundle, locale);
  const chrome = chromeResolver(catalogs.chrome, locale);

  /**
   * Edits, errors, and whether a publish has been attempted.
   *
   * `edits` holds only what an author has changed. The unedited value is read from
   * the config each time rather than copied in at mount, so a field is "unset"
   * because the content does not carry it — not because a seeding pass decided it
   * was — which is what makes the partial state (UI-SPEC E1) a property of the
   * content rather than of the editor's start-up.
   *
   * BOTH MAPS HAVE A NULL PROTOTYPE, which is what makes the `in` test below both
   * safe and sufficient. Every pointer a field carries begins with `/`, so none can
   * equal `__proto__` or `constructor` — but the guarantee is worth having as a
   * property of the object rather than as a property of an argument somebody has to
   * remember.
   */
  const state = reactive({
    edits: Object.create(null),
    errors: Object.create(null),
    submitted: false,
    /*
     * HOW MANY SETTLE MOMENTS HAVE HAPPENED, AND IT EXISTS SO THAT A SETTLE MOMENT
     * IS OBSERVABLE RATHER THAN INFERRED (UI-SPEC S-1).
     *
     * A settle moment is one of exactly two things and both are already here: a
     * field blur, which is `validate(pointer)`, and a publish attempt, which is
     * `submit()`. UI-SPEC A-5 fixed those two as the only moments a verdict exists
     * and every consumer since has reused that decision rather than making a
     * second one.
     *
     * THE OBVIOUS ALTERNATIVE IS TO WATCH `errors`, AND IT MISSES THE CASE THAT
     * MATTERS. An author who makes a field invalid and then puts it back before
     * blurring produces a blur at which `errors` does not change at all —
     * `validate` deletes a key that was never added, and a delete of an absent key
     * is not a reactive write. A consumer watching `errors` would therefore never
     * learn that the settle happened, and the studio's widget preview would keep
     * showing the previous document while telling the author it was stale. The
     * counter is what makes "a verdict was asked for" a fact rather than a side
     * effect somebody happens to be able to see.
     *
     * MONOTONIC AND NEVER READ FOR ITS VALUE. Nothing compares two of these; the
     * only legitimate use is to notice that it moved. `submit()` ticks it once of
     * its own accord as well as through each field it validates, so a publish
     * attempt on a form with no mounted field is still a settle moment.
     */
    settles: 0,
  });

  /** The fields currently mounted, pointer to label, so submit can validate them. */
  const mounted = new Map();

  /*
   * `Object.hasOwn` IS NOT TRACKED BY VUE'S REACTIVE PROXY, AND THAT IS WHY THE TWO
   * READERS BELOW ARE WRITTEN THE WAY THEY ARE.
   *
   * The proxy implements `get`, `has`, `ownKeys`, `set` and `deleteProperty`.
   * `Object.hasOwn(proxy, key)` goes through `[[GetOwnProperty]]`, which is the
   * `getOwnPropertyDescriptor` trap — and that one is not implemented, so the read
   * registers NO DEPENDENCY. A computed property whose only access to the map was
   * `Object.hasOwn` therefore never re-evaluated when a key was added to it.
   *
   * The symptom was as quiet as that description suggests. A publish attempt
   * validated every field, wrote nine verdicts into `errors`, and the form did not
   * change: no invalid marker, no error text, no re-render. The state was right, the
   * screen was wrong, and every assertion about the state passed.
   *
   * The two forms that ARE tracked: a plain `get`, which Vue tracks even when the
   * key is absent, and the `in` operator, which goes through the `has` trap. Each
   * reader below uses whichever of the two answers its actual question.
   */

  /**
   * @param {string} pointer
   * @returns {unknown}
   */
  function read(pointer) {
    // `in` rather than a value test, because an edit whose value is `undefined` is a
    // real edit — a number field an author cleared — and it must win over the value
    // the config still carries. Tracked through the `has` trap.
    if (pointer in state.edits) return state.edits[pointer];

    /*
     * NO EXACT EDIT, SO ASK WHETHER AN ANCESTOR WAS EDITED — AND THIS LOOP IS THE
     * WHOLE REASON A REPEATABLE GROUP WORKS.
     *
     * The edit map is flat and keyed by pointer, which is exactly right while every
     * edit is a scalar: a field writes its own pointer and reads its own pointer, and
     * no two keys overlap. A CONTAINER breaks that. Adding, removing or reordering an
     * item writes the whole array at `/cards`, and the fields inside then ask for
     * `/cards/0/term` — a key nobody wrote. Reading that against the CONFIG returns
     * the value from before the reorder, so the array is right, every state assertion
     * about it passes, and the form shows the old order. That is the same shape of
     * defect as the earlier change's reactivity finding: correct state, wrong document.
     *
     * So a read walks up to the longest edited ancestor and resolves the remainder
     * against it. The exact key still wins, which is what keeps a field's own edit
     * ahead of the container it sits in, and `write` deletes everything strictly
     * under a pointer it writes — so a stale descendant cannot outlive the container
     * that replaced it.
     *
     * Every hop is a tracked `in`, so a computed property built on this
     * re-evaluates when any ancestor is written.
     */
    let ancestor = pointer;
    for (let slash = ancestor.lastIndexOf('/'); slash > 0; slash = ancestor.lastIndexOf('/')) {
      ancestor = ancestor.slice(0, slash);
      if (ancestor in state.edits) {
        return resolvePointer(state.edits[ancestor], pointer.slice(ancestor.length));
      }
    }

    return resolvePointer(readConfig(), pointer);
  }

  /**
   * The whole value at a pointer, with every edit under it applied.
   *
   * WHY A CONTAINER NEEDS THIS AND A FIELD DOES NOT. {@link read} answers "what goes
   * in this control", and for a container that is the array or object as last
   * written. A structural operation — add an item, remove one, move one — needs
   * something else: the array as the author would see it, with the edits they have
   * made to individual fields folded in. Reordering without folding them in would
   * discard every edit made since the last structural change, which is the kind of
   * data loss an author notices only after they have published.
   *
   * The result is a fresh plain structure, so a caller can build the next array from
   * it without writing into either the config or the edit map.
   *
   * Edits are applied shallowest first, so a write to `/cards/0` lands before a write
   * to `/cards/0/term` rather than erasing it.
   *
   * @param {string} pointer
   * @returns {unknown}
   */
  function materialise(pointer) {
    const base = cloneData(read(pointer));
    const prefix = `${pointer}/`;

    const nested = Object.keys(state.edits)
      .filter((key) => key.startsWith(prefix))
      .sort((a, b) => a.length - b.length);

    let result = base;
    for (const key of nested) {
      result = setAtPointer(result, key.slice(pointer.length), cloneData(state.edits[key]));
    }
    return result;
  }

  /** `materialise('')`, recomputed only when the document changes. See `wholeConfig`. */
  const whole = computed(() => materialise(''));

  /**
   * @param {string} pointer
   * @returns {string} The error text, or `''`.
   */
  function errorFor(pointer) {
    // A plain read: absent and "not a string" are the same answer here, so there is
    // nothing an existence test would add, and `get` is tracked for a missing key.
    const message = state.errors[pointer];
    return typeof message === 'string' ? message : '';
  }

  /**
   * A value with the defaults of its required, absent fields written in.
   *
   * @param {string} pointer Where the value sits in the settings.
   * @param {unknown} value
   * @returns {any}
   */
  const withDefaults = (pointer, value) => fillDefaults(value, readFormSchema(), pointer);

  /**
   * The outermost group around a pointer that is not in the settings yet, or `null` when they are
   * all there. A stored `null` is no group: a value written inside replaces it.
   *
   * @param {string} pointer
   * @returns {string | null}
   */
  function missingGroup(pointer) {
    for (let end = pointer.indexOf('/', 1); end !== -1; end = pointer.indexOf('/', end + 1)) {
      if ((materialise(pointer.slice(0, end)) ?? null) === null) return pointer.slice(0, end);
    }
    return null;
  }

  /**
   * Take away the errors under a pointer whose values are valid now. For a value written whole,
   * which may fill a field that had been reported as empty.
   *
   * @param {string} pointer
   */
  function clearMended(pointer) {
    for (const key of Object.keys(state.errors)) {
      if (key.startsWith(`${pointer}/`) && !validateField(key, read(key))) delete state.errors[key];
    }
  }

  /**
   * Record an edit.
   *
   * UI-SPEC A-5, and the half of it that is easy to get backwards: this NEVER
   * INTRODUCES AN ERROR. It clears one, and only when the value has become valid.
   * An error that appears while somebody is still typing tells them they are wrong
   * before they have finished being right, and the field they are typing into is
   * the one field they do not need to be told about.
   *
   * @param {string} pointer
   * @param {unknown} value
   */
  function write(pointer, value) {
    const created = missingGroup(pointer);
    if (created !== null) {
      // Nothing written into a group that is not there changes nothing. A number field says so
      // while its text is only a minus sign, and that must not leave an empty group behind.
      if (value === undefined) return;
      // The group starts with its required defaults, as a new list item does, and is written whole.
      // Only now: a default the author clears later stays cleared.
      const group = setAtPointer(undefined, pointer.slice(created.length), cloneData(value));
      const filled = withDefaults(created, group);
      if (filled !== group) {
        write(created, filled);
        clearMended(created);
        return;
      }
    }

    /*
     * EVERY EDIT STRICTLY UNDER THIS POINTER IS DROPPED FIRST, and for a scalar field
     * that is a loop over nothing. It matters for a container: an array written by a
     * reorder must not be shadowed by `/cards/0/term`, an edit that named a position
     * in the array as it used to be. The value being written already carries those
     * edits — `materialise` is what the caller built it from — so keeping them would
     * apply each one twice, at the index it used to occupy.
     */
    const prefix = `${pointer}/`;
    for (const key of Object.keys(state.edits)) {
      if (key.startsWith(prefix)) delete state.edits[key];
    }

    state.edits[pointer] = value;
    onChange({ pointer, value });

    if (errorFor(pointer) !== '' && !validateField(pointer, value)) {
      delete state.errors[pointer];
    }
  }

  /**
   * Ask for a verdict. The other half of A-5: on blur, and on submit.
   *
   * @param {string} pointer
   */
  function validate(pointer) {
    // THE SETTLE MOMENT, RECORDED BEFORE THE VERDICT RATHER THAN AFTER IT. See
    // `state.settles`. It ticks whatever the verdict turns out to be, because the
    // fact a consumer needs is that the author left a field — not that leaving it
    // changed something.
    state.settles += 1;

    const verdict = validateField(pointer, read(pointer));
    if (typeof verdict === 'string' && verdict !== '') {
      state.errors[pointer] = verdict;
      /*
       * ANNOUNCED, BECAUSE AN ERROR THAT APPEARS ON BLUR APPEARS WITHOUT A FOCUS
       * CHANGE TOWARDS IT. The person who caused it has already moved on to the next
       * control, so the new text is somewhere they are not looking and nothing in
       * the platform's own model tells them about it. That is precisely what WCAG
       * 4.1.3 Status Messages is about, and UI-SPEC A-4 puts the one channel here.
       *
       * The message is enqueued rather than written: `announce.js` is what keeps a
       * publish attempt that invalidates nine fields from writing nine messages into
       * one region in one task and having eight of them never spoken.
       */
      const label = mounted.get(pointer) ?? '';
      announcer.announce(
        label === '' ? verdict : fill(chrome('studio.error.announce'), { label, message: verdict }),
      );
    } else {
      delete state.errors[pointer];
    }
  }

  /**
   * A publish attempt. Every mounted field is validated, so a field never blurred
   * shows its error for the first time here — which is the moment A-5 permits and
   * the only other one.
   */
  /**
   * Forget what was reported at a pointer, for a field that stopped counting (`use-field.js`'s
   * gate): an optional block that became absent has nothing left to be wrong.
   *
   * @param {string} pointer
   */
  function clearError(pointer) {
    delete state.errors[pointer];
  }

  function submit() {
    state.submitted = true;
    // A PUBLISH ATTEMPT IS A SETTLE MOMENT IN ITS OWN RIGHT, and the tick is here
    // rather than left to the loop below because a form with no mounted field
    // validates nothing and would otherwise report no settle at all.
    state.settles += 1;
    for (const pointer of mounted.keys()) validate(pointer);
  }

  /*
   * ERRORS ARE KEYED BY POINTER, AND A POINTER INSIDE A REPEAT NAMES A POSITION. When a
   * group reorders or removes items, the verdicts recorded against `/cards/5/front` belong
   * to whatever card now sits there unless they are moved with the card they were about.
   * `map` takes an old index and returns its new one, or `null` for an item that is gone,
   * whose errors are dropped.
   *
   * @param {string} groupPointer The repeat's absolute pointer.
   * @param {(index: number) => number | null} map
   */
  function reindexErrors(groupPointer, map) {
    const prefix = `${groupPointer}/`;
    const moved = [];
    for (const key of Object.keys(state.errors)) {
      if (!key.startsWith(prefix)) continue;
      const rest = key.slice(prefix.length);
      const slash = rest.indexOf('/');
      const segment = slash === -1 ? rest : rest.slice(0, slash);
      if (!/^(0|[1-9]\d*)$/.test(segment)) continue;
      const target = map(Number(segment));
      if (target === Number(segment)) continue;
      moved.push([
        key,
        target === null ? null : `${prefix}${target}${slash === -1 ? '' : rest.slice(slash)}`,
      ]);
    }
    const values = moved.map(([key]) => state.errors[key]);
    for (const [key] of moved) delete state.errors[key];
    moved.forEach(([, next], index) => {
      if (next !== null) state.errors[next] = values[index];
    });
  }

  /*
   * WHO WANTS TO KNOW WHICH FIELD IS ABOUT TO BE FOCUSED. A repeat in the list layout
   * keeps every item mounted but shows one, so a refusal entry naming a field inside a
   * hidden item has to have that item selected before focus can land on it. The
   * refusal calls `reveal(pointer)`, waits a tick, and focuses; each listed group
   * registers here and selects the item the pointer runs through. Each call is guarded:
   * one group that throws must not leave the others unrevealed.
   */
  /** @type {Set<(pointer: string) => void>} */
  const revealHandlers = new Set();

  /** @param {(pointer: string) => void} handler @returns {() => void} */
  function onReveal(handler) {
    revealHandlers.add(handler);
    return () => revealHandlers.delete(handler);
  }

  /** @param {string} pointer */
  function reveal(pointer) {
    for (const handler of revealHandlers) {
      try {
        handler(pointer);
      } catch {
        // A broken group stays unrevealed; the focus fallback still lands somewhere.
      }
    }
  }

  return Object.freeze({
    state,
    /** The one announcement channel. The live region renders `announcer.message`. */
    announcer,
    announce: announcer.announce,
    chrome,
    field,
    /**
     * The active locale, carried so a component can reach `Intl` for something the
     * two resolvers do not do — list conjunction, in `flattening.js`. It selects no
     * catalog: both resolvers were built with this locale's catalogs already, which
     * is what makes FORM-033 structural rather than a rule somebody enforces.
     */
    locale,
    /** The frozen install-time tag set every custom field resolves against. */
    customFields,
    /** `{reducedMotion, contrast}`, pushed at custom fields as properties. */
    preferences: resolvedPreferences,
    nextId,
    read,
    materialise,
    /**
     * The whole document as the form holds it now, for the custom fields (AUTHORING-032).
     * One copy per change, shared by every field that asks, and never the form's own data.
     *
     * @returns {unknown}
     */
    wholeConfig: () => whole.value,
    write,
    withDefaults,
    clearMended,
    errorFor,
    /** What is wrong with a list as a whole, as the embedder last found it, or `''`. */
    listErrorFor: (pointer) => {
      const found = readListErrors()?.[pointer];
      return typeof found === 'string' ? found : '';
    },
    clearError,
    validate,
    submit,
    onReveal,
    reveal,
    reindexErrors,
    register: (pointer, label = '') => mounted.set(pointer, label),
    unregister: (pointer) => mounted.delete(pointer),
    /** The embedder's asset picker, or `null`. Read live, so a later prop is seen. */
    get pickAsset() {
      const picker = readPickAsset();
      return typeof picker === 'function' ? picker : null;
    },
  });
}

/**
 * The context a field gets when nothing provided one.
 *
 * A NO-OP DEFAULT RATHER THAN A THROW, and it is the same judgement
 * `widget-base`'s discovery handshake makes about a missing host. A field rendered
 * outside a form root is a mistake, but it is a mistake somebody makes while
 * writing a test or a documentation example, and a component that explodes in that
 * situation is a component nobody can look at in isolation. It resolves chrome
 * strings from the source catalog, generates identifiers, and holds edits that go
 * nowhere.
 *
 * Memoised, so that two fields rendered loose still share one identifier
 * generator and therefore still do not collide.
 *
 * @returns {object}
 */
let orphanContext;
export function orphanEditorContext() {
  orphanContext ??= createEditorContext();
  return orphanContext;
}

/**
 * The context, from inside a component.
 *
 * @returns {ReturnType<typeof createEditorContext>}
 */
export function useEditor() {
  return inject(EDITOR_CONTEXT, null) ?? orphanEditorContext();
}

/**
 * The chrome resolver, from inside a component.
 *
 * Its own accessor because it is what almost every component needs and the only
 * thing several of them need. UI-SPEC I-3 forbids a display literal in a component,
 * so this call is what every visible string in this package goes through — which is
 * also what makes the rule checkable: `test/no-display-literals.test.js` asserts
 * that no template holds text that did not come through here.
 *
 * @returns {(key: string, count?: number) => string}
 */
export function useChrome() {
  return useEditor().chrome;
}
