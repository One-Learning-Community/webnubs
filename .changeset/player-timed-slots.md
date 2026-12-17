---
'@webnubs/player': minor
---

- A container's slots can carry a time (timed slots, spec 0.7.0-draft), which the player passes
  to the container, for widgets such as the video that pause at each slot.
- Widgets no longer check their settings against their own form schema; the host checks them
  when it accepts content (FORM-055). A widget handed settings that skipped that check shows its
  error notice instead of breaking.
- Plainer wording in the viewer's messages, and the player is now fully minified; the source map
  beside each file keeps stack traces readable.
