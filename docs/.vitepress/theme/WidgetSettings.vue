<!-- A widget's settings, from its form schema. Two columns, so it fits a phone unscrolled. -->
<script setup>
import { data as widgets } from './widgets.data.js';

const props = defineProps({ module: { type: String, required: true } });

const { settings } = widgets[props.module];
</script>

<template>
  <table class="widget-settings">
    <thead>
      <tr>
        <th scope="col">Setting</th>
        <th scope="col">What it does</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="row in settings" :key="row.path">
        <td>
          <code>{{ row.path }}</code>
          <span class="kind">{{ row.type }}</span>
          <span v-if="row.required" class="kind"><strong>required</strong></span>
          <span v-if="row.default !== undefined" class="kind">
            default <code>{{ JSON.stringify(row.default) }}</code>
          </span>
        </td>
        <td>
          <strong>{{ row.label }}.</strong> {{ row.description }}
        </td>
      </tr>
    </tbody>
  </table>
  <p>
    <code>a[].b</code> is the setting <code>b</code> of each item in the list <code>a</code>, and
    <code>a.b</code> is the part <code>b</code> of <code>a</code>. A setting that is required inside
    a list or a file is required only when you use that list or file.
  </p>
</template>

<style scoped>
.widget-settings {
  display: table;
  width: 100%;
  table-layout: fixed;
}

th:first-child {
  width: 40%;
}

td {
  vertical-align: top;
  overflow-wrap: anywhere;
}

.kind {
  display: block;
  font-size: 13px;
  color: var(--vp-c-text-2);
}
</style>
