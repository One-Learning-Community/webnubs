<script>
// The Widgets page: the host's theme for each installed widget (WidgetThemeController).
//
// ONE PANEL FOR HOST AND AUTHOR. Each widget's values are edited in studio-editor's own
// ThemeSection, the section the author page shows, so a token looks and is checked the same on
// both screens. Each section gets its own id prefix: every WebNubs widget declares the same
// names, and two inputs with one id would leave a label pointing at the wrong one.
//
// ONE SAVE PER WIDGET. A widget's values and its author-theming switch are saved together, by
// its own button, and its own status line says what happened. The section's heading is an h3,
// under the widget's own h2.
//
// FOLDED, AND THEMABLE WIDGETS FIRST. A widget can declare dozens of tokens, so each widget's
// fields sit in a native <details> whose summary says how many values are set and whether authors
// may theme it. Widgets that declare nothing come after every widget that does.
import { defineComponent, reactive } from 'vue';
import { ThemeSection } from '@webnubs/studio-editor/components';

import { saveTheme } from './theme-save.js';

const REASONS = {
  malformed: 'the server could not read these values',
  'not-installed': 'this widget is no longer installed',
};

export default defineComponent({
  name: 'GroutWidgetsPage',
  components: { ThemeSection },
  props: {
    /** The server's data block (WidgetThemeController::index). */
    data: { type: Object, required: true },
  },
  setup(props) {
    // A stable sort: the server's order (by title) within each group.
    const ordered = [
      ...props.data.widgets.filter((widget) => widget.declarations.length !== 0),
      ...props.data.widgets.filter((widget) => widget.declarations.length === 0),
    ];
    const widgets = reactive(
      ordered.map((widget, index) => ({
        ...widget,
        index,
        values: { ...widget.values },
        /** Tokens whose input holds text the section marked as not valid and did not emit. */
        invalid: [],
        status: '',
        saving: false,
      })),
    );

    async function save(widget) {
      // A value the host can see marked as not valid would not be in what is sent; saying
      // "Saved." over it would be false. Nothing is sent until it is fixed or reset.
      if (widget.invalid.length !== 0) {
        widget.status = 'Not saved: fix or reset the values marked as not valid.';
        return;
      }
      widget.saving = true;
      widget.status = '';
      const outcome = await saveTheme(globalThis.fetch.bind(globalThis), props.data.save, {
        path: widget.path,
        values: widget.values,
        authorTheming: widget.authorTheming,
      });
      widget.saving = false;
      if (outcome.ok) widget.status = 'Saved.';
      else if (outcome.reason in REASONS) widget.status = `Not saved: ${REASONS[outcome.reason]}.`;
      else if (outcome.status === null) widget.status = 'Not saved: the server could not be reached.';
      else widget.status = `Not saved: the server answered with status ${outcome.status}.`;
    }

    function summaryOf(widget) {
      const count = Object.keys(widget.values).length;
      const values = count === 0 ? 'no values set' : count === 1 ? '1 value set' : `${count} values set`;
      return widget.authorTheming ? `Theme: ${values}` : `Theme: ${values}; authors may not theme it`;
    }

    // Two installed widgets can carry one name (a widget and a fork of it), and then the name alone
    // does not tell their sections apart. The path does.
    const titles = widgets.map((widget) => widget.title);
    function labelOf(widget) {
      const heading = `grout-widget-${widget.index}`;
      return titles.indexOf(widget.title) === titles.lastIndexOf(widget.title) ? heading : `${heading} grout-widget-path-${widget.index}`;
    }

    return { widgets, save, summaryOf, labelOf };
  },
});
</script>

<template>
  <div class="grout-widgets wn-studio">
    <section
      v-for="widget in widgets"
      :key="widget.path"
      class="grout-widgets__widget"
      :data-widget-path="widget.path"
      :aria-labelledby="labelOf(widget)"
    >
      <h2 :id="`grout-widget-${widget.index}`">{{ widget.title }}</h2>
      <p :id="`grout-widget-path-${widget.index}`" class="grout-widgets__path"><code>{{ widget.path }}</code></p>
      <p v-if="widget.declarations.length === 0">Nothing to theme: this widget declares no tokens.</p>
      <details v-else class="grout-widgets__fold">
        <summary>{{ summaryOf(widget) }}</summary>
        <label class="grout-widgets__switch">
          <input v-model="widget.authorTheming" type="checkbox" />
          Let authors theme this widget
        </label>
        <ThemeSection
          :declarations="widget.declarations"
          :tokens="widget.values"
          :id-prefix="`wn-host-${widget.index}`"
          heading="Token values"
          :heading-level="3"
          open
          @tokens="(next) => (widget.values = next)"
          @invalid="(names) => (widget.invalid = names)"
        />
        <button type="button" :disabled="widget.saving" @click="save(widget)">Save {{ widget.title }}</button>
      </details>
      <p v-if="widget.declarations.length !== 0" role="status" class="grout-widgets__status">{{ widget.status }}</p>
    </section>
  </div>
</template>

<style>
.grout-widgets__widget {
  max-inline-size: var(--wn-form-max-inline-size, 40rem);
  margin-inline: auto;
  margin-block-end: 2rem;
  padding-inline: var(--wn-space-md, 1rem);
}

.grout-widgets__switch {
  display: block;
  margin-block: 0.5rem 1rem;
}
</style>
