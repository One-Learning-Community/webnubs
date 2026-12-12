<script>
import { computed, defineComponent, ref } from 'vue';

/**
 * A field's label and help text in every locale, side by side. A missing entry is marked. An
 * empty entry is removed from that locale's file, so it shows as missing.
 */
export default defineComponent({
  name: 'WorkbenchLabelGrid',
  props: {
    /** The field's `x-grout`: its label and description keys. */
    annotation: { type: Object, required: true },
    /** Parsed `authoring/<locale>.json`, by locale. */
    catalogs: { type: Object, required: true },
  },
  emits: ['label', 'add-locale'],
  setup(props, { emit }) {
    const locales = computed(() =>
      Object.keys(props.catalogs).sort((a, b) =>
        a === 'en' ? -1 : b === 'en' ? 1 : a.localeCompare(b),
      ),
    );
    const members = computed(() =>
      ['label', 'description'].filter((member) => typeof props.annotation[member] === 'string'),
    );
    const valueOf = (locale, member) => {
      const value = props.catalogs[locale]?.[props.annotation[member]];
      return typeof value === 'string' ? value : '';
    };
    const newLocale = ref('');
    const addLocale = () => {
      const locale = newLocale.value.trim();
      if (/^[a-z]{2,3}(-[A-Za-z0-9]+)*$/.test(locale)) emit('add-locale', locale);
      newLocale.value = '';
    };
    return { locales, members, valueOf, newLocale, addLocale };
  },
});
</script>

<template>
  <table class="wb-labels">
    <thead>
      <tr>
        <th scope="col">Locale</th>
        <th v-for="member in members" :key="member" scope="col">
          {{ member === 'label' ? 'Label' : 'Help' }}
        </th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="locale in locales" :key="locale">
        <th scope="row">{{ locale }}</th>
        <td v-for="member in members" :key="member">
          <input
            type="text"
            :class="{ 'wb-missing': valueOf(locale, member) === '' }"
            :value="valueOf(locale, member)"
            :placeholder="valueOf(locale, member) === '' ? 'missing' : undefined"
            :aria-label="`${member === 'label' ? 'Label' : 'Help'}, ${locale}`"
            @change="
              $emit('label', { locale, key: annotation[member], value: $event.target.value })
            "
          />
        </td>
      </tr>
    </tbody>
  </table>
  <p v-if="members.length === 0" class="wb-muted">This field names no label keys.</p>
  <form class="wb-add" @submit.prevent="addLocale">
    <label>
      <span>Add a locale</span>
      <input v-model="newLocale" type="text" placeholder="fr" spellcheck="false" />
    </label>
    <button type="submit" class="wb-button">Add locale</button>
  </form>
</template>
