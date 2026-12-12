<script>
import { defineComponent, onBeforeUnmount, ref, watch } from 'vue';

import { createSeededAdapter } from '@webnubs/demo-host/seeded-adapter';
import { checkConfigWith, createViewer, loadWidgetClasses } from '@webnubs/viewer';

/** The composed event a widget dispatches when it discards a saved record (widget-base's name). */
const DISCARDED = 'webnubs-state-discarded';

/**
 * The widget, booted by the reference viewer exactly as a real page boots it: the installed
 * module checked against its digest, the config, the saved state through the viewer's state
 * service, and the learner's preferences from the toolbar.
 *
 * Every save the widget makes is reported (`write`), so a variation can capture it; every
 * telemetry event and discard goes to the event log (`log`). The widget is booted afresh
 * whenever its module, content, seed or preferences change.
 */
export default defineComponent({
  name: 'WorkbenchStage',
  props: {
    /** `stageContent(...)`'s result, or null when there is nothing to show. */
    boot: { type: Object, default: null },
    /** `{contentLanguage, reducedMotion, contrast}` for the viewer. */
    preferences: { type: Object, required: true },
    theme: { type: String, default: 'default' },
    width: { type: String, default: 'auto' },
    /** A number that changes to force a fresh boot (Reset). */
    generation: { type: Number, default: 0 },
  },
  emits: ['write', 'log', 'checked'],
  setup(props, { emit }) {
    const root = ref(null);
    let viewer = null;
    let booting = 0;

    const stamp = () => new Date().toLocaleTimeString();
    const log = (kind, text) => emit('log', { time: stamp(), kind, text });

    const start = async () => {
      const mine = ++booting;
      viewer?.destroy();
      viewer = null;
      if (root.value === null) return;
      root.value.replaceChildren();
      if (props.boot === null) return;

      const { origins, manifest, content, seeds } = props.boot;
      const adapter = createSeededAdapter(seeds, {
        provenance: 'workbench-in-memory',
        onWrite: (widgetId, value) => {
          emit('write', value);
          log('save', JSON.stringify(value));
        },
      });
      const created = createViewer({
        origins,
        manifest,
        adapter,
        root: root.value,
        content,
        preferences: props.preferences,
        sink: (event) => log('event', JSON.stringify(event)),
        logger: { error: (...parts) => log('error', parts.map(String).join(' ')) },
      });
      viewer = created;
      await created.boot();
      if (mine !== booting) return;

      // The widget's own check of a config, in its own words, for every variation to use.
      const classes = await loadWidgetClasses({ origins, manifest, content });
      if (mine !== booting) return;
      const loaded = classes.get('stage');
      emit('checked', loaded?.ok ? (config) => checkConfigWith(loaded.WidgetClass, config) : null);
    };

    const onDiscard = (event) => {
      log('discard', `saved state not accepted: ${JSON.stringify(event.detail ?? {})}`);
    };
    watch(root, (element, old) => {
      old?.removeEventListener(DISCARDED, onDiscard);
      element?.addEventListener(DISCARDED, onDiscard);
    });

    // Booted again only when what it would boot actually changes, compared as text: the
    // content, the seed, the module and the preferences, or a Reset. A recomputed but equal
    // `boot` (the variation list re-read after the widget's check arrived, say) is not a reason,
    // and treating it as one reboots the widget in a loop.
    watch(
      () =>
        JSON.stringify([
          props.boot?.manifest,
          props.boot?.content,
          props.boot === null ? [] : [...props.boot.seeds],
          props.preferences,
          props.generation,
        ]),
      () => {
        start();
      },
    );
    watch(root, (element) => {
      if (element !== null) start();
    });

    onBeforeUnmount(() => {
      booting += 1;
      viewer?.destroy();
    });

    return { root };
  },
});
</script>

<template>
  <div
    class="wb-stage"
    :data-theme="theme === 'default' ? undefined : theme"
    :style="{ inlineSize: width === 'auto' ? undefined : `${width}px` }"
  >
    <div ref="root"></div>
  </div>
</template>
