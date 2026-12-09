<script>
// The one live region for the whole editor.
//
// WHAT IT IS. A11Y-004 and UI-SPEC A-4: exactly one `aria-live="polite"` region, in
// the studio's own node tree, through which everything that has to be announced
// without a focus change goes — a validation error that appeared on blur, the
// migration notice on open, and the publish refusal. It is what satisfies WCAG 4.1.3
// Status Messages.
//
// WHAT IT IS NOT, and both absences are the requirement rather than an omission.
//
// PER-FIELD ERROR TEXT IS NOT ITSELF A LIVE REGION. The obvious implementation puts
// `role="alert"` on each error paragraph, and it is wrong in a way that only shows up
// on a form with more than one bad field: several live regions on one page produce
// overlapping speech with no defined order, so a publish attempt that invalidates
// three fields reads three things at once and none of them fully. A11Y-005 forbids a
// WIDGET from creating one for the same reason; the studio is under the same rule
// because a queue needs a single consumer.
//
// IT IS NOT AN ALERT. `aria-live="polite"` waits for a pause; `assertive` interrupts
// whatever the person is currently being told, which on a form is usually the field
// they are typing into. Nothing this editor announces is worth interrupting somebody
// mid-word for.
//
// AND IT IS NOT WHERE THE TEXT IS DECIDED. The queue is `announce.js`, and the
// separation matters: this component holds no state, drops nothing, and reorders
// nothing. It renders one string. That is what lets the ordering property be
// asserted against a function under Node as well as against a document.
//
// VISUALLY HIDDEN, NOT HIDDEN. `display: none` and `visibility: hidden` both remove
// an element from the accessibility tree, which would make this an announcement
// channel that announces nothing — and it would do it silently, which is the whole
// class of failure this file exists inside. The clip technique below leaves the
// element rendered and exposed and merely takes it out of the visual layout.

import { defineComponent } from 'vue';

export default defineComponent({
  name: 'WnLiveRegion',
  props: {
    /** The current announcement. From `announce.js`; never composed here. */
    message: { type: String, default: '' },
  },
});
</script>

<template>
  <!--
    `aria-atomic="true"` so the whole message is read rather than the diff between
    this one and the last. Two verdicts that share a prefix would otherwise be
    announced as the few words that differ, which is unintelligible on its own.
  -->
  <div class="wn-live-region" aria-live="polite" aria-atomic="true">{{ message }}</div>
</template>

<style>
/*
 * The standard visually-hidden clip. Every declaration is load-bearing: a size of one
 * pixel rather than zero, because a zero-sized element is removed from the
 * accessibility tree by some engines; `clip-path` rather than the deprecated `clip`;
 * and `white-space: nowrap` so a long message does not wrap inside a one-pixel box
 * and produce a scroll height on the page.
 */
.wn-live-region {
  position: absolute;
  inline-size: 1px;
  block-size: 1px;
  margin: -1px;
  padding: 0;
  border: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
