<script>
// What changed under the author while they were not looking (MIGRATE-046).
//
// IT RENDERS NOTHING WHEN NOTHING HAPPENED, AND THAT ABSENCE IS THE REQUIREMENT
// RATHER THAN A TIDINESS. UI-SPEC E4's `empty` row: there is no empty migration
// notice. `run.js` already declines to report a chain that did no work, and its
// comment gives the reason a consumer must not undo it — an "up to date" banner on
// every open is what teaches an author to dismiss migration notices, and the next
// one will matter. So `summariseChain` answers `present: false` and this component
// draws no element at all; the assertion in `test/migration-notice.test.js` is an
// absence from the document rather than an emptiness in it.
//
// IT TAKES THE FOCAL POSITION ON OPEN, WHICH THE LAYOUT CONTRACT PERMITS FOR
// EXACTLY TWO STATES. UI-SPEC L-0 gives the harness one primary anchor — the
// publish control, the only accent-filled element on screen — and names the two
// things allowed to displace it: this notice, because it reports that something
// changed under the author, and the publish refusal. So the notice takes the accent
// TINT, the accent inline-start rail and the information glyph (Color, reserved-for
// entry 4), and it adds NO second filled control: the disclosure is neutral,
// transparent-filled with the standard boundary, like every other non-publish
// control in this package.
//
// INFORMATIONAL AND NOT ALARMING, WHICH IS WHY THERE IS NO THIRD SEMANTIC COLOUR.
// The obvious design gives migration warnings an amber tier. UI-SPEC declines, and
// the reason is MIG-01: the content OPENED. Nothing here is a failure of the
// author's, nothing here blocks them, and the alarm state in this phase belongs to
// the publish attempt (UI-SPEC A-6) rather than to the open.
//
// THE CHAIN IS BEHIND A DISCLOSURE AND THE ROWS ARE REMOVED RATHER THAN HIDDEN.
// `v-if` and not `v-show`: a hidden row is still in the accessibility tree under
// some arrangements and is still measured, and E4's `overflow` row requires a chain
// of ANY length to leave the notice itself a heading plus one line. Twenty steps
// therefore cost the collapsed notice nothing, which is measured rather than
// asserted.
//
// IT ANNOUNCES ONCE, THROUGH THE ONE LIVE REGION (UI-SPEC A-4, A11Y-004). On mount,
// which is when the form leaves its busy state — `FormRoot.vue` renders this only
// once `ready`, and the announcer DROPS rather than holds anything enqueued before
// then, so an announcement made into a skeleton is not a message that arrives late.
// It does not add a region of its own; `test/live-region.test.js` counts.

import { computed, defineComponent, onMounted, ref } from 'vue';
import { useEditor } from './editor-context.js';
import { fill } from './i18n/fill.js';
import { IconDisclosure, IconInfo } from './icons.js';
import { CHAIN_KINDS, HEADING_MODES, summariseChain } from './migration-chain.js';

/**
 * Which heading key a summary's mode selects.
 *
 * A MAP RATHER THAN A CONCATENATION, for `grant.js`'s reason applied to a catalog
 * lookup: `studio.migration.heading.${mode}` would build a key out of a value, and
 * the modes are this package's own — but the habit is the thing, and one of the four
 * has no suffix at all, so the concatenation would have needed a special case anyway.
 */
const HEADING_KEYS = Object.freeze({
  [HEADING_MODES.span]: 'studio.migration.heading',
  [HEADING_MODES.incomplete]: 'studio.migration.heading.incomplete',
  [HEADING_MODES.ahead]: 'studio.migration.heading.ahead',
  [HEADING_MODES.unreadable]: 'studio.migration.heading.unreadable',
});

/**
 * Which outcome sentence a row's kind selects.
 *
 * THE MEMBERSHIP TEST RUNS BEFORE THE KEY IS BUILT, which is the same ordering
 * `custom-field/slot.js` and `fields/FieldDiagnostic.vue` reached from the same
 * constraint. A `kind` arrives inside a chain a widget's records produced, so a kind
 * outside the closed five must decide nothing — and it must still render a row, or
 * an author reads a chain with a hole in it as a chain that was fine.
 */
const OUTCOME_KEYS = Object.freeze({
  [CHAIN_KINDS.applied]: 'studio.migration.outcome.applied',
  [CHAIN_KINDS.failed]: 'studio.migration.outcome.failed',
  [CHAIN_KINDS.gap]: 'studio.migration.outcome.gap',
  [CHAIN_KINDS.duplicate]: 'studio.migration.outcome.duplicate-version',
  [CHAIN_KINDS.ahead]: 'studio.migration.outcome.ahead-of-schema',
});

const UNKNOWN_OUTCOME_KEY = 'studio.migration.outcome.unknown';

export default defineComponent({
  name: 'WnMigrationNotice',
  components: { IconDisclosure, IconInfo },
  props: {
    /**
     * The `warnings` array exactly as `@webnubs/migrate`'s `run()` returned it.
     *
     * Not reshaped by the caller, and deliberately not a richer object: the notice
     * is handed the chain and nothing else, which is what lets it render a chain
     * that was stored as well as one that was just produced.
     */
    warnings: { type: Array, default: () => [] },
  },
  setup(props) {
    const editor = useEditor();
    const chrome = editor.chrome;

    const summary = computed(() => summariseChain(props.warnings));
    const expanded = ref(false);

    /**
     * The disclosure's target. Taken from the editor's own generator so that two
     * editors on one page cannot collide — the reason `field-id.js` exists.
     */
    const chainId = editor.nextId('migration-chain');

    const heading = computed(() =>
      fill(chrome(HEADING_KEYS[summary.value.headingMode]), {
        from: summary.value.fromVersion,
        to: summary.value.toVersion,
      }),
    );

    const body = computed(() =>
      summary.value.appliedCount === 0
        ? chrome('studio.migration.body.none')
        : chrome('studio.migration.body', summary.value.appliedCount),
    );

    onMounted(() => {
      if (!summary.value.present) return;
      editor.announce(
        fill(chrome('studio.migration.announcement'), {
          heading: heading.value,
          body: body.value,
        }),
      );
    });

    return {
      chrome,
      chainId,
      expanded,
      present: computed(() => summary.value.present),
      rows: computed(() => summary.value.rows),
      heading,
      body,
      /**
       * The revisions one row moved between — or, for the row whose endpoints were
       * never revisions, the values that actually arrived.
       *
       * @param {object} row
       * @returns {string}
       */
      stepOf: (row) =>
        row.arrived === null
          ? fill(chrome('studio.migration.step'), { from: row.fromVersion, to: row.toVersion })
          : fill(chrome('studio.migration.step.unreadable'), {
              declared: row.arrived.declared,
              target: row.arrived.target,
            }),
      /**
       * What became of one step.
       *
       * @param {object} row
       * @returns {string}
       */
      outcomeOf: (row) =>
        fill(chrome(row.known ? OUTCOME_KEYS[row.kind] : UNKNOWN_OUTCOME_KEY), {
          reason: row.reason,
        }),
    };
  },
});
</script>

<template>
  <!--
    A `section` with a heading rather than an `aside`. It reports something that
    happened to the document the author came to edit, in the reading order they meet
    it in; an `aside` is a complementary landmark, which is a promise that the
    content can be skipped.
  -->
  <section v-if="present" class="wn-migration">
    <h2 class="wn-migration__heading">
      <IconInfo class="wn-migration__glyph" />
      <span class="wn-migration__heading-text">{{ heading }}</span>
    </h2>

    <p class="wn-migration__body">{{ body }}</p>

    <!--
      NEUTRAL, NOT ACCENT-FILLED. UI-SPEC's accent list has four entries and a
      disclosure is none of them; a second filled control here would compete with the
      publish button for the screen's one focal point (L-0).

      `aria-expanded` and `aria-controls` rather than a `details` element: the rows
      are removed from the document when collapsed, and a `details` whose content is
      absent is a disclosure that lies about what it discloses.
    -->
    <button
      type="button"
      class="wn-button wn-migration__disclosure"
      :aria-expanded="expanded ? 'true' : 'false'"
      :aria-controls="chainId"
      @click="expanded = !expanded"
    >
      <IconDisclosure />
      <span>{{
        expanded ? chrome('studio.migration.hide') : chrome('studio.migration.show')
      }}</span>
    </button>

    <!--
      ONE ROW PER ENTRY, INCLUDING THE ENTRIES THAT ARE NOT SUCCESSES. A failed step
      renders here carrying its reason, and the form still opened — which is the whole
      point of the runner being total, and this is where an author learns that a step
      did not complete.

      NO INNER SCROLLER AND NO TRUNCATION. A chain of any length lengthens the page,
      consistent with UI-SPEC A-8, and every row wraps (L-3).
    -->
    <ol v-if="expanded" :id="chainId" class="wn-migration__chain">
      <li v-for="(row, index) in rows" :key="index" class="wn-migration__step">
        <p class="wn-migration__step-span">{{ stepOf(row) }}</p>
        <p v-if="row.changelog !== null" class="wn-migration__changelog">{{ row.changelog }}</p>
        <p v-if="row.lossy" class="wn-migration__lossy">{{ chrome('studio.migration.lossy') }}</p>
        <p class="wn-migration__outcome">{{ outcomeOf(row) }}</p>
      </li>
    </ol>
  </section>
</template>

<style>
/*
 * NO FIXED HEIGHT AND NO `overflow` DECLARATION IN THIS FILE. The first is 1.4.12's
 * text-spacing requirement; the second is UI-SPEC A-8 read the way E4's `overflow`
 * row asks for it — a long chain makes the page longer, and the collapsed notice
 * stays a heading plus a line because the rows are not in the document rather than
 * because something is clipping them.
 */

.wn-migration {
  max-inline-size: var(--wn-form-max-inline-size);
  margin-inline: auto;
  margin-block-end: var(--wn-space-2xl);
  padding: var(--wn-space-md);
  /* The accent's fourth reserved use, and its only tinted surface. */
  background-color: var(--wn-accent-tint);
  border-inline-start: var(--wn-invalid-rail-width) solid var(--wn-accent);
  border-radius: var(--wn-space-xs);
}

.wn-migration__heading {
  display: flex;
  align-items: flex-start;
  gap: var(--wn-space-xs);
  margin-block: 0 var(--wn-space-sm);
  font-size: var(--wn-font-size-heading);
  font-weight: var(--wn-font-weight-heading);
  line-height: var(--wn-line-height-heading);
  color: var(--wn-fg);
}

.wn-migration__glyph {
  flex: none;
  color: var(--wn-accent);
  /* Optically centred on the first line of the heading beside it, expressed in the
   * line box so it follows increased line spacing rather than drifting off it. */
  margin-block-start: calc((1em * var(--wn-line-height-heading) - 1em) / 2);
}

.wn-migration__heading-text,
.wn-migration__body {
  overflow-wrap: anywhere;
}

.wn-migration__body {
  margin-block: 0 var(--wn-space-sm);
  color: var(--wn-fg);
}

.wn-migration__chain {
  margin-block: var(--wn-space-md) 0;
  padding-inline-start: 0;
  list-style: none;
}

.wn-migration__step {
  margin-block-end: var(--wn-space-md);
}

.wn-migration__step:last-child {
  margin-block-end: 0;
}

.wn-migration__step-span,
.wn-migration__outcome {
  /* Chain metadata in the muted foreground (E4, `partial`). It still clears 4.5:1 on
   * the accent tint — see the token layer, where that ratio is computed rather than
   * estimated — because 14px is not WCAG large text. */
  margin: 0;
  font-size: var(--wn-font-size-label);
  line-height: var(--wn-line-height-label);
  color: var(--wn-fg-muted);
  overflow-wrap: anywhere;
}

.wn-migration__changelog {
  margin-block: var(--wn-space-xs);
  color: var(--wn-fg);
  overflow-wrap: anywhere;
}

.wn-migration__lossy {
  /* Ordinary foreground and ordinary weight. It is a statement of fact rather than a
   * verdict, and the word carries it — the colour is not doing the work here, which
   * is the point of the row existing at all. */
  margin-block: var(--wn-space-xs);
  font-weight: var(--wn-font-weight-label);
  color: var(--wn-fg);
  overflow-wrap: anywhere;
}
</style>
