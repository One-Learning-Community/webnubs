<script>
// What renders where the adapter could not build a field.
//
// THE COPY BLAMES THE PACKAGING AND NAMES THE ARTEFACT (UI-SPEC C-1). All seven of
// `DIAGNOSTIC_REASONS`' codes describe a fault in a widget's own schema: a field
// with no type, a type outside the vocabulary, a reference that points at nothing.
// None of them is anything the person looking at the form did, and copy that
// implied otherwise would send them looking through their content for a defect that
// is not in it.
//
// THE OFFENDING VALUE PASSES THROUGH UNREPAIRED, which is Shared Pattern D and is
// what makes the state actionable: it names the artefact exactly as it appears in
// the file somebody has to fix. It carries no stack, no exception object and no host
// path — the adapter emits a structured record of protocol facts rather than an
// `Error`, and this component displays it as text through the framework's own
// interpolation, so there is no path on which it is markup.
//
// THE REASON CODE IS TESTED FOR MEMBERSHIP BEFORE IT IS USED TO BUILD A CATALOG
// KEY. It arrives as a prop, and a prop is data; the ordering is `grant.js`'s and
// the reason is the same one. The catalog lookup is own-property anyway, so this is
// defence in depth — but it also means an unrecognised code renders a named
// fallback instead of a raw key, which is the difference between a state that
// explains itself and one that does not.

import { computed, defineComponent } from 'vue';
import { DIAGNOSTIC_REASONS } from '../adapt/builtins.js';
import { IconError } from '../icons.js';
import { fill } from '../i18n/fill.js';
import { useChrome } from '../editor-context.js';

/** The seven codes as a set, derived rather than restated. */
const KNOWN_REASONS = Object.freeze(new Set(Object.values(DIAGNOSTIC_REASONS)));

export default defineComponent({
  name: 'WnFieldDiagnostic',
  components: { IconError },
  props: {
    pointer: { type: String, default: '' },
    reason: { type: String, default: '' },
    offending: { type: String, default: '' },
  },
  setup(props) {
    const chrome = useChrome();
    return {
      chrome,
      explanation: computed(() => {
        const key = KNOWN_REASONS.has(props.reason)
          ? `studio.diagnostic.${props.reason}`
          : 'studio.diagnostic.unknown';
        return fill(chrome(key), {
          offending: props.offending === '' ? props.pointer : props.offending,
        });
      }),
    };
  },
});
</script>

<template>
  <section class="wn-field wn-diagnostic" :data-wn-reason="reason">
    <p class="wn-diagnostic__heading">
      <IconError class="wn-diagnostic__glyph" />
      <span>{{ chrome('studio.diagnostic.heading') }}</span>
    </p>
    <p class="wn-diagnostic__reason">{{ explanation }}</p>
    <p class="wn-diagnostic__advice">{{ chrome('studio.diagnostic.advice') }}</p>
  </section>
</template>

<style>
.wn-diagnostic {
  border-inline-start-color: var(--wn-danger);
  background-color: var(--wn-danger-tint);
  padding: var(--wn-space-md);
}

.wn-diagnostic__heading {
  display: flex;
  align-items: flex-start;
  gap: var(--wn-space-xs);
  margin: 0;
  font-size: var(--wn-font-size-label);
  font-weight: var(--wn-font-weight-label);
  line-height: var(--wn-line-height-label);
  color: var(--wn-danger);
}

.wn-diagnostic__glyph {
  flex: none;
}

.wn-diagnostic__reason,
.wn-diagnostic__advice {
  margin: 0;
  font-size: var(--wn-font-size-label);
  line-height: var(--wn-line-height-label);
  color: var(--wn-fg);
  overflow-wrap: anywhere;
}

.wn-diagnostic__advice {
  color: var(--wn-fg-muted);
}
</style>
