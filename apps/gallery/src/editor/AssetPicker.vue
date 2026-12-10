<script>
// The editor's asset picker: the gallery's own bundled images, and nothing else.
//
// A NATIVE <dialog>, opened modal. Focus moves into it and returns to the pick button
// when it closes, Escape cancels, and nothing outside it can be reached meanwhile. That
// is the platform's behaviour, so none of it is written here.
//
// `open()` returns the promise the studio's `pickAsset` contract asks for: `chosen` with
// the image's address, resolved against this page so it is https on the deployed site,
// or `cancelled`.

import { defineComponent, ref } from 'vue';
import { PICK_OUTCOME } from '@webnubs/studio-editor';
import { MEDIA_CREDITS } from '../media.js';

export default defineComponent({
  name: 'EditorAssetPicker',
  setup() {
    const dialog = ref(null);
    let settle = null;

    const images = Object.entries(MEDIA_CREDITS).map(([path, credit]) => ({
      path,
      source: new URL(path, globalThis.location.href).href,
      ...credit,
    }));

    const finish = (answer) => {
      const done = settle;
      settle = null;
      if (dialog.value?.open) dialog.value.close();
      done?.(answer);
    };

    return {
      dialog,
      images,
      open() {
        finish({ outcome: PICK_OUTCOME.cancelled });
        return new Promise((resolve) => {
          settle = resolve;
          dialog.value.showModal();
        });
      },
      choose: (source) => finish({ outcome: PICK_OUTCOME.chosen, source }),
      cancel: () => finish({ outcome: PICK_OUTCOME.cancelled }),
    };
  },
});
</script>

<template>
  <dialog ref="dialog" class="asset-picker" aria-labelledby="asset-picker-heading" @close="cancel">
    <h2 id="asset-picker-heading">Choose an image</h2>
    <p>The images bundled with the gallery. Each comes with its credit.</p>
    <ul class="asset-picker__list">
      <li v-for="image in images" :key="image.path">
        <button type="button" class="asset-picker__choice" @click="choose(image.source)">
          <img :src="image.source" alt="" />
          <span class="asset-picker__title">{{ image.title }}</span>
          <span class="asset-picker__credit">{{ image.author }}, {{ image.license }}</span>
        </button>
      </li>
    </ul>
    <button type="button" class="asset-picker__cancel" @click="cancel">Cancel</button>
  </dialog>
</template>
