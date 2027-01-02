<script>
// The editor's root: the token scope, the layout tree, and the three whole-form
// states.
//
// FOUR THINGS LIVE HERE AND NOTHING ELSE DOES.
//
//  1. THE TOKEN SCOPE ROOT. `.wn-studio` carries the full `--wn-*` set, and it is
//     an ancestor of every field — including the ones a custom field will later be
//     mounted under. UI-SPEC T-1 makes that inheritance the ENTIRE theming contract
//     for a custom field, because a custom property is the only thing that crosses
//     an open shadow boundary; there is no second channel and no style injection.
//     The stylesheet is imported here rather than left to the embedder for exactly
//     that reason: a guarantee that depends on somebody remembering an import is not
//     a guarantee. The `./tokens.css` export subpath is still published, for an
//     embedder who wants to load or override it eagerly.
//
//  2. THE LAYOUT TREE, rendered by `FormKitSchema` used as a layout engine with its
//     plugin never installed (D-15/D-16). `FormKitSchema` is the only binding this
//     package imports from that library — `plugin` and `defaultConfig` would wire
//     its validation engine into the render path, and D-16 requires that engine to
//     be ABSENT rather than disabled, because two validators with two opinions give
//     an author a verdict a learner never reproduces (SCHEMA-03). The restriction is
//     lint-enforced in `@webnubs/eslint-config`.
//
//  3. THE EDITOR CONTEXT, provided once. Every field injects it. See
//     `editor-context.js` for why injection rather than props.
//
//  4. THE THREE WHOLE-FORM STATES, which are UI-SPEC E1's rows and are mutually
//     exclusive by construction rather than by discipline — a template that could
//     render a partial form beside an error is a template that eventually does.
//
// THE ERROR STATE IS RENDERED INSTEAD OF A FORM AND NEVER BESIDE ONE. C-1: a schema
// that fails the meta-schema is a packaging fault, the copy says so and names the
// artefact, and no field is drawn. A half-form beside an error invites an author to
// fill in the half that rendered.
//
// IT IS NOT A LIVE REGION, AND THAT IS DELIBERATE. UI-SPEC A-4 gives the studio
// exactly ONE `aria-live` region for the whole editor, announcing one thing at a
// time; it is not this component's, and adding `role="alert"` here would be a second
// one. This state is present at first render, so there is nothing to announce — it
// was there when the page loaded.
//
// NOTHING IS ANNOUNCED WHILE THE FORM IS BUSY, either. The region carries
// `aria-busy` and renders field-shaped placeholders that are hidden from assistive
// technology and contain no control, so nothing is focusable and nothing is read.
// Catalogs resolve before `ready` flips, which is what stops the chrome flashing raw
// keys and then swapping to translations (UI-SPEC E8 loading).

import { computed, defineComponent, provide, ref, useId } from 'vue';
import { FormKitSchema } from '@formkit/vue';
import { adapt } from './adapt/layout.js';
import { DEFINITION_WAIT_MS } from './custom-field/mount.js';
import { createEditorContext, EDITOR_CONTEXT } from './editor-context.js';
import { fill } from './i18n/fill.js';
import { IconError } from './icons.js';
import LiveRegion from './LiveRegion.vue';
import MigrationNotice from './MigrationNotice.vue';
import { deriveNeedsAttention } from './needs-attention.js';
import PreviewPanel from './PreviewPanel.vue';
import ThemeSection from './theme/ThemeSection.vue';
import PublishBar from './PublishBar.vue';
import PublishRefusal from './PublishRefusal.vue';
import { describeWidgetProblems } from './widget-check.js';
import { STUDIO_LIBRARY } from './library.js';
import './tokens.css';

// NO `data` PROP IS PASSED TO `FormKitSchema` AT ALL, AND THE ABSENCE IS THE POINT.
//
// That prop is the object the library resolves compiled expressions against. The
// adapter emits no compiled position — no `if`, `then`, `else`, `for` or `bind`, and
// every `attrs` and `props` key `__raw__`-prefixed so its value is taken literally —
// so there is nothing to resolve. Supplying no object is the structural statement of
// that: there is not an empty place for a value to come from, there is no place.
//
// Supplying an empty FROZEN object, which is what this file did first, throws. Read
// out of `@formkit/vue@2.1.2 dist/index.dev.mjs`:
//
//     data = Object.assign(reactive(props.data ?? {}), { slots: context.slots });
//
// The library reactive-wraps the caller's object and writes `slots` into it, through
// the proxy and therefore into the original — and on unmount it writes `slots = null`
// back. So a frozen object fails loudly ("Cannot add property slots, object is not
// extensible") and a shared unfrozen one fails quietly: two editors on one page would
// hold one object, and the first to unmount would null the second's slots.
//
// Omitting the prop makes the library construct its own `{}` per instance, which is
// the only arrangement with neither failure in it. This is the same lesson
// `@webnubs/content-validate` learned from `@cfworker/json-schema`, which dereferences
// a schema by MUTATING it: where a security property rests on a third-party
// library's behaviour, read the library.

/**
 * Ask the widget's check, refusing on anything but a well-formed answer (LIFECYCLE-031).
 *
 * @param {Function | null} checkConfig
 * @param {unknown} config
 * @param {(key: string) => string} chrome
 * @returns {Array<{pointer: string, message: string}>}
 */
function askWidget(checkConfig, config, chrome) {
  if (typeof checkConfig !== 'function') return [];
  const refusal = (reason) => [
    { pointer: '', message: fill(chrome('studio.publish.widgetRefusal.failed'), { reason }) },
  ];
  // ALL OF IT INSIDE THE TRY, the shape check and the copy included: the answer is the widget's
  // object, and a proxy or a throwing getter can throw from any read of it. A throw is a refusal.
  try {
    const answer = checkConfig(config);
    if (!Array.isArray(answer)) return refusal('its answer was not a list');
    const problems = [];
    for (const problem of answer) {
      const pointer = problem?.pointer;
      const message = problem?.message;
      if (typeof pointer !== 'string' || !(pointer === '' || pointer.startsWith('/'))) {
        return refusal('a problem in its answer had no usable pointer');
      }
      if (typeof message !== 'string' || message.trim() === '') {
        return refusal('a problem in its answer had no message');
      }
      problems.push({ pointer, message });
    }
    return problems;
  } catch (error) {
    return refusal(describeThrown(error));
  }
}

/** A thrown value's message, never throwing itself: the value is the widget's. */
function describeThrown(error) {
  try {
    const message = error?.message;
    if (typeof message === 'string' && message !== '') return message;
    return String(error);
  } catch {
    return 'an error whose description could not be read';
  }
}

export default defineComponent({
  name: 'WnFormRoot',
  components: {
    FormKitSchema,
    IconError,
    LiveRegion,
    MigrationNotice,
    PreviewPanel,
    PublishBar,
    ThemeSection,
    PublishRefusal,
  },
  props: {
    /**
     * The widget's declared theming tokens, `[{name, syntax, default, description, on?}]`
     * (its `custom-elements.json` `cssProperties`, or `tokens.json`). Empty: no Theme section.
     */
    tokenDeclarations: { type: Array, default: () => [] },
    /** The entry's theme values, `{'--name': value}`, emitted back as `tokens`. */
    tokens: { type: Object, default: () => ({}) },
    /** `false` when the host declined authors' values for this widget: no Theme section. */
    authorTheming: { type: Boolean, default: true },
    /** A container's Theme section themes the whole group. */
    themeGroup: { type: Boolean, default: false },
    /**
     * The host's values for this widget, `{'--name': value}`: the Theme section starts from
     * them, shows them as the host's and resets to them. Applying them is the embedder's.
     */
    tokenBaseline: { type: Object, default: () => ({}) },
    /** The widget's `form-schema.json`, parsed. */
    formSchema: { type: Object, default: null },
    /** The content being edited. Read through pointers; never mutated here. */
    config: { type: Object, default: () => ({}) },
    /** `{field: {platform, bundle}, chrome: {platform, bundle}}` — two stores. */
    catalogs: { type: Object, default: () => ({}) },
    locale: { type: String, default: 'en' },
    /**
     * Whether the bundle, the schema and the catalogs have all resolved. FALSE BY
     * DEFAULT: a root mounted with nothing said about it is loading, not empty, and
     * the two states look nothing alike to somebody waiting.
     */
    ready: { type: Boolean, default: false },
    /**
     * A verification failure from the install gate: `{artifact, reason}`. Its two
     * fields are protocol facts and carry no stack and no host path.
     */
    problem: { type: Object, default: null },
    /** The validation seam. See `editor-context.js`. */
    validateField: { type: Function, default: null },
    /**
     * What is wrong with whole lists, `{pointer: sentence}`, as the embedder's last check of the
     * document found it. Each is shown under its list's heading. The embedder takes it away when
     * the author edits.
     */
    listErrors: { type: Object, default: () => ({}) },
    /**
     * The embedder's asset picker for built-in `asset-ref` fields:
     * `(request) => Promise<{outcome: 'chosen', asset} | {outcome: 'cancelled'}>`, where
     * `asset` is `{src}` and whichever of FORM-064's other members the library holds. With `null`
     * the pick button stays disabled and says why. Read live, like `validateField`.
     */
    pickAsset: { type: Function, default: null },
    /**
     * `'stacked'` (the default) puts the preview beside the form only in a container at
     * least 1152px wide, which leaves the form its full measure. `'side-by-side'` is for
     * an embedder whose page is about the preview: it goes beside from 60rem. Document
     * order is form then preview either way (V-2).
     */
    layout: {
      type: String,
      default: 'stacked',
      validator: (value) => value === 'stacked' || value === 'side-by-side',
    },
    /**
     * The migration chain, exactly as `@webnubs/migrate`'s `run()` returned it.
     *
     * RENDERED HERE RATHER THAN BY THE EMBEDDER, and the placement is the reason.
     * MIGRATE-046 obliges a host to put the applied chain in front of the person
     * editing, UI-SPEC L-0 fixes where that goes — above the field stack, as one of
     * exactly two states permitted to displace the screen's focal point — and A-4
     * puts its announcement through the studio's one live region. An embedder that
     * rendered the notice itself would own all three, and would get the third one
     * wrong by adding a second region. Empty is the ordinary case and renders
     * nothing at all.
     */
    warnings: { type: Array, default: () => [] },
    /** How many placeholders the busy state draws. Presentation only. */
    skeletonCount: { type: Number, default: 3 },
    /** Passed to the identifier generator; omit unless reproducibility is needed. */
    discriminator: { type: String, default: undefined },
    /**
     * The install verifier's record for this widget. Its `customFieldTags` is the frozen
     * set a `custom` field's element name is resolved against (AUTHORING-002), and it is
     * the reason a form can render a widget's own control without anything in this
     * package ever holding an address. Absent means an empty set, never a permissive one.
     */
    installedWidget: { type: Object, default: null },
    /**
     * `{reducedMotion, contrast}`. Pushed at every custom field as properties
     * (AUTHORING-021), because a field must not read the media feature itself
     * (AUTHORING-022). Omitted members are read from the platform here, in the host,
     * which is the party entitled to.
     */
    preferences: { type: Object, default: null },
    /**
     * The element name this bundle's widget is registered under, for the preview.
     *
     * THE EMBEDDER SUPPLIES IT BECAUSE THIS PACKAGE HOLDS A TAG NAME AND NEVER AN
     * ADDRESS. A studio that resolved a widget's element itself would be a studio that
     * fetched code named by data — the arrangement `src/index.js` opens by refusing, and
     * the one SCHEMA-02 asks for the ABSENCE of rather than a blocked version of. The
     * application already loads the widget's module to run the page; the only thing this
     * package needs from that is the name the module registered, and a name is not a
     * location.
     *
     * ABSENT IS THE DEFAULT AND THE ABSENCE IS TOTAL (V-1, D-29). A bundle that declares
     * no preview produces a page identical in structure to today's: no section, no
     * heading, no "preview unavailable" placeholder, no disabled panel. That is
     * load-bearing rather than tidy — `packages/conformance/tests/studio-a11y.spec.js`
     * navigates with no query string, so the default bundle loads, and its shadow-root
     * census asserts zero while its node floors were calibrated against that page. A
     * preview drawn unasked would fire the census tripwire and de-calibrate the floors,
     * three coupled changes taken on silently.
     *
     * `data-webnubs-host-expected` IS NOT PLANTED FROM HERE (V-9). The marker is a
     * page-level attribute on `documentElement`, and a published, embeddable package that
     * writes to its embedder's `<html>` is a package with a side effect nobody asked for.
     * The application plants it.
     */
    previewTag: { type: String, default: '' },
    /**
     * The content envelope's `metadata` block, for the preview's acceptance test only.
     *
     * IT IS THE ENVELOPE'S AND NOT THE FORM'S, which is why it arrives beside the config
     * rather than inside it. FORM-025 and ENVELOPE-030 make an asset reference acceptable
     * only when some attribution entry names the same address in `source`, so a
     * whole-document check that cannot see the attribution block refuses a document an
     * author filled in correctly — and S-5 then mounts nothing, correctly, forever.
     * `apps/studio-harness/src/editor-seam.js` already carried this block into the FIELD
     * seam for the identical reason; the preview's whole-document check was the one caller
     * that did not have it, and the defect was invisible until a widget with an attributed
     * asset went on the stage.
     *
     * RENDERED NOWHERE AND READ BY NOTHING ELSE. A bundle that declares no preview passes
     * it or does not, and the page is identical either way (D-29).
     */
    metadata: { type: Object, default: null },
    /**
     * How long the preview waits for its element's definition before saying it never
     * became available.
     *
     * Omitted in every ordinary case, exactly like `schedule` below and for the same
     * reason: it exists so a test can OBSERVE the expiry rather than sleep through it.
     * The panel is gated on `ready`, so in a real embedding the definition is already
     * registered and the wait never starts.
     */
    previewWaitMs: { type: Number, default: DEFINITION_WAIT_MS },
    /**
     * How the announcement queue reaches a later task. Omitted in every ordinary
     * case; it exists so a test can OBSERVE the task boundary A11Y-007 requires
     * rather than sleep through it. A substitute that runs its argument
     * synchronously reintroduces the coalescing the queue exists to prevent.
     */
    schedule: { type: Function, default: null },
    /**
     * The publish transaction, supplied by whoever owns the content store.
     *
     * WHEN IT IS ABSENT THERE IS NO PUBLISH CONTROL AND NO GATE, and that is the
     * point rather than a convenience: a gate exists because there is something to
     * gate, and an editor embedded as a preview has nothing. When it is present, this
     * component owns the CONTROL and the REFUSAL and this function owns the
     * transaction — see `PublishBar.vue` for why the accent-filled button cannot live
     * in the embedder, and MIGRATE-044 for why the refusal cannot live anywhere else.
     *
     * It is called only after the gate has passed, with the materialised config, and
     * its result is emitted as `submit`.
     */
    publish: { type: Function, default: null },
    /**
     * The widget's own verdict on a config (LIFECYCLE-031): `WidgetClass.checkConfig` bound to
     * the widget and the author's locale, returning `[]` or `[{pointer, message}]`. Asked at
     * publish, after the needs-attention and validation gates pass, with the materialised config.
     * A problem refuses the attempt and is listed against its field; a throw or an answer in any
     * other shape is a refusal too, because publishing on no verdict is the silent pass the
     * check exists to prevent. Absent: no such gate.
     */
    checkConfig: { type: Function, default: null },
  },
  emits: ['change', 'content', 'submit', 'refused', 'tokens', 'themeInvalid'],
  setup(props, { emit, expose }) {
    const editor = createEditorContext({
      // A getter, so the context reads the live prop rather than the object that
      // happened to be passed at mount.
      config: () => props.config,
      // For the defaults of required fields: a new list item's, and a new group's.
      readFormSchema: () => props.formSchema,
      catalogs: props.catalogs,
      locale: props.locale,
      /*
       * A STABLE WRAPPER THAT READS THE LIVE PROP ON EVERY CALL, FOR THE SAME REASON
       * `config` IS A GETTER — and the fact that the reason was written down one line
       * above and not applied here is exactly how this got missed.
       *
       * `props.validateField ?? undefined` is read ONCE, during setup. In every
       * ordinary embedding the seam is built from a form schema that arrives with the
       * widget bundle, so it is NULL when this component mounts and becomes a function
       * a moment later — and the context, holding the value from that moment, keeps
       * its `() => null` default for the life of the editor. Nothing is broken
       * visibly: fields render, edits land, the form looks right. What does not happen
       * is validation, ever. No field shows error chrome on blur, `state.errors` stays
       * empty, and the ordinary-validation gate in `onSubmit` below — the one plan
       * An earlier change added specifically so an invalid value could not publish — passes
       * unconditionally, because it asks how many errors were recorded and the answer
       * is always none.
       *
       * MEASURED 2026-08-16 against the built studio harness: `title` has
       * `minLength: 1`, was cleared to the empty string, showed no error on blur and
       * none on submit, and PUBLISHED as `"title": ""`. `validateField` in isolation
       * rejects that value correctly; nothing was ever asking it.
       *
       * The wrapper's identity is stable, so the context is not rebuilt, and the
       * `() => null` default is supplied here rather than relied on there — a prop
       * that is still null at call time answers "nothing wrong with it", which is what
       * a form with no seam has always meant.
       */
      validateField: (pointer, value) =>
        props.validateField === null ? null : props.validateField(pointer, value),
      /*
       * `change` is the one edit; `content` is the whole document with every edit so far
       * folded in, the same fold publish uses. An embedder that shows or stores the
       * document listens to `content` rather than keeping a second copy of that fold.
       */
      onChange: (change) => {
        emit('change', change);
        emit('content', editor.materialise(''));
      },
      readPickAsset: () => props.pickAsset,
      readListErrors: () => props.listErrors,
      discriminator: props.discriminator,
      // NOTHING IS ANNOUNCED WHILE THE FORM IS BUSY. The skeleton has no fields, so
      // there is nothing an author has changed and nothing to report; a message
      // written now would be a verdict about a form that does not exist yet.
      canAnnounce: () => props.ready,
      schedule: props.schedule ?? undefined,
      installedWidget: props.installedWidget ?? undefined,
      preferences: props.preferences ?? undefined,
    });
    provide(EDITOR_CONTEXT, editor);

    const chrome = editor.chrome;

    /**
     * The adapter memoises on the identity of the context object as well as the
     * schema, so this is built once and reused. A fresh object per call would
     * simply never hit the cache — a performance outcome rather than a correctness
     * one, but a silent one.
     */
    const adaptContext = Object.freeze({ resolve: editor.field });

    /**
     * The layout tree, built only once everything it needs has resolved.
     *
     * Building it early would resolve every label against catalogs that are not
     * there yet and bake the KEYS into the tree — and because the tree is
     * memoised, the keys would still be there after the catalogs arrived.
     */
    const tree = computed(() =>
      props.ready && props.formSchema ? adapt(props.formSchema, adaptContext) : [],
    );

    /**
     * The fields the last publish attempt refused over. Empty until one is refused,
     * and emptied again by an attempt that is not.
     *
     * HELD RATHER THAN DERIVED ON EVERY RENDER, because MIGRATE-045 forbids gating the
     * OPEN and UI-SPEC puts the destructive treatment on the attempt rather than on
     * the document. A computed summary would put the refusal on screen the moment the
     * form rendered, which is a studio meeting an author with an alarm about content
     * they have not touched.
     */
    const refusal = ref([]);

    /** Whose verdict the refusal reports: the needs-attention gate's, or the widget's own. */
    const refusalKind = ref('needs-attention');

    /**
     * How many publish attempts have been refused over absence, counting from zero.
     *
     * AN EPISODE IS NOT AN ATTEMPT, AND THAT DISTINCTION IS THE ONLY REASON THIS EXISTS.
     * The refusal renders under `v-if="refusal.length !== 0"`, and between two
     * consecutive refused attempts that condition never goes false — so Vue patches the
     * living instance rather than unmounting and remounting it, and a mount hook inside
     * it runs once per refusal EPISODE. Taking focus and announcing are per-ATTEMPT
     * effects: an author who fixes one field of three and presses Publish again is
     * refused a second time, and UI-SPEC A-6 steps 2 and 3 owe them the same two things
     * they were owed the first time. This counter is what tells the component that a
     * second refusal happened, because nothing else in its props reliably does — the
     * entries can be a different array with the same contents, and the heading can be
     * the very same string.
     *
     * Anyone reading this later and finding it redundant: delete it and press Publish
     * twice. Focus stays on the button and the live region is never written. That was
     * the bug.
     */
    const refusalAttempt = ref(0);

    /**
     * Whether a publish attempt is in flight.
     *
     * THE RE-ENTRY GUARD, AND IT IS THIS VARIABLE RATHER THAN THE BUTTON'S `disabled`
     * ATTRIBUTE. The attribute is applied on the next flush, so a second submit
     * dispatched in the same task — a double click, a held Enter — arrives while the
     * button in the document is still enabled. Refusing here is synchronous and cannot
     * be raced.
     *
     * IT COVERS THE VALIDATION PASS AS WELL AS THE TRANSACTION, which is why it is
     * consulted before `editor.submit()` rather than after. The earlier placement made
     * the claim above true of the transaction alone: the second activation of a double
     * click still revalidated every mounted field and enqueued a second copy of every
     * verdict into the one live region before it was refused, so an author heard each
     * of nine messages twice for a single press-and-a-half.
     */
    const publishing = ref(false);

    /**
     * THE PUBLISH GATES, ON THEIR OWN, so an embedder with no Publish bar can ask them
     * (`check`, exposed below) and a Publish attempt asks the very same function. They
     * validate every mounted field first (A-5's other permitted moment), then run in the
     * order the comments inside give, and render the same refusal either way. They send
     * nothing: what happens on a pass is the caller's.
     *
     * @returns {{ok: true, config: unknown} | {ok: false, reason: 'needs-attention' | 'invalid' | 'widget', entries?: Array<object>, widget?: Array<object>}}
     */
    function runGates() {
      // A-5's other permitted moment: every mounted field is validated, so a field
      // nobody has blurred shows its error for the first time here.
      editor.submit();
      const config = editor.materialise('');

        /*
         * THE GATE, AND IT RUNS BEFORE ANYTHING IS WRITTEN (MIGRATE-044). Derived
         * against the two documents in hand at the moment it is asked — the config as
         * the author has it and the schema of the revision the chain converged on —
         * rather than read from a declaration in the content, which MIGRATE-038 and
         * MIGRATE-039 forbid for the reason `needs-attention.js` records: a
         * declaration is a fact recorded at one moment and consulted at another, and
         * everything in between can make it wrong.
         *
         * IT REFUSES AND NAMES THE FIELDS. It does not fill one in, and there is no
         * branch below that could.
         */
        const entries = deriveNeedsAttention(config, props.formSchema);
        refusalKind.value = 'needs-attention';
        refusal.value = [...entries];

        if (entries.length > 0) {
          // The attempt, not the episode. See `refusalAttempt` where it is declared.
          refusalAttempt.value += 1;
          emit('refused', { entries, invalid: false });
          return { ok: false, reason: 'needs-attention', entries };
        }

        /*
         * THE ORDINARY PATH, AND IT IS A SECOND GATE RATHER THAN THE SAME ONE.
         * 13-migrations.md's note on MIGRATE-044/045 is explicit that a field holding
         * a value that violates its subschema is an ordinary validation error that
         * gates publishing "with no reference to migration at all" — so it gates
         * HERE, after the needs-attention question has been asked and answered, and it
         * renders NO summary. The author has already been told, on the field's own
         * chrome, by the validation that ran a few lines above.
         *
         * Folding the two together is the mistake the specification names: a missing
         * required field reported as a validation error tells an author their input
         * was rejected when no input was ever given. Leaving this one out is the other
         * mistake, and it is worse — it publishes a document the viewer will refuse.
         */
        if (Object.keys(editor.state.errors).length > 0) {
          emit('refused', { entries: [], invalid: true });
          return { ok: false, reason: 'invalid' };
        }

        /*
         * THE WIDGET'S OWN GATE (LIFECYCLE-031), LAST, because its messages are about rules the
         * schema cannot state, and an author fixing an empty required field first is better
         * served than one told that a passage with no text has no blanks.
         */
        const widgetProblems = askWidget(props.checkConfig, config, chrome);
        if (widgetProblems.length > 0) {
          refusalKind.value = 'widget';
          refusal.value = describeWidgetProblems(widgetProblems, props.formSchema);
          refusalAttempt.value += 1;
          emit('refused', { entries: [], invalid: false, widget: widgetProblems });
          return { ok: false, reason: 'widget', widget: widgetProblems };
        }

        return { ok: true, config };
    }

    async function onSubmit() {
      // BEFORE THE VALIDATION PASS, AND ONLY ON THE PUBLISHABLE PATH. An editor with no
      // publish transaction (`publish === null`) runs no transaction to re-enter, never
      // sets this flag, and must keep submitting whatever `publishing` happens to hold.
      if (props.publish !== null && publishing.value) return;

      if (props.publish === null) {
        editor.submit();
        emit('submit', { state: editor.state });
        return;
      }

      publishing.value = true;

      try {
        const verdict = runGates();
        if (!verdict.ok) return;
        const config = verdict.config;

        const outcome = await props.publish({ config, state: editor.state });
        // Only the OUTCOME is announced. The refusal announces itself, on mount, so
        // that the two never both speak about one attempt.
        editor.announce(chrome('studio.publish.published'));
        emit('submit', { state: editor.state, config, outcome });
      } finally {
        publishing.value = false;
      }
    }

    /*
     * WHAT AN EMBEDDER WITH NO PUBLISH BAR MAY CALL, through a template ref. `check` runs the
     * publish gates above and renders their refusal, exactly as a Publish attempt would, and
     * resolves to the verdict; it publishes nothing. `announce` speaks through the form's one
     * live region, so an embedder that saved on its own still has a single place to say so.
     */
    expose({
      check: async () => runGates(),
      announce: (text) => editor.announce(text),
    });

    /** The Theme section's values, passed on to the embedder unchanged. */
    const onTokens = (next) => emit('tokens', next);
    /**
     * The tokens whose Theme input holds a value it did not accept, passed on so an embedder
     * that publishes can refuse while one is shown as not valid.
     */
    const onThemeInvalid = (names) => emit('themeInvalid', names);

    return {
      onTokens,
      onThemeInvalid,
      chrome,
      tree,
      announcement: editor.announcer.message,
      /** A frozen map of component definitions; nothing observes it. */
      library: STUDIO_LIBRARY,
      /** The stack node's children. Zero of them is E1's empty state. */
      fieldCount: computed(() => tree.value[0]?.children?.length ?? 0),
      unbuiltBody: computed(() =>
        fill(chrome('studio.unbuilt.body'), {
          artifact: props.problem?.artifact,
          reason: props.problem?.reason,
        }),
      ),
      refusal,
      refusalKind,
      refusalAttempt,
      publishing,
      /** Whether this editor carries a publish control at all. See the `publish` prop. */
      publishable: computed(() => props.publish !== null),
      formId: `wn-form-${useId()}`,
      onSubmit,
    };
  },
});
</script>

<template>
  <div
    class="wn-studio wn-editor"
    :class="{ 'wn-editor--side-by-side': layout === 'side-by-side' }"
  >
    <!--
      THE ONE LIVE REGION (A11Y-004, UI-SPEC A-4), and it is outside the three
      mutually exclusive whole-form states rather than inside one of them. A region
      that only existed once the form was ready would be a region the platform had
      nothing to observe a change against at the first announcement, and a region per
      state would be three regions.
    -->
    <LiveRegion :message="announcement" />

    <section v-if="problem" class="wn-unbuilt-form">
      <h2 class="wn-unbuilt-form__heading">
        <IconError class="wn-unbuilt-form__glyph" />
        <span>{{ chrome('studio.unbuilt.heading') }}</span>
      </h2>
      <p class="wn-unbuilt-form__body">{{ unbuiltBody }}</p>
      <p class="wn-unbuilt-form__advice">{{ chrome('studio.unbuilt.advice') }}</p>
    </section>

    <template v-else>
      <!--
        THE MIGRATION NOTICE, ABOVE THE FIELD STACK AND ONLY ONCE THE FORM IS READY
        (UI-SPEC L-0, E4 loading). It appears WITH the form rather than arriving after
        it, because the runner completes as part of open — so the notice has no
        loading state of its own and never flashes into a form somebody is already
        reading. It is inside this branch, so the could-not-be-built state draws no
        notice: a chain reported about a form nobody can see is noise.

        Gated on `ready` for a second reason as well: the announcement channel drops
        rather than holds anything enqueued while the form is busy, so a notice that
        mounted into the skeleton would announce into a form that does not exist yet,
        and the message would be gone by the time one did.
      -->
      <MigrationNotice v-if="ready" :warnings="warnings" />

      <form
        :id="formId"
        class="wn-form"
        novalidate
        :aria-busy="ready ? undefined : 'true'"
        :aria-label="ready ? chrome('studio.form.label') : chrome('studio.form.loading')"
        @submit.prevent="onSubmit"
      >
        <!--
          THE REFUSAL, AT THE TOP OF THE FORM (UI-SPEC A-6 step 2). Above the fields
          rather than beside the publish control, because it is a list of places the
          author has to go and the fields are below it — and because a summary at the
          bottom of a long form is a summary a keyboard user is moved to and then has
          to travel back up from. It renders only after an attempt, never on open,
          which is MIGRATE-045 in the layout.
        -->
        <!-- `!== 0` rather than `> 0`, and not as a style preference:
             `test/no-display-literals.test.js` strips tags with `<[^>]*>`, so a `>`
             inside an attribute value ends the match early and the remainder of the
             tag is reported as bare display text. It fails LOUDLY and in the safe
             direction, which is why the checker is left as it is. -->
        <!-- `attempt` is bound because this element is PATCHED between two consecutive
             refusals rather than remounted, so it is the only prop that distinguishes a
             second refusal from the first. See `refusalAttempt` in the setup. -->
        <PublishRefusal
          v-if="refusal.length !== 0"
          :entries="refusal"
          :attempt="refusalAttempt"
          :kind="refusalKind"
        />

        <div v-if="!ready" class="wn-form__loading" aria-hidden="true">
          <div v-for="step in skeletonCount" :key="step" class="wn-form__placeholder">
            <span class="wn-form__placeholder-label"></span>
            <span class="wn-form__placeholder-control"></span>
          </div>
        </div>

        <section v-else-if="fieldCount === 0" class="wn-form__empty">
          <h2 class="wn-form__empty-heading">{{ chrome('studio.empty.heading') }}</h2>
          <p class="wn-form__empty-body">{{ chrome('studio.empty.body') }}</p>
        </section>

        <FormKitSchema v-else :schema="tree" :library="library" />

      </form>

      <!--
        THE THEME SECTION, AFTER THE FORM AND OUTSIDE IT: a token input is not a field of the
        widget's settings, and Enter in it must not submit them. Values go to the embedder as
        `tokens`; the preview below applies them.
      -->
      <ThemeSection
        v-if="ready && authorTheming && tokenDeclarations.length !== 0"
        :declarations="tokenDeclarations"
        :tokens="tokens"
        :group="themeGroup"
        :baseline="tokenBaseline"
        @tokens="onTokens"
        @invalid="onThemeInvalid"
      />

      <!--
        The last thing in the column and the only accent-filled element on screen
        (L-0). Drawn only once the form is ready: a publish control over a skeleton
        is a control that would submit a form with no fields in it.

        AFTER THE THEME SECTION, SO PUBLISH COMES AFTER EVERYTHING IT SENDS. The section has
        to stay outside the form (see above), so the bar does too, and its button reaches
        the form through the `form` attribute: still a submit control, still the one route.
      -->
      <PublishBar v-if="publishable && ready" :busy="publishing" :form="formId" />

      <!--
        THE PREVIEW, A SIBLING OF THE FORM AND AFTER IT IN DOCUMENT ORDER (V-2, L-1).
        Never INSIDE the form, for three independently sufficient reasons: it is not a
        form region and none of the field-rhythm rules apply to a read-only view; a
        widget's `<button>` with no type defaults to submit, and a contract that rests on
        the shadow boundary keeping it out of the outer form's control set is a contract
        waiting to publish content because a learner-facing control was pressed; and it is
        gated on `ready` for `MigrationNotice`'s reason, stated above — a widget mounted
        into the skeleton would announce into a form that does not exist yet, and the
        channel drops rather than holds it.

        Rendered only when the bundle declared a tag. See the prop for why the absence is
        total rather than a hidden panel.
      -->
      <!--
        `form-schema` IS FORWARDED BECAUSE S-5 PUTS THE ACCEPTANCE TEST ON THE HOST. The
        preview validates the whole materialised document against the widget's own schema
        before assigning it to the element, so the widget's error state is unreachable
        rather than rare — and the only schema that can answer that question is this one.
      -->
      <PreviewPanel
        v-if="ready && previewTag !== ''"
        :tag="previewTag"
        :wait-ms="previewWaitMs"
        :form-schema="formSchema"
        :metadata="metadata"
        :token-declarations="tokenDeclarations"
        :tokens="authorTheming ? tokens : {}"
      />
    </template>
  </div>
</template>

<style>
/*
 * UI-SPEC L-1 and L-2: a single column, a bounded maximum inline size, centred,
 * with the contract's gutters — and NO FIXED HEIGHT ANYWHERE, which is what makes
 * 1.4.12's text-spacing requirement survivable and 1.4.10's reflow to 320px nearly
 * free. A fixed-width label column is the thing that would reintroduce the
 * horizontal scroll, and there is not one.
 */

.wn-editor {
  inline-size: 100%;
}

/* The form, the Theme section and the Publish bar share one column: as wide as the page allows
 * up to the form's measure, padded alike, so their edges meet. */
.wn-form {
  box-sizing: border-box;
  inline-size: 100%;
  max-inline-size: var(--wn-form-max-inline-size);
  margin-inline: auto;
  padding-inline: var(--wn-space-md);
  padding-block: var(--wn-space-md);
}

.wn-form__empty-heading {
  margin-block: 0 var(--wn-space-sm);
  font-size: var(--wn-font-size-heading);
  font-weight: var(--wn-font-weight-heading);
  line-height: var(--wn-line-height-heading);
  overflow-wrap: anywhere;
}

.wn-form__empty-body {
  margin: 0;
  color: var(--wn-fg-muted);
  overflow-wrap: anywhere;
}

/*
 * The placeholders. Hidden from assistive technology, containing no control, and
 * carrying no text — so there is nothing to focus and nothing to announce while the
 * form is busy. They pulse in opacity, which is one of the four properties UI-SPEC
 * A-13 permits to transition, at a duration the reduced-motion override zeroes.
 */
.wn-form__placeholder {
  display: flex;
  flex-direction: column;
  gap: var(--wn-space-sm);
  margin-block-end: var(--wn-space-lg);
}

.wn-form__placeholder-label,
.wn-form__placeholder-control {
  display: block;
  background-color: var(--wn-surface-panel);
  border-radius: var(--wn-space-xs);
}

.wn-form__placeholder-label {
  inline-size: 40%;
  block-size: calc(1em * var(--wn-line-height-label));
}

.wn-form__placeholder-control {
  inline-size: 100%;
  block-size: calc(2em * var(--wn-line-height-body));
}

.wn-unbuilt-form {
  max-inline-size: var(--wn-form-max-inline-size);
  margin-inline: auto;
  padding: var(--wn-space-md);
  background-color: var(--wn-danger-tint);
  border-inline-start: var(--wn-invalid-rail-width) solid var(--wn-danger);
}

.wn-unbuilt-form__heading {
  display: flex;
  align-items: flex-start;
  gap: var(--wn-space-xs);
  margin-block: 0 var(--wn-space-sm);
  font-size: var(--wn-font-size-heading);
  font-weight: var(--wn-font-weight-heading);
  line-height: var(--wn-line-height-heading);
  overflow-wrap: anywhere;
}

.wn-unbuilt-form__glyph {
  flex: none;
  color: var(--wn-danger);
}

.wn-unbuilt-form__body,
.wn-unbuilt-form__advice {
  margin-block: 0 var(--wn-space-sm);
  overflow-wrap: anywhere;
}

.wn-unbuilt-form__advice {
  margin-block-end: 0;
  color: var(--wn-fg-muted);
}
</style>
