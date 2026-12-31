<!--
  One of the gallery's examples, running for real: an iframe on the gallery's embed view. A
  frame because the gallery's strict page policy is its own, and VitePress can't keep it.
-->
<script setup>
import { withBase } from 'vitepress';
import { onBeforeUnmount, onMounted, ref } from 'vue';

import { data as widgets } from './widgets.data.js';

const props = defineProps({ module: { type: String, required: true } });

const widget = widgets[props.module];
if (widget === undefined) throw new Error(`WidgetExample: no widget "${props.module}"`);

const gallery = withBase(`/gallery/?example=${widget.exampleId}`);
const frame = ref(null);
const height = ref(320);
let observer;

/** Follow the example's own height, so the frame never scrolls inside the page. */
function follow() {
  // The same origin on the published site; null if someone serves the gallery elsewhere.
  const body = frame.value?.contentDocument?.body;
  if (!body) return;
  observer?.disconnect();
  observer = new ResizeObserver(() => {
    height.value = Math.ceil(body.getBoundingClientRect().height);
  });
  observer.observe(body);
}

// The frame is in the server's markup, so it can finish loading before Vue is listening.
onMounted(() => {
  if (frame.value?.contentDocument?.readyState === 'complete') follow();
});
onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <figure class="widget-example">
    <iframe
      ref="frame"
      :src="`${gallery}&embed=1`"
      :title="`${widget.title}: a working example`"
      :style="{ height: `${height}px` }"
      @load="follow"
    ></iframe>
    <figcaption>
      This is the real widget. <a :href="gallery" target="_self">Open it in the gallery</a> to see
      it in other states and themes.
    </figcaption>
  </figure>
</template>

<style scoped>
.widget-example {
  margin: 24px 0;
}

/* A light surface in both themes: the example is drawn in the widgets' own light defaults. */
iframe {
  display: block;
  /* The height set on it is the example's own, so the border goes outside. */
  box-sizing: content-box;
  width: calc(100% - 2px);
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: #ffffff;
}

figcaption {
  margin-top: 8px;
  font-size: 14px;
  color: var(--vp-c-text-2);
}
</style>
