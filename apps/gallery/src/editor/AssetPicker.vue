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
import { MEDIA_CREDITS, mediaTypeOf, offeredFor } from '../media.js';

export default defineComponent({
  name: 'EditorAssetPicker',
  setup() {
    const dialog = ref(null);
    let settle = null;

    const files = Object.entries(MEDIA_CREDITS).map(([path, credit]) => ({
      path,
      type: mediaTypeOf(path),
      source: new URL(path, globalThis.location.href).href,
      ...credit,
    }));
    // The files the field being filled accepts (FORM-053), set each time the picker opens.
    const offered = ref(files);

    const finish = (answer) => {
      const done = settle;
      settle = null;
      if (dialog.value?.open) dialog.value.close();
      done?.(answer);
    };

    return {
      dialog,
      offered,
      /** @param {{accept?: string[]}} [request] What the field accepts. */
      open(request) {
        finish({ outcome: PICK_OUTCOME.cancelled });
        offered.value = offeredFor(files, request?.accept);
        return new Promise((resolve) => {
          settle = resolve;
          dialog.value.showModal();
        });
      },
      // The asset the field stores: the file's address and, for a picture, the words the
      // gallery holds about it, which is its credit's title. A real library would hold a
      // proper description; this shows the description arriving with the file.
      choose: (file) =>
        finish({
          outcome: PICK_OUTCOME.chosen,
          asset: file.type.startsWith('image/')
            ? { src: file.source, alt: file.title }
            : { src: file.source },
        }),
      cancel: () => finish({ outcome: PICK_OUTCOME.cancelled }),
    };
  },
});
</script>

<template>
  <dialog ref="dialog" class="asset-picker" aria-labelledby="asset-picker-heading" @close="cancel">
    <h2 id="asset-picker-heading">Choose a file</h2>
    <p>The files bundled with the gallery that this field accepts. Each comes with its credit.</p>
    <p v-if="offered.length === 0">The gallery has no file of the kind this field accepts.</p>
    <ul class="asset-picker__list">
      <li v-for="image in offered" :key="image.path">
        <button type="button" class="asset-picker__choice" @click="choose(image)">
          <img v-if="image.type.startsWith('image/')" :src="image.source" alt="" />
          <span class="asset-picker__title">{{ image.title }}</span>
          <span class="asset-picker__credit">{{ image.author }}, {{ image.license }}</span>
        </button>
      </li>
    </ul>
    <button type="button" class="asset-picker__cancel" @click="cancel">Cancel</button>
  </dialog>
</template>
