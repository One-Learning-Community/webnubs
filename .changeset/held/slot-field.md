---
'@webnubs/viewer': minor
'@webnubs/widget-base': minor
'@webnubs/studio-editor': minor
'@webnubs/form-schema': minor
'@webnubs/content-validate': minor
'@webnubs/installer': minor
'@webnubs/conformance': minor
'@webnubs/protocol-types': minor
'@webnubs/widget-container': minor
'@webnubs/widget-video': minor
---

The specification moves to `0.9.0-draft`: a container places its children with a slot field.

- **Form schema:** a new field kind, `slot` (`{"type": "string", "x-grout": {"field": "slot",
  "accept"?, "containers"?}}`), whose value is a slot id (FORM-056..059). A module is a container
  when its form schema has a slot field. `x-grout.sortBy` on a repeat keeps its items sorted by a
  field.
- **Agreement (ENVELOPE-048):** the slot ids in a container's config, in form order, are the
  entry's slots, in order, each once. New codes: `config-slot-missing`, `config-slot-unknown`,
  `config-slot-repeated`, `slot-order`, `slots-without-slot-field`. The installer records each
  module's slot-field patterns so a host checks this without reading a schema.
- **Retired:** a slot's `at` time, `slotTiming` and their checks (ENVELOPE-044..046, MODULE-040).
- **studio-editor:** a `SlotField` that asks an injected slot host to create, describe, render and
  clear children, and repeats sorted by a field. Without a slot host it shows a read-only notice.
- **widget-container** config revision 2 (`{steps: [{slot}]}`) and **widget-video** config
  revision 2 (`{…, intermissions: [{at, slot}]}`), each with a migration.
- The viewer, widget-base and the conformance minimal host announce `0.9.0-draft`.
