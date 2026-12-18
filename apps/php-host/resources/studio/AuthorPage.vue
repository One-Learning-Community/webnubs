<script>
// The author page: one widget entry, edited in the WebNubs editor and published to this host.
//
// WIRING ONLY, AND BUILT ON THE PUBLISHED EDITOR. The form, the upgrade on open, the live preview
// and the publish checks are @webnubs/editor's, imported from its built dist/ exactly as any
// host's page would import them. What is left here is what is this host's: the Publish button,
// the PUT (./save.js), the sentence for each of this server's refusals, and the link to the
// published content.
//
// PUBLISH IS: ASK THE EDITOR, THEN SAVE. The button calls the editor's `check()`. A refusal there
// is already on screen, focused, and nothing is sent. A pass is PUT to this host; the server's
// refusal goes back into the editor as `problems`, with this page's sentence for it, and the
// editor lists it against the fields it names. Success is said through the editor's one live
// region.
//
// The page's own strings are English literals: the studio's chrome resolves through its catalog,
// and these few lines are this host's, not the studio's. Text interpolation only; nothing here
// renders raw markup.

import { defineComponent, ref } from 'vue';
import WebNubsEditor from '@webnubs/editor';
import '@webnubs/editor/style.css';
import { saveEntry } from './save.js';

/** One sentence per refusal this host's server makes. Each says that nothing was saved. */
function hostSentence(outcome) {
  switch (outcome.reason) {
    case 'invalid':
      return "This host's validator, the same one this page uses, refused the content. Nothing was saved.";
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
  components: { WebNubsEditor },
  props: {
    /** The server's data block (AuthorController::show). */
    data: { type: Object, required: true },
  },
  setup(props) {
    const data = props.data;
    const editor = ref(null);
    const problems = ref(null);
    const published = ref(false);
    let busy = false;

    async function publish() {
      if (busy) return;
      busy = true;
      published.value = false;
      try {
        const verdict = await editor.value.check();
        if (!verdict.ok) return;
        const outcome = await saveEntry(globalThis.fetch.bind(globalThis), data.save, {
          config: verdict.config,
          configVersion: verdict.configVersion,
          ...(verdict.tokens === undefined ? {} : { tokens: verdict.tokens }),
        });
        if (!outcome.ok) {
          problems.value = { message: hostSentence(outcome), problems: outcome.problems ?? [] };
          return;
        }
        problems.value = null;
        published.value = true;
        editor.value.announce('Content published.');
      } finally {
        busy = false;
      }
    }

    return { data, editor, problems, published, publish };
  },
});
</script>

<template>
  <div class="grout-author">
    <WebNubsEditor
      ref="editor"
      :widget="data.widget"
      :module="data.module"
      :files="data.files"
      :locale="data.locale"
      :preview="data.preview"
      :tokens="data.tokens"
      :problems="problems"
    >
      <template #actions>
        <div class="grout-author__publish">
          <button type="button" class="wn-button wn-button--publish" @click="publish">Publish content</button>
          <p v-if="published" class="grout-author__published">
            Published. <a :href="data.contentUrl">View {{ data.content.title }}</a>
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
