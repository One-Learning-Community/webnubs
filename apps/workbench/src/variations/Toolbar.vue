<script>
import { defineComponent } from 'vue';

/**
 * The learner's side of the page, set from here: language, theme, raised contrast, reduced
 * motion and the width the widget gets. The first three are the preferences a host hands every
 * widget; the viewer passes them on exactly as a learning platform would.
 */
export default defineComponent({
  name: 'WorkbenchToolbar',
  props: {
    locales: { type: Array, required: true },
    settings: { type: Object, required: true },
  },
  emits: ['change'],
  setup(props, { emit }) {
    const set = (key, value) => emit('change', { ...props.settings, [key]: value });
    return { set, WIDTHS: ['auto', '320', '480', '768'] };
  },
});
</script>

<template>
  <div class="wb-toolbar" role="group" aria-label="Preview settings">
    <label>
      <span>Locale</span>
      <select :value="settings.locale" @change="set('locale', $event.target.value)">
        <option v-for="locale in locales" :key="locale" :value="locale">{{ locale }}</option>
      </select>
    </label>
    <label>
      <span>Theme</span>
      <select :value="settings.theme" @change="set('theme', $event.target.value)">
        <option value="default">Default</option>
        <option value="dark">Dark</option>
      </select>
    </label>
    <label>
      <span>Width</span>
      <select :value="settings.width" @change="set('width', $event.target.value)">
        <option v-for="width in WIDTHS" :key="width" :value="width">
          {{ width === 'auto' ? 'Fill' : `${width} px` }}
        </option>
      </select>
    </label>
    <label class="wb-check">
      <input
        type="checkbox"
        :checked="settings.contrast"
        @change="set('contrast', $event.target.checked)"
      />
      Raised contrast
    </label>
    <label class="wb-check">
      <input
        type="checkbox"
        :checked="settings.reducedMotion"
        @change="set('reducedMotion', $event.target.checked)"
      />
      Reduced motion
    </label>
    <!-- Reserved for the widget tokens project: a widget's declared tokens, tweakable live. -->
    <slot name="tokens"></slot>
  </div>
</template>
