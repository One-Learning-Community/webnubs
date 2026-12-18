---
'@webnubs/viewer': minor
'@webnubs/content-validate': minor
'@webnubs/conformance': minor
'@webnubs/widget-base': minor
---

A container may hold a container, to any depth (spec 0.8.0-draft).

- The viewer mounts nested containers, scores a child container by its own aggregate in its
  parent (CONTAINER-032), and lets a gate observe a child container through its slots
  (CONTAINER-033). Past depth three it logs a CONTAINER-003 diagnostic.
- The structure check no longer refuses a container in a slot. It refuses containers that
  hold one another in a ring instead, as `claim-cycle` (ENVELOPE-047). The
  `container-claims-container` code is gone.
- The host conformance tier asserts ENVELOPE-040 and ENVELOPE-047, so a run now has 78 results.
- The viewer, widget-base and the conformance minimal host announce protocol revision
  `0.8.0-draft`. A widget built against `0.7.0-draft` still connects (CHANNEL-004).
