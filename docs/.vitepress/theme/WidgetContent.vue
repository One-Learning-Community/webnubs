<!-- The content behind a widget's live example, in the theme's own code block. -->
<script setup>
import { data as widgets } from './widgets.data.js';

const props = defineProps({ module: { type: String, required: true } });

const { content } = widgets[props.module];
const hasFiles = JSON.parse(content).metadata !== undefined;
</script>

<template>
  <div class="language-json">
    <button title="Copy Code" class="copy"></button><span class="lang">json</span>
    <pre tabindex="0"><code>{{ content }}</code></pre>
  </div>
  <p>
    An entry also has a <code>module</code>, which names the copy of the widget installed in your
    app. <a href="/webnubs/guide/get-started">Get started</a> has a whole content document, with the
    code that fills that in.
  </p>
  <p v-if="hasFiles">
    Files need a full <code>https</code> address, and each one needs its credit in
    <code>metadata.assets</code>: where it is, its title, who made it, and its licence. A widget
    won't show a file that has none.
  </p>
</template>
