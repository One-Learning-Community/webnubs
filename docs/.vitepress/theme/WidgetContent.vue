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
  <template v-if="hasFiles">
    <p>
      Each file needs its credit in <code>metadata.assets</code>: where it is, its title, who made
      it, and its licence. A widget won't show a file that has none.
    </p>
    <p>
      Keep your files on the same site as the page, such as in your app's public storage, and give
      each one's whole address. The page's security policy blocks images, recordings and videos from
      anywhere else, unless you
      <a
        href="https://github.com/One-Learning-Community/webnubs/blob/main/php/laravel/README.md#the-content-security-policy"
        >write the policy yourself</a
      >
      and add that site to <code>img-src</code> or <code>media-src</code>. The address must start
      with <code>https</code>. While you develop, a widget also accepts
      <code>http://localhost</code>, but the package's check on settings doesn't.
    </p>
  </template>
</template>
