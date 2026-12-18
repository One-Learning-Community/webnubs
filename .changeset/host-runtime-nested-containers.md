---
'@webnubs/host-runtime': minor
---

The viewer now renders a container inside a container, to any depth: a stepper whose step is a
video with intermissions, say. A nested container's score counts in its parent, and a gate can
wait for a whole nested container to be finished. Containers that hold one another in a ring are
refused.

The runtime now announces protocol revision `0.8.0-draft`. Widgets built against `0.7.0-draft`
still connect, because a host is compatible with any widget whose minor is at or below its own.
