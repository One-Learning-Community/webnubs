<script>
// The WebNubs editor: a whole content asset, opened, edited, previewed and checked in one place.
// The host owns saving. See README.md for the props, the `content` event, `check()`,
// `announce()` and the `actions` slot.
//
// THE DOCUMENT. `content` ({widgets, metadata}) is read once, when the editor opens; from then
// on the editor owns it and hands back each new version as a `content` event. A host that opens
// another asset in the same place gives the component a new `key`, which opens it fresh: an
// editor that kept A's document would hand A's to a save meant for B.
//
// LEVELS. The editor shows one widget's settings at a time, with every single child of it shown
// in place under its slot field. A child that is itself a container opens a level down, with a
// breadcrumb back up. A document with several top-level widgets opens on a list of them, and an
// empty one opens on the types an author may start with.

import { computed, defineComponent, h, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import {
  CHROME_EN,
  createResolver,
  focusField,
  pickedAsset,
  explainConfig,
  fillDefaults,
  validateField,
} from '@webnubs/studio-editor';
import { slotFieldsOf } from '@webnubs/form-schema/slot-fields';
import * as ops from './asset.js';
import { provideAssetEditor } from './asset-context.js';
import { checkContent, typeKey } from './check.js';
import ChildrenSettings from './ChildrenSettings.vue';
import InlineChild from './InlineChild.vue';
import { loadInputs } from './open/index.js';
import { registerCustomFields } from './open/authoring.js';
import { openContent } from './open/content.js';
import { createAssetPreview, forViewer } from './preview.js';
import { EDITOR_REASONS, editorSentence, namedProblems } from './refusal.js';
import { loadViewer as loadPageViewer } from './viewer.js';
import WidgetForm from './WidgetForm.vue';

/** A plain JSON copy: the document is JSON, and Vue's reactive proxies cannot be structured-cloned. */
const plain = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

/** What a new widget's settings hold: the defaults of its required fields (FORM-068). */
const startingConfig = (formSchema) => fillDefaults({}, formSchema);

const PREVIEW_SETTLE_MS = 300;

export default defineComponent({
  name: 'WebNubsEditor',
  inheritAttrs: false,
  props: {
    /** The asset's envelope body, `{widgets, metadata?}`. Read once, when the editor opens. */
    content: { type: Object, required: true },
    /** Types an author may add: `[{module, name, package, container}]`. */
    widgetTypes: { type: Array, required: true },
    /** `(module) => Promise<{module: {path, configVersion, customFieldTags, reference}, files, tokens}>`. */
    loadWidget: { type: Function, required: true },
    locale: { type: String, required: true },
    /** `{origins, manifest, tokens?, contentInstanceId?}`: what the viewer needs to render. */
    preview: { type: Object, required: true },
    pickAsset: { type: Function, default: null },
    problems: { type: Object, default: null },
    /** FOR TESTS ONLY: how the page's viewer is loaded. */
    loadViewer: { type: Function, default: loadPageViewer },
  },
  emits: ['content'],
  setup(props, { emit, expose, slots }) {
    const doc = shallowRef(plain(props.content));
    const bundles = ref(new Map());
    const opened = ref(false);
    const level = ref(null);
    /** On an empty document: the type being loaded, and what to say when one would not load. */
    const starting = ref(null);
    const startFailed = ref('');
    /** The widget chosen on this page, while it can still be swapped. */
    const chosen = ref(null);
    const startHeading = ref(null);
    let notUpgraded = new Set();
    const local = shallowRef(null);
    // What the latest refusal found wrong with whole lists, by widget, for the lists themselves to
    // show. Gone at the next edit, which may have mended it; a host's own refusal stays listed above
    // the form until the host takes it away.
    const listErrors = shallowRef({});
    const formRevision = ref(0);
    const root = ref(null);
    const refusalHeading = ref(null);
    const previewRoot = ref(null);
    const previewStatus = ref('');
    let preview = null;
    let viewerModule = null;
    let settle = null;
    let unmounted = false;
    /** @type {Map<string, Promise<void>>} */
    const loading = new Map();

    const say = (key) => CHROME_EN[key] ?? key;
    const spoken = ref('');
    const entry = (widgetId) => doc.value.widgets.find((w) => w.widgetId === widgetId) ?? null;
    const bundleFor = (key) => bundles.value.get(key) ?? null;
    const isContainer = (widgetId) => {
      const b = bundleFor(typeKey(entry(widgetId)));
      return Boolean(b?.formSchema) && slotFieldsOf(b.formSchema).length > 0;
    };
    // A type an author may add is named by the host's list; an older version an entry is pinned
    // to is not on it, so its loaded answer's name stands in, and the key only as a last resort.
    const typeName = (key) =>
      props.widgetTypes.find((t) => t.module === key)?.name ?? bundleFor(key)?.module?.name ?? key;

    function emitContent() {
      emit('content', plain(doc.value));
      clearTimeout(settle);
      settle = setTimeout(showPreview, PREVIEW_SETTLE_MS);
    }

    function update(change) {
      doc.value = change(doc.value);
      local.value = null;
      listErrors.value = {};
      emitContent();
    }

    async function loadType(key) {
      if (loading.has(key)) return loading.get(key);
      const job = (async () => {
        let loaded;
        try {
          const given = await props.loadWidget(key);
          const [inputs, customFieldElements] = await Promise.all([
            loadInputs(given.files),
            // The widget's custom field elements, registered from its installed authoring module.
            typeof given.files?.authoring === 'string'
              ? registerCustomFields(given.files.authoring, given.module?.customFieldTags ?? [])
              : {},
          ]);
          loaded = { ...inputs, module: given.module, tokens: given.tokens ?? null, customFieldElements };
        } catch (error) {
          loaded = { failed: error instanceof Error ? error.message : String(error) };
        }
        const next = new Map(bundles.value);
        next.set(key, loaded);
        bundles.value = next;
        // A failure is not kept as the answer: the next ask (the author's Add again) fetches anew.
        if ('failed' in loaded) loading.delete(key);
      })();
      loading.set(key, job);
      return job;
    }

    function slotHostFor(parentId) {
      return {
        typesFor: ({ accept, containers }) =>
          props.widgetTypes.filter(
            (t) => (accept.length === 0 || accept.includes(t.package)) && (containers || !t.container),
          ),
        describe: (slotId) => {
          const slot = entry(parentId)?.slots?.find((s) => s.slotId === slotId);
          const child = slot ? entry(slot.childWidgetId) : null;
          if (!slot || !child) return null;
          const key = typeKey(child);
          return {
            label: slot.label,
            name: typeName(key),
            container: isContainer(child.widgetId) || Boolean(props.widgetTypes.find((t) => t.module === key)?.container),
            failed: Boolean(bundleFor(key)?.failed),
          };
        },
        create: async (pointer, key) => {
          await loadType(key);
          const b = bundleFor(key);
          const type = props.widgetTypes.find((t) => t.module === key);
          if (!b?.formSchema || !type) return '';
          let made = '';
          update((current) => {
            const result = ops.addChild(current, {
              parentId,
              pointer,
              module: b.module?.reference ?? { url: key },
              packageName: type.package,
              name: type.name,
              defaults: { config: startingConfig(b.formSchema), configVersion: b.formSchema.configVersion },
              isContainer: slotFieldsOf(b.formSchema).length > 0,
            });
            made = result.slotId;
            return result.content;
          });
          return made;
        },
        clear: (slotId) => update((current) => ops.clearSlot(current, parentId, slotId)),
        open: (slotId) => {
          const slot = entry(parentId)?.slots?.find((s) => s.slotId === slotId);
          if (slot) level.value = slot.childWidgetId;
        },
        component: InlineChild,
      };
    }

    /** Start an empty document with one widget, and open its settings. */
    async function start(type) {
      // One press at a time: a second while the first loads would add a second widget.
      if (starting.value !== null) return;
      starting.value = type.module;
      startFailed.value = '';
      await loadType(type.module);
      starting.value = null;
      if (unmounted) return;
      const b = bundleFor(type.module);
      if (!b?.formSchema) {
        startFailed.value = say('studio.slot.addFailed').replace('{name}', () => type.name);
        return;
      }
      update((current) => {
        const made = ops.addRoot(current, {
          module: b.module?.reference ?? { url: type.module },
          packageName: type.package,
          defaults: { config: startingConfig(b.formSchema), configVersion: b.formSchema.configVersion },
          isContainer: slotFieldsOf(b.formSchema).length > 0,
        });
        level.value = made.widgetId;
        chosen.value = made.widgetId;
        return made.content;
      });
      // The button that was pressed is gone, so focus goes on to the first thing to fill in.
      await nextTick();
      root.value?.querySelector('[data-wn-widget] :is(input, select, textarea, button):not([disabled])')?.focus();
    }

    /** The first widget, chosen here and still as it started, can be swapped for another. */
    const swappable = () => {
      const only = chosen.value !== null && doc.value.widgets.length === 1 ? entry(chosen.value) : null;
      const formSchema = only === null ? null : bundleFor(typeKey(only))?.formSchema;
      return Boolean(formSchema) && JSON.stringify(only.config) === JSON.stringify(startingConfig(formSchema));
    };

    async function chooseAgain() {
      chosen.value = null;
      level.value = null;
      update((current) => ({ ...current, widgets: [] }));
      await nextTick();
      startHeading.value?.focus();
    }

    /** What an empty document shows. */
    const startView = () =>
      h('section', { class: 'wn-asset__start', 'aria-labelledby': 'wn-asset-start-heading' }, [
        h('h2', { id: 'wn-asset-start-heading', ref: startHeading, tabindex: -1 }, say('studio.asset.start')),
        props.widgetTypes.length === 0
          ? h('p', say('studio.asset.start.none'))
          : h(
              'ul',
              props.widgetTypes.map((type) =>
                h('li', { key: type.module }, [
                  h('button', { type: 'button', class: 'wn-button', 'aria-disabled': starting.value === null ? undefined : 'true', onClick: () => start(type) }, type.name),
                ]),
              ),
            ),
        startFailed.value === '' ? null : h('p', { role: 'alert' }, startFailed.value),
      ]);

    provideAssetEditor({
      entry,
      // A change to a container's settings made outside its form (placing a child) remounts the
      // form, which reads its settings once.
      refreshForm: () => {
        formRevision.value += 1;
      },
      bundleFor,
      slotHostFor,
      listErrorsFor: (widgetId) => listErrors.value[widgetId] ?? {},
      update,
      ops,
      chrome: say,
      locale: () => props.locale,
      metadata: () => doc.value.metadata,
      slot: (slotId) => {
        for (const w of doc.value.widgets) {
          const slot = (w.slots ?? []).find((s) => s.slotId === slotId);
          if (slot) return { parentId: w.widgetId, slot };
        }
        return null;
      },
      pickAsset: async (request) => {
        if (props.pickAsset === null) return { outcome: 'cancelled' };
        const answer = await props.pickAsset(request);
        // The attribution entry is recorded before the field writes the asset, so the address
        // is already attributed when the field checks it (AUTHORING-029, FORM-025).
        // Only for an asset the field will keep: one with an https address.
        const chosen = answer?.outcome === 'chosen' ? pickedAsset(answer.asset) : null;
        if (chosen !== null) {
          const attribution =
            answer.attribution !== null && typeof answer.attribution === 'object'
              ? answer.attribution
              : {};
          update((current) => ops.setAsset(current, { ...attribution, source: chosen.src }));
        }
        return answer;
      },
    });

    async function showPreview() {
      if (preview === null || unmounted) return;
      if (doc.value.widgets.length === 0) {
        preview.destroy(); // nothing to show, and what was shown is gone
        previewStatus.value = '';
        return;
      }
      const outcome = await preview.show(doc.value);
      if (outcome.superseded || unmounted) return;
      previewStatus.value = outcome.renderable
        ? ''
        : `The preview could not be rendered: ${outcome.error instanceof Error ? outcome.error.message : String(outcome.error ?? '')}`;
    }

    onMounted(async () => {
      const keys = [...new Set(doc.value.widgets.map(typeKey))];
      await Promise.all(keys.map(loadType));
      if (unmounted) return;
      const ready = new Map([...bundles.value].filter(([, b]) => b.formSchema));
      const result = await openContent(doc.value, ready);
      notUpgraded = result.notUpgraded;
      // Settings stored without a required field that has a default, such as one a newer version
      // of the widget added, get it here. An entry that could not be upgraded stays as stored.
      doc.value = {
        ...result.content,
        widgets: result.content.widgets.map((w) => {
          const formSchema = notUpgraded.has(w.widgetId) ? undefined : ready.get(typeKey(w))?.formSchema;
          return formSchema ? { ...w, config: fillDefaults(w.config, formSchema) } : w;
        }),
      };
      const tops = doc.value.widgets.filter((w) => ops.parentOf(doc.value, w.widgetId) === null);
      level.value = tops.length === 1 ? tops[0].widgetId : null;
      opened.value = true;
      emit('content', plain(doc.value));
      try {
        viewerModule = await props.loadViewer();
        if (unmounted || previewRoot.value === null) return;
        preview = createAssetPreview({ viewer: viewerModule, root: previewRoot.value, preview: props.preview });
        showPreview();
      } catch (error) {
        previewStatus.value = `The preview could not be rendered: ${error instanceof Error ? error.message : String(error)}`;
      }
    });

    onBeforeUnmount(() => {
      unmounted = true;
      clearTimeout(settle);
      preview?.destroy();
    });

    async function widgetChecks() {
      const checks = new Map();
      if (viewerModule === null) return checks;
      let loaded;
      try {
        loaded = await viewerModule.loadWidgetClasses({
          origins: props.preview.origins,
          manifest: props.preview.manifest,
          content: { schemaVersion: 1, contentInstanceId: 'check', ...forViewer(doc.value) },
        });
      } catch {
        return checks;
      }
      for (const [widgetId, found] of loaded) {
        if (found?.ok) checks.set(widgetId, (config) => viewerModule.checkConfigWith(found.WidgetClass, config, { locale: props.locale }));
      }
      return checks;
    }

    /** The level that shows a widget: its own if it is a container, else its parent's. */
    function levelFor(widgetId) {
      if (isContainer(widgetId)) return widgetId;
      return ops.parentOf(doc.value, widgetId)?.parentId ?? widgetId;
    }

    /**
     * A refusal's problems by the widget each is in and then its place in that widget's settings,
     * for the forms. Read when the refusal arrives: the pointers count widgets, and an edit may
     * move one.
     *
     * @param {unknown} problems
     * @returns {Record<string, Record<string, string>>}
     */
    function byWidget(problems) {
      const out = Object.create(null);
      for (const problem of Array.isArray(problems) ? problems : []) {
        const match = /^\/widgets\/(\d+)\/config(\/.*)$/.exec(String(problem?.pointer ?? ''));
        const widgetId = match ? doc.value.widgets[Number(match[1])]?.widgetId : undefined;
        if (widgetId === undefined || typeof problem.message !== 'string') continue;
        (out[widgetId] ??= Object.create(null))[match[2]] = problem.message;
      }
      return out;
    }

    async function check() {
      if (!opened.value) {
        local.value = { reason: EDITOR_REASONS.notOpen, problems: [] };
        return { ok: false, reason: EDITOR_REASONS.notOpen };
      }
      const verdict = await checkContent(doc.value, {
        bundles: bundles.value,
        validateConfig: validateField,
        notUpgraded,
        widgetChecks: await widgetChecks(),
        explainConfig: (formSchema, config, metadata, widgetId) => {
          const catalog = bundleFor(typeKey(entry(widgetId)))?.catalog ?? {};
          return explainConfig(formSchema, config, { metadata, resolve: createResolver(undefined, catalog, props.locale) });
        },
      });
      if (verdict.ok) {
        local.value = null;
        listErrors.value = {};
        return { ok: true, content: plain(doc.value) };
      }
      local.value = verdict;
      listErrors.value = byWidget(verdict.problems);
      if (verdict.widgetId) level.value = levelFor(verdict.widgetId);
      await nextTick();
      if (verdict.pointer && verdict.widgetId) focusProblem(verdict.pointer);
      else refusalHeading.value?.focus();
      return verdict;
    }

    /** Focus a whole-document pointer: `/widgets/i/config/...` inside that widget's form. */
    function focusProblem(pointer) {
      const match = /^\/widgets\/(\d+)(\/config(\/.*)?)?/.exec(pointer);
      const widget = match ? doc.value.widgets[Number(match[1])] : null;
      if (!widget) return;
      if (level.value !== levelFor(widget.widgetId)) level.value = levelFor(widget.widgetId);
      nextTick(() => {
        const form = root.value?.querySelector(`[data-wn-widget="${CSS.escape(widget.widgetId)}"]`);
        const result = match[2] ? focusField(match[3] ?? '', { root: form ?? undefined }) : null;
        if (!result || result.element === null) refusalHeading.value?.focus();
      });
    }

    watch(
      () => props.problems,
      async (next) => {
        if (next === null || next === undefined) {
          // The host took its own refusal away. One the editor made since is still showing.
          if (local.value === null) listErrors.value = {};
          return;
        }
        listErrors.value = byWidget(next.problems);
        local.value = null;
        await nextTick();
        refusalHeading.value?.focus();
      },
    );

    const shown = computed(() => {
      if (local.value !== null) {
        const about = local.value.widgetId && entry(local.value.widgetId) ? { widget: nameOf(local.value.widgetId) } : {};
        return { sentence: editorSentence(local.value.reason, about), problems: local.value.problems ?? [] };
      }
      if (props.problems) return { sentence: String(props.problems.message ?? ''), problems: props.problems.problems ?? [] };
      return null;
    });

    /**
     * Each listed problem as a person reads it: the field by its catalog label (FORM-034), and,
     * when the document holds more than one widget, which widget, by its name. A pointer
     * outside any widget's settings is listed as it came.
     */
    const listed = computed(() => {
      if (shown.value === null) return [];
      const several = doc.value.widgets.length > 1;
      return shown.value.problems.map((problem, index) => {
        const pointer = typeof problem?.pointer === 'string' ? problem.pointer : '';
        const message = typeof problem?.message === 'string' ? problem.message : '';
        const match = /^\/widgets\/(\d+)\/config(\/.*)?$/.exec(pointer);
        const widget = match ? doc.value.widgets[Number(match[1])] : null;
        if (!widget) return { index, pointer, text: message || pointer };
        const bundle = bundleFor(typeKey(widget));
        const resolve = createResolver(undefined, bundle?.catalog ?? {}, props.locale);
        const [named] = namedProblems([{ pointer: match[2] ?? '', message }], bundle?.formSchema ?? null, resolve);
        const text = named.pointer === '' ? message : named.text;
        return { index, pointer, text: several ? `${nameOf(widget.widgetId)} › ${text}` : text };
      });
    });

    const path = computed(() => (level.value === null ? [] : ops.pathTo(doc.value, level.value)));
    const nameOf = (widgetId) => {
      const up = ops.parentOf(doc.value, widgetId);
      const label = up ? entry(up.parentId)?.slots?.find((s) => s.slotId === up.slotId)?.label : '';
      return label || typeName(typeKey(entry(widgetId)));
    };

    expose({
      check,
      /** Speak through the editor's polite live region, e.g. to say the host saved. */
      announce: (text) => {
        spoken.value = '';
        nextTick(() => (spoken.value = String(text ?? '')));
      },
    });

    return () => {
      const tops = doc.value.widgets.filter((w) => ops.parentOf(doc.value, w.widgetId) === null);
      const containersOnPath = path.value.filter((id) => isContainer(id)).length;
      return h('div', { ref: root, class: 'wn-studio wn-editor-root wn-asset' }, [
        !opened.value
          ? h('p', { class: 'wn-asset__loading' }, say('studio.asset.loading'))
          : doc.value.widgets.length === 0
            ? startView()
            : level.value === null
            ? h('section', { class: 'wn-asset__top' }, [
                h('h2', say('studio.asset.top')),
                h(
                  'ul',
                  tops.map((w) =>
                    h('li', [
                      h('span', typeName(typeKey(w))),
                      ' ',
                      h('button', { type: 'button', class: 'wn-button', onClick: () => (level.value = w.widgetId) }, say('studio.asset.open')),
                    ]),
                  ),
                ),
              ])
            : h('div', { class: 'wn-asset__level', key: level.value }, [
                h('nav', { class: 'wn-asset__crumbs', 'aria-label': say('studio.asset.breadcrumb') }, [
                  h(
                    'ol',
                    [
                      ...(tops.length > 1 ? [null] : []),
                      ...path.value,
                    ].map((id, at, all) =>
                      h(
                        'li',
                        at === all.length - 1
                          ? h('span', { 'aria-current': 'page' }, nameOf(id))
                          : h('button', { type: 'button', class: 'wn-asset__crumb', onClick: () => (level.value = id) }, id === null ? say('studio.asset.top') : nameOf(id)),
                      ),
                    ),
                  ),
                  containersOnPath > 3 ? h('p', { class: 'wn-asset__deep', role: 'note' }, say('studio.asset.tooDeep')) : null,
                ]),
                swappable()
                  ? h('p', h('button', { type: 'button', class: 'wn-button', onClick: chooseAgain }, say('studio.asset.start.again')))
                  : null,
                h(WidgetForm, { widgetId: level.value, key: `form-${level.value}-${formRevision.value}` }),
                isContainer(level.value) ? h(ChildrenSettings, { widgetId: level.value, key: `children-${level.value}` }) : null,
              ]),
        shown.value === null
          ? null
          : h('section', { class: 'wn-editor-refusal', 'aria-labelledby': 'wn-editor-refusal-heading' }, [
              h('h2', { id: 'wn-editor-refusal-heading', ref: refusalHeading, tabindex: -1 }, 'Not saved'),
              h('p', shown.value.sentence),
              shown.value.problems.length === 0
                ? null
                : h(
                    'ul',
                    listed.value.map((item) =>
                      h('li', { key: item.index }, [
                        h('button', { type: 'button', class: 'wn-editor-refusal__problem', onClick: () => focusProblem(item.pointer) }, item.text),
                      ]),
                    ),
                  ),
            ]),
        slots.actions?.(),
        h('p', { class: 'wn-asset__spoken', 'aria-live': 'polite' }, spoken.value),
        h('section', { class: 'wn-editor-preview', 'aria-labelledby': 'wn-editor-preview-heading' }, [
          h('h2', { id: 'wn-editor-preview-heading' }, 'Preview'),
          h('p', 'This is the same viewer learners use, except that nothing you do here is saved.'),
          h('div', { ref: previewRoot, class: 'wn-preview__stage wn-editor-preview__root' }),
          h('p', { class: 'wn-editor-preview__status' }, previewStatus.value),
        ]),
      ]);
    };
  },
});
</script>

<style>
.wn-asset__crumbs ol {
  display: flex;
  flex-wrap: wrap;
  gap: var(--wn-space-sm, 0.5rem);
  list-style: none;
  padding: 0;
  margin: 0 0 var(--wn-space-md, 1rem);
}

.wn-asset__crumbs li + li::before {
  content: '›';
  margin-inline-end: var(--wn-space-sm, 0.5rem);
}

.wn-asset__crumb {
  font: inherit;
  background: none;
  border: none;
  padding: 0;
  color: inherit;
  text-decoration: underline;
  cursor: pointer;
}

.wn-editor-refusal,
.wn-editor-preview,
.wn-asset__level,
.wn-asset__start,
.wn-asset__top {
  max-inline-size: var(--wn-form-max-inline-size, none);
  margin-inline: auto;
  padding-inline: var(--wn-space-md, 1rem);
}

.wn-editor-refusal {
  border-inline-start: 4px solid #b3261e;
}

.wn-editor-refusal__problem {
  font: inherit;
  text-align: start;
  background: none;
  border: none;
  padding: 0;
  color: inherit;
  text-decoration: underline;
  cursor: pointer;
}

.wn-children {
  display: grid;
  gap: var(--wn-space-sm, 0.5rem);
  margin-block-start: var(--wn-space-md, 1rem);
}

.wn-children__unplaced ul {
  display: grid;
  gap: var(--wn-space-sm, 0.5rem);
  margin: 0;
  padding-inline-start: var(--wn-space-md, 1rem);
}

.wn-children__unplaced li,
.wn-children__confirm {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--wn-space-sm, 0.5rem);
}

.wn-children__unplaced-name {
  margin-inline-end: auto;
  overflow-wrap: anywhere;
}

.wn-asset__start ul {
  display: flex;
  flex-wrap: wrap;
  gap: var(--wn-space-sm, 0.5rem);
  list-style: none;
  padding: 0;
}

.wn-asset__spoken {
  position: absolute;
  inline-size: 1px;
  block-size: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.wn-asset__child {
  display: grid;
  gap: var(--wn-space-sm, 0.5rem);
}
</style>
