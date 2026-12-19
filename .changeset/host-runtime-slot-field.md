---
'@webnubs/host-runtime': minor
---

The runtime follows specification `0.9.0-draft`. A container places its children with slot fields
in its own settings, and a host checks that those settings and the entry's slots name the same
slots in the same order (ENVELOPE-048). A slot no longer carries a time: the viewer no longer
passes `at` to a container, and a video keeps its intermission times in its own config.
