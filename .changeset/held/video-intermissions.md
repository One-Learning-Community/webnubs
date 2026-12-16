---
'@webnubs/widget-video': minor
'@webnubs/viewer': minor
'@webnubs/content-validate': minor
'@webnubs/protocol-types': minor
'@webnubs/installer': minor
'@webnubs/widget-base': minor
'@webnubs/conformance': minor
---

The specification moves to `0.7.0-draft`. A container slot may carry an authored time, `at`, in
seconds (ENVELOPE-044); on one entry the times are on every slot or none, in slot order
(ENVELOPE-045); and on a timed container a gate may only wait on an earlier slot (ENVELOPE-046).
A module declares that it presents its slots on a timeline with `"slotTiming": "timeline"` in
`grout.json` (MODULE-040).

The viewer passes each slot's time to its container and refuses a timed container's
forward-looking gate at boot. The content checks, the descriptor check and the envelope schema
know the new rules.

New: `@webnubs/widget-video`, a container that plays an embedded YouTube video and pauses at
each slot's time to present the nub placed there. It drives the player through frame messages
and loads no YouTube script. A host page must allow `frame-src https://www.youtube-nocookie.com`.
