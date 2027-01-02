<script>
import { computed, defineComponent, ref, watch } from 'vue';

import { createResolver, fillDefaults } from '@webnubs/studio-editor';
import { SYNTAX_OF } from '@webnubs/content-validate/tokens';
import { FormRoot, ThemeSection } from '@webnubs/studio-editor/components';

import { createSeam } from '@webnubs/editor/seam';
import { setAt } from '../model/json-edit.js';
import { routeHash } from '../route.js';
import { catalogsOf } from '../status.js';
import EventLog from './EventLog.vue';
import { exampleId } from './slug.js';
import Stage from './Stage.vue';
import { stageContent } from './stage-content.js';
import Toolbar from './Toolbar.vue';
import VariationList from './VariationList.vue';

const parse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

/** A new example file's text: two-space JSON, the shape the kit documents. */
const fileText = (example) => `${JSON.stringify(example, null, 2)}\n`;

const LOG_LIMIT = 200;

/**
 * The Variations tab: the widget's variations, the real widget showing the chosen one under the
 * toolbar's settings, what the widget reports, and the variation's config in the studio's form.
 */
export default defineComponent({
  name: 'WorkbenchVariationsTab',
  components: { EventLog, FormRoot, Stage, ThemeSection, Toolbar, VariationList },
  props: {
    folder: { type: Object, required: true },
    target: { type: String, default: '' },
  },
  emits: ['warnings'],
  setup(props) {
    const state = props.folder.state;
    const schema = computed(() => parse(state.files['form-schema.json']?.text ?? ''));
    const catalogs = computed(() => catalogsOf(state.files));

    /** The widget's own check, once its class has loaded: `(config) => problems`. */
    const widgetCheck = ref(null);
    /** Variations whose saved state the widget discarded, by id, with the file hash it had. */
    const discarded = ref({});

    const variations = computed(() =>
      Object.keys(state.files)
        .filter((path) => path.startsWith('examples/'))
        .map((path) => {
          const id = path.slice('examples/'.length, -'.json'.length);
          const example = parse(state.files[path].text);
          const own =
            example !== null && widgetCheck.value !== null
              ? widgetCheck.value(example.config).map((problem) => ({ text: problem.message }))
              : [];
          return {
            id,
            path,
            example,
            label: typeof example?.label === 'string' ? example.label : id,
            problems: [...(state.checks.examples[id] ?? []), ...own],
            discarded: discarded.value[id] === state.files[path].hash,
          };
        })
        .sort((a, b) =>
          a.id === 'default' ? -1 : b.id === 'default' ? 1 : a.id.localeCompare(b.id),
        ),
    );
    const selected = computed(
      () =>
        variations.value.find((variation) => variation.id === props.target) ??
        variations.value[0] ??
        null,
    );
    const select = (id) => {
      location.hash = routeHash({ tab: 'variations', target: id });
    };

    // The toolbar.
    const settings = ref({
      locale: 'en',
      theme: 'default',
      width: 'auto',
      contrast: false,
      reducedMotion: false,
    });
    const locales = computed(() => [...new Set(['en', ...Object.keys(catalogs.value)])].sort());
    const preferences = computed(() => ({
      contentLanguage: settings.value.locale,
      reducedMotion: settings.value.reducedMotion,
      contrast: settings.value.contrast ? 'more' : 'no-preference',
    }));

    // What the widget saved last, carried over a toolbar change so play survives it.
    const lastWrite = ref(undefined);
    const carry = ref(false);
    const generation = ref(0);
    watch(
      () => selected.value?.id,
      () => {
        lastWrite.value = undefined;
        carry.value = false;
      },
    );
    const onSettings = (next) => {
      settings.value = next;
      carry.value = lastWrite.value !== undefined;
    };
    const reset = () => {
      lastWrite.value = undefined;
      carry.value = false;
      generation.value += 1;
    };

    /**
     * The widget's declared tokens, from its tokens.json (with descriptions, which the install
     * record does not carry), shaped as the studio's Theme section takes them.
     */
    const tokenDeclarations = computed(() => {
      let tokens;
      try {
        tokens = JSON.parse(state.files['tokens.json']?.text ?? '{}');
      } catch {
        return [];
      }
      return Object.entries(tokens ?? {}).map(([name, entry]) => ({
        name,
        syntax: SYNTAX_OF[entry?.type],
        default: entry?.default,
        description: entry?.description,
        on: entry?.on,
      }));
    });
    /** The Tokens panel's values: the selected variation's, until they are changed. */
    const liveTokens = ref({});
    const showTokens = ref(false);
    watch(
      () => selected.value?.id,
      () => {
        liveTokens.value = { ...(selected.value?.example?.tokens ?? {}) };
      },
      { immediate: true },
    );

    const boot = computed(() => {
      const variation = selected.value;
      if (state.module === null || variation === null || variation.example === null) return null;
      const example = carry.value
        ? { ...variation.example, savedState: lastWrite.value }
        : variation.example;
      return stageContent({
        installed: state.module,
        schema: schema.value ?? {},
        id: variation.id,
        example,
        tokens: Object.keys(liveTokens.value).length === 0 ? undefined : liveTokens.value,
        href: location.href,
      });
    });

    const log = ref([]);
    const onLog = (entry) => {
      log.value = [entry, ...log.value].slice(0, LOG_LIMIT);
      const variation = selected.value;
      if (entry.kind === 'discard' && variation !== null && !carry.value) {
        discarded.value = { ...discarded.value, [variation.id]: state.files[variation.path].hash };
      }
    };
    const clearLog = () => {
      log.value = [];
    };
    const onWrite = (value) => {
      lastWrite.value = value;
    };
    const onChecked = (checker) => {
      widgetCheck.value = checker;
    };

    // Editing the variation.
    const write = (change) => {
      const variation = selected.value;
      if (variation === null) return;
      props.folder.write(variation.path, change(state.files[variation.path].text));
    };
    /** The text this tab last wrote, so a change from elsewhere remounts the form. */
    const ownText = ref('');
    const onContent = (config) => {
      write((text) => setAt(text, ['config'], config));
      ownText.value = state.files[selected.value.path].text;
    };
    const formKey = computed(() => {
      const variation = selected.value;
      if (variation === null) return '';
      const text = state.files[variation.path].text;
      return text === ownText.value ? `${variation.id}:own` : `${variation.id}:${text}`;
    });

    const label = ref('');
    watch(
      () => selected.value?.label,
      (value) => {
        label.value = value ?? '';
      },
      { immediate: true },
    );
    const relabel = () => {
      if (label.value.trim() !== '') write((text) => setAt(text, ['label'], label.value.trim()));
    };

    const taken = computed(() => variations.value.map((variation) => variation.id));
    /** A variation's config with the defaults of its required fields, as the editor opens one. */
    const withDefaults = (config) => fillDefaults(config ?? {}, schema.value);

    const createFrom = async (name, savedState) => {
      const config = withDefaults(selected.value?.example?.config);
      const id = exampleId(name, taken.value);
      const tokens = liveTokens.value;
      const example = {
        label: name,
        config,
        ...(savedState === undefined ? {} : { savedState }),
        ...(Object.keys(tokens).length === 0 ? {} : { tokens }),
      };
      if (await props.folder.create(`examples/${id}.json`, fileText(example))) select(id);
    };
    const createBlank = (name) => createFrom(name, undefined);
    const saveAs = ref('');
    const saveAsVariation = async () => {
      if (saveAs.value.trim() === '') return;
      await createFrom(saveAs.value.trim(), lastWrite.value);
      saveAs.value = '';
    };

    const confirming = ref(false);
    const removeSelected = async () => {
      confirming.value = false;
      const variation = selected.value;
      if (variation !== null && (await props.folder.remove(variation.path))) select('');
    };

    // The config form.
    const bundle = computed(() => catalogs.value.en ?? {});
    const resolveLabel = computed(() => createResolver(undefined, bundle.value, 'en'));
    const seam = computed(() =>
      schema.value === null ? null : createSeam(schema.value, resolveLabel.value, null),
    );
    const validateField = (pointer, value) => seam.value?.(pointer, value) ?? null;

    return {
      state,
      schema,
      variations,
      selected,
      select,
      settings,
      locales,
      preferences,
      onSettings,
      reset,
      generation,
      boot,
      log,
      onLog,
      clearLog,
      onWrite,
      onChecked,
      lastWrite,
      onContent,
      formKey,
      label,
      relabel,
      createBlank,
      saveAs,
      saveAsVariation,
      tokenDeclarations,
      liveTokens,
      showTokens,
      confirming,
      removeSelected,
      bundle,
      withDefaults,
      validateField,
    };
  },
});
</script>

<template>
  <div class="wb-columns wb-columns--variations">
    <div class="wb-column">
      <VariationList
        :variations="variations"
        :selected="selected?.id ?? ''"
        @select="select"
        @create="createBlank"
      />
    </div>

    <div class="wb-column wb-stage-column">
      <Toolbar :locales="locales" :settings="settings" @change="onSettings">
        <template #tokens>
          <button
            v-if="tokenDeclarations.length !== 0"
            type="button"
            :aria-expanded="showTokens ? 'true' : 'false'"
            aria-controls="wb-tokens"
            @click="showTokens = !showTokens"
          >
            Tokens
          </button>
        </template>
      </Toolbar>
      <div v-if="showTokens && tokenDeclarations.length !== 0" id="wb-tokens" class="wb-tokens">
        <ThemeSection
          :declarations="tokenDeclarations"
          :tokens="liveTokens"
          @tokens="(next) => (liveTokens = next)"
        />
      </div>
      <div v-if="state.buildError" class="wb-problems" role="alert">
        <p>The widget's source does not build, so this is the last version that did:</p>
        <pre class="wb-build-error">{{ state.buildError }}</pre>
      </div>
      <template v-if="selected">
        <ul v-if="selected.problems.length > 0" class="wb-problems" aria-label="Problems">
          <li v-for="problem in selected.problems" :key="problem.text" class="wb-problem">
            {{ problem.text }}
          </li>
        </ul>
        <Stage
          :boot="boot"
          :preferences="preferences"
          :theme="settings.theme"
          :width="settings.width"
          :generation="generation"
          @write="onWrite"
          @log="onLog"
          @checked="onChecked"
        />
        <div class="wb-actions">
          <button type="button" class="wb-button" @click="reset">Reset</button>
          <form class="wb-add wb-add--inline" @submit.prevent="saveAsVariation">
            <label>
              <span>Save as a variation</span>
              <input v-model="saveAs" type="text" autocomplete="off" placeholder="A name for it" />
            </label>
            <button type="submit" class="wb-button wb-button--primary">Save</button>
          </form>
        </div>
        <p v-if="lastWrite !== undefined" class="wb-muted">
          Saving now keeps what the widget saved last, so the variation opens in this state.
        </p>
        <EventLog :entries="log" @clear="clearLog" />
      </template>
      <p v-else-if="!state.module" class="wb-muted">Building the widget…</p>
      <p v-else class="wb-muted">Add a variation to see the widget.</p>
    </div>

    <div class="wb-column wb-column--panel">
      <template v-if="selected && selected.example">
        <h2 class="wb-heading">This variation</h2>
        <form class="wb-add" @submit.prevent="relabel">
          <label>
            <span>Name</span>
            <input v-model="label" type="text" @change="relabel" />
          </label>
        </form>
        <FormRoot
          v-if="schema"
          :key="formKey"
          :ready="true"
          :form-schema="schema"
          :config="withDefaults(selected.example.config)"
          :catalogs="{ field: { bundle } }"
          locale="en"
          :validate-field="validateField"
          @content="onContent"
        />
        <div class="wb-actions">
          <template v-if="!confirming">
            <button type="button" class="wb-button wb-button--danger" @click="confirming = true">
              Delete this variation
            </button>
          </template>
          <template v-else>
            <span role="status">Delete {{ selected.path }}?</span>
            <button type="button" class="wb-button wb-button--danger" @click="removeSelected">
              Yes, delete
            </button>
            <button type="button" class="wb-button" @click="confirming = false">Keep it</button>
          </template>
        </div>
      </template>
      <p v-else-if="selected" class="wb-problem">
        {{ selected.path }} isn't valid JSON. Fix it in your editor.
      </p>
    </div>
  </div>
</template>
