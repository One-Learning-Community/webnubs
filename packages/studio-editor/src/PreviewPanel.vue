<script>
// The widget preview: a shell over `./preview/`, and deliberately nothing more.
//
// THIS SCRIPT BLOCK HOLDS NO LOGIC, AND THE EMPTINESS IS A SECURITY PROPERTY RATHER THAN A
// STYLE. `CustomFieldSlot.vue`'s header states the rule and the measurement behind it:
// `test/no-remote-fields.test.js` proves this package's element-mount paths resolve no
// address by WALKING THEIR SOURCE TEXT, matching specifiers with a regular expression
// rather than a parser, and that walk CANNOT READ A SINGLE-FILE COMPONENT'S SCRIPT BLOCK.
// Logic put here is invisible to it and the report goes on saying clean, which is worse
// than not having the check — a clean report is exactly what a working check produces.
//
// So every decision lives in `./preview/use-preview.js`, `./preview/host.js` and
// `./preview/preferences.js`, which are plain modules a source walk can read.
//
// THE PANEL HAS AN `<h2>` AND NO ACCESSIBLE NAME, SO IT IS NOT A LANDMARK (V-3).
// `wn-unbuilt-form` and the harness's content region are already exactly this shape.
// Adding `aria-labelledby` would make it a `region` landmark and change the page's
// landmark census — which `packages/conformance/tests/studio-a11y.spec.js` measures, on a
// page D-29 keeps this panel off, so the change would land unmeasured.
//
// IT IS A SIBLING OF THE FORM AND NEVER INSIDE ONE (V-2). Three independently sufficient
// reasons, each argued at `FormRoot.vue`'s render site: it is not a form region; a widget's
// button inside a form is a submit hazard resting on a shadow-boundary subtlety somebody
// could remove; and the announcement channel drops rather than holds anything enqueued
// while the form is busy.
//
// IT NEVER MOVES FOCUS, IN ANY TRANSITION (V-5). Not on mount, not on a document update,
// not when the never-available line replaces the stage. The author's focus is in the form,
// which is where they put it, and the studio's answer to "something changed where you are
// not looking" is the one live region — this panel does not get a second answer.

import { defineComponent } from 'vue';
import { DEFINITION_WAIT_MS } from './custom-field/mount.js';
import { PreviewStage, usePreview } from './preview/use-preview.js';

export default defineComponent({
  name: 'WnPreviewPanel',
  components: { PreviewStage },
  props: {
    /**
     * The element name the bundle declared, already resolved by the application.
     *
     * A NAME AND NEVER AN ADDRESS. See `FormRoot.vue`'s prop block for why the embedder
     * supplies it and why this package resolves nothing.
     */
    tag: { type: String, required: true },
    /**
     * How long to wait for the element's definition before saying it never became
     * available (V-8).
     *
     * THE SAME BUDGET A CUSTOM FIELD GETS, and exposed for the same reason
     * `custom-field/mount.js:198` exposes it and `FormRoot`'s `schedule` prop exists: so a
     * test can OBSERVE the expiry rather than sleep through it. It is omitted in every
     * ordinary embedding — the panel is gated on `ready`, so the definition is already
     * registered and the wait never starts.
     */
    waitMs: { type: Number, default: DEFINITION_WAIT_MS },
    /**
     * The widget's `form-schema.json`, parsed — the same object the form is built from.
     *
     * IT IS HERE BECAUSE S-5 IS A HOST OBLIGATION AND NOT A WIDGET ONE. The preview
     * never hands the element a document that does not validate whole, so the widget's
     * own error state is unreachable rather than rare — and the schema the document is
     * judged against has to be the widget's own. Absent means nothing can be judged, so
     * nothing mounts; see `preview/document.js` for why that is the honest answer rather
     * than a gap.
     */
    formSchema: { type: Object, default: null },
    /**
     * The content envelope's `metadata` block, carried for the acceptance test.
     *
     * THE ASSET-REFERENCE CONSTRAINT JOINS AGAINST `metadata.assets[].source`, so a
     * whole-document check run without this block reports a false absence on every
     * attributed image and the panel mounts nothing at all. See `preview/document.js` for
     * the measurement that produced this prop.
     */
    metadata: { type: Object, default: null },
    /** The widget's declared theming tokens, as `FormRoot` has them. */
    tokenDeclarations: { type: Array, default: () => [] },
    /** The author's theme values, applied to the widget on the stage. */
    tokens: { type: Object, default: () => ({}) },
  },
  setup: (props) => usePreview(props),
});
</script>

<template>
  <section class="wn-preview">
    <h2 class="wn-preview__heading">{{ chrome('studio.preview.heading') }}</h2>

    <!--
      E2 empty (S-8). No stage and no element until there is something real to show: a
      widget handed no configuration renders blank, and a blank widget reads as broken
      rather than as "you have not written anything yet".
    -->
    <p v-if="isNothing" class="wn-preview__absent">{{ chrome('studio.preview.nothing') }}</p>

    <!--
      E1 error (V-8). The bounded wait expired without a definition, so the panel says so
      and MOUNTS NO ELEMENT — not an undefined element that renders nothing, which is the
      silent version of the same fault. It replaces the stage rather than sitting beside
      it, so there is one thing on screen and it is the true one.
    -->
    <p v-else-if="isNeverDefined" class="wn-preview__absent">{{ errorText }}</p>

    <!--
      The mounted state: the notice above the stage, the widget on it, and beneath it the
      standing note and the readout of what was actually delivered.
    -->
    <template v-else>
      <!--
        THE STALENESS NOTICE, AND ITS PRESENCE IS AN IF-AND-ONLY-IF RATHER THAN A FLAG
        (S-3). `isStale` is a comparison of the document the author now has against the
        one on the element, so an author who types a character and deletes it again is
        told nothing — because nothing has changed.

        NO ICON (C-7) AND NO DANGER TREATMENT (C-3). The notice claims neither semantic
        tier, so a glyph would assert a severity the words are careful not to assert, and
        being mid-edit is the ordinary condition of authoring rather than a fault.

        NOT ANNOUNCED (S-7). The blur that produced the verdict has already enqueued that
        verdict into the one live region, and a second message about the same blur is
        exactly the double-speech a single-consumer queue exists to prevent.
      -->
      <p v-if="isStale" class="wn-preview__stale">{{ chrome(staleKey) }}</p>

      <PreviewStage :tag="tag" :properties="properties" :attach="attach" :report="report" />

      <!--
        C-6. Two absences and one presence, in that order, and every clause is checkable
        against a case in this phase: nothing is saved, nothing is recorded, and what the
        widget announces goes to this page's status region.
      -->
      <p class="wn-preview__note">{{ chrome('studio.preview.note') }}</p>

      <!--
        THE READOUT, AND ITS VALUES WERE READ BACK OFF THE ELEMENT (F-3). Rendered only
        once there has been an element to read, because three rows with nothing in them
        would be the empty readout E4 says cannot happen. It is never behind a disclosure
        (F-5): a disclosure would be this panel's only interactive control, added to hide
        three short strings, and it would hide them by default.
      -->
      <template v-if="readout">
        <p class="wn-preview__lead">{{ chrome('studio.preview.delivered') }}</p>
        <!-- Children are terms and values only, so the definition-list rules bind. -->
        <dl class="wn-preview__readout">
          <template v-for="row in readout" :key="row.term">
            <dt>{{ chrome(row.term) }}</dt>
            <dd>{{ row.value }}</dd>
          </template>
        </dl>
        <p class="wn-preview__note">{{ chrome('studio.preview.delivered.source') }}</p>
      </template>
    </template>
  </section>
</template>

<style>
/*
 * L-6 AND L-7: NO FIXED BLOCK SIZE ANYWHERE, EVERYTHING WRAPS, NOTHING TRUNCATES. The
 * stage grows with the widget, and there is no `text-overflow` in this file — a preview
 * that ellipsised its own notice would hide the sentence that explains it. The column
 * layout, the sticky behaviour and the stage's token reset are the earlier change's and are argued
 * there; nothing here declares a maximum block size or an inner scroller, which L-5
 * refuses outright.
 *
 * Logical properties only (L-3), which `test/tokens.test.js` holds the shared stylesheet
 * to and which nothing in this panel is exempt from.
 */

.wn-preview {
  padding-inline: var(--wn-space-md);
  padding-block: var(--wn-space-md);
  /* Below the two-column threshold the panel is beneath the whole form, so it
     takes the largest step in the scale to separate it from the publish control.
     `tokens.css` zeroes this inside the container query, where the panel is in
     the second column and the gap is an inline one. */
  margin-block-start: var(--wn-space-2xl);
  /* The studio chrome around the stage, so the stage's white reads as a distinct
     surface. The readout's muted values are computed against this one at 6.07:1. */
  background-color: var(--wn-surface-panel);
}

.wn-preview__heading {
  margin-block: 0 var(--wn-space-sm);
  font-size: var(--wn-font-size-heading);
  font-weight: var(--wn-font-weight-heading);
  line-height: var(--wn-line-height-heading);
  overflow-wrap: anywhere;
}

.wn-preview__absent {
  margin: 0;
  color: var(--wn-fg-muted);
  overflow-wrap: anywhere;
}

/*
 * EVERY `var()` HERE CARRIES ITS FALLBACK, AND THAT IS FORCED BY THE RULE ONE FILE OVER
 * RATHER THAN BY HOUSE STYLE. `tokens.css`'s stage rule resets `--wn-space-md`,
 * `--wn-border-width` and `--wn-border` to `initial` ON THIS SAME ELEMENT, deliberately,
 * so the widget renders against its own defaults instead of the studio's palette.
 * `initial` on a custom property is the guaranteed-invalid value: a `var()` with no
 * fallback substituting it makes the WHOLE declaration invalid at computed-value time,
 * and the property falls back to `unset` — which for `padding` and the `border`
 * longhands is `0` and `none`. Written without the fallbacks this rule declared a box
 * and produced none, silently, which is the failure L-9 below is about.
 *
 * The fallbacks are the studio's own values for the three tokens, which is the pattern
 * `tokens.css` already uses for the five inherited properties and for
 * `background-color` on this element. The stage's BOX is studio chrome and is not the
 * widget's to theme; only what is INSIDE it renders against the widget's defaults.
 */
/*
 * L-9: THE STAGE CARRIES A BOUNDARY BECAUSE A FILL IS NEVER A BOUNDARY. The stage is
 * `--wn-surface` white on the panel's own panel surface, a 1.06:1 difference and therefore
 * invisible; the Flashcard's front face is also white, so without a line the stage has no
 * edge and the card has no context.
 */
.wn-preview__stage {
  padding: var(--wn-space-md, 16px);
  border: var(--wn-border-width, 1px) solid var(--wn-border, #6f7784);
  background-color: var(--wn-surface, #ffffff);
}

/*
 * THE STALENESS NOTICE. A sunken block with an inline-start rail, at Body role, and
 * NEITHER THE ACCENT NOR THE DANGER TREATMENT (C-3): the rail is `--wn-border`, which
 * is the neutral one. No fixed block size, no clip; two sentences that wrap and
 * lengthen the panel above the stage.
 */
.wn-preview__stale {
  margin-block: 0 var(--wn-space-sm);
  padding: var(--wn-space-sm);
  border-inline-start: var(--wn-invalid-rail-width) solid var(--wn-border);
  background-color: var(--wn-surface-sunken);
  overflow-wrap: anywhere;
}

/*
 * S-6: THE STAGE DOES NOT CHANGE APPEARANCE WHEN THE PREVIEW IS STALE. There is
 * deliberately no `.wn-preview__stale ~ .wn-preview__stage` rule here, and no dimming,
 * fading, greying, overlay or border-colour change anywhere in this file. Dimming is
 * the obvious design and it is wrong twice: it misrepresents the widget's rendering,
 * which is the one thing this panel exists to show truthfully, and it applies an
 * unstated contrast change to content whose contrast was computed against a specific
 * surface. The notice is the whole signal, and it is text — which is also what keeps
 * 1.4.1 satisfied without a second, colour-only cue.
 */

.wn-preview__note,
.wn-preview__lead {
  margin-block: var(--wn-space-sm) 0;
  color: var(--wn-fg-muted);
  font-size: var(--wn-font-size-label);
  line-height: var(--wn-line-height-label);
  overflow-wrap: anywhere;
}

/*
 * THE READOUT. Two content-sized tracks rather than a fixed term column, so a long
 * localised term and a long BCP-47 tag both wrap instead of forcing horizontal scroll
 * at 320px (L-7). The children are `dt` and `dd` only — no wrapper element — because
 * that is what makes the definition-list rules bind.
 */
.wn-preview__readout {
  display: grid;
  grid-template-columns: auto 1fr;
  column-gap: var(--wn-space-xs);
  row-gap: var(--wn-space-sm);
  margin-block: var(--wn-space-sm) 0;
  font-size: var(--wn-font-size-label);
  line-height: var(--wn-line-height-label);
}

.wn-preview__readout dt {
  font-weight: var(--wn-font-weight-label);
  overflow-wrap: anywhere;
}

.wn-preview__readout dd {
  margin: 0;
  color: var(--wn-fg-muted);
  overflow-wrap: anywhere;
}
</style>
