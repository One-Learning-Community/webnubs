<script>
// One opening of one widget instance: opened, edited, previewed and checked. The host owns
// saving. WebNubsEditor.vue wraps it and mounts a fresh one whenever the host points the editor
// at different inputs, so everything here may read its props once, at mount.
//
// WIRING ONLY. Every decision lives in a plain module: ./open (loading the widget's authoring
// files, checking their shape, running its upgrade steps), ./document.js (labels at a pointer,
// folding an edit into the document), ./preview.js (the live preview through the page's viewer),
// ./widget-check.js (the widget's own verdict), ./refusal.js (what the editor says when it
// refuses) and ./viewer.js (the one place the viewer is named).
//
// NO SAVE BUTTON. The form runs with `publish: null`, so it carries no Publish bar. The host
// calls `check()` through a template ref before it saves, and the checks run in this order:
//   1. the settings are open at all, and were brought up to the installed version (every
//      upgrade warning is `applied`); a chain that stopped part-way leaves settings no schema
//      describes, so they are never handed back as valid;
//   2. no theme value is marked not valid, when theming is on;
//   3. FormRoot's own gates: fields that need a value, invalid values, the widget's own check.
// `check()` resolves to `{ok: true, config, configVersion, tokens?}` or `{ok: false, reason}`.
//
// THE "NOT SAVED" LIST IS RENDERED HERE. FormRoot renders its own refusal for fields that need a
// value and for the widget's own check. For an invalid value it renders no list and moves no
// focus, by design, leaving the field chrome as the answer; an author who pressed the host's
// Save would then see nothing happen. So the editor lists those fields itself, as it lists its
// own refusals and the host's (`problems`), each named the way the form names its field, and
// moves focus to the heading.
//
// THE STUDIO'S LOOK COVERS THE WHOLE EDITOR AND STOPS AT THE PREVIEW. The root carries
// `wn-studio`, so the refusal list and a host's controls in the `actions` slot get the form's
// tokens too (a `wn-button` there looks like the form's buttons). The preview container carries
// `wn-preview__stage`, the studio's own reset, so a widget there sees none of the studio's
// tokens, as it sees none on a learner's page.
//
// THE HOST'S CONTROLS GO IN THE `actions` SLOT, after the form and the "Not saved" list and before
// the preview, so a Save button sits with what it acts on.
//
// THE PREVIEW IS A SIBLING AFTER THE FORM, NEVER INSIDE IT. Each edit is folded into the
// current document, and 300 ms after the edits go quiet the preview is asked to show it. It never
// moves focus and never claims to save anything.
//
// Text interpolation only; nothing here renders raw markup.

import { computed, defineComponent, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { CHROME_EN, createResolver, focusField, validateField } from '@webnubs/studio-editor';
import { FormRoot } from '@webnubs/studio-editor/components';
import { BUNDLE_STATE, loadInputs, openEntry, resolveBundle } from './open/index.js';
import { createSeam } from './seam.js';
import { applyChange, localProblems } from './document.js';
import { createPreview } from './preview.js';
import { widgetCheckFor } from './widget-check.js';
import { EDITOR_REASONS, editorSentence, namedProblems } from './refusal.js';
import { loadViewer as loadPageViewer } from './viewer.js';

/** How long the edits must be quiet before the preview is updated. */
const PREVIEW_SETTLE_MS = 300;

/**
 * Why an upgrade chain stopped short of the installed version, in words for the could-not-open
 * state. `failed` carries the step and what it raised; the others are findings about the chain.
 *
 * @param {{kind?: string, fromVersion?: number, toVersion?: number, reason?: string}} warning
 * @returns {string}
 */
function stoppedReason(warning) {
  if (warning.kind === 'failed') {
    return `its upgrade from version ${warning.fromVersion} to ${warning.toVersion} failed (${warning.reason}), so these settings cannot be opened at the installed version`;
  }
  return `these settings cannot be brought up to the installed version (${warning.kind})`;
}

/** No theme section: what FormRoot is given when the host passes no `tokens`. */
const NO_THEME = Object.freeze({ declarations: [], values: {}, host: {}, authorTheming: false, group: false });

export default defineComponent({
  name: 'WebNubsEditorInstance',
  components: { FormRoot },
  props: {
    /** The entry being edited: `{widgetId, module, config, configVersion}`. */
    widget: { type: Object, required: true },
    /** The installed module: `{path, configVersion, customFieldTags}`. */
    module: { type: Object, required: true },
    /**
     * The installed widget's authoring files, as URLs on the page's own origin:
     * `{formSchema, catalog, migrations}`. `catalog` and `migrations` may be null.
     */
    files: { type: Object, required: true },
    locale: { type: String, required: true },
    /**
     * What the preview hands the viewer: `{origins, manifest?, tokens?, content}`. The runtime
     * and the widget modules may be on another origin, such as a CDN.
     */
    preview: { type: Object, required: true },
    /**
     * The theme section, optional: `{declarations, values, host, authorTheming, group}`. Null
     * (the default) shows none and sends no tokens.
     */
    tokens: { type: Object, default: null },
    /** The host's media-library picker (studio-editor's PICK_OUTCOME contract), or null. */
    pickAsset: { type: Function, default: null },
    /**
     * The envelope's `metadata` block, or null (FORM-025). An `asset-ref` value is valid only
     * when `metadata.assets` has an entry whose `source` equals it, so every check here joins
     * against this: the field's own verdict, the publish check's whole-form verdict and the
     * preview's. Read live, so an entry the host adds on a pick is seen by the next check.
     */
    metadata: { type: Object, default: null },
    /**
     * The host's last refusal, `{message, problems: [{pointer, message}]}`, or null. `message` is
     * the host's own sentence; the editor lists the problems under it.
     */
    problems: { type: Object, default: null },
    /**
     * FOR TESTS ONLY. How the page's viewer is loaded; by default through the page's import map
     * (./viewer.js). A test page has no import map, so a test hands the viewer in here.
     */
    loadViewer: { type: Function, default: loadPageViewer },
  },
  emits: ['content'],
  setup(props, { emit, expose }) {
    const state = ref(BUNDLE_STATE.loading);
    const problem = ref(null);
    const bundle = shallowRef(null);
    const warnings = ref([]);
    const config = shallowRef({});
    /** The widget's own check (LIFECYCLE-031), once its class has loaded; null until then. */
    const checkConfig = shallowRef(null);
    /** The editor's own last refusal, `{reason, problems}`, or null. */
    const local = shallowRef(null);
    /** Whether the host's `problems` is about an attempt older than the last `check()`. */
    const hostHidden = ref(false);
    const refusalHeading = ref(null);
    const root = ref(null);
    const form = ref(null);

    const theme = props.tokens ?? NO_THEME;
    const themed = props.tokens !== null && theme.authorTheming && theme.declarations.length !== 0;
    const tokens = ref({ ...theme.values });
    /** Tokens whose Theme input holds a value it did not accept (FormRoot's themeInvalid). */
    let themeInvalid = [];

    /** The document as the author has it now: the opened config with every change folded in. */
    let current = {};
    let preview = null;
    let settleTimer = null;
    let unmounted = false;
    const previewRoot = ref(null);
    /** 'nothing' | 'shown' | 'stale' | 'error' */
    const previewState = ref('nothing');
    const previewError = ref('');
    let everShown = false;

    const formSchema = computed(() => bundle.value?.formSchema ?? null);
    const configVersion = () => formSchema.value?.configVersion;
    const catalog = computed(() => bundle.value?.catalog ?? {});
    // FORM-031..034 through the studio's own resolver: no platform override catalog exists
    // yet, so it is this widget's catalog for the active locale, then the key verbatim.
    const resolver = computed(() => createResolver(undefined, catalog.value, props.locale));
    // FORM-026: the seam validates against the metadata the host handed in (none when it
    // gave none), exactly as the preview and a host's server do. It reads the prop at call
    // time, so the form's verdict follows the host's metadata without a new seam.
    const currentMetadata = () => props.metadata ?? undefined;
    const seam = computed(() =>
      formSchema.value === null
        ? null
        : (pointer, value) => createSeam(formSchema.value, resolver.value, currentMetadata())(pointer, value),
    );
    /**
     * Set when the upgrade chain did not reach the installed version (a step threw, the chain has
     * a gap, or the settings are newer than the widget). Such settings are at no version any
     * schema describes, so the form does not open on them and nothing is handed out.
     */
    let notUpgraded = false;

    function emitContent() {
      emit('content', {
        config: current,
        configVersion: configVersion(),
        ...(themed ? { tokens: tokens.value, themeInvalid: themeInvalid.length !== 0 } : {}),
      });
    }

    async function showPreview() {
      if (preview === null) return;
      const outcome = await preview.show(current, configVersion(), themed ? tokens.value : undefined);
      if (outcome.superseded || unmounted) return;
      if (outcome.renderable) {
        everShown = true;
        previewState.value = 'shown';
      } else if (outcome.error !== undefined) {
        previewState.value = 'error';
        previewError.value = outcome.error instanceof Error ? outcome.error.message : String(outcome.error);
      } else {
        previewState.value = everShown ? 'stale' : 'nothing';
      }
    }

    function schedulePreview() {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(showPreview, PREVIEW_SETTLE_MS);
    }

    function onChange(change) {
      current = applyChange(current, change);
      emitContent();
      schedulePreview();
    }

    function onTokens(next) {
      tokens.value = next;
      emitContent();
      schedulePreview();
    }

    onBeforeUnmount(() => {
      unmounted = true;
      clearTimeout(settleTimer);
      preview?.destroy();
      preview = null;
    });

    onMounted(async () => {
      const viewer = props.loadViewer();
      // Started first and awaited by nothing: the form opens while the class loads.
      viewer
        .then((module) => widgetCheckFor(module, props.preview, props.widget.widgetId, props.locale))
        .catch((error) => () => [
          {
            pointer: '',
            message: `The widget could not be loaded to check these settings (${error instanceof Error ? error.message : String(error)}).`,
          },
        ])
        .then((check) => {
          if (!unmounted) checkConfig.value = check;
        });
      // The artifact a failure names is the module's logical path: a protocol fact, not a URL.
      const resolved = await resolveBundle(() => loadInputs(props.files), props.module.path);
      if (unmounted) return;
      if (resolved.state === BUNDLE_STATE.ready) {
        const opened = openEntry(props.widget, resolved.bundle);
        const stopped = opened.warnings.find((warning) => warning?.kind !== 'applied');
        if (stopped !== undefined) {
          notUpgraded = true;
          bundle.value = resolved.bundle;
          problem.value = { artifact: props.module.path, reason: stoppedReason(stopped) };
          state.value = BUNDLE_STATE.error;
          return;
        }
        config.value = opened.config ?? {};
        warnings.value = [...opened.warnings];
      }
      bundle.value = resolved.bundle;
      problem.value = resolved.problem;
      state.value = resolved.state;
      if (resolved.state !== BUNDLE_STATE.ready) return;

      current = config.value;
      emitContent();
      let module;
      try {
        module = await viewer;
      } catch (error) {
        previewState.value = 'error';
        previewError.value = error instanceof Error ? error.message : String(error);
        return;
      }
      await nextTick();
      if (unmounted || previewRoot.value === null) return;
      preview = createPreview({
        viewer: module,
        root: previewRoot.value,
        preview: props.preview,
        widgetId: props.widget.widgetId,
        formSchema: resolved.bundle.formSchema,
        metadata: currentMetadata,
      });
      showPreview();
    });

    async function showLocal(reason, problems = []) {
      local.value = { reason, problems };
      await nextTick();
      refusalHeading.value?.focus();
    }

    /** The publish checks, for a host about to save. See the header for the order. */
    async function check() {
      // A host's earlier refusal is about an earlier attempt: hidden from here on, until the host
      // sends a new one.
      hostHidden.value = true;
      if (notUpgraded) {
        await showLocal(EDITOR_REASONS.notUpgraded);
        return { ok: false, reason: EDITOR_REASONS.notUpgraded };
      }
      if (state.value !== BUNDLE_STATE.ready) {
        await showLocal(EDITOR_REASONS.notOpen);
        return { ok: false, reason: EDITOR_REASONS.notOpen };
      }
      if (themed && themeInvalid.length !== 0) {
        await showLocal(EDITOR_REASONS.themeInvalid);
        return { ok: false, reason: EDITOR_REASONS.themeInvalid };
      }
      local.value = null;
      const verdict = await form.value.check();
      if (!verdict.ok) {
        if (verdict.reason === 'invalid') {
          const whole = validateField(formSchema.value, current, currentMetadata());
          await showLocal(
            EDITOR_REASONS.invalidHere,
            localProblems(whole, current, (pointer, value) => seam.value?.(pointer, value) ?? null),
          );
          return { ok: false, reason: EDITOR_REASONS.invalidHere };
        }
        // FormRoot's own refusal speaks for these; one summary, not two.
        return verdict.reason === 'widget'
          ? { ok: false, reason: verdict.reason, widget: verdict.widget }
          : { ok: false, reason: verdict.reason };
      }
      return {
        ok: true,
        config: verdict.config,
        configVersion: configVersion(),
        ...(themed ? { tokens: tokens.value } : {}),
      };
    }

    expose({
      check,
      /** Speak through the form's one live region, e.g. to say the host saved. */
      announce: (text) => form.value?.announce(text),
    });

    // A new refusal from the host is shown and focused; the editor's own is cleared by it.
    watch(
      () => props.problems,
      async (next) => {
        hostHidden.value = false;
        if (next === null || next === undefined) return;
        local.value = null;
        await nextTick();
        refusalHeading.value?.focus();
      },
    );

    /** What the "Not saved" list shows now: the editor's own refusal, else the host's. */
    const shown = computed(() => {
      if (local.value !== null) {
        return { sentence: editorSentence(local.value.reason), problems: local.value.problems };
      }
      if (props.problems !== null && props.problems !== undefined && !hostHidden.value) {
        return { sentence: String(props.problems.message ?? ''), problems: props.problems.problems ?? [] };
      }
      return null;
    });

    return {
      formSchema,
      config,
      warnings,
      problem,
      ready: computed(() => state.value === BUNDLE_STATE.ready),
      catalogs: computed(() => ({ field: { bundle: catalog.value } })),
      installedWidget: computed(() => ({ customFieldTags: props.module.customFieldTags ?? [] })),
      seam,
      /**
       * Never absent, so a check asked before the class has loaded is refused with a reason
       * rather than passed unchecked.
       */
      askWidget: (edited) =>
        checkConfig.value === null
          ? [{ pointer: '', message: 'The widget is still loading its own check. Try again in a moment.' }]
          : checkConfig.value(edited),
      form,
      root,
      refusalHeading,
      shown,
      listed: computed(() =>
        shown.value === null ? [] : namedProblems(shown.value.problems, formSchema.value, resolver.value),
      ),
      focusProblem: (pointer) => focusField(pointer, { root: root.value ?? undefined }),
      onChange,
      onTokens,
      onThemeInvalid: (names) => {
        themeInvalid = names;
        emitContent();
      },
      theme,
      tokens,
      previewRoot,
      previewStatus: computed(() => {
        if (previewState.value === 'nothing') return CHROME_EN['studio.preview.nothing'];
        if (previewState.value === 'stale') return CHROME_EN['studio.preview.stale.incomplete'];
        if (previewState.value === 'error') return `The preview could not be rendered: ${previewError.value}`;
        return '';
      }),
    };
  },
});
</script>

<template>
  <div ref="root" class="wn-studio wn-editor-root">
    <!--
      Keyed on readiness. FormRoot builds its editor context ONCE, at setup, from the catalogs,
      locale and installedWidget it was mounted with; only config and validateField are read
      live. The catalog here arrives by fetch, so the form is mounted again when it has, or
      every label would stay its raw key.
    -->
    <FormRoot
      ref="form"
      :key="ready ? 'ready' : 'loading'"
      :form-schema="formSchema"
      :config="config"
      :catalogs="catalogs"
      :locale="locale"
      :warnings="warnings"
      :ready="ready"
      :problem="problem"
      :validate-field="seam"
      :installed-widget="installedWidget"
      :pick-asset="pickAsset"
      :metadata="metadata"
      :publish="null"
      :check-config="askWidget"
      :token-declarations="theme.declarations"
      :tokens="tokens"
      :author-theming="theme.authorTheming"
      :theme-group="theme.group"
      :token-baseline="theme.host"
      @change="onChange"
      @tokens="onTokens"
      @theme-invalid="onThemeInvalid"
    />

    <section v-if="shown !== null" class="wn-editor-refusal" aria-labelledby="wn-editor-refusal-heading">
      <h2 id="wn-editor-refusal-heading" ref="refusalHeading" tabindex="-1">Not saved</h2>
      <p>{{ shown.sentence }}</p>
      <ul v-if="listed.length !== 0">
        <li v-for="item in listed" :key="item.index">
          <span v-if="item.pointer === ''">{{ item.text }}</span>
          <button v-else type="button" class="wn-editor-refusal__problem" @click="focusProblem(item.pointer)">
            {{ item.text }}
          </button>
        </li>
      </ul>
    </section>

    <!-- The host's own controls (its Save button), after the form and its refusal, before the
         preview, so they sit with what they act on. -->
    <slot name="actions" />

    <section class="wn-editor-preview" aria-labelledby="wn-editor-preview-heading">
      <h2 id="wn-editor-preview-heading">Preview</h2>
      <p>Rendered by the same viewer learners get, with no store. Nothing done here is saved.</p>
      <div ref="previewRoot" class="wn-preview__stage wn-editor-preview__root"></div>
      <p class="wn-editor-preview__status">{{ previewStatus }}</p>
    </section>
  </div>
</template>

<style>
.wn-editor-refusal,
.wn-editor-preview {
  max-inline-size: var(--wn-form-max-inline-size, 40rem);
  margin-inline: auto;
  padding-inline: var(--wn-space-md, 1rem);
}

.wn-editor-refusal {
  border-inline-start: 4px solid #b3261e;
}

.wn-editor-refusal__problem {
  font: inherit;
  text-align: start;
  background: none;
  border: none;
  padding: 0;
  color: inherit;
  text-decoration: underline;
  cursor: pointer;
}
</style>
