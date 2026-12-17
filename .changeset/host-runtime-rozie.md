---
'@webnubs/host-runtime': minor
---

- Every page is given `@webnubs/widget-base/rozie`, as it is given `./solid`, so a widget written
  as a Rozie view runs on a host page with nothing more to install.
- Widgets no longer check their settings against their own form schema. The host checks them
  when it accepts content (the protocol's FORM-055), as the Laravel package and the reference
  hosts already do. A widget handed settings that skipped that check shows its error notice
  instead of breaking.
- A container's slots can carry a time (timed slots, spec 0.7.0-draft), which the viewer passes
  to the container, for widgets such as the video that pause at each slot.
- Plainer wording in the viewer's messages, and fully minified files (source maps unchanged).
