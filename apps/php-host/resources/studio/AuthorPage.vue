<script>
// The author page: one WebNubs editor on the whole content instance. Save keeps the draft;
// Publish saves, then publishes the draft. The editor checks the document first; the server
// checks it again (structure, each container's agreement with its slots, every widget's
// settings) and its refusals come back as `problems` the editor can open.

import { defineComponent, ref } from 'vue';
import WebNubsEditor from '@webnubs/editor';
import '@webnubs/editor/style.css';
import { publishContent, saveContent } from './save.js';

function hostSentence(outcome) {
  switch (outcome.reason) {
    case 'invalid':
      return "This host's checks refused the content. Nothing was saved.";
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
  components: { WebNubsEditor },
  props: {
    /** The server's data block (AuthorController::show). */
    data: { type: Object, required: true },
  },
  setup(props) {
    const data = props.data;
    const editor = ref(null);
    const problems = ref(null);
    const status = ref('');
    let busy = false;

    const loadWidget = async (module) => {
      const url = new URL(data.widgetTypeUrl, location.href);
      url.searchParams.set('module', module);
      const response = await fetch(url, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`the widget could not be loaded (HTTP ${response.status})`);
      return response.json();
    };

    async function save(thenPublish) {
      if (busy) return;
      busy = true;
      status.value = '';
      try {
        const verdict = await editor.value.check();
        if (!verdict.ok) return;
        const outcome = await saveContent(globalThis.fetch.bind(globalThis), data.save, verdict.content);
        if (!outcome.ok) {
          const sentence = outcome.message === undefined ? hostSentence(outcome) : outcome.message;
          problems.value = { message: sentence, problems: outcome.problems ?? [] };
          return;
        }
        problems.value = null;
        if (thenPublish) {
          const published = await publishContent(globalThis.fetch.bind(globalThis), { url: data.publish.url, csrfToken: data.save.csrfToken });
          if (!published.ok) {
            // The draft is saved either way; say what happened to the publish.
            const sentence =
              published.message ??
              (published.status === null || published.status === undefined
                ? 'The server could not be reached to publish. The draft was saved; it was not published.'
                : `Publishing failed: the server answered with status ${published.status}. The draft was saved; it was not published.`);
            problems.value = { message: sentence, problems: published.problems ?? [] };
            return;
          }
          status.value = 'published';
          editor.value.announce('Content published.');
        } else {
          status.value = 'saved';
          editor.value.announce('Draft saved.');
        }
      } finally {
        busy = false;
      }
    }

    return { data, editor, problems, status, loadWidget, save };
  },
});
</script>

<template>
  <div class="grout-author">
    <WebNubsEditor
      ref="editor"
      :content="data.content"
      :widget-types="data.widgetTypes"
      :load-widget="loadWidget"
      :locale="data.locale"
      :preview="data.preview"
      :problems="problems"
    >
      <template #actions>
        <div class="grout-author__publish">
          <button type="button" class="wn-button" @click="save(false)">Save draft</button>
          <button type="button" class="wn-button wn-button--publish" @click="save(true)">Publish content</button>
          <p v-if="status === 'saved'" class="grout-author__published">Draft saved.</p>
          <p v-if="status === 'published'" class="grout-author__published">
            Published. <a :href="data.contentUrl">View {{ data.title }}</a>
          </p>
        </div>
      </template>
    </WebNubsEditor>
  </div>
</template>

<style>
.grout-author__publish {
  max-inline-size: var(--wn-form-max-inline-size, 40rem);
  margin-inline: auto;
  margin-block-start: var(--wn-space-lg, 1.5rem);
  padding-inline: var(--wn-space-md, 1rem);
}
</style>
