<script>
// The author page: one widget entry, edited in the studio form and published to this host.
//
// WIRING ONLY. Every decision lives in a plain module: ./open.js (inputs and the chain on
// open), ./save.js (the PUT and its outcome), ./document.js (labels at a pointer, folding an
// edit into the document), ./preview.js (the live preview through the runtime viewer), and the
// studio harness's own bundle check and validation seam, imported by path because neither is
// on a package barrel (R13).
//
// THE SERVER'S REFUSAL IS RENDERED HERE, NOT BY FORMROOT. FormRoot announces "Content
// published." after any publish that resolves, and the only refusal it renders is its own
// client gate (R5). So a save the server refuses, or a transport fault, is thrown as
// PublishRefused (FormRoot then announces nothing, and main.js swallows that brand), and this
// page lists the problems itself, each naming its field the way the form does and moving focus
// to it when activated (AUTHORING-023).
//
// THE FORM'S OWN REFUSAL OVER AN INVALID VALUE IS RENDERED HERE TOO. FormRoot's second gate (a
// field holding a value that fails its subschema) stops the publish, sends nothing, and by
// design renders no summary and moves no focus: it emits `refused` with `invalid: true` and
// leaves the field chrome as the whole answer. An author who pressed Publish then sees nothing
// happen. So on that event the page lists the invalid fields in the same "Not published" section,
// in the field chrome's own words, and moves focus to it. A needs-attention refusal
// (`entries` non-empty) is FormRoot's own PublishRefusal, and the page adds nothing to it.
//
// THE PREVIEW IS A SIBLING AFTER THE FORM, NEVER INSIDE IT. Each FormRoot `change` is folded
// into the page's current document, and 300 ms after the edits go quiet the preview is asked to
// show it. It never moves focus and never claims to save anything.
//
// The page's own strings are English literals, as the harness's are: the studio's chrome
// resolves through its catalog, and these few lines are this host's, not the studio's.
// Text interpolation only; nothing here renders raw markup.

import { computed, defineComponent, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { CHROME_EN, createResolver, focusField, validateField } from '@webnubs/studio-editor';
import { FormRoot } from '@webnubs/studio-editor/components';
import { BUNDLE_STATE, resolveBundle } from '../../../studio-harness/src/bundle.js';
import { createSeam } from '../../../studio-harness/src/editor-seam.js';
import { loadInputs, openEntry } from './open.js';
import { applyChange, labelKeyAt, localProblems } from './document.js';
import { createPreview } from './preview.js';
import { widgetCheckFor } from './widget-check.js';
import { PublishRefused, saveEntry } from './save.js';

/** How long the edits must be quiet before the preview is updated. */
const PREVIEW_SETTLE_MS = 300;

/** One sentence per refusal reason. Each says that nothing was saved. */
function refusalSentence(outcome) {
  switch (outcome.reason) {
    case 'needs-attention':
      return 'Some fields need a value before this can be published. Nothing was saved.';
    case 'invalid':
      return "This host's validator, the same one this page uses, refused the content. Nothing was saved.";
    case 'theme-invalid':
      return 'A theme value is marked as not valid, so this was not sent. Nothing was saved. Fix or reset it in the Theme section, then publish.';
    case 'invalid-here':
      return 'Some fields are not valid, so this was not sent. Nothing was saved. Fix the fields listed here, then publish.';
    case 'config-version':
      return "This was edited against a different version of the widget's form schema than the one installed. Nothing was saved; reload the page.";
    case 'transport':
      if (outcome.status === 419) return 'Your session expired. Nothing was saved; reload the page.';
      if (outcome.status === null || outcome.status === undefined) {
        return 'The server could not be reached. Nothing was saved.';
      }
      return `The server answered with status ${outcome.status}. Nothing was saved.`;
    default:
      return `The server refused this (${outcome.reason}). Nothing was saved.`;
  }
}

export default defineComponent({
  name: 'GroutAuthorPage',
  components: { FormRoot },
  props: {
    /** The server's data block (AuthorController::show). */
    data: { type: Object, required: true },
  },
  setup(props) {
    const data = props.data;
    const state = ref(BUNDLE_STATE.loading);
    const problem = ref(null);
    const bundle = shallowRef(null);
    const warnings = ref([]);
    const config = shallowRef({});
    const published = ref(false);
    /** The widget's own check (LIFECYCLE-031), once its class has loaded; null until then. */
    const checkConfig = shallowRef(null);
    /** The last server refusal, or null. */
    const refusal = shallowRef(null);
    const refusalHeading = ref(null);
    const root = ref(null);

    /** The document as the author has it now: the opened config with every change folded in. */
    let current = {};
    /**
     * The Theme section (data.tokens). The author's values for this entry as the section has
     * them now, unsaved ones included; sent with a publish only when the host lets authors'
     * values through and the widget declares tokens, so a declined theme stays as stored.
     */
    const theme = data.tokens;
    const themed = theme.authorTheming && theme.declarations.length !== 0;
    const tokens = ref({ ...theme.values });
    /** Tokens whose Theme input holds a value it did not accept (FormRoot's themeInvalid). */
    let themeInvalid = [];
    let preview = null;
    let settleTimer = null;
    const previewRoot = ref(null);
    /** 'nothing' | 'shown' | 'stale' | 'error' */
    const previewState = ref('nothing');
    const previewError = ref('');
    let everShown = false;

    async function showPreview() {
      if (preview === null) return;
      const outcome = await preview.show(current, formSchema.value.configVersion, themed ? tokens.value : undefined);
      if (outcome.superseded) return;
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
      schedulePreview();
    }

    function onTokens(next) {
      tokens.value = next;
      schedulePreview();
    }

    onBeforeUnmount(() => {
      clearTimeout(settleTimer);
      preview?.destroy();
    });

    onMounted(async () => {
      // Started first and awaited by nothing: the form opens while the class loads.
      widgetCheckFor(data.preview, data.widget.widgetId, data.locale).then((check) => {
        checkConfig.value = check;
      });
      // The artifact a failure names is the module's logical path: a protocol fact, not a URL.
      const resolved = await resolveBundle(() => loadInputs(data.files), data.module.path);
      if (resolved.state === BUNDLE_STATE.ready) {
        const opened = openEntry(data.widget, resolved.bundle);
        config.value = opened.config ?? {};
        warnings.value = [...opened.warnings];
      }
      bundle.value = resolved.bundle;
      problem.value = resolved.problem;
      state.value = resolved.state;

      if (resolved.state === BUNDLE_STATE.ready && previewRoot.value !== null) {
        current = config.value;
        preview = createPreview({
          root: previewRoot.value,
          preview: data.preview,
          widgetId: data.widget.widgetId,
          formSchema: resolved.bundle.formSchema,
        });
        showPreview();
      }
    });

    const formSchema = computed(() => bundle.value?.formSchema ?? null);
    const catalog = computed(() => bundle.value?.catalog ?? {});
    // FORM-031..034 through the studio's own resolver: no platform override catalog exists
    // yet, so it is this widget's catalog for the active locale, then the key verbatim.
    const resolver = computed(() => createResolver(undefined, catalog.value, data.locale));
    // FORM-026: no envelope metadata exists on this host (R10), so the seam validates with none,
    // exactly as the server's check and the preview do.
    const seam = computed(() =>
      formSchema.value === null ? null : createSeam(formSchema.value, resolver.value, undefined),
    );

    async function showRefusal(outcome) {
      published.value = false;
      refusal.value = outcome;
      await nextTick();
      refusalHeading.value?.focus();
    }

    /** FormRoot refused before anything was sent. See the header for the `invalid` case. */
    function onRefused({ entries, invalid }) {
      if (!invalid || (entries?.length ?? 0) !== 0) {
        // FormRoot's own summary speaks for a needs-attention refusal; one summary, not two.
        refusal.value = null;
        return;
      }
      const verdict = validateField(formSchema.value, current, undefined);
      showRefusal({
        ok: false,
        reason: 'invalid-here',
        problems: localProblems(verdict, current, (pointer, value) => seam.value?.(pointer, value) ?? null),
      });
    }

    async function publish({ config: edited }) {
      published.value = false;
      // The last valid theme values would be sent, not the one the author sees marked; saying
      // "published" over it would be false. Refused here, before anything is sent.
      if (themed && themeInvalid.length !== 0) {
        const outcome = { ok: false, reason: 'theme-invalid', problems: [] };
        await showRefusal(outcome);
        throw new PublishRefused(outcome);
      }
      const outcome = await saveEntry(globalThis.fetch.bind(globalThis), data.save, {
        config: edited,
        configVersion: formSchema.value.configVersion,
        ...(themed ? { tokens: tokens.value } : {}),
      });
      if (!outcome.ok) {
        await showRefusal(outcome);
        // Thrown, so FormRoot announces nothing for this attempt (R5).
        throw new PublishRefused(outcome);
      }
      refusal.value = null;
      config.value = edited;
      published.value = true;
      return outcome;
    }

    /** The refusal's problems, each named the way the form names its field (FORM-034: never blank). */
    const problems = computed(() =>
      (refusal.value?.problems ?? []).map((problem, index) => {
        const key = labelKeyAt(formSchema.value, problem.pointer);
        return {
          index,
          pointer: problem.pointer,
          text: problem.pointer === '' ? problem.message : `${key === null ? problem.pointer : resolver.value(key)}: ${problem.message}`,
        };
      }),
    );

    return {
      data,
      formSchema,
      config,
      warnings,
      problem,
      published,
      ready: computed(() => state.value === BUNDLE_STATE.ready),
      catalogs: computed(() => ({ field: { bundle: catalog.value } })),
      installedWidget: computed(() => ({ customFieldTags: data.module.customFieldTags })),
      seam,
      publish,
      /**
       * Never absent, so a Publish pressed before the class has loaded is refused with a reason
       * rather than sent unchecked.
       */
      askWidget: (edited) =>
        checkConfig.value === null
          ? [{ pointer: '', message: 'The widget is still loading its own check. Try again in a moment.' }]
          : checkConfig.value(edited),
      root,
      refusal,
      refusalHeading,
      refusalText: computed(() => (refusal.value === null ? '' : refusalSentence(refusal.value))),
      problems,
      focusProblem: (pointer) => focusField(pointer, { root: root.value ?? undefined }),
      onChange,
      onRefused,
      theme,
      tokens,
      onTokens,
      onThemeInvalid: (names) => {
        themeInvalid = names;
      },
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
  <div ref="root" class="grout-author">
    <!--
      Keyed on readiness. FormRoot builds its editor context ONCE, at setup, from the catalogs,
      locale and installedWidget it was mounted with; only config and validateField are read
      live. The catalog here arrives by fetch, so the form is mounted again when it has, or
      every label would stay its raw key.
    -->
    <FormRoot
      :key="ready ? 'ready' : 'loading'"
      :form-schema="formSchema"
      :config="config"
      :catalogs="catalogs"
      :locale="data.locale"
      :warnings="warnings"
      :ready="ready"
      :problem="problem"
      :validate-field="seam"
      :installed-widget="installedWidget"
      :publish="publish"
      :check-config="askWidget"
      :token-declarations="theme.declarations"
      :tokens="tokens"
      :author-theming="theme.authorTheming"
      :theme-group="theme.group"
      :token-baseline="theme.host"
      @change="onChange"
      @tokens="onTokens"
      @theme-invalid="onThemeInvalid"
      @refused="onRefused"
    />

    <section v-if="refusal !== null" class="grout-author__refusal" aria-labelledby="grout-author-refusal-heading">
      <h2 id="grout-author-refusal-heading" ref="refusalHeading" tabindex="-1">Not published</h2>
      <p>{{ refusalText }}</p>
      <ul v-if="problems.length !== 0">
        <li v-for="problem in problems" :key="problem.index">
          <span v-if="problem.pointer === ''">{{ problem.text }}</span>
          <button v-else type="button" class="grout-author__problem" @click="focusProblem(problem.pointer)">
            {{ problem.text }}
          </button>
        </li>
      </ul>
    </section>

    <p v-if="published" class="grout-author__published">
      Published. <a :href="data.contentUrl">View {{ data.content.title }}</a>
    </p>

    <section class="grout-author__preview" aria-labelledby="grout-preview-heading">
      <h2 id="grout-preview-heading">Preview</h2>
      <p>
        Rendered by this host's runtime viewer, the same viewer.js the content page uses, with no
        store. Nothing done here is saved, and it sends no learner state or events. Publishing is
        the only thing on this page that saves.
      </p>
      <div id="grout-preview" ref="previewRoot"></div>
      <p id="grout-preview-status">{{ previewStatus }}</p>
    </section>
  </div>
</template>

<style>
.grout-author__published,
.grout-author__refusal,
.grout-author__preview {
  max-inline-size: var(--wn-form-max-inline-size, 40rem);
  margin-inline: auto;
  padding-inline: var(--wn-space-md, 1rem);
}

.grout-author__refusal {
  border-inline-start: 4px solid #b3261e;
}

.grout-author__problem {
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
