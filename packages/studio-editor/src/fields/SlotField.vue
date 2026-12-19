<script>
// `slot` — the field a container places a child widget with (FORM-056). Its value is a slot
// id; what fills the slot lives on the content entry, which only a whole-asset editor holds,
// so the field works through a slot host (`../slot-host.js`) that editor provides.
//
// EMPTY, it offers the widgets the field accepts (FORM-057) and an Add button. FILLED with a
// single widget, it names the widget, offers Remove, and renders the host's component for the
// child in place: its label and its own settings. FILLED with a container, it offers Open,
// which goes a level down, because a container's own form is too big to nest inline. Remove
// asks first, as a repeat item holding a value does: it removes the child and everything under
// it.
//
// WITHOUT A SLOT HOST it shows the field's label and says, in the studio's words, that children
// are edited where the whole content is open: the gallery, the workbench and the harness edit
// one widget's settings and have no content to place a child in.

import { computed, defineComponent, nextTick, ref } from 'vue';
import FieldChrome from '../FieldChrome.vue';
import { fill } from '../i18n/fill.js';
import { useSlotHost, useSortHold } from '../slot-host.js';
import { FIELD_PROPS, useField } from './use-field.js';

export default defineComponent({
  name: 'WnSlotField',
  components: { FieldChrome },
  props: { ...FIELD_PROPS },
  setup(props) {
    const field = useField(props);
    const host = useSlotHost();
    const chrome = field.editor.chrome;
    const chosen = ref('');
    const busy = ref(false);
    // The name of a widget the host could not make, said on this slot until the next Add.
    const failedName = ref('');
    const confirming = ref(false);
    const removeControl = ref(null);
    const confirmControl = ref(null);

    const slotId = computed(() => (typeof field.value.value === 'string' ? field.value.value : ''));
    const types = computed(() =>
      host === null ? [] : host.typesFor({ accept: props.accept, containers: props.containers }),
    );
    const child = computed(() => (host === null || slotId.value === '' ? null : host.describe(slotId.value)));

    // A sorted repeat must not re-sort while the child is made: the new slot id is written at
    // this field's position, which a re-sort in between would hand to another item.
    const holdSort = useSortHold();

    async function add() {
      if (host === null || chosen.value === '' || busy.value) return;
      busy.value = true;
      failedName.value = '';
      const release = holdSort();
      const key = chosen.value;
      try {
        const made = await host.create(field.pointer.value, key);
        if (typeof made === 'string' && made !== '') field.onInput(made);
        else failedName.value = types.value.find((t) => t.module === key)?.name ?? key;
      } finally {
        busy.value = false;
        chosen.value = '';
        release();
      }
    }

    async function askRemove() {
      confirming.value = true;
      await nextTick();
      confirmControl.value?.focus();
    }

    async function cancelRemove() {
      confirming.value = false;
      await nextTick();
      removeControl.value?.focus();
    }

    function remove() {
      confirming.value = false;
      if (host !== null && slotId.value !== '') host.clear(slotId.value);
      field.onInput('');
    }

    return {
      ...field,
      fill,
      host,
      chrome,
      chosen,
      busy,
      failedName,
      types,
      child,
      slotId,
      confirming,
      removeControl,
      confirmControl,
      add,
      askRemove,
      cancelRemove,
      remove,
      open: () => host?.open(slotId.value),
      holdsLine: computed(() =>
        child.value === null ? '' : fill(chrome('studio.slot.holds'), { name: child.value.name }),
      ),
    };
  },
});
</script>

<template>
  <section v-if="host === null" class="wn-field wn-slot" :data-wn-field="field">
    <p class="wn-slot__label">{{ label }}</p>
    <p class="wn-slot__note">{{ chrome('studio.slot.unavailable') }}</p>
  </section>

  <FieldChrome
    v-else-if="slotId === ''"
    :data-wn-field="field"
    :data-wn-pointer="pointer"
    :control-id="controlId"
    :label="label"
    :description="description"
    :required="required"
    :error="error"
    @validate="onValidate"
  >
    <template #default="wrap">
      <span class="wn-slot__choose">
        <select
          :id="wrap.controlId"
          v-model="chosen"
          class="wn-control wn-slot__select"
          :aria-required="wrap.required ? 'true' : undefined"
          :aria-describedby="wrap.describedBy"
          :aria-invalid="wrap.invalid ? 'true' : undefined"
          @blur="wrap.onBlur()"
        >
          <option value="">{{ chrome('studio.slot.choose') }}</option>
          <option v-for="type in types" :key="type.module" :value="type.module">{{ type.name }}</option>
        </select>
        <button type="button" class="wn-button" :disabled="chosen === '' || busy" @click="add">
          {{ chrome('studio.slot.add') }}
        </button>
      </span>
      <p v-if="failedName !== ''" class="wn-slot__note wn-slot__failed" role="alert">
        {{ fill(chrome('studio.slot.addFailed'), { name: failedName }) }}
      </p>
    </template>
  </FieldChrome>

  <fieldset v-else class="wn-field wn-slot wn-slot--filled" :data-wn-field="field" :data-wn-pointer="pointer">
    <legend class="wn-slot__label">{{ label }}</legend>
    <div class="wn-slot__bar">
      <p class="wn-slot__holds">
        <template v-if="child !== null">{{ holdsLine }}</template>
        <template v-else>{{ chrome('studio.slot.missing') }}</template>
      </p>
      <button
        v-if="child !== null && child.container"
        type="button"
        class="wn-button"
        @click="open"
      >
        {{ fill(chrome('studio.slot.open'), { name: child.label || child.name }) }}
      </button>
      <button
        v-if="!confirming"
        ref="removeControl"
        type="button"
        class="wn-button"
        @click="askRemove"
      >
        {{ chrome('studio.slot.remove') }}
      </button>
      <span v-else class="wn-slot__confirm" @keydown.esc.stop="cancelRemove">
        <span>{{ chrome('studio.slot.confirm.question') }}</span>
        <button ref="confirmControl" type="button" class="wn-button wn-button--danger" @click="remove">
          {{ chrome('studio.slot.confirm.confirm') }}
        </button>
        <button type="button" class="wn-button" @click="cancelRemove">
          {{ chrome('studio.repeat.confirm.cancel') }}
        </button>
      </span>
    </div>
    <p v-if="child !== null && child.failed" class="wn-slot__note">{{ chrome('studio.slot.failed') }}</p>
    <component
      :is="host.component"
      v-else-if="child !== null && !child.container && host.component"
      :slot-id="slotId"
    />
  </fieldset>
</template>

<style>
.wn-slot {
  background-color: var(--wn-surface-panel);
  padding: var(--wn-space-md);
}

.wn-slot--filled {
  border: var(--wn-border-width) solid var(--wn-border-subtle);
  margin: 0;
  display: grid;
  gap: var(--wn-space-sm);
}

.wn-slot__label {
  margin: 0;
  font-size: var(--wn-font-size-label);
  font-weight: var(--wn-font-weight-label);
  line-height: var(--wn-line-height-label);
  overflow-wrap: anywhere;
}

.wn-slot__note,
.wn-slot__holds {
  margin: 0;
  font-size: var(--wn-font-size-label);
  line-height: var(--wn-line-height-label);
  overflow-wrap: anywhere;
}

.wn-slot__note {
  color: var(--wn-fg-muted);
}

.wn-slot__bar,
.wn-slot__choose,
.wn-slot__confirm {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--wn-space-sm);
}
</style>
