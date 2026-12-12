// Every decision the preview panel makes, in a plain module.
//
// WHY THIS FILE EXISTS RATHER THAN A SCRIPT BLOCK, WHICH IS A SECURITY PROPERTY AND NOT A
// STYLE. `test/no-remote-fields.test.js` proves the studio's element-mount path resolves no
// address by WALKING ITS SOURCE TEXT, matching specifiers with a regular expression rather
// than a parser — the right choice, for the reason `no-lit-in-main.test.js` gives — and it
// has one consequence: IT CANNOT READ A SINGLE-FILE COMPONENT'S SCRIPT BLOCK.
// `CustomFieldSlot.vue`'s header states the same rule for the same reason. Logic placed in
// `../PreviewPanel.vue` is logic no absence check in this package can see, and a check that
// reports clean because it read nothing is worse than no check at all.
//
// THIS PACKAGE HOLDS A TAG NAME, NEVER AN ADDRESS AND NEVER A FRAMEWORK. The tag arrives
// as a prop from the application (D-22's consumer), nothing here resolves it to a module,
// and `packages/studio-editor` gains no dependency on Lit — the widget's element is
// whatever the page already registered under that name, which is the only registry
// MODULE-016 accepts as answering for what a tag means on a page.
//
// THE ELEMENT IS CREATED WITH A STRING TAG AND NEVER THROUGH THE COMPONENT REGISTRY.
// `custom-field/slot.js:199-231` makes the argument in full against quoted
// `@vue/runtime-core@3.5.41` source and it is not re-derived here: `resolveDynamicComponent`
// consults the COMPONENT registry first and falls back to the string, so an embedding
// application holding a component under the widget's tag name would silently occupy the
// widget's position and receive the property push — reachable without malice, and nobody
// involved is in a position to notice. `h()` with a plain string goes straight to
// `createVNode`.
//
// This module imports `vue`, `../custom-field/bindings.js`, `../custom-field/mount.js`,
// `../editor-context.js`, `../i18n/fill.js`, `./document.js`, `./host.js` and
// `./preferences.js`.

import {
  computed,
  defineComponent,
  h,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
  withDirectives,
} from 'vue';
import { FORCE_PROPERTY } from '../custom-field/bindings.js';
import { DEFINITION_OUTCOME, whenCustomFieldDefined } from '../custom-field/mount.js';
import { useEditor } from '../editor-context.js';
import { fill } from '../i18n/fill.js';
import { isPreviewStale, materialisePreviewDocument } from './document.js';
import { createPreviewHost } from './host.js';
import { contrastKey, motionKey, resolvePreviewPreferences } from './preferences.js';
import { resolveTokens } from '@webnubs/content-validate/tokens';

/**
 * The registry the definition wait is asked about, and it answers yes to everything.
 *
 * THIS IS NOT AUTHORING-002's MEMBERSHIP TEST BEING DEFEATED — IT IS A DIFFERENT QUESTION
 * BEING ASKED, and the distinction is worth three sentences because the shape looks
 * identical.
 *
 * A custom field's element name arrives inside WIDGET-SUPPLIED JSON, as `x-grout.element`,
 * so `custom-field/registry.js`'s frozen install-time set is what stands between a name
 * somebody wrote in a schema and an element factory that is total. The preview's tag
 * arrives as a PROP FROM THE APPLICATION THAT OWNS THE PAGE — the same party that
 * installed the widget and loaded its module — so there is no untrusted step between the
 * two for a set to gate.
 *
 * AND THE REAL SET WOULD GIVE THE WRONG ANSWER, which is the part that makes this a
 * category error rather than a relaxation. `customFieldTags` holds the widget's AUTHORING
 * controls. The preview mounts the widget's own root element, which is not a custom field
 * and must never be in that set — so consulting it would report the element absent
 * immediately, for every widget, forever.
 */
const ANY_TAG = Object.freeze({ has: () => true });

/**
 * What the panel can be showing. Three, and the mounted one carries the staleness notice,
 * the standing note and the readout on top of the stage.
 *
 * There is deliberately NO LOADING MEMBER and the absence is structural rather than an
 * omission (S-9). `FormRoot` gates the whole panel on `ready`, by which point the bundle,
 * the schema and the catalogs have all resolved, and it already draws the one loading
 * chrome this screen gets. A second skeleton would be two loading chromes for one load,
 * and a preview skeleton would have to guess the block size of a third party's widget and
 * then jump when the guess was wrong.
 */
export const PREVIEW_STATE = Object.freeze({
  nothing: 'nothing',
  neverDefined: 'never-defined',
  mounted: 'mounted',
});

/**
 * The stage, and the widget element inside it.
 *
 * A COMPONENT RATHER THAN A FRAGMENT OF THE PANEL'S TEMPLATE, and the reason is the
 * prohibition above. A vnode built here cannot be handed back to a template without
 * `<component :is="…">`, which compiles to `resolveDynamicComponent` — the one call the
 * mount path must never make. Rendering the stage from a render function in a plain module
 * keeps the string tag on the `h()` path and keeps the panel a shell.
 *
 * V-7: THE STAGE IS THE REST OF THE PANEL'S BOUNDARY AND THE WIDGET IS ITS ONLY ELEMENT
 * CHILD. The heading, the notice, the note and the readout all stay outside it, drawn
 * from studio tokens; `tokens.css` resets the studio's token layer AT this element so the
 * widget renders against its own documented fallbacks rather than against the authoring
 * tool's palette. Two token regimes, one boundary.
 *
 * THE WIDGET BEING THE ONLY ELEMENT CHILD IS ALSO WHAT THE READ-BACK RESTS ON: `report`
 * below reaches it as `stage.firstElementChild`, so anything added inside the stage would
 * silently become the thing the readout reports on.
 */
export const PreviewStage = defineComponent({
  name: 'WnPreviewStage',
  props: {
    /** The element tag, verbatim. A NAME, never an address. */
    tag: { type: String, required: true },
    /**
     * The property bag. Every key carries {@link FORCE_PROPERTY}; see `properties` below
     * for why not one of them lets the framework decide.
     */
    properties: { type: Object, required: true },
    /**
     * The discovery attach, called with the stage BEFORE the element is inserted. See the
     * directive below for why nothing later will do.
     */
    attach: { type: Function, required: true },
    /**
     * The read-back, called with the stage after the element has taken its properties.
     *
     * F-3: THE READOUT IS COMPUTED FROM THE ELEMENT AND NEVER FROM THE EXPRESSION THAT
     * DID THE PUSHING. A readout built from `properties` below would agree with itself
     * whatever happened in between — including the push failing outright — which makes
     * it decoration. Handing the stage back so the panel can read the element's own
     * three properties is what makes it evidence.
     */
    report: { type: Function, required: true },
  },
  setup(props) {
    /** @type {(() => void) | null} */
    let detach = null;

    /*
     * A DIRECTIVE'S `created` HOOK, AND NOT `onMounted`, AND NOT A TEMPLATE REF. V-10: the
     * discovery event is dispatched from the widget's `connectedCallback` and expects a
     * SYNCHRONOUS answer during dispatch — the widget reads the event's two fields the
     * instant the dispatch returns, and no fields means no host. So the listener has to be
     * on the stage before the stage enters the document.
     *
     * READ OUT OF `@vue/runtime-core@3.5.41`, `dist/runtime-core.cjs.js`, `mountElement`,
     * rather than out of the documentation, because the ordering is the whole point:
     * `hostCreateElement` → `mountChildren` → `invokeDirectiveHook(…, 'created')` →
     * props → `invokeDirectiveHook(…, 'beforeMount')` → `hostInsert`. The element is
     * constructed during `mountChildren` and inserted into this detached stage, which
     * connects nothing; the whole subtree connects when `hostInsert` puts the stage into
     * the document, and both directive hooks run before that call.
     *
     * `onMounted` and a template ref both run through `queuePostRenderEffect`, which is
     * AFTER `hostInsert` — so both are too late, and the failure is silent in exactly the
     * way V-9 describes: the widget falls back to the default host, which reads the media
     * features itself and delivers this machine's preferences while the studio believes it
     * delivered its own. A wrong preview that looks right is the failure this phase exists
     * to prevent.
     */
    const stageDirective = {
      created: (el) => {
        detach = props.attach(el);
        /*
         * READ BACK IN `created`, WHICH IS ALREADY AFTER THE ELEMENT HAS ITS PROPERTIES.
         * The ordering quoted above is the whole reason this is the right hook and not a
         * later one: `mountChildren` runs BEFORE `created`, and it mounts each child
         * completely — element created, props patched — so by the time this line runs the
         * widget exists and holds the three values. It is also still before `hostInsert`,
         * so the readout's first render and the widget's first render are the same paint.
         */
        props.report(el);
      },
      // Every later document update patches the element in place rather than replacing
      // it (V-4), so this is the only other moment its properties can have moved.
      updated: (el) => props.report(el),
      unmounted: () => {
        if (detach !== null) detach();
        detach = null;
      },
    };

    // Belt as well as braces: the directive's `unmounted` covers the ordinary teardown,
    // and this covers a stage removed by a parent that never invoked it. A listener left
    // on a detached node is not a leak the platform reports.
    onBeforeUnmount(() => {
      if (detach !== null) detach();
      detach = null;
    });

    return () =>
      withDirectives(
        h('div', { class: 'wn-preview__stage' }, [
          // THE TAG IS A STRING AND THE PROPS ARE A BAG. Nothing between this call and
          // `createVNode` consults a component registry.
          h(props.tag, props.properties),
        ]),
        [[stageDirective]],
      );
  },
});

/**
 * The two staleness variants, by chrome key.
 *
 * A FROZEN MAP RATHER THAN A KEY BUILT FROM A CONDITION, for `MigrationNotice.vue`'s
 * reason and `preferences.js`'s: a key assembled at the call site is a key no catalog
 * check can see, and a missing one resolves to nothing an author can read, silently.
 * Two members is enough to make the habit worth keeping.
 */
export const STALE_KEYS = Object.freeze({
  editing: 'studio.preview.stale.editing',
  incomplete: 'studio.preview.stale.incomplete',
});

/**
 * The three terms of the readout, in the order E4 fixes them.
 *
 * THE COUNT IS EXACTLY THREE AND CANNOT VARY, because A11Y-010 and A11Y-011 name
 * exactly three properties between them. There is no zero case, no one case and no
 * plural copy — a counted heading here would be a count that never changes.
 */
const READOUT_TERMS = Object.freeze([
  'studio.preview.pref.language',
  'studio.preview.pref.motion',
  'studio.preview.pref.contrast',
]);

/**
 * Every decision the panel makes.
 *
 * @param {{tag: string, waitMs: number, formSchema: object | null}} props The panel's
 *   props. `tag` is the element name the bundle declared, already resolved by the
 *   application; `formSchema` is the widget's own, which is what the whole-document
 *   acceptance test is made against.
 * @returns {object} What `PreviewPanel.vue` returns from `setup`.
 */
export function usePreview(props) {
  const editor = useEditor();
  const host = createPreviewHost(editor);

  /*
   * RESOLVED ONCE, AT SETUP, BECAUSE BOTH INPUTS ARE FIXED FOR THE LIFE OF THE EDITOR.
   * `editor.preferences` is `editor-context.js:318`'s single resolution — every field in
   * one editor is told the same thing, and so is the preview — and `editor.locale`
   * selects no catalog and does not change. A computed property here would re-run a
   * mapping whose answer cannot change and would suggest to a reader that it could.
   */
  const preferences = resolvePreviewPreferences(editor.preferences, editor.locale);

  /**
   * The document currently on the element, or `null` if nothing has ever been mounted.
   *
   * `shallowRef` because the value is handed straight to a third party's element as a
   * property: a deeply reactive proxy would put Vue's proxy in the widget's hands, and a
   * widget that stored it would be holding a handle on the editor's reactivity rather
   * than on a plain document.
   *
   * @type {import('vue').ShallowRef<unknown>}
   */
  const mountedDocument = shallowRef(null);

  /**
   * The wait's lifetime. Aborted on teardown, because a panel somebody navigated away from
   * would otherwise hold a live timer for the rest of the budget — `custom-field/slot.js`'s
   * reason, one surface over.
   */
  const lifetime = new AbortController();
  onBeforeUnmount(() => lifetime.abort());

  /**
   * Which staleness variant the notice would show, latched at the last settle moment.
   *
   * S-4: SELECTED BY STATE THAT ONLY CHANGES AT A SETTLE MOMENT, WHICH COSTS NOTHING
   * BECAUSE THE STUDIO ALREADY WORKS THAT WAY. `state.errors` is populated on blur and
   * on submit and at no other time, so a variant derived from it is constant within one
   * field visit for free — no second latch, no new mechanism. Recorded in a ref rather
   * than recomputed on every change so that the "for free" is a property of the code and
   * not of a coincidence somebody could remove.
   *
   * @type {import('vue').Ref<string>}
   */
  const staleKey = ref(STALE_KEYS.editing);

  /**
   * Recompute what the element should be showing.
   *
   * CALLED AT A SETTLE MOMENT AND NOWHERE ELSE (S-1). If the materialised document
   * validates whole it is assigned to the element's `config`; if it does not, the
   * element's `config` is left EXACTLY as it was, which is what makes the widget's own
   * error state unreachable rather than rare (S-5).
   *
   * @returns {void}
   */
  function settle() {
    const outcome = materialisePreviewDocument(editor, props.formSchema, props.metadata);
    staleKey.value = outcome.incomplete ? STALE_KEYS.incomplete : STALE_KEYS.editing;
    if (outcome.renderable) mountedDocument.value = outcome.document;
  }

  settle();

  /*
   * THE TWO SETTLE MOMENTS, AND THEY ARE THE STUDIO'S OWN RATHER THAN A THIRD ONE
   * INVENTED HERE. `state.settles` ticks in `editor.validate` — the blur handler every
   * field wrapper emits into — and in `editor.submit`. Watching it is what makes this
   * unit reuse UI-SPEC A-5's decision about when a verdict exists instead of making a
   * second decision that would then have to be kept in step with it.
   *
   * NO DEBOUNCE, NO TIMER, NO INTERVAL, and the absence is the requirement rather than
   * an economy. A number here would need a unit, a rounding rule, a justification and a
   * test that sleeps; and a debounce short enough to feel live is a debounce that
   * validates half-typed documents, which is precisely S-2.
   */
  watch(() => editor.state.settles, settle);

  /**
   * Whether the bounded wait for a definition expired without one (V-8).
   *
   * @type {import('vue').Ref<boolean>}
   */
  const expired = ref(false);

  /*
   * THE ELEMENT IS MOUNTED WHILE THE DEFINITION IS STILL ARRIVING, AND ONLY AN EXPIRED
   * WAIT REPLACES IT WITH THE NEVER-AVAILABLE LINE. `CustomFieldSlot.vue` reached the same
   * arrangement from the same constraint and it is worth stating why the obvious
   * alternative — a synchronous registry read that decides once — is wrong.
   *
   * FIRST, IT WOULD BE THE COLD PATH REMOVED RATHER THAN HANDLED. An element Vue creates
   * AFTER its definition is registered upgrades inside `document.createElement`, so
   * `key in el` is already true and an unforced binding works. A panel that refused to
   * render until the definition arrived would therefore only ever exercise the warm path,
   * and the load-order race the forcing prefix exists to defeat would be untestable and
   * unnoticed until it reached somebody's first page load. `test/preview.test.js` mounts
   * COLD precisely because this branch exists.
   *
   * SECOND, "NEVER BECAME AVAILABLE" IS PAST TENSE AND THE COPY MEANS IT (C-5). The
   * sentence is `studio.customField.element-never-defined`'s with the field clause
   * removed, and that one is produced by an EXPIRED WAIT, not by a first read. Reporting
   * it before waiting would tell an author a bundle was broken while it was still loading.
   *
   * THERE IS STILL NO PLACEHOLDER AND NO SKELETON DURING THE WAIT (S-9). The panel is
   * gated on `ready`, so in every real embedding the definition is already registered when
   * this runs and the window is empty; drawing a shape for a moment that does not occur
   * would be a second loading chrome guessing a third party's block size.
   */
  onMounted(() => {
    if (globalThis.customElements?.get(props.tag) !== undefined) return;

    whenCustomFieldDefined(props.tag, ANY_TAG, {
      timeoutMs: props.waitMs,
      signal: lifetime.signal,
    }).then((outcome) => {
      if (outcome === DEFINITION_OUTCOME.timeout) expired.value = true;
    });
  });

  /*
   * THE NEVER-AVAILABLE STATE IS DECIDED BEFORE THE NOTHING-YET STATE, AND THE ORDER IS AN
   * ARGUMENT RATHER THAN AN ACCIDENT. A missing element is a packaging fault that no
   * amount of authoring will fix; reporting "nothing to preview yet" over it would tell an
   * author to keep writing towards a preview that can never appear, and they would spend
   * real time on it before anybody worked out why. C-5's sentence names the artifact and
   * blames nobody, which is what makes it actionable by the person who can act on it.
   */
  const state = computed(() => {
    if (expired.value) return PREVIEW_STATE.neverDefined;
    if (mountedDocument.value === null) return PREVIEW_STATE.nothing;
    return PREVIEW_STATE.mounted;
  });

  /**
   * The property bag, and EVERY KEY FORCES A DOM PROPERTY ASSIGNMENT.
   *
   * `custom-field/bindings.js`'s header carries the measurement and it is the same hazard
   * here: Vue's `shouldSetAsProp` ends in `return key in el`, so before a custom element
   * upgrades every one of these is `false` and an unforced binding calls `setAttribute`.
   * A boolean would arrive as characters, and characters are truthy in both directions —
   * a widget asked for no animation would animate, and nothing would report an error. The
   * defect appears on a cold load and vanishes on a hot reload, which is why it reads as
   * an intermittent widget fault rather than as a binding mistake, and why
   * `test/preview.test.js` mounts COLD.
   *
   * The prefix is on EVERY key, including the strings, for that file's reason: a rule of
   * the form "prefix the ones that need it" requires every future editor to classify a
   * value correctly, and the classification is wrong exactly when a value that used to be
   * a string starts being an object.
   *
   * THE THREE PREFERENCES ARE FLAT PROPERTIES AND NOT A `preferences` OBJECT (D-02). D5-5
   * is the measured cost of the other shape: an object under that name silently overwrote
   * the MCQ's own `preferences()` method and made it unmountable.
   */
  const properties = computed(() =>
    Object.freeze({
      [`${FORCE_PROPERTY}config`]: mountedDocument.value,
      [`${FORCE_PROPERTY}contentLanguage`]: preferences.contentLanguage,
      [`${FORCE_PROPERTY}reducedMotion`]: preferences.reducedMotion,
      [`${FORCE_PROPERTY}contrast`]: preferences.contrast,
    }),
  );

  /**
   * The sentence the never-available state renders.
   *
   * `fill` into an already-resolved catalog string, so the tag is rendered verbatim (C-8)
   * and the studio never builds a key out of it.
   */
  const errorText = computed(() =>
    fill(editor.chrome('studio.preview.element-never-defined'), { element: props.tag }),
  );

  /**
   * The three properties as the ELEMENT holds them, or `null` before it has been read.
   *
   * `shallowRef` for `mountedDocument`'s reason one remove: nothing in here needs deep
   * reactivity, and the object is replaced wholesale or not at all.
   *
   * @type {import('vue').ShallowRef<Readonly<Record<string, unknown>> | null>}
   */
  const delivered = shallowRef(null);

  /**
   * Read the three back off the element on the stage.
   *
   * THE COMPARISON BEFORE THE ASSIGNMENT IS LOAD-BEARING AND NOT AN OPTIMISATION. This
   * is called from a directive's `updated` hook, so an unconditional assignment of a
   * fresh object would invalidate the panel, re-render it, run `updated` again and never
   * settle. Comparing the three values first makes the fixed point reachable.
   *
   * @param {Element} stage
   * @returns {void}
   */
  /**
   * The author's theme values on the widget, through the same resolver the viewer uses: only
   * declared tokens, only values of their syntax, and no colour while the preview asks for
   * more contrast (A11Y-030). Set with `style.setProperty`, so a strict style policy holds.
   */
  const staged = shallowRef(/** @type {HTMLElement | null} */ (null));
  watch(
    [staged, () => props.tokens, () => props.tokenDeclarations, () => preferences.contrast],
    ([element, tokens, declared, contrast]) => {
      if (element === null) return;
      const { values } = resolveTokens(declared, { author: tokens, contrast });
      for (const { name } of Array.isArray(declared) ? declared : []) {
        if (typeof name !== 'string') continue;
        if (Object.hasOwn(values, name)) element.style.setProperty(name, values[name]);
        else element.style.removeProperty(name);
      }
    },
    { deep: true },
  );

  function report(stage) {
    // V-7: the widget is the stage's only element child, so this is it. A `null` here
    // means the stage rendered no element, which is a state the panel does not have —
    // and returning rather than writing `undefined`s keeps the readout absent instead of
    // rendering three blanks.
    const element = stage.firstElementChild;
    if (element === null) return;
    if (staged.value !== element) staged.value = element;

    const next = {
      contentLanguage: element.contentLanguage,
      reducedMotion: element.reducedMotion,
      contrast: element.contrast,
    };
    const held = delivered.value;
    if (
      held !== null &&
      held.contentLanguage === next.contentLanguage &&
      held.reducedMotion === next.reducedMotion &&
      held.contrast === next.contrast
    ) {
      return;
    }
    delivered.value = Object.freeze(next);
  }

  /**
   * The three rendered rows, or `null` while there is no element to have read.
   *
   * EVERY VALUE RESOLVES THROUGH A FROZEN MAP EXCEPT THE LANGUAGE TAG, WHICH IS
   * RENDERED VERBATIM. C-9's rule and C-8's exception: an unrecognised `contrast` gets
   * the not-preferred label, which is the same fallback D-06 requires of a widget, so
   * the readout and the widget agree about what an unknown value means without either
   * asking the other; and a BCP-47 tag is an identifier displayed as itself, because a
   * language-name lookup would need a catalog of every language in every language.
   *
   * `verbatim` IS CARRIED PER ROW RATHER THAN INFERRED IN THE TEMPLATE. A template that
   * decided which of three rows to resolve would be a template making a decision, which
   * is the arrangement `FormRoot.vue:432` records the trap for.
   */
  const readout = computed(() => {
    const held = delivered.value;
    if (held === null) return null;
    return Object.freeze([
      Object.freeze({ term: READOUT_TERMS[0], value: String(held.contentLanguage ?? '') }),
      Object.freeze({
        term: READOUT_TERMS[1],
        value: editor.chrome(motionKey(held.reducedMotion)),
      }),
      Object.freeze({ term: READOUT_TERMS[2], value: editor.chrome(contrastKey(held.contrast)) }),
    ]);
  });

  return {
    chrome: editor.chrome,
    /*
     * BOOLEANS RATHER THAN THE STATE STRING AND A COMPARISON IN THE TEMPLATE. A template
     * that compared against a member of an exported object would be a template making a
     * decision, and `test/no-display-literals.test.js` strips tags with a pattern that
     * ends at the first `>` inside an attribute value — so a comparison written there is
     * also a comparison that can break an unrelated checker. `FormRoot.vue:432` records
     * that trap where it was found.
     */
    isNothing: computed(() => state.value === PREVIEW_STATE.nothing),
    isNeverDefined: computed(() => state.value === PREVIEW_STATE.neverDefined),
    isMounted: computed(() => state.value === PREVIEW_STATE.mounted),
    errorText,
    tag: computed(() => props.tag),
    properties,
    /** The discovery attach, passed to the stage rather than called here. */
    attach: host.attach,
    /** The read-back, passed to the stage for the same reason. */
    report,
    /*
     * THE INVARIANT, EVALUATED ON EVERY CHANGE (S-3). `editor.materialise('')` reads
     * `state.edits`, which Vue tracks, so this re-answers itself on every keystroke — and
     * it is only a comparison, so re-answering it costs nothing and validates nothing.
     *
     * GATED ON `isMounted` HERE RATHER THAN IN THE TEMPLATE. Before anything has ever
     * mounted the two documents differ trivially, which is true and is not staleness: the
     * panel is showing `studio.preview.nothing`, which already says what is going on.
     */
    isStale: computed(
      () =>
        mountedDocument.value !== null &&
        !expired.value &&
        isPreviewStale(editor.materialise(''), mountedDocument.value),
    ),
    /** Which of the two variants the notice would carry. See `staleKey`. */
    staleKey,
    /** The three delivered values, read off the element. `null` until it has been read. */
    readout,
    /**
     * The settle seam, returned so a caller can drive a settle moment directly. It is
     * wired to `state.settles` above; this stays exported because the alternative is a
     * test reaching inside the closure.
     */
    settle,
  };
}
