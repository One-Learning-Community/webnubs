// Everything the custom-field slot does, in a plain module the source walk can read.
//
// WHY THIS FILE EXISTS RATHER THAN BEING A `<script setup>` BLOCK. `no-remote-fields.test.js`
// walks this package's custom-field graph over SOURCE TEXT, matching specifiers with a
// regular expression rather than a parser — for the reason `no-lit-in-main.test.js` gives:
// a walk that imported the modules instead would resolve through Node's loader, follow a
// specifier into `node_modules`, and report success, because the module loads fine.
// Reading the files is what makes the specifier itself the thing under test.
//
// THE COST OF THAT CHOICE IS THAT THE WALK CANNOT SEE INSIDE A SINGLE-FILE COMPONENT'S
// SCRIPT BLOCK. Logic placed there is invisible to it, and the check would go on passing
// — which is worse than not having the check, because the report would be clean. So the
// component is a shell with no logic in it and every decision lives here, and
// `no-remote-fields.test.js` additionally asserts the component's thinness directly, so
// that moving resolution logic into the one place the walk is blind to is a failing test
// rather than a silent widening.
//
// This module imports `vue`, `../fields/use-field.js`, `../i18n/fill.js`, `./bindings.js`
// and `./mount.js`.

import { computed, h, onBeforeUnmount, onMounted, ref } from 'vue';
import { fill } from '../i18n/fill.js';
import { useField } from '../fields/use-field.js';
import { changedValue, customFieldBindings } from './bindings.js';
import {
  CUSTOM_FIELD_REASONS,
  CUSTOM_FIELD_STATUS,
  DEFINITION_OUTCOME,
  customFieldDiagnostic,
  resolveCustomField,
  whenCustomFieldDefined,
} from './mount.js';

/**
 * What the slot is currently rendering.
 *
 * Three, and they are mutually exclusive by construction rather than by discipline — a
 * template that could draw a placeholder beside an error is a template that eventually
 * does. `FormRoot.vue` makes the same arrangement for the three whole-form states.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const SLOT_STATE = Object.freeze({
  ready: 'ready',
  pending: 'pending',
  error: 'error',
});

/**
 * The property the layout adapter carries a custom field's element tag in.
 *
 * AUTHORING-001 puts it beside the field type, in `x-grout`, and §2's whole answer to
 * SCHEMA-02 depends on there being EXACTLY ONE member on EXACTLY ONE object that a host
 * ever reads a field element's name out of. `adapt/layout.js` reads it there and carries
 * it forward as this prop; nothing else in this package reads a tag name from anywhere.
 */
export const ELEMENT_PROP = 'element';

/**
 * The pointer of the container holding a field.
 *
 * The empty string for a top-level field, which is the whole document — and that is the
 * correct answer rather than a degenerate one: a top-level field's siblings ARE the rest
 * of the document.
 *
 * @param {string} pointer
 * @returns {string}
 */
function containerPointer(pointer) {
  const slash = pointer.lastIndexOf('/');
  return slash <= 0 ? '' : pointer.slice(0, slash);
}

/**
 * The property name a field occupies in its container.
 *
 * RFC 6901 unescaping, `~1` before `~0`, or a token containing a literal `~1` would be
 * unescaped twice. Same rule and same ordering as `editor-context.js`, because two
 * unescapers that disagree are two answers to what a pointer names.
 *
 * @param {string} pointer
 * @returns {string}
 */
function ownKey(pointer) {
  return pointer
    .slice(pointer.lastIndexOf('/') + 1)
    .replaceAll('~1', '/')
    .replaceAll('~0', '~');
}

/**
 * Everything one custom-field slot needs.
 *
 * @param {object} props The adapter's field props, plus `element`.
 * @returns {object} What the component returns from `setup`.
 */
export function useCustomFieldSlot(props) {
  const { editor, controlId, pointer, value, error } = useField(props);

  /*
   * RESOLVED ONCE, AT SETUP, RATHER THAN IN A COMPUTED PROPERTY. Both inputs are fixed
   * for the life of this component instance: the tag comes out of the adapter's tree,
   * which is deeply frozen and memoised, and the registry was fixed when the widget was
   * installed and has no way to grow (see `registry.js`). A computed property here would
   * re-run a membership test whose answer cannot change, and would suggest to a reader
   * that it could.
   */
  const resolution = resolveCustomField(props.element, editor.customFields, {
    labelKey: props.labelKey,
  });

  /** Whether a definition has arrived. Seeded from the resolution so a field whose
   * element was already registered never flashes a placeholder for one frame. */
  const defined = ref(resolution.status === CUSTOM_FIELD_STATUS.ready);

  /** Whether the bounded wait expired without one (AUTHORING-006). */
  const expired = ref(false);

  const state = computed(() => {
    if (resolution.status === CUSTOM_FIELD_STATUS.absent) return SLOT_STATE.error;
    if (expired.value) return SLOT_STATE.error;
    return defined.value ? SLOT_STATE.ready : SLOT_STATE.pending;
  });

  const diagnostic = computed(() => {
    if (resolution.diagnostic !== null) return resolution.diagnostic;
    if (!expired.value) return null;
    return customFieldDiagnostic(props.element, props.labelKey, CUSTOM_FIELD_REASONS.neverDefined);
  });

  /*
   * THE SIBLING VALUES, AS A PROPERTY, AND THIS IS A DISCLOSURE THE SPECIFICATION
   * ACCEPTS RATHER THAN MITIGATES (AUTHORING-014, AUTHORING-015).
   *
   * A field whose presentation depends on what an author typed into the field above it is
   * the ordinary case rather than an exotic one, and it has to resolve in the same task —
   * a field that had to ASK for a sibling's value would have reintroduced, one level out,
   * the round trip AUTHORING-013 exists to remove.
   *
   * The consequence is written down rather than left to be inferred, because the
   * inference an administrator would otherwise draw is wrong in the direction that
   * matters: a custom field sees the sibling set whether it declared any authoring
   * capability or not. There is no version of a property push that shows a field only
   * what it asked for. So the declaration of §10 describes what a field can DO and never
   * what it can SEE, and an administrator reading an empty declaration must not conclude
   * the field is blind to the rest of the form.
   *
   * `materialise` rather than `read`, so the object carries the edits an author has made
   * since the last structural change — otherwise a field would be shown its siblings as
   * they were when the form opened.
   */
  const siblings = computed(() => {
    const container = editor.materialise(containerPointer(pointer.value));
    if (container === null || typeof container !== 'object') return {};

    const mine = ownKey(pointer.value);
    /** @type {Record<string, unknown>} */
    const rest = {};
    for (const key of Object.keys(container)) {
      if (key !== mine) rest[key] = /** @type {Record<string, unknown>} */ (container)[key];
    }
    return rest;
  });

  const bindings = computed(() =>
    customFieldBindings(
      {
        value: value.value,
        siblings: siblings.value,
        // AUTHORING-032: the whole document the form holds, and where this field sits in it.
        config: editor.materialise(''),
        path: pointer.value,
        // Already resolved through the WIDGET FIELD catalog by the layout adapter, which
        // is the store FORM-039 keeps separate from the studio's own chrome.
        label: props.label,
        description: props.description,
        // Already resolved through the STUDIO CHROME catalog by whoever produced the
        // verdict. AUTHORING-016: the host derives validity from the field's own
        // subschema using the same validation it applies to a built-in field, and
        // AUTHORING-017 forbids the field being the source of a verdict about itself.
        errorMessage: error.value,
        required: props.required,
        invalid: error.value !== '',
        locale: editor.locale,
        reducedMotion: editor.preferences.reducedMotion,
        contrast: editor.preferences.contrast,
      },
      (event) => editor.write(pointer.value, changedValue(event)),
    ),
  );

  /**
   * UI-SPEC A-5's blur half, reached through `focusout` because `blur` does not bubble and
   * the control an author actually left is inside a shadow root the studio cannot listen
   * inside. A custom field never produces a verdict about itself (AUTHORING-017); this
   * asks the studio for one.
   *
   * A named binding rather than an inline arrow in the returned object, because the host
   * vnode below has to carry it too and two arrows would be two handlers.
   */
  const onValidate = () => editor.validate(pointer.value);

  /*
   * THE ELEMENT IS RESOLVED AS AN ELEMENT, AND NEVER THROUGH THE COMPONENT REGISTRY.
   *
   * `resolveCustomField` proves the tag is a member of the install record and hands back
   * a string. From that point on the string must be treated as an ELEMENT TAG, because
   * the moment it is handed to a component resolver the proof is discarded and replaced
   * by a preference. `<component :is="tag">` compiles to `resolveDynamicComponent(tag)`,
   * whose first act — verified against `@vue/runtime-core@3.5.41`,
   * `dist/runtime-core.cjs.js`, not against documentation — is:
   *
   *     if (isString(component)) {
   *       return resolveAsset(COMPONENTS, component, false) || component;
   *     }
   *
   * The component registry is consulted FIRST and the string is the fallback. So an
   * embedding application holding `app.component('acme-hotspot-picker', …)` for its own
   * reasons silently substitutes its component for the widget's element — and the
   * studio's property push, every key of which forces a DOM property assignment, lands on
   * that embedder's code while it occupies a widget's position in somebody's form.
   * REACHABLE WITHOUT MALICE: nobody involved has done anything wrong, and nobody is in a
   * position to notice.
   *
   * `h()` with a plain string tag never calls `resolveDynamicComponent` at all — it goes
   * straight to `createVNode`, and the only registry that then answers for what the name
   * means is the custom-element registry, which is the one `mount.js` and MODULE-016
   * argue is the single party that can answer for a tag on a page. This is the same
   * argument `adapt/builtins.js` and `library.js` make for the layout tree, where an
   * unmapped name falls through to a globally registered component; it is made a third
   * time here because this is the one path that mounts third-party code.
   *
   * `null` when there is no resolved tag. Unreachable while `state` is `error` in exactly
   * that case and the component renders the error branch instead — written anyway, so
   * that a future template which rendered this outside that branch produces nothing
   * rather than an element built from `null`.
   */
  const hostElement = computed(() =>
    resolution.tag === null
      ? null
      : h(resolution.tag, {
          class: 'wn-custom-field__host',
          // Every key here forces a DOM property assignment. See `./bindings.js` for why
          // an unforced one is a load-order race rather than a preference.
          ...bindings.value,
          onFocusout: onValidate,
        }),
  );

  /*
   * THE WAIT IS STARTED AFTER MOUNT AND ABORTED ON TEARDOWN. Started after, because
   * AUTHORING-008 forbids blocking the rest of the form on it and a render that awaited
   * would do exactly that. Aborted on teardown, because a form somebody closed would
   * otherwise hold one live timer per pending field for the rest of the budget.
   */
  const lifetime = new AbortController();

  onMounted(() => {
    whenCustomFieldDefined(props.element, editor.customFields, {
      signal: lifetime.signal,
    }).then((outcome) => {
      if (outcome === DEFINITION_OUTCOME.defined) defined.value = true;
      if (outcome === DEFINITION_OUTCOME.timeout) expired.value = true;
    });
  });

  onBeforeUnmount(() => lifetime.abort());

  /**
   * The sentence the error state renders.
   *
   * KEYED OFF THE CLOSED REASON SET, AND THE MEMBERSHIP TEST RUNS BEFORE THE KEY IS
   * BUILT. `fields/FieldDiagnostic.vue` reached the same arrangement from the same
   * constraint: a reason that arrived from anywhere but the closed set would otherwise be
   * concatenated into a catalog key, and a catalog lookup on an attacker-chosen key is a
   * lookup on an attacker-chosen key. `grant.js`'s ordering, applied to a prop.
   */
  const errorText = computed(() => {
    const record = diagnostic.value;
    if (record === null) return '';
    const known = Object.values(CUSTOM_FIELD_REASONS).includes(record.reason);
    return fill(editor.chrome(`studio.customField.${known ? record.reason : 'unknown'}`), {
      label: props.label,
      element: record.element,
    });
  });

  return {
    chrome: editor.chrome,
    controlId,
    /**
     * The field's absolute pointer, emitted on the wrapper as `data-wn-pointer`.
     *
     * IT IS WHAT MAKES AUTHORING-023 REACHABLE. The publish refusal names a field by
     * the pointer its needs-attention entry carries; `../focus-field.js` finds the
     * wrapper by that attribute, and only then does it find the host element inside
     * it and call the field's own `focus`. An identifier on the host would have done
     * the same job and would have put an IDREF target on a custom element in a
     * neighbourhood arranged to have none (A-2, AUTHORING-019).
     */
    pointer,
    bindings,
    state,
    diagnostic,
    errorText,
    /** Drives the danger rail and the wrapper's error text (A-3, AUTHORING-020). */
    error,
    /** The resolved tag, or `null`. Never the unresolved one — see `mount.js`. */
    tag: resolution.tag,
    /**
     * The host element, already built. See above for why the component renders this
     * rather than resolving a name of its own.
     */
    hostElement,
    onValidate,
  };
}
