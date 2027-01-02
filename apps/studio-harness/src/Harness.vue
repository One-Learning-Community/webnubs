<script>
// The screen. One column, and the reading order down it is UI-SPEC L-0's.
//
// THE PUBLISH CONTROL IS THE ONE FOCAL POINT AND IT IS NOT IN THIS FILE. It is
// `FormRoot`'s, at the end of the form, because it earns its position by being the only
// accent-filled element on screen and the accent token belongs to the package that
// defines it. What this file must not do is compete with it: no second filled control,
// no coloured section header, no badge that is not `Required`. There is exactly one
// `background-color` in the stylesheet below that is not a neutral surface, and it is
// the error state's.
//
// TWO STATES MAY DISPLACE THE ANCHOR AND ONLY TWO, and both are the editor's rather
// than this application's: the migration notice on open, and the publish refusal. This
// application supplies the data for each and renders neither.
//
// THE ORDER: the widget title at display size, the editor, then the content view. The
// toolbar sits above all of it carrying the bundle identifier, which is what a person
// checks first when a demonstration shows the wrong thing.
//
// LOGIC LIVES IN `./bundle.js`, `./open-content.js`, `./publish.js` AND
// `./editor-seam.js`. This block wires them together and holds no decision of its own —
// see `bundle.js` for why a component is the one place a source-text walk cannot look.

import { computed, defineComponent, onMounted, ref } from 'vue';
import { createResolver, fillDefaults } from '@webnubs/studio-editor';
import { FormRoot } from '@webnubs/studio-editor/components';
import { BUNDLE_STATE, resolveBundle } from '@webnubs/editor/open';
import { createSeam } from '@webnubs/editor/seam';
import { openContent } from './open-content.js';
import { previewPropsFor } from './preview.js';
import { publishContent } from './publish.js';

/**
 * The locale the studio defaults to when a host sets none, named here because the
 * field resolver this file builds and the one `createEditorContext` builds must be
 * built with the same one.
 */
const LOCALE = 'en';

export default defineComponent({
  name: 'WnStudioHarness',
  components: { FormRoot },
  props: {
    /** The content envelope this harness opens. */
    envelope: { type: Object, required: true },
    /** Which `widgets[]` entry to edit. */
    widgetId: { type: String, required: true },
    /** How the bundle is resolved. See `main.js` for the address, which lives there. */
    load: { type: Function, required: true },
    /** What to name if the bundle does not resolve. A protocol fact, never a path. */
    artifact: { type: String, required: true },
    /** The widget's own field catalog, as its distribution published it (FORM-028). */
    fieldCatalog: { type: Object, default: () => ({}) },
    /** The title shown at display size. The widget's, not the content's. */
    title: { type: String, required: true },
    /**
     * Whether this bundle asked for its widget to be previewed beside the form.
     *
     * A DECLARATION AND NOT A TAG NAME. The name is the bundle's to resolve and it is not
     * known until the loader has run; what the selected record decides, before anything
     * has loaded, is only whether there is to be a preview at all. `./preview.js` turns
     * the two together into the props the editor receives.
     */
    preview: { type: Boolean, default: false },
  },
  setup(props) {
    const state = ref(BUNDLE_STATE.loading);
    const problem = ref(null);
    const bundle = ref(null);

    /** The migration chain, and the config the editor opens on. */
    const warnings = ref([]);
    const config = ref({});

    /** The envelope as it now stands. Replaced wholesale by a successful publish. */
    const stored = ref(props.envelope);

    const entry = computed(
      () => (stored.value?.widgets ?? []).find((one) => one?.widgetId === props.widgetId) ?? null,
    );

    onMounted(async () => {
      const resolved = await resolveBundle(props.load, props.artifact);
      state.value = resolved.state;
      problem.value = resolved.problem;
      bundle.value = resolved.bundle;

      if (resolved.state !== BUNDLE_STATE.ready) return;

      // THE RUNNER COMPLETES AS PART OF OPEN, so the notice and the form arrive
      // together and `ready` flips once, with everything the editor needs already in
      // hand — which is also what stops the chrome flashing raw catalog keys.
      const opened = openContent(entry.value, resolved.bundle);
      config.value = fillDefaults(opened.config ?? {}, resolved.bundle.formSchema);
      warnings.value = [...opened.warnings];
    });

    /*
     * THE PACKAGE'S OWN RESOLVER RATHER THAN AN INDEX INTO THE CATALOG. A widget's
     * field catalog is a JSON file that arrived with the widget, so `catalog[key]`
     * answers for keys the file never mentioned: a key of `toString` resolves to a
     * function, `?? key` never fires because a function is not nullish, and the label
     * an author reads is source code. `createResolver` reads own properties, and its
     * third tier renders an unresolved key VERBATIM, which is what UI-SPEC I-2 asks
     * for and what a partially-translated catalog needs per key (E8 partial).
     *
     * Built with the same three arguments `createEditorContext` builds its own field
     * resolver from, out of the same `catalogs` value below — no platform catalog,
     * this widget's bundle catalog, and the studio's default locale, which this
     * harness does not override. Two resolvers over one catalog that disagreed about
     * a key would put one label under the control and a different one in the message
     * about it.
     */
    const resolveFieldLabel = computed(() => createResolver(undefined, props.fieldCatalog, LOCALE));

    const seam = computed(() => {
      if (bundle.value === null) return null;
      return createSeam(bundle.value.formSchema, resolveFieldLabel.value, stored.value?.metadata);
    });

    return {
      state,
      problem,
      warnings,
      config,
      stored,
      ready: computed(() => state.value === BUNDLE_STATE.ready),
      busy: computed(() => state.value === BUNDLE_STATE.loading),
      formSchema: computed(() => bundle.value?.formSchema ?? null),
      /*
       * THE PREVIEW PROPS THE EDITOR RECEIVES, AS ONE VALUE, BOUND WITH `v-bind` BELOW.
       * `previewPropsFor` decides whether `previewTag` is among them at all — see
       * `./preview.js` for why the decision is a returned value rather than a `:preview-tag`
       * written into the template, and for why an ABSENT prop is not the same as an empty
       * one. Recomputed when the bundle resolves, which is when the tag first exists.
       */
      previewProps: computed(() =>
        previewPropsFor(props.preview, bundle.value, stored.value?.metadata),
      ),
      seam,
      catalogs: computed(() => ({ field: { bundle: props.fieldCatalog } })),
      /** The round-tripped document, as a person can read it. */
      contentView: computed(() => JSON.stringify(stored.value, null, 2)),
      /*
       * THIS APPLICATION'S OWN TWO STRINGS, IN ENGLISH, AND THE LIMIT IS DELIBERATE.
       * Every string the STUDIO renders resolves through a catalog (UI-SPEC I-3) and
       * `packages/studio-editor/test/no-display-literals.test.js` enforces it there.
       * These two are the harness's own chrome; giving a demonstration application a
       * catalog of its own would be building a product surface D-20 puts out of scope,
       * and putting them in the studio's catalog would put an application's words in a
       * package every embedder ships. See `./bundle.js` for the same note about the
       * two reason strings.
       */
      status: 'Resolving the widget bundle…',
      contentHeading: 'Content, as it would be stored',
      /**
       * The publish transaction. `FormRoot` has already run the gate and refused if it
       * had anything to refuse over; `publishContent` runs it AGAIN, and the repetition
       * is deliberate — the gate belongs to the transaction as well as to the screen,
       * so a caller wiring this application's publish path to a real store cannot
       * accidentally take the write without the check.
       *
       * @param {{config: unknown}} attempt
       * @returns {object}
       */
      publish: ({ config: edited }) => {
        const outcome = publishContent(
          stored.value,
          props.widgetId,
          edited,
          bundle.value.formSchema,
        );
        if (outcome.published) stored.value = outcome.envelope;
        return outcome;
      },
    };
  },
});
</script>

<template>
  <div class="wn-harness">
    <!--
      The toolbar. It carries the bundle identifier and, while the bundle resolves, a
      busy indicator — the two things a person checks first when a demonstration shows
      something unexpected. `aria-busy` rather than a spinner that says nothing to
      anybody who cannot see it.
    -->
    <header class="wn-harness__toolbar" :aria-busy="busy ? 'true' : undefined">
      <p class="wn-harness__artifact">{{ artifact }}</p>
      <p v-if="busy" class="wn-harness__status">{{ status }}</p>
    </header>

    <main class="wn-harness__main">
      <!-- The display size, and it WRAPS. UI-SPEC L-3 has no exception for a title. -->
      <h1 class="wn-harness__title">{{ title }}</h1>

      <!--
        The editor, and it renders in every state. While the bundle resolves `ready` is
        false and `FormRoot` draws its own field-shaped skeleton, so the harness never
        renders a half-loaded widget; a bundle that did not resolve renders the
        could-not-be-built state naming the artifact.

        `v-bind="previewProps"` IS THE PREVIEW WIRING AND IT SPREADS NOTHING FOR A BUNDLE
        THAT DECLARED NONE. On the default screen the object is empty, so `FormRoot`
        receives no `previewTag`, falls back to its own `''` default, and renders a page
        identical in structure to the one before this phase — which is what keeps
        `studio-a11y.spec.js`'s shadow-root census and node floors calibrated (D-29).
      -->
      <FormRoot
        v-bind="previewProps"
        :form-schema="formSchema"
        :config="config"
        :catalogs="catalogs"
        :warnings="warnings"
        :ready="ready"
        :problem="problem"
        :validate-field="seam"
        :publish="publish"
      />

      <!--
        THE ONE PLACE AN INNER SCROLL CONTAINER IS PERMITTED IN THIS PHASE, and it is
        the deliberate exception to UI-SPEC A-8 rather than an inconsistency. A-8
        forbids a scroller inside a GROUP: a form region is something an author works
        through, and a nested scroller inside one is a documented screen-reader and
        reflow hazard that hides fields somebody has to fill in. This is not a form
        region. It is a read-only inspection surface showing the round-tripped document,
        it is the second of the two places the monospace stack is used, and letting it
        grow to the length of a content document would push everything after it —
        including nothing, since it is last — off a screen for no benefit. It scrolls
        within a bounded block size.
      -->
      <section class="wn-harness__content">
        <h2 class="wn-harness__content-heading">{{ contentHeading }}</h2>
        <pre class="wn-harness__json" tabindex="0">{{ contentView }}</pre>
      </section>
    </main>
  </div>
</template>

<style>
/*
 * The harness's own rules. They are NOT part of `@webnubs/studio-editor`'s stylesheet
 * — this is an application build — but they use the same token layer,
 * because a demonstration themed differently from the thing it demonstrates would be
 * demonstrating something else.
 */

.wn-harness {
  min-block-size: 100vh;
  background-color: var(--wn-surface);
  color: var(--wn-fg);
  font-family: var(--wn-font-sans);
  font-size: var(--wn-font-size-body);
  line-height: var(--wn-line-height-body);
}

.wn-harness__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--wn-space-sm);
  padding-block: var(--wn-space-sm);
  padding-inline: var(--wn-space-md);
  background-color: var(--wn-surface-panel);
  border-block-end: var(--wn-border-width) solid var(--wn-border-subtle);
}

.wn-harness__artifact {
  margin: 0;
  font-family: var(--wn-font-mono);
  font-size: var(--wn-font-size-label);
  color: var(--wn-fg-muted);
  overflow-wrap: anywhere;
}

.wn-harness__status {
  margin: 0;
  font-size: var(--wn-font-size-label);
  color: var(--wn-fg-muted);
}

.wn-harness__main {
  /* The toolbar-to-form step in the spacing scale. */
  padding-block-start: var(--wn-space-2xl);
  padding-block-end: var(--wn-space-3xl);
}

.wn-harness__title {
  max-inline-size: var(--wn-form-max-inline-size);
  margin-inline: auto;
  margin-block: 0 var(--wn-space-lg);
  padding-inline: var(--wn-space-md);
  font-size: var(--wn-font-size-display);
  font-weight: var(--wn-font-weight-heading);
  line-height: var(--wn-line-height-display);
  /* WRAPS, NEVER TRUNCATES (L-3, E6 long-text). `anywhere` so an unbroken token in a
   * widget's name breaks instead of forcing the column to scroll at 320px. */
  overflow-wrap: anywhere;
}

.wn-harness__content {
  max-inline-size: var(--wn-form-max-inline-size);
  margin-inline: auto;
  margin-block-start: var(--wn-space-2xl);
  padding-inline: var(--wn-space-md);
}

.wn-harness__content-heading {
  margin-block: 0 var(--wn-space-sm);
  font-size: var(--wn-font-size-heading);
  font-weight: var(--wn-font-weight-heading);
  line-height: var(--wn-line-height-heading);
  overflow-wrap: anywhere;
}

.wn-harness__json {
  /* The permitted scroller. See the comment on the section above for why this one and
   * nothing else in the phase. `tabindex="0"` on the element, because a region that
   * scrolls must be reachable by keyboard — 2.1.1, and the failure a scroller usually
   * introduces. */
  max-block-size: 24em;
  overflow: auto;
  margin: 0;
  padding: var(--wn-space-md);
  font-family: var(--wn-font-mono);
  font-size: var(--wn-font-size-label);
  line-height: var(--wn-line-height-label);
  background-color: var(--wn-surface-panel);
  border: var(--wn-border-width) solid var(--wn-border-subtle);
  border-radius: var(--wn-space-xs);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.wn-harness__json:focus-visible {
  outline: var(--wn-focus-ring-width) solid var(--wn-accent);
  outline-offset: var(--wn-focus-ring-offset);
}
</style>
