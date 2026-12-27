<script>
// The author page: one WebNubs editor on the whole content instance. Save keeps the draft;
// Publish saves, then publishes the draft; Discard draft (once there is one, and after asking)
// drops it and reopens the page on the published content. The editor checks the document first; the server
// checks it again (structure, each container's agreement with its slots, every widget's
// settings) and its refusals come back as `problems` the editor can open.

import { defineComponent, nextTick, ref } from 'vue';
import WebNubsEditor from '@webnubs/editor';
import '@webnubs/editor/style.css';
import { placeholderAsset, sampleRecording, sampleVideo } from './placeholder.js';
import { discardContent, publishContent, saveContent } from './save.js';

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
    // Discard goes back to the published copy, so it is offered only when there is one.
    const canDiscard = ref(data.hasDraft === true && data.discard !== null);
    const confirming = ref(false);
    const discardControl = ref(null);
    const confirmControl = ref(null);
    let busy = false;

    const loadWidget = async (module) => {
      const url = new URL(data.widgetTypeUrl, location.href);
      url.searchParams.set('module', module);
      const response = await fetch(url, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`the widget could not be loaded (HTTP ${response.status})`);
      return response.json();
    };

    // "Choose an asset" on this host offers one thing: its own placeholder image, at a size the
    // author gives. It answers with the asset the field stores (the address and the description
    // this host has for it) and the attribution the editor records beside it.
    const chooser = ref(null);
    const size = ref({ width: '800', height: '600' });
    const sizeProblem = ref(false);
    let settle = null;

    const pickAsset =
      data.placeholder === null || data.placeholder === undefined
        ? null
        : (request) => {
            // An audio field gets this host's one recording, with nothing to ask.
            if (request?.kind === 'audio') {
              const picked = sampleRecording(data.placeholder);
              return Promise.resolve(
                picked === null ? { outcome: 'cancelled' } : { outcome: 'chosen', ...picked },
              );
            }
            // A video field gets this host's one video, with its captions, poster and transcript.
            if (request?.kind === 'video') {
              const picked = sampleVideo(data.placeholder);
              return Promise.resolve(
                picked === null ? { outcome: 'cancelled' } : { outcome: 'chosen', ...picked },
              );
            }
            // Nothing here is a document.
            if (request?.kind !== 'image' && request?.kind !== null && request?.kind !== undefined) {
              return Promise.resolve({ outcome: 'cancelled' });
            }
            settle?.({ outcome: 'cancelled' });
            sizeProblem.value = false;
            chooser.value.showModal();
            return new Promise((resolve) => {
              settle = resolve;
            });
          };

    function answer(result) {
      const resolve = settle;
      settle = null;
      if (chooser.value?.open) chooser.value.close();
      resolve?.(result);
    }

    function choose() {
      const picked = placeholderAsset(data.placeholder, size.value.width, size.value.height);
      if (picked === null) {
        sizeProblem.value = true;
        return;
      }
      answer({ outcome: 'chosen', ...picked });
    }

    const cancelChoice = () => answer({ outcome: 'cancelled' });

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
        canDiscard.value = data.discard !== null;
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
          canDiscard.value = false;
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

    async function askDiscard() {
      confirming.value = true;
      await nextTick();
      confirmControl.value?.focus();
    }

    async function keepDraft() {
      confirming.value = false;
      await nextTick();
      discardControl.value?.focus();
    }

    async function discard() {
      if (busy) return;
      busy = true;
      try {
        const outcome = await discardContent(globalThis.fetch.bind(globalThis), { url: data.discard.url, csrfToken: data.save.csrfToken });
        if (!outcome.ok) {
          confirming.value = false;
          const sentence =
            outcome.status === null || outcome.status === undefined
              ? 'The server could not be reached. The draft was not discarded.'
              : `Discarding failed: the server answered with status ${outcome.status}. The draft was not discarded.`;
          problems.value = { message: outcome.message ?? sentence, problems: outcome.problems ?? [] };
          return;
        }
        // The editor reads its content once; a fresh page opens it on the published copy.
        location.reload();
      } finally {
        busy = false;
      }
    }

    return {
      data,
      editor,
      problems,
      status,
      canDiscard,
      confirming,
      discardControl,
      confirmControl,
      loadWidget,
      chooser,
      size,
      sizeProblem,
      pickAsset,
      choose,
      cancelChoice,
      save,
      askDiscard,
      keepDraft,
      discard,
    };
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
      :pick-asset="pickAsset"
      :locale="data.locale"
      :preview="data.preview"
      :problems="problems"
    >
      <template #actions>
        <div class="grout-author__publish">
          <button type="button" class="wn-button" @click="save(false)">Save draft</button>
          <button type="button" class="wn-button wn-button--publish" @click="save(true)">Publish content</button>
          <button v-if="canDiscard && !confirming" ref="discardControl" type="button" class="wn-button" @click="askDiscard">
            Discard draft
          </button>
          <span v-if="canDiscard && confirming" class="grout-author__confirm" @keydown.esc.stop="keepDraft">
            <span>Discard the draft? Every change since the last publish is lost.</span>
            <button ref="confirmControl" type="button" class="wn-button wn-button--danger" @click="discard">Discard it</button>
            <button type="button" class="wn-button" @click="keepDraft">Keep the draft</button>
          </span>
          <p v-if="status === 'saved'" class="grout-author__published">Draft saved.</p>
          <p v-if="status === 'published'" class="grout-author__published">
            Published. <a :href="data.contentUrl">View {{ data.title }}</a>
          </p>
        </div>
      </template>
    </WebNubsEditor>
    <dialog
      v-if="data.placeholder"
      ref="chooser"
      class="grout-author__chooser"
      aria-labelledby="grout-chooser-title"
      @close="cancelChoice"
    >
      <form method="dialog" @submit.prevent="choose">
        <h2 id="grout-chooser-title">Use a placeholder image</h2>
        <p>
          This host has no media library. It can draw a grey box of the size you give, with the size
          written on it, and record that the host made it.
        </p>
        <div class="grout-author__sizes">
          <label>
            Width in pixels
            <input v-model="size.width" type="number" min="1" :max="data.placeholder.maxSide" step="1" required />
          </label>
          <label>
            Height in pixels
            <input v-model="size.height" type="number" min="1" :max="data.placeholder.maxSide" step="1" required />
          </label>
        </div>
        <p v-if="sizeProblem" class="grout-author__size-problem" role="alert">
          Each side must be a whole number from 1 to {{ data.placeholder.maxSide }}.
        </p>
        <div class="grout-author__chooser-actions">
          <button type="submit" class="grout-author__choice grout-author__choice--use">Use this image</button>
          <button type="button" class="grout-author__choice" @click="cancelChoice">Cancel</button>
        </div>
      </form>
    </dialog>
  </div>
</template>

<style>
.grout-author__chooser {
  max-inline-size: 28rem;
  padding: var(--wn-space-lg, 1.5rem);
  border: 1px solid CanvasText;
}

.grout-author__chooser h2 {
  margin-block-start: 0;
}

.grout-author__sizes,
.grout-author__chooser-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--wn-space-md, 1rem);
}

.grout-author__sizes label {
  display: grid;
  gap: var(--wn-space-xs, 0.25rem);
}

.grout-author__sizes input {
  inline-size: 8rem;
  min-block-size: 2.75rem;
  font: inherit;
}

.grout-author__chooser-actions {
  margin-block-start: var(--wn-space-md, 1rem);
}

/* The dialog sits outside the editor, so the editor's button styles do not reach it. */
.grout-author__choice {
  min-block-size: 2.75rem;
  padding-inline: var(--wn-space-md, 1rem);
  border: 1px solid #4a5560;
  border-radius: 0.25rem;
  background: #fff;
  color: #1a1f24;
  font: inherit;
  cursor: pointer;
}

.grout-author__choice--use {
  border-color: #1f5fbf;
  background: #1f5fbf;
  color: #fff;
  font-weight: 600;
}

.grout-author__size-problem {
  color: #a3261d;
}

.grout-author__confirm {
  display: flex;
  margin-block-start: var(--wn-space-sm, 0.5rem);
  flex-wrap: wrap;
  align-items: center;
  gap: var(--wn-space-sm, 0.5rem);
}

.grout-author__publish {
  max-inline-size: var(--wn-form-max-inline-size, 40rem);
  margin-inline: auto;
  margin-block-start: var(--wn-space-lg, 1.5rem);
  padding-inline: var(--wn-space-md, 1rem);
}
</style>
